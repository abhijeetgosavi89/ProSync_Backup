/**
 * Backfill `task.qb` links: pairs existing Thermal Systems ProSync tasks with the QuickBase tasks they were
 * typed in from, so revisions, due-date changes and comments can follow them later.
 *
 *   DRY RUN (default — reads only, writes a CSV report):
 *     npx ts-node --transpile-only src/scripts/qb_backfill_links.ts [--since 2026-02-01]
 *
 *   APPLY (writes ONLY task.qb on tasks that have no link yet; run after reviewing the dry-run report):
 *     npx ts-node --transpile-only src/scripts/qb_backfill_links.ts --apply [--since 2026-02-01]
 *
 * QuickBase is only read (API_DoQuery). The QuickBase account name and password are never printed.
 * QB tasks come from the local copy (qb_records) when the sync has filled it, otherwise straight from QuickBase.
 */
import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import Task from "../models/taskModel/task.model";
import { QbRecord } from "../models/quickbaseModel/quickbase.model";
import { QuickbaseClient } from "../services/quickbase/client";
import { quickbaseConfigProblem, readQuickbaseConfig, TASK_FIELD_LABELS } from "../services/quickbase/config";
import { convertValue, parseAppTables, parseRecords, parseTableSchema } from "../services/quickbase/parse";
import { loadClientProjects, pickProject } from "../services/quickbase/match";
import { getAutomationSettings, mapQbTask, orderFamily } from "../services/quickbase/mapping";
import { extraFamily } from "../services/quickbase/forTask";
import { buildQbLink, pairTasks, QbCandidate, QbNamedTask, PsCandidate } from "../services/quickbase/link";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const argVal = (k: string) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : undefined;
};
const SINCE = argVal("--since") || "2026-02-01";
if (!/^\d{4}-\d{2}-\d{2}$/.test(SINCE)) throw new Error("--since must be YYYY-MM-DD");

/** Order types used in ProSync for the same kind of work but not in the default mapping (history, 2026). */
const EXTRA_FAMILY = extraFamily; // shared with the task panel (services/quickbase/forTask.ts)

const plain = (v: any) => (v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v) ? v.user ?? v.name ?? JSON.stringify(v) : Array.isArray(v) ? v.map((x: any) => x?.user ?? x).join(", ") : v);

/** QB tasks created since SINCE: local copy first, QuickBase (read-only) otherwise. */
async function loadQbTasks(): Promise<{ rid: number; dateCreated: Date; task: QbNamedTask }[]> {
    const since = new Date(`${SINCE}T00:00:00Z`);
    const local: any[] = await QbRecord.find({ table: "tasks", deletedAt: null, dateCreated: { $gte: since } }, { rid: 1, dateCreated: 1, task: 1 }).lean();
    if (local.length) {
        console.log(`QuickBase tasks from the local copy (qb_records): ${local.length}`);
        return local.map((d) => ({ rid: d.rid, dateCreated: d.dateCreated, task: d.task || {} }));
    }
    const cfg = readQuickbaseConfig();
    const problem = quickbaseConfigProblem(cfg);
    if (problem) throw new Error(problem);
    const qb = new QuickbaseClient(cfg);
    const tables = parseAppTables(await qb.call(cfg.appId, "API_GetSchema"));
    const tdb = tables.find((t) => t.key === "tasks")?.dbid;
    if (!tdb) throw new Error("QuickBase tasks table not found");
    const schema = parseTableSchema(await qb.call(tdb, "API_GetSchema"));
    const byLabel = new Map(schema.fields.map((f: any) => [String(f.label).toLowerCase(), f]));
    const want: Record<string, any> = {};
    for (const [k, label] of Object.entries(TASK_FIELD_LABELS)) {
        const f = byLabel.get(label.toLowerCase());
        if (f) want[k] = f;
    }
    const [y, m, d] = SINCE.split("-");
    const query = `{1.OAF.'${m}-${d}-${y}'}`;
    const clist = [...new Set([1, 2, 3, ...Object.values(want).map((f: any) => f.fid)])].join(".");
    const out: { rid: number; dateCreated: Date; task: QbNamedTask }[] = [];
    for (let skip = 0; ; skip += 200) {
        const page = parseRecords(await qb.call(tdb, "API_DoQuery", { query, clist, slist: 3, options: `num-200.skp-${skip}`, fmt: "structured" }));
        for (const r of page.records) {
            const task: any = {};
            for (const [k, f] of Object.entries(want)) task[k] = plain(convertValue(r.raw[String((f as any).fid)] ?? "", f, page.users)) ?? null;
            const dc = convertValue(r.raw["1"] ?? "", { fid: 1, type: "timestamp" } as any, page.users);
            out.push({ rid: r.rid, dateCreated: dc instanceof Date ? dc : new Date(0), task });
        }
        if (page.records.length < 200) break;
    }
    console.log(`QuickBase tasks read directly from QuickBase (read-only, ${qb.requestCount} requests): ${out.length}`);
    return out;
}

