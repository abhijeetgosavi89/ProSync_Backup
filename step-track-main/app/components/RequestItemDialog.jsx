"use client";

import React, { useEffect, useMemo, useState } from "react";
import { addToast } from "@heroui/toast";
import { Search, Check } from "lucide-react";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CategoryIcon } from "@/app/super-admin/inventory/components/inventoryUtils";

/**
 * Employee "Request an item": pick from the supplies catalogue or describe
 * anything else (goes to IT or the admin team).
 */
export default function RequestItemDialog({ token, onClose, onSent }) {
    const [catalog, setCatalog] = useState([]);
    const [q, setQ] = useState("");
    const [picked, setPicked] = useState(null);
    const [other, setOther] = useState("");
    const [otherDomain, setOtherDomain] = useState("admin");
    const [quantity, setQuantity] = useState(1);
    const [reason, setReason] = useState("");
    const [neededBy, setNeededBy] = useState("");
    const [urgency, setUrgency] = useState("normal");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        GetCall("inventory/my/catalog", {}, token, { silent: true })
            .then((r) => setCatalog(r?.data?.items || []))
            .catch(() => setCatalog([]));
    }, [token]);

    const list = useMemo(() => catalog.filter((i) => !q || `${i.name} ${i.category}`.toLowerCase().includes(q.toLowerCase())), [catalog, q]);

    const send = async () => {
        setBusy(true);
        try {
            await PostCall("inventory/my/requests", {
                assetId: picked?._id,
                itemName: picked ? picked.name : other,
                domain: picked ? picked.domain : otherDomain,
                quantity, reason, neededBy: neededBy || undefined, urgency,
            }, token, { suppressErrorToast: true });
            addToast({ title: "Request sent", description: "You'll get a notification when it's handled.", color: "success" });
            onSent();
        } catch (err) {
            toastApiError(err, "Couldn't send the request");
        } finally {
            setBusy(false);
        }
    };

    const valid = (picked || other.trim()) && quantity >= 1;

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Request an item</DialogTitle>
                    <DialogDescription>Pick from supplies, or describe what you need.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    {catalog.length > 0 && (
                        <div className="space-y-2">
                            <div className="relative">
                                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                <Input className="pl-9" placeholder="Search supplies…" value={q} onChange={(e) => setQ(e.target.value)} />
                            </div>
                            <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                                {list.map((i) => {
                                    const on = picked?._id === i._id;
                                    return (
                                        <button
                                            key={i._id}
                                            type="button"
                                            onClick={() => { setPicked(on ? null : i); setOther(""); }}
                                            className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition-colors ${on ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}
                                        >
                                            <span className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${i.color || "#94a3b8"}1f`, color: i.color || "#64748b" }}>
                                                {on ? <Check className="h-4 w-4" /> : <CategoryIcon name={i.icon} className="h-4 w-4" />}
                                            </span>
                                            <span className="min-w-0">
                                                <span className="block text-sm font-medium text-foreground truncate">{i.name}</span>
                                                <span className={`block text-[11px] ${i.available ? "text-muted-foreground" : "text-amber-600"}`}>{i.available ? i.category : "Out of stock — will be ordered"}</span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    {!picked && (
                        <div className="space-y-2">
                            <Label className="text-xs">{catalog.length ? "Something else?" : "What do you need?"}</Label>
                            <Input value={other} onChange={(e) => setOther(e.target.value)} placeholder="e.g. Second monitor, ergonomic chair, USB-C adapter" />
                            <div className="flex gap-1.5">
                                {[["admin", "Office / admin"], ["it", "IT equipment"]].map(([v, l]) => (
                                    <button key={v} type="button" onClick={() => setOtherDomain(v)} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium ${otherDomain === v ? "border-foreground/40 bg-muted text-foreground" : "border-border text-muted-foreground"}`}>{l}</button>
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1"><Label className="text-xs">Quantity{picked ? ` (${picked.unit})` : ""}</Label><Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))} /></div>
                        <div className="space-y-1"><Label className="text-xs">Needed by</Label><Input type="date" min={new Date().toISOString().slice(0, 10)} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} /></div>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Urgency</Label>
                        <div className="flex gap-1.5">
                            {[["low", "Whenever"], ["normal", "Normal"], ["high", "Urgent"]].map(([v, l]) => (
                                <button key={v} type="button" onClick={() => setUrgency(v)} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium ${urgency === v ? "border-foreground/40 bg-muted text-foreground" : "border-border text-muted-foreground"}`}>{l}</button>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1"><Label className="text-xs">Why (optional)</Label><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Helps the team prioritise" /></div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={send} disabled={busy || !valid}>{busy ? "Sending…" : "Send request"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
