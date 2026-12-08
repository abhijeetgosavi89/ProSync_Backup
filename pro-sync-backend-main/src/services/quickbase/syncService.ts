/**
 * Quickbase → ProSync sync (read-only on the Quickbase side).
 *
 * Every run:
 *  1. Lists the app's tables and each table's fields (so new Quickbase fields are picked up automatically).
 *  2. For each table, fetches records whose Date Modified is after (last successful run − 10 min overlap).
 *     The first run has no watermark, so it copies everything. Pages are walked by Record ID, and the
 *     position is saved after every page, so an interrupted run resumes where it stopped.
 *  3. Hourly: re-reads every open task. Totals and looked-up values (hours, team lead, ...) are
 *     recalculated by Quickbase without changing the task's Date Modified, so step 2 alone would miss them.
 *  4. Nightly (01:00–05:59 IST): compares the full list of Record IDs on both sides. Records gone from
 *     Quickbase are marked deleted; records Quickbase has that we don't are fetched.
 *
 * Only one run happens at a time across all PM2 workers (lock in qb_sync_state).
 */
import os from "os";
import crypto from "crypto";
import moment from "moment-timezone";
import { QuickbaseClient } from "./client";
import { getAutomationSettings } from "./mapping";
import { minutesIntoWindow } from "./window";
import {
    DEFAULT_PAGE_SIZE,
    historyCutoff,
    keepFields,
    PAGE_SIZE,
    QB_FID,
    QuickbaseConfig,
    quickbaseConfigProblem,
    readQuickbaseConfig,
    TASK_CLOSED_STATUSES,
    TASK_FIELD_LABELS,
} from "./config";
import {
    convertValue,
    isUiOnlyField,
    parseAppTables,
    parseLogField,
    parseRecords,
    parseTableSchema,
    QbFieldDef,
    QbTableSchema,
    QuickbaseApiError,
    RawRecord,
} from "./parse";
import { QbChange, QbComment, QbField, QbRecord, QbSyncState } from "../../models/quickbaseModel/quickbase.model";

const OVERLAP_MS = 10 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const OPEN_REFRESH_MS = 60 * 60 * 1000;
const RECONCILE_GAP_MS = 20 * 60 * 60 * 1000;
const GLOBAL = "__global__";
/** Quickbase "report too large" — retry the page with fewer rows. */
const TOO_LARGE_CODES = new Set([75]);
/** Don't mark records deleted if more than this share of the table seems to have vanished (likely an access change, not deletions). */
const MAX_DELETE_SHARE = 0.2;

export interface SyncOptions {
    reason?: string;
    reconcile?: boolean; // force the deletion / missing-record check now
    refreshOpen?: boolean; // force the open-task refresh now
    tables?: string[]; // limit this run to some tables
}

export interface TableRunResult {
    table: string;
    fetched: number;
    created: number;
    updated: number;
    deleted: number;
    newComments: number;
    error?: string;
}

export interface SyncRunResult {
    status: "ok" | "partial" | "failed" | "skipped";
    reason?: string;
    startedAt: Date;
    finishedAt: Date;
    requests: number;
    tables: TableRunResult[];
    message?: string;
}

interface TableCtx {
    key: string;
    dbid: string;
    schema: QbTableSchema;
    fields: Map<number, QbFieldDef>;
    stored: QbFieldDef[];
    clist: string;
    pageSize: number;
    initialized: boolean;
    taskFids?: Record<string, number>;
    result: TableRunResult;
}

let client: QuickbaseClient | null = null;
let clientKey = "";
let running = false;
const lockOwner = `${os.hostname()}:${process.pid}:${crypto.randomBytes(4).toString("hex")}`;

function getClient(cfg: QuickbaseConfig): QuickbaseClient {
    const key = `${cfg.realm}|${cfg.username}|${crypto.createHash("sha1").update(cfg.password).digest("hex")}|${cfg.appToken || ""}`;
    if (!client || key !== clientKey) {
        client = new QuickbaseClient(cfg);
        clientKey = key;
    }
    return client;
}

export function isSyncRunningHere() {
    return running;
}

// ─── Lock ────────────────────────────────────────────────────────────────

