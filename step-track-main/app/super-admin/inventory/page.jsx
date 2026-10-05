"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, CartesianGrid,
} from "recharts";
import {
    Boxes, PackageCheck, UserCheck, Clock, Wrench, IndianRupee, KeyRound, AlertTriangle, ShieldAlert,
    CalendarClock, PackageMinus, Plus, ArrowRight, Activity, RefreshCw,
} from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip as UITooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import InventoryShell from "./components/InventoryShell";
import AssetFormDialog from "./components/AssetFormDialog";
import useInventoryApi from "./components/useInventoryApi";
import { useTheme } from "@/app/components/ThemeProvider";
import {
    STATUS_META, STATUS_ORDER, formatMoney, formatDate, relativeDays,
} from "./components/inventoryUtils";

function InventoryDashboardPage() {
    const api = useInventoryApi();
    const router = useRouter();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [addOpen, setAddOpen] = useState(false);

    const load = useCallback(async () => {
        if (!api.token) return;
        setLoading(true);
        try {
            const res = await api.get("dashboard");
            setData(res?.dashboard || null);
        } catch {
            setData(null);
        } finally {
            setLoading(false);
        }
    }, [api]);

    useEffect(() => { load(); }, [load]);

    const t = data?.totals;
    const p = data?.pending;
    const lic = data?.licenses?.totals;
    const isAdmin = data?.domain === "admin";
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;

    return (
        <InventoryShell
            title="Dashboard"
            subtitle="What you own, who has it, and what needs attention."
            actions={
                <>
                    <Button variant="outline" size="sm" onClick={load} disabled={loading}>
                        <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
                    </Button>
                    <Button size="sm" onClick={() => setAddOpen(true)}>
                        <Plus className="h-4 w-4 mr-1.5" /> Add asset
                    </Button>
                </>
            }
        >
            {loading && !data ? (
                <DashboardSkeleton />
            ) : !data ? (
                <Card><CardContent className="py-12 text-center text-muted-foreground">Could not load the dashboard.</CardContent></Card>
            ) : (
                <div className="space-y-5">
                    {/* KPI tiles */}
                    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                        <Kpi icon={Boxes} label="Total units" value={t.units} sub={`${t.assets} records`} href="/super-admin/inventory/assets" color="slate" />
                        <Kpi icon={PackageCheck} label="In stock" value={t.inStock} sub="Ready to issue" href="/super-admin/inventory/assets?status=in_stock" color="emerald" />
                        <Kpi icon={UserCheck} label="In use" value={t.inUse} sub="With employees" href="/super-admin/inventory/assets?status=assigned,pending_return" color="blue" />
                        <PendingKpi total={t.pending} pending={p} />
                        <Kpi icon={Wrench} label="In repair" value={t.inRepair} sub={`${t.lost} lost · ${t.retired} retired`} href="/super-admin/inventory/assets?status=in_repair" color="purple" />
                        <Kpi icon={IndianRupee} label="Asset value" value={formatMoney(t.currentValue, "INR", true)} sub={`Bought for ${formatMoney(t.purchaseValue, "INR", true)}`} color="amber" />
                    </div>

                    {/* Consumables summary */}
                    {data.consumables?.items > 0 && (
                        <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                            <MiniCard label="Consumable items" value={data.consumables.items} href="/super-admin/inventory/consumables" />
                            <MiniCard label="At / below reorder level" value={data.consumables.lowStock} tone={data.consumables.lowStock ? "text-red-600 dark:text-red-400" : undefined} href="/super-admin/inventory/consumables?lowStock=true" />
                            <MiniCard label="Units issued this month" value={data.consumables.issuedThisMonth} href="/super-admin/inventory/consumables" />
                            <MiniCard label="Issued value this month" value={formatMoney(data.consumables.issuedValueThisMonth, "INR", true)} />
                        </div>
                    )}

                    {/* License tiles */}
                    {!isAdmin && <Card>
                        <CardContent className="p-4">
                            <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                                <div className="flex items-center gap-3 lg:w-56">
                                    <div className="h-10 w-10 rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300 flex items-center justify-center">
                                        <KeyRound className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="font-semibold text-foreground">Software licenses</p>
                                        <p className="text-xs text-muted-foreground">{lic.subscriptions} tracked · {lic.untracked} not tracked</p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
                                    <MiniStat label="Seats purchased" value={lic.purchased} />
                                    <MiniStat label="Assigned" value={lic.assigned} tone="text-blue-600 dark:text-blue-400" />
                                    <MiniStat label="Available" value={lic.available} tone="text-emerald-600 dark:text-emerald-400" />
                                    <MiniStat
                                        label={lic.overAllocated ? "Over-allocated" : "Utilization"}
                                        value={lic.overAllocated ? lic.overAllocated : lic.utilization == null ? "—" : `${lic.utilization}%`}
                                        tone={lic.overAllocated ? "text-red-600" : "text-foreground"}
                                    />
                                </div>
                                <Button variant="outline" size="sm" asChild>
                                    <Link href="/super-admin/inventory/licenses">Manage <ArrowRight className="h-4 w-4 ml-1" /></Link>
                                </Button>
                            </div>
                            {lic.purchased > 0 && (
                                <div className="mt-4 h-2 rounded-full bg-muted overflow-hidden flex">
                                    <div className="h-full" style={{ background: accent, width: `${(Math.min(lic.assigned, lic.purchased) / Math.max(lic.purchased, lic.assigned)) * 100}%` }} />
                                    {lic.overAllocated > 0 && <div className="h-full bg-red-500" style={{ width: `${(lic.overAllocated / lic.assigned) * 100}%` }} />}
                                </div>
                            )}
                        </CardContent>
                    </Card>}

                    {/* Charts */}
                    <div className="grid gap-4 lg:grid-cols-3">
                        <Card className="lg:col-span-2">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base">Stock by category</CardTitle>
                                <p className="text-xs text-muted-foreground">Units in stock, in use and pending, per category. Click a bar to open the list.</p>
                            </CardHeader>
                            <CardContent>
                                <CategoryChart rows={data.categories} onPick={(id) => router.push(`/super-admin/inventory/assets?categoryId=${id}`)} />
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base">Status mix</CardTitle>
                                <p className="text-xs text-muted-foreground">Asset records by status.</p>
                            </CardHeader>
                            <CardContent>
                                <StatusDonut counts={data.statusCounts} onPick={(s) => router.push(`/super-admin/inventory/assets?status=${s}`)} />
                            </CardContent>
                        </Card>
                    </div>

                    <div className={`grid gap-4 ${isAdmin ? "" : "lg:grid-cols-2"}`}>
                        {!isAdmin && <LicenseUtilization items={data.licenses.items} accent={accent} />}
                        <NeedsAttention data={data} />
                    </div>

                    <RecentActivity items={data.recent} />
                </div>
            )}

            <AssetFormDialog open={addOpen} onOpenChange={setAddOpen} onSaved={load} />
        </InventoryShell>
    );
}

