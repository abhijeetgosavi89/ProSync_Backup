import moment from "moment-timezone";
import mongoose from "mongoose";
import { MaterialCategory, MaterialItem } from "../../models/materialModel/material.models";
import Task from "../../models/taskModel/task.model";
import { parseRange, previousRange, Range } from "../quality/employeeQuality";
import { scopeFor, withLinks } from "./library";

/**
 * Material usage report (Reports → Material Usage, Settings → Material Library → Usage).
 *
 *  A "use" = one task tagged @material CODE (or one of the item's aliases).
 *  It is dated when the tag was FIRST added to that task (earliest comment carrying it;
 *  tasks tagged without a dated comment fall back to the task's created date), so a task
 *  counts once per material, in the month it was first tagged.
 *  Tags that aren't library items are kept as "Not in library" rows.
 */

const IST = "Asia/Kolkata";
export const monthKey = (d: any) => moment.tz(d, IST).format("YYYY-MM");
export function monthsIn(r: Range) {
    const out: string[] = [];
    const m = moment.tz(r.from, IST).startOf("month"), end = moment.tz(r.to, IST);
    while (m.isSameOrBefore(end, "month") && out.length < 36) { out.push(m.format("YYYY-MM")); m.add(1, "month"); }
    return out;
}

export interface TaskRow {
    _id: any; client: string; projectName: string; projectNumber: string; status: string; createdAt?: any;
    materials?: string[]; comments?: { materials?: string[]; createdAt?: any; userName?: string }[];
}
export interface LibItem { _id: any; code: string; codeKey: string; aliasKeys?: string[]; name: string; categoryId?: any; categoryPath?: any[]; tags?: string[]; cover?: any }
export interface UsageFilters { clients?: string[]; category?: string; tag?: string; libraryOnly?: boolean; material?: string }