async function acquireLock(): Promise<boolean> {
    const now = new Date();
    try {
        const doc: any = await QbSyncState.findOneAndUpdate(
            { key: GLOBAL, $or: [{ lockUntil: null }, { lockUntil: { $exists: false } }, { lockUntil: { $lt: now } }] },
            { $set: { lockOwner, lockUntil: new Date(now.getTime() + LOCK_MS) } },
            { upsert: true, new: true }
        ).lean();
        return doc?.lockOwner === lockOwner;
    } catch (e: any) {
        if (e?.code === 11000) return false; // someone else holds it
        throw e;
    }
}

async function extendLock(): Promise<void> {
    const r = await QbSyncState.updateOne({ key: GLOBAL, lockOwner }, { $set: { lockUntil: new Date(Date.now() + LOCK_MS) } });
    if (r.matchedCount === 0) throw new Error("Lost the Quickbase sync lock to another worker; stopping this run");
}

async function releaseLock(): Promise<void> {
    await QbSyncState.updateOne({ key: GLOBAL, lockOwner }, { $set: { lockUntil: null } });
}

// ─── Main entry ──────────────────────────────────────────────────────────

export async function runQuickbaseSync(opts: SyncOptions = {}): Promise<SyncRunResult> {
    const startedAt = new Date();
    const skipped = (message: string): SyncRunResult => ({ status: "skipped", reason: opts.reason, startedAt, finishedAt: new Date(), requests: 0, tables: [], message });

    const cfg = readQuickbaseConfig();
    const problem = quickbaseConfigProblem(cfg);
    if (problem) return skipped(problem);
    if (running) return skipped("A sync is already running in this worker");
    running = true;
    try {
        if (!(await acquireLock())) return skipped("Another worker is already syncing");

        const qb = getClient(cfg);
        const requestsBefore = qb.requestCount;
        const results: TableRunResult[] = [];
        let fatal: string | undefined;

        try {
            const appTables = parseAppTables(await qb.call(cfg.appId, "API_GetSchema"));
            const wanted = opts.tables?.length ? opts.tables : cfg.tables;
            const tables = wanted ? appTables.filter((t) => wanted.includes(t.key)) : appTables;

            const globalState: any = await QbSyncState.findOne({ key: GLOBAL }).lean();
            const istHour = moment.tz("Asia/Kolkata").hour();
            const lastReconcile = globalState?.lastReconcileAt ? new Date(globalState.lastReconcileAt).getTime() : 0;
            // The full check runs in the quiet hours (01:00–05:59 IST). When working hours are set, the cron doesn't run then,
            // so it runs in the first two hours after the window opens instead.
            const win = (await getAutomationSettings().catch(() => null))?.syncWindow;
            const intoWindow = minutesIntoWindow(win);
            const reconcileSlot = win?.enabled ? intoWindow !== null && intoWindow < 120 : istHour >= 1 && istHour < 6;
            const doReconcile = opts.reconcile || (Date.now() - lastReconcile > RECONCILE_GAP_MS && reconcileSlot);

            for (const t of tables) {
                const result: TableRunResult = { table: t.key, fetched: 0, created: 0, updated: 0, deleted: 0, newComments: 0 };
                results.push(result);
                try {
                    await extendLock();
                    const ctx = await loadTable(qb, t.key, t.dbid, result);
                    await incrementalPass(qb, ctx, cfg);

                    if (t.key === "tasks" && ctx.initialized) {
                        const st: any = await QbSyncState.findOne({ key: t.key }).lean();
                        const last = st?.lastOpenRefreshAt ? new Date(st.lastOpenRefreshAt).getTime() : 0;
                        if (opts.refreshOpen || Date.now() - last > OPEN_REFRESH_MS) await refreshOpenTasks(qb, ctx, cfg);
                    }
                    if (doReconcile && ctx.initialized) await reconcile(qb, ctx, cfg);

                    await QbSyncState.updateOne(
                        { key: t.key },
                        { $set: { lastRunAt: new Date(), lastFetched: result.fetched, lastError: null } }
                    );
                } catch (e: any) {
                    if (/Lost the Quickbase sync lock/.test(e?.message)) throw e;
                    result.error = errorText(e);
                    await QbSyncState.updateOne(
                        { key: t.key },
                        { $set: { dbid: t.dbid, lastRunAt: new Date(), lastError: result.error, lastErrorAt: new Date() } },
                        { upsert: true }
                    );
                    // A sign-in failure will fail every table the same way; stop early.
                    if (e instanceof QuickbaseApiError && e.action === "API_Authenticate") throw e;
                }
            }
            if (doReconcile) await QbSyncState.updateOne({ key: GLOBAL }, { $set: { lastReconcileAt: new Date() } });
        } catch (e) {
            fatal = errorText(e);
        }

        const failedTables = results.filter((r) => r.error).length;
        const run: SyncRunResult = {
            status: fatal ? "failed" : failedTables ? "partial" : "ok",
            reason: opts.reason,
            startedAt,
            finishedAt: new Date(),
            requests: qb.requestCount - requestsBefore,
            tables: results,
            message: fatal,
        };
        await QbSyncState.updateOne(
            { key: GLOBAL },
            {
                $set: {
                    lastRun: run,
                    lastRunAt: run.finishedAt,
                    ...(run.status === "ok" ? { lastSuccessAt: run.finishedAt, lastError: null } : { lastError: fatal || `${failedTables} table(s) failed`, lastErrorAt: run.finishedAt }),
                },
            }
        );
        await releaseLock();
        return run;
    } finally {
        running = false;
    }
}

