"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import { PackageOpen, KeyRound, CheckCircle2, Clock, AlertTriangle, ShoppingBasket, Plus, Inbox } from "lucide-react";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryIcon, formatDate } from "@/app/super-admin/inventory/components/inventoryUtils";
import RequestItemDialog from "./RequestItemDialog";
import { useTheme } from "./ThemeProvider";

/**
 * Read-only "My Assets" for every employee: equipment and license seats issued
 * to them, with a one-click "I've received this" acknowledgement.
 */
export default function MyAssetsView() {
    const token = useSelector((s) => s.user?.user?.token);
    const { currentColors } = useTheme();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(null);
    const [requests, setRequests] = useState([]);
    const [requestOpen, setRequestOpen] = useState(false);

    const load = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        try {
            const [res, reqs] = await Promise.all([
                GetCall("inventory/my", {}, token, { suppressErrorToast: true }),
                GetCall("inventory/my/requests", {}, token, { suppressErrorToast: true }).catch(() => null),
            ]);
            setData(res?.data || null);
            setRequests(reqs?.data?.requests || []);
        } catch (err) {
            toastApiError(err, "Couldn't load your assets");
        } finally {
            setLoading(false);
        }
    }, [token]);
    useEffect(() => { load(); }, [load]);

    const acknowledge = async (id) => {
        setBusy(id);
        try {
            await PostCall(`inventory/my/acknowledge/${id}`, {}, token, { suppressErrorToast: true });
            addToast({ title: "Thanks — receipt confirmed", color: "success" });
            load();
        } catch (err) {
            toastApiError(err, "Couldn't confirm receipt");
        } finally {
            setBusy(null);
        }
    };

    const assets = data?.assets || [];
    const licenses = data?.licenses || [];
    const consumables = data?.consumables || [];

    const cancelRequest = async (id) => {
        try {
            await PostCall(`inventory/my/requests/${id}/cancel`, {}, token, { suppressErrorToast: true });
            addToast({ title: "Request cancelled", color: "success" });
            load();
        } catch (err) {
            toastApiError(err, "Couldn't cancel");
        }
    };
    const pendingAck = assets.filter((a) => a.acknowledgement?.status === "pending").length;
    const toReturn = assets.filter((a) => a.status === "pending_return").length;

    return (
        <div className="p-4 md:p-6 space-y-5 max-w-5xl">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">My Assets</h1>
                    <p className="text-sm text-muted-foreground mt-1">Company equipment, licenses and supplies issued to you.</p>
                </div>
                <button onClick={() => setRequestOpen(true)} className="inline-flex items-center gap-2 rounded-xl px-4 h-10 text-sm font-semibold text-white hover:brightness-110" style={{ background: `hsl(${currentColors?.primary || "217 91% 60%"})` }}>
                    <Plus className="h-4 w-4" /> Request an item
                </button>
            </div>

            {(pendingAck > 0 || toReturn > 0) && (
                <div className="space-y-2">
                    {pendingAck > 0 && (
                        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-500/10 dark:border-blue-500/30 px-4 py-3 text-sm text-blue-800 dark:text-blue-200">
                            <Clock className="h-4 w-4 shrink-0" /> Please confirm you received {pendingAck} item(s) below.
                        </div>
                    )}
                    {toReturn > 0 && (
                        <div className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 dark:bg-orange-500/10 dark:border-orange-500/30 px-4 py-3 text-sm text-orange-800 dark:text-orange-200">
                            <AlertTriangle className="h-4 w-4 shrink-0" /> {toReturn} item(s) need to be returned.
                        </div>
                    )}
                </div>
            )}

            {loading && !data ? (
                <div className="grid gap-3 md:grid-cols-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
            ) : (
                <>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2"><PackageOpen className="h-4 w-4" /> Equipment ({assets.length})</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {!assets.length ? (
                                <p className="text-sm text-muted-foreground py-6 text-center">No equipment is issued to you.</p>
                            ) : (
                                <div className="grid gap-3 md:grid-cols-2">
                                    {assets.map((a) => {
                                        const asset = a.assetId || {};
                                        const cat = asset.categoryId || {};
                                        const specs = Object.entries(asset.specs || {}).filter(([, v]) => v).slice(0, 3);
                                        return (
                                            <div key={a._id} className="rounded-lg border border-border p-3 flex gap-3">
                                                <span className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${cat.color || "#94a3b8"}1f`, color: cat.color || "#64748b" }}>
                                                    <CategoryIcon name={cat.icon} className="h-5 w-5" />
                                                </span>
                                                <div className="min-w-0 flex-1 space-y-1">
                                                    <p className="text-sm font-medium text-foreground truncate">{asset.name}{a.quantity > 1 ? ` × ${a.quantity}` : ""}</p>
                                                    <p className="text-xs text-muted-foreground font-mono truncate">{asset.assetTag}{asset.serialNumber ? ` · SN ${asset.serialNumber}` : ""}</p>
                                                    {specs.length > 0 && <p className="text-xs text-muted-foreground truncate">{specs.map(([, v]) => v).join(" · ")}</p>}
                                                    <p className="text-xs text-muted-foreground">
                                                        Issued {formatDate(a.assignedAt)}
                                                        {a.expectedReturnDate ? ` · return by ${formatDate(a.expectedReturnDate)}` : ""}
                                                    </p>
                                                    <div className="flex items-center gap-2 pt-1">
                                                        {a.status === "pending_return" && (
                                                            <span className="text-[11px] rounded-full bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 px-2 py-0.5">Please return</span>
                                                        )}
                                                        {a.acknowledgement?.status === "pending" ? (
                                                            <Button size="sm" onClick={() => acknowledge(a._id)} disabled={busy === a._id}>
                                                                {busy === a._id ? "Confirming…" : "I've received this"}
                                                            </Button>
                                                        ) : (
                                                            <span className="text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Received {formatDate(a.acknowledgement?.at)}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2"><KeyRound className="h-4 w-4" /> Software licenses ({licenses.length})</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {!licenses.length ? (
                                <p className="text-sm text-muted-foreground py-6 text-center">No software licenses are assigned to you.</p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {licenses.map((l) => (
                                        <li key={l._id} className="flex items-center justify-between gap-3 py-2.5">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">{l.subscriptionId?.name}</p>
                                                <p className="text-xs text-muted-foreground truncate">{[l.subscriptionId?.vendor, l.accountEmail].filter(Boolean).join(" · ")}</p>
                                            </div>
                                            <div className="text-right shrink-0">
                                                {l.status === "pending_revoke"
                                                    ? <span className="text-[11px] rounded-full bg-orange-100 text-orange-700 px-2 py-0.5">Being removed</span>
                                                    : <span className="text-xs text-muted-foreground">Since {formatDate(l.assignedAt)}</span>}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2"><Inbox className="h-4 w-4" /> My requests ({requests.length})</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {!requests.length ? (
                                <p className="text-sm text-muted-foreground py-4 text-center">Need stationery, a headset or a new mouse? Use “Request an item”.</p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {requests.map((r) => (
                                        <li key={r._id} className="flex items-center justify-between gap-3 py-2.5">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">{r.quantity} × {r.itemName}</p>
                                                <p className="text-xs text-muted-foreground truncate">
                                                    {formatDate(r.createdAt)}{r.decisionNote ? ` · ${r.decisionNote}` : ""}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${{
                                                    pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
                                                    approved: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
                                                    fulfilled: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
                                                    rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
                                                    cancelled: "bg-muted text-muted-foreground",
                                                }[r.status]}`}>{r.status === "rejected" ? "declined" : r.status}</span>
                                                {r.status === "pending" && <button onClick={() => cancelRequest(r._id)} className="text-xs text-muted-foreground hover:text-red-600">Cancel</button>}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>

                    {consumables.length > 0 && (
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base flex items-center gap-2"><ShoppingBasket className="h-4 w-4" /> Supplies issued to you (90 days)</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ul className="divide-y divide-border">
                                    {consumables.map((m) => (
                                        <li key={m._id} className="flex items-center justify-between py-2 text-sm">
                                            <span className="text-foreground">{Math.abs(m.qty)} × {m.assetId?.name || "Item"}</span>
                                            <span className="text-xs text-muted-foreground">{formatDate(m.createdAt)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </CardContent>
                        </Card>
                    )}

                    <p className="text-xs text-muted-foreground">Something missing or wrong? Contact IT or the admin team.</p>
                </>
            )}
            {requestOpen && <RequestItemDialog token={token} onClose={() => setRequestOpen(false)} onSent={() => { setRequestOpen(false); load(); }} />}
        </div>
    );
}
