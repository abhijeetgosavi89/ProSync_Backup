"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";

import SubscriptionFormDialog from "./components/SubscriptionFormDialog";
import AlertHistoryDialog from "./components/AlertHistoryDialog";
import {
    formatMoney,
    formatDate,
    renewalTone,
    BILLING_CYCLES,
} from "./components/subscriptionUtils";

/**
 * Super Admin — Subscription tracking.
 *
 * Access is enforced on the backend (subscription.routes.ts gates every route
 * behind authorizeRoles("Super", "Super Developer")). The role check here is a
 * UX guard so non-super users get an explanation instead of a wall of 403s.
 */
export default function SubscriptionsPage() {
    const user = useSelector((state) => state.user?.user);
    const isSuper =
        user?.userRole === "Super" || user?.userRole === "Super Developer";

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [subscriptions, setSubscriptions] = useState([]);
    const [stats, setStats] = useState(null);

    const [statusFilter, setStatusFilter] = useState("active");
    const [search, setSearch] = useState("");
    const [tagFilter, setTagFilter] = useState("all");

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [historyFor, setHistoryFor] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    // ─── Data ────────────────────────────────────────────────────────

    const fetchAll = useCallback(async () => {
        if (!user?.token || !isSuper) return;
        setLoading(true);
        try {
            const params = { status: statusFilter, limit: 200 };
            if (search.trim()) params.search = search.trim();
            if (tagFilter !== "all") params.tag = tagFilter;

            const [listRes, statsRes] = await Promise.all([
                GetCall("subscriptions", params, user.token, { suppressErrorToast: true }),
                GetCall("subscriptions/stats", {}, user.token, { suppressErrorToast: true }),
            ]);

            setSubscriptions(listRes?.data?.items || []);
            setStats(statsRes?.data?.stats || null);
        } catch (error) {
            console.error("Error loading subscriptions:", error);
            toastApiError(error, "Couldn't load subscriptions");
        } finally {
            setLoading(false);
        }
    }, [user?.token, isSuper, statusFilter, search, tagFilter]);

    useEffect(() => {
        const t = setTimeout(fetchAll, search ? 350 : 0); // debounce typing
        return () => clearTimeout(t);
    }, [fetchAll, search]);

    // ─── Mutations ───────────────────────────────────────────────────

    const handleSave = async (payload) => {
        setSaving(true);
        try {
            const isEdit = Boolean(editing?._id);
            const res = isEdit
                ? await PutCall(`subscriptions/${editing._id}`, payload, user.token, { suppressErrorToast: true })
                : await PostCall("subscriptions", payload, user.token, { suppressErrorToast: true });

            if (res?.status >= 200 && res?.status < 300) {
                addToast({
                    title: isEdit ? "Subscription updated" : "Subscription added",
                    description: payload.name,
                    color: "success",
                });
                setFormOpen(false);
                setEditing(null);
                fetchAll();
                return true;
            }

            addToast({
                title: "Not saved",
                description: `The server returned an unexpected response (${res?.status ?? "no status"}).`,
                color: "danger",
                timeout: 8000,
            });
            return false;
        } catch (error) {
            console.error("Error saving subscription:", error);
            toastApiError(error, editing ? "Couldn't update subscription" : "Couldn't add subscription");
            return false;
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setSaving(true);
        try {
            const res = await DeleteCall(
                `subscriptions/${deleteTarget._id}`,
                {},
                user.token,
                { suppressErrorToast: true }
            );
            if (res?.status >= 200 && res?.status < 300) {
                addToast({
                    title: "Subscription deleted",
                    description: deleteTarget.name,
                    color: "success",
                });
                setDeleteTarget(null);
                fetchAll();
            }
        } catch (error) {
            console.error("Error deleting subscription:", error);
            toastApiError(error, "Couldn't delete subscription");
        } finally {
            setSaving(false);
        }
    };

    const handleRunReminders = async () => {
        setSaving(true);
        try {
            const res = await PostCall("subscriptions/run-reminders", {}, user.token, {
                suppressErrorToast: true,
            });
            addToast({
                title: "Reminder run complete",
                description: res?.data?.message || "Finished.",
                color: res?.data?.stats?.failed > 0 ? "warning" : "success",
                timeout: 8000,
            });
            fetchAll();
        } catch (error) {
            console.error("Error running reminders:", error);
            toastApiError(error, "Couldn't run reminders");
        } finally {
            setSaving(false);
        }
    };

    // ─── Derived ─────────────────────────────────────────────────────

    const allTags = useMemo(() => {
        const set = new Set();
        subscriptions.forEach((s) => (s.tags || []).forEach((t) => set.add(t)));
        return Array.from(set).sort();
    }, [subscriptions]);

    const currency = subscriptions[0]?.cost?.currency || "INR";

    // ─── Guard ───────────────────────────────────────────────────────

    if (!isSuper) {
        return (
            <div className="p-6">
                <Card>
                    <CardContent className="py-12 text-center">
                        <div className="text-4xl mb-3">🔒</div>
                        <h2 className="text-lg font-semibold text-foreground">
                            Super Admin access required
                        </h2>
                        <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                            Subscription tracking contains vendor contracts and company
                            spend, so it&apos;s limited to Super Admins. Contact an
                            administrator if you need access.
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Subscriptions</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Track software spend, renewal dates, and cancellation windows.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleRunReminders} disabled={saving}>
                        Run reminders now
                    </Button>
                    <Button
                        onClick={() => {
                            setEditing(null);
                            setFormOpen(true);
                        }}
                    >
                        Add subscription
                    </Button>
                </div>
            </div>

            {/* Stat tiles */}
            <StatTiles stats={stats} loading={loading} currency={currency} />

            <Tabs defaultValue="list" className="w-full">
                <TabsList>
                    <TabsTrigger value="list">All subscriptions</TabsTrigger>
                    <TabsTrigger value="renewals">Upcoming renewals</TabsTrigger>
                    <TabsTrigger value="spend">Spend breakdown</TabsTrigger>
                </TabsList>

                {/* ── List ── */}
                <TabsContent value="list" className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <Input
                            placeholder="Search name, vendor or category…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="sm:max-w-xs"
                        />
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="sm:w-40">
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="active">Active</SelectItem>
                                <SelectItem value="cancelled">Cancelled</SelectItem>
                                <SelectItem value="expired">Expired</SelectItem>
                                <SelectItem value="all">All statuses</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={tagFilter} onValueChange={setTagFilter}>
                            <SelectTrigger className="sm:w-40">
                                <SelectValue placeholder="Tag" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All tags</SelectItem>
                                {allTags.map((t) => (
                                    <SelectItem key={t} value={t}>{t}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <Card>
                        <CardContent className="p-0">
                            {loading ? (
                                <div className="p-4 space-y-3">
                                    {[...Array(5)].map((_, i) => (
                                        <Skeleton key={i} className="h-12 w-full" />
                                    ))}
                                </div>
                            ) : subscriptions.length === 0 ? (
                                <EmptyState
                                    onAdd={() => {
                                        setEditing(null);
                                        setFormOpen(true);
                                    }}
                                    filtered={Boolean(search || tagFilter !== "all")}
                                />
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Subscription</TableHead>
                                                <TableHead>Renews</TableHead>
                                                <TableHead>Cost</TableHead>
                                                <TableHead>Monthly eq.</TableHead>
                                                <TableHead>Seats</TableHead>
                                                <TableHead>Alerts</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {subscriptions.map((s) => (
                                                <SubscriptionRow
                                                    key={s._id}
                                                    sub={s}
                                                    isSuperDev={user?.userRole === "Super Developer"}
                                                    onEdit={() => {
                                                        setEditing(s);
                                                        setFormOpen(true);
                                                    }}
                                                    onHistory={() => setHistoryFor(s)}
                                                    onDelete={() => setDeleteTarget(s)}
                                                />
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ── Renewals ── */}
                <TabsContent value="renewals">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Next 90 days</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {!stats?.upcomingRenewals?.length ? (
                                <p className="text-sm text-muted-foreground py-8 text-center">
                                    No renewals in the next 90 days. 🎉
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {stats.upcomingRenewals.map((s) => {
                                        const tone = renewalTone(s.daysUntilRenewal);
                                        return (
                                            <div
                                                key={s._id}
                                                className="flex items-center justify-between p-3 rounded-lg border border-border bg-card"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-medium text-foreground truncate">{s.name}</p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {s.vendor || "—"} · {formatDate(s.renewalDate)}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-3 shrink-0">
                                                    <span className="text-sm text-muted-foreground">
                                                        {formatMoney(s.cost?.amount, s.cost?.currency)}
                                                    </span>
                                                    <Badge variant={tone.variant}>{tone.label}</Badge>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ── Spend ── */}
                <TabsContent value="spend" className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                        <BreakdownCard
                            title="By category"
                            data={stats?.byCategory}
                            currency={currency}
                        />
                        <BreakdownCard title="By tag" data={stats?.byTag} currency={currency} />
                    </div>
                    {stats && (stats.underutilisedCount > 0 || stats.unownedCount > 0) && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Possible waste</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2 text-sm">
                                {stats.underutilisedCount > 0 && (
                                    <p className="text-foreground">
                                        <strong>{stats.underutilisedCount}</strong> subscription(s)
                                        use under 60% of purchased seats — candidates for
                                        downgrading.
                                    </p>
                                )}
                                {stats.unownedCount > 0 && (
                                    <p className="text-foreground">
                                        <strong>{stats.unownedCount}</strong> subscription(s) have no
                                        assigned owner, so nobody is accountable at renewal.
                                    </p>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </TabsContent>
            </Tabs>

            {/* Dialogs */}
            <SubscriptionFormDialog
                open={formOpen}
                onOpenChange={(v) => {
                    setFormOpen(v);
                    if (!v) setEditing(null);
                }}
                initial={editing}
                saving={saving}
                onSave={handleSave}
            />

            <AlertHistoryDialog
                subscription={historyFor}
                open={Boolean(historyFor)}
                onOpenChange={(v) => !v && setHistoryFor(null)}
                token={user?.token}
            />

            <Dialog open={Boolean(deleteTarget)} onOpenChange={(v) => !v && setDeleteTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete subscription?</DialogTitle>
                        <DialogDescription>
                            &ldquo;{deleteTarget?.name}&rdquo; will be removed from the list.
                            Its alert history is retained.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={handleDelete} disabled={saving}>
                            {saving ? "Deleting…" : "Delete"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

/* ─── Sub-components ─────────────────────────────────────────────── */

function StatTiles({ stats, loading, currency }) {
    if (loading && !stats) {
        return (
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                {[...Array(4)].map((_, i) => (
                    <Skeleton key={i} className="h-24 w-full" />
                ))}
            </div>
        );
    }

    const tiles = [
        { label: "Active subscriptions", value: stats?.activeCount ?? 0 },
        {
            label: "Monthly spend",
            value: formatMoney(stats?.monthlyTotal ?? 0, currency),
        },
        {
            label: "Annual spend",
            value: formatMoney(stats?.annualTotal ?? 0, currency),
        },
        {
            label: "Cancellation windows closing",
            value: stats?.closingWindows?.length ?? 0,
            warn: (stats?.closingWindows?.length ?? 0) > 0,
        },
    ];

    return (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {tiles.map((t) => (
                <Card key={t.label} className={t.warn ? "border-destructive/50" : ""}>
                    <CardContent className="p-4">
                        <p className="text-xs text-muted-foreground">{t.label}</p>
                        <p
                            className={`text-2xl font-semibold mt-1 ${t.warn ? "text-destructive" : "text-foreground"
                                }`}
                        >
                            {t.value}
                        </p>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}

function SubscriptionRow({ sub, isSuperDev, onEdit, onHistory, onDelete }) {
    const tone = renewalTone(sub.daysUntilRenewal);
    const cycle = BILLING_CYCLES.find((c) => c.value === sub.cost?.billingCycle);

    const alertTone =
        sub.lastAlertStatus === "failed"
            ? "destructive"
            : sub.lastAlertStatus === "sent"
                ? "secondary"
                : "outline";

    return (
        <TableRow>
            <TableCell>
                <div className="min-w-0">
                    <p className="font-medium text-foreground">{sub.name}</p>
                    <p className="text-xs text-muted-foreground">
                        {sub.vendor || "—"}
                        {sub.category ? ` · ${sub.category}` : ""}
                    </p>
                    {sub.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                            {sub.tags.map((t) => (
                                <Badge key={t} variant="outline" className="text-[10px]">
                                    {t}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>
            </TableCell>
            <TableCell>
                <div>
                    <p className="text-sm text-foreground">{formatDate(sub.renewalDate)}</p>
                    <Badge variant={tone.variant} className="mt-1">{tone.label}</Badge>
                </div>
            </TableCell>
            <TableCell className="text-sm text-foreground">
                {formatMoney(sub.cost?.amount, sub.cost?.currency)}
                <span className="text-xs text-muted-foreground block">{cycle?.label}</span>
            </TableCell>
            <TableCell className="text-sm text-foreground">
                {formatMoney(sub.monthlyEquivalent ?? 0, sub.cost?.currency)}
            </TableCell>
            <TableCell className="text-sm text-foreground">
                {sub.seats?.total
                    ? `${sub.seats.used ?? "?"} / ${sub.seats.total}`
                    : "—"}
                {sub.trackLicenses && isSuperDev && (
                    <Link
                        href={`/super-admin/inventory/licenses?sub=${sub._id}`}
                        className="block text-xs text-primary hover:underline mt-0.5"
                    >
                        Manage seats →
                    </Link>
                )}
            </TableCell>
            <TableCell>
                <button
                    type="button"
                    onClick={onHistory}
                    className="text-left"
                    title="View alert history"
                >
                    <Badge variant={alertTone}>
                        {sub.alertsSentCount || 0} sent
                        {sub.alertsFailedCount ? ` · ${sub.alertsFailedCount} failed` : ""}
                    </Badge>
                </button>
            </TableCell>
            <TableCell className="text-right whitespace-nowrap">
                <Button variant="ghost" size="sm" onClick={onHistory}>History</Button>
                <Button variant="ghost" size="sm" onClick={onEdit}>Edit</Button>
                <Button variant="ghost" size="sm" onClick={onDelete}>Delete</Button>
            </TableCell>
        </TableRow>
    );
}

function BreakdownCard({ title, data, currency }) {
    const entries = Object.entries(data || {}).sort((a, b) => b[1] - a[1]);
    const max = entries[0]?.[1] || 1;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
            </CardHeader>
            <CardContent>
                {entries.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">
                        No data yet.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {entries.map(([key, value]) => (
                            <div key={key}>
                                <div className="flex justify-between text-sm mb-1">
                                    <span className="text-foreground">{key}</span>
                                    <span className="text-muted-foreground">
                                        {formatMoney(value, currency)}/mo
                                    </span>
                                </div>
                                <div className="h-2 rounded-full bg-muted overflow-hidden">
                                    <div
                                        className="h-full bg-primary rounded-full"
                                        style={{ width: `${Math.max(2, (value / max) * 100)}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function EmptyState({ onAdd, filtered }) {
    return (
        <div className="py-14 text-center">
            <div className="text-4xl mb-3">💳</div>
            <p className="font-medium text-foreground">
                {filtered ? "No subscriptions match your filters" : "No subscriptions yet"}
            </p>
            <p className="text-sm text-muted-foreground mt-1 mb-4">
                {filtered
                    ? "Try clearing the search or tag filter."
                    : "Add your first subscription to start tracking renewals and spend."}
            </p>
            {!filtered && <Button onClick={onAdd}>Add subscription</Button>}
        </div>
    );
}
