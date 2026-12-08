"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import {
    GetCall,
    PostCall,
    PutCall,
    DeleteCall,
    toastApiError,
} from "@/app/assets/apicall";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

import {
    formatDate,
    formatDateTime,
    parseList,
    findInvalidEmail,
    toDateInput,
} from "../subscriptions/components/subscriptionUtils";

const TYPES = [
    { value: "birthday", label: "Birthday", icon: "🎂" },
    { value: "work_anniversary", label: "Work Anniversary", icon: "🎉" },
    { value: "appraisal", label: "Appraisal", icon: "📈" },
    { value: "probation_confirmed", label: "Probation completed", icon: "🎊" },
    { value: "custom", label: "Custom Event", icon: "⭐" },
];

const REMINDER_OPTIONS = [30, 14, 7, 3, 1, 0];

const EMPTY = {
    type: "birthday",
    employeeId: "",
    customLabel: "",
    date: "",
    recurring: true,
    visibility: "public",
    alertEmails: "",
    reminderDays: [7, 1],
    notes: "",
    isActive: true,
};

export default function CelebrationsPage() {
    const user = useSelector((state) => state.user?.user);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [celebrations, setCelebrations] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [typeFilter, setTypeFilter] = useState("all");

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [historyFor, setHistoryFor] = useState(null);

    // ─── Data ────────────────────────────────────────────────────────

    const fetchData = useCallback(async () => {
        if (!user?.token) return;
        setLoading(true);
        try {
            const params = { includeInactive: "true" };
            if (typeFilter !== "all") params.type = typeFilter;

            const [celRes, empRes] = await Promise.all([
                GetCall("celebrations", params, user.token, { suppressErrorToast: true }),
                GetCall("user/all/0", "", user.token, { suppressErrorToast: true }),
            ]);

            setCelebrations(celRes?.data?.celebrations || []);
            setEmployees(empRes?.data?.data?.users || []);
        } catch (error) {
            console.error("Error loading celebrations:", error);
            toastApiError(error, "Couldn't load celebrations");
        } finally {
            setLoading(false);
        }
    }, [user?.token, typeFilter]);

    useEffect(() => { fetchData(); }, [fetchData]);

    // ─── Form ────────────────────────────────────────────────────────

    const openForm = (item) => {
        if (item) {
            setEditing(item);
            setForm({
                type: item.type,
                employeeId: item.employeeId?._id || item.employeeId || "",
                customLabel: item.customLabel || "",
                date: toDateInput(item.date),
                recurring: item.recurring ?? true,
                visibility: item.visibility || "public",
                alertEmails: (item.alertEmails || []).join(", "),
                reminderDays: (item.reminders || [])
                    .filter((r) => r.enabled)
                    .map((r) => r.daysBefore),
                notes: item.notes || "",
                isActive: item.isActive ?? true,
            });
        } else {
            setEditing(null);
            setForm(EMPTY);
        }
        setErrors({});
        setFormOpen(true);
    };

    const set = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        setErrors((prev) => ({ ...prev, [key]: undefined }));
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
        const personLinked = ["birthday", "work_anniversary", "appraisal", "probation_confirmed"].includes(form.type);

        if (!form.date) next.date = "Pick a date.";
        else if (isNaN(new Date(form.date).getTime())) next.date = "That date isn't valid.";
        else if (form.type === "birthday" && new Date(form.date) > new Date())
            next.date = "A birthday can't be in the future.";

        if (personLinked && !form.employeeId)
            next.employeeId = "Select the employee this belongs to.";
        if (form.type === "custom" && !form.customLabel.trim())
            next.customLabel = "Give the event a name.";

        const emails = parseList(form.alertEmails);
        const bad = findInvalidEmail(emails);
        if (bad) next.alertEmails = `"${bad}" isn't a valid email address.`;

        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleSave = async () => {
        if (!validate()) return;
        setSaving(true);
        try {
            const payload = {
                type: form.type,
                employeeId: form.employeeId || undefined,
                customLabel: form.customLabel.trim() || undefined,
                date: form.date,
                recurring: form.recurring,
                visibility: form.visibility,
                alertEmails: parseList(form.alertEmails),
                reminders: form.reminderDays.map((d) => ({ daysBefore: d, enabled: true })),
                notes: form.notes.trim() || undefined,
                isActive: form.isActive,
            };

            const res = editing
                ? await PutCall(`celebrations/${editing._id}`, payload, user.token, { suppressErrorToast: true })
                : await PostCall("celebrations", payload, user.token, { suppressErrorToast: true });

            if (res?.status >= 200 && res?.status < 300) {
                addToast({
                    title: editing ? "Celebration updated" : "Celebration added",
                    color: "success",
                });
                setFormOpen(false);
                setEditing(null);
                fetchData();
            } else {
                addToast({
                    title: "Not saved",
                    description: `Unexpected response (${res?.status ?? "no status"}).`,
                    color: "danger",
                    timeout: 8000,
                });
            }
        } catch (error) {
            console.error("Error saving celebration:", error);
            toastApiError(error, editing ? "Couldn't update celebration" : "Couldn't add celebration");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setSaving(true);
        try {
            const res = await DeleteCall(
                `celebrations/${deleteTarget._id}`, {}, user.token, { suppressErrorToast: true }
            );
            if (res?.status >= 200 && res?.status < 300) {
                addToast({ title: "Celebration deleted", color: "success" });
                setDeleteTarget(null);
                fetchData();
            }
        } catch (error) {
            console.error("Error deleting celebration:", error);
            toastApiError(error, "Couldn't delete celebration");
        } finally {
            setSaving(false);
        }
    };

    const handleSyncAnniversaries = async () => {
        setSaving(true);
        try {
            const res = await PostCall("celebrations/sync-anniversaries", {}, user.token, {
                suppressErrorToast: true,
            });
            addToast({
                title: "Anniversaries synced",
                description: res?.data?.message,
                color: "success",
            });
            fetchData();
        } catch (error) {
            console.error("Error syncing anniversaries:", error);
            toastApiError(error, "Couldn't sync anniversaries");
        } finally {
            setSaving(false);
        }
    };

    const handleSyncBirthdays = async () => {
        setSaving(true);
        try {
            const res = await PostCall("celebrations/sync-birthdays", {}, user.token, {
                suppressErrorToast: true,
            });
            addToast({
                title: "Birthdays synced",
                description: res?.data?.message || `Synced birthdays successfully (${res?.data?.stats?.created || 0} added, ${res?.data?.stats?.updated || 0} updated)`,
                color: "success",
            });
            fetchData();
        } catch (error) {
            console.error("Error syncing birthdays:", error);
            toastApiError(error, "Couldn't sync birthdays");
        } finally {
            setSaving(false);
        }
    };

    const handleRunReminders = async () => {
        setSaving(true);
        try {
            const res = await PostCall("celebrations/run-reminders", {}, user.token, {
                suppressErrorToast: true,
            });
            addToast({
                title: "Reminder run complete",
                description: res?.data?.message,
                color: res?.data?.stats?.failed > 0 ? "warning" : "success",
                timeout: 8000,
            });
            fetchData();
        } catch (error) {
            console.error("Error running celebration reminders:", error);
            toastApiError(error, "Couldn't run reminders");
        } finally {
            setSaving(false);
        }
    };

    const personLinked = ["birthday", "work_anniversary", "appraisal", "probation_confirmed"].includes(form.type);
    const upcoming = celebrations.filter((c) => c.daysUntilNext >= 0 && c.daysUntilNext <= 30);

    return (
        <div className="p-4 md:p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Celebrations</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Birthdays, work anniversaries, probation confirmations, appraisals and custom events — with
                        email reminders.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" onClick={handleSyncBirthdays} disabled={saving} className="border-pink-500/30 text-pink-400 hover:bg-pink-500/10">
                        🎂 Sync birthdays
                    </Button>
                    <Button variant="outline" onClick={handleSyncAnniversaries} disabled={saving}>
                        🎉 Sync anniversaries
                    </Button>
                    <Button variant="outline" onClick={handleRunReminders} disabled={saving}>
                        Run reminders now
                    </Button>
                    <Button onClick={() => openForm(null)}>Add celebration</Button>
                </div>
            </div>

            <Tabs defaultValue="upcoming">
                <TabsList>
                    <TabsTrigger value="upcoming">Next 30 days</TabsTrigger>
                    <TabsTrigger value="all">All celebrations</TabsTrigger>
                </TabsList>

                <TabsContent value="upcoming">
                    <Card>
                        <CardContent className="pt-6">
                            {loading ? (
                                <div className="space-y-3">
                                    {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
                                </div>
                            ) : upcoming.length === 0 ? (
                                <p className="text-sm text-muted-foreground py-10 text-center">
                                    Nothing coming up in the next 30 days.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {upcoming.map((c) => (
                                        <CelebrationRow
                                            key={c._id}
                                            item={c}
                                            onEdit={() => openForm(c)}
                                            onDelete={() => setDeleteTarget(c)}
                                            onHistory={() => setHistoryFor(c)}
                                        />
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="all" className="space-y-4">
                    <Select value={typeFilter} onValueChange={setTypeFilter}>
                        <SelectTrigger className="sm:w-56">
                            <SelectValue placeholder="Type" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All types</SelectItem>
                            {TYPES.map((t) => (
                                <SelectItem key={t.value} value={t.value}>
                                    {t.icon} {t.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Card>
                        <CardContent className="pt-6">
                            {loading ? (
                                <div className="space-y-3">
                                    {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
                                </div>
                            ) : celebrations.length === 0 ? (
                                <div className="py-12 text-center">
                                    <div className="text-4xl mb-3">🎂</div>
                                    <p className="font-medium text-foreground">No celebrations yet</p>
                                    <p className="text-sm text-muted-foreground mt-1 mb-4">
                                        Use “Sync anniversaries” to create them from joining dates,
                                        or add one manually.
                                    </p>
                                    <Button onClick={() => openForm(null)}>Add celebration</Button>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {celebrations.map((c) => (
                                        <CelebrationRow
                                            key={c._id}
                                            item={c}
                                            onEdit={() => openForm(c)}
                                            onDelete={() => setDeleteTarget(c)}
                                            onHistory={() => setHistoryFor(c)}
                                        />
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Form */}
            <Dialog open={formOpen} onOpenChange={setFormOpen}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editing ? "Edit celebration" : "Add celebration"}</DialogTitle>
                        <DialogDescription>
                            Reminders are emailed to the addresses below.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label>Type</Label>
                            <Select value={form.type} onValueChange={(v) => set("type", v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {TYPES.map((t) => (
                                        <SelectItem key={t.value} value={t.value}>
                                            {t.icon} {t.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {personLinked && (
                            <div className="space-y-1.5">
                                <Label>Employee <span className="text-destructive">*</span></Label>
                                <Select
                                    value={form.employeeId}
                                    onValueChange={(v) => set("employeeId", v)}
                                >
                                    <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                                    <SelectContent>
                                        {employees.map((e) => (
                                            <SelectItem key={e._id} value={e._id}>
                                                {e.firstName} {e.lastName}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {errors.employeeId && (
                                    <p className="text-xs text-destructive">{errors.employeeId}</p>
                                )}
                            </div>
                        )}

                        {form.type === "custom" && (
                            <div className="space-y-1.5">
                                <Label>Event name <span className="text-destructive">*</span></Label>
                                <Input
                                    value={form.customLabel}
                                    onChange={(e) => set("customLabel", e.target.value)}
                                    placeholder="e.g. Probation complete"
                                />
                                {errors.customLabel && (
                                    <p className="text-xs text-destructive">{errors.customLabel}</p>
                                )}
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label>Date <span className="text-destructive">*</span></Label>
                            <Input
                                type="date"
                                value={form.date}
                                onChange={(e) => set("date", e.target.value)}
                            />
                            {errors.date ? (
                                <p className="text-xs text-destructive">{errors.date}</p>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    For recurring events only the day and month are used.
                                </p>
                            )}
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-border p-3">
                            <div>
                                <p className="text-sm font-medium text-foreground">Repeats every year</p>
                                <p className="text-xs text-muted-foreground">
                                    Birthdays and anniversaries usually do
                                </p>
                            </div>
                            <Switch
                                checked={form.recurring}
                                onCheckedChange={(v) => set("recurring", v)}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label>Visibility</Label>
                            <Select value={form.visibility} onValueChange={(v) => set("visibility", v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="private">Private — reminders only</SelectItem>
                                    <SelectItem value="team">Team</SelectItem>
                                    <SelectItem value="public">Everyone — shows on home page</SelectItem>
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">
                                Birthdays default to private. Only share company-wide if the
                                person is happy for it to be shown.
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <Label>Alert emails</Label>
                            <Input
                                value={form.alertEmails}
                                onChange={(e) => set("alertEmails", e.target.value)}
                                placeholder="hr@stepron.com, manager@stepron.com"
                            />
                            {errors.alertEmails ? (
                                <p className="text-xs text-destructive">{errors.alertEmails}</p>
                            ) : (
                                <p className="text-xs text-muted-foreground">Comma separated.</p>
                            )}
                        </div>

                        <div>
                            <Label className="text-sm">Send reminders</Label>
                            <p className="text-xs text-muted-foreground mb-2">
                                Days before the date. Default is one week and one day ahead.
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {REMINDER_OPTIONS.map((d) => {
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
                                            {d === 0 ? "On the day" : `${d}d`}
                                        </button>
                                    );
                                })}
                            </div>
                            {form.reminderDays.length === 0 && (
                                <p className="text-xs text-amber-600 dark:text-amber-500 mt-2">
                                    No reminders selected — nothing will be emailed.
                                </p>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <Label>Notes</Label>
                            <Textarea
                                rows={2}
                                value={form.notes}
                                onChange={(e) => set("notes", e.target.value)}
                                placeholder="Optional context for whoever receives the reminder"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
                        <Button onClick={handleSave} disabled={saving}>
                            {saving ? "Saving…" : editing ? "Save changes" : "Add"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete */}
            <Dialog open={Boolean(deleteTarget)} onOpenChange={(v) => !v && setDeleteTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete celebration?</DialogTitle>
                        <DialogDescription>
                            This removes the entry and stops its reminders.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
                        <Button variant="destructive" onClick={handleDelete} disabled={saving}>
                            {saving ? "Deleting…" : "Delete"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* History */}
            <CelebrationHistoryDialog
                item={historyFor}
                open={Boolean(historyFor)}
                onOpenChange={(v) => !v && setHistoryFor(null)}
                token={user?.token}
            />
        </div>
    );
}

function CelebrationRow({ item, onEdit, onDelete, onHistory }) {
    const type = TYPES.find((t) => t.value === item.type);
    const emp = item.employeeId;
    const name = emp
        ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
        : item.customLabel || "—";

    const days = item.daysUntilNext;
    const dayLabel =
        days === 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days} days`;

    const alertTone =
        item.lastAlertStatus === "failed"
            ? "destructive"
            : item.lastAlertStatus === "sent"
                ? "secondary"
                : "outline";

    return (
        <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border bg-card">
            <div className="flex items-center gap-3 min-w-0">
                <span className="text-2xl shrink-0">{item.icon || type?.icon || "⭐"}</span>
                <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">
                        {name}
                        {!item.isActive && (
                            <Badge variant="outline" className="ml-2 text-[10px]">paused</Badge>
                        )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {type?.label} · {formatDate(item.nextOccurrence)} ({dayLabel})
                        {item.visibility === "private" && " · private"}
                    </p>
                </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={onHistory} title="Alert history">
                    <Badge variant={alertTone}>
                        {item.alertsSentCount || 0} sent
                        {item.alertsFailedCount ? ` · ${item.alertsFailedCount} failed` : ""}
                    </Badge>
                </button>
                <Button variant="ghost" size="sm" onClick={onEdit}>Edit</Button>
                <Button variant="ghost" size="sm" onClick={onDelete}>Delete</Button>
            </div>
        </div>
    );
}

function CelebrationHistoryDialog({ item, open, onOpenChange, token }) {
    const [loading, setLoading] = useState(false);
    const [summary, setSummary] = useState(null);
    const [history, setHistory] = useState([]);

    useEffect(() => {
        if (!open || !item?._id || !token) return;
        let cancelled = false;

        (async () => {
            setLoading(true);
            try {
                const res = await GetCall(
                    `celebrations/${item._id}/alert-history`, {}, token,
                    { suppressErrorToast: true }
                );
                if (cancelled) return;
                setSummary(res?.data?.summary || null);
                setHistory(res?.data?.history || []);
            } catch (error) {
                if (cancelled) return;
                console.error("Error loading celebration history:", error);
                toastApiError(error, "Couldn't load alert history");
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, [open, item?._id, token]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Alert history</DialogTitle>
                    <DialogDescription>Every reminder attempt for this celebration.</DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="space-y-3">
                        {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-3">
                            <Tile label="Sent" value={summary?.alertsSentCount ?? 0} />
                            <Tile
                                label="Failed"
                                value={summary?.alertsFailedCount ?? 0}
                                warn={(summary?.alertsFailedCount ?? 0) > 0}
                            />
                            <Tile label="Attempts" value={summary?.totalAttempts ?? 0} />
                        </div>

                        {history.length === 0 ? (
                            <p className="text-sm text-muted-foreground py-8 text-center">
                                No reminders sent yet.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {history.map((h) => (
                                    <div
                                        key={h._id || `${h.sentAt}-${h.daysBefore}`}
                                        className={`rounded-lg border p-3 ${h.status === "failed"
                                            ? "border-destructive/40 bg-destructive/5"
                                            : "border-border"
                                            }`}
                                    >
                                        <div className="flex justify-between gap-3">
                                            <div className="min-w-0">
                                                <Badge
                                                    variant={
                                                        h.status === "sent" ? "secondary"
                                                            : h.status === "failed" ? "destructive" : "outline"
                                                    }
                                                >
                                                    {h.status}
                                                </Badge>
                                                <span className="text-sm text-foreground ml-2">
                                                    {h.daysBefore === 0 ? "On the day" : `${h.daysBefore}-day`} reminder
                                                </span>
                                                {h.recipients?.length > 0 && (
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        To: {h.recipients.join(", ")}
                                                    </p>
                                                )}
                                                {h.error && (
                                                    <p className="text-xs text-destructive mt-1">
                                                        <strong>Error:</strong> {h.error}
                                                    </p>
                                                )}
                                                {h.reason && (
                                                    <p className="text-xs text-amber-600 dark:text-amber-500 mt-1">
                                                        {h.reason}
                                                    </p>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground shrink-0">
                                                {formatDateTime(h.sentAt)}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

function Tile({ label, value, warn }) {
    return (
        <div className={`rounded-lg border p-3 text-center ${warn ? "border-destructive/50 bg-destructive/5" : "border-border"}`}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={`text-xl font-semibold mt-0.5 ${warn ? "text-destructive" : "text-foreground"}`}>
                {value}
            </p>
        </div>
    );
}
