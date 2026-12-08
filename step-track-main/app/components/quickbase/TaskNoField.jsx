"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, Loader2, Link2 } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { Input } from "@/components/ui/input";

/** Thermal Systems tasks: the Task No is the QuickBase task number (Record ID#). */
export const isThermalProject = (project) => /therm/i.test(String(project?.clientName || ""));

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");

/**
 * Optional "Task No" box (digits only). While typing it checks the local QuickBase copy and shows which QuickBase task it is,
 * and warns if other ProSync tasks already use the number (revisions of the same task legitimately share it).
 * Saving links the task to that QuickBase task automatically.
 */
export default function TaskNoField({ value, onChange, token, taskId, linkedRid, className = "" }) {
    const digits = String(value ?? "").replace(/\D/g, "").slice(0, 9);
    const [check, setCheck] = useState(null); // null | "loading" | { found, noData, task, usedBy } | { error }

    useEffect(() => {
        if (!digits || !token) { setCheck(null); return; }
        let live = true;
        setCheck("loading");
        const t = setTimeout(() => {
            GetCall(`quickbase/task-no/${digits}`, taskId ? { taskId } : null, token, { suppressErrorToast: true })
                .then((r) => { if (live) setCheck(r?.data || null); })
                .catch(() => { if (live) setCheck({ error: true }); });
        }, 400);
        return () => { live = false; clearTimeout(t); };
    }, [digits, token, taskId]);

    const info = check && check !== "loading" && !check.error ? check : null;
    const others = info?.usedBy || [];

    return (
        <div className={`space-y-1.5 ${className}`}>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                Task No <span className="font-normal">(QuickBase · optional)</span>
                {linkedRid && Number(linkedRid) === Number(digits) && <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600"><Link2 className="h-3 w-3" /> linked</span>}
            </label>
            <div className="relative">
                <Input inputMode="numeric" autoComplete="off" placeholder="e.g. 16607" value={digits} maxLength={9}
                    onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 9))} className="h-10 pr-8" />
                {check === "loading" && <Loader2 className="absolute right-2.5 top-3 h-4 w-4 animate-spin text-muted-foreground" />}
                {info?.found && <CheckCircle2 className="absolute right-2.5 top-3 h-4 w-4 text-emerald-600" />}
                {info && !info.found && !info.noData && <AlertTriangle className="absolute right-2.5 top-3 h-4 w-4 text-amber-600" />}
            </div>
            {info?.found && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    QuickBase #{info.task.rid} · {info.task.jobName || "—"} · {info.task.taskType || "task"}{info.task.status ? ` · ${info.task.status}` : ""}{info.task.dueDate ? ` · due ${fmt(info.task.dueDate)}` : ""}
                </p>
            )}
            {info && !info.found && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    {info.noData ? "QuickBase data isn't synced here yet — the number is saved and links after the next sync." : "No QuickBase task with this number in the synced copy yet (it links automatically once it appears)."}
                </p>
            )}
            {others.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                    Also on {others.length} other ProSync task{others.length > 1 ? "s" : ""}: {others.slice(0, 3).map((o) => `${o.projectNumber}${o.revisionNumber ? ` Rev ${o.revisionNumber}` : ""}`).join(", ")}{others.length > 3 ? "…" : ""} (fine for revisions)
                </p>
            )}
            {!digits && <p className="text-[11px] text-muted-foreground">Leave empty if you don&apos;t have it yet — it can be added later.</p>}
        </div>
    );
}
