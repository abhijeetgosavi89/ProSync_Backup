import crypto from "crypto";
import mongoose from "mongoose";

/**
 * Material Library — pure helpers (no database): code rules, custom-field validation,
 * search/filter query, signed file links and file-type sniffing.
 */

export class MaterialError extends Error {
    constructor(message: string, public status = 400, public field?: string) { super(message); }
}

// ── Codes (same rule as @material tags in task comments) ─────────────────
export const CODE_RE = /^[A-Za-z0-9_\-.]{1,60}$/;
export function normalizeCode(raw: any) {
    const code = String(raw ?? "").trim().replace(/^@material\s*/i, "").replace(/\s+/g, "");
    if (!code) throw new MaterialError("Enter a code (the @material tag), e.g. AP300.", 400, "code");
    if (!CODE_RE.test(code)) throw new MaterialError("Codes can use letters, numbers, - _ and . only (no spaces) — the same as @material tags.", 400, "code");
    return { code, key: code.toLowerCase() };
}
export const slugify = (s: string) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "category";
/** Trim, de-duplicate case-insensitively (first spelling wins), max 30. */
export function cleanTags(tags: any): string[] {
    const seen = new Map<string, string>();
    for (const t of Array.isArray(tags) ? tags : String(tags || "").split(",")) {
        const v = String(t).trim().replace(/\s+/g, " ").slice(0, 40);
        if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
    }
    return [...seen.values()].slice(0, 30);
}

// ── Custom fields ────────────────────────────────────────────────────────
export type FieldDef = { key: string; label: string; type: string; unit?: string; options?: string[]; required?: boolean; filterable?: boolean; showOnCard?: boolean; order?: number };
export const FIELD_TYPES = ["text", "number", "select", "multiselect", "boolean", "date", "url"];

/** Clean a category's field template (unique keys, valid types, select options). */
export function cleanFieldDefs(input: any): FieldDef[] {
    const seen = new Set<string>();
    const out: FieldDef[] = [];
    (Array.isArray(input) ? input : []).forEach((f: any, i: number) => {
        const label = String(f?.label || "").trim().slice(0, 60);
        if (!label) return;
        let key = String(f?.key || label).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || `field_${i + 1}`;
        while (seen.has(key)) key = `${key}_2`;
        seen.add(key);
        const type = FIELD_TYPES.includes(f?.type) ? f.type : "text";
        const options = ["select", "multiselect"].includes(type) ? [...new Set((Array.isArray(f?.options) ? f.options : String(f?.options || "").split(",")).map((o: any) => String(o).trim()).filter(Boolean))].slice(0, 100) as string[] : [];
        if (["select", "multiselect"].includes(type) && !options.length) throw new MaterialError(`“${label}” needs at least one option.`, 400, "fields");
        out.push({ key, label, type, unit: String(f?.unit || "").trim().slice(0, 20), options, required: !!f?.required, filterable: !!f?.filterable, showOnCard: !!f?.showOnCard, order: Number.isFinite(+f?.order) ? +f.order : i });
    });
    return out.sort((a, b) => (a.order || 0) - (b.order || 0));
}

/** Parent fields first; a child field with the same key overrides its parent's. */
export function effectiveFields(chain: { fields?: FieldDef[] }[]): FieldDef[] {
    const map = new Map<string, FieldDef>();
    for (const c of chain) for (const f of c.fields || []) map.set(f.key, f);
    return [...map.values()];
}

/** Validate item values against field definitions → { clean, errors }. Unknown keys are dropped. */
export function validateFieldValues(defs: FieldDef[], input: any) {
    const clean: Record<string, any> = {};
    const errors: Record<string, string> = {};
    const src = input && typeof input === "object" ? input : {};
    for (const d of defs) {
        const v = src[d.key];
        const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
        if (empty) { if (d.required) errors[d.key] = `${d.label} is required.`; continue; }
        switch (d.type) {
            case "number": { const n = Number(v); if (!Number.isFinite(n)) errors[d.key] = `${d.label} must be a number.`; else clean[d.key] = n; break; }
            case "boolean": clean[d.key] = v === true || v === "true" || v === "yes" || v === 1; break;
            case "date": { const t = new Date(v); if (isNaN(t.getTime())) errors[d.key] = `${d.label} must be a date.`; else clean[d.key] = t.toISOString().slice(0, 10); break; }
            case "url": { const s = String(v).trim(); if (!/^https?:\/\/\S+$/i.test(s)) errors[d.key] = `${d.label} must be a link starting with http(s)://`; else clean[d.key] = s.slice(0, 500); break; }
            case "select": { const s = String(v); if (!(d.options || []).includes(s)) errors[d.key] = `${d.label}: pick one of the options.`; else clean[d.key] = s; break; }
            case "multiselect": { const arr = (Array.isArray(v) ? v : [v]).map(String); const bad = arr.filter((x) => !(d.options || []).includes(x)); if (bad.length) errors[d.key] = `${d.label}: unknown option ${bad[0]}.`; else clean[d.key] = [...new Set(arr)]; break; }
            default: clean[d.key] = String(v).trim().slice(0, 500);
        }
    }
    return { clean, errors };
}