export default isAuth(InventoryDashboardPage);

/* ─── Pieces ─────────────────────────────────────────────────────── */

const KPI_TONES = {
    slate: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
    emerald: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    blue: "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
    orange: "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300",
    purple: "bg-purple-100 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300",
    amber: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
};

function Kpi({ icon: Icon, label, value, sub, href, color = "slate" }) {
    const body = (
        <Card className={`h-full transition-all ${href ? "hover:shadow-md hover:-translate-y-0.5 cursor-pointer" : ""}`}>
            <CardContent className="p-4">
                <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    <span className={`h-8 w-8 rounded-lg flex items-center justify-center ${KPI_TONES[color]}`}>
                        <Icon className="h-4 w-4" />
                    </span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-1">{value}</p>
                {sub && <p className="text-xs text-muted-foreground mt-0.5 truncate">{sub}</p>}
            </CardContent>
        </Card>
    );
    return href ? <Link href={href}>{body}</Link> : body;
}

function PendingKpi({ total, pending }) {
    const rows = [
        { key: "ordered", label: "Ordered / awaiting setup" },
        { key: "pendingReturn", label: "Pending return" },
        { key: "pendingAck", label: "Awaiting acknowledgement" },
        { key: "pendingRevoke", label: "Seats to revoke" },
        { key: "seatShortfall", label: "Seat shortfall" },
    ];
    return (
        <TooltipProvider delayDuration={100}>
            <UITooltip>
                <TooltipTrigger asChild>
                    <div className="h-full">
                        <Link href="/super-admin/inventory/pending" className="block h-full">
                            <Card className={`h-full transition-all hover:shadow-md hover:-translate-y-0.5 ${total ? "border-orange-300 dark:border-orange-500/40" : ""}`}>
                                <CardContent className="p-4">
                                    <div className="flex items-center justify-between">
                                        <p className="text-xs font-medium text-muted-foreground">Pending</p>
                                        <span className={`h-8 w-8 rounded-lg flex items-center justify-center ${KPI_TONES.orange}`}>
                                            <Clock className="h-4 w-4" />
                                        </span>
                                    </div>
                                    <p className={`text-2xl font-bold mt-1 ${total ? "text-orange-600 dark:text-orange-400" : "text-foreground"}`}>{total}</p>
                                    <div className="flex flex-wrap gap-1 mt-1">
                                        {rows.filter((r) => pending[r.key]).slice(0, 3).map((r) => (
                                            <span key={r.key} className="text-[10px] rounded bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 px-1.5">
                                                {pending[r.key]} {r.label.split(" ")[0].toLowerCase()}
                                            </span>
                                        ))}
                                        {!total && <span className="text-xs text-muted-foreground">All clear</span>}
                                    </div>
                                </CardContent>
                            </Card>
                        </Link>
                    </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="w-60">
                    <p className="font-medium mb-1">What&apos;s pending</p>
                    {rows.map((r) => (
                        <div key={r.key} className="flex justify-between text-xs py-0.5">
                            <span>{r.label}</span>
                            <span className="font-semibold">{pending[r.key]}</span>
                        </div>
                    ))}
                </TooltipContent>
            </UITooltip>
        </TooltipProvider>
    );
}