function errorText(e: unknown): string {
    if (e instanceof QuickbaseApiError) return e.message;
    if (e instanceof Error) return e.message;
    return String(e);
}

// ─── Table setup ─────────────────────────────────────────────────────────

async function loadTable(qb: QuickbaseClient, key: string, dbid: string, result: TableRunResult): Promise<TableCtx> {
    const schema = parseTableSchema(await qb.call(dbid, "API_GetSchema"));
    const fields = new Map(schema.fields.map((f) => [f.fid, f]));
    const stored = keepFields(key, schema.fields.filter((f) => !isUiOnlyField(f)));
    const now = new Date();

    if (schema.fields.length) {
        await QbField.bulkWrite(
            schema.fields.map((f) => ({
                updateOne: {
                    filter: { table: key, fid: f.fid },
                    update: { $set: { dbid, label: f.label, type: f.type, mode: f.mode, appendOnly: f.appendOnly, parentTable: f.parentTable, stored: !isUiOnlyField(f), updatedAt: now } },
                    upsert: true,
                },
            })),
            { ordered: false }
        );
    }

    const state: any = await QbSyncState.findOneAndUpdate(
        { key },
        { $set: { dbid, label: schema.name } },
        { upsert: true, new: true }
    ).lean();

    let taskFids: Record<string, number> | undefined;
    if (key === "tasks") {
        const byLabel = new Map(schema.fields.map((f) => [f.label.toLowerCase(), f.fid]));
        taskFids = {};
        for (const [name, label] of Object.entries(TASK_FIELD_LABELS)) {
            const fid = byLabel.get(label.toLowerCase());
            if (fid) taskFids[name] = fid;
        }
    }

    return {
        key,
        dbid,
        schema,
        fields,
        stored,
        clist: stored.map((f) => f.fid).join("."),
        pageSize: PAGE_SIZE[key] || DEFAULT_PAGE_SIZE,
        initialized: !!state?.initialized,
        taskFids,
        result,
    };
}

// ─── Fetching ────────────────────────────────────────────────────────────

/** Fetch one page of records with Record ID > afterRid matching `query`, sorted by Record ID. Shrinks the page if Quickbase says it's too large. */
async function fetchPage(qb: QuickbaseClient, ctx: TableCtx, query: string | null, afterRid: number, clist = ctx.clist) {
    const q = [query ? `(${query})` : null, `{${QB_FID.recordId}.GT.${afterRid}}`].filter(Boolean).join("AND");
    for (;;) {
        try {
            const body = await qb.call(ctx.dbid, "API_DoQuery", {
                query: q,
                clist,
                slist: QB_FID.recordId,
                options: `num-${ctx.pageSize}.sortorder-A`,
                fmt: "structured",
            });
            return parseRecords(body);
        } catch (e) {
            if (e instanceof QuickbaseApiError && TOO_LARGE_CODES.has(e.code) && ctx.pageSize > 10) {
                ctx.pageSize = Math.max(10, Math.floor(ctx.pageSize / 2));
                continue;
            }
            throw e;
        }
    }
}

