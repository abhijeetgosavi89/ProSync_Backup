"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { ChevronLeft, Copy, Link2, Pencil, AlertCircle, Clock, Eye, User } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { copyTag, fmtDate, STATUS_STYLE } from "@/app/components/materials/materialUtils";
import { Crumbs, Gallery, Specs, Documents, TagList, UsageSummary, UsageTasks } from "@/app/components/materials/MaterialParts";
import { Cover } from "@/app/components/materials/MaterialCard";
import MaterialViewer from "@/app/components/materials/MaterialViewer";

export default function MaterialPageWrapper() {
    return <Suspense fallback={null}><MaterialPage /></Suspense>;
}

/** One material: gallery, specifications, documents, where it's used, related materials. */
function MaterialPage() {
    const { code } = useParams();
    const router = useRouter();
    const sp = useSearchParams();
    const user = useSelector((s) => s.user?.user);
    const isManager = ["Super", "Super Developer"].includes(user?.userRole);
    const isEmployee = String(user?.userRole || "").toLowerCase() === "employee";
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const [data, setData] = useState(null);
    const [usage, setUsage] = useState(null);
    const [err, setErr] = useState(null);
    const [viewer, setViewer] = useState(null);

    const decoded = decodeURIComponent(String(code || ""));
    useEffect(() => {
        if (!user?.token || !decoded) return;
        let live = true;
        setData(null); setErr(null); setUsage(null);
        GetCall(`materials/${encodeURIComponent(decoded)}`, { view: 1 }, user.token, { suppressErrorToast: true })
            .then((r) => {
                if (!live) return;
                setData(r.data);
                // Opened through an alias → show the main code in the address bar.
                if (r.data?.item?.code && r.data.item.code.toLowerCase() !== decoded.toLowerCase()) router.replace(`/materials/${encodeURIComponent(r.data.item.code)}`, { scroll: false });
            })
            .catch((e) => { if (live) setErr(e?.response?.status === 404 ? "notfound" : "error"); });
        GetCall(`materials/${encodeURIComponent(decoded)}/usage`, null, user.token, { suppressErrorToast: true }).then((r) => live && setUsage(r.data)).catch(() => live && setUsage({ total: 0, tasks: [] }));
        return () => { live = false; };
    }, [decoded, user?.token]); // eslint-disable-line react-hooks/exhaustive-deps

    // Deep link to a file (and page): /materials/AP300?file=<id>&page=4
    useEffect(() => {
        const fid = sp.get("file");
        if (!fid || !data?.item) return;
        const i = data.item.files.findIndex((f) => String(f._id) === fid);
        if (i >= 0) setViewer({ start: i, page: Number(sp.get("page")) || 1 });
    }, [data, sp]);

    const shareLink = async (fileId, page) => {
        const u = new URL(window.location.href);
        u.search = "";
        if (fileId) { u.searchParams.set("file", fileId); if (page > 1) u.searchParams.set("page", String(page)); }
        try { await navigator.clipboard.writeText(u.toString()); addToast({ title: "Link copied", description: "Anyone signed in can open it.", color: "success", timeout: 2500 }); } catch { /* ignore */ }
    };

    if (err) {
        return (
            <div className="mx-auto max-w-lg p-6">
                <div className="rounded-3xl border border-border bg-card p-8 text-center">
                    <AlertCircle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
                    <h1 className="text-lg font-semibold text-foreground">{err === "notfound" ? `“${decoded}” isn't in the Material Library` : "Couldn't load this material"}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{err === "notfound" ? "It may be a free @material tag, or it was renamed." : "Please try again in a moment."}</p>
                    <div className="mt-5 flex justify-center gap-2">
                        <Link href={`/materials?q=${encodeURIComponent(decoded)}`} className="inline-flex h-9 items-center rounded-lg px-4 text-sm font-semibold text-white" style={{ background: accent }}>Search the library</Link>
                        <Link href="/materials" className="inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground">All materials</Link>
                    </div>
                </div>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="mx-auto grid max-w-6xl gap-6 p-3 md:p-6 lg:grid-cols-[1.1fr_1fr]">
                <div className="aspect-[4/3] animate-pulse rounded-2xl bg-muted/50" />
                <div className="space-y-3">{[40, 70, 50, 100, 100].map((w, i) => <div key={i} className="h-6 animate-pulse rounded bg-muted/50" style={{ width: `${w}%` }} />)}</div>
            </div>
        );
    }

    const it = data.item;
    const st = it.status !== "active" ? STATUS_STYLE[it.status] : null;
    const pdfCount = it.files.filter((f) => f.kind === "pdf").length;

    return (
        <div className="mx-auto w-full max-w-6xl space-y-6 p-3 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/materials"))} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" /> Material Library</button>
                <div className="flex gap-2">
                    <button onClick={() => shareLink()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm text-foreground hover:bg-muted"><Link2 className="h-4 w-4" /> Share link</button>
                    {isManager && <Link href={`/super-admin/settings/materials?edit=${it._id}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm text-foreground hover:bg-muted"><Pencil className="h-4 w-4" /> Edit</Link>}
                </div>
            </div>

            {it.status === "discontinued" && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-400/30 bg-slate-500/10 px-4 py-2.5 text-sm text-foreground"><AlertCircle className="h-4 w-4 text-slate-500" /> This material is discontinued — check with your lead before using it on new work.</div>
            )}

            <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
                <Gallery item={it} onOpen={(i) => setViewer({ start: i })} />
                <div className="space-y-4">
                    <div>
                        <Crumbs category={data.category} />
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button onClick={() => copyTag(it.code)} title={`Copy “@material ${it.code}”`} className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-sm font-bold transition hover:shadow-sm"
                                style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 35%, transparent)`, background: `color-mix(in srgb, ${accent} 8%, transparent)` }}>
                                {it.code} <Copy className="h-3.5 w-3.5 opacity-70" />
                            </button>
                            {st && <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>}
                        </div>
                        <h1 className="mt-2 text-2xl font-bold leading-tight text-foreground md:text-3xl">{it.name}</h1>
                        {it.manufacturer && <div className="mt-1 text-sm text-muted-foreground">by <span className="font-medium text-foreground">{it.manufacturer}</span></div>}
                    </div>
                    {it.description && <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/85">{it.description}</p>}
                    <TagList tags={it.tags} aliases={it.aliases} />
                    <div className="rounded-2xl border border-dashed px-4 py-3 text-sm" style={{ borderColor: `color-mix(in srgb, ${accent} 40%, transparent)` }}>
                        <div className="font-medium text-foreground">Tag it in a task comment</div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                            <code className="font-mono text-sm" style={{ color: accent }}>@material {it.code}</code>
                            <button onClick={() => copyTag(it.code)} className="inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-white" style={{ background: accent }}><Copy className="h-3.5 w-3.5" /> Copy</button>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> Updated {fmtDate(it.updatedAt)}</span>
                        {it.updatedBy?.firstName && <span className="inline-flex items-center gap-1"><User className="h-3 w-3" /> {it.updatedBy.firstName} {it.updatedBy.lastName || ""}</span>}
                        {it.views > 0 && <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" /> {it.views} views</span>}
                    </div>
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
                <div className="space-y-6">
                    <Section title="Specifications"><Specs fields={data.fields} values={it.fields} manufacturer={it.manufacturer} /></Section>
                    <Section title={`Documents${pdfCount ? ` (${pdfCount})` : ""}`}><Documents item={it} onOpen={(i) => setViewer({ start: i })} /></Section>
                    <Section title="Used in tasks"><UsageTasks usage={usage} code={it.code} canOpenSchedule={!isEmployee} /></Section>
                </div>
                <div className="space-y-6">
                    <Section title="Usage"><div className="rounded-2xl border border-border bg-card p-4"><UsageSummary usage={usage} accent={accent} /></div></Section>
                    {data.related?.length > 0 && (
                        <Section title="Related materials">
                            <div className="space-y-2">
                                {data.related.map((r) => (
                                    <Link key={r._id} href={`/materials/${encodeURIComponent(r.code)}`} className="flex items-center gap-3 rounded-xl border border-border bg-card p-2 transition hover:border-primary/40 hover:shadow-sm">
                                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border"><Cover item={r} iconClass="h-5 w-5" /></div>
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-sm font-medium text-foreground">{r.name}</div>
                                            <div className="font-mono text-[11px] text-muted-foreground">{r.code}</div>
                                        </div>
                                        {r.usage?.tasks > 0 && <span className="text-[10px] text-muted-foreground">{r.usage.tasks} tasks</span>}
                                    </Link>
                                ))}
                            </div>
                        </Section>
                    )}
                </div>
            </div>

            {viewer && <MaterialViewer files={it.files} start={viewer.start} page={viewer.page} title={`${it.code} · ${it.name}`}
                onClose={() => { setViewer(null); if (sp.get("file")) router.replace(`/materials/${encodeURIComponent(it.code)}`, { scroll: false }); }} />}
        </div>
    );
}

function Section({ title, children }) {
    return (
        <section>
            <h2 className="mb-2 text-sm font-semibold text-foreground">{title}</h2>
            {children}
        </section>
    );
}
