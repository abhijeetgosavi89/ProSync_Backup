"use client";

import { resolveApiUrl } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";
import React from "react";
import {
    Layers, Box, Boxes, Brush, Building2, Cable, CircleDot, Cuboid, Droplets, Fan, Flame, Grid3x3, Hammer, Lamp, LayoutGrid,
    Leaf, Lightbulb, Package, PaintBucket, Palette, Pipette, Plug, Ruler, Shapes, ShieldCheck, Sofa, SquareStack, Sun, Thermometer,
    TreePine, Wrench, Zap, DoorOpen, Bath, Blinds, Fence, Warehouse, Mountain, Wind, Waves,
} from "lucide-react";

/** Material Library — shared helpers for the catalog, viewers and admin screens. */

export const CATEGORY_ICONS = {
    Layers, Box, Boxes, Brush, Building2, Cable, CircleDot, Cuboid, Droplets, Fan, Flame, Grid3x3, Hammer, Lamp, LayoutGrid,
    Leaf, Lightbulb, Package, PaintBucket, Palette, Pipette, Plug, Ruler, Shapes, ShieldCheck, Sofa, SquareStack, Sun, Thermometer,
    TreePine, Wrench, Zap, DoorOpen, Bath, Blinds, Fence, Warehouse, Mountain, Wind, Waves,
};
export const CategoryIcon = ({ name, className = "h-4 w-4", style }) => {
    const I = CATEGORY_ICONS[name] || Layers;
    return <I className={className} style={style} />;
};
export const CATEGORY_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#64748b", "#a16207"];

/** Signed, relative file links from the API → absolute URLs. */
export const fileSrc = (rel, extra = "") => (rel ? `${resolveApiUrl(rel)}${extra}` : "");
/**
 * <img> for material files: skeleton while loading, and a tidy "No preview" tile when the file can't be
 * loaded (missing on this server, or the signed link expired) instead of the browser's broken-image icon.
 */
export function MaterialImg({ rel, alt = "", className = "", fallbackClass = "", iconClass = "h-6 w-6", loading = "lazy", ...rest }) {
    const [state, setState] = React.useState("loading");
    React.useEffect(() => { setState("loading"); }, [rel]);
    if (rest["aria-hidden"] && (!rel || state === "error")) return null; // decorative copy: just skip
    if (!rel || state === "error") {
        return (
            <div className={`flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-muted to-muted/40 text-muted-foreground/60 ${fallbackClass}`} title="No preview available">
                <Package className={iconClass} />
                {state === "error" && <span className="text-[10px] font-medium">No preview</span>}
            </div>
        );
    }
    return (
        <>
            <img src={fileSrc(rel)} alt={alt} loading={loading} onLoad={() => setState("ok")} onError={() => setState("error")} className={className} {...rest} />
        </>
    );
}
export const downloadSrc = (rel) => fileSrc(rel, "&download=1");

export const fmtBytes = (n) => {
    if (!n && n !== 0) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
};
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtMonth = (k) => { const [y, m] = String(k).split("-"); return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }); };

export const STATUS_STYLE = {
    active: { label: "Active", cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
    draft: { label: "Draft", cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30" },
    discontinued: { label: "Discontinued", cls: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/30" },
};

export async function copyTag(code) {
    const text = `@material ${code}`;
    try { await navigator.clipboard.writeText(text); addToast({ title: "Copied", description: `${text} — paste it in a task comment.`, color: "success", timeout: 2500 }); }
    catch { addToast({ title: "Couldn't copy", description: text, color: "warning" }); }
}

/** Display a custom-field value with its unit. */
export function fieldText(def, v) {
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return "—";
    if (def?.type === "boolean") return v ? "Yes" : "No";
    if (def?.type === "date") return fmtDate(v);
    if (Array.isArray(v)) return v.join(", ");
    return `${v}${def?.unit ? ` ${def.unit}` : ""}`;
}

// ── Thumbnails made in the browser on upload (no image library needed on the server) ──
const canvasToBlob = (c, type = "image/webp", q = 0.82) => new Promise((res) => c.toBlob((b) => res(b), type, q));

export async function imageMeta(file, max = 480) {
    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        return { width: img.naturalWidth, height: img.naturalHeight, thumb: await canvasToBlob(c) };
    } catch { return {}; }
    finally { URL.revokeObjectURL(url); }
}

export async function pdfMeta(file, max = 480) {
    try {
        const { pdfjs } = await import("react-pdf");
        setupPdfWorker(pdfjs);
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const page = await doc.getPage(1);
        const vp0 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: max / Math.max(vp0.width, vp0.height) });
        const c = document.createElement("canvas");
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
        const out = { pages: doc.numPages, thumb: await canvasToBlob(c) };
        doc.destroy();
        return out;
    } catch { return {}; }
}

let workerSet = false;
export function setupPdfWorker(pdfjs) {
    if (workerSet || !pdfjs) return;
    // Copied to /public by scripts/copy-pdf-worker.js (postinstall); versioned so a stale cached worker is never used.
    pdfjs.GlobalWorkerOptions.workerSrc = `/pdf.worker.min.js?v=${pdfjs.version}`;
    workerSet = true;
}

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const LIMITS = { image: 15 * 1024 * 1024, pdf: 50 * 1024 * 1024 };
export const kindOf = (file) => (file.type === "application/pdf" || /\.pdf$/i.test(file.name) ? "pdf" : IMAGE_TYPES.includes(file.type) ? "image" : null);

/** Build the catalog query string from filter state (kept in the URL so views can be shared). */
export function toQuery(s) {
    const q = new URLSearchParams();
    if (s.q) q.set("q", s.q);
    if (s.category) q.set("category", s.category);
    if (s.tags?.length) q.set("tags", s.tags.join(","));
    if (s.manufacturer?.length) q.set("manufacturer", s.manufacturer.join(","));
    if (s.status?.length) q.set("status", s.status.join(","));
    if (s.hasPdf) q.set("hasPdf", "1");
    if (s.hasImage) q.set("hasImage", "1");
    for (const [k, v] of Object.entries(s.fields || {})) if (v?.length) q.set(`f_${k}`, v.join(","));
    if (s.sort) q.set("sort", s.sort);
    if (s.view && s.view !== "grid") q.set("view", s.view);
    if (s.page > 1) q.set("page", String(s.page));
    return q.toString();
}
export function fromQuery(sp) {
    const list = (k) => (sp.get(k) ? sp.get(k).split(",").filter(Boolean) : []);
    const fields = {};
    for (const [k, v] of sp.entries()) if (k.startsWith("f_") && v) fields[k.slice(2)] = v.split(",").filter(Boolean);
    return {
        q: sp.get("q") || "", category: sp.get("category") || "", tags: list("tags"), manufacturer: list("manufacturer"), status: list("status"),
        hasPdf: sp.get("hasPdf") === "1", hasImage: sp.get("hasImage") === "1", fields, sort: sp.get("sort") || "", view: sp.get("view") || "grid",
        page: Number(sp.get("page")) || 1,
    };
}

/** Icon button used on the dark viewer toolbars. */
export function Tool({ onClick, label, active, disabled, children }) {
    return (
        <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label}
            className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-white/85 transition hover:bg-white/15 disabled:opacity-40 ${active ? "bg-white/20 text-white" : ""}`}>
            {children}
        </button>
    );
}