/** Walk every record matching `query`, saving each page. `onPage` runs after each page is stored. */
async function walk(qb: QuickbaseClient, ctx: TableCtx, cfg: QuickbaseConfig, query: string | null, startRid: number, onPage?: (lastRid: number) => Promise<void>) {
    let lastRid = startRid;
    for (;;) {
        const page = await fetchPage(qb, ctx, query, lastRid);
        if (!page.records.length) return;
        await storePage(ctx, cfg, page.records, page.users);
        ctx.result.fetched += page.records.length;
        lastRid = page.records[page.records.length - 1].rid;
        if (onPage) await onPage(lastRid);
        await extendLock();
        if (page.records.length < ctx.pageSize) return;
    }
}

async function incrementalPass(qb: QuickbaseClient, ctx: TableCtx, cfg: QuickbaseConfig) {
    const state: any = await QbSyncState.findOne({ key: ctx.key }).lean();
    let pass = state?.pass?.kind === "incremental" ? state.pass : null;
    if (!pass) {
        const wm = state?.watermark ? new Date(state.watermark).getTime() : 0;
        pass = { kind: "incremental", since: wm ? new Date(wm - OVERLAP_MS) : null, startedAt: new Date(), lastRid: 0 };
        await QbSyncState.updateOne({ key: ctx.key }, { $set: { pass } });
    }
    const since = pass.since ? new Date(pass.since).getTime() : 0;
    // First copy of a big history table: only rows created since the cutoff (QB_HISTORY_DAYS), not years of old rows.
    const cutoff = !since ? historyCutoff(ctx.key, cfg) : null;
    const query = since ? `{${QB_FID.dateModified}.OAF.${since}}` : cutoff ? `{${QB_FID.dateCreated}.OAF.${cutoff.getTime()}}` : null;

    await walk(qb, ctx, cfg, query, pass.lastRid || 0, async (lastRid) => {
        await QbSyncState.updateOne({ key: ctx.key }, { $set: { "pass.lastRid": lastRid } });
    });

    const localCount = await QbRecord.countDocuments({ table: ctx.key, deletedAt: null });
    await QbSyncState.updateOne(
        { key: ctx.key },
        { $set: { watermark: pass.startedAt, initialized: true, lastSuccessAt: new Date(), localCount }, $unset: { pass: 1 } }
    );
    ctx.initialized = true;
}

async function refreshOpenTasks(qb: QuickbaseClient, ctx: TableCtx, cfg: QuickbaseConfig) {
    const statusFid = ctx.taskFids?.status;
    if (!statusFid) return;
    const query = TASK_CLOSED_STATUSES.map((s) => `{${statusFid}.XEX.'${s}'}`).join("AND");
    await walk(qb, ctx, cfg, query, 0);
    await QbSyncState.updateOne({ key: ctx.key }, { $set: { lastOpenRefreshAt: new Date() } });
}

