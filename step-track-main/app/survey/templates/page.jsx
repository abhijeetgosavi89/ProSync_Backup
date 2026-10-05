"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { Plus, FileText, Copy, Archive, ArchiveRestore, Pencil, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { useAccent } from "@/app/components/survey/surveyUi";

/** Form library — the four seeded 360° forms plus any custom ones. */
export default function SurveyTemplatesPage() {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const { accent, soft } = useAccent();
    const [list, setList] = useState(null);
    const [showArchived, setShowArchived] = useState(false);

    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall("survey/templates", showArchived ? { archived: "1" } : null, user.token, { suppressErrorToast: true })
            .then((r) => setList(r?.data?.templates || []))
            .catch(() => setList([]));
    }, [user?.token, showArchived]);
    useEffect(() => { load(); }, [load]);

    const act = async (t, path, body, msg) => {
        try {
            const r = await PostCall(`survey/templates/${t._id}/${path}`, body || {}, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || msg);
            if (path === "duplicate" && r?.data?.template?._id) router.push(`/survey/templates/${r.data.template._id}`);
            else load();
        } catch (err) { toast.error(err?.response?.data?.message || "Something went wrong"); }
    };

    return (
        <SurveyShell
            title="Forms"
            subtitle="The questions raters answer. Edit a form, or copy one as a starting point."
            actions={<Button asChild className="text-white" style={{ background: accent }}><Link href="/survey/templates/new"><Plus className="h-4 w-4 mr-1.5" /> New form</Link></Button>}
        >
            <label className="flex items-center gap-2 text-xs text-muted-foreground w-fit cursor-pointer">
                <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived forms
            </label>
            {list === null ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {list.map((t) => (
                        <div key={t._id} className={`rounded-2xl border bg-card flex flex-col hover:shadow-md transition-shadow ${t.status === "archived" ? "opacity-60" : ""}`}>
                            <Link href={`/survey/templates/${t._id}`} className="p-4 flex-1 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <span className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ background: soft, color: accent }}><FileText className="h-5 w-5" /></span>
                                    <div className="flex gap-1">
                                        {t.systemKey && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"><Sparkles className="h-3 w-3" /> Standard form</span>}
                                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">v{t.version}</span>
                                    </div>
                                </div>
                                <div>
                                    <p className="font-semibold text-foreground leading-snug">{t.name}</p>
                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.description}</p>
                                </div>
                                <p className="text-sm">
                                    <span className="rounded-md px-1.5 py-0.5 text-xs font-medium" style={{ background: soft, color: accent }}>{t.raterLabel}</span>
                                    <span className="text-muted-foreground mx-1.5">rates</span>
                                    <span className="rounded-md px-1.5 py-0.5 text-xs font-medium" style={{ background: soft, color: accent }}>{t.subjectLabel}</span>
                                </p>
                                <div className="flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
                                    <span><b className="text-foreground">{t.ratingCount}</b> ratings</span>
                                    <span><b className="text-foreground">{t.questionCount - t.ratingCount}</b> other</span>
                                    <span><b className="text-foreground">{t.surveys}</b> surveys{t.liveSurveys ? ` (${t.liveSurveys} live)` : ""}</span>
                                </div>
                            </Link>
                            <div className="flex flex-wrap gap-1 border-t px-2 py-2">
                                <Button size="sm" variant="ghost" className="h-8 text-xs" asChild><Link href={`/survey/templates/${t._id}`}><Pencil className="h-3.5 w-3.5 mr-1" /> Edit</Link></Button>
                                <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => act(t, "duplicate", {}, "Copy created")}><Copy className="h-3.5 w-3.5 mr-1" /> Copy</Button>
                                {t.status !== "archived" && <Button size="sm" variant="ghost" className="h-8 text-xs" asChild><Link href={`/survey/new?templateId=${t._id}`}><Send className="h-3.5 w-3.5 mr-1" /> Launch</Link></Button>}
                                <Button size="sm" variant="ghost" className="h-8 text-xs ml-auto" title={t.status === "archived" ? "Restore" : "Archive"} onClick={() => act(t, "status", { status: t.status === "archived" ? "active" : "archived" }, "Updated")}>
                                    {t.status === "archived" ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </SurveyShell>
    );
}
