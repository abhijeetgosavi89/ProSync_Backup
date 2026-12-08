/**
 * Database side of the QuickBase panel's Files and Time cards tabs. Reads only the local copy (qb_records).
 * "scope=project" collects the files of every QuickBase task linked to ProSync tasks of the same project.
 */
import Task from "../../models/taskModel/task.model";
import { QbRecord, QbSyncState } from "../../models/quickbaseModel/quickbase.model";
import { isObjectId } from "./forTaskService";
import { shapeDocuments, shapeTimeCards, QbRec } from "./taskFiles";

const realm = () => process.env.QB_REALM || "smarthub.quickbase.com";

/** The QuickBase task numbers a ProSync task (or its whole project) is tied to. */
async function ridsFor(taskId: string, scope: "task" | "project"): Promise<number[]> {
    if (!isObjectId(taskId)) return [];
    const t: any = await Task.findById(taskId).select("qb.rid taskNo project._id").lean();
    if (!t) return [];
    const own = [Number(t.qb?.rid) || Number(t.taskNo) || 0].filter((n) => n > 0);
    if (scope === "task" || !t.project?._id) return own;
    const siblings: any[] = await Task.find({ "project._id": t.project._id, $or: [{ "qb.rid": { $gt: 0 } }, { taskNo: { $gt: 0 } }] }).select("qb.rid taskNo").limit(300).lean();
    return [...new Set([...own, ...siblings.map((s) => Number(s.qb?.rid) || Number(s.taskNo) || 0).filter((n) => n > 0)])];
}

/** Is a table being copied at all? Lets the panel say "not synced yet" instead of "no files". */
async function tableState(key: string) {
    const st: any = await QbSyncState.findOne({ key }).select("initialized lastSuccessAt pass").lean();
    return { enabled: !!st, initialized: !!st?.initialized, copyInProgress: !!st?.pass, lastSuccessAt: st?.lastSuccessAt || null };
}

export async function taskFiles(taskId: string, scope: "task" | "project" = "task") {
    const rids = await ridsFor(taskId, scope);
    const state = await tableState("task_documents");
    if (!rids.length) return { rids, scope, state, documents: [] };
    const docs = (await QbRecord.find({ table: "task_documents", deletedAt: null, "parents.tasks": { $in: rids } }, { f: 1, dateCreated: 1, parents: 1 }).limit(500).lean()) as unknown as QbRec[];
    const revs = docs.length
        ? ((await QbRecord.find({ table: "document_revisions", deletedAt: null, "parents.task_documents": { $in: docs.map((d) => d.rid) } }, { f: 1, dateCreated: 1, parents: 1 }).limit(3000).lean()) as unknown as QbRec[])
        : [];
    const documents = shapeDocuments(docs, revs, realm()).map((d) => ({ ...d, taskNo: docs.find((x) => x.rid === d.id)?.parents?.tasks || null }));
    return { rids, scope, state, documents };
}

export async function taskTimeCards(taskId: string) {
    const rids = await ridsFor(taskId, "task");
    const state = await tableState("time_cards");
    if (!rids.length) return { rids, state, rows: [], total: 0, approvedHours: 0, byPerson: [] };
    const cards = (await QbRecord.find({ table: "time_cards", deletedAt: null, "parents.tasks": { $in: rids } }, { f: 1, dateCreated: 1, parents: 1 }).limit(2000).lean()) as unknown as QbRec[];
    return { rids, state, ...shapeTimeCards(cards) };
}