/** Every (task, tag) with when it was first tagged and by whom. */
export function firstTags(t: TaskRow) {
    const by = new Map<string, { spelling: string; at: Date | null; by: string }>();
    for (const c of t.comments || []) {
        const at = c.createdAt ? new Date(c.createdAt) : null;
        for (const m of c.materials || []) {
            const k = String(m || "").trim().toLowerCase();
            if (!k) continue;
            const cur = by.get(k);
            if (!cur || (at && (!cur.at || at < cur.at))) by.set(k, { spelling: cur?.spelling || String(m).trim(), at, by: c.userName || "" });
        }
    }
    for (const m of t.materials || []) {
        const k = String(m || "").trim().toLowerCase();
        if (k && !by.has(k)) by.set(k, { spelling: String(m).trim(), at: t.createdAt ? new Date(t.createdAt) : null, by: "" });
    }
    for (const v of by.values()) if (!v.at && t.createdAt) v.at = new Date(t.createdAt);
    return by;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const inR = (d: Date | null, r: Range) => !!d && d >= r.from && d <= r.to;

/** Pure: rows + library → the whole report. */
export function buildUsage(rows: TaskRow[], items: LibItem[], cats: { _id: any; name: string; parentId?: any; color?: string }[], range: Range, prev: Range, f: UsageFilters = {}) {
    const byKey = new Map<string, LibItem>();
    for (const i of items) for (const k of [i.codeKey, ...(i.aliasKeys || [])]) if (k) byKey.set(k, i);
    const catName = new Map(cats.map((c) => [String(c._id), c]));
    const clientSet = f.clients?.length ? new Set(f.clients) : null;

    type Use = { task: TaskRow; at: Date; by: string; id: string; item: LibItem | null; spelling: string };
    const cur: Use[] = [], before: Use[] = [];
    for (const t of rows) {
        if (clientSet && !clientSet.has(t.client)) continue;
        // One use per (task, material): aliases collapse onto their item, earliest date wins.
        const per = new Map<string, Use>();
        for (const [k, v] of firstTags(t)) {
            const item = byKey.get(k) || null;
            if (!item && f.libraryOnly) continue;
            if (f.category && !(item?.categoryPath || []).map(String).includes(String(f.category))) continue;
            if (f.tag && !(item?.tags || []).some((x) => x.toLowerCase() === f.tag!.toLowerCase())) continue;
            if (!v.at) continue;
            const id = item ? String(item._id) : `tag:${k}`;
            const u = per.get(id);
            if (!u || v.at < u.at) per.set(id, { task: t, at: v.at, by: v.by, id, item, spelling: item ? item.code : v.spelling });
        }
        for (const u of per.values()) { if (inR(u.at, range)) cur.push(u); else if (inR(u.at, prev)) before.push(u); }
    }

    const months = monthsIn(range);
    const prevCount = new Map<string, number>();
    for (const u of before) prevCount.set(u.id, (prevCount.get(u.id) || 0) + 1);

    const mats = new Map<string, any>();
    const clients = new Map<string, { client: string; tasks: Set<string>; materials: Set<string> }>();
    for (const u of cur) {
        let m = mats.get(u.id);
        if (!m) {
            m = {
                id: u.id, code: u.spelling, name: u.item?.name || "", inLibrary: !!u.item, itemId: u.item?._id || null,
                categoryId: u.item?.categoryId || null, category: u.item?.categoryId ? catName.get(String(u.item.categoryId))?.name || "" : "",
                cover: u.item?.cover || null, tasks: 0, clients: new Set<string>(), first: u.at, last: u.at, byMonth: {} as Record<string, number>, byClient: {} as Record<string, number>,
            };
            mats.set(u.id, m);
        }
        m.tasks++;
        m.clients.add(u.task.client || "—");
        if (u.at < m.first) m.first = u.at;
        if (u.at > m.last) m.last = u.at;
        const mk = monthKey(u.at);
        m.byMonth[mk] = (m.byMonth[mk] || 0) + 1;
        const ck = u.task.client || "—";
        m.byClient[ck] = (m.byClient[ck] || 0) + 1;
        let c = clients.get(ck);
        if (!c) { c = { client: ck, tasks: new Set(), materials: new Set() }; clients.set(ck, c); }
        c.tasks.add(String(u.task._id));
        c.materials.add(u.id);
    }
    const total = cur.length;
    const materials = [...mats.values()].map((m) => {
        const p = prevCount.get(m.id) || 0;
        return { ...m, clients: m.clients.size, share: total ? r1((m.tasks / total) * 100) : 0, prev: p, change: m.tasks - p, changePct: p ? r1(((m.tasks - p) / p) * 100) : null };
    }).sort((a, b) => b.tasks - a.tasks || a.code.localeCompare(b.code));
    // Materials used last period but not this one still show as "falling".
    const gone = [...prevCount.entries()].filter(([id]) => !mats.has(id)).map(([id, p]) => {
        const u = before.find((x) => x.id === id)!;
        return { id, code: u.spelling, name: u.item?.name || "", inLibrary: !!u.item, itemId: u.item?._id || null, tasks: 0, prev: p, change: -p, changePct: -100 };
    });

    // Category roll-up (an item counts towards its category and every ancestor).
    const catAgg = new Map<string, { id: string; name: string; color?: string; parentId: any; tasks: number; materials: Set<string> }>();
    const bump = (id: string, name: string, color: string | undefined, parentId: any, matId: string) => {
        let c = catAgg.get(id);
        if (!c) { c = { id, name, color, parentId, tasks: 0, materials: new Set() }; catAgg.set(id, c); }
        c.tasks++; c.materials.add(matId);
    };
    for (const u of cur) {
        if (!u.item) { bump("untracked", "Not in library", undefined, null, u.id); continue; }
        const path = (u.item.categoryPath || []).map(String);
        if (!path.length) { bump("none", "Uncategorized", undefined, null, u.id); continue; }
        for (const cid of path) { const c = catName.get(cid); bump(cid, c?.name || "—", c?.color, c?.parentId || null, u.id); }
    }

    const distinctTasks = new Set(cur.map((u) => String(u.task._id)));
    const libUses = cur.filter((u) => u.item).length;
    const prevTasks = new Set(before.map((u) => String(u.task._id)));

    const taskList = (f.material ? cur.filter((u) => u.id === f.material || u.spelling.toLowerCase() === f.material!.toLowerCase()) : cur)
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .map((u) => ({ taskId: u.task._id, projectNumber: u.task.projectNumber, projectName: u.task.projectName, client: u.task.client, status: u.task.status, material: u.spelling, materialName: u.item?.name || "", inLibrary: !!u.item, firstTagged: u.at, taggedBy: u.by }));

    return {
        range: { from: range.from, to: range.to }, previous: { from: prev.from, to: prev.to }, months,
        summary: {
            materialsUsed: materials.length, libraryMaterialsUsed: materials.filter((m) => m.inLibrary).length,
            taggedTasks: distinctTasks.size, uses: total, prevUses: before.length, prevTaggedTasks: prevTasks.size,
            top: materials[0] ? { code: materials[0].code, name: materials[0].name, tasks: materials[0].tasks } : null,
            coverage: total ? r1((libUses / total) * 100) : null,
        },
        materials,
        trend: months.map((mk) => ({ month: mk, uses: cur.filter((u) => monthKey(u.at) === mk).length })),
        clients: [...clients.values()].map((c) => ({ client: c.client, tasks: c.tasks.size, materials: c.materials.size })).sort((a, b) => b.tasks - a.tasks || a.client.localeCompare(b.client)),
        categories: [...catAgg.values()].map((c) => ({ id: c.id, name: c.name, color: c.color, parentId: c.parentId, tasks: c.tasks, materials: c.materials.size })).sort((a, b) => b.tasks - a.tasks),
        rising: materials.filter((m) => m.change > 0).sort((a, b) => b.change - a.change).slice(0, 5),
        falling: [...materials.filter((m) => m.change < 0), ...gone].sort((a, b) => a.change - b.change).slice(0, 5),
        untracked: materials.filter((m) => !m.inLibrary).slice(0, 50).map((m) => ({ tag: m.code, tasks: m.tasks, clients: m.clients })),
        taskList,
    };
}

// ── Database ──────────────────────────────────────────────────────────
export async function loadUsage(q: any, user: any, opts: { taskList?: boolean } = {}) {
    const range = parseRange(q?.from, q?.to);
    const prev = previousRange(range);
    const list = (v: any) => (Array.isArray(v) ? v : v ? String(v).split(",") : []).map((x: any) => String(x).trim()).filter(Boolean);
    const f: UsageFilters = {
        clients: list(q?.client), category: q?.category && mongoose.isValidObjectId(q.category) ? String(q.category) : undefined,
        tag: q?.tag ? String(q.tag).slice(0, 40) : undefined, libraryOnly: q?.libraryOnly === "1" || q?.libraryOnly === true,
        material: q?.material ? String(q.material).slice(0, 80) : undefined,
    };
    const match: any = { ...scopeFor(user), materials: { $exists: true, $ne: [] } };
    if (f.clients?.length) match["project.clientName"] = { $in: f.clients };
    // Only tasks that could have been tagged by the end of the range.
    match.createdAt = { $lte: range.to };
    const raw: any[] = await Task.find(match)
        .select("project.clientName project.projectName project.projectNumber draftingStatus createdAt materials comments.materials comments.createdAt comments.userName")
        .lean();
    const rows: TaskRow[] = raw.map((t) => ({
        _id: t._id, client: t.project?.clientName || "", projectName: t.project?.projectName || "", projectNumber: t.project?.projectNumber || "",
        status: t.draftingStatus || "", createdAt: t.createdAt, materials: t.materials, comments: (t.comments || []).filter((c: any) => c.materials?.length),
    }));
    const [itemsRaw, cats] = await Promise.all([
        MaterialItem.find({}).select("code codeKey aliasKeys name categoryId categoryPath tags files").lean(),
        MaterialCategory.find({}).select("name parentId color").lean(),
    ]);
    const items = (itemsRaw as any[]).map((i) => { const w = withLinks(i); return { ...i, files: undefined, cover: w.cover?.kind === "image" ? w.cover.thumb : null }; });
    const report = buildUsage(rows, items, cats as any[], range, prev, f);
    const clientOptions = [...new Set(raw.map((t) => t.project?.clientName).filter(Boolean))].sort();
    if (!opts.taskList && !f.material) (report as any).taskList = undefined;
    return { ...report, clientOptions };
}
