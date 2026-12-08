"use client";

import React from "react";
import Link from "next/link";
import { Copy, Eye, FileText, Image as ImageIcon, Package, TrendingUp } from "lucide-react";
import { fileSrc, copyTag, fieldText, STATUS_STYLE, MaterialImg } from "./materialUtils";

const counts = (it) => ({ img: (it.files || []).filter((f) => f.kind === "image").length, pdf: (it.files || []).filter((f) => f.kind === "pdf").length });

/** Cover image (or a tidy placeholder). */
export function Cover({ item, className = "", iconClass = "h-8 w-8" }) {
    const c = item?.cover;
    if (c?.thumb && c.kind === "image") return <MaterialImg rel={c.thumb} alt="" loading="lazy" className={`h-full w-full object-cover ${className}`} />;
    if (c?.thumb && c.kind === "pdf") return <MaterialImg rel={c.thumb} alt="" loading="lazy" className={`h-full w-full object-contain bg-white p-2 ${className}`} />;
    return <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-muted to-muted/40 text-muted-foreground/60 ${className}`}><Package className={iconClass} /></div>;
}

export function CodeChip({ code, accent, small }) {
    return (
        <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); copyTag(code); }} title={`Copy “@material ${code}”`}
            className={`group/code inline-flex max-w-full items-center gap-1 rounded-md border font-mono font-semibold transition hover:shadow-sm ${small ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"}`}
            style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 35%, transparent)`, background: `color-mix(in srgb, ${accent} 8%, transparent)` }}>
            <span className="truncate">{code}</span>
            <Copy className="h-3 w-3 shrink-0 opacity-50 group-hover/code:opacity-100" />
        </button>
    );
}

/**
 * Catalog card — grid or list. Click opens the item page; the eye opens the quick view.
 * `cardFields` are the category's "show on card" field definitions.
 */
export default function MaterialCard({ item, view = "grid", accent, categoryName, cardFields = [], onQuickView }) {
    const { img, pdf } = counts(item);
    const st = item.status !== "active" ? STATUS_STYLE[item.status] : null;
    const href = `/materials/${encodeURIComponent(item.code)}`;
    const specs = cardFields.map((f) => ({ f, v: item.fields?.[f.key] })).filter((x) => x.v !== undefined && x.v !== null && x.v !== "").slice(0, 3);

    if (view === "list") {
        return (
            <Link href={href} className="group flex items-center gap-3 rounded-xl border border-border bg-card p-2.5 transition hover:border-primary/40 hover:shadow-md">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-border"><Cover item={item} iconClass="h-5 w-5" /></div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">{item.name}</span>
                        {st && <span className={`shrink-0 rounded-full border px-1.5 text-[10px] font-medium ${st.cls}`}>{st.label}</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <CodeChip code={item.code} accent={accent} small />
                        {categoryName && <span className="truncate">{categoryName}</span>}
                        {item.manufacturer && <span className="truncate">· {item.manufacturer}</span>}
                        {specs.map(({ f, v }) => <span key={f.key} className="truncate">· {f.label}: <span className="text-foreground/80">{fieldText(f, v)}</span></span>)}
                    </div>
                </div>
                <div className="hidden shrink-0 items-center gap-3 text-xs text-muted-foreground sm:flex">
                    {img > 0 && <span className="inline-flex items-center gap-1"><ImageIcon className="h-3.5 w-3.5" />{img}</span>}
                    {pdf > 0 && <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" />{pdf}</span>}
                    {item.usage?.tasks > 0 && <span className="inline-flex items-center gap-1" title="Tasks tagged with this material"><TrendingUp className="h-3.5 w-3.5" />{item.usage.tasks}</span>}
                </div>
                {onQuickView && <button onClick={(e) => { e.preventDefault(); onQuickView(item); }} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" title="Quick view" aria-label="Quick view"><Eye className="h-4 w-4" /></button>}
            </Link>
        );
    }

    return (
        <Link href={href} className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">
            <div className="relative aspect-[4/3] overflow-hidden border-b border-border">
                <Cover item={item} className="transition duration-300 group-hover:scale-[1.03]" />
                <div className="absolute left-2 top-2 flex gap-1">
                    {st && <span className={`rounded-full border bg-background/90 px-2 py-0.5 text-[10px] font-semibold backdrop-blur ${st.cls}`}>{st.label}</span>}
                </div>
                <div className="absolute bottom-2 right-2 flex gap-1">
                    {img > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white"><ImageIcon className="h-3 w-3" />{img}</span>}
                    {pdf > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-red-600/90 px-2 py-0.5 text-[10px] font-medium text-white"><FileText className="h-3 w-3" />{pdf}</span>}
                </div>
                {onQuickView && (
                    <button onClick={(e) => { e.preventDefault(); onQuickView(item); }}
                        className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/95 px-2.5 py-1 text-[11px] font-medium text-foreground opacity-0 shadow transition group-hover:opacity-100 focus:opacity-100">
                        <Eye className="h-3.5 w-3.5" /> Quick view
                    </button>
                )}
            </div>
            <div className="flex flex-1 flex-col gap-1.5 p-3">
                <div className="flex items-start justify-between gap-2">
                    <CodeChip code={item.code} accent={accent} />
                    {item.usage?.tasks > 0 && <span className="shrink-0 text-[10px] text-muted-foreground" title="Tasks tagged with this material">Used in {item.usage.tasks}</span>}
                </div>
                <div className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{item.name}</div>
                {(categoryName || item.manufacturer) && <div className="truncate text-xs text-muted-foreground">{[categoryName, item.manufacturer].filter(Boolean).join(" · ")}</div>}
                {specs.length > 0 && (
                    <dl className="mt-auto grid gap-0.5 pt-1 text-[11px]">
                        {specs.map(({ f, v }) => (
                            <div key={f.key} className="flex justify-between gap-2"><dt className="truncate text-muted-foreground">{f.label}</dt><dd className="truncate font-medium text-foreground">{fieldText(f, v)}</dd></div>
                        ))}
                    </dl>
                )}
            </div>
        </Link>
    );
}

export function CardSkeleton({ view }) {
    if (view === "list") return <div className="h-[78px] animate-pulse rounded-xl border border-border bg-muted/40" />;
    return (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="aspect-[4/3] animate-pulse bg-muted/50" />
            <div className="space-y-2 p-3"><div className="h-4 w-16 animate-pulse rounded bg-muted" /><div className="h-4 w-3/4 animate-pulse rounded bg-muted" /><div className="h-3 w-1/2 animate-pulse rounded bg-muted" /></div>
        </div>
    );
}
