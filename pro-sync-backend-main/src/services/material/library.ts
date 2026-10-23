import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import { MaterialCategory, MaterialItem } from "../../models/materialModel/material.models";
import Task from "../../models/taskModel/task.model";
import { createAuditLog } from "../auditLogService";
import {
    MaterialError, normalizeCode, slugify, cleanTags, cleanFieldDefs, effectiveFields, validateFieldValues,
    buildMatch, relevance, editDistance, signFile, sniff, LIMITS, SearchParams,
} from "./logic";

/** Material Library — categories, items, files, catalog search, @material suggestions. */

export const MAT_DIR = path.resolve("uploads/materials");
const oid = (x: any) => { if (!mongoose.isValidObjectId(x)) throw new MaterialError("Invalid id.", 400); return new mongoose.Types.ObjectId(String(x)); };
const nameOf = (u: any) => `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email || "—";
const audit = (actor: any, id: any, name: string, description: string) =>
    createAuditLog({ entityType: "other", entityId: id, entityName: name, action: "UPDATE" as any, actionDescription: `Material Library: ${description}`, userId: actor?._id, userName: nameOf(actor), userEmail: actor?.email || "", userRole: actor?.userRole }).catch(() => undefined);
const tagRegex = (key: string) => new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

// ═══ Categories ═══════════════════════════════════════════════════════
export async function categoryTree(includeArchived = false) {
    const cats: any[] = await MaterialCategory.find(includeArchived ? {} : { archived: { $ne: true } }).sort({ depth: 1, order: 1, name: 1 }).lean();
    const counts: any[] = await MaterialItem.aggregate([{ $match: { status: { $ne: "draft" } } }, { $unwind: "$categoryPath" }, { $group: { _id: "$categoryPath", n: { $sum: 1 } } }]);
    const countBy = new Map(counts.map((c) => [String(c._id), c.n]));
    const uncategorized = await MaterialItem.countDocuments({ status: { $ne: "draft" }, $or: [{ categoryId: null }, { categoryId: { $exists: false } }] });
    const byId = new Map(cats.map((c) => [String(c._id), { ...c, count: countBy.get(String(c._id)) || 0, children: [] as any[] }]));
    const roots: any[] = [];
    for (const c of byId.values()) {
        const parent = c.parentId ? byId.get(String(c.parentId)) : null;
        if (parent) parent.children.push(c); else roots.push(c);
    }
    return { tree: roots, flat: [...byId.values()].map(({ children, ...c }) => c), uncategorized };
}

async function chainOf(categoryId: any) {
    if (!categoryId) return [];
    const c: any = await MaterialCategory.findById(categoryId).lean();
    if (!c) throw new MaterialError("Category not found.", 404);
    const ancestors: any[] = c.path?.length ? await MaterialCategory.find({ _id: { $in: c.path } }).lean() : [];
    const order = new Map((c.path || []).map((id: any, i: number) => [String(id), i]));
    ancestors.sort((a, b) => (order.get(String(a._id)) as number) - (order.get(String(b._id)) as number));
    return [...ancestors, c];
}
export async function fieldsForCategory(categoryId: any) {
    const chain = await chainOf(categoryId);
    return { chain, fields: effectiveFields(chain), inherited: effectiveFields(chain.slice(0, -1)).map((f) => f.key) };
}

export async function saveCategory(id: string | null, body: any, actor: any) {
    const name = String(body?.name || "").trim().slice(0, 80);
    if (!name) throw new MaterialError("Give the category a name.", 400, "name");
    let parent: any = null;
    if (body.parentId) {
        parent = await MaterialCategory.findById(oid(body.parentId)).lean();
        if (!parent) throw new MaterialError("Parent category not found.", 404);
        if ((parent.depth || 0) >= 2) throw new MaterialError("Categories can be 3 levels deep at most.", 400, "parentId");
        if (id && (String(parent._id) === id || (parent.path || []).map(String).includes(id))) throw new MaterialError("A category can't be moved inside itself.", 400, "parentId");
    }
    const doc: any = {
        name, slug: slugify(body.slug || name), parentId: parent?._id || null,
        path: parent ? [...(parent.path || []), parent._id] : [], depth: parent ? (parent.depth || 0) + 1 : 0,
        icon: String(body.icon || "Layers").slice(0, 40), color: /^#[0-9a-fA-F]{6}$/.test(body.color || "") ? body.color : "#6366f1",
        description: String(body.description || "").slice(0, 500),
        fields: cleanFieldDefs(body.fields), updatedBy: actor?._id,
        ...(body.order !== undefined ? { order: Number(body.order) || 0 } : {}),
    };
    try {
        let saved: any;
        if (id) {
            saved = await MaterialCategory.findByIdAndUpdate(oid(id), { $set: doc }, { new: true });
            if (!saved) throw new MaterialError("Category not found.", 404);
            // Moving a category updates its sub-categories' paths and its items' categoryPath.
            await rebuildPaths(saved._id);
        } else {
            saved = await MaterialCategory.create({ ...doc, createdBy: actor?._id, order: doc.order ?? Date.now() % 100000 });
        }
        audit(actor, saved._id, saved.name, `${id ? "updated" : "created"} category “${saved.name}”`);
        return saved;
    } catch (e: any) {
        if (e?.code === 11000) throw new MaterialError("A category with that name already exists here.", 409, "name");
        throw e;
    }
}

async function rebuildPaths(rootId: any) {
    const all: any[] = await MaterialCategory.find({}).select("parentId").lean();
    const byId = new Map(all.map((c) => [String(c._id), c]));
    const pathOf = (id: string): any[] => { const c = byId.get(id); return c?.parentId ? [...pathOf(String(c.parentId)), c.parentId] : []; };
    const affected = all.filter((c) => String(c._id) === String(rootId) || pathOf(String(c._id)).map(String).includes(String(rootId)));
    for (const c of affected) {
        const p = pathOf(String(c._id));
        await MaterialCategory.updateOne({ _id: c._id }, { $set: { path: p, depth: p.length } });
        await MaterialItem.updateMany({ categoryId: c._id }, { $set: { categoryPath: [...p, c._id] } });
    }
}

export async function reorderCategories(order: { id: string; order: number }[], actor: any) {
    const ops = (order || []).filter((o) => mongoose.isValidObjectId(o.id)).map((o) => ({ updateOne: { filter: { _id: oid(o.id) }, update: { $set: { order: Number(o.order) || 0 } } } }));
    if (ops.length) await MaterialCategory.bulkWrite(ops as any);
    return { updated: ops.length };
}

export async function archiveCategory(id: string, archived: boolean, actor: any) {
    const c: any = await MaterialCategory.findById(oid(id));
    if (!c) throw new MaterialError("Category not found.", 404);
    if (archived) {
        const items = await MaterialItem.countDocuments({ categoryPath: c._id, status: { $ne: "discontinued" } });
        if (items) throw new MaterialError(`Move or discontinue the ${items} item(s) in “${c.name}” first.`, 409);
    }
    c.archived = archived;
    await c.save();
    audit(actor, c._id, c.name, `${archived ? "archived" : "restored"} category “${c.name}”`);
    return c;
}

// ═══ Items ════════════════════════════════════════════════════════════
async function assertCodeFree(key: string, exceptId?: any) {
    const clash: any = await MaterialItem.findOne({ $or: [{ codeKey: key }, { aliasKeys: key }], ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select("code name").lean();
    if (clash) throw new MaterialError(`“${key.toUpperCase()}” is already used by ${clash.name} (${clash.code}).`, 409, "code");
}

export async function codeAvailable(raw: string, exceptId?: string) {
    try {
        const { key } = normalizeCode(raw);
        await assertCodeFree(key, exceptId && mongoose.isValidObjectId(exceptId) ? oid(exceptId) : undefined);
        return { ok: true };
    } catch (e: any) { return { ok: false, message: e.message }; }
}

export async function saveItem(id: string | null, body: any, actor: any) {
    const name = String(body?.name || "").trim().slice(0, 150);
    if (!name) throw new MaterialError("Give the material a name.", 400, "name");
    const { code, key } = normalizeCode(body.code);
    const existing: any = id ? await MaterialItem.findById(oid(id)) : null;
    if (id && !existing) throw new MaterialError("Material not found.", 404);
    await assertCodeFree(key, existing?._id);
    const aliases = [...new Map((Array.isArray(body.aliases) ? body.aliases : String(body.aliases || "").split(","))
        .map((a: any) => String(a).trim()).filter(Boolean).map((a: string) => normalizeCode(a)).filter((a: any) => a.key !== key).map((a: any) => [a.key, a.code])).values()] as string[];
    for (const a of aliases) await assertCodeFree(a.toLowerCase(), existing?._id);
    const categoryId = body.categoryId && mongoose.isValidObjectId(body.categoryId) ? oid(body.categoryId) : null;
    const { chain, fields } = await fieldsForCategory(categoryId);
    const { clean, errors } = validateFieldValues(fields, body.fields);
    const status = ["active", "draft", "discontinued"].includes(body.status) ? body.status : "active";
    if (Object.keys(errors).length && status !== "draft") {
        const e: any = new MaterialError(Object.values(errors)[0], 400, `fields.${Object.keys(errors)[0]}`);
        e.fields = errors;
        throw e;
    }
    const doc: any = {
        name, code, codeKey: key, aliases, aliasKeys: aliases.map((a) => a.toLowerCase()),
        categoryId, categoryPath: chain.map((c: any) => c._id),
        tags: cleanTags(body.tags), manufacturer: String(body.manufacturer || "").trim().slice(0, 100),
        description: String(body.description || "").slice(0, 5000), status, fields: clean, updatedBy: actor?._id,
    };
    try {
        const saved: any = existing ? Object.assign(existing, doc) : new MaterialItem({ ...doc, createdBy: actor?._id });
        saved.markModified("fields");
        await saved.save();
        audit(actor, saved._id, saved.code, `${existing ? "updated" : "created"} ${saved.code} · ${saved.name}`);
        forgetSnapshot();
        refreshUsageFor([saved]).catch(() => undefined);
        return saved;
    } catch (e: any) {
        if (e?.code === 11000) throw new MaterialError("That code is already in the library.", 409, "code");
        throw e;
    }
}

export async function setItemStatus(id: string, status: string, actor: any) {
    if (!["active", "draft", "discontinued"].includes(status)) throw new MaterialError("Unknown status.");
    const it: any = await MaterialItem.findByIdAndUpdate(oid(id), { $set: { status, updatedBy: actor?._id } }, { new: true });
    if (!it) throw new MaterialError("Material not found.", 404);
    audit(actor, it._id, it.code, `${it.code} → ${status}`);
    return it;
}

export async function bulkItems(ids: string[], action: { categoryId?: string; addTags?: string[]; status?: string }, actor: any) {
    const list = (ids || []).filter((x) => mongoose.isValidObjectId(x)).slice(0, 1000).map(oid);
    if (!list.length) throw new MaterialError("Select at least one material.");
    if (action.categoryId) {
        const { chain } = await fieldsForCategory(oid(action.categoryId));
        await MaterialItem.updateMany({ _id: { $in: list } }, { $set: { categoryId: oid(action.categoryId), categoryPath: chain.map((c: any) => c._id), updatedBy: actor?._id } });
    }
    if (action.addTags?.length) await MaterialItem.updateMany({ _id: { $in: list } }, { $addToSet: { tags: { $each: cleanTags(action.addTags) } } });
    if (action.status && ["active", "draft", "discontinued"].includes(action.status)) await MaterialItem.updateMany({ _id: { $in: list } }, { $set: { status: action.status } });
    audit(actor, actor?._id, "bulk", `bulk update of ${list.length} material(s)`);
    return { updated: list.length };
}

// ═══ Files ════════════════════════════════════════════════════════════
export async function addFile(id: string, file: Express.Multer.File | undefined, thumb: Express.Multer.File | undefined, meta: any, actor: any) {
    const it: any = await MaterialItem.findById(oid(id));
    if (!it) throw new MaterialError("Material not found.", 404);
    if (!file?.buffer?.length) throw new MaterialError("Choose a file to upload.");
    const t = sniff(file.buffer);
    if (!t) throw new MaterialError("Only images (JPG, PNG, WebP, GIF) and PDFs are allowed.", 415);
    if (file.size > LIMITS[t.kind]) throw new MaterialError(`${t.kind === "pdf" ? "PDFs" : "Images"} can be up to ${LIMITS[t.kind] / 1024 / 1024} MB.`, 413);
    if (it.files.length >= 60) throw new MaterialError("A material can have up to 60 files.", 409);
    const dir = path.join(MAT_DIR, String(it._id));
    fs.mkdirSync(dir, { recursive: true });
    const base = crypto.randomUUID();
    const rel = `${it._id}/${base}.${t.ext}`;
    fs.writeFileSync(path.join(MAT_DIR, rel), file.buffer, { mode: 0o640 });
    let thumbRel = "";
    if (thumb?.buffer?.length && thumb.size <= LIMITS.thumb) {
        const tt = sniff(thumb.buffer);
        if (tt?.kind === "image") { thumbRel = `${it._id}/${base}_t.${tt.ext}`; fs.writeFileSync(path.join(MAT_DIR, thumbRel), thumb.buffer, { mode: 0o640 }); }
    }
    const isFirstImage = t.kind === "image" && !it.files.some((f: any) => f.kind === "image");
    it.files.push({
        kind: t.kind, name: String(meta?.name || file.originalname || `file.${t.ext}`).slice(0, 200), mime: t.mime, size: file.size, path: rel, thumbPath: thumbRel,
        width: Number(meta?.width) || undefined, height: Number(meta?.height) || undefined, pages: Number(meta?.pages) || undefined,
        caption: String(meta?.caption || "").slice(0, 300), isCover: isFirstImage, order: it.files.length, uploadedBy: actor?._id, at: new Date(),
    });
    await it.save();
    audit(actor, it._id, it.code, `uploaded ${t.kind} “${file.originalname}” to ${it.code}`);
    return withLinks(it.toObject());
}

export async function updateFile(id: string, fileId: string, patch: any, actor: any) {
    const it: any = await MaterialItem.findById(oid(id));
    const f = it?.files.id(fileId);
    if (!f) throw new MaterialError("File not found.", 404);
    if (patch.caption !== undefined) f.caption = String(patch.caption).slice(0, 300);
    if (patch.name !== undefined && String(patch.name).trim()) f.name = String(patch.name).trim().slice(0, 200);
    if (patch.isCover && f.kind === "image") it.files.forEach((x: any) => { x.isCover = String(x._id) === String(fileId); });
    if (Array.isArray(patch.order)) { const pos = new Map(patch.order.map((x: any, i: number) => [String(x), i])); it.files.forEach((x: any) => { if (pos.has(String(x._id))) x.order = pos.get(String(x._id)); }); }
    await it.save();
    return withLinks(it.toObject());
}

export async function deleteFile(id: string, fileId: string, actor: any) {
    const it: any = await MaterialItem.findById(oid(id));
    const f = it?.files.id(fileId);
    if (!f) throw new MaterialError("File not found.", 404);
    for (const p of [f.path, f.thumbPath].filter(Boolean)) { try { fs.unlinkSync(path.join(MAT_DIR, p)); } catch { /* already gone */ } }
    const wasCover = f.isCover;
    f.deleteOne();
    if (wasCover) { const img = it.files.find((x: any) => x.kind === "image"); if (img) img.isCover = true; }
    await it.save();
    audit(actor, it._id, it.code, `deleted file “${f.name}” from ${it.code}`);
    return withLinks(it.toObject());
}

/** Resolve a stored file for streaming (after the signed link was verified). */
export async function filePath(itemId: string, fileId: string, thumb: boolean) {
    const it: any = await MaterialItem.findById(oid(itemId)).select("files").lean();
    const f = it?.files?.find((x: any) => String(x._id) === String(fileId));
    if (!f) return null;
    const rel = thumb && f.thumbPath ? f.thumbPath : f.path;
    const abs = path.resolve(MAT_DIR, rel);
    if (!abs.startsWith(MAT_DIR) || !fs.existsSync(abs)) return null;
    return { abs, mime: thumb && f.thumbPath ? (rel.endsWith(".png") ? "image/png" : rel.endsWith(".webp") ? "image/webp" : "image/jpeg") : f.mime, name: f.name };
}

/** Attach signed links to files (and a cover) — plain <img>/PDF.js can load them. */
export function withLinks(it: any) {
    const files = [...(it.files || [])].sort((a, b) => (a.order || 0) - (b.order || 0)).map((f: any) => ({
        _id: f._id, kind: f.kind, name: f.name, mime: f.mime, size: f.size, width: f.width, height: f.height, pages: f.pages, caption: f.caption, isCover: f.isCover, at: f.at,
        url: signFile(String(it._id), String(f._id), false), thumb: signFile(String(it._id), String(f._id), !!f.thumbPath),
    }));
    const cover = files.find((f) => f.isCover) || files.find((f) => f.kind === "image") || files[0] || null;
    return { ...it, files, cover: cover ? { url: cover.url, thumb: cover.thumb, kind: cover.kind } : null };
}

// ═══ Catalog search ═══════════════════════════════════════════════════
export function readParams(q: any): SearchParams & { sort?: string; page?: number; limit?: number } {
    const arr = (v: any) => (Array.isArray(v) ? v : v ? String(v).split(",") : []).map((x: any) => String(x).trim()).filter(Boolean);
    const fields: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(q || {})) if (k.startsWith("f_")) fields[k.slice(2)] = arr(v);
    return {
        q: q?.q ? String(q.q).slice(0, 100) : "", category: q?.category ? String(q.category) : "", tags: arr(q?.tags), manufacturers: arr(q?.manufacturer),
        status: arr(q?.status).filter((s) => ["active", "discontinued", "draft"].includes(s)), hasPdf: q?.hasPdf === "1", hasImage: q?.hasImage === "1", fields,
        sort: ["relevance", "name", "updated", "used"].includes(q?.sort) ? q.sort : undefined,
        page: Math.max(1, Number(q?.page) || 1), limit: Math.min(96, Math.max(12, Number(q?.limit) || 24)),
    };
}

export async function search(params: ReturnType<typeof readParams>, opts: { includeDrafts?: boolean } = {}) {
    const p = { ...params, includeDrafts: !!opts.includeDrafts };
    const match = buildMatch(p);
    const all: any[] = await MaterialItem.find(match).select("-description -createdBy -updatedBy").lean();
    // Sort
    const sort = p.sort || (p.q ? "relevance" : "name");
    all.sort((a, b) => sort === "relevance" ? relevance(b, p.q || "") - relevance(a, p.q || "") || a.name.localeCompare(b.name)
        : sort === "updated" ? new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
            : sort === "used" ? (b.usage?.tasks || 0) - (a.usage?.tasks || 0) || a.name.localeCompare(b.name)
                : a.name.localeCompare(b.name));
    const total = all.length;
    const page = all.slice((p.page! - 1) * p.limit!, p.page! * p.limit!).map(withLinks);

    // Facets — each group counted without its own filter (OR within, AND across).
    const countBy = async (omit: string, field: string, unwind = false) => {
        const pipe: any[] = [{ $match: buildMatch(p, omit) }];
        if (unwind) pipe.push({ $unwind: `$${field}` });
        pipe.push({ $group: { _id: `$${field}`, n: { $sum: 1 } } }, { $match: { _id: { $nin: [null, ""] } } }, { $sort: { n: -1, _id: 1 } }, { $limit: 200 });
        return ((await MaterialItem.aggregate(pipe)) as any[]).map((x) => ({ value: x._id, count: x.n }));
    };
    const [tags, manufacturers, status, files] = await Promise.all([
        countBy("tags", "tags", true), countBy("manufacturers", "manufacturer"), countBy("status", "status"),
        MaterialItem.aggregate([{ $match: buildMatch(p, "files") }, { $group: { _id: null, pdf: { $sum: { $cond: [{ $in: ["pdf", { $ifNull: ["$files.kind", []] }] }, 1, 0] } }, image: { $sum: { $cond: [{ $in: ["image", { $ifNull: ["$files.kind", []] }] }, 1, 0] } } } }]),
    ]);
    // Custom-field facets for the chosen category (filterable fields only)
    const fieldFacets: any[] = [];
    if (p.category && mongoose.isValidObjectId(p.category)) {
        const { fields } = await fieldsForCategory(oid(p.category));
        for (const f of fields.filter((x) => x.filterable)) {
            const vals = await countBy(`f:${f.key}`, `fields.${f.key}`, f.type === "multiselect");
            if (vals.length) fieldFacets.push({ key: f.key, label: f.label, type: f.type, unit: f.unit, values: vals.map((v) => ({ ...v, value: String(v.value) })) });
        }
    }
    // Did you mean… (only when nothing matched a search)
    let suggestions: any[] = [];
    if (!total && p.q) {
        const cands: any[] = await MaterialItem.find({ status: { $ne: "draft" } }).select("code name aliases").lean();
        suggestions = cands.map((c) => ({ code: c.code, name: c.name, d: Math.min(editDistance(p.q!, c.code), editDistance(p.q!, c.name.slice(0, p.q!.length + 2))) }))
            .filter((c) => c.d <= Math.max(2, Math.floor(p.q!.length / 3))).sort((a, b) => a.d - b.d).slice(0, 5);
    }
    return {
        total, page: p.page, limit: p.limit, items: page,
        facets: { tags, manufacturers, status, files: { pdf: files[0]?.pdf || 0, image: files[0]?.image || 0 }, fields: fieldFacets },
        suggestions,
    };
}

export async function itemDetail(codeOrId: string, opts: { countView?: boolean; includeDrafts?: boolean } = {}) {
    const key = String(codeOrId || "").toLowerCase();
    const q: any = mongoose.isValidObjectId(codeOrId) ? { _id: oid(codeOrId) } : { $or: [{ codeKey: key }, { aliasKeys: key }] };
    const it: any = await MaterialItem.findOne(q).populate("createdBy updatedBy", "firstName lastName").lean();
    if (!it || (it.status === "draft" && !opts.includeDrafts)) throw new MaterialError("Material not found.", 404);
    if (opts.countView) MaterialItem.updateOne({ _id: it._id }, { $inc: { views: 1 } }).catch(() => undefined);
    const [{ chain, fields }, related] = await Promise.all([
        fieldsForCategory(it.categoryId),
        MaterialItem.find({ _id: { $ne: it._id }, status: { $ne: "draft" }, $or: [{ categoryId: it.categoryId || null }, { tags: { $in: it.tags || [] } }] }).select("name code categoryId tags files usage").limit(24).lean(),
    ]);
    const score = (r: any) => (String(r.categoryId) === String(it.categoryId) ? 2 : 0) + (r.tags || []).filter((t: string) => (it.tags || []).includes(t)).length;
    return {
        item: withLinks(it),
        category: chain.map((c: any) => ({ _id: c._id, name: c.name, color: c.color, icon: c.icon })),
        fields,
        related: related.sort((a, b) => score(b) - score(a)).slice(0, 8).map((r) => { const w = withLinks(r); return { _id: w._id, code: w.code, name: w.name, cover: w.cover, usage: w.usage }; }),
    };
}

// ═══ @material autocomplete ═══════════════════════════════════════════
export async function suggest(qIn: string) {
    const q = String(qIn || "").trim().replace(/^@material\s*/i, "");
    const rx = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
    const items: any[] = await MaterialItem.find({ status: { $ne: "draft" }, ...(rx ? { $or: [{ code: rx }, { aliases: rx }, { name: rx }] } : {}) })
        .select("code name aliases categoryId files usage status").limit(200).lean();
    const cats = new Map(((await MaterialCategory.find({ _id: { $in: items.map((i) => i.categoryId).filter(Boolean) } }).select("name").lean()) as any[]).map((c) => [String(c._id), c.name]));
    const lib = items.sort((a, b) => relevance(b, q) - relevance(a, q) || (b.usage?.tasks || 0) - (a.usage?.tasks || 0)).slice(0, 12).map((i) => {
        const w = withLinks(i);
        return { inLibrary: true, code: i.code, name: i.name, category: cats.get(String(i.categoryId)) || "", thumb: w.cover?.kind === "image" ? w.cover.thumb : null, status: i.status, uses: i.usage?.tasks || 0 };
    });
    // Free tags used in tasks that aren't codes or aliases of library items.
    const { known, tags } = await tagSnapshot();
    const free = tags.filter((t) => t && !known.has(t.toLowerCase()) && (!rx || rx.test(t)))
        .sort((a, b) => a.localeCompare(b)).slice(0, 8).map((t) => ({ inLibrary: false, code: t, name: "", category: "", thumb: null }));
    return { items: [...lib, ...free] };
}

/** Library keys + distinct task tags, cached briefly — the @material picker asks on every keystroke. */
let snap: { at: number; known: Set<string>; tags: string[] } | null = null;
async function tagSnapshot() {
    if (snap && Date.now() - snap.at < 60_000) return snap;
    const [items, tags] = await Promise.all([MaterialItem.find({}).select("codeKey aliasKeys").lean(), Task.distinct("materials")]);
    snap = { at: Date.now(), known: new Set((items as any[]).flatMap((i) => [i.codeKey, ...(i.aliasKeys || [])])), tags: (tags as string[]).filter(Boolean) };
    return snap;
}
const forgetSnapshot = () => { snap = null; };

/** Which tags in a list are library items (for chips in task comments). */
export async function resolveTags(tags: string[]) {
    const keys = [...new Set((tags || []).map((t) => String(t).toLowerCase()).filter(Boolean))].slice(0, 200);
    const items: any[] = await MaterialItem.find({ $or: [{ codeKey: { $in: keys } }, { aliasKeys: { $in: keys } }], status: { $ne: "draft" } }).select("code codeKey aliasKeys name").lean();
    const out: Record<string, { code: string; name: string }> = {};
    for (const i of items) for (const k of [i.codeKey, ...(i.aliasKeys || [])]) if (keys.includes(k)) out[k] = { code: i.code, name: i.name };
    return out;
}

// ═══ Usage ════════════════════════════════════════════════════════════
/** Tasks tagged with this item's code or aliases. */
export async function itemUsage(codeOrId: string, user: any) {
    const { item } = await itemDetail(codeOrId, { includeDrafts: true });
    const keys = [item.codeKey, ...(item.aliasKeys || [])];
    const scope = scopeFor(user);
    const filter = { ...scope, materials: { $in: keys.map(tagRegex) } };
    const [total, tasks]: [number, any[]] = await Promise.all([Task.countDocuments(filter), Task.find(filter)
        .select("project.projectName project.projectNumber project.clientName draftingStatus assignedDate comments.materials comments.createdAt comments.userName")
        .sort({ assignedDate: -1 }).limit(300).lean()]);
    return {
        total,
        tasks: tasks.map((t) => {
            const first = (t.comments || []).filter((c: any) => (c.materials || []).some((m: string) => keys.includes(String(m).toLowerCase()))).sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0];
            return { _id: t._id, projectName: t.project?.projectName, projectNumber: t.project?.projectNumber, clientName: t.project?.clientName, status: t.draftingStatus, taggedAt: first?.createdAt || null, taggedBy: first?.userName || "" };
        }),
    };
}

/** Same rule as the task lists: Admins see their assigned clients' tasks plus tasks assigned to them. */
export function scopeFor(user: any): any {
    const role = String(user?.userRole || user?.role || "").toLowerCase();
    if (role === "admin" && Array.isArray(user?.assignedClients) && user.assignedClients.length) {
        const or: any[] = [{ "project.clientName": { $in: user.assignedClients } }];
        if (mongoose.isValidObjectId(user?._id)) or.push({ "employee._id": new mongoose.Types.ObjectId(String(user._id)) });
        return { $or: or };
    }
    return {};
}

/** Every spelling (code + aliases) of the library item matching `term` exactly — for task search. */
export async function materialSpellings(term: string): Promise<RegExp[]> {
    const key = String(term || "").trim().toLowerCase();
    if (!key || key.length > 60) return [];
    try {
        const it: any = await MaterialItem.findOne({ $or: [{ codeKey: key }, { aliasKeys: key }] }).select("codeKey aliasKeys").lean();
        if (!it) return [];
        return [it.codeKey, ...(it.aliasKeys || [])].filter((k: string) => k !== key).map(tagRegex);
    } catch { return []; }
}

let lastUsageRefresh = 0;
/** Keep item.usage (tasks count, last used) fresh — at most every 30 minutes, in the background. */
export async function refreshUsageIfStale() {
    if (Date.now() - lastUsageRefresh < 30 * 60_000) return;
    lastUsageRefresh = Date.now();
    const items: any[] = await MaterialItem.find({}).select("codeKey aliasKeys").lean();
    await refreshUsageFor(items);
}
async function refreshUsageFor(items: any[]) {
    if (!items.length) return;
    const agg: any[] = await Task.aggregate([
        { $match: { "materials.0": { $exists: true } } },
        { $project: { materials: 1, comments: { materials: 1, createdAt: 1 } } },
        { $unwind: "$materials" },
        { $group: { _id: { t: "$_id", m: { $toLower: "$materials" } }, last: { $max: { $max: "$comments.createdAt" } } } },
        { $group: { _id: "$_id.m", tasks: { $addToSet: "$_id.t" }, last: { $max: "$last" } } },
    ]);
    const by = new Map(agg.map((a) => [a._id, a]));
    const ops = items.map((i) => {
        const keys = [i.codeKey, ...(i.aliasKeys || [])];
        const rows = keys.map((k) => by.get(k)).filter(Boolean);
        // A task tagged with both the code and an alias counts once.
        const tasks = new Set(rows.flatMap((r: any) => r.tasks.map(String))).size;
        const last = rows.map((r: any) => r.last).filter(Boolean).sort().pop() || null;
        return { updateOne: { filter: { _id: i._id }, update: { $set: { "usage.tasks": tasks, "usage.lastUsedAt": last, "usage.computedAt": new Date() } } } };
    });
    await MaterialItem.bulkWrite(ops as any, { ordered: false });
}

// ═══ Untracked tags (in tasks, not in the library) ═══════════════════
export async function untrackedTags() {
    const known = new Set((await MaterialItem.find({}).select("codeKey aliasKeys").lean() as any[]).flatMap((i) => [i.codeKey, ...(i.aliasKeys || [])]));
    const agg: any[] = await Task.aggregate([
        { $match: { "materials.0": { $exists: true } } }, { $unwind: "$materials" },
        { $group: { _id: { $toLower: "$materials" }, spelling: { $first: "$materials" }, tasks: { $sum: 1 }, clients: { $addToSet: "$project.clientName" } } },
        { $sort: { tasks: -1 } },
    ]);
    return agg.filter((a) => a._id && !known.has(a._id)).map((a) => ({ tag: a.spelling, key: a._id, tasks: a.tasks, clients: (a.clients || []).filter(Boolean).slice(0, 5), valid: /^[A-Za-z0-9_\-.]{1,60}$/.test(a.spelling) }));
}

export async function importTags(tags: string[] | "all", actor: any) {
    const list = await untrackedTags();
    const want = tags === "all" ? list : list.filter((t) => (tags || []).map((x) => String(x).toLowerCase()).includes(t.key));
    let created = 0;
    const skipped: string[] = [];
    for (const t of want) {
        if (!t.valid) { skipped.push(t.tag); continue; }
        try {
            await MaterialItem.create({ name: t.tag, code: t.tag, codeKey: t.key, status: "draft", source: "imported", createdBy: actor?._id, updatedBy: actor?._id });
            created++;
        } catch { skipped.push(t.tag); }
    }
    if (created) { audit(actor, actor?._id, "import", `imported ${created} tag(s) as draft materials`); forgetSnapshot(); lastUsageRefresh = 0; refreshUsageIfStale().catch(() => undefined); }
    return { created, skipped };
}

export async function addAlias(codeOrId: string, aliasRaw: string, actor: any) {
    const { item } = await itemDetail(codeOrId, { includeDrafts: true });
    const { code, key } = normalizeCode(aliasRaw);
    if (key === item.codeKey) throw new MaterialError("That's already the material's code.");
    await assertCodeFree(key, item._id);
    await MaterialItem.updateOne({ _id: item._id }, { $addToSet: { aliases: code, aliasKeys: key } });
    audit(actor, item._id, item.code, `mapped tag ${code} → ${item.code}`);
    forgetSnapshot();
    lastUsageRefresh = 0;
    refreshUsageIfStale().catch(() => undefined);
    return { ok: true };
}

export async function renameTag(from: string, to: string, actor: any) {
    const f = String(from || "").trim(), t = String(to || "").trim().slice(0, 40);
    if (!f || !t) throw new MaterialError("Enter both tags.");
    const items: any[] = await MaterialItem.find({ tags: f }).select("tags");
    for (const it of items) { it.tags = cleanTags(it.tags.map((x: string) => (x === f ? t : x))); await it.save(); }
    audit(actor, actor?._id, "tags", `renamed tag “${f}” → “${t}” on ${items.length} material(s)`);
    return { updated: items.length };
}

export async function tagList() {
    const agg: any[] = await MaterialItem.aggregate([{ $unwind: "$tags" }, { $group: { _id: "$tags", n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }]);
    return agg.map((a) => ({ tag: a._id, count: a.n }));
}
