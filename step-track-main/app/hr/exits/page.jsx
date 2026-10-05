"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { DoorOpen, Plus, CalendarX2 } from "lucide-react";
import { GetCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import HrShell, { useAccentColors } from "../components/HrShell";
import StartExitDialog from "../components/StartExitDialog";
import { EXIT_TYPES, fmtDate, personName, daysUntil, Avatar, Ring } from "../components/hrUtils";

const FILTERS = [["in_progress", "In progress"], ["completed", "Completed"], ["cancelled", "Cancelled"], ["all", "All"]];

/** Offboarding cases with checklist progress. */
export default function ExitsPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [status, setStatus] = useState("in_progress");
    const [exits, setExits] = useState(null);
    const [open, setOpen] = useState(false);

    const load = useCallback(async () => {
        if (!user?.token) return;
        setExits(null);
        try {
            const r = await GetCall("hr/exits", { status }, user.token, { suppressErrorToast: true });
            setExits(r?.data?.exits || []);
        } catch (err) { toastApiError(err, "Couldn't load exits"); setExits([]); }
    }, [user?.token, status]);
    useEffect(() => { load(); }, [load]);

    return (
        <HrShell
            title="Exits"
            subtitle="Offboarding checklists — assets, license seats, access, exit interview and full & final."
            actions={<Button onClick={() => setOpen(true)} className="text-white" style={{ background: accent }}><Plus className="h-4 w-4 mr-1.5" /> Start exit</Button>}
        >
            <div className="flex gap-1">
                {FILTERS.map(([k, l]) => (
                    <button key={k} onClick={() => setStatus(k)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${status === k ? "text-white" : "text-muted-foreground hover:bg-muted"}`} style={status === k ? { background: accent } : undefined}>{l}</button>
                ))}
            </div>

            {exits === null ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
            ) : !exits.length ? (
                <div className="rounded-2xl border border-border bg-card py-16 text-center">
                    <DoorOpen className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">No {status === "all" ? "" : FILTERS.find((f) => f[0] === status)[1].toLowerCase() + " "}exits.</p>
                </div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {exits.map((e) => {
                        const d = daysUntil(e.lastWorkingDay);
                        const open = e.tasks.filter((t) => t.status === "pending").length;
                        return (
                            <Link key={e._id} href={`/hr/exits/${e._id}`} className="rounded-2xl border border-border bg-card p-4 hover:shadow-md transition-shadow flex flex-col gap-3">
                                <div className="flex items-center gap-3">
                                    <Avatar person={e.employeeId} size={10} />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold text-foreground truncate">{personName(e.employeeId)}</p>
                                        <p className="text-xs text-muted-foreground truncate">{e.employeeId?.designation || e.employeeId?.department || "—"}</p>
                                    </div>
                                    <Ring percent={e.progress} accent={e.status === "completed" ? "#10b981" : accent} />
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{EXIT_TYPES.find((t) => t.value === e.type)?.label}</span>
                                    <span className={`flex items-center gap-1 font-medium ${e.status === "in_progress" && d !== null && d <= 3 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
                                        <CalendarX2 className="h-3.5 w-3.5" /> LWD {fmtDate(e.lastWorkingDay)}
                                        {e.status === "in_progress" && d !== null && ` · ${d < 0 ? `${-d}d ago` : d === 0 ? "today" : `${d}d`}`}
                                    </span>
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                    {e.status === "completed" ? `Completed ${fmtDate(e.completedAt)}` : e.status === "cancelled" ? "Cancelled" : open ? `${open} task(s) open` : "All tasks done — ready to complete"}
                                </p>
                            </Link>
                        );
                    })}
                </div>
            )}
            <StartExitDialog open={open} onOpenChange={setOpen} />
        </HrShell>
    );
}

