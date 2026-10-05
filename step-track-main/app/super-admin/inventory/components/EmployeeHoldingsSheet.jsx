"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PackageOpen, KeyRound, Undo2, Trash2, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ReturnDialog, ConfirmDialog } from "./AssetActionDialogs";
import useInventoryApi from "./useInventoryApi";
import { StatusBadge, CategoryIcon, employeeName, formatDate } from "./inventoryUtils";

/** Everything one person holds, with per-item return / revoke and "Reclaim all". */
export default function EmployeeHoldingsSheet({ employee, onOpenChange, onChanged }) {
    const api = useInventoryApi();
    const [data, setData] = useState(null);
    const [returnFor, setReturnFor] = useState(null);
    const [revokeFor, setRevokeFor] = useState(null);
    const [reclaimOpen, setReclaimOpen] = useState(false);

    const load = useCallback(async () => {
        if (!employee?._id) return;
        try {
            setData(await api.get(`employees/${employee._id}`));
        } catch {
            setData(null);
        }
    }, [employee?._id, api]);
    useEffect(() => { setData(null); load(); }, [load]);

    const changed = () => { load(); onChanged?.(); };

    const revoke = async () => {
        const res = await api.mutate("delete", `licenses/assignments/${revokeFor._id}`, {}, { success: "Seat revoked" });
        if (res) { setRevokeFor(null); changed(); }
    };
    const reclaim = async () => {
        const res = await api.mutate("post", `employees/${employee._id}/reclaim`, { reason: "manual reclaim" }, { error: "Couldn't start reclaim" });
        if (res) { setReclaimOpen(false); changed(); }
    };

    const activeAssets = (data?.assets || []).filter((a) => a.status === "active").length;
    const activeLicenses = (data?.licenses || []).filter((l) => l.status === "active").length;

    return (
        <Sheet open={!!employee} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
                <SheetHeader>
                    <SheetTitle>{employeeName(employee)}{employee?.isDeleted && <span className="ml-2 text-sm text-red-600">(left)</span>}</SheetTitle>
                    <SheetDescription>{[employee?.designation, employee?.department, employee?.email].filter(Boolean).join(" · ")}</SheetDescription>
                </SheetHeader>

                {!data ? <Skeleton className="h-64 w-full mt-6" /> : (
                    <div className="mt-5 space-y-5">
                        {(activeAssets > 0 || activeLicenses > 0) && (
                            <Button variant="outline" className="w-full border-orange-300 text-orange-700 hover:bg-orange-50 dark:hover:bg-orange-500/10" onClick={() => setReclaimOpen(true)}>
                                <Undo2 className="h-4 w-4 mr-1.5" /> Reclaim everything ({activeAssets} asset(s), {activeLicenses} seat(s))
                            </Button>
                        )}

                        <section>
                            <p className="text-sm font-medium text-foreground mb-2 flex items-center gap-2"><PackageOpen className="h-4 w-4" /> Assets ({data.assets.length})</p>
                            {!data.assets.length ? <p className="text-sm text-muted-foreground">No assets issued.</p> : (
                                <ul className="divide-y divide-border rounded-lg border border-border">
                                    {data.assets.map((a) => (
                                        <li key={a._id} className="flex items-center gap-3 px-3 py-2.5">
                                            <span className="h-8 w-8 rounded-md flex items-center justify-center shrink-0" style={{ background: `${a.assetId?.categoryId?.color || "#94a3b8"}1f`, color: a.assetId?.categoryId?.color || "#64748b" }}>
                                                <CategoryIcon name={a.assetId?.categoryId?.icon} className="h-4 w-4" />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <Link href={`/super-admin/inventory/assets/${a.assetId?._id}`} className="text-sm font-medium text-foreground hover:text-primary truncate block">
                                                    {a.assetId?.name}{a.quantity > 1 ? ` × ${a.quantity}` : ""}
                                                </Link>
                                                <p className="text-xs text-muted-foreground font-mono truncate">
                                                    {a.assetId?.assetTag} · since {formatDate(a.assignedAt)}
                                                    {a.acknowledgement?.status === "pending" && <span className="text-amber-600 font-sans"> · not acknowledged</span>}
                                                </p>
                                            </div>
                                            {a.status === "pending_return" && <StatusBadge status="pending_return" />}
                                            <Button size="sm" variant="outline" onClick={() => setReturnFor(a)}>Return</Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section>
                            <p className="text-sm font-medium text-foreground mb-2 flex items-center gap-2"><KeyRound className="h-4 w-4" /> Licenses ({data.licenses.length})</p>
                            {!data.licenses.length ? <p className="text-sm text-muted-foreground">No license seats.</p> : (
                                <ul className="divide-y divide-border rounded-lg border border-border">
                                    {data.licenses.map((l) => (
                                        <li key={l._id} className="flex items-center gap-3 px-3 py-2.5">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-medium text-foreground truncate">{l.subscriptionId?.name}</p>
                                                <p className="text-xs text-muted-foreground truncate">{l.accountEmail || "—"} · since {formatDate(l.assignedAt)}</p>
                                            </div>
                                            {l.status === "pending_revoke" && <span className="text-[11px] rounded-full bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 px-2 py-0.5">Revoke pending</span>}
                                            <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-red-600" onClick={() => setRevokeFor(l)} aria-label="Revoke"><Trash2 className="h-4 w-4" /></Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        {data.history?.length > 0 && (
                            <section>
                                <p className="text-sm font-medium text-foreground mb-2 flex items-center gap-2"><History className="h-4 w-4" /> Previously held</p>
                                <ul className="space-y-1.5">
                                    {data.history.map((h) => (
                                        <li key={h._id} className="text-sm text-muted-foreground">
                                            <span className="font-mono text-xs">{h.assetId?.assetTag}</span> {h.assetId?.name} · {formatDate(h.assignedAt)} → {formatDate(h.returnedAt)}{h.status === "lost" ? " · lost" : ""}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>
                )}

                {returnFor && (
                    <ReturnDialog
                        asset={{ ...returnFor.assetId, categoryId: returnFor.assetId?.categoryId }}
                        assignmentId={String(returnFor._id)}
                        open
                        onOpenChange={(o) => !o && setReturnFor(null)}
                        onDone={changed}
                    />
                )}
                <ConfirmDialog open={!!revokeFor} onOpenChange={(o) => !o && setRevokeFor(null)} title={`Revoke ${revokeFor?.subscriptionId?.name} seat?`} description="Also remove the user in the vendor's admin console." confirmLabel="Revoke" destructive onConfirm={revoke} />
                <ConfirmDialog
                    open={reclaimOpen}
                    onOpenChange={setReclaimOpen}
                    title="Flag everything for return?"
                    description="All assets are marked Pending Return and all seats Pending Revoke. They then appear in the Pending queue until collected. Super Developers are notified."
                    confirmLabel="Start reclaim"
                    onConfirm={reclaim}
                />
            </SheetContent>
        </Sheet>
    );
}
