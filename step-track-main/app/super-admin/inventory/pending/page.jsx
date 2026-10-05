"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Undo2, AlarmClock, BellRing, PackagePlus, KeyRound, AlertTriangle, CheckCircle2 } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import InventoryShell from "../components/InventoryShell";
import { ReturnDialog, StatusDialog, ConfirmDialog } from "../components/AssetActionDialogs";
import useInventoryApi from "../components/useInventoryApi";
import { EmployeeChip, formatDate, daysUntil, relativeDays } from "../components/inventoryUtils";

const SECTIONS = [
    { key: "returns", label: "Pending returns", icon: Undo2 },
    { key: "overdue", label: "Overdue loans", icon: AlarmClock },
    { key: "ack", label: "Awaiting acknowledgement", icon: BellRing },
    { key: "ordered", label: "Ordered / awaiting setup", icon: PackagePlus },
    { key: "revokes", label: "Seats to revoke", icon: KeyRound },
    { key: "shortfall", label: "Seat shortfall", icon: AlertTriangle },
];

function PendingView() {
    const api = useInventoryApi();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const type = params.get("type") || "all";
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [returnFor, setReturnFor] = useState(null);
    const [receiveFor, setReceiveFor] = useState(null);
    const [revokeFor, setRevokeFor] = useState(null);

    const load = useCallback(async () => {
        if (!api.token) return;
        setLoading(true);
        try {
            const r = await api.get("pending");
            setData(r?.pending || null);
        } catch {
            setData(null);
        } finally {
            setLoading(false);
        }
    }, [api]);
    useEffect(() => { load(); }, [load]);

    const counts = data ? {
        returns: data.pendingReturns.length,
        overdue: data.overdue.length,
        ack: data.pendingAck.length,
        ordered: data.ordered.length,
        revokes: data.pendingRevokes.length,
        shortfall: data.shortfalls.length,
    } : {};
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    const show = (k) => (type === "all" ? counts[k] > 0 : type === k);
    const setType = (t) => router.replace(t === "all" ? pathname : `${pathname}?type=${t}`, { scroll: false });

    const remind = (a) => api.mutate("post", `assignments/${a._id}/remind`, {}, { success: "Reminder sent", error: "Couldn't send reminder" });
    const revoke = async () => {
        const res = await api.mutate("delete", `licenses/assignments/${revokeFor._id}`, {}, { success: "Seat revoked" });
        if (res) { setRevokeFor(null); load(); }
    };

    return (
        <InventoryShell title="Pending" subtitle="Everything waiting on an action — returns, handovers, deliveries and seats.">
            <div className="flex flex-wrap gap-1.5">
                <Chip active={type === "all"} onClick={() => setType("all")}>All <span className="opacity-70">{total || 0}</span></Chip>
                {SECTIONS.map((s) => (
                    <Chip key={s.key} active={type === s.key} onClick={() => setType(s.key)}>
                        <s.icon className="h-3.5 w-3.5" /> {s.label} <span className="opacity-70">{counts[s.key] ?? 0}</span>
                    </Chip>
                ))}
            </div>

            {loading && !data ? (
                <div className="space-y-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40" />)}</div>
            ) : !data ? (
                <Card><CardContent className="py-10 text-center text-muted-foreground">Could not load the pending queue.</CardContent></Card>
            ) : type === "all" && total === 0 ? (
                <Card><CardContent className="py-14 text-center">
                    <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-500 mb-2" />
                    <p className="font-medium text-foreground">All clear</p>
                    <p className="text-sm text-muted-foreground">Nothing is waiting on you.</p>
                </CardContent></Card>
            ) : (
                <div className="space-y-4">
                    {show("returns") && (
                        <Section title="Pending returns" hint="Flagged at offboarding or manually. Collect the item, then record the return." count={counts.returns}>
                            {data.pendingReturns.map((a) => (
                                <Row key={a._id}
                                    left={<EmployeeChip employee={a.employeeId} />}
                                    middle={<AssetLink asset={a.assetId} extra={`${a.quantity > 1 ? `${a.quantity} units · ` : ""}${a.pendingReason || "return requested"}`} />}
                                    action={<Button size="sm" onClick={() => setReturnFor(a)}>Mark returned</Button>}
                                />
                            ))}
                        </Section>
                    )}
                    {show("overdue") && (
                        <Section title="Overdue loans" hint="Past their expected return date. The daily job moves these to Pending returns." count={counts.overdue}>
                            {data.overdue.map((a) => (
                                <Row key={a._id}
                                    left={<EmployeeChip employee={a.employeeId} />}
                                    middle={<AssetLink asset={a.assetId} extra={`due ${formatDate(a.expectedReturnDate)} (${relativeDays(daysUntil(a.expectedReturnDate))})`} tone="text-red-600" />}
                                    action={<Button size="sm" onClick={() => setReturnFor(a)}>Mark returned</Button>}
                                />
                            ))}
                        </Section>
                    )}
                    {show("ack") && (
                        <Section title="Awaiting acknowledgement" hint="Issued, but the employee hasn't confirmed receipt in My Assets." count={counts.ack}>
                            {data.pendingAck.map((a) => (
                                <Row key={a._id}
                                    left={<EmployeeChip employee={a.employeeId} />}
                                    middle={<AssetLink asset={a.assetId} extra={`issued ${formatDate(a.assignedAt)}${a.acknowledgement?.remindedAt ? ` · reminded ${formatDate(a.acknowledgement.remindedAt)}` : ""}`} />}
                                    action={<Button size="sm" variant="outline" onClick={() => remind(a)}>Send reminder</Button>}
                                />
                            ))}
                        </Section>
                    )}
                    {show("ordered") && (
                        <Section title="Ordered / awaiting setup" hint="Bought but not ready to issue. Mark received once it's in the store." count={counts.ordered}>
                            {data.ordered.map((a) => (
                                <Row key={a._id}
                                    left={<AssetLink asset={a} extra={a.categoryId?.name} />}
                                    middle={<span className="text-xs text-muted-foreground">{a.purchase?.vendor || "—"}{a.purchase?.date ? ` · ordered ${formatDate(a.purchase.date)}` : ` · added ${formatDate(a.createdAt)}`}</span>}
                                    action={<Button size="sm" onClick={() => setReceiveFor(a)}>Mark received</Button>}
                                />
                            ))}
                        </Section>
                    )}
                    {show("revokes") && (
                        <Section title="Seats to revoke" hint="Remove the user in the vendor's admin console, then revoke here to free the seat." count={counts.revokes}>
                            {data.pendingRevokes.map((l) => (
                                <Row key={l._id}
                                    left={<EmployeeChip employee={l.employeeId} />}
                                    middle={<span className="text-sm text-foreground">{l.subscriptionId?.name}<span className="text-xs text-muted-foreground"> · {l.accountEmail || "—"}</span></span>}
                                    action={<Button size="sm" variant="destructive" onClick={() => setRevokeFor(l)}>Revoke seat</Button>}
                                />
                            ))}
                        </Section>
                    )}
                    {show("shortfall") && (
                        <Section title="Seat shortfall" hint="More seats assigned than purchased — buy seats or revoke some." count={counts.shortfall}>
                            {data.shortfalls.map((s) => (
                                <Row key={s._id}
                                    left={<span className="text-sm font-medium text-foreground">{s.name}</span>}
                                    middle={<span className="text-sm text-red-600">{s.assigned} assigned / {s.total} purchased (+{s.overAllocated})</span>}
                                    action={<Button size="sm" variant="outline" asChild><Link href={`/super-admin/inventory/licenses?sub=${s._id}`}>Manage seats</Link></Button>}
                                />
                            ))}
                        </Section>
                    )}
                    {type !== "all" && !counts[type] && (
                        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Nothing here right now.</CardContent></Card>
                    )}
                </div>
            )}

            {returnFor && (
                <ReturnDialog asset={returnFor.assetId} assignmentId={String(returnFor._id)} open onOpenChange={(o) => !o && setReturnFor(null)} onDone={load} />
            )}
            {receiveFor && (
                <StatusDialog asset={receiveFor} initialStatus="in_stock" open onOpenChange={(o) => !o && setReceiveFor(null)} onDone={load} />
            )}
            <ConfirmDialog open={!!revokeFor} onOpenChange={(o) => !o && setRevokeFor(null)} title={`Revoke ${revokeFor?.subscriptionId?.name} seat?`} description="Frees the seat for someone else." confirmLabel="Revoke" destructive onConfirm={revoke} />
        </InventoryShell>
    );
}