// ── Search ───────────────────────────────────────────────────────────────
export interface SearchParams {
    q?: string; category?: string; tags?: string[]; manufacturers?: string[]; status?: string[];
    hasPdf?: boolean; hasImage?: boolean; fields?: Record<string, string[]>; includeDrafts?: boolean;
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Mongo match for the catalog. OR within a filter group, AND across groups.
 * `omit` leaves one group out — used to compute that group's facet counts.
 */
export function buildMatch(p: SearchParams, omit?: string) {
    const and: any[] = [];
    if (!p.includeDrafts) and.push({ status: { $ne: "draft" } });
    if (p.status?.length && omit !== "status") and.push({ status: { $in: p.status } });
    const q = String(p.q || "").trim().replace(/^@material\s*/i, "");
    if (q) {
        const rx = new RegExp(esc(q), "i");
        and.push({ $or: [{ code: rx }, { aliases: rx }, { name: rx }, { tags: rx }, { manufacturer: rx }, { description: rx }] });
    }
    if (p.category && mongoose.isValidObjectId(p.category) && omit !== "category") and.push({ categoryPath: new mongoose.Types.ObjectId(p.category) });
    if (p.tags?.length && omit !== "tags") and.push({ tags: { $in: p.tags } });
    if (p.manufacturers?.length && omit !== "manufacturers") and.push({ manufacturer: { $in: p.manufacturers } });
    if (p.hasPdf && omit !== "files") and.push({ "files.kind": "pdf" });
    if (p.hasImage && omit !== "files") and.push({ "files.kind": "image" });
    for (const [k, vals] of Object.entries(p.fields || {})) {
        if (!vals?.length || omit === `f:${k}`) continue;
        if (!/^[a-z0-9_]{1,40}$/.test(k)) continue;
        and.push({ [`fields.${k}`]: { $in: vals.flatMap((v): any[] => (v === "true" ? [true, "true"] : v === "false" ? [false, "false"] : [v, Number.isFinite(+v) ? +v : v])) } });
    }
    return and.length ? { $and: and } : {};
}

/** Relevance: exact code/alias first, then code prefix, then name, then the rest. */
export function relevance(item: any, q: string) {
    const s = String(q || "").trim().toLowerCase().replace(/^@material\s*/i, "");
    if (!s) return 0;
    const code = String(item.code || "").toLowerCase();
    const aliases = (item.aliases || []).map((a: string) => a.toLowerCase());
    if (code === s || aliases.includes(s)) return 100;
    if (code.startsWith(s) || aliases.some((a: string) => a.startsWith(s))) return 80;
    const name = String(item.name || "").toLowerCase();
    if (name.startsWith(s)) return 60;
    if (name.includes(s)) return 40;
    if ((item.tags || []).some((t: string) => t.toLowerCase().includes(s))) return 30;
    return 10;
}

/** Simple edit distance for "Did you mean…". */
export function editDistance(a: string, b: string) {
    a = a.toLowerCase(); b = b.toLowerCase();
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[a.length][b.length];
}

// ── Signed file links (so <img> and PDF.js can load files without auth headers) ──
const secret = () => process.env.MATERIAL_FILE_SECRET || process.env.JWT_SECRET || "prosync-material-files";
export function signFile(itemId: string, fileId: string, thumb: boolean, ttlSec = 3600, now = Date.now()) {
    const exp = Math.floor(now / 1000) + ttlSec;
    const sig = crypto.createHmac("sha256", secret()).update(`${itemId}:${fileId}:${thumb ? 1 : 0}:${exp}`).digest("base64url").slice(0, 32);
    return `materials/files/${itemId}/${fileId}?${thumb ? "thumb=1&" : ""}exp=${exp}&sig=${sig}`;
}
export function verifyFile(itemId: string, fileId: string, thumb: boolean, exp: any, sig: any, now = Date.now()) {
    const e = Number(exp);
    if (!Number.isFinite(e) || e * 1000 < now) return false;
    const want = crypto.createHmac("sha256", secret()).update(`${itemId}:${fileId}:${thumb ? 1 : 0}:${e}`).digest("base64url").slice(0, 32);
    const a = Buffer.from(String(sig || "")), b = Buffer.from(want);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ── File type by content (never trust the extension) ─────────────────────
export function sniff(buf: Buffer): { kind: "image" | "pdf"; mime: string; ext: string } | null {
    if (!buf || buf.length < 12) return null;
    if (buf.slice(0, 5).toString("latin1") === "%PDF-") return { kind: "pdf", mime: "application/pdf", ext: "pdf" };
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: "image", mime: "image/jpeg", ext: "jpg" };
    if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { kind: "image", mime: "image/png", ext: "png" };
    if (buf.slice(0, 4).toString("latin1") === "RIFF" && buf.slice(8, 12).toString("latin1") === "WEBP") return { kind: "image", mime: "image/webp", ext: "webp" };
    if (buf.slice(0, 6).toString("latin1") === "GIF87a" || buf.slice(0, 6).toString("latin1") === "GIF89a") return { kind: "image", mime: "image/gif", ext: "gif" };
    return null;
}
export const LIMITS = { image: 15 * 1024 * 1024, pdf: 50 * 1024 * 1024, thumb: 2 * 1024 * 1024 };
