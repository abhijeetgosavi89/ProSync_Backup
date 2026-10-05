"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";

/**
 * The Task Review Form sections (header, verification points, rework causes,
 * remarks). Shared by the standalone dialog and the "Review form" tab inside
 * the task editor. Stateless: the parent owns `form` and validation (`v`).
 */

const ANSWERS = [
    { v: "yes", label: "Yes", cls: "bg-emerald-600 text-white border-emerald-600" },
    { v: "no", label: "No", cls: "bg-red-600 text-white border-red-600" },
    { v: "na", label: "N/A", cls: "bg-gray-500 text-white border-gray-500" },
];
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

export default function ReviewFormBody({ info, form, onChange, errors = {}, readOnly = false, mode = "fill", v }) {
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const accentSoft = `hsl(${currentColors?.primary || "217 91% 60%"} / 0.12)`;
    const template = info?.template;
    const active = info?.active;
    const header = mode === "view" && active ? active.header : info?.header;
    const qcCandidates = info?.qcCandidates || [];
    const set = onChange;
    const setAnswer = (key, patch) => set((f) => ({ ...f, answers: { ...f.answers, [key]: { ...(f.answers[key] || {}), ...patch } } }));
    const setCause = (key, patch) => set((f) => ({ ...f, causes: { ...f.causes, [key]: { ...(f.causes[key] || {}), ...patch } } }));
    if (!template) return null;

    return (
        <>
        {/* Header info */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 rounded-xl border border-border bg-muted/30 p-4 text-sm">
            <Info label="Project / Task" value={[active?.projectNumber || info.project?.projectNumber, active?.projectName || info.project?.projectName].filter(Boolean).join(" · ") || info.clientName} />
            <Info label="Team member(s)" value={(header?.teamMembers || []).map((p) => p.name).join(", ") || "—"} />
            <div className="lg:col-span-1">
                <p className="text-[11px] text-muted-foreground">1st QC member</p>
                {readOnly ? (
                    <p className="font-medium text-foreground">{(header?.firstQc || []).map((p) => p.name).join(", ") || "—"}</p>
                ) : (
                    <div className="flex flex-wrap gap-1 mt-1">
                        {qcCandidates.length ? qcCandidates.map((p) => {
                            const on = form.firstQcIds.includes(String(p._id));
                            return (
                                <button key={p._id} type="button" title={p.workType}
                                    onClick={() => set((f) => ({ ...f, firstQcIds: on ? f.firstQcIds.filter((x) => x !== String(p._id)) : [...f.firstQcIds, String(p._id)] }))}
                                    className={`rounded-full border px-2 py-0.5 text-[11px] ${on ? "font-semibold" : "border-border text-muted-foreground"}`}
                                    style={on ? { background: accentSoft, borderColor: accent, color: accent } : undefined}>
                                    {p.name}
                                </button>
                            );
                        }) : <span className="text-muted-foreground">—</span>}
                    </div>
                )}
            </div>
            <Info label="2nd QC member" value={active && readOnly ? active.submittedByName : header?.secondQc?.name} />
            <Info label="Date" value={fmt(active && readOnly ? active.submittedAt : new Date())} />
        </div>

        {/* Section A */}
        <section>
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-foreground">Verification points</h3>
                {!readOnly && <span className="text-xs text-muted-foreground">{v.answered} / {template.points.length} answered · comments optional</span>}
            </div>
            <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
                {template.points.map((p, i) => {
                    const a = form.answers[p.key] || {};
                    const err = errors[`answers.${p.key}`];
                    const complete = !!a.answer;
                    return (
                        <div key={p.key} id={`review-answers.${p.key}`} className={`px-4 py-3 scroll-mt-24 ${err ? "bg-red-50/60 dark:bg-red-500/5" : ""}`}>
                            <div className="flex flex-col md:flex-row md:items-center gap-3">
                                <span
                                    title={complete ? "Complete" : "Needs an answer and a comment"}
                                    className={`h-6 w-6 shrink-0 rounded-full text-[11px] font-semibold flex items-center justify-center ${complete ? "bg-emerald-500 text-white" : err ? "bg-red-500 text-white" : "bg-muted text-muted-foreground"}`}
                                >
                                    {complete ? "✓" : i + 1}
                                </span>
                                <p className="flex-1 text-sm text-foreground">{p.question}</p>
                                <div className="flex shrink-0 gap-1" role="radiogroup" aria-label={p.question}>
                                    {ANSWERS.map((o) => (
                                        <button key={o.v} type="button" role="radio" aria-checked={a.answer === o.v} disabled={readOnly}
                                            onClick={() => setAnswer(p.key, { answer: o.v })}
                                            className={`min-w-[52px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${a.answer === o.v ? o.cls : "border-border text-muted-foreground hover:bg-muted"} disabled:cursor-default ${readOnly && a.answer !== o.v ? "opacity-40" : ""}`}>
                                            {o.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {readOnly ? (
                                a.comment ? <p className="mt-2 ml-9 text-xs text-muted-foreground whitespace-pre-wrap">💬 {a.comment}</p> : null
                            ) : (
                                <textarea rows={2} value={a.comment || ""} onChange={(e) => setAnswer(p.key, { comment: e.target.value })}
                                    placeholder="Comments / remarks (optional)"
                                    className="mt-2 ml-0 md:ml-9 w-full md:w-[calc(100%-2.25rem)] rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2"
                                    style={{ "--tw-ring-color": accent }} />
                            )}
                            {err && <p className="mt-1 ml-9 text-xs text-red-600 dark:text-red-400">{err}</p>}
                        </div>
                    );
                })}
            </div>
        </section>

        {/* Section B */}
        <section id="review-causes" className="scroll-mt-24">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="text-sm font-semibold text-foreground">2nd QC – Rework cause</h3>
                <label className={`flex items-center gap-2 text-xs ${readOnly ? "text-muted-foreground" : "text-foreground cursor-pointer"}`}>
                    <input type="checkbox" disabled={readOnly} checked={form.noRework} onChange={(e) => set((f) => ({ ...f, noRework: e.target.checked }))} />
                    No rework on this task
                </label>
            </div>
            {!form.noRework && (
                <div className="rounded-xl border border-border overflow-hidden">
                    <div className="hidden md:grid grid-cols-[1fr_120px_1fr] gap-3 px-4 py-2 bg-muted/40 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <span>Rework cause</span><span>Percentage *</span><span>Remarks (optional)</span>
                    </div>
                    <div className="divide-y divide-border">
                        {template.causes.map((c) => {
                            const st = form.causes[c.key] || {};
                            const err = errors[`causes.${c.key}`];
                            if (readOnly && !st.checked) return null;
                            return (
                                <div key={c.key} id={`review-causes.${c.key}`} className={`grid md:grid-cols-[1fr_120px_1fr] gap-2 md:gap-3 px-4 py-2.5 items-center scroll-mt-24 ${err ? "bg-red-50/60 dark:bg-red-500/5" : ""}`}>
                                    <label className="flex items-center gap-2 text-sm text-foreground">
                                        <input type="checkbox" disabled={readOnly} checked={!!st.checked} onChange={(e) => setCause(c.key, { checked: e.target.checked })} />
                                        {c.label}
                                        {c.other && (st.checked || readOnly) && (
                                            <input disabled={readOnly} value={st.otherText || ""} onChange={(e) => setCause(c.key, { otherText: e.target.value })} placeholder="Describe…"
                                                className="ml-1 flex-1 min-w-0 rounded-md border border-border bg-background px-2 py-1 text-xs" />
                                        )}
                                    </label>
                                    <div className="flex items-center gap-1">
                                        <input type="number" min={0} max={100} disabled={readOnly || !st.checked} value={st.percent ?? ""}
                                            onChange={(e) => setCause(c.key, { percent: e.target.value, checked: true })}
                                            className="w-20 rounded-md border border-border bg-background px-2 py-1 text-sm tabular-nums disabled:opacity-50" />
                                        <span className="text-sm text-muted-foreground">%</span>
                                    </div>
                                    <input disabled={readOnly || !st.checked} value={st.remarks || ""} onChange={(e) => setCause(c.key, { remarks: e.target.value })} placeholder="Remarks (optional)"
                                        className="rounded-md border border-border bg-background px-2 py-1 text-sm disabled:opacity-50" />
                                    {err && <p className="md:col-span-3 text-xs text-red-600 dark:text-red-400">{err}</p>}
                                </div>
                            );
                        })}
                    </div>
                    {/* Total */}
                    <div className="px-4 py-3 border-t border-border bg-muted/30">
                        <div className="flex items-center justify-between text-sm">
                            <span className="font-semibold text-foreground">Total</span>
                            <span className={`font-bold tabular-nums ${Math.abs(v.total - 100) <= 0.01 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>{v.total}%</span>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, v.total)}%`, background: Math.abs(v.total - 100) <= 0.01 ? "#10b981" : v.total > 100 ? "#ef4444" : accent }} />
                        </div>
                    </div>
                </div>
            )}
            {errors.causes && <p className="mt-2 text-xs text-red-600 dark:text-red-400 flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> {errors.causes}</p>}
        </section>

        {/* Section C */}
        <section id="review-remarks" className="scroll-mt-24">
            <h3 className="text-sm font-semibold text-foreground mb-2">2nd QC member remarks{!readOnly && <span className="ml-1 text-xs font-normal text-muted-foreground">(optional)</span>}</h3>
            {readOnly ? (
                <p className="rounded-xl border border-border bg-muted/30 p-3 text-sm text-foreground whitespace-pre-wrap">{form.remarks}</p>
            ) : (
                <textarea rows={3} value={form.remarks} onChange={(e) => set((f) => ({ ...f, remarks: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2" style={{ "--tw-ring-color": accent }} />
            )}
            {errors.remarks && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.remarks}</p>}
            {readOnly && active && <p className="mt-2 text-xs text-muted-foreground">Signed by <b className="text-foreground">{active.submittedByName}</b> ({active.submittedByRole}) on {fmt(active.submittedAt)}</p>}
        </section>
        </>
    );
}

function Info({ label, value }) {
    return (
        <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">{label}</p>
            <p className="font-medium text-foreground truncate" title={value || ""}>{value || "—"}</p>
        </div>
    );
}
