"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Pencil, Trash2, GripVertical, X } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import InventoryShell from "../components/InventoryShell";
import { ConfirmDialog } from "../components/AssetActionDialogs";
import useInventoryApi from "../components/useInventoryApi";
import { CATEGORY_KINDS, CATEGORY_ICONS, CategoryIcon, TRACKING_MODES } from "../components/inventoryUtils";

const COLORS = ["#3b82f6", "#6366f1", "#8b5cf6", "#a855f7", "#ec4899", "#ef4444", "#f97316", "#f59e0b", "#ca8a04", "#10b981", "#059669", "#14b8a6", "#0ea5e9", "#64748b", "#78716c"];

function CategoriesPage() {
    const api = useInventoryApi();
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(null); // {} for new
    const [deleteFor, setDeleteFor] = useState(null);

    const load = useCallback(async () => {
        if (!api.token) return;
        setLoading(true);
        try {
            const r = await api.get("categories");
            setCategories(r?.categories || []);
        } catch {
            setCategories([]);
        } finally {
            setLoading(false);
        }
    }, [api]);
    useEffect(() => { load(); }, [load]);

    const doDelete = async () => {
        const res = await api.mutate("delete", `categories/${deleteFor._id}`, {}, { success: "Category deleted", error: "Couldn't delete" });
        if (res) { setDeleteFor(null); load(); }
    };

    return (
        <InventoryShell
            title="Categories"
            subtitle="Decide what you track, how it's counted, and which spec fields each type carries."
            actions={<Button size="sm" onClick={() => setEditing({})}><Plus className="h-4 w-4 mr-1.5" /> New category</Button>}
        >
            {loading ? (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
            ) : (
                CATEGORY_KINDS.map((k) => {
                    const cats = categories.filter((c) => c.kind === k.value);
                    if (!cats.length) return null;
                    return (
                        <div key={k.value} className="space-y-2">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k.label}</p>
                            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                                {cats.map((c) => (
                                    <Card key={c._id} className="group">
                                        <CardContent className="p-4">
                                            <div className="flex items-start gap-3">
                                                <span className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${c.color}1f`, color: c.color }}>
                                                    <CategoryIcon name={c.icon} className="h-5 w-5" />
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-2">
                                                        <Link href={`/super-admin/inventory/assets?categoryId=${c._id}`} className="font-semibold text-foreground hover:text-primary truncate">{c.name}</Link>
                                                        <span className="text-[10px] font-mono rounded bg-muted px-1.5 py-0.5 text-muted-foreground">{c.tagPrefix}</span>
                                                    </div>
                                                    <p className="text-xs text-muted-foreground mt-0.5">
                                                        {TRACKING_MODES.find((m) => m.value === c.trackingMode)?.short || "Individual"}{c.trackingMode !== "individual" && c.unit ? ` · ${c.unit}` : ""}
                                                        {c.minStock ? ` · min stock ${c.minStock}` : ""}
                                                        {c.usefulLifeMonths ? ` · ${c.usefulLifeMonths}-mo life` : ""}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        {c.customFields?.length ? c.customFields.map((f) => f.label).join(", ") : "No extra fields"}
                                                    </p>
                                                </div>
                                                <div className="flex opacity-60 group-hover:opacity-100">
                                                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(c)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-red-600" onClick={() => setDeleteFor(c)} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button>
                                                </div>
                                            </div>
                                            <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground border-t border-border pt-2">
                                                <span><b className="text-foreground">{c.assetCount}</b> record(s)</span>
                                                {c.trackingMode === "quantity" && <span><b className="text-foreground">{c.unitCount}</b> unit(s)</span>}
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </div>
                    );
                })
            )}

            <CategoryFormDialog category={editing} onOpenChange={(o) => !o && setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
            <ConfirmDialog
                open={!!deleteFor}
                onOpenChange={(o) => !o && setDeleteFor(null)}
                title={`Delete ${deleteFor?.name}?`}
                description={deleteFor?.assetCount ? `It still has ${deleteFor.assetCount} asset(s) — move or delete them first.` : "This category has no assets and can be removed."}
                confirmLabel="Delete"
                destructive
                onConfirm={doDelete}
            />
        </InventoryShell>
    );
}

const EMPTY = { name: "", kind: "computer", icon: "package", color: "#3b82f6", tagPrefix: "", trackingMode: "individual", unit: "pcs", minStock: 0, usefulLifeMonths: 36, customFields: [] };

function CategoryFormDialog({ category, onOpenChange, onSaved }) {
    const api = useInventoryApi();
    const isEdit = Boolean(category?._id);
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!category) return;
        setForm(isEdit ? { ...EMPTY, ...category, customFields: (category.customFields || []).map((f) => ({ ...f, options: f.options || [] })) } : EMPTY);
    }, [category, isEdit]);

    const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
    const setField = (i, patch) => setForm((f) => ({ ...f, customFields: f.customFields.map((cf, idx) => (idx === i ? { ...cf, ...patch } : cf)) }));
    const addField = () => setForm((f) => ({ ...f, customFields: [...f.customFields, { label: "", type: "text", options: [], required: false }] }));
    const removeField = (i) => setForm((f) => ({ ...f, customFields: f.customFields.filter((_, idx) => idx !== i) }));

    const save = async () => {
        setSaving(true);
        const payload = {
            ...form,
            tagPrefix: (form.tagPrefix || form.name.slice(0, 3)).toUpperCase(),
            minStock: Number(form.minStock) || 0,
            usefulLifeMonths: Number(form.usefulLifeMonths) || 0,
        };
        const res = isEdit
            ? await api.mutate("put", `categories/${category._id}`, payload, { success: "Category saved", error: "Couldn't save category" })
            : await api.mutate("post", "categories", payload, { success: "Category created", error: "Couldn't create category" });
        setSaving(false);
        if (res) onSaved?.();
    };

    return (
        <Dialog open={!!category} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{isEdit ? `Edit ${category.name}` : "New category"}</DialogTitle>
                    <DialogDescription>Custom fields appear on the asset form, the Excel template and the asset page.</DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label className="text-xs">Name *</Label>
                            <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Webcam" autoFocus />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Group</Label>
                            <Select value={form.kind} onValueChange={(v) => set("kind", v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>{CATEGORY_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Tag prefix *</Label>
                            <Input value={form.tagPrefix} maxLength={6} onChange={(e) => set("tagPrefix", e.target.value.toUpperCase())} placeholder="WEB" />
                            <p className="text-[11px] text-muted-foreground">Tags look like STP-{form.tagPrefix || "XXX"}-0001</p>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">How is it counted?</Label>
                            <Select value={form.trackingMode} onValueChange={(v) => set("trackingMode", v)} disabled={isEdit && category.assetCount > 0}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {TRACKING_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            {isEdit && category.assetCount > 0 && <p className="text-[11px] text-muted-foreground">Locked — category has assets.</p>}
                        </div>
                        {form.trackingMode !== "individual" && (
                            <div className="space-y-1">
                                <Label className="text-xs">Unit</Label>
                                <Input value={form.unit || ""} onChange={(e) => set("unit", e.target.value)} placeholder="pcs, reams, boxes, litres…" />
                            </div>
                        )}
                        <div className="space-y-1">
                            <Label className="text-xs">Low-stock alert below</Label>
                            <Input type="number" min={0} value={form.minStock} onChange={(e) => set("minStock", e.target.value)} />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Useful life (months, for depreciation)</Label>
                            <Input type="number" min={0} value={form.usefulLifeMonths} onChange={(e) => set("usefulLifeMonths", e.target.value)} />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-xs">Icon & colour</Label>
                        <div className="flex flex-wrap gap-1.5">
                            {Object.keys(CATEGORY_ICONS).map((name) => (
                                <button key={name} type="button" onClick={() => set("icon", name)}
                                    className={`h-9 w-9 rounded-md flex items-center justify-center border ${form.icon === name ? "border-primary ring-2 ring-primary/30" : "border-border hover:bg-muted"}`}
                                    style={form.icon === name ? { color: form.color } : undefined} aria-label={name}>
                                    <CategoryIcon name={name} className="h-4 w-4" />
                                </button>
                            ))}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {COLORS.map((c) => (
                                <button key={c} type="button" onClick={() => set("color", c)} aria-label={c}
                                    className={`h-6 w-6 rounded-full ${form.color === c ? "ring-2 ring-offset-2 ring-offset-background" : ""}`}
                                    style={{ background: c, "--tw-ring-color": c }} />
                            ))}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs">Spec fields</Label>
                            <Button type="button" size="sm" variant="outline" onClick={addField}><Plus className="h-3.5 w-3.5 mr-1" /> Add field</Button>
                        </div>
                        {!form.customFields.length && <p className="text-xs text-muted-foreground">No extra fields — assets get name, make, model, serial, purchase and warranty only.</p>}
                        {form.customFields.map((cf, i) => (
                            <div key={i} className="rounded-lg border border-border p-2.5 space-y-2">
                                <div className="flex items-center gap-2">
                                    <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                                    <Input className="h-8" value={cf.label} onChange={(e) => setField(i, { label: e.target.value })} placeholder="Field label, e.g. Resolution" />
                                    <Select value={cf.type} onValueChange={(v) => setField(i, { type: v })}>
                                        <SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="text">Text</SelectItem>
                                            <SelectItem value="number">Number</SelectItem>
                                            <SelectItem value="date">Date</SelectItem>
                                            <SelectItem value="select">Dropdown</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground whitespace-nowrap">
                                        <Switch checked={!!cf.required} onCheckedChange={(v) => setField(i, { required: v })} /> Required
                                    </label>
                                    <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => removeField(i)} aria-label="Remove field"><X className="h-4 w-4" /></Button>
                                </div>
                                {cf.type === "select" && (
                                    <Input className="h-8" value={(cf.options || []).join(", ")} onChange={(e) => setField(i, { options: e.target.value.split(",").map((o) => o.trimStart()) })} placeholder="Options, comma separated: FHD, QHD, 4K" />
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={save} disabled={saving || !form.name.trim()}>{saving ? "Saving…" : isEdit ? "Save" : "Create category"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export default isAuth(CategoriesPage);
