"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useRouter, useSearchParams } from "next/navigation";
import { ScrollText, CheckCircle2, AlertTriangle, ChevronLeft, ArrowDown, Clock } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

export default function PoliciesPageWrapper() {
    return <Suspense fallback={null}><MyPoliciesPage /></Suspense>;
}

/** Company policies for the signed-in employee, with read-and-acknowledge. */
function MyPoliciesPage() {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const params = useSearchParams();
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const [list, setList] = useState(null);
    const openId = params?.get("open");

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("policies/my", null, user.token, { suppressErrorToast: true });
            setList(r?.data?.policies || []);
        } catch (err) { toastApiError(err, "Couldn't load policies"); setList([]); }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const open = (id) => router.push(id ? `/policies?open=${id}` : "/policies", { scroll: true });
    const current = list?.find((p) => p._id === openId);
    const pending = useMemo(() => (list || []).filter((p) => p.requireAck && !p.acknowledgedAt), [list]);

    if (current) return <Reader policy={current} accent={accent} onBack={() => open(null)} onAcked={() => { load(); window.dispatchEvent(new Event("policies:changed")); }} />;

    return (
        <div className="p-3 md:p-6 space-y-5 max-w-5xl mx-auto">
            <div>
                <h1 className="text-2xl font-bold text-foreground">Company policies</h1>
                <p className="text-sm text-muted-foreground mt-1">Please read the policies that apply to you. Some need your acknowledgement.</p>
            </div>

            {list === null ? (
                <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
            ) : !list.length ? (
                <div className="rounded-2xl border border-border bg-card py-16 text-center">
                    <ScrollText className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">No policies have been shared with you yet.</p>
                </div>
            ) : (
                <>
                    {pending.length > 0 && (
                        <div className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 shrink-0" /> {pending.length} polic{pending.length === 1 ? "y needs" : "ies need"} your acknowledgement.
                        </div>
                    )}
                    <div className="space-y-3">
                        {list.map((p) => {
                            const needs = p.requireAck && !p.acknowledgedAt;
                            return (
                                <button key={p._id} onClick={() => open(p._id)} className="w-full text-left rounded-2xl border border-border bg-card p-4 flex items-center gap-4 hover:shadow-md transition-shadow">
                                    <span className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent }}><ScrollText className="h-5 w-5" /></span>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold text-foreground">{p.title} <span className="font-normal text-muted-foreground">· v{p.version}</span></p>
                                        <p className="text-xs text-muted-foreground truncate">{p.category}{p.summary ? ` · ${p.summary}` : ""}</p>
                                    </div>
                                    {p.acknowledgedAt ? (
                                        <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0"><CheckCircle2 className="h-4 w-4" /> Acknowledged</span>
                                    ) : needs ? (
                                        <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium shrink-0 ${p.overdue ? "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"}`}>
                                            <Clock className="h-3.5 w-3.5" /> {p.overdue ? "Overdue" : `Due ${fmt(p.dueAt)}`}
                                        </span>
                                    ) : <span className="text-xs text-muted-foreground shrink-0">For your information</span>}
                                </button>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
}

function Reader({ policy: p, accent, onBack, onAcked }) {
    const user = useSelector((s) => s.user?.user);
    const endRef = useRef(null);
    const [readToEnd, setReadToEnd] = useState(false);
    const [busy, setBusy] = useState(false);
    const needs = p.requireAck && !p.acknowledgedAt;

    // Enable the button once the end of the policy has been on screen.
    useEffect(() => {
        if (!endRef.current) return;
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setReadToEnd(true); }, { threshold: 1 });
        io.observe(endRef.current);
        return () => io.disconnect();
    }, []);

    const ack = async () => {
        setBusy(true);
        try {
            await PostCall(`policies/${p._id}/ack`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: "Thank you — acknowledged", color: "success" });
            onAcked();
        } catch (err) { toastApiError(err, "Couldn't record your acknowledgement"); }
        finally { setBusy(false); }
    };

    return (
        <div className="p-3 md:p-6 max-w-4xl mx-auto">
            <button onClick={onBack} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"><ChevronLeft className="h-4 w-4" /> All policies</button>
            <article className="rounded-2xl border border-border bg-card overflow-hidden">
                <header className="px-6 py-5 border-b border-border">
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: accent }}>{p.category} · version {p.version}</p>
                    <h1 className="text-2xl font-bold text-foreground mt-1">{p.title}</h1>
                    <p className="text-xs text-muted-foreground mt-1">Published {fmt(p.publishedAt)}{p.effectiveFrom ? ` · effective ${fmt(p.effectiveFrom)}` : ""}</p>
                    {p.summary && <p className="text-sm text-muted-foreground mt-3">{p.summary}</p>}
                </header>
                <div
                    className="px-6 py-5 text-sm leading-relaxed text-foreground [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_a]:underline [&_table]:w-full [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:p-2"
                    dangerouslySetInnerHTML={{ __html: p.contentHtml || "" }}
                />
                <div ref={endRef} className="h-px" />
            </article>

            <div className="sticky bottom-3 mt-4">
                <div className="rounded-2xl border border-border bg-card/95 backdrop-blur shadow-lg px-4 py-3 flex flex-wrap items-center gap-3">
                    {p.acknowledgedAt ? (
                        <p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" /> You acknowledged this on {fmt(p.acknowledgedAt)}.</p>
                    ) : needs ? (
                        <>
                            <p className="text-sm text-muted-foreground flex-1 min-w-[200px]">
                                {readToEnd ? "By acknowledging, you confirm you have read and understood this policy." : <span className="inline-flex items-center gap-1"><ArrowDown className="h-4 w-4" /> Scroll to the end to acknowledge.</span>}
                            </p>
                            <Button onClick={ack} disabled={!readToEnd || busy} className="text-white" style={{ background: accent }}>{busy ? "Saving…" : "I have read and agree"}</Button>
                        </>
                    ) : <p className="text-sm text-muted-foreground">No acknowledgement needed.</p>}
                </div>
            </div>
        </div>
    );
}
