"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Trash2, UserPlus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import useInventoryApi from "./useInventoryApi";
import { EmployeeChip, formatDate, LICENSE_TYPES } from "./inventoryUtils";
import { ConfirmDialog } from "./AssetActionDialogs";

/**
 * Seat roster for one tracked subscription: who holds a seat, bulk-assign
 * more (blocked beyond purchased seats unless explicitly over-allocated),
 * and revoke.
 */
export default function LicenseSeatsSheet({ license, open, onOpenChange, onChanged }) {
    const api = useInventoryApi();
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [employeeIds, setEmployeeIds] = useState([]);
    const [accountEmail, setAccountEmail] = useState("");
    const [allowOver, setAllowOver] = useState(false);
    const [saving, setSaving] = useState(false);
    const [revokeFor, setRevokeFor] = useState(null);

    const load = useCallback(async () => {
        if (!license?._id || !api.token) return;
        setLoading(true);
        try {
            const r = await api.get(`licenses/${license._id}/assignments`);
            setRows(r?.assignments || []);
        } catch {
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, [license?._id, api]);

    useEffect(() => {
        if (open) { setEmployeeIds([]); setAccountEmail(""); setAllowOver(false); load(); }
    }, [open, load]);

    const total = license?.seats?.total ?? license?.seatSummary?.total ?? null;
    const used = rows.length;
    const free = total == null ? Infinity : total - used;
    const exceeds = total != null && employeeIds.length > Math.max(0, free);

    const assign = async () => {
        setSaving(true);
        const res = await api.mutate("post", `licenses/${license._id}/assignments`, {
            employeeIds, accountEmail: employeeIds.length === 1 ? accountEmail || undefined : undefined, allowOverAllocation: allowOver,
        }, { error: "Couldn't assign seats" });
        setSaving(false);
        if (res) { setEmployeeIds([]); setAccountEmail(""); setAllowOver(false); load(); onChanged?.(); }
    };

    const revoke = async () => {
        const res = await api.mutate("delete", `licenses/assignments/${revokeFor._id}`, {}, { success: "Seat revoked", error: "Couldn't revoke" });
        if (res) { setRevokeFor(null); load(); onChanged?.(); }
    };

    const pct = total ? Math.min(100, (used / total) * 100) : 0;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
                <SheetHeader>
                    <SheetTitle>{license?.name}</SheetTitle>
                    <SheetDescription>
                        {[license?.vendor, LICENSE_TYPES.find((t) => t.value === license?.licenseType)?.label].filter(Boolean).join(" · ")}
                        {license?.renewalDate ? ` · renews ${formatDate(license.renewalDate)}` : ""}
                    </SheetDescription>
                </SheetHeader>

                <div className="mt-5 space-y-5">
                    {/* Seat meter */}
                    <div className="rounded-lg border border-border p-4">
                        <div className="flex items-end justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">Seats assigned</p>
                                <p className="text-2xl font-bold text-foreground">{used}<span className="text-base font-normal text-muted-foreground"> / {total ?? "∞"}</span></p>
                            </div>
                            <p className={`text-sm font-medium ${free < 0 ? "text-red-600" : free === 0 ? "text-amber-600" : "text-emerald-600"}`}>
                                {total == null ? "No seat limit set" : free < 0 ? `${Math.abs(free)} over-allocated` : `${free} available`}
                            </p>
                        </div>
                        {total != null && (
                            <div className="mt-3 h-2 rounded-full bg-muted overflow-hidden">
                                <div className={`h-full rounded-full ${free < 0 ? "bg-red-500" : "bg-blue-500"}`} style={{ width: `${Math.max(2, pct)}%` }} />
                            </div>
                        )}
                    </div>

                    {/* Assign */}
                    <div className="space-y-3 rounded-lg border border-border p-4">
                        <p className="text-sm font-medium text-foreground flex items-center gap-2"><UserPlus className="h-4 w-4" /> Assign seats</p>
                        <EmployeeCombobox multiple value={employeeIds} onChange={setEmployeeIds} exclude={rows.map((r) => r.employeeId?._id)} placeholder="Select one or more employees…" />
                        {employeeIds.length === 1 && (
                            <div className="space-y-1">
                                <Label className="text-xs">Account / login (optional — defaults to their work email)</Label>
                                <Input value={accountEmail} onChange={(e) => setAccountEmail(e.target.value)} placeholder="name@company.com" />
                            </div>
                        )}
                        {exceeds && (
                            <div className="rounded-md bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-sm">
                                <p className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300"><AlertTriangle className="h-4 w-4" /> Only {Math.max(0, free)} seat(s) left</p>
                                <p className="text-xs text-amber-700 dark:text-amber-300/80 mt-1">Buy more seats (update the subscription), revoke unused ones, or knowingly over-allocate.</p>
                                <label className="flex items-center gap-2 mt-2 text-xs text-amber-900 dark:text-amber-200">
                                    <Checkbox checked={allowOver} onCheckedChange={(v) => setAllowOver(!!v)} /> Assign anyway (counts as seat shortfall)
                                </label>
                            </div>
                        )}
                        <Button onClick={assign} disabled={saving || !employeeIds.length || (exceeds && !allowOver)} className="w-full">
                            {saving ? "Assigning…" : `Assign ${employeeIds.length || ""} seat(s)`}
                        </Button>
                    </div>

                    {/* Roster */}
                    <div>
                        <p className="text-sm font-medium text-foreground mb-2">Seat holders</p>
                        {loading ? (
                            <Skeleton className="h-40 w-full" />
                        ) : !rows.length ? (
                            <p className="text-sm text-muted-foreground py-6 text-center border border-dashed border-border rounded-lg">No seats assigned yet.</p>
                        ) : (
                            <ul className="divide-y divide-border rounded-lg border border-border">
                                {rows.map((r) => (
                                    <li key={r._id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                                        <EmployeeChip employee={r.employeeId} sub={`${r.accountEmail || r.employeeId?.email || ""} · since ${formatDate(r.assignedAt)}`} />
                                        <div className="flex items-center gap-2 shrink-0">
                                            {r.status === "pending_revoke" && <span className="text-[11px] rounded-full bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 px-2 py-0.5">Revoke pending</span>}
                                            <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-600" onClick={() => setRevokeFor(r)} aria-label="Revoke">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <ConfirmDialog
                    open={!!revokeFor}
                    onOpenChange={(o) => !o && setRevokeFor(null)}
                    title="Revoke this seat?"
                    description={`Frees one ${license?.name} seat. Remember to also remove the user in ${license?.vendor || "the vendor"}'s admin console.`}
                    confirmLabel="Revoke seat"
                    destructive
                    onConfirm={revoke}
                />
            </SheetContent>
        </Sheet>
    );
}