function MiniCard({ label, value, tone, href }) {
    const body = (
        <Card className={`h-full ${href ? "hover:shadow-md transition-shadow" : ""}`}>
            <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className={`text-xl font-bold mt-1 ${tone || "text-foreground"}`}>{value}</p>
            </CardContent>
        </Card>
    );
    return href ? <Link href={href}>{body}</Link> : body;
}

function MiniStat({ label, value, tone = "text-foreground" }) {
    return (
        <div className="rounded-lg bg-muted/50 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">{label}</p>
            <p className={`text-lg font-semibold ${tone}`}>{value}</p>
        </div>
    );
}

function CategoryChart({ rows, onPick }) {
    const data = rows
        .filter((r) => r.total > 0)
        .slice(0, 14)
        .map((r) => ({
            id: r.categoryId,
            name: r.name,
            "In stock": r.inStock,
            "In use": r.inUse - r.pendingReturn,
            "Pending return": r.pendingReturn,
            Ordered: r.ordered,
            "In repair": r.inRepair,
        }));

    if (!data.length) {
        return (
            <div className="h-72 flex flex-col items-center justify-center text-center text-muted-foreground">
                <Boxes className="h-10 w-10 mb-2 opacity-40" />
                <p className="text-sm">No assets yet — add one or import your existing list.</p>
            </div>
        );
    }

    return (
        <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barSize={22}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={data.length > 6 ? -25 : 0} textAnchor={data.length > 6 ? "end" : "middle"} height={data.length > 6 ? 56 : 30} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip cursor={{ fill: "rgba(148,163,184,0.12)" }} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="In stock" stackId="a" fill={STATUS_META.in_stock.chart} onClick={(d) => onPick(d.id)} className="cursor-pointer" />
                    <Bar dataKey="In use" stackId="a" fill={STATUS_META.assigned.chart} onClick={(d) => onPick(d.id)} className="cursor-pointer" />
                    <Bar dataKey="Pending return" stackId="a" fill={STATUS_META.pending_return.chart} onClick={(d) => onPick(d.id)} className="cursor-pointer" />
                    <Bar dataKey="Ordered" stackId="a" fill={STATUS_META.ordered.chart} onClick={(d) => onPick(d.id)} className="cursor-pointer" />
                    <Bar dataKey="In repair" stackId="a" fill={STATUS_META.in_repair.chart} radius={[4, 4, 0, 0]} onClick={(d) => onPick(d.id)} className="cursor-pointer" />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function StatusDonut({ counts, onPick }) {
    const data = STATUS_ORDER.map((s) => ({ key: s, name: STATUS_META[s].label, value: counts?.[s] || 0, color: STATUS_META[s].chart })).filter((d) => d.value > 0);
    const total = data.reduce((s, d) => s + d.value, 0);
    if (!total) return <div className="h-72 flex items-center justify-center text-sm text-muted-foreground">No assets yet.</div>;

    return (
        <div>
            <div className="h-48 relative">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none" onClick={(d) => onPick(d.key)} className="cursor-pointer">
                            {data.map((d) => <Cell key={d.key} fill={d.color} />)}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <p className="text-2xl font-bold text-foreground">{total}</p>
                    <p className="text-[11px] text-muted-foreground">records</p>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2">
                {data.map((d) => (
                    <button key={d.key} onClick={() => onPick(d.key)} className="flex items-center justify-between text-xs hover:bg-muted rounded px-1.5 py-1">
                        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: d.color }} />{d.name}</span>
                        <span className="font-semibold text-foreground">{d.value}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}

function LicenseUtilization({ items, accent }) {
    return (
        <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                    <CardTitle className="text-base">License utilization</CardTitle>
                    <p className="text-xs text-muted-foreground">Red = over-allocated · amber = under half used (reclaim candidates)</p>
                </div>
                <Button variant="ghost" size="sm" asChild><Link href="/super-admin/inventory/licenses">All</Link></Button>
            </CardHeader>
            <CardContent>
                {!items.length ? (
                    <div className="py-8 text-center text-sm text-muted-foreground">
                        No subscriptions are tracked as licenses yet.
                        <div className="mt-3"><Button size="sm" variant="outline" asChild><Link href="/super-admin/inventory/licenses">Turn on license tracking</Link></Button></div>
                    </div>
                ) : (
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                        {items.map((l) => {
                            const pct = l.total ? Math.min(100, (l.assigned / l.total) * 100) : 0;
                            const bar = l.overAllocated ? "bg-red-500" : l.utilization != null && l.utilization < 50 ? "bg-amber-500" : "";
                            return (
                                <Link key={l._id} href={`/super-admin/inventory/licenses?sub=${l._id}`} className="block group">
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="font-medium text-foreground group-hover:text-primary truncate">{l.name}</span>
                                        <span className="text-muted-foreground whitespace-nowrap">
                                            {l.assigned} / {l.total ?? "∞"}
                                            {l.overAllocated > 0 && <span className="text-red-600 font-medium"> (+{l.overAllocated})</span>}
                                        </span>
                                    </div>
                                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                                        <div className={`h-full rounded-full ${bar}`} style={{ width: `${l.total ? Math.max(2, pct) : 100}%`, opacity: l.total ? 1 : 0.3, ...(bar ? {} : { background: accent }) }} />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function NeedsAttention({ data }) {
    const items = [];
    (data.lowStockItems || []).forEach((c) =>
        items.push({ icon: PackageMinus, tone: "text-red-600", title: `Reorder: ${c.name}`, sub: `${c.quantity} ${c.unit} left · reorder at ${c.reorderLevel}`, href: `/super-admin/inventory/consumables?lowStock=true` })
    );
    data.lowStock.forEach((c) =>
        items.push({ icon: PackageMinus, tone: "text-red-600", title: `Low stock: ${c.name}`, sub: `${c.inStock} in stock, minimum ${c.minStock}`, href: `/super-admin/inventory/assets?categoryId=${c.categoryId}` })
    );
    if (data.pending.pendingReturn)
        items.push({ icon: Clock, tone: "text-orange-600", title: `${data.pending.pendingReturn} item(s) waiting to be returned`, sub: "Offboarded or overdue loans", href: "/super-admin/inventory/pending?type=returns" });
    if (data.pending.pendingRevoke)
        items.push({ icon: KeyRound, tone: "text-orange-600", title: `${data.pending.pendingRevoke} license seat(s) to revoke`, sub: "Held by employees who left", href: "/super-admin/inventory/pending?type=revokes" });
    if (data.pending.seatShortfall)
        items.push({ icon: AlertTriangle, tone: "text-red-600", title: `${data.pending.seatShortfall} seat(s) over-allocated`, sub: "Buy more seats or free some up", href: "/super-admin/inventory/pending?type=shortfall" });
    data.warranty.items.forEach((w) =>
        items.push({ icon: ShieldAlert, tone: w.daysLeft <= 30 ? "text-red-600" : "text-amber-600", title: `Warranty ends ${relativeDays(w.daysLeft)}: ${w.assetTag}`, sub: `${w.name} · ${formatDate(w.warrantyExpiry)}`, href: `/super-admin/inventory/assets/${w._id}` })
    );
    data.renewals.forEach((r) =>
        items.push({ icon: CalendarClock, tone: r.daysUntilRenewal <= 30 ? "text-red-600" : "text-amber-600", title: `${r.name} renews ${relativeDays(r.daysUntilRenewal)}`, sub: `${formatDate(r.renewalDate)} · ${formatMoney(r.cost?.amount, r.cost?.currency)}${r.autoRenew ? " · auto-renew" : ""}`, href: r.trackLicenses ? `/super-admin/inventory/licenses?sub=${r._id}` : "/super-admin/subscriptions" })
    );
    if (data.pending.pendingAck)
        items.push({ icon: UserCheck, tone: "text-blue-600 dark:text-blue-400", title: `${data.pending.pendingAck} handover(s) not yet acknowledged`, sub: "Employees haven't confirmed receipt", href: "/super-admin/inventory/pending?type=ack" });

    return (
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-base">Needs attention</CardTitle>
                <p className="text-xs text-muted-foreground">Low stock, returns, warranties and renewals in the next 90 days.</p>
            </CardHeader>
            <CardContent>
                {!items.length ? (
                    <div className="py-8 text-center text-sm text-muted-foreground">🎉 Nothing needs attention right now.</div>
                ) : (
                    <div className="divide-y divide-border max-h-80 overflow-y-auto pr-1">
                        {items.map((it, i) => (
                            <Link key={i} href={it.href} className="flex items-center gap-3 py-2.5 group">
                                <it.icon className={`h-4 w-4 shrink-0 ${it.tone}`} />
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-foreground truncate group-hover:text-primary">{it.title}</p>
                                    <p className="text-xs text-muted-foreground truncate">{it.sub}</p>
                                </div>
                                <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100" />
                            </Link>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function RecentActivity({ items }) {
    return (
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4" /> Recent activity</CardTitle>
            </CardHeader>
            <CardContent>
                {!items?.length ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">No activity yet.</p>
                ) : (
                    <ol className="relative border-l border-border ml-2 space-y-3">
                        {items.map((e) => (
                            <li key={e._id} className="ml-4">
                                <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-background bg-primary" />
                                <p className="text-sm text-foreground">
                                    {e.assetId?._id ? (
                                        <Link href={`/super-admin/inventory/assets/${e.assetId._id}`} className="hover:text-primary">{e.message}</Link>
                                    ) : e.message}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {new Date(e.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                    {e.by ? ` · ${e.by.firstName || ""} ${e.by.lastName || ""}` : " · System"}
                                </p>
                            </li>
                        ))}
                    </ol>
                )}
            </CardContent>
        </Card>
    );
}

function DashboardSkeleton() {
    return (
        <div className="space-y-5">
            <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-28" />)}
            </div>
            <Skeleton className="h-24" />
            <div className="grid gap-4 lg:grid-cols-3">
                <Skeleton className="h-80 lg:col-span-2" />
                <Skeleton className="h-80" />
            </div>
        </div>
    );
}

