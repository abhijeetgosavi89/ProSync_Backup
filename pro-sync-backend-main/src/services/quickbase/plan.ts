/**
 * Pure decisions for the QuickBase automation (no DB) — unit tested in scripts/tests/qbPlan.test.ts.
 */
import { TASK_CLOSED_STATUSES } from "./config";
import { buildQbLink, QbNamedTask } from "./link";
import { normName } from "./match";
import type { QbMappingRule } from "../../models/quickbaseModel/qbAutomation.model";

/** A QB task worth importing: not closed and not already delivered ("Pending Completion" = Stepron delivered). */
export function isOpenQbStatus(status: unknown): boolean {
    const s = String(status ?? "").trim().toLowerCase();
    if (!s) return true;
    if (TASK_CLOSED_STATUSES.some((c) => c.toLowerCase() === s)) return false;
    return !/pending completion/.test(s);
}

/** QB "Task Priority" → ProSync priority (ProSync uses Normal / High mostly). */
export const qbPriority = (p: unknown): "High" | "Normal" => (/high|urgent|rush|asap|critical|hot/i.test(String(p ?? "")) ? "High" : "Normal");

/**
 * Turn a raw coordinator string (which from QuickBase may be an email like "nsood@thermalsystems.ca",
 * "first.last@domain.com", or "Name <email@domain>") into a clean display name WITHOUT any email address.
 */
export function coordinatorDisplayName(raw: unknown): string {
    const v = String(raw ?? "").trim();
    if (!v) return "";
    // "Display Name <email@domain>" → "Display Name"
    const angle = v.match(/^([^<]+?)\s*<[^>]*@[^>]*>$/);
    if (angle && angle[1].trim()) return angle[1].trim();
    if (!v.includes("@")) return v.replace(/\s+/g, " ");
    // "first.last@domain" / "first_last@domain" / "nsood@domain" → "First Last" / "Nsood"
    const local = v.split("@")[0].replace(/[._-]+/g, " ").replace(/[^a-zA-Z\s]/g, " ").trim();
    if (!local) return "";
    return local
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");
}

/**
 * QB coordinator (an email like "nsood@thermalsystems.ca" or a name) → ProSync coordinator id.
 * Coordinators in ProSync may have a fullName (and optionally an email), so emails are matched
 * by exact email first, else first-initial+last-name, first+last, first.last or first name alone.
 * Returns null when nothing (or more than one) matches.
 */
export function matchCoordinator(qbValue: unknown, coordinators: { _id: any; fullName?: string; email?: string }[]): string | null {
    const v = String(qbValue ?? "").trim();
    if (!v) return null;
    const hits = new Set<string>();
    const emailMatch = v.match(/([^\s<>]+@[^\s<>]+)/);
    if (emailMatch) {
        const lowerEmail = emailMatch[1].toLowerCase();
        for (const c of coordinators) {
            if (c.email && String(c.email).trim().toLowerCase() === lowerEmail) hits.add(String(c._id));
        }
        if (hits.size === 1) return [...hits][0];
        hits.clear();

        const local = lowerEmail.split("@")[0].toLowerCase().replace(/[^a-z.]/g, "");
        const flat = local.replace(/\./g, "");
        for (const c of coordinators) {
            const parts = normName(c.fullName).split(" ").filter(Boolean);
            if (!parts.length) continue;
            const first = parts[0];
            const last = parts[parts.length - 1];
            const forms = new Set([first[0] + last, first + last, `${first}.${last}`, parts.length === 1 ? first : ""]);
            if (forms.has(local) || forms.has(flat)) hits.add(String(c._id));
        }
        // Also try matching the display name if wrapped as "Name <email>"
        const stripped = coordinatorDisplayName(v);
        if (hits.size === 0 && stripped && !v.startsWith(emailMatch[1])) {
            const n = normName(stripped);
            for (const c of coordinators) if (normName(c.fullName) === n) hits.add(String(c._id));
        }
    } else {
        const n = normName(v);
        for (const c of coordinators) if (normName(c.fullName) === n) hits.add(String(c._id));
    }
    return hits.size === 1 ? [...hits][0] : null;
}

/**
 * Resolve a raw QuickBase coordinator value against ProSync coordinators.
 * Never returns an email address — always a clean display name, plus whether they exist in ProSync.
 */
export function resolveCoordinator(
    qbValue: unknown,
    coordinators: { _id: any; fullName?: string; email?: string }[]
): { name: string; inProsync: boolean; coordinatorId: string | null } {
    const raw = String(qbValue ?? "").trim();
    if (!raw) return { name: "", inProsync: true, coordinatorId: null };
    const id = matchCoordinator(raw, coordinators);
    if (id) {
        const found = coordinators.find((c) => String(c._id) === id);
        return { name: String(found?.fullName || coordinatorDisplayName(raw)).trim(), inProsync: true, coordinatorId: id };
    }
    return { name: coordinatorDisplayName(raw), inProsync: false, coordinatorId: null };
}

const asDate = (v: any): Date | null => {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
};

export interface ProjectRef {
    _id: any;
    projectDate?: Date | string;
    projectName: string;
    projectNumber: string;
    clientName: string;
    clientDepartment?: string;
    clientId?: any;
    projectType?: string;
}

/** Project number for an auto-created project: the QB billing number, else QB-<rid>. */
export function newProjectNumber(rid: number, t: QbNamedTask): string {
    const b = String(t.billingNumber ?? "").trim();
    // a billing "number" that is really a date or free text is not used as a project number
    if (b && b.length <= 40 && /\d/.test(b) && !/^[a-z]+\s+\d{1,2},?\s+\d{4}$/i.test(b)) return b.toUpperCase();
    return `QB-${rid}`;
}

