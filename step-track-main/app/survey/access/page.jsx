"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { UserPlus, Trash2, ShieldCheck, Crown } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall, DeleteCall } from "@/app/assets/apicall";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { Avatar, useAccent, fmtDate } from "@/app/components/survey/surveyUi";

/** Super Developer: who may create forms, launch surveys and see results. */
export default function SurveyAccessPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccent();
    const [members, setMembers] = useState(null);
    const [adding, setAdding] = useState([]);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall("survey/access", null, user.token, { suppressErrorToast: true }).then((r) => setMembers(r?.data?.members || [])).catch(() => setMembers([]));
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const add = async () => {
        setBusy(true);
        try {
            const r = await PostCall("survey/access", { employeeIds: adding }, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || "Added");
            setAdding([]);
            load();
        } catch (err) { toast.error(err?.response?.data?.message || "Couldn't add"); }
        finally { setBusy(false); }
    };
    const remove = async (id) => {
        try { await DeleteCall(`survey/access/${id}`, {}, user.token, { suppressErrorToast: true }); toast.success("Access removed"); load(); }
        catch (err) { toast.error(err?.response?.data?.message || "Couldn't remove"); }
    };

    return (
        <SurveyShell superDevOnly title="Survey access" subtitle="People on this list can create and edit forms, launch surveys, send reminders, and see results and exports.">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
                <section className="rounded-2xl border bg-card overflow-hidden">
                    <div className="px-4 py-3 border-b flex items-center gap-2"><ShieldCheck className="h-4 w-4" style={{ color: accent }} /><p className="text-sm font-semibold text-foreground">Survey managers</p></div>
                    <ul className="divide-y">
                        <li className="flex items-center gap-3 px-4 py-3" style={{ background: soft }}>
                            <span className="h-9 w-9 rounded-full flex items-center justify-center text-white" style={{ background: accent }}><Crown className="h-4 w-4" /></span>
                            <div className="flex-1"><p className="text-sm font-medium text-foreground">Super Developer</p><p className="text-[11px] text-muted-foreground">Always has access</p></div>
                        </li>
                        {members === null ? <li className="p-4"><Skeleton className="h-10" /></li> : members.map((m) => (
                            <li key={m.employeeId._id} className="flex items-center gap-3 px-4 py-3">
                                <Avatar person={{ name: `${m.employeeId.firstName} ${m.employeeId.lastName}`, color: m.employeeId.color, initials: m.employeeId.initials }} size={36} />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-foreground truncate">{m.employeeId.firstName} {m.employeeId.lastName}</p>
                                    <p className="text-[11px] text-muted-foreground truncate">{m.employeeId.designation || m.employeeId.email} · added {fmtDate(m.addedAt)}{m.addedBy ? ` by ${m.addedBy.firstName}` : ""}</p>
                                </div>
                                <Button size="sm" variant="ghost" className="text-red-600" onClick={() => remove(m.employeeId._id)}><Trash2 className="h-4 w-4" /></Button>
                            </li>
                        ))}
                        {members?.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted-foreground">No one else yet — add people on the right.</li>}
                    </ul>
                </section>
                <section className="rounded-2xl border bg-card p-4 space-y-3">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2"><UserPlus className="h-4 w-4 text-muted-foreground" /> Add managers</p>
                    <EmployeeCombobox multiple value={adding} onChange={setAdding} exclude={(members || []).map((m) => m.employeeId._id)} placeholder="Choose people…" />
                    <Button className="w-full text-white" style={{ background: accent }} disabled={!adding.length || busy} onClick={add}>Give access{adding.length ? ` (${adding.length})` : ""}</Button>
                    <p className="text-[11px] text-muted-foreground">Managers see results, exports and who submitted each form (Results). The people being rated never see rater names.</p>
                </section>
            </div>
        </SurveyShell>
    );
}
