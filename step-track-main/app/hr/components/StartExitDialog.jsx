"use client";

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { addToast } from "@heroui/toast";
import { PostCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import { SelectInput } from "@/app/onboarding/components/ui";
import { useAccentColors } from "./HrShell";
import { EXIT_TYPES } from "./hrUtils";

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (iso, n) => { const d = new Date(iso); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

/** Open an exit case (offboarding checklist). The account stays active until the case is completed. */
export default function StartExitDialog({ open, onOpenChange, employeeId: preset, employeeName, onStarted }) {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const { accent } = useAccentColors();
    const [form, setForm] = useState({});
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) setForm({ employeeId: preset || "", type: "resignation", resignationDate: today(), noticeDays: 30, lastWorkingDay: plusDays(today(), 30), reason: "" });
    }, [open, preset]);

    const set = (k, v) => setForm((f) => {
        const next = { ...f, [k]: v };
        if ((k === "resignationDate" || k === "noticeDays") && next.resignationDate) next.lastWorkingDay = plusDays(next.resignationDate, Number(next.noticeDays) || 0);
        return next;
    });

    const submit = async () => {
        setBusy(true);
        try {
            const r = await PostCall("hr/exits", form, user.token, { suppressErrorToast: true });
            addToast({ title: "Exit started", description: "HR, the manager and the employee have been notified.", color: "success" });
            onOpenChange(false);
            if (onStarted) onStarted(r?.data?.exit);
            else router.push(`/hr/exits/${r?.data?.exit?._id}`);
        } catch (err) { toastApiError(err, "Couldn't start the exit"); }
        finally { setBusy(false); }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Start exit{employeeName ? ` — ${employeeName}` : ""}</DialogTitle>
                    <DialogDescription>Opens the offboarding checklist: asset return, license seats, access removal, exit interview and full &amp; final. The account is deactivated only when the checklist is completed.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-3 sm:grid-cols-2">
                    {!preset && (
                        <label className="space-y-1 sm:col-span-2">
                            <span className="text-xs font-medium text-muted-foreground">Employee</span>
                            <EmployeeCombobox value={form.employeeId} onChange={(v) => set("employeeId", v)} />
                        </label>
                    )}
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Type</span>
                        <SelectInput value={form.type} onChange={(v) => set("type", v || "resignation")} options={EXIT_TYPES} className="h-10" />
                    </label>
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">{form.type === "resignation" ? "Resignation date" : "Notice date"}</span>
                        <Input type="date" value={form.resignationDate || ""} onChange={(e) => set("resignationDate", e.target.value)} />
                    </label>
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Notice period (days)</span>
                        <Input type="number" min={0} max={180} value={form.noticeDays ?? ""} onChange={(e) => set("noticeDays", e.target.value)} />
                    </label>
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Last working day *</span>
                        <Input type="date" value={form.lastWorkingDay || ""} onChange={(e) => set("lastWorkingDay", e.target.value)} />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-medium text-muted-foreground">Reason / notes (HR only)</span>
                        <Textarea rows={3} value={form.reason || ""} onChange={(e) => set("reason", e.target.value)} />
                    </label>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={submit} disabled={busy || !form.employeeId || !form.lastWorkingDay} className="text-white" style={{ background: accent }}>{busy ? "Starting…" : "Start exit"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
