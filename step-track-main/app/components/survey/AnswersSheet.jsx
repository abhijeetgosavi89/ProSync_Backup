"use client";

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAccent, fmtDate, scaleColor } from "./surveyUi";

/** Answers for one pair, laid out like the form. */
export default function AnswersSheet({ id, onClose, endpoint = "survey/results/pairs" }) {
    const { accent } = useAccent();
    const user = useSelector((s) => s.user?.user);
    const [d, setD] = useState(null);
    useEffect(() => {
        if (!id || !user?.token) return;
        setD(null);
        GetCall(`${endpoint}/${id}/answers`, null, user.token, { suppressErrorToast: true }).then((r) => setD(r?.data)).catch(() => setD({ error: true }));
    }, [id, user?.token, endpoint]);
    const scale = d?.template?.ratingScale || [];
    return (
        <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
                <SheetHeader>
                    <SheetTitle>{d?.pair ? `${d.pair.rater?.name} → ${d.pair.subject?.name}` : "Answers"}</SheetTitle>
                    <SheetDescription>{d?.survey?.title}{d?.pair?.formName ? ` · ${d.pair.formName}` : ""}{d?.source === "draft" ? " · draft (not submitted)" : d?.pair?.submittedAt ? ` · submitted ${fmtDate(d.pair.submittedAt)}` : ""}</SheetDescription>
                </SheetHeader>
                <div className="mt-4 space-y-4">
                    {!d ? <Skeleton className="h-64 rounded-xl" /> : d.error ? <p className="text-sm text-red-600">Couldn&apos;t load.</p>
                        : !d.answers ? <p className="text-sm text-muted-foreground">{d.source === "unlinked" ? "Submitted before answers were linked to raters — the Super Developer can link it from Survey → Submissions." : "No answers yet."}</p>
                            : (d.template?.sections || []).map((sec) => (
                                <section key={sec.title} className="rounded-xl border p-3 space-y-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{sec.title}</p>
                                    {(sec.questions || []).map((qq) => {
                                        const a = d.answers?.[qq.key];
                                        const c = qq.type === "rating" && a?.value ? scaleColor(a.value, scale.length || 5) : null;
                                        const label = qq.type === "rating" ? scale.find((x) => x.value === a?.value)?.label : null;
                                        return (
                                            <div key={qq.key} className="flex items-start justify-between gap-3 text-sm">
                                                <span className="text-foreground">{qq.title}</span>
                                                <span className="shrink-0 max-w-[55%] text-right">
                                                    {!a ? <span className="text-muted-foreground">—</span>
                                                        : qq.type === "rating" ? <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: c?.soft, color: c?.solid }}>{a.value}{label ? ` · ${label}` : ""}</span>
                                                            : qq.type === "single_choice" ? <span className="text-foreground">{a.value === "__other" ? `Other: ${a.text || ""}` : a.value}</span>
                                                                : <span className="text-foreground whitespace-pre-wrap">{a.text}</span>}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </section>
                            ))}
                    {d?.answers && !d.template && <pre className="text-xs whitespace-pre-wrap" style={{ color: accent }}>{JSON.stringify(d.answers, null, 2)}</pre>}
                </div>
            </SheetContent>
        </Sheet>
    );
}
