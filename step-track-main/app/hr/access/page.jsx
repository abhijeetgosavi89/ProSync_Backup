"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { ShieldCheck, Trash2, UserPlus, Info } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, DeleteCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import HrShell, { useAccentColors } from "../components/HrShell";
import HrGuard from "../components/HrGuard";

/**
 * Super Developer manages who has HR access: private records (bank, Aadhaar,
 * PAN, contacts), onboarding answers, attendance admin and shifts.
 */
export default function HrAccessPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccentColors();
    const [members, setMembers] = useState(null);
    const [missingDefaults, setMissingDefaults] = useState([]);
    const [adding, setAdding] = useState([]);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/access", null, user.token, { suppressErrorToast: true });
            setMembers(r?.data?.members || []);
            setMissingDefaults(r?.data?.missingDefaults || []);
        } catch (err) { toastApiError(err, "Couldn't load HR access"); setMembers([]); }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const add = async () => {
        setBusy(true);
        try {
            const r = await PostCall("hr/access", { employeeIds: adding }, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Added", color: "success" });
            setAdding([]);
            load();
        } catch (err) { toastApiError(err, "Couldn't add"); } finally { setBusy(false); }
    };
    const remove = async (m) => {
        if (!window.confirm(`Remove HR access for ${m.employeeId?.firstName} ${m.employeeId?.lastName}?`)) return;
        try {
            await DeleteCall(`hr/access/${m.employeeId?._id}`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: "Access removed", color: "success" });
            load();
        } catch (err) { toastApiError(err, "Couldn't remove"); }
    };

    return (
        <HrGuard superDevOnly>
            <HrShell title="HR access" subtitle="People who can see and edit private employee records, onboarding answers, attendance and shifts.">
                {missingDefaults.length > 0 && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        <Info className="h-4 w-4 mt-0.5 shrink-0" />
                        <span>
                            Default HR member{missingDefaults.length > 1 ? "s" : ""} not found in ProSync yet: <b>{missingDefaults.join(", ")}</b>.
                            Add them as employees first, then grant access here.
                        </span>
                    </div>
                )}
                <div className="grid gap-5 lg:grid-cols-3">
                    <section className="lg:col-span-2 rounded-2xl border border-border bg-card">
                        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4" style={{ color: accent }} />
                            <p className="text-sm font-semibold text-foreground">Members {members ? `(${members.length})` : ""}</p>
                        </div>
                        {members === null ? <div className="p-5"><Skeleton className="h-32 w-full" /></div> : !members.length ? (
                            <p className="p-8 text-center text-sm text-muted-foreground">No one yet. Only the Super Developer account has HR access.</p>
                        ) : (
                            <ul className="divide-y divide-border">
                                {members.map((m) => (
                                    <li key={m._id} className="flex items-center gap-3 px-5 py-3">
                                        <span className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0" style={{ background: m.employeeId?.color || "#64748b" }}>
                                            {m.employeeId?.firstName?.[0]}{m.employeeId?.lastName?.[0]}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium text-foreground truncate">
                                                {m.employeeId ? `${m.employeeId.firstName} ${m.employeeId.lastName}` : "Deleted user"}
                                                {m.employeeId?.isDeleted && <span className="ml-1 text-[11px] text-red-600">(left)</span>}
                                            </p>
                                            <p className="text-xs text-muted-foreground truncate">
                                                {[m.employeeId?.designation, m.employeeId?.email].filter(Boolean).join(" · ")}
                                                {" · added "}{new Date(m.addedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                                {m.addedBy ? ` by ${m.addedBy.firstName}` : " (default)"}
                                            </p>
                                        </div>
                                        <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-red-600" onClick={() => remove(m)} aria-label="Remove access"><Trash2 className="h-4 w-4" /></Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <div className="space-y-4">
                        <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
                            <p className="text-sm font-semibold text-foreground flex items-center gap-2"><UserPlus className="h-4 w-4" /> Grant access</p>
                            <EmployeeCombobox multiple value={adding} onChange={setAdding} exclude={(members || []).map((m) => m.employeeId?._id)} placeholder="Choose employees…" />
                            <Button className="w-full text-white" style={{ background: accent }} disabled={busy || !adding.length} onClick={add}>{busy ? "Adding…" : `Grant HR access${adding.length ? ` (${adding.length})` : ""}`}</Button>
                        </section>
                        <section className="rounded-2xl p-4 text-sm space-y-2" style={{ background: soft }}>
                            <p className="font-semibold text-foreground flex items-center gap-2"><Info className="h-4 w-4" /> What HR access allows</p>
                            <ul className="list-disc pl-5 text-muted-foreground space-y-1">
                                <li>View and edit every employee&apos;s private record</li>
                                <li>Reveal Aadhaar / PAN / bank numbers (each reveal is audit-logged)</li>
                                <li>See onboarding answers, nudge and reopen onboarding</li>
                                <li>Attendance dashboard, log sheet, reports and regularisations</li>
                                <li>Create shifts and assign them</li>
                            </ul>
                            <p className="text-xs text-muted-foreground">Changes apply within a minute; the person may need to refresh.</p>
                        </section>
                    </div>
                </div>
            </HrShell>
        </HrGuard>
    );
}
