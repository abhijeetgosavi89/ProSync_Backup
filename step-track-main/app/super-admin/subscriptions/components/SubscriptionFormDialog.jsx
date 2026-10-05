"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    BILLING_CYCLES,
    CURRENCIES,
    DEFAULT_REMINDERS,
    parseList,
    findInvalidEmail,
    toDateInput,
    formatDate,
} from "./subscriptionUtils";

const EMPTY = {
    name: "",
    vendor: "",
    category: "",
    cost: { amount: "", currency: "INR", billingCycle: "annual" },
    startDate: "",
    renewalDate: "",
    autoRenew: true,
    cancellationNoticeDays: 0,
    tags: "",
    alertEmails: "",
    seats: { total: "", used: "" },
    reminderDays: DEFAULT_REMINDERS,
    notes: "",
    status: "active",
};

/**
 * Add / edit a subscription.
 *
 * Validates inline and shows the offending field, rather than relying on a
 * toast — the whole point of the error-handling work is that the user should
 * see exactly which field is wrong.
 */
export default function SubscriptionFormDialog({
    open,
    onOpenChange,
    initial,
    saving,
    onSave,
}) {
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});

    useEffect(() => {
        if (!open) return;

        if (initial) {
            setForm({
                name: initial.name || "",
                vendor: initial.vendor || "",
                category: initial.category || "",
                cost: {
                    amount: initial.cost?.amount ?? "",
                    currency: initial.cost?.currency || "INR",
                    billingCycle: initial.cost?.billingCycle || "annual",
                },
                startDate: toDateInput(initial.startDate),
                renewalDate: toDateInput(initial.renewalDate),
                autoRenew: initial.autoRenew ?? true,
                cancellationNoticeDays: initial.cancellationNoticeDays ?? 0,
                tags: (initial.tags || []).join(", "),
                alertEmails: (initial.alertEmails || []).join(", "),
                seats: {
                    total: initial.seats?.total ?? "",
                    used: initial.seats?.used ?? "",
                },
                reminderDays: (initial.reminders || [])
                    .filter((r) => r.enabled)
                    .map((r) => r.daysBefore),
                notes: initial.notes || "",
                status: initial.status || "active",
            });
        } else {
            setForm(EMPTY);
        }
        setErrors({});
    }, [open, initial]);

    const set = (path, value) => {
        setForm((prev) => {
            if (!path.includes(".")) return { ...prev, [path]: value };
            const [a, b] = path.split(".");
            return { ...prev, [a]: { ...prev[a], [b]: value } };
        });
        setErrors((prev) => ({ ...prev, [path]: undefined }));
    };

    const toggleReminder = (day) => {
        setForm((prev) => ({
            ...prev,
            reminderDays: prev.reminderDays.includes(day)
                ? prev.reminderDays.filter((d) => d !== day)
                : [...prev.reminderDays, day].sort((a, b) => b - a),
        }));
    };

    const validate = () => {
        const next = {};

        if (!form.name.trim()) next.name = "Give the subscription a name.";

        if (form.cost.amount === "" || form.cost.amount == null) {
            next["cost.amount"] = "Enter the cost.";
        } else if (isNaN(Number(form.cost.amount))) {
            next["cost.amount"] = "Cost must be a number.";
        } else if (Number(form.cost.amount) < 0) {
            next["cost.amount"] = "Cost can't be negative.";
        }

        if (!form.renewalDate) {
            next.renewalDate = "Pick the next renewal date.";
        } else if (isNaN(new Date(form.renewalDate).getTime())) {
            next.renewalDate = "That date isn't valid.";
        }

        if (form.startDate && form.renewalDate &&
            new Date(form.startDate) > new Date(form.renewalDate)) {
            next.startDate = "Start date must be before the renewal date.";
        }

        const emails = parseList(form.alertEmails);
        const badEmail = findInvalidEmail(emails);
        if (badEmail) next.alertEmails = `"${badEmail}" isn't a valid email address.`;

        const total = form.seats.total === "" ? null : Number(form.seats.total);
        const used = form.seats.used === "" ? null : Number(form.seats.used);
        // Tracked licenses count "used" from Inventory, where over-allocation is allowed.
        if (!initial?.trackLicenses && total != null && used != null && used > total) {
            next["seats.used"] = "Used seats can't exceed total seats.";
        }

        if (Number(form.cancellationNoticeDays) < 0) {
            next.cancellationNoticeDays = "Notice period can't be negative.";
        }

        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;

        const payload = {
            name: form.name.trim(),
            vendor: form.vendor.trim() || undefined,
            category: form.category.trim() || undefined,
            cost: {
                amount: Number(form.cost.amount),
                currency: form.cost.currency,
                billingCycle: form.cost.billingCycle,
            },
            startDate: form.startDate || undefined,
            renewalDate: form.renewalDate,
            autoRenew: form.autoRenew,
            cancellationNoticeDays: Number(form.cancellationNoticeDays) || 0,
            tags: parseList(form.tags),
            alertEmails: parseList(form.alertEmails),
            seats: {
                total: form.seats.total === "" ? undefined : Number(form.seats.total),
                used: form.seats.used === "" ? undefined : Number(form.seats.used),
            },
            reminders: form.reminderDays.map((d) => ({ daysBefore: d, enabled: true })),
            notes: form.notes.trim() || undefined,
            status: form.status,
        };

        await onSave(payload);
    };

    // Show the real deadline as the user types, since that's the date that
    // actually matters for avoiding an unwanted renewal.
    const cancelBy = (() => {
        if (!form.renewalDate) return null;
        const d = new Date(form.renewalDate);
        if (isNaN(d.getTime())) return null;
        d.setDate(d.getDate() - (Number(form.cancellationNoticeDays) || 0));
        return d;
    })();

    const reminderOptions = [90, 60, 30, 14, 7, 3, 1];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>
                        {initial ? "Edit subscription" : "Add subscription"}
                    </DialogTitle>
                    <DialogDescription>
                        Track cost, renewal date, and who gets warned before it renews.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 py-2">
                    {/* Identity */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Name" required error={errors.name}>
                            <Input
                                value={form.name}
                                onChange={(e) => set("name", e.target.value)}
                                placeholder="e.g. AutoCAD"
                                aria-invalid={Boolean(errors.name)}
                            />
                        </Field>
                        <Field label="Vendor">
                            <Input
                                value={form.vendor}
                                onChange={(e) => set("vendor", e.target.value)}
                                placeholder="e.g. Autodesk"
                            />
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Category">
                            <Input
                                value={form.category}
                                onChange={(e) => set("category", e.target.value)}
                                placeholder="e.g. Design, Hosting, HR"
                            />
                        </Field>
                        <Field label="Tags" hint="Comma separated">
                            <Input
                                value={form.tags}
                                onChange={(e) => set("tags", e.target.value)}
                                placeholder="design, engineering"
                            />
                        </Field>
                    </div>

                    {/* Cost */}
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field label="Cost" required error={errors["cost.amount"]}>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={form.cost.amount}
                                onChange={(e) => set("cost.amount", e.target.value)}
                                aria-invalid={Boolean(errors["cost.amount"])}
                            />
                        </Field>
                        <Field label="Currency">
                            <Select
                                value={form.cost.currency}
                                onValueChange={(v) => set("cost.currency", v)}
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {CURRENCIES.map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label="Billing cycle">
                            <Select
                                value={form.cost.billingCycle}
                                onValueChange={(v) => set("cost.billingCycle", v)}
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {BILLING_CYCLES.map((c) => (
                                        <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                    </div>

                    {/* Dates */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Start date" error={errors.startDate}>
                            <Input
                                type="date"
                                value={form.startDate}
                                onChange={(e) => set("startDate", e.target.value)}
                            />
                        </Field>
                        <Field label="Next renewal" required error={errors.renewalDate}>
                            <Input
                                type="date"
                                value={form.renewalDate}
                                onChange={(e) => set("renewalDate", e.target.value)}
                                aria-invalid={Boolean(errors.renewalDate)}
                            />
                        </Field>
                    </div>

                    {/* Renewal terms */}
                    <div className="grid gap-4 sm:grid-cols-2 items-start">
                        <Field
                            label="Cancellation notice (days)"
                            hint="How far ahead you must cancel"
                            error={errors.cancellationNoticeDays}
                        >
                            <Input
                                type="number"
                                min="0"
                                value={form.cancellationNoticeDays}
                                onChange={(e) => set("cancellationNoticeDays", e.target.value)}
                            />
                        </Field>
                        <div className="flex items-center justify-between rounded-lg border border-border p-3 mt-6">
                            <div>
                                <p className="text-sm font-medium text-foreground">Auto-renews</p>
                                <p className="text-xs text-muted-foreground">
                                    Renews unless cancelled
                                </p>
                            </div>
                            <Switch
                                checked={form.autoRenew}
                                onCheckedChange={(v) => set("autoRenew", v)}
                            />
                        </div>
                    </div>

                    {form.autoRenew && cancelBy && (
                        <div className="rounded-lg border-l-4 border-destructive bg-destructive/10 p-3 text-sm">
                            <strong className="text-foreground">
                                Cancel by {formatDate(cancelBy)}
                            </strong>
                            <p className="text-muted-foreground mt-0.5">
                                After this date the subscription renews automatically. This is
                                the deadline that actually matters.
                            </p>
                        </div>
                    )}

                    {/* Seats */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Total seats">
                            <Input
                                type="number"
                                min="0"
                                value={form.seats.total}
                                onChange={(e) => set("seats.total", e.target.value)}
                                placeholder="Optional"
                            />
                        </Field>
                        <Field
                            label="Seats in use"
                            error={errors["seats.used"]}
                            hint={initial?.trackLicenses ? "Counted from Inventory → Licenses" : undefined}
                        >
                            <Input
                                type="number"
                                min="0"
                                value={form.seats.used}
                                onChange={(e) => set("seats.used", e.target.value)}
                                placeholder="Optional"
                                readOnly={Boolean(initial?.trackLicenses)}
                                disabled={Boolean(initial?.trackLicenses)}
                                aria-invalid={Boolean(errors["seats.used"])}
                            />
                        </Field>
                    </div>

                    {/* Alerts */}
                    <Field
                        label="Alert emails"
                        hint="Comma separated — who gets renewal reminders"
                        error={errors.alertEmails}
                    >
                        <Input
                            value={form.alertEmails}
                            onChange={(e) => set("alertEmails", e.target.value)}
                            placeholder="finance@stepron.com, it@stepron.com"
                            aria-invalid={Boolean(errors.alertEmails)}
                        />
                    </Field>

                    <div>
                        <Label className="text-sm">Send reminders</Label>
                        <p className="text-xs text-muted-foreground mb-2">
                            Days before renewal. Early warnings leave time to renegotiate.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {reminderOptions.map((d) => {
                                const active = form.reminderDays.includes(d);
                                return (
                                    <button
                                        key={d}
                                        type="button"
                                        onClick={() => toggleReminder(d)}
                                        className={`px-3 py-1 rounded-full text-sm border transition-colors ${active
                                            ? "bg-primary text-primary-foreground border-primary"
                                            : "bg-background text-muted-foreground border-border hover:border-primary/50"
                                            }`}
                                    >
                                        {d}d
                                    </button>
                                );
                            })}
                        </div>
                        {form.reminderDays.length === 0 && (
                            <p className="text-xs text-amber-600 dark:text-amber-500 mt-2">
                                No reminders selected — you won&apos;t be warned before this renews.
                            </p>
                        )}
                    </div>

                    <Field label="Notes">
                        <Textarea
                            value={form.notes}
                            onChange={(e) => set("notes", e.target.value)}
                            rows={2}
                            placeholder="Contract terms, account manager, negotiation history…"
                        />
                    </Field>

                    {initial && (
                        <Field label="Status">
                            <Select value={form.status} onValueChange={(v) => set("status", v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="active">Active</SelectItem>
                                    <SelectItem value="cancelled">Cancelled</SelectItem>
                                    <SelectItem value="expired">Expired</SelectItem>
                                </SelectContent>
                            </Select>
                        </Field>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button onClick={handleSubmit} disabled={saving}>
                        {saving ? "Saving…" : initial ? "Save changes" : "Add subscription"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function Field({ label, required, hint, error, children }) {
    return (
        <div className="space-y-1.5">
            <Label className="text-sm">
                {label}
                {required && <span className="text-destructive ml-0.5">*</span>}
            </Label>
            {children}
            {error ? (
                <p className="text-xs text-destructive">{error}</p>
            ) : hint ? (
                <p className="text-xs text-muted-foreground">{hint}</p>
            ) : null}
        </div>
    );
}
