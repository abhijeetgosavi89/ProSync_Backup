"use client";

import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import useInventoryApi from "./useInventoryApi";
import { CONDITIONS, STATUS_META, StatusBadge, employeeName, formatDate } from "./inventoryUtils";

const isQuantity = (asset) => (asset?.categoryId?.trackingMode || asset?.trackingMode) === "quantity";
const available = (asset) => Math.max(0, (asset?.quantity || 0) - (asset?.assignedQuantity || 0));

function AssetHeader({ asset }) {
    if (!asset) return null;
    return (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{asset.name}</p>
                <p className="text-xs text-muted-foreground font-mono">{asset.assetTag}{asset.serialNumber ? ` · SN ${asset.serialNumber}` : ""}</p>
            </div>
            <StatusBadge status={asset.status} />
        </div>
    );
}

/** Check an asset out to an employee. */
export function AssignDialog({ asset, open, onOpenChange, onDone }) {
    const api = useInventoryApi();
    const [employeeId, setEmployeeId] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [expectedReturnDate, setExpectedReturnDate] = useState("");
    const [conditionOut, setConditionOut] = useState("");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) {
            setEmployeeId(""); setQuantity(1); setExpectedReturnDate(""); setNotes("");
            setConditionOut(asset?.condition || "good");
        }
    }, [open, asset]);

    const qtyMode = isQuantity(asset);
    const max = available(asset);

    const submit = async () => {
        setSaving(true);
        const res = await api.mutate("post", `assets/${asset._id}/assign`, {
            employeeId, quantity: qtyMode ? Number(quantity) : 1, expectedReturnDate: expectedReturnDate || undefined, conditionOut, notes,
        }, { success: "Asset assigned — the employee has been notified", error: "Couldn't assign" });
        setSaving(false);
        if (res) { onOpenChange(false); onDone?.(); }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Assign to employee</DialogTitle>
                    <DialogDescription>The employee is notified and asked to confirm receipt under My Assets.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <AssetHeader asset={asset} />
                    <div className="space-y-1">
                        <Label className="text-xs">Employee *</Label>
                        <EmployeeCombobox value={employeeId} onChange={setEmployeeId} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        {qtyMode && (
                            <div className="space-y-1">
                                <Label className="text-xs">Quantity (max {max})</Label>
                                <Input type="number" min={1} max={max} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                            </div>
                        )}
                        <div className="space-y-1">
                            <Label className="text-xs">Condition when issued</Label>
                            <Select value={conditionOut} onValueChange={setConditionOut}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{CONDITIONS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Expected return (loans only)</Label>
                            <Input type="date" value={expectedReturnDate} onChange={(e) => setExpectedReturnDate(e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Notes</Label>
                        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Charger, bag, handover remarks…" />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={submit} disabled={saving || !employeeId || (qtyMode && (Number(quantity) < 1 || Number(quantity) > max))}>
                        {saving ? "Assigning…" : "Assign"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Check an asset back in. For quantity-tracked stock the holder must be chosen,
 * so the dialog loads the asset's open assignments. `assignmentId` pre-selects one.
 */
export function ReturnDialog({ asset, assignmentId: presetAssignment, open, onOpenChange, onDone }) {
    const api = useInventoryApi();
    const [assignments, setAssignments] = useState([]);
    const [assignmentId, setAssignmentId] = useState("");
    const [conditionIn, setConditionIn] = useState("good");
    const [nextStatus, setNextStatus] = useState("in_stock");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open || !asset?._id) return;
        setConditionIn(asset.condition || "good");
        setNextStatus("in_stock");
        setNotes("");
        setAssignmentId(presetAssignment || "");
        api.get(`assets/${asset._id}`).then((r) => {
            const open_ = (r?.assignments || []).filter((a) => ["active", "pending_return"].includes(a.status));
            setAssignments(open_);
            if (!presetAssignment && open_.length === 1) setAssignmentId(String(open_[0]._id));
        }).catch(() => setAssignments([]));
    }, [open, asset, presetAssignment, api]);

    const submit = async () => {
        setSaving(true);
        const res = await api.mutate("post", `assets/${asset._id}/return`, {
            assignmentId: assignmentId || undefined, conditionIn, nextStatus, notes,
        }, { success: "Return recorded", error: "Couldn't record the return" });
        setSaving(false);
        if (res) { onOpenChange(false); onDone?.(); }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Return asset</DialogTitle>
                    <DialogDescription>Record the condition it came back in and where it goes next.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <AssetHeader asset={asset} />
                    <div className="space-y-1">
                        <Label className="text-xs">Returned by</Label>
                        {assignments.length > 1 || isQuantity(asset) ? (
                            <Select value={assignmentId || undefined} onValueChange={setAssignmentId}>
                                <SelectTrigger><SelectValue placeholder="Choose holder…" /></SelectTrigger>
                                <SelectContent>
                                    {assignments.map((a) => (
                                        <SelectItem key={a._id} value={String(a._id)}>
                                            {employeeName(a.employeeId)}{a.quantity > 1 ? ` × ${a.quantity}` : ""} · since {formatDate(a.assignedAt)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : (
                            <p className="text-sm text-foreground">{assignments[0] ? employeeName(assignments[0].employeeId) : "—"}</p>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label className="text-xs">Condition on return</Label>
                            <Select value={conditionIn} onValueChange={setConditionIn}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{CONDITIONS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Next status</Label>
                            <Select value={nextStatus} onValueChange={setNextStatus}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {["in_stock", "in_repair", "retired", "disposed", "lost"].map((s) => (
                                        <SelectItem key={s} value={s}>{s === "lost" ? "Not returned — lost" : STATUS_META[s].label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Notes</Label>
                        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Missing charger, screen scratch…" />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={submit} disabled={saving || (!assignmentId && (assignments.length !== 1))}>
                        {saving ? "Saving…" : "Record return"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Move an unassigned asset between stock states (received, repair, retire…). */
export function StatusDialog({ asset, open, onOpenChange, onDone, initialStatus }) {
    const api = useInventoryApi();
    const [status, setStatus] = useState("in_stock");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) {
            setStatus(initialStatus || (asset?.status === "in_stock" ? "in_repair" : "in_stock"));
            setNotes("");
        }
    }, [open, asset, initialStatus]);

    const submit = async () => {
        setSaving(true);
        const res = await api.mutate("post", `assets/${asset._id}/status`, { status, notes }, { success: "Status updated", error: "Couldn't change status" });
        setSaving(false);
        if (res) { onOpenChange(false); onDone?.(); }
    };

    const options = ["in_stock", "ordered", "in_repair", "retired", "disposed", "lost"].filter((s) => s !== asset?.status);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Change status</DialogTitle>
                    <DialogDescription>To hand an asset to someone, use Assign instead.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <AssetHeader asset={asset} />
                    <div className="space-y-1">
                        <Label className="text-xs">New status</Label>
                        <Select value={status} onValueChange={setStatus}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {options.map((s) => <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Reason / notes</Label>
                        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sent to Dell service centre, ticket #…" />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={submit} disabled={saving}>{saving ? "Saving…" : "Update status"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Generic "are you sure" for destructive actions. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = "Confirm", destructive, onConfirm }) {
    const [busy, setBusy] = useState(false);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description && <DialogDescription>{description}</DialogDescription>}
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
                    <Button
                        variant={destructive ? "destructive" : "default"}
                        disabled={busy}
                        onClick={async () => {
                            setBusy(true);
                            try { await onConfirm(); } finally { setBusy(false); }
                        }}
                    >
                        {busy ? "Working…" : confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
