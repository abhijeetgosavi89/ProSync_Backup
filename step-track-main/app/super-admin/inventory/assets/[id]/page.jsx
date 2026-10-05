"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
    ArrowLeft, UserPlus, Undo2, RefreshCcw, Pencil, Trash2, Printer, Paperclip, FileText, X, ShieldCheck, KeyRound, Clock,
} from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import InventoryShell from "../../components/InventoryShell";
import AssetFormDialog from "../../components/AssetFormDialog";
import { AssignDialog, ReturnDialog, StatusDialog, ConfirmDialog } from "../../components/AssetActionDialogs";
import useInventoryApi from "../../components/useInventoryApi";
import {
    StatusBadge, CategoryIcon, EmployeeChip, formatMoney, formatDate, daysUntil, relativeDays, employeeName, CONDITIONS,
} from "../../components/inventoryUtils";

function AssetDetailPage() {
    const { id } = useParams();
    const api = useInventoryApi();
    const router = useRouter();
    const fileRef = useRef(null);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [dialog, setDialog] = useState(null); // "edit" | "assign" | "return" | "status" | "delete"
    const [returnAssignment, setReturnAssignment] = useState(null);
    const [uploading, setUploading] = useState(false);

    const load = useCallback(async () => {
        if (!api.token || !id) return;
        setLoading(true);
        try {
            setData(await api.get(`assets/${id}`));
        } catch {
            setData(null);
        } finally {
            setLoading(false);
        }
    }, [api, id]);
    useEffect(() => { load(); }, [load]);

    const asset = data?.asset;
    const qtyMode = asset?.categoryId?.trackingMode === "quantity";
    const avail = asset ? Math.max(0, asset.quantity - asset.assignedQuantity) : 0;
    const canAssign = asset && (qtyMode ? ["in_stock", "assigned"].includes(asset.status) && avail > 0 : asset.status === "in_stock");
    const canReturn = asset?.assignedQuantity > 0;
    const openAssignments = (data?.assignments || []).filter((a) => ["active", "pending_return"].includes(a.status));
    const pastAssignments = (data?.assignments || []).filter((a) => !["active", "pending_return"].includes(a.status));
    const qrValue = typeof window !== "undefined" ? `${window.location.origin}/super-admin/inventory/assets/${id}` : "";

    const uploadFiles = async (files) => {
        if (!files?.length) return;
        const fd = new FormData();
        [...files].slice(0, 5).forEach((f) => fd.append("files", f));
        setUploading(true);
        const res = await api.upload(`assets/${id}/attachments`, fd, { success: "Files attached", error: "Upload failed" });
        setUploading(false);
        if (fileRef.current) fileRef.current.value = "";
        if (res) load();
    };

    const removeAttachment = async (attId) => {
        const res = await api.mutate("delete", `assets/${id}/attachments/${attId}`, {}, { success: "Attachment removed" });
        if (res) load();
    };

    if (loading && !data) {
        return <InventoryShell title="Asset" hideTabs><Skeleton className="h-96 w-full" /></InventoryShell>;
    }
    if (!asset) {
        return (
            <InventoryShell title="Asset not found" hideTabs>
                <Card><CardContent className="py-12 text-center">
                    <p className="text-muted-foreground mb-4">This asset doesn&apos;t exist or was deleted.</p>
                    <Button asChild variant="outline"><Link href="/super-admin/inventory/assets">Back to assets</Link></Button>
                </CardContent></Card>
            </InventoryShell>
        );
    }

    const wDays = daysUntil(asset.warrantyExpiry);
    const specs = Object.entries(asset.specs || {}).filter(([, v]) => v !== "" && v != null);
    const specLabel = (key) => asset.categoryId?.customFields?.find((f) => f.key === key)?.label || key;

    return (
        <InventoryShell title={asset.name} subtitle={`${asset.assetTag} · ${asset.categoryId?.name || "Uncategorised"}`} hideTabs
            actions={
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/super-admin/inventory/assets"><ArrowLeft className="h-4 w-4 mr-1.5" /> All assets</Link>
                </Button>
            }
        >
            {/* Header card with quick actions — big targets so this works well after a phone QR scan */}
            <Card>
                <CardContent className="p-4 md:p-5">
                    <div className="flex flex-col md:flex-row gap-5">
                        <div className="flex items-start gap-4 flex-1 min-w-0">
                            <span className="h-14 w-14 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${asset.categoryId?.color || "#94a3b8"}1f`, color: asset.categoryId?.color || "#64748b" }}>
                                <CategoryIcon name={asset.categoryId?.icon} className="h-7 w-7" />
                            </span>
                            <div className="min-w-0 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-sm text-muted-foreground">{asset.assetTag}</span>
                                    <StatusBadge status={asset.status} />
                                    <span className="text-xs rounded-full bg-muted px-2 py-0.5 text-muted-foreground capitalize">{asset.condition}</span>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    {[asset.manufacturer, asset.modelNumber].filter(Boolean).join(" ") || "—"}
                                    {asset.serialNumber && <> · SN <span className="font-mono">{asset.serialNumber}</span></>}
                                </p>
                                {qtyMode ? (
                                    <p className="text-sm text-foreground"><b>{avail}</b> available · {asset.assignedQuantity} issued · {asset.quantity} total</p>
                                ) : asset.currentAssignee ? (
                                    <div className="pt-1"><EmployeeChip employee={asset.currentAssignee} sub={`Since ${formatDate(asset.assignedAt)}${asset.expectedReturnDate ? ` · due back ${formatDate(asset.expectedReturnDate)}` : ""}`} /></div>
                                ) : (
                                    <p className="text-sm text-muted-foreground">Not assigned{asset.location ? ` · ${asset.location}` : ""}</p>
                                )}
                                <div className="flex flex-wrap gap-2 pt-2">
                                    {canAssign && <Button onClick={() => setDialog("assign")}><UserPlus className="h-4 w-4 mr-1.5" /> Assign</Button>}
                                    {canReturn && <Button variant={asset.status === "pending_return" ? "default" : "outline"} onClick={() => { setReturnAssignment(null); setDialog("return"); }}><Undo2 className="h-4 w-4 mr-1.5" /> Return</Button>}
                                    {!canReturn && <Button variant="outline" onClick={() => setDialog("status")}><RefreshCcw className="h-4 w-4 mr-1.5" /> Change status</Button>}
                                    <Button variant="outline" onClick={() => setDialog("edit")}><Pencil className="h-4 w-4 mr-1.5" /> Edit</Button>
                                    <Button variant="ghost" className="text-red-600 hover:text-red-700" disabled={canReturn} onClick={() => setDialog("delete")}><Trash2 className="h-4 w-4 mr-1.5" /> Delete</Button>
                                </div>
                            </div>
                        </div>
                        <div className="flex md:flex-col items-center gap-2 md:border-l md:border-border md:pl-5">
                            <div className="bg-white p-2 rounded-lg border border-border">
                                <QRCodeSVG value={qrValue || asset.assetTag} size={104} level="M" />
                            </div>
                            <Button variant="outline" size="sm" asChild>
                                <Link href={`/super-admin/inventory/labels?ids=${asset._id}`}><Printer className="h-4 w-4 mr-1.5" /> Print label</Link>
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2 space-y-4">
                    {/* Current holders (quantity stock can have many) */}
                    {openAssignments.length > 0 && (
                        <Card>
                            <CardHeader className="pb-2"><CardTitle className="text-base">Currently with</CardTitle></CardHeader>
                            <CardContent className="divide-y divide-border">
                                {openAssignments.map((a) => (
                                    <div key={a._id} className="flex items-center justify-between gap-3 py-2.5">
                                        <EmployeeChip employee={a.employeeId} sub={`${a.quantity > 1 ? `${a.quantity} units · ` : ""}since ${formatDate(a.assignedAt)}${a.expectedReturnDate ? ` · due ${formatDate(a.expectedReturnDate)}` : ""}`} />
                                        <div className="flex items-center gap-2 shrink-0">
                                            {a.status === "pending_return" && <span className="text-xs rounded-full bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 px-2 py-0.5">Return pending · {a.pendingReason}</span>}
                                            {a.acknowledgement?.status === "pending"
                                                ? <span className="text-xs text-amber-600 flex items-center gap-1"><Clock className="h-3 w-3" /> Not acknowledged</span>
                                                : <span className="text-xs text-emerald-600 flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Acknowledged</span>}
                                            <Button size="sm" variant="outline" onClick={() => { setReturnAssignment(String(a._id)); setDialog("return"); }}>Return</Button>
                                        </div>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    )}

                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-base">Details</CardTitle></CardHeader>
                        <CardContent>
                            <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3 text-sm">
                                {specs.map(([k, v]) => <Detail key={k} label={specLabel(k)} value={String(v)} />)}
                                <Detail label="Location" value={asset.location} />
                                <Detail label="Condition" value={CONDITIONS.find((c) => c.value === asset.condition)?.label} />
                                <Detail label="Vendor" value={asset.purchase?.vendor} />
                                <Detail label="Invoice no." value={asset.purchase?.invoiceNo} />
                                <Detail label="Purchase date" value={asset.purchase?.date && formatDate(asset.purchase.date)} />
                                <Detail label={qtyMode ? "Cost per unit" : "Purchase cost"} value={asset.purchase?.cost != null ? formatMoney(asset.purchase.cost, asset.purchase.currency) : null} />
                                <Detail label="Current value" value={asset.purchase?.cost ? formatMoney(asset.currentValue, asset.purchase.currency) : null} hint={asset.categoryId?.usefulLifeMonths ? `${asset.categoryId.usefulLifeMonths}-month straight-line` : undefined} />
                                <Detail
                                    label="Warranty"
                                    value={asset.warrantyExpiry ? formatDate(asset.warrantyExpiry) : null}
                                    hint={wDays != null ? (wDays < 0 ? "Expired" : `Ends ${relativeDays(wDays)}`) : undefined}
                                    tone={wDays != null && wDays < 0 ? "text-red-600" : wDays != null && wDays <= 30 ? "text-amber-600" : undefined}
                                />
                            </dl>
                            {asset.notes && <p className="mt-4 text-sm text-muted-foreground whitespace-pre-line border-t border-border pt-3">{asset.notes}</p>}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-base">History</CardTitle></CardHeader>
                        <CardContent>
                            {!data.events?.length ? (
                                <p className="text-sm text-muted-foreground">No history yet.</p>
                            ) : (
                                <ol className="relative border-l border-border ml-2 space-y-3">
                                    {data.events.map((e) => (
                                        <li key={e._id} className="ml-4">
                                            <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-background bg-primary" />
                                            <p className="text-sm text-foreground">{e.message}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {new Date(e.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                                {e.by ? ` · ${employeeName(e.by)}` : " · System"}
                                            </p>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card>
                        <CardHeader className="pb-2 flex flex-row items-center justify-between">
                            <CardTitle className="text-base">Attachments</CardTitle>
                            <Button size="sm" variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
                                <Paperclip className="h-4 w-4 mr-1.5" /> {uploading ? "Uploading…" : "Add"}
                            </Button>
                            <input ref={fileRef} type="file" multiple className="hidden" accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.xlsx,.docx" onChange={(e) => uploadFiles(e.target.files)} />
                        </CardHeader>
                        <CardContent>
                            {!asset.attachments?.length ? (
                                <p className="text-sm text-muted-foreground">Invoices, warranty cards, photos (PDF / image, 10 MB max).</p>
                            ) : (
                                <ul className="space-y-1.5">
                                    {asset.attachments.map((f) => (
                                        <li key={f._id} className="flex items-center gap-2 text-sm group">
                                            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                                            <button type="button" onClick={() => api.download(`assets/${id}/attachments/${f._id}/download`, {}, f.name)} className="truncate flex-1 text-left hover:text-primary">{f.name}</button>
                                            <button className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-600" onClick={() => removeAttachment(f._id)} aria-label="Remove"><X className="h-4 w-4" /></button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>

                    {data.licenses?.length > 0 && (
                        <Card>
                            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><KeyRound className="h-4 w-4" /> Licenses on this device</CardTitle></CardHeader>
                            <CardContent className="space-y-1.5">
                                {data.licenses.map((l) => (
                                    <Link key={l._id} href={`/super-admin/inventory/licenses?sub=${l.subscriptionId?._id}`} className="block text-sm hover:text-primary">{l.subscriptionId?.name}</Link>
                                ))}
                            </CardContent>
                        </Card>
                    )}

                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-base">Previous holders</CardTitle></CardHeader>
                        <CardContent>
                            {!pastAssignments.length ? (
                                <p className="text-sm text-muted-foreground">No previous holders.</p>
                            ) : (
                                <ul className="space-y-2.5">
                                    {pastAssignments.map((a) => (
                                        <li key={a._id}>
                                            <EmployeeChip employee={a.employeeId} sub={`${formatDate(a.assignedAt)} → ${formatDate(a.returnedAt)}${a.status === "lost" ? " · lost" : a.conditionIn ? ` · returned ${a.conditionIn}` : ""}`} />
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            <AssetFormDialog open={dialog === "edit"} onOpenChange={(o) => !o && setDialog(null)} asset={asset} onSaved={load} />
            {dialog === "assign" && <AssignDialog asset={asset} open onOpenChange={(o) => !o && setDialog(null)} onDone={load} />}
            {dialog === "return" && <ReturnDialog asset={asset} assignmentId={returnAssignment} open onOpenChange={(o) => !o && setDialog(null)} onDone={load} />}
            {dialog === "status" && <StatusDialog asset={asset} open onOpenChange={(o) => !o && setDialog(null)} onDone={load} />}
            <ConfirmDialog
                open={dialog === "delete"}
                onOpenChange={(o) => !o && setDialog(null)}
                title={`Delete ${asset.assetTag}?`}
                description="The asset is removed from the register. Its history is kept for audit."
                confirmLabel="Delete"
                destructive
                onConfirm={async () => {
                    const res = await api.mutate("delete", `assets/${asset._id}`, {}, { success: "Asset deleted" });
                    if (res) router.push("/super-admin/inventory/assets");
                }}
            />
        </InventoryShell>
    );
}

function Detail({ label, value, hint, tone }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={`font-medium truncate ${tone || "text-foreground"}`}>{value || "—"}</dd>
            {hint && <dd className="text-[11px] text-muted-foreground">{hint}</dd>}
        </div>
    );
}

export default isAuth(AssetDetailPage);
