"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, FileText, Maximize2, Download, ExternalLink, Hash, Tag, Package } from "lucide-react";
import { fileSrc, downloadSrc, fmtBytes, fieldText, CategoryIcon, fmtDate, MaterialImg } from "./materialUtils";

/** Category breadcrumb. */
export function Crumbs({ category = [], className = "" }) {
    if (!category.length) return <span className={`text-xs text-muted-foreground ${className}`}>Uncategorized</span>;
    return (
        <nav className={`flex flex-wrap items-center gap-1 text-xs text-muted-foreground ${className}`} aria-label="Category">
            {category.map((c, i) => (
                <React.Fragment key={c._id}>
                    {i > 0 && <ChevronRight className="h-3 w-3 opacity-60" />}
                    <Link href={`/materials?category=${c._id}`} className="inline-flex items-center gap-1 hover:text-foreground hover:underline">
                        {i === 0 && <CategoryIcon name={c.icon} className="h-3.5 w-3.5" style={{ color: c.color }} />}{c.name}
                    </Link>
                </React.Fragment>
            ))}
        </nav>
    );
}

/** Large image + thumbnail strip. `onOpen(fileIndexInAllFiles)` opens the full-screen viewer. */
export function Gallery({ item, onOpen, compact }) {
    const files = item.files || [];
    const images = files.filter((f) => f.kind === "image");
    const [sel, setSel] = useState(() => Math.max(0, images.findIndex((f) => f.isCover)));
    const cur = images[sel] || images[0];
    if (!images.length) {
        const pdf = files.find((f) => f.kind === "pdf");
        return (
            <div className={`flex ${compact ? "aspect-[16/10]" : "aspect-[4/3]"} items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted/40`}>
                {pdf?.thumb ? (
                    <button onClick={() => onOpen(files.indexOf(pdf))} className="h-full w-full bg-white p-3" title="Open the PDF"><MaterialImg rel={pdf.thumb} alt="" className="h-full w-full object-contain" /></button>
                ) : <div className="text-center text-muted-foreground"><Package className="mx-auto h-10 w-10 opacity-50" /><div className="mt-1 text-xs">No images yet</div></div>}
            </div>
        );
    }
    return (
        <div className="space-y-2">
            <button type="button" onClick={() => onOpen(files.indexOf(cur))} className={`group relative block w-full overflow-hidden rounded-2xl border border-border bg-muted/30 ${compact ? "aspect-[16/10]" : "aspect-[4/3]"}`} title="Open full screen">
                <MaterialImg rel={cur.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl" />
                <MaterialImg rel={cur.url} alt={cur.caption || cur.name} className="relative h-full w-full object-contain transition duration-300 group-hover:scale-[1.02]" />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100"><Maximize2 className="h-3.5 w-3.5" /> View</span>
            </button>
            {cur.caption && <p className="text-center text-xs text-muted-foreground">{cur.caption}</p>}
            {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                    {images.map((f, i) => (
                        <button key={f._id} type="button" onClick={() => setSel(i)} onDoubleClick={() => onOpen(files.indexOf(f))} title={f.caption || f.name}
                            className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition ${i === sel ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"}`}>
                            <MaterialImg rel={f.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Specification table for the category's custom fields. */
export function Specs({ fields = [], values = {}, manufacturer }) {
    const rows = [
        ...(manufacturer ? [{ key: "_m", label: "Manufacturer / brand", text: manufacturer }] : []),
        ...fields.map((f) => ({ key: f.key, label: f.label, text: fieldText(f, values?.[f.key]), url: f.type === "url" ? values?.[f.key] : null })),
    ];
    if (!rows.length) return <p className="text-sm text-muted-foreground">No specifications yet.</p>;
    return (
        <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {rows.map((r, i) => (
                <div key={r.key} className={`grid grid-cols-[minmax(110px,40%)_1fr] gap-3 px-3 py-2 text-sm ${i % 2 ? "bg-muted/20" : ""}`}>
                    <dt className="text-muted-foreground">{r.label}</dt>
                    <dd className={`min-w-0 break-words font-medium ${r.text === "—" ? "text-muted-foreground/60" : "text-foreground"}`}>
                        {r.url ? <a href={r.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-primary hover:underline">{r.url.replace(/^https?:\/\//, "").slice(0, 48)}<ExternalLink className="h-3 w-3" /></a> : r.text}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** PDF cards with first-page thumbnail and page count. */
export function Documents({ item, onOpen }) {
    const files = item.files || [];
    const pdfs = files.filter((f) => f.kind === "pdf");
    if (!pdfs.length) return <p className="text-sm text-muted-foreground">No documents yet.</p>;
    return (
        <div className="grid gap-2 sm:grid-cols-2">
            {pdfs.map((f) => (
                <div key={f._id} className="group flex gap-3 rounded-xl border border-border bg-card p-2 transition hover:border-primary/40 hover:shadow-sm">
                    <button type="button" onClick={() => onOpen(files.indexOf(f))} className="relative h-20 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-white" title="Open">
                        {f.thumb ? <MaterialImg rel={f.thumb} alt="" loading="lazy" className="h-full w-full object-contain" /> : <FileText className="m-auto mt-6 h-7 w-7 text-red-500" />}
                        <span className="absolute bottom-0 left-0 right-0 bg-red-600 text-center text-[9px] font-bold leading-4 text-white">PDF</span>
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col">
                        <button type="button" onClick={() => onOpen(files.indexOf(f))} className="line-clamp-2 text-left text-sm font-medium text-foreground hover:underline">{f.name}</button>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">{[f.pages && `${f.pages} page${f.pages === 1 ? "" : "s"}`, fmtBytes(f.size)].filter(Boolean).join(" · ")}</div>
                        {f.caption && <div className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{f.caption}</div>}
                        <div className="mt-auto flex gap-3 pt-1 text-[11px]">
                            <button type="button" onClick={() => onOpen(files.indexOf(f))} className="font-medium text-primary hover:underline">Open</button>
                            <a href={downloadSrc(f.url)} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"><Download className="h-3 w-3" />Download</a>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}

export function TagList({ tags = [], aliases = [] }) {
    if (!tags.length && !aliases.length) return null;
    return (
        <div className="space-y-2">
            {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-muted-foreground" />
                    {tags.map((t) => <Link key={t} href={`/materials?tags=${encodeURIComponent(t)}`} className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground hover:bg-muted/70">#{t}</Link>)}
                </div>
            )}
            {aliases.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" title="Other @material tags that mean this material">
                    <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">Also tagged as</span>
                    {aliases.map((a) => <span key={a} className="rounded-md border border-border px-1.5 py-0.5 font-mono text-[11px] text-foreground">{a}</span>)}
                </div>
            )}
        </div>
    );
}

/** 12-month sparkline + top clients from the item's usage list. */
export function UsageSummary({ usage, accent }) {
    const { months, max, clients } = useMemo(() => {
        const now = new Date();
        const ms = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); return { k: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("en-IN", { month: "short" }), n: 0 }; });
        const byK = new Map(ms.map((m) => [m.k, m]));
        const cl = new Map();
        for (const t of usage?.tasks || []) {
            if (t.taggedAt) { const d = new Date(t.taggedAt); const m = byK.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); if (m) m.n++; }
            if (t.clientName) cl.set(t.clientName, (cl.get(t.clientName) || 0) + 1);
        }
        return { months: ms, max: Math.max(1, ...ms.map((m) => m.n)), clients: [...cl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3) };
    }, [usage]);
    if (!usage) return <div className="h-24 animate-pulse rounded-xl bg-muted/40" />;
    return (
        <div className="space-y-3">
            <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold tabular-nums text-foreground">{usage.total}</span>
                <span className="text-xs text-muted-foreground">task{usage.total === 1 ? "" : "s"} tagged</span>
            </div>
            <div className="flex h-14 items-end gap-1" aria-label="Tasks tagged per month, last 12 months">
                {months.map((m) => (
                    <div key={m.k} className="group relative flex flex-1 flex-col items-center justify-end" title={`${m.label}: ${m.n}`}>
                        <div className="w-full rounded-sm transition-all" style={{ height: `${Math.max(m.n ? 10 : 3, (m.n / max) * 100)}%`, background: m.n ? accent : "hsl(var(--muted))" }} />
                    </div>
                ))}
            </div>
            <div className="flex justify-between text-[9px] text-muted-foreground"><span>{months[0].label}</span><span>{months[11].label}</span></div>
            {clients.length > 0 && (
                <div className="space-y-1 border-t border-border pt-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Top clients</div>
                    {clients.map(([c, n]) => <div key={c} className="flex justify-between text-xs"><span className="truncate text-foreground">{c}</span><span className="tabular-nums text-muted-foreground">{n}</span></div>)}
                </div>
            )}
        </div>
    );
}

/** Tasks tagged with the material (links into Task Schedule pre-searched). */
export function UsageTasks({ usage, code, limit = 8, canOpenSchedule = true }) {
    const [all, setAll] = useState(false);
    if (!usage) return null;
    if (!usage.tasks.length) return <p className="text-sm text-muted-foreground">Not used in any task yet. Tag it in a task comment with <span className="font-mono text-foreground">@material {code}</span>.</p>;
    const list = all ? usage.tasks : usage.tasks.slice(0, limit);
    return (
        <div>
            <ul className="divide-y divide-border rounded-xl border border-border">
                {list.map((t) => (
                    <li key={t._id} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <span className="w-20 shrink-0 truncate font-mono text-xs text-muted-foreground">{t.projectNumber || "—"}</span>
                        <span className="min-w-0 flex-1 truncate text-foreground" title={t.projectName}>{t.projectName}</span>
                        <span className="hidden w-28 shrink-0 truncate text-xs text-muted-foreground sm:block">{t.clientName}</span>
                        <span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground md:block">{fmtDate(t.taggedAt)}</span>
                    </li>
                ))}
            </ul>
            <div className="mt-2 flex items-center justify-between text-xs">
                {usage.tasks.length > limit ? <button onClick={() => setAll(!all)} className="font-medium text-primary hover:underline">{all ? "Show fewer" : `Show all ${usage.tasks.length}`}</button> : <span />}
                {canOpenSchedule && <Link href={`/super-admin/taskScheduleV2?search=${encodeURIComponent(`@material ${code}`)}`} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">Open in Task Schedule <ExternalLink className="h-3 w-3" /></Link>}
            </div>
        </div>
    );
}
