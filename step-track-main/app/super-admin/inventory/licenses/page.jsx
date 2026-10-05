"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { KeyRound, Settings2, Users, CalendarClock, Search, ExternalLink, Plus } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import InventoryShell from "../components/InventoryShell";
import LicenseSeatsSheet from "../components/LicenseSeatsSheet";
import useInventoryApi from "../components/useInventoryApi";
import { LICENSE_TYPES, formatDate, formatMoney, daysUntil, relativeDays } from "../components/inventoryUtils";

function LicensesView() {
    const api = useInventoryApi();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const [data, setData] = useState({ tracked: [], untracked: [] });
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [settingsFor, setSettingsFor] = useState(null);

    const load = useCallback(async () => {
        if (!api.token) return;
        setLoading(true);
        try {
            const r = await api.get("licenses");
            setData({ tracked: r?.tracked || [], untracked: r?.untracked || [] });
        } catch {
            setData({ tracked: [], untracked: [] });
        } finally {
            setLoading(false);
        }
    }, [api]);
    useEffect(() => { load(); }, [load]);

    // ?sub=<id> deep-links straight into a seat roster (from dashboard / subscriptions page).
    const openSubId = params.get("sub");
    const openLicense = useMemo(() => data.tracked.find((l) => String(l._id) === openSubId), [data.tracked, openSubId]);
    const setOpenSub = (id) => {
        const next = new URLSearchParams(params.toString());
        id ? next.set("sub", id) : next.delete("sub");
        router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
    };
    useEffect(() => {
        // A deep link to an untracked subscription opens its settings instead.
        if (!loading && openSubId && !openLicense) {
            const un = data.untracked.find((l) => String(l._id) === openSubId);
            if (un) setSettingsFor(un);
        }
    }, [loading, openSubId, openLicense, data.untracked]);

    const q = search.toLowerCase();
    const match = (l) => !q || `${l.name} ${l.vendor || ""} ${l.category || ""}`.toLowerCase().includes(q);
    const tracked = data.tracked.filter(match);
    const untracked = data.untracked.filter(match);

    const totals = data.tracked.reduce((a, l) => ({
        total: a.total + (l.seatSummary.total || 0),
        assigned: a.assigned + l.seatSummary.assigned,
        available: a.available + (l.seatSummary.available || 0),
        over: a.over + l.seatSummary.overAllocated,
    }), { total: 0, assigned: 0, available: 0, over: 0 });

    return (
        <InventoryShell
            title="Software licenses"
            subtitle="Seat counts come from Subscriptions. Assign seats to people here — used seats update automatically."
            actions={
                <Button variant="outline" size="sm" asChild>
                    <Link href="/super-admin/subscriptions"><Plus className="h-4 w-4 mr-1.5" /> Add subscription</Link>
                </Button>
            }
        >
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <Tile label="Seats purchased" value={totals.total} />
                <Tile label="Assigned" value={totals.assigned} tone="text-blue-600 dark:text-blue-400" />
                <Tile label="Available" value={totals.available} tone="text-emerald-600 dark:text-emerald-400" />
                <Tile label="Over-allocated" value={totals.over} tone={totals.over ? "text-red-600" : "text-foreground"} />
            </div>

            <div className="relative max-w-sm">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search licenses…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>

            {loading ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-44" />)}</div>
            ) : (
                <>
                    {tracked.length ? (
                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {tracked.map((l) => (
                                <LicenseCard key={l._id} license={l} onManage={() => setOpenSub(String(l._id))} onSettings={() => setSettingsFor(l)} />
                            ))}
                        </div>
                    ) : (
                        <Card>
                            <CardContent className="py-10 text-center">
                                <KeyRound className="h-10 w-10 mx-auto text-muted-foreground/40 mb-2" />
                                <p className="font-medium text-foreground">No licenses tracked yet</p>
                                <p className="text-sm text-muted-foreground mt-1">Turn on seat tracking for a subscription below to start assigning seats to employees.</p>
                            </CardContent>
                        </Card>
                    )}

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base">Subscriptions not tracked as licenses</CardTitle>
                            <p className="text-xs text-muted-foreground">Pulled from your Subscriptions page. Enable tracking for anything that has per-person seats.</p>
                        </CardHeader>
                        <CardContent className="p-0">
                            {!untracked.length ? (
                                <p className="px-6 pb-6 text-sm text-muted-foreground">Every subscription is tracked. 🎉</p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {untracked.map((s) => (
                                        <li key={s._id} className="flex items-center justify-between gap-3 px-6 py-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                                                <p className="text-xs text-muted-foreground truncate">
                                                    {[s.vendor, s.category].filter(Boolean).join(" · ") || "—"}
                                                    {s.seats?.total ? ` · ${s.seats.total} seats` : ""}
                                                    {s.status !== "active" ? ` · ${s.status}` : ""}
                                                </p>
                                            </div>
                                            <Button size="sm" variant="outline" onClick={() => setSettingsFor(s)}>Track seats</Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}

            <LicenseSeatsSheet license={openLicense} open={!!openLicense} onOpenChange={(o) => !o && setOpenSub(null)} onChanged={load} />
            <LicenseSettingsDialog
                license={settingsFor}
                onOpenChange={(o) => { if (!o) { setSettingsFor(null); if (openSubId && !openLicense) setOpenSub(null); } }}
                onSaved={async (id, tracking) => { setSettingsFor(null); await load(); if (tracking) setOpenSub(id); }}
            />
        </InventoryShell>
    );
}

function Tile({ label, value, tone = "text-foreground" }) {
    return (
        <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={`text-2xl font-bold mt-1 ${tone}`}>{value}</p>
        </CardContent></Card>
    );
}

function LicenseCard({ license: l, onManage, onSettings }) {
    const s = l.seatSummary;
    const pct = s.total ? Math.min(100, (s.assigned / s.total) * 100) : 0;
    const bar = s.overAllocated ? "bg-red-500" : s.utilization != null && s.utilization < 50 ? "bg-amber-500" : "bg-blue-500";
    const days = daysUntil(l.renewalDate);

    return (
        <Card className="flex flex-col">
            <CardContent className="p-4 flex-1 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{l.name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                            {[l.vendor, LICENSE_TYPES.find((t) => t.value === l.licenseType)?.label].filter(Boolean).join(" · ")}
                        </p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={onSettings} aria-label="License settings"><Settings2 className="h-4 w-4" /></Button>
                </div>

                <div>
                    <div className="flex items-baseline justify-between">
                        <p className="text-2xl font-bold text-foreground">{s.assigned}<span className="text-sm font-normal text-muted-foreground"> / {s.total ?? "∞"} seats</span></p>
                        <p className={`text-xs font-medium ${s.overAllocated ? "text-red-600" : s.available === 0 ? "text-amber-600" : "text-emerald-600"}`}>
                            {s.total == null ? "No limit" : s.overAllocated ? `${s.overAllocated} over` : `${s.available} free`}
                        </p>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full ${bar}`} style={{ width: `${s.total ? Math.max(2, pct) : 100}%`, opacity: s.total ? 1 : 0.3 }} />
                    </div>
                    {s.pendingRevoke > 0 && <p className="text-[11px] text-orange-600 mt-1">{s.pendingRevoke} seat(s) waiting to be revoked</p>}
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground mt-auto">
                    <span className={`flex items-center gap-1 ${days != null && days <= 30 ? "text-red-600 font-medium" : ""}`}>
                        <CalendarClock className="h-3.5 w-3.5" /> Renews {relativeDays(days)} ({formatDate(l.renewalDate)})
                    </span>
                    <span>{formatMoney(l.cost?.amount, l.cost?.currency)}</span>
                </div>
                <Button onClick={onManage} className="w-full"><Users className="h-4 w-4 mr-1.5" /> Manage seats</Button>
            </CardContent>
        </Card>
    );
}

function LicenseSettingsDialog({ license, onOpenChange, onSaved }) {
    const api = useInventoryApi();
    const [track, setTrack] = useState(true);
    const [licenseType, setLicenseType] = useState("per_user");
    const [seats, setSeats] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!license) return;
        // Opening settings on an untracked subscription means "start tracking it".
        setTrack(true);
        setLicenseType(license.licenseType || "per_user");
        setSeats(license.seats?.total ?? "");
    }, [license]);

    const save = async () => {
        setSaving(true);
        const res = await api.mutate("patch", `licenses/${license._id}`, {
            trackLicenses: track, licenseType, seatsTotal: seats === "" ? null : Number(seats),
        }, { success: track ? "License tracking saved" : "Tracking turned off", error: "Couldn't save" });
        setSaving(false);
        if (res) onSaved?.(String(license._id), track);
    };

    return (
        <Dialog open={!!license} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>License settings — {license?.name}</DialogTitle>
                    <DialogDescription>Seats purchased are saved back to the subscription, so both pages always agree.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border border-border p-3">
                        <div>
                            <p className="text-sm font-medium text-foreground">Track seats per employee</p>
                            <p className="text-xs text-muted-foreground">“Used” seats are counted from assignments.</p>
                        </div>
                        <Switch checked={track} onCheckedChange={setTrack} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label className="text-xs">Seats purchased</Label>
                            <Input type="number" min={0} value={seats} onChange={(e) => setSeats(e.target.value)} placeholder="Unlimited" />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">License type</Label>
                            <Select value={licenseType} onValueChange={setLicenseType}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{LICENSE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                    </div>
                    {license?.trackLicenses && !track && (
                        <p className="text-xs text-amber-600">Turning tracking off keeps existing assignments but stops counting them.</p>
                    )}
                    <Link href="/super-admin/subscriptions" className="text-xs text-primary inline-flex items-center gap-1">
                        Edit cost, renewal & reminders in Subscriptions <ExternalLink className="h-3 w-3" />
                    </Link>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function LicensesPage() {
    return (
        <Suspense fallback={<div className="p-6"><Skeleton className="h-96 w-full" /></div>}>
            <LicensesView />
        </Suspense>
    );
}

export default isAuth(LicensesPage);