const csv = (v: any) => {
    const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function main() {
    const uri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    if (!uri) throw new Error("No database URI in .env");
    // autoIndex off: a dry run must not build indexes on the database (the backend builds them on deploy)
    await mongoose.connect(uri, { autoIndex: false });
    console.log(`Mode: ${APPLY ? "APPLY (writes task.qb on unlinked tasks)" : "DRY RUN (no writes)"} · QB tasks created since ${SINCE}`);

    const settings = await getAutomationSettings();
    const qbTasks = await loadQbTasks();
    const projects = await loadClientProjects();
    console.log(`ProSync Thermal projects: ${projects.length}`);

    const qbCands: QbCandidate[] = [];
    const projHow = new Map<number, string>();
    for (const q of qbTasks) {
        const m = pickProject(q.task, projects);
        if (m) projHow.set(q.rid, m.how);
        qbCands.push({ rid: q.rid, dateCreated: q.dateCreated, task: q.task, projectId: m ? String(m.project._id) : "", orderType: mapQbTask(q.task, settings.mapping)?.orderType || "", orderFamily: [...orderFamily(q.task.taskType, settings.mapping), ...EXTRA_FAMILY(q.task.taskType)] });
    }

    const projectIds = [...new Set(qbCands.map((q) => q.projectId).filter(Boolean))].map((id) => new mongoose.Types.ObjectId(id));
    const psTasks: any[] = await Task.find(
        { "project._id": { $in: projectIds }, createdAt: { $gte: new Date(new Date(`${SINCE}T00:00:00Z`).getTime() - 3 * 86400000) } },
        { _id: 1, createdAt: 1, "project._id": 1, "project.projectNumber": 1, "project.projectName": 1, orderType: 1, taskType: 1, "qb.rid": 1, draftingStatus: 1 }
    ).lean();
    const psCands: PsCandidate[] = psTasks.map((t) => ({
        _id: String(t._id),
        createdAt: t.createdAt,
        projectId: String(t.project?._id || ""),
        orderType: t.orderType || [],
        taskType: t.taskType,
        linkedRid: t.qb?.rid ?? null,
    }));
    const alreadyLinked = new Set(psTasks.filter((t) => t.qb?.rid).map((t) => t.qb.rid));
    const { pairs, ambiguous, unmatched } = pairTasks(qbCands.filter((q) => !alreadyLinked.has(q.rid)), psCands);

    const psById = new Map(psTasks.map((t) => [String(t._id), t]));
    const qbByRid = new Map(qbTasks.map((q) => [q.rid, q]));
    const rows: string[] = [["Result", "QB Record ID", "QB created", "QB job", "QB billing no", "QB task type", "QB status", "Project matched by", "ProSync task id", "ProSync project no", "ProSync project", "ProSync order type", "ProSync status", "ProSync created", "Note"].join(",")];
    for (const p of pairs) {
        const q = qbByRid.get(p.rid)!;
        const t = psById.get(p.taskId);
        rows.push(["LINK", p.rid, q.dateCreated, q.task.jobName, q.task.billingNumber, q.task.taskType, q.task.status, projHow.get(p.rid), p.taskId, t?.project?.projectNumber, t?.project?.projectName, (t?.orderType || []).join(" + "), t?.draftingStatus, t?.createdAt, p.how].map(csv).join(","));
    }
    for (const a of ambiguous) {
        const q = qbByRid.get(a.rid)!;
        rows.push(["AMBIGUOUS", a.rid, q.dateCreated, q.task.jobName, q.task.billingNumber, q.task.taskType, q.task.status, projHow.get(a.rid), "", "", "", "", "", "", a.reason].map(csv).join(","));
    }
    for (const rid of unmatched) {
        const q = qbByRid.get(rid)!;
        const note = projHow.get(rid) ? "project found, no ProSync task within -3/+10 days with the same order type" : "no ProSync project matched";
        rows.push(["NOT LINKED", rid, q.dateCreated, q.task.jobName, q.task.billingNumber, q.task.taskType, q.task.status, projHow.get(rid) || "", "", "", "", "", "", "", note].map(csv).join(","));
    }

    const outDir = path.resolve(process.cwd(), "..", "Reports");
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, `QB_Backfill_Links_${APPLY ? "applied" : "dryrun"}_${new Date().toISOString().slice(0, 10)}.csv`);
    fs.writeFileSync(outFile, rows.join("\n"), "utf8");

    console.log(`\nQB tasks: ${qbTasks.length} · already linked: ${alreadyLinked.size} · project matched: ${projHow.size}`);
    console.log(`Would link: ${pairs.length} · ambiguous (left alone): ${ambiguous.length} · not linked: ${unmatched.length}`);
    console.log(`Report: ${outFile}`);

    if (APPLY && pairs.length) {
        let written = 0;
        for (const p of pairs) {
            const q = qbByRid.get(p.rid)!;
            // only tasks still without a link; never touches any other field
            const r = await Task.updateOne({ _id: p.taskId, "qb.rid": { $exists: false } }, { $set: { qb: buildQbLink(p.rid, q.task, "backfill", 0), taskNo: p.rid } });
            written += r.modifiedCount || 0;
        }
        console.log(`Written: ${written} task links`);
    }
    await mongoose.disconnect();
}

main().catch(async (e) => {
    console.error("Backfill failed:", e?.message || e);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
});
