"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import useInventoryApi from "./useInventoryApi";
import { CATEGORY_KINDS, CONDITIONS, CategoryIcon, toInputDate } from "./inventoryUtils";

const EMPTY = {
    name: "", manufacturer: "", modelNumber: "", serialNumber: "", quantity: 1, status: "in_stock", condition: "new",
    location: "", warrantyExpiry: "", notes: "", specs: {},
    reorderLevel: "", reorderQty: "", supplier: "", leadTimeDays: "",
    purchase: { vendor: "", invoiceNo: "", date: "", cost: "", currency: "INR" },
};

/**
 * Add / edit an asset. Adding is two steps: pick a category (which decides the
 * spec fields and whether it's tracked individually or by quantity), then fill
 * details. "Save & add another" keeps the category and purchase info so a batch
 * from one invoice can be entered quickly.
 */
export default function AssetFormDialog({ open, onOpenChange, asset, onSaved, defaultCategoryId, tracking }) {
    const api = useInventoryApi();
    const isEdit = Boolean(asset?._id);
    const [categories, setCategories] = useState([]);
    const [categoryId, setCategoryId] = useState("");
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);
    const [catSearch, setCatSearch] = useState("");
    const [errors, setErrors] = useState({});

    useEffect(() => {
        if (!open || !api.token) return;
        api.get("categories").then((r) => setCategories(r?.categories || [])).catch(() => setCategories([]));
    }, [open, api]);

    useEffect(() => {
        if (!open) return;
        setErrors({});
        setCatSearch("");
        if (asset?._id) {
            setCategoryId(String(asset.categoryId?._id || asset.categoryId || ""));
            setForm({
                ...EMPTY,
                ...asset,
                specs: { ...(asset.specs || {}) },
                warrantyExpiry: toInputDate(asset.warrantyExpiry),
                purchase: {
                    ...EMPTY.purchase,
                    ...(asset.purchase || {}),
                    date: toInputDate(asset.purchase?.date),
                    cost: asset.purchase?.cost ?? "",
                },
            });
        } else {
            setCategoryId(defaultCategoryId || "");
            setForm(EMPTY);
        }
    }, [open, asset, defaultCategoryId]);

    const category = useMemo(() => categories.find((c) => String(c._id) === String(categoryId)), [categories, categoryId]);
    const isConsumable = category?.trackingMode === "consumable";
    const isQuantity = category?.trackingMode === "quantity" || isConsumable;
    const unit = category?.unit || "pcs";

    const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
    const setPurchase = (key, value) => setForm((f) => ({ ...f, purchase: { ...f.purchase, [key]: value } }));
    const setSpec = (key, value) => setForm((f) => ({ ...f, specs: { ...f.specs, [key]: value } }));

    const validate = () => {
        const e = {};
        if (!form.name?.trim()) e.name = "Name is required";
        (category?.customFields || []).forEach((cf) => {
            if (cf.required && !String(form.specs?.[cf.key] ?? "").trim()) e[`spec.${cf.key}`] = `${cf.label} is required`;
        });
        if (form.purchase.cost !== "" && Number(form.purchase.cost) < 0) e.cost = "Cost cannot be negative";
        if (isQuantity && (Number(form.quantity) < 0 || isNaN(Number(form.quantity)))) e.quantity = "Enter a valid quantity";
        setErrors(e);
        return !Object.keys(e).length;
    };

    const save = async (addAnother) => {
        if (!validate()) return;
        setSaving(true);
        const payload = {
            categoryId,
            name: form.name.trim(),
            manufacturer: form.manufacturer,
            modelNumber: form.modelNumber,
            serialNumber: form.serialNumber,
            quantity: isQuantity ? Number(form.quantity) : 1,
            ...(isConsumable ? {
                reorderLevel: form.reorderLevel === "" ? undefined : Number(form.reorderLevel),
                reorderQty: form.reorderQty === "" ? undefined : Number(form.reorderQty),
                supplier: form.supplier,
                leadTimeDays: form.leadTimeDays === "" ? undefined : Number(form.leadTimeDays),
            } : {}),
            condition: form.condition,
            location: form.location,
            warrantyExpiry: form.warrantyExpiry || null,
            notes: form.notes,
            specs: form.specs,
            purchase: {
                ...form.purchase,
                cost: form.purchase.cost === "" ? undefined : Number(form.purchase.cost),
                date: form.purchase.date || null,
            },
            ...(isEdit ? {} : { status: form.status, assetTag: form.assetTag || undefined }),
        };
        const res = isEdit
            ? await api.mutate("put", `assets/${asset._id}`, payload, { success: "Asset updated", error: "Couldn't update asset" })
            : await api.mutate("post", "assets", payload, { success: false, error: "Couldn't add asset" });
        setSaving(false);
        if (!res) return;

        onSaved?.(res.asset);
        if (!isEdit) {
            const { addToast } = await import("@heroui/toast");
            addToast({ title: "Asset added", description: `${res.asset?.assetTag} — ${res.asset?.name}`, color: "success" });
        }
        if (addAnother) {
            // Keep category, model and invoice details; clear what is unique per unit.
            setForm((f) => ({ ...f, serialNumber: "", assetTag: "", notes: "", specs: { ...f.specs, imei: "", imei2: "", macAddress: "", ipAddress: "" } }));
        } else {
            onOpenChange(false);
        }
    };

    const filteredCats = categories
        .filter((c) => (tracking === "consumable" ? c.trackingMode === "consumable" : tracking === "asset" ? c.trackingMode !== "consumable" : true))
        .filter((c) => c.name.toLowerCase().includes(catSearch.toLowerCase()));

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{isEdit ? `Edit ${asset.assetTag}` : category ? `New ${category.name}` : "Add asset — choose a category"}</DialogTitle>
                    <DialogDescription>
                        {category
                            ? isConsumable
                                ? `Consumable: stock in ${unit}, issued to people and used up. Stock changes go through Receive / Issue so there's a full ledger.`
                                : isQuantity
                                    ? "Quantity-tracked: record how many units you have; hand them out in any amount."
                                    : "Tracked individually: one record per device, with its own tag and serial number."
                            : "The category decides which spec fields appear and how stock is counted."}
                    </DialogDescription>
                </DialogHeader>

                {!category && !isEdit ? (
                    <div className="space-y-3">
                        <div className="relative">
                            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input className="pl-9" placeholder="Search categories…" value={catSearch} onChange={(e) => setCatSearch(e.target.value)} autoFocus />
                        </div>
                        {CATEGORY_KINDS.map((k) => {
                            const cats = filteredCats.filter((c) => c.kind === k.value);
                            if (!cats.length) return null;
                            return (
                                <div key={k.value}>
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">{k.label}</p>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                                        {cats.map((c) => (
                                            <button
                                                key={c._id}
                                                type="button"
                                                onClick={() => setCategoryId(String(c._id))}
                                                className="flex items-center gap-2.5 rounded-lg border border-border p-3 text-left hover:border-primary hover:bg-primary/5 transition-colors"
                                            >
                                                <span className="h-8 w-8 rounded-md flex items-center justify-center shrink-0" style={{ background: `${c.color}1f`, color: c.color }}>
                                                    <CategoryIcon name={c.icon} className="h-4 w-4" />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-medium text-foreground truncate">{c.name}</span>
                                                    <span className="block text-[11px] text-muted-foreground">{c.trackingMode === "consumable" ? `Consumable · ${c.unit || "pcs"}` : c.trackingMode === "quantity" ? "By quantity" : "Individual"}</span>
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                        {!filteredCats.length && <p className="text-sm text-center text-muted-foreground py-6">No categories match. Create one under Categories.</p>}
                    </div>
                ) : (
                    <div className="space-y-5">
                        {!isEdit && (
                            <button type="button" onClick={() => setCategoryId("")} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                                <ArrowLeft className="h-3 w-3" /> Change category
                            </button>
                        )}

                        <Section title="Identity">
                            <Field label="Name *" error={errors.name} className="sm:col-span-2">
                                <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={`e.g. ${category?.name === "Laptop" ? "Dell Latitude 5440" : category?.name || "Asset name"}`} autoFocus />
                            </Field>
                            <Field label="Manufacturer"><Input value={form.manufacturer || ""} onChange={(e) => set("manufacturer", e.target.value)} placeholder="Dell, HP, Apple…" /></Field>
                            <Field label="Model"><Input value={form.modelNumber || ""} onChange={(e) => set("modelNumber", e.target.value)} /></Field>
                            {!isQuantity && (
                                <Field label="Serial number"><Input value={form.serialNumber || ""} onChange={(e) => set("serialNumber", e.target.value)} /></Field>
                            )}
                            {!isEdit && (
                                <Field label="Asset tag" hint="Blank = auto-generate"><Input value={form.assetTag || ""} onChange={(e) => set("assetTag", e.target.value)} placeholder={`STP-${category?.tagPrefix || "XXX"}-0001`} /></Field>
                            )}
                            {isQuantity && !(isConsumable && isEdit) && (
                                <Field label={isConsumable ? `Opening stock (${unit})` : "Quantity *"} error={errors.quantity} hint={isEdit ? `${asset.assignedQuantity || 0} currently assigned` : isConsumable ? "Later changes: Receive / Issue / Adjust" : undefined}>
                                    <Input type="number" min={isEdit ? asset.assignedQuantity || 0 : 0} value={form.quantity} onChange={(e) => set("quantity", e.target.value)} />
                                </Field>
                            )}
                            {isConsumable && isEdit && (
                                <Field label="In stock" hint="Use Receive / Issue / Adjust to change stock">
                                    <Input value={`${asset.quantity} ${unit}`} disabled />
                                </Field>
                            )}
                        </Section>

                        {category?.customFields?.length > 0 && (
                            <Section title={`${category.name} specs`}>
                                {category.customFields.map((cf) => (
                                    <Field key={cf.key} label={`${cf.label}${cf.required ? " *" : ""}`} error={errors[`spec.${cf.key}`]}>
                                        {cf.type === "select" ? (
                                            <Select value={form.specs?.[cf.key] || undefined} onValueChange={(v) => setSpec(cf.key, v)}>
                                                <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                                                <SelectContent>{cf.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                                            </Select>
                                        ) : (
                                            <Input
                                                type={cf.type === "number" ? "number" : cf.type === "date" ? "date" : "text"}
                                                value={form.specs?.[cf.key] ?? ""}
                                                onChange={(e) => setSpec(cf.key, e.target.value)}
                                            />
                                        )}
                                    </Field>
                                ))}
                            </Section>
                        )}

                        {isConsumable && (
                            <Section title="Reordering">
                                <Field label={`Reorder when stock reaches (${unit})`} hint="You'll get a low-stock alert"><Input type="number" min={0} value={form.reorderLevel ?? ""} onChange={(e) => set("reorderLevel", e.target.value)} /></Field>
                                <Field label={`Reorder quantity (${unit})`}><Input type="number" min={0} value={form.reorderQty ?? ""} onChange={(e) => set("reorderQty", e.target.value)} /></Field>
                                <Field label="Usual supplier"><Input value={form.supplier || ""} onChange={(e) => set("supplier", e.target.value)} /></Field>
                                <Field label="Delivery time (days)"><Input type="number" min={0} value={form.leadTimeDays ?? ""} onChange={(e) => set("leadTimeDays", e.target.value)} /></Field>
                            </Section>
                        )}

                        <Section title="Status & location">
                            {!isEdit && (
                                <Field label="Initial status">
                                    <Select value={form.status} onValueChange={(v) => set("status", v)}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="in_stock">In stock — ready to issue</SelectItem>
                                            <SelectItem value="ordered">Ordered — not received yet</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </Field>
                            )}
                            <Field label="Condition">
                                <Select value={form.condition} onValueChange={(v) => set("condition", v)}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>{CONDITIONS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </Field>
                            <Field label="Location"><Input value={form.location || ""} onChange={(e) => set("location", e.target.value)} placeholder="Head office, IT store…" /></Field>
                        </Section>

                        <Section title="Purchase & warranty">
                            <Field label="Vendor"><Input value={form.purchase.vendor || ""} onChange={(e) => setPurchase("vendor", e.target.value)} /></Field>
                            <Field label="Invoice no."><Input value={form.purchase.invoiceNo || ""} onChange={(e) => setPurchase("invoiceNo", e.target.value)} /></Field>
                            <Field label="Purchase date"><Input type="date" value={form.purchase.date || ""} onChange={(e) => setPurchase("date", e.target.value)} /></Field>
                            <Field label={isQuantity ? "Cost per unit" : "Cost"} error={errors.cost}>
                                <div className="flex gap-2">
                                    <Input className="w-20" value={form.purchase.currency || "INR"} onChange={(e) => setPurchase("currency", e.target.value.toUpperCase())} />
                                    <Input type="number" min={0} value={form.purchase.cost} onChange={(e) => setPurchase("cost", e.target.value)} />
                                </div>
                            </Field>
                            <Field label="Warranty expiry"><Input type="date" value={form.warrantyExpiry || ""} onChange={(e) => set("warrantyExpiry", e.target.value)} /></Field>
                        </Section>

                        <Field label="Notes">
                            <Textarea rows={2} value={form.notes || ""} onChange={(e) => set("notes", e.target.value)} />
                        </Field>
                    </div>
                )}

                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
                    {(category || isEdit) && !isEdit && (
                        <Button variant="secondary" onClick={() => save(true)} disabled={saving}>Save &amp; add another</Button>
                    )}
                    {(category || isEdit) && (
                        <Button onClick={() => save(false)} disabled={saving}>{saving ? "Saving…" : isEdit ? "Save changes" : "Add asset"}</Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function Section({ title, children }) {
    return (
        <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">{title}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>
        </div>
    );
}

function Field({ label, error, hint, className = "", children }) {
    return (
        <div className={`space-y-1 ${className}`}>
            <Label className="text-xs">{label}</Label>
            {children}
            {error ? <p className="text-xs text-red-600">{error}</p> : hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
        </div>
    );
}