function Chip({ active, onClick, children }) {
    return (
        <button onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${active ? "bg-primary text-primary-foreground border-transparent" : "border-border text-muted-foreground hover:bg-muted"}`}>
            {children}
        </button>
    );
}

function Section({ title, hint, count, children }) {
    return (
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-base">{title} <span className="text-muted-foreground font-normal">({count})</span></CardTitle>
                <p className="text-xs text-muted-foreground">{hint}</p>
            </CardHeader>
            <CardContent className="p-0"><ul className="divide-y divide-border">{children}</ul></CardContent>
        </Card>
    );
}

function Row({ left, middle, action }) {
    return (
        <li className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] items-center gap-2 md:gap-4 px-6 py-3">
            <div className="min-w-0">{left}</div>
            <div className="min-w-0">{middle}</div>
            <div className="md:justify-self-end">{action}</div>
        </li>
    );
}

function AssetLink({ asset, extra, tone }) {
    if (!asset) return <span className="text-muted-foreground text-sm">—</span>;
    return (
        <div className="min-w-0">
            <Link href={`/super-admin/inventory/assets/${asset._id}`} className="text-sm font-medium text-foreground hover:text-primary truncate block">{asset.name}</Link>
            <p className={`text-xs truncate ${tone || "text-muted-foreground"}`}><span className="font-mono">{asset.assetTag}</span>{extra ? ` · ${extra}` : ""}</p>
        </div>
    );
}

function PendingPage() {
    return (
        <Suspense fallback={<div className="p-6"><Skeleton className="h-96 w-full" /></div>}>
            <PendingView />
        </Suspense>
    );
}

export default isAuth(PendingPage);
