"use client";

import { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import isAuth from "@/components/hooksandhoc/IsAuth";
import {
    Mail, Plus, Trash2, Eye, Send, Clock, Users, AlertTriangle,
    CheckCircle2, PauseCircle, RefreshCw, Layers,
} from "lucide-react";

/**
 * Custom email digest builder — Super admins only.
 *
 * Deliberate friction throughout: nothing sends without an explicit act, a
 * digest cannot be enabled until it has been test-sent, and "Send now" needs a
 * confirmation. A digest mails real staff on a schedule; discovering a broken
 * one by mailing forty people is the outcome this design exists to prevent.
 */

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const EMPTY_DIGEST = {
    name: "",
    description: "",
    recipients: { roles: [], userIds: [], departments: [], externalEmails: [] },
    content: [],
    schedule: { frequency: "weekly", time: "09:00", dayOfWeek: 1, dayOfMonth: 1, timezone: "Asia/Kolkata" },
    format: { includeCharts: true, chartsAsImages: true, attachPdf: false, attachExcel: false },
    aiSummary: { enabled: false, tone: "concise and factual" },
};

const ROLE_OPTIONS = ["super", "super developer", "admin", "coordinator", "employee", "user"];

function DigestsPage() {
    const user = useSelector((state) => state.user.user);
    const token = user?.token;

    const [digests, setDigests] = useState([]);
    const [blocks, setBlocks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState(null);
    const [busyId, setBusyId] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [listRes, blockRes] = await Promise.all([
                GetCall("custom-digest", null, token),
                GetCall("custom-digest/blocks", null, token),
            ]);
            setDigests(listRes?.data?.digests || []);
            setBlocks(blockRes?.data?.blocks || []);
        } catch (err) {
            setError(err?.response?.data?.message || err?.message || "Could not load digests.");
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        if (token) load();
    }, [token, load]);

    const fail = (err, fallback) =>
        toast.error(err?.response?.data?.message || err?.message || fallback);

    const save = async () => {
        if (!editing?.name?.trim()) {
            toast.error("Give the digest a name.");
            return;
        }
        setSaving(true);
        try {
            if (editing._id) {
                await PutCall(`custom-digest/${editing._id}`, editing, token);
                toast.success("Digest saved.");
            } else {
                await PostCall("custom-digest", editing, token);
                toast.success("Digest created — disabled until you send a test.");
            }
            setEditing(null);
            load();
        } catch (err) {
            fail(err, "Save failed.");
        } finally {
            setSaving(false);
        }
    };

    const remove = async (digest) => {
        if (!confirm(`Delete "${digest.name}"? This cannot be undone.`)) return;
        try {
            await DeleteCall(`custom-digest/${digest._id}`, {}, token);
            toast.success(`Deleted "${digest.name}".`);
            load();
        } catch (err) {
            fail(err, "Delete failed.");
        }
    };

    const runPreview = async (digest) => {
        setBusyId(digest._id);
        try {
            const res = await PostCall(`custom-digest/${digest._id}/preview`, {}, token);
            setPreview({ ...res?.data, name: digest.name });
        } catch (err) {
            fail(err, "Preview failed.");
        } finally {
            setBusyId(null);
        }
    };

    const sendTest = async (digest) => {
        setBusyId(digest._id);
        try {
            const res = await PostCall(`custom-digest/${digest._id}/test`, {}, token);
            toast.success(res?.data?.message || "Test sent.");
            load();
        } catch (err) {
            fail(err, "Test send failed.");
        } finally {
            setBusyId(null);
        }
    };

    const toggle = async (digest, enabled) => {
        setBusyId(digest._id);
        try {
            const res = await PostCall(`custom-digest/${digest._id}/toggle`, { enabled }, token);
            toast.success(res?.data?.message || (enabled ? "Enabled." : "Disabled."));
            load();
        } catch (err) {
            // The most common failure here is the "test first" guard, and the
            // server's own wording explains what to do about it.
            fail(err, "Could not change state.");
        } finally {
            setBusyId(null);
        }
    };

    const runNow = async (digest) => {
        const recipientNote =
            "This sends the digest immediately to every resolved recipient. Continue?";
        if (!confirm(recipientNote)) return;

        setBusyId(digest._id);
        try {
            const res = await PostCall(`custom-digest/${digest._id}/run`, { confirm: true }, token);
            toast.success(`Sent ${res?.data?.sent ?? 0}, failed ${res?.data?.failed ?? 0}.`);
            load();
        } catch (err) {
            fail(err, "Send failed.");
        } finally {
            setBusyId(null);
        }
    };

    const seedSamples = async () => {
        try {
            const res = await PostCall("custom-digest/seed-samples", {}, token);
            toast.success(res?.data?.message || "Samples created.");
            load();
        } catch (err) {
            fail(err, "Could not create samples.");
        }
    };

    // ── Editor helpers ──────────────────────────────────────────────────
    const patch = (path, value) =>
        setEditing((prev) => ({ ...prev, [path]: value }));

    const patchNested = (section, key, value) =>
        setEditing((prev) => ({ ...prev, [section]: { ...(prev[section] || {}), [key]: value } }));

    const toggleBlock = (blockType) =>
        setEditing((prev) => {
            const exists = prev.content.find((b) => b.blockType === blockType);
            return {
                ...prev,
                content: exists
                    ? prev.content.filter((b) => b.blockType !== blockType)
                    : [...prev.content, { blockType, enabled: true, asChart: false, params: {} }],
            };
        });

    const setBlockChart = (blockType, asChart) =>
        setEditing((prev) => ({
            ...prev,
            content: prev.content.map((b) => (b.blockType === blockType ? { ...b, asChart } : b)),
        }));

    const scheduleLabel = (d) => {
        const s = d.schedule || {};
        switch (s.frequency) {
            case "daily":
                return `Daily at ${s.time} IST`;
            case "weekly":
                return `${WEEKDAYS[s.dayOfWeek ?? 1]}s at ${s.time} IST`;
            case "monthly":
                return `Day ${s.dayOfMonth ?? 1} of each month at ${s.time} IST`;
            default:
                return s.cronExpression || "Custom schedule";
        }
    };

    return (
        <div className="space-y-6 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-bold">
                        <Mail size={22} /> Email digests
                    </h1>
                    <p className="text-muted-foreground">
                        Build your own scheduled reports. Nothing sends until you enable it — and enabling
                        requires a test send first.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={seedSamples}>
                        <Layers size={15} className="mr-2" /> Add samples
                    </Button>
                    <Button onClick={() => setEditing({ ...EMPTY_DIGEST })}>
                        <Plus size={15} className="mr-2" /> New digest
                    </Button>
                </div>
            </div>

            {/* The scheduler itself is a separate switch. Someone enabling a
                digest and seeing nothing arrive would otherwise have no way to
                know the cron job is off. */}
            <div className="flex items-start gap-2 rounded-md border bg-muted/50 p-3 text-sm">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                <span>
                    Scheduled sending also requires the <code>EMAIL_DIGEST</code> cron job to be enabled on the
                    server (<code>CRON_ENABLED=true</code> and <code>CRON_EMAIL_DIGEST=true</code>). While those
                    are off, enabled digests stay queued and only &quot;Send now&quot; will deliver.
                </span>
            </div>

            {error && (
                <div className="flex items-center justify-between rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                    <span>{error}</span>
                    <Button variant="outline" size="sm" onClick={load}>
                        <RefreshCw size={14} className="mr-2" /> Retry
                    </Button>
                </div>
            )}

            {loading ? (
                <div className="grid gap-4 md:grid-cols-2">
                    {[0, 1].map((i) => (
                        <div key={i} className="h-40 animate-pulse rounded-lg bg-muted" />
                    ))}
                </div>
            ) : digests.length === 0 ? (
                <Card>
                    <CardContent className="py-10 text-center">
                        <p className="text-muted-foreground">
                            No digests yet. Add the three samples to see how the blocks and schedules work —
                            they are created disabled and unscheduled.
                        </p>
                        <Button variant="outline" className="mt-4" onClick={seedSamples}>
                            <Layers size={15} className="mr-2" /> Add samples
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2">
                    {digests.map((digest) => (
                        <Card key={digest._id}>
                            <CardHeader className="pb-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <CardTitle className="flex items-center gap-2 text-base">
                                            <span className="truncate">{digest.name}</span>
                                            {digest.isSample && (
                                                <Badge variant="outline" className="text-[10px]">sample</Badge>
                                            )}
                                        </CardTitle>
                                        <CardDescription className="mt-1">{digest.description}</CardDescription>
                                    </div>
                                    <Badge variant={digest.enabled ? "default" : "secondary"} className="shrink-0">
                                        {digest.enabled ? (
                                            <><CheckCircle2 size={12} className="mr-1" /> Enabled</>
                                        ) : (
                                            <><PauseCircle size={12} className="mr-1" /> Disabled</>
                                        )}
                                    </Badge>
                                </div>
                            </CardHeader>

                            <CardContent className="space-y-3">
                                <div className="space-y-1 text-sm text-muted-foreground">
                                    <p className="flex items-center gap-2">
                                        <Clock size={13} /> {scheduleLabel(digest)}
                                    </p>
                                    <p className="flex items-center gap-2">
                                        <Layers size={13} />{" "}
                                        {digest.content?.filter((b) => b.enabled).length || 0} content block(s)
                                    </p>
                                    <p className="flex items-center gap-2">
                                        <Users size={13} />{" "}
                                        {(digest.recipients?.roles?.length || 0) +
                                            (digest.recipients?.externalEmails?.length || 0) +
                                            (digest.recipients?.userIds?.length || 0) || 0}{" "}
                                        recipient rule(s)
                                    </p>
                                </div>

                                {!digest.lastTestSentAt && (
                                    <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                                        Not yet test-sent. Send a test before this can be enabled.
                                    </p>
                                )}

                                {digest.lastRunStatus && (
                                    <p className="text-xs text-muted-foreground">
                                        Last run: {digest.lastRunStatus} — {digest.lastRunMessage}
                                    </p>
                                )}

                                <Separator />

                                <div className="flex flex-wrap gap-2">
                                    <Button size="sm" variant="outline" onClick={() => setEditing(digest)}>
                                        Edit
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => runPreview(digest)}
                                        disabled={busyId === digest._id}
                                    >
                                        <Eye size={14} className="mr-1.5" /> Preview
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => sendTest(digest)}
                                        disabled={busyId === digest._id}
                                    >
                                        <Send size={14} className="mr-1.5" /> Test to me
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant={digest.enabled ? "secondary" : "default"}
                                        onClick={() => toggle(digest, !digest.enabled)}
                                        disabled={busyId === digest._id}
                                    >
                                        {digest.enabled ? "Disable" : "Enable"}
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => runNow(digest)}
                                        disabled={busyId === digest._id}
                                    >
                                        Send now
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => remove(digest)}
                                        className="text-destructive"
                                    >
                                        <Trash2 size={14} />
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* ── Editor ───────────────────────────────────────────────── */}
            <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
                <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editing?._id ? "Edit digest" : "New digest"}</DialogTitle>
                        <DialogDescription>
                            Content blocks read from the same data the AI assistant uses, so a digest can never
                            include something the assistant couldn&apos;t.
                        </DialogDescription>
                    </DialogHeader>

                    {editing && (
                        <div className="space-y-6 py-2">
                            <div className="space-y-2">
                                <Label>Name</Label>
                                <Input
                                    value={editing.name}
                                    onChange={(e) => patch("name", e.target.value)}
                                    placeholder="Weekly Management Report"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>Description</Label>
                                <Textarea
                                    rows={2}
                                    value={editing.description || ""}
                                    onChange={(e) => patch("description", e.target.value)}
                                />
                            </div>

                            {/* Content blocks */}
                            <div className="space-y-3">
                                <Label>Content blocks</Label>
                                <div className="space-y-2 rounded-md border p-3">
                                    {blocks.map((block) => {
                                        const selected = editing.content.find((b) => b.blockType === block.blockType);
                                        return (
                                            <div key={block.blockType} className="flex items-start justify-between gap-3 py-1">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium">{block.label}</p>
                                                    <p className="text-xs text-muted-foreground">{block.description}</p>
                                                </div>
                                                <div className="flex shrink-0 items-center gap-3">
                                                    {selected && block.supportsChart && (
                                                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                            <Switch
                                                                checked={Boolean(selected.asChart)}
                                                                onCheckedChange={(v) => setBlockChart(block.blockType, v)}
                                                            />
                                                            chart
                                                        </label>
                                                    )}
                                                    <Switch
                                                        checked={Boolean(selected)}
                                                        onCheckedChange={() => toggleBlock(block.blockType)}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Schedule */}
                            <div className="space-y-3">
                                <Label>Schedule (IST)</Label>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <Select
                                        value={editing.schedule.frequency}
                                        onValueChange={(v) => patchNested("schedule", "frequency", v)}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="daily">Daily</SelectItem>
                                            <SelectItem value="weekly">Weekly</SelectItem>
                                            <SelectItem value="monthly">Monthly</SelectItem>
                                        </SelectContent>
                                    </Select>

                                    <Input
                                        type="time"
                                        value={editing.schedule.time}
                                        onChange={(e) => patchNested("schedule", "time", e.target.value)}
                                    />

                                    {editing.schedule.frequency === "weekly" && (
                                        <Select
                                            value={String(editing.schedule.dayOfWeek ?? 1)}
                                            onValueChange={(v) => patchNested("schedule", "dayOfWeek", Number(v))}
                                        >
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                {WEEKDAYS.map((day, i) => (
                                                    <SelectItem key={day} value={String(i)}>{day}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}

                                    {editing.schedule.frequency === "monthly" && (
                                        <Input
                                            type="number"
                                            min={1}
                                            max={31}
                                            value={editing.schedule.dayOfMonth ?? 1}
                                            onChange={(e) => patchNested("schedule", "dayOfMonth", Number(e.target.value))}
                                        />
                                    )}
                                </div>
                                {editing.schedule.frequency === "monthly" &&
                                    (editing.schedule.dayOfMonth ?? 1) > 28 && (
                                        <p className="text-xs text-muted-foreground">
                                            Months without this day use their last day instead.
                                        </p>
                                    )}
                            </div>

                            {/* Recipients */}
                            <div className="space-y-3">
                                <Label>Recipients</Label>
                                <div className="flex flex-wrap gap-2">
                                    {ROLE_OPTIONS.map((role) => {
                                        const on = editing.recipients.roles?.includes(role);
                                        return (
                                            <button
                                                key={role}
                                                type="button"
                                                onClick={() =>
                                                    patchNested(
                                                        "recipients",
                                                        "roles",
                                                        on
                                                            ? editing.recipients.roles.filter((r) => r !== role)
                                                            : [...(editing.recipients.roles || []), role]
                                                    )
                                                }
                                                className={`rounded-full border px-3 py-1 text-xs capitalize transition ${
                                                    on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
                                                }`}
                                            >
                                                {role}
                                            </button>
                                        );
                                    })}
                                </div>
                                <Input
                                    placeholder="External emails, comma separated"
                                    value={(editing.recipients.externalEmails || []).join(", ")}
                                    onChange={(e) =>
                                        patchNested(
                                            "recipients",
                                            "externalEmails",
                                            e.target.value.split(",").map((s) => s.trim()).filter(Boolean)
                                        )
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    Anyone who globally unsubscribed is excluded, even if a role rule matches them.
                                </p>
                            </div>

                            {/* Format & AI */}
                            <div className="space-y-3">
                                <Label>Format</Label>
                                <div className="space-y-3 rounded-md border p-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm">Include charts</span>
                                        <Switch
                                            checked={Boolean(editing.format.includeCharts)}
                                            onCheckedChange={(v) => patchNested("format", "includeCharts", v)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <span className="text-sm">Charts as images</span>
                                            <p className="text-xs text-muted-foreground">
                                                Safer across email clients. Falls back to inline SVG if rendering fails.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={Boolean(editing.format.chartsAsImages)}
                                            onCheckedChange={(v) => patchNested("format", "chartsAsImages", v)}
                                        />
                                    </div>
                                    <Separator />
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <span className="text-sm">AI narrative summary</span>
                                            <p className="text-xs text-muted-foreground">
                                                Writes a short summary from the block results. Costs one AI request per send.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={Boolean(editing.aiSummary.enabled)}
                                            onCheckedChange={(v) => patchNested("aiSummary", "enabled", v)}
                                        />
                                    </div>
                                    {editing.aiSummary.enabled && (
                                        <Input
                                            value={editing.aiSummary.tone || ""}
                                            onChange={(e) => patchNested("aiSummary", "tone", e.target.value)}
                                            placeholder="Tone, e.g. concise and factual"
                                        />
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button onClick={save} disabled={saving}>
                            {saving ? <RefreshCw size={15} className="mr-2 animate-spin" /> : null}
                            Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Preview ──────────────────────────────────────────────── */}
            <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
                <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Preview — {preview?.name}</DialogTitle>
                        <DialogDescription>
                            Rendered with live data. {preview?.recipientCount ?? 0} recipient(s) would receive this.
                            Nothing was sent.
                        </DialogDescription>
                    </DialogHeader>

                    {preview?.blocks?.some((b) => b.error) && (
                        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                            Some sections failed to build:{" "}
                            {preview.blocks.filter((b) => b.error).map((b) => b.title).join(", ")}
                        </div>
                    )}

                    {/* srcDoc, not innerHTML: the preview is email markup and is
                        sandboxed away from the app's own DOM and scripts. */}
                    <iframe
                        title="Digest preview"
                        srcDoc={preview?.html || ""}
                        sandbox=""
                        className="h-[60vh] w-full rounded-md border bg-white"
                    />
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default isAuth(DigestsPage, ["super", "super developer"]);