async function reconcile(qb: QuickbaseClient, ctx: TableCtx, cfg: QuickbaseConfig) {
    // 1. Every Record ID Quickbase has (Record ID column only, large pages).
    const remote = new Set<number>();
    const idCtx: TableCtx = { ...ctx, pageSize: 5000 };
    let lastRid = 0;
    // History tables only keep recent rows, so compare only those (older stored rows are neither "gone" nor "missing").
    const cutoff = historyCutoff(ctx.key, cfg);
    const cutQuery = cutoff ? `{${QB_FID.dateCreated}.OAF.${cutoff.getTime()}}` : null;
    for (;;) {
        const page = await fetchPage(qb, idCtx, cutQuery, lastRid, String(QB_FID.recordId));
        page.records.forEach((r) => remote.add(r.rid));
        if (!page.records.length || page.records.length < idCtx.pageSize) break;
        lastRid = page.records[page.records.length - 1].rid;
        await extendLock();
    }

    const local: any[] = await QbRecord.find({ table: ctx.key, deletedAt: null, ...(cutoff ? { dateCreated: { $gte: cutoff } } : {}) }, { rid: 1, _id: 0 }).lean();
    const localSet = new Set(local.map((r) => r.rid));
    const gone = local.map((r) => r.rid).filter((rid) => !remote.has(rid));
    const missing = [...remote].filter((rid) => !localSet.has(rid));
    const now = new Date();
    let note: string | null = null;

    // 2. Mark deletions — unless so many vanished that it's more likely an access change.
    if (gone.length && (remote.size === 0 || gone.length > Math.max(50, local.length * MAX_DELETE_SHARE))) {
        note = `Deletion check skipped: ${gone.length} of ${local.length} records are no longer visible in Quickbase. Check the Quickbase account's access before trusting this table.`;
    } else if (gone.length) {
        await QbRecord.updateMany({ table: ctx.key, rid: { $in: gone } }, { $set: { deletedAt: now } });
        await QbChange.insertMany(gone.map((rid) => ({ table: ctx.key, rid, kind: "deleted", detectedAt: now })));
        ctx.result.deleted += gone.length;
    }

    // 3. Fetch anything Quickbase has that we don't (should be rare; self-heals any missed update).
    for (let i = 0; i < missing.length; i += 100) {
        const chunk = missing.slice(i, i + 100);
        await walk(qb, ctx, cfg, chunk.map((rid) => `{${QB_FID.recordId}.EX.${rid}}`).join("OR"), 0);
    }

    await QbSyncState.updateOne(
        { key: ctx.key },
        { $set: { remoteCount: remote.size, localCount: local.length - (note ? 0 : gone.length) + missing.length, lastReconcileAt: now, ...(note ? { lastError: note, lastErrorAt: now } : {}) } }
    );
    if (note) throw new Error(note);
}

// ─── Storing ─────────────────────────────────────────────────────────────

const comparable = (v: any): string => (v === undefined || v === null ? "" : v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v));

function display(v: any): any {
    if (v instanceof Date) return v;
    if (Array.isArray(v)) return v.map((x) => x?.user ?? x).join(", ");
    if (v && typeof v === "object") return v.user ?? v.name ?? JSON.stringify(v);
    return v ?? null;
}