/** First comment on an auto-added task: where it came from, scope and the Thermal contact. */
export function intakeComment(rid: number, t: QbNamedTask): string {
    const lines = [
        `Added automatically from QuickBase task #${rid}.`,
        t.taskType ? `Type: ${t.taskType}` : "",
        t.scope ? `Scope: ${String(t.scope).trim()}` : "",
        t.coordinator ? `Thermal coordinator: ${coordinatorDisplayName(t.coordinator)}` : "",
        t.assignedResource ? `QuickBase resource: ${t.assignedResource}` : "",
        t.taskTeamLead ? `QuickBase team lead: ${t.taskTeamLead}` : "",
    ].filter(Boolean);
    return lines.join("\n").slice(0, 2000);
}

/** The createTask() payload for a new QB task — same shape as a task added by hand in the editor. */
export function buildAutoTaskData(a: {
    rid: number;
    task: QbNamedTask;
    project: ProjectRef;
    rule: QbMappingRule;
    teamId: string | null;
    coordinatorId: string | null;
    coordinator2Id?: string | null;
    actorId: string;
    now?: Date;
}) {
    const now = a.now || new Date();
    const start = asDate(a.task.startDate);
    const est = Number(a.task.estimatedTotalHours);
    return {
        assignedDate: start || now,
        project: {
            _id: a.project._id,
            projectDate: a.project.projectDate || now,
            projectName: a.project.projectName,
            projectNumber: a.project.projectNumber,
            clientName: a.project.clientName,
            clientDepartment: a.project.clientDepartment || a.rule.department || "",
            clientId: a.project.clientId,
            projectType: a.project.projectType || a.rule.projectType || "General",
            taskOwnerName: "",
        },
        taskType: "New",
        scheduleType: "live",
        priority: qbPriority(a.task.priority),
        orderType: [a.rule.orderType],
        draftingStatus: "Not Started",
        qCStatus: "Not Started",
        dueDateByClient: asDate(a.task.dueDate),
        queryRfi: false,
        projectLogSheet: false,
        difficultyLevel: "Easy",
        employee: [],
        draftingHours: 0,
        totalErrorCount: 0,
        qcHours: 0,
        ...(a.coordinatorId ? { coordinatorId: a.coordinatorId } : {}),
        ...(a.coordinator2Id ? { coordinator2Id: a.coordinator2Id } : {}),
        teams: a.teamId ? [a.teamId] : [],
        estimatedTotalHours: Number.isFinite(est) && est > 0 ? est : 0,
        logSheetLink: '|||DATA|||{"breakdown":{},"classification":"paid"}',
        comments: [{ text: intakeComment(a.rid, a.task), userId: a.actorId, userName: "QuickBase", userRole: "System" }],
        qb: buildQbLink(a.rid, a.task, "auto", 0),
        taskNo: a.rid,
        createdBy: a.actorId,
        updatedBy: a.actorId,
    };
}

// ─── Phase 2 decisions ─────────────────────────────────────────────────────────

const CLOSED_PROSYNC = /^(completed|delivered|cancelled|canceled)$/i;
/** ProSync task still being worked on. */
export const isOpenProsync = (status: unknown) => !CLOSED_PROSYNC.test(String(status ?? "").trim());

/** Calendar day in IST — how ProSync compares deadlines (see services/task/revisedDue.ts). */
export const istDay = (d: any): string | null => {
    if (!d) return null;
    const x = new Date(d);
    return Number.isNaN(x.getTime()) ? null : x.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};

/**
 * Should "Corrections Required" in QuickBase become a new revision task?
 *  - only when the sync saw the status change to Corrections (`change`), so an old status never fires;
 *  - the change must come after the latest linked task was finished (else that task IS the corrections round);
 *  - never while a linked task is still open, and only once per change (cycleKey).
 * `linked` = ProSync tasks with this qb.rid, newest first.
 */
export function revisionDecision(
    linked: { _id: any; draftingStatus?: string; completedAt?: any; updatedAt?: any; createdAt?: any; qb?: { cycleKey?: string } }[],
    change: { detectedAt: any } | null
): { create: boolean; key: string; reason: string } {
    if (!linked.length) return { create: false, key: "", reason: "no linked ProSync task" };
    if (!change?.detectedAt) return { create: false, key: "", reason: "status change not seen by the sync yet" };
    const key = `corr:${new Date(change.detectedAt).toISOString()}`;
    if (linked.some((t) => t.qb?.cycleKey === key)) return { create: false, key, reason: "revision already created for this request" };
    if (linked.some((t) => isOpenProsync(t.draftingStatus))) return { create: false, key, reason: "a linked ProSync task is still open" };
    const latest = linked[0];
    const finished = new Date(latest.completedAt || latest.updatedAt || latest.createdAt || 0).getTime();
    if (new Date(change.detectedAt).getTime() <= finished) return { create: false, key, reason: "corrections came before the latest task was finished" };
    return { create: true, key, reason: "corrections requested after delivery" };
}

/**
 * What to do with a QuickBase due date on a linked open task:
 *  - "none":   no QB date, or already applied;
 *  - "record": QB date equals the task's Due Date — just remember it (no history entry);
 *  - "revise": QB date differs — overwrite the Due Date + history "Changed in QuickBase" (the ProSync End Date is untouched).
 */
export function dueDecision(task: { dueDateByClient?: any; revisedDueDate?: any; qb?: { due?: any } }, qbDue: any): "none" | "record" | "revise" {
    const q = istDay(qbDue);
    if (!q) return "none";
    if (istDay(task.qb?.due) === q) return "none";
    const current = istDay(task.dueDateByClient);
    return current === q ? "record" : "revise";
}
