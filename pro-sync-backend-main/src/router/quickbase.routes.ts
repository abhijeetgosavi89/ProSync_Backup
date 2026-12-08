import { Router, Request, Response, RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import { runQuickbaseSync } from "../services/quickbase/syncService";
import { getChanges, getNewTasks, getSyncStatus, getTaskDetail, suggestTasks } from "../services/quickbase/queryService";
import { getAutomationSettings, saveAutomationSettings } from "../services/quickbase/mapping";
import { QbAutomationLog } from "../models/quickbaseModel/qbAutomation.model";
import { canSeeTaskPanel, isObjectId, linkTaskToQb, LinkError, lookupTaskNo, qbForTask, qbHistory, unlinkTaskFromQb } from "../services/quickbase/forTaskService";

/**
 * Quickbase (read-only mirror of the "New BIM Manager" app).
 *
 *   GET  /quickbase/status                 sync health: last run, per-table counts and errors
 *   POST /quickbase/sync                   start a sync now (Super only) { reconcile?, refreshOpen?, tables? }
 *   GET  /quickbase/changes?since=&table=  feed of new / changed / deleted Quickbase records
 *   GET  /quickbase/tasks/new?days=7&unmatched=1   Quickbase tasks created recently (+ whether ProSync has them)
 *   GET  /quickbase/suggest?q=             task-editor suggestions by job name / billing number / project number
 *   GET  /quickbase/tasks/:rid             one task: all fields, comments, time cards, documents, issues, rework...
 *   GET  /quickbase/automation/settings    automation switches, dry run, go-live date, mapping (Super only)
 *   PUT  /quickbase/automation/settings    save a partial update (Super only)
 *   GET  /quickbase/automation/log?limit=  latest automation decisions, dry run or real (Super only)
 *   POST /quickbase/automation/run         run the switched-on automations once now (Super only)
 *   POST /quickbase/link/:taskId/seen      clear the "NEW · QB" highlight of an auto-added task
 *   GET  /quickbase/tasks/:rid/comments/summary   { count, lastAt } for the drawer's Thermal panel
 *   GET  /quickbase/tasks/:rid/comments?limit=&before=   Thermal comments, newest first (paged)
 *   GET  /quickbase/tasks/:rid/history?before=       QuickBase change timeline (status, due date, rounds)
 *   GET  /quickbase/for-task/:taskId                  QuickBase panel of a ProSync task: link or best guesses
 *   POST /quickbase/for-task/:taskId/link { rid, replace? }   save the link (Super, source "manual")
 *   DELETE /quickbase/for-task/:taskId/link           remove a wrong link (Super)
 *   (comments / history also accept ?taskId= so people assigned to a not-yet-linked Thermal task can read the guess)
 *
 * Mounted at "/" and "/api" like the other routers (the Next.js proxy strips /api).
 */
import { isRestrictedAdmin, requireRestrictedAdmin } from "../utils/restrictedAdmins";

const router = Router();
const auth = authMiddleware as RequestHandler;
const canView = authorizeRoles("admin", "Admin", "Super", "Super Developer", "quickbase.view") as RequestHandler;
const canSync = authorizeRoles("Super", "Super Developer") as RequestHandler;

const fail = (res: Response, e: unknown) => {
    console.error("[quickbase]", e);
    res.status(500).json({ message: "Quickbase data could not be loaded" });
};

router.get("/quickbase/status", auth, canView, async (_req: Request, res: Response) => {
    try {
        res.json(await getSyncStatus());
    } catch (e) {
        fail(res, e);
    }
});

router.post("/quickbase/sync", auth, canSync, async (req: Request, res: Response) => {
    const body = req.body || {};
    const tables = Array.isArray(body.tables) ? body.tables.map((t: any) => String(t).toLowerCase()).filter((t: string) => /^[a-z0-9_]+$/.test(t)) : undefined;
    const user = (req as any).user;
    // A first full copy takes several minutes, so the request doesn't wait for it; watch /quickbase/status.
    runQuickbaseSync({ reason: `manual (${user?.email || user?._id || "unknown"})`, reconcile: !!body.reconcile, refreshOpen: !!body.refreshOpen, tables })
        .then((r) => console.log(`[quickbase] manual sync ${r.status}${r.message ? `: ${r.message}` : ""}`))
        .catch((e) => console.error("[quickbase] manual sync crashed:", e));
    res.status(202).json({ message: "Sync started. Check /quickbase/status for progress." });
});

router.get("/quickbase/changes", auth, canView, async (req: Request, res: Response) => {
    try {
        const since = req.query.since ? new Date(String(req.query.since)) : undefined;
        if (since && Number.isNaN(since.getTime())) {
            res.status(400).json({ message: "since must be a date" });
            return;
        }
        const table = req.query.table ? String(req.query.table).toLowerCase() : undefined;
        res.json(await getChanges({ since, table: table && /^[a-z0-9_]+$/.test(table) ? table : undefined, limit: Number(req.query.limit) || 100 }));
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/tasks/new", auth, canView, async (req: Request, res: Response) => {
    try {
        res.json(await getNewTasks({ days: Number(req.query.days) || 7, onlyUnmatched: req.query.unmatched === "1" || req.query.unmatched === "true", limit: Number(req.query.limit) || 200 }));
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/suggest", auth, canView, async (req: Request, res: Response) => {
    try {
        const q = String(req.query.q || "").slice(0, 100);
        if (q.trim().length < 2) {
            res.json([]);
            return;
        }
        res.json(await suggestTasks(q, Number(req.query.limit) || 10));
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/automation/settings", auth, canSync, async (_req: Request, res: Response) => {
    try {
        res.json(await getAutomationSettings());
    } catch (e) {
        fail(res, e);
    }
});

router.put("/quickbase/automation/settings", auth, canSync, async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        res.json(await saveAutomationSettings(req.body || {}, user?.email || String(user?._id || "")));
    } catch (e: any) {
        if (e?.status === 400) {
            res.status(400).json({ message: e.message });
            return;
        }
        fail(res, e);
    }
});

// Run the automations once now (honours the switches and Dry run) — for checking settings without waiting 5 min.
router.post("/quickbase/automation/run", auth, canSync, async (_req: Request, res: Response) => {
    try {
        const { processQuickbaseChanges } = await import("../services/quickbase/automation");
        res.json(await processQuickbaseChanges());
    } catch (e) {
        fail(res, e);
    }
});

// A Super user opened an auto-added task: clear its "NEW · QB" highlight for everyone.
router.post("/quickbase/link/:taskId/seen", auth, canView, async (req: Request, res: Response) => {
    try {
        const id = String(req.params.taskId);
        if (!/^[a-f0-9]{24}$/i.test(id)) {
            res.status(400).json({ message: "Invalid task id" });
            return;
        }
        const Task = (await import("../models/taskModel/task.model")).default;
        const u = await Task.updateOne({ _id: id, "qb.rid": { $exists: true }, "qb.seenAt": null }, { $set: { "qb.seenAt": new Date() } });
        if (u.modifiedCount) {
            const doc = await Task.findById(id).lean();
            const WebSocketService = (await import("../utils/webSocket")).default;
            if (doc) await WebSocketService.broadcastTaskEvent("task_updated", doc, String((req as any).user?._id || ""));
        }
        res.json({ ok: true, changed: !!u.modifiedCount });
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/automation/log", auth, canSync, async (req: Request, res: Response) => {
    try {
        const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
        const q: any = {};
        if (req.query.action && /^[a-z]+$/.test(String(req.query.action))) q.action = String(req.query.action);
        res.json(await QbAutomationLog.find(q).sort({ at: -1 }).limit(limit).lean());
    } catch (e) {
        fail(res, e);
    }
});

/**
 * Thermal comments for the task drawer's collapsible panel. Admin / Super, or anyone assigned to a ProSync
 * task linked to this QuickBase task. Summary is one indexed count; the list is paged (newest first).
 */
const VIEW_ROLES = ["admin", "super", "super developer"];
async function canSeeQbTask(req: Request, rid: number): Promise<boolean> {
    const user = (req as any).user;
    if (!user) return false;
    if (VIEW_ROLES.includes(String(user.userRole || "").toLowerCase())) return true;
    if (Array.isArray(user.permissions) && user.permissions.includes("quickbase.view")) return true;
    const Task = (await import("../models/taskModel/task.model")).default;
    if (await Task.exists({ "qb.rid": rid, "employee._id": user._id })) return true;
    // not linked yet: someone assigned to a Thermal task may read the panel's guess for it
    const taskId = String(req.query.taskId || "");
    if (!isObjectId(taskId)) return false;
    return !!(await Task.exists({ _id: taskId, "employee._id": user._id, "qb.rid": { $exists: false }, "project.clientName": /therm/i }));
}

const badRid = (res: Response, rid: number) => {
    if (Number.isInteger(rid) && rid > 0) return false;
    res.status(400).json({ message: "Invalid task id" });
    return true;
};

// Check a Task No while it is typed: does QuickBase have it, and which ProSync tasks already use it?
router.get("/quickbase/task-no/:no", auth, canView, async (req: Request, res: Response) => {
    try {
        const { parseTaskNo } = await import("../services/quickbase/taskNo");
        const p = parseTaskNo(req.params.no);
        if (!p.ok || p.value === null) {
            res.status(400).json({ message: p.ok ? "Enter a Task No" : p.error });
            return;
        }
        res.json(await lookupTaskNo(p.value, typeof req.query.taskId === "string" ? req.query.taskId : undefined));
    } catch (e) {
        fail(res, e);
    }
});

// Files (task documents with their versions and upload dates) and time cards of a task's QuickBase task.
const taskPanelGuard = async (req: Request, res: Response): Promise<string | null> => {
    const id = String(req.params.taskId);
    if (!isObjectId(id) || !(await canSeeTaskPanel((req as any).user, id))) {
        res.status(403).json({ message: "Not allowed" });
        return null;
    }
    return id;
};

router.get("/quickbase/for-task/:taskId/files", auth, async (req: Request, res: Response) => {
    try {
        const id = await taskPanelGuard(req, res);
        if (!id) return;
        const { taskFiles } = await import("../services/quickbase/taskFilesService");
        res.json(await taskFiles(id, req.query.scope === "project" ? "project" : "task"));
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/for-task/:taskId/timecards", auth, async (req: Request, res: Response) => {
    try {
        const id = await taskPanelGuard(req, res);
        if (!id) return;
        const { taskTimeCards } = await import("../services/quickbase/taskFilesService");
        res.json(await taskTimeCards(id));
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/for-task/:taskId", auth, async (req: Request, res: Response) => {
    try {
        const id = String(req.params.taskId);
        if (!(await canSeeTaskPanel((req as any).user, id))) {
            res.status(403).json({ message: "Not allowed" });
            return;
        }
        const out = await qbForTask(id);
        if (!out) {
            res.status(404).json({ message: "Task not found" });
            return;
        }
        res.json(out);
    } catch (e) {
        fail(res, e);
    }
});

const linkError = (res: Response, e: unknown) => {
    if (e instanceof LinkError) {
        res.status(e.status).json({ message: e.message });
        return;
    }
    fail(res, e);
};

router.post("/quickbase/for-task/:taskId/link", auth, canSync, async (req: Request, res: Response) => {
    try {
        if (req.body?.replace && !isRestrictedAdmin((req as any).user)) {
            res.status(403).json({ message: "Only Nitin Chalke or Abhijeet Gosavi can change a QuickBase link." });
            return;
        }
        const doc = await linkTaskToQb(String(req.params.taskId), Number(req.body?.rid), { replace: !!req.body?.replace });
        const WebSocketService = (await import("../utils/webSocket")).default;
        if (doc) await WebSocketService.broadcastTaskEvent("task_updated", doc, String((req as any).user?._id || ""));
        res.json({ ok: true, task: doc });
    } catch (e) {
        linkError(res, e);
    }
});

router.delete("/quickbase/for-task/:taskId/link", auth, requireRestrictedAdmin, async (req: Request, res: Response) => {
    try {
        const doc = await unlinkTaskFromQb(String(req.params.taskId), String((req as any).user?._id || ""));
        const WebSocketService = (await import("../utils/webSocket")).default;
        if (doc) await WebSocketService.broadcastTaskEvent("task_updated", doc, String((req as any).user?._id || ""));
        res.json({ ok: true });
    } catch (e) {
        linkError(res, e);
    }
});

router.get("/quickbase/tasks/:rid/history", auth, async (req: Request, res: Response) => {
    try {
        const rid = Number(req.params.rid);
        if (badRid(res, rid)) return;
        if (!(await canSeeQbTask(req, rid))) {
            res.status(403).json({ message: "Not allowed" });
            return;
        }
        res.json(await qbHistory(rid, req.query.before ? String(req.query.before) : undefined));
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/tasks/:rid/comments/summary", auth, async (req: Request, res: Response) => {
    try {
        const rid = Number(req.params.rid);
        if (!Number.isInteger(rid) || rid <= 0) {
            res.status(400).json({ message: "Invalid task id" });
            return;
        }
        if (!(await canSeeQbTask(req, rid))) {
            res.status(403).json({ message: "Not allowed" });
            return;
        }
        const { QbComment } = await import("../models/quickbaseModel/quickbase.model");
        const [count, last] = await Promise.all([
            QbComment.countDocuments({ table: "tasks", rid, deletedAt: null }),
            QbComment.findOne({ table: "tasks", rid, deletedAt: null }, { at: 1 }).sort({ at: -1 }).lean(),
        ]);
        res.json({ count, lastAt: (last as any)?.at || null });
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/tasks/:rid/comments", auth, async (req: Request, res: Response) => {
    try {
        const rid = Number(req.params.rid);
        if (!Number.isInteger(rid) || rid <= 0) {
            res.status(400).json({ message: "Invalid task id" });
            return;
        }
        if (!(await canSeeQbTask(req, rid))) {
            res.status(403).json({ message: "Not allowed" });
            return;
        }
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
        const q: any = { table: "tasks", rid, deletedAt: null };
        if (req.query.before) {
            const b = new Date(String(req.query.before));
            if (!Number.isNaN(b.getTime())) q.at = { $lt: b };
        }
        const { QbComment } = await import("../models/quickbaseModel/quickbase.model");
        const items: any[] = await QbComment.find(q, { _id: 0, hash: 1, field: 1, at: 1, author: 1, text: 1, firstSeenAt: 1 }).sort({ at: -1 }).limit(limit + 1).lean();
        res.json({ items: items.slice(0, limit), hasMore: items.length > limit });
    } catch (e) {
        fail(res, e);
    }
});

router.get("/quickbase/tasks/:rid", auth, canView, async (req: Request, res: Response) => {
    try {
        const rid = Number(req.params.rid);
        if (!Number.isInteger(rid) || rid <= 0) {
            res.status(400).json({ message: "Invalid task id" });
            return;
        }
        const detail = await getTaskDetail(rid);
        if (!detail) {
            res.status(404).json({ message: "Quickbase task not found in the local copy (it may not be synced yet)" });
            return;
        }
        res.json(detail);
    } catch (e) {
        fail(res, e);
    }
});

export default router;