async function storePage(ctx: TableCtx, cfg: QuickbaseConfig, records: RawRecord[], users: Record<string, string>) {
    const now = new Date();
    const rids = records.map((r) => r.rid);
    const existing: any[] = ctx.initialized
        ? await QbRecord.find({ table: ctx.key, rid: { $in: rids } }, { rid: 1, f: 1, deletedAt: 1, _id: 0 }).lean()
        : [];
    const existingByRid = new Map(existing.map((d) => [d.rid, d]));

    const recordOps: any[] = [];
    const commentOps: any[] = [];
    const commentRid: number[] = []; // commentOps index → rid
    const liveHashes = new Map<number, Set<string>>();
    const changeDrafts = new Map<number, any>();

    for (const rec of records) {
        const f: Record<string, any> = {};
        const parents: Record<string, number> = {};
        for (const def of ctx.stored) {
            const raw = rec.raw[String(def.fid)];
            if (raw === undefined) continue;
            const value = convertValue(raw, def, users);
            if (value === undefined) continue;
            f[String(def.fid)] = value;
            if (def.parentTable && typeof value === "number") parents[def.parentTable] = value;

            if (def.appendOnly && typeof value === "string") {
                const hashes = liveHashes.get(rec.rid) || new Set<string>();
                liveHashes.set(rec.rid, hashes);
                for (const entry of parseLogField(value, cfg.timezone, `${ctx.key}|${rec.rid}|${def.fid}`)) {
                    hashes.add(entry.hash);
                    commentOps.push({
                        updateOne: {
                            filter: { hash: entry.hash },
                            update: {
                                $setOnInsert: { hash: entry.hash, table: ctx.key, rid: rec.rid, fid: def.fid, field: def.label, at: entry.at, stamp: entry.stamp, author: entry.author, text: entry.text, firstSeenAt: now },
                                $set: { deletedAt: null },
                            },
                            upsert: true,
                        },
                    });
                    commentRid.push(rec.rid);
                }
            }
        }

        const set: Record<string, any> = {
            f,
            parents,
            dateCreated: f[String(QB_FID.dateCreated)] instanceof Date ? f[String(QB_FID.dateCreated)] : undefined,
            dateModified: f[String(QB_FID.dateModified)] instanceof Date ? f[String(QB_FID.dateModified)] : undefined,
            syncedAt: now,
            deletedAt: null,
        };
        if (set.dateCreated === undefined) delete set.dateCreated;
        if (set.dateModified === undefined) delete set.dateModified;
        if (ctx.taskFids) {
            const task: Record<string, any> = { rid: rec.rid };
            for (const [name, fid] of Object.entries(ctx.taskFids)) {
                const v = f[String(fid)];
                if (v !== undefined) task[name] = display(v);
            }
            set.task = task;
            set.search = [task.jobName, task.billingNumber, task.projectNumber, task.relatedJob, task.scope, task.taskType, `#${rec.rid}`]
                .filter(Boolean)
                .join(" | ")
                .toLowerCase();
        }
        recordOps.push({ updateOne: { filter: { table: ctx.key, rid: rec.rid }, update: { $set: set, $setOnInsert: { firstSeenAt: now } }, upsert: true } });

        // Change detection (skipped during the first full copy, which would list every record as "new").
        if (ctx.initialized) {
            const prev = existingByRid.get(rec.rid);
            if (!prev || prev.deletedAt) {
                changeDrafts.set(rec.rid, { table: ctx.key, rid: rec.rid, kind: "created", detectedAt: now, dateModified: set.dateModified, changes: [], newComments: 0, summary: summarize(ctx, set) });
            } else {
                const changes: any[] = [];
                for (const def of ctx.stored) {
                    if (def.appendOnly || def.mode === "virtual" || def.fid === QB_FID.dateModified || def.fid === QB_FID.lastModifiedBy) continue;
                    const key = String(def.fid);
                    const before = prev.f?.[key];
                    const after = f[key];
                    if (comparable(before) !== comparable(after)) changes.push({ fid: def.fid, label: def.label, from: display(before), to: display(after) });
                }
                changeDrafts.set(rec.rid, { table: ctx.key, rid: rec.rid, kind: "updated", detectedAt: now, dateModified: set.dateModified, changes, newComments: 0, summary: summarize(ctx, set) });
            }
        }
    }

    if (recordOps.length) {
        const r = await QbRecord.bulkWrite(recordOps, { ordered: false });
        if (ctx.initialized) ctx.result.created += r.upsertedCount;
    }

    if (commentOps.length) {
        const r = await QbComment.bulkWrite(commentOps, { ordered: false });
        const upserted: Record<string, any> = (r as any).upsertedIds || {};
        for (const idx of Object.keys(upserted)) {
            const rid = commentRid[Number(idx)];
            const draft = changeDrafts.get(rid);
            if (draft) draft.newComments++;
            if (ctx.initialized) ctx.result.newComments++;
        }
    }

    // Entries that vanished from a log (someone edited the log in Quickbase) are flagged, not deleted.
    if (ctx.initialized && liveHashes.size) {
        const stored: any[] = await QbComment.find({ table: ctx.key, rid: { $in: [...liveHashes.keys()] }, deletedAt: null }, { hash: 1, rid: 1, _id: 0 }).lean();
        const gone = stored.filter((c) => !liveHashes.get(c.rid)?.has(c.hash)).map((c) => c.hash);
        if (gone.length) await QbComment.updateMany({ hash: { $in: gone } }, { $set: { deletedAt: now } });
    }

    const changes = [...changeDrafts.values()].filter((c) => c.kind === "created" || c.changes.length || c.newComments);
    if (changes.length) {
        await QbChange.insertMany(changes, { ordered: false });
        ctx.result.updated += changes.filter((c) => c.kind === "updated").length;
    }
}

function summarize(ctx: TableCtx, set: Record<string, any>): string {
    if (set.task) return [set.task.jobName, set.task.scope, set.task.taskType, set.task.status].filter(Boolean).join(" · ");
    if (set.parents?.tasks) return `Task #${set.parents.tasks}`;
    if (set.parents?.task_documents) return `Task document #${set.parents.task_documents}`;
    return ctx.schema.name;
}
