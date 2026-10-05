"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, X, PackageCheck, Clock, Flame } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import InventoryShell from "../components/InventoryShell";
import useInventoryApi from "../components/useInventoryApi";
import { EmployeeChip, formatDate, daysUntil } from "../components/inventoryUtils";

const STATUSES = [
    { key: "pending", label: "Pending" },
    { key: "approved", label: "Approved" },
    { key: "fulfilled", label: "Fulfilled" },
    { key: "rejected", label: "Declined" },
    { key: "all", label: "All" },
];
const BADGE = {
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    approved: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
    fulfilled: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
    cancelled: "bg-muted text-muted-foreground",
};

/** Employee item requests (from My Assets → Request an item). */
function RequestsPage() {
    const api = useInventoryApi();
    const [status, setStatus] = useState("pending");
    const [data, setData] = useState(null);
    const [decide, setDecide] = useState(null); // { req, action }

    const load = useCallback(async () => {
        if (!api.token) return;
        try {
            setData(await api.get("requests", { status }));
        } catch {
            setData({ items: [], counts: {} });
        }
    }, [api, status]);
    useEffect(() => { load(); }, [load]);

    return (
        <InventoryShell title="Requests" subtitle="What people have asked for. Fulfilling a catalogue item issues the stock automatically.">
            <div className="flex flex-wrap gap-1.5">
                {STATUSES.map((s) => (
                    <button
                        key={s.key}
                        onClick={() => setStatus(s.key)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${status === s.key ? "bg-foreground text-background border-transparent" : "border-border text-muted-foreground hover:bg-muted"}`}
                    >
                        {s.label} {s.key !== "all" && <span className="opacity-70">{data?.counts?.[s.key] || 0}</span>}
                    </button>
                ))}
            </div>

            {data === null ? (
                <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
            ) : !data.items.length ? (
                <Card><CardContent className="py-14 text-center">
                    <div className="text-4xl mb-2">📭</div>
                    <p className="font-medium text-foreground">No {status === "all" ? "" : `${status} `}requests</p>
                    <p className="text-sm text-muted-foreground mt-1">Employees request items from My Assets.</p>
                </CardContent></Card>
            ) : (
                <div className="space-y-2.5">
                    {data.items.map((r) => {
                        const stock = r.assetId?.quantity;
                        const unit = r.assetId?.categoryId?.unit || "pcs";
                        const due = daysUntil(r.neededBy);
                        return (
                            <Card key={r._id}>
                                <CardContent className="p-4 flex flex-col md:flex-row md:items-center gap-3">
                                    <div className="md:w-56 shrink-0"><EmployeeChip employee={r.requesterId} /></div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium text-foreground flex items-center gap-2 flex-wrap">
                                            {r.quantity} × {r.itemName}
                                            {r.urgency === "high" && <span className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400"><Flame className="h-3 w-3" /> Urgent</span>}
                                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${BADGE[r.status]}`}>{r.status}</span>
                                        </p>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            Requested {formatDate(r.createdAt)}
                                            {r.neededBy && <> · needed by <span className={due != null && due <= 1 ? "text-red-600 dark:text-red-400 font-medium" : ""}>{formatDate(r.neededBy)}</span></>}
                                            {r.assetId ? ` · ${stock} ${unit} in stock` : " · not in catalogue"}
                                            {r.decidedBy && ` · ${r.status} by ${r.decidedBy.firstName}`}
                                        </p>
                                        {r.reason && <p className="text-sm text-foreground mt-1">“{r.reason}”</p>}
                                        {r.decisionNote && <p className="text-xs text-muted-foreground mt-1">Note: {r.decisionNote}</p>}
                                    </div>
                                    <div className="flex gap-2 shrink-0">
                                        {r.status === "pending" && (
                                            <>
                                                <Button size="sm" variant="outline" onClick={() => setDecide({ req: r, action: "reject" })}><X className="h-4 w-4 mr-1" /> Decline</Button>
                                                <Button size="sm" variant="outline" onClick={() => setDecide({ req: r, action: "approve" })}><Check className="h-4 w-4 mr-1" /> Approve</Button>
                                            </>
                                        )}
                                        {["pending", "approved"].includes(r.status) && (
                                            <Button size="sm" onClick={() => setDecide({ req: r, action: "fulfil" })} disabled={r.assetId && stock < r.quantity} title={r.assetId && stock < r.quantity ? "Not enough stock" : undefined}>
                                                <PackageCheck className="h-4 w-4 mr-1" /> {r.assetId ? "Issue & close" : "Mark fulfilled"}
                                            </Button>
                                        )}
                                        {r.status === "fulfilled" && <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {formatDate(r.fulfilledAt)}</span>}
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}

            {decide && <DecideDialog {...decide} api={api} onClose={() => setDecide(null)} onDone={() => { setDecide(null); load(); }} />}
        </InventoryShell>
    );
}

function DecideDialog({ req, action, api, onClose, onDone }) {
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const titles = { approve: "Approve request", reject: "Decline request", fulfil: req.assetId ? "Issue & close" : "Mark fulfilled" };
    const submit = async () => {
        setBusy(true);
        const body = action === "fulfil" ? { notes: note } : { note };
        const res = await api.mutate("post", `requests/${req._id}/${action}`, body, { error: "Couldn't update the request" });
        setBusy(false);
        if (res) onDone();
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{titles[action]}</DialogTitle>
                    <DialogDescription>
                        {req.quantity} × {req.itemName} for {req.requesterId?.firstName}.
                        {action === "fulfil" && req.assetId && " The stock will be issued to them and the ledger updated."}
                    </DialogDescription>
                </DialogHeader>
                <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={action === "reject" ? "Reason (shared with the employee)" : "Optional note for the employee"} />
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button variant={action === "reject" ? "destructive" : "default"} onClick={submit} disabled={busy}>{busy ? "Saving…" : titles[action]}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export default isAuth(RequestsPage);
