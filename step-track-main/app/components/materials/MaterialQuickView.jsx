"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { ArrowUpRight, Copy, AlertCircle, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { copyTag, STATUS_STYLE } from "./materialUtils";
import { Crumbs, Gallery, Specs, Documents, TagList, UsageSummary } from "./MaterialParts";
import MaterialViewer from "./MaterialViewer";

/**
 * Slide-in panel for one material — opened from catalog cards and from @material chips in
 * task comments, so people can check a material without leaving the task.
 * `code` = code / alias / id; null closes it.
 */
export default function MaterialQuickView({ code, onClose }) {
    const user = useSelector((s) => s.user?.user);
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const [data, setData] = useState(null);
    const [usage, setUsage] = useState(null);
    const [err, setErr] = useState(null);
    const [viewer, setViewer] = useState(null);

    useEffect(() => {
        if (!code || !user?.token) return;
        let live = true;
        setData(null); setUsage(null); setErr(null);
        GetCall(`materials/${encodeURIComponent(code)}`, { view: 1 }, user.token, { suppressErrorToast: true })
            .then((r) => { if (live) setData(r.data); })
            .catch((e) => { if (live) setErr(e?.response?.status === 404 ? "notfound" : "error"); });
        GetCall(`materials/${encodeURIComponent(code)}/usage`, null, user.token, { suppressErrorToast: true })
            .then((r) => { if (live) setUsage(r.data); }).catch(() => undefined);
        return () => { live = false; };
    }, [code, user?.token]);

    const it = data?.item;
    const st = it && it.status !== "active" ? STATUS_STYLE[it.status] : null;

    return (
        <>
            {/* The sheet steps aside while the full-screen viewer is open (a modal sheet would block it). */}
            <Sheet open={!!code && !viewer} onOpenChange={(o) => { if (!o) onClose?.(); }}>
                <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
                    <SheetTitle className="sr-only">{it ? `${it.code} · ${it.name}` : "Material"}</SheetTitle>
                    <SheetDescription className="sr-only">Material details</SheetDescription>
                    {err ? (
                        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                            <AlertCircle className="mb-2 h-9 w-9 text-amber-500" />
                            <div className="text-base font-semibold text-foreground">{err === "notfound" ? `“${code}” isn't in the Material Library` : "Couldn't load this material"}</div>
                            <p className="mt-1 text-sm text-muted-foreground">{err === "notfound" ? "It's a free tag. An admin can add it to the library or map it to an existing material." : "Please try again in a moment."}</p>
                            <Link href={`/materials?q=${encodeURIComponent(code)}`} className="mt-4 text-sm font-medium hover:underline" style={{ color: accent }} onClick={onClose}>Search the library</Link>
                        </div>
                    ) : !it ? (
                        <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
                    ) : (
                        <>
                            <div className="flex-1 space-y-5 overflow-y-auto p-5">
                                <div className="pr-8">
                                    <Crumbs category={data.category} />
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                        <span className="rounded-md border px-2 py-0.5 font-mono text-sm font-bold" style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 35%, transparent)` }}>{it.code}</span>
                                        {st && <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.label}</span>}
                                    </div>
                                    <h2 className="mt-1.5 text-xl font-bold leading-tight text-foreground">{it.name}</h2>
                                </div>
                                <Gallery item={it} compact onOpen={(i) => setViewer({ start: i })} />
                                {it.description && <p className="whitespace-pre-line text-sm text-foreground/85">{it.description}</p>}
                                <section>
                                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Specifications</h3>
                                    <Specs fields={data.fields} values={it.fields} manufacturer={it.manufacturer} />
                                </section>
                                {(it.files || []).some((f) => f.kind === "pdf") && (
                                    <section>
                                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Documents</h3>
                                        <Documents item={it} onOpen={(i) => setViewer({ start: i })} />
                                    </section>
                                )}
                                <TagList tags={it.tags} aliases={it.aliases} />
                                <section className="rounded-xl border border-border p-3">
                                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Usage in tasks</h3>
                                    <UsageSummary usage={usage} accent={accent} />
                                </section>
                            </div>
                            <div className="flex gap-2 border-t border-border bg-background p-3">
                                <button onClick={() => copyTag(it.code)} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted">
                                    <Copy className="h-4 w-4" /> Copy @material {it.code}
                                </button>
                                <Link href={`/materials/${encodeURIComponent(it.code)}`} onClick={onClose} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white" style={{ background: accent }}>
                                    Open full page <ArrowUpRight className="h-4 w-4" />
                                </Link>
                            </div>
                        </>
                    )}
                </SheetContent>
            </Sheet>
            {viewer && it && <MaterialViewer files={it.files} start={viewer.start} title={`${it.code} · ${it.name}`} onClose={() => setViewer(null)} />}
        </>
    );
}
