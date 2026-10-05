"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Plus, Search, PackagePlus, PackageMinus, SlidersHorizontal, History, AlertTriangle, TrendingDown, X } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import { useTheme } from "@/app/components/ThemeProvider";
import InventoryShell from "../components/InventoryShell";
import AssetFormDialog from "../components/AssetFormDialog";
import useInventoryApi from "../components/useInventoryApi";
import { CategoryIcon, formatMoney, employeeName } from "../components/inventoryUtils";

/**
 * Consumables: stationery, toner, pantry, cleaning… Stock is received and
 * issued (never "assigned"), with a full ledger per item and reorder alerts.
 */
function ConsumablesView() {
    const api = useInventoryApi();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const lowOnly = params.get("lowStock") === "true";

    const [items, setItems] = useState(null);
    const [consumption, setConsumption] = useState(null);
    const [q, setQ] = useState("");
    const [categoryId, setCategoryId] = useState("all");
    const [categories, setCategories] = useState([]);
    const [addOpen, setAddOpen] = useState(false);
    const [action, setAction] = useState(null); // { type: "receive"|"issue"|"adjust", item }
    const [ledgerFor, setLedgerFor] = useState(null);

    const load = useCallback(async () => {
        if (!api.token) return;
        try {
            const [a, c, cats] = await Promise.all([
                api.get("assets", { tracking: "consumable", limit: 500, sort: "name", ...(lowOnly ? { lowStock: "true" } : {}) }),
                api.get("consumption", { months: 6 }),
                api.get("categories"),
            ]);
            setItems(a?.items || []);
            setConsumption(c?.consumption || null);
            setCategories((cats?.categories || []).filter((x) => x.trackingMode === "consumable"));
        } catch {
            setItems([]);
        }
    }, [api, lowOnly]);
    useEffect(() => { load(); }, [load]);

    const filtered = useMemo(() => (items || []).filter((i) => {
        if (categoryId !== "all" && String(i.categoryId?._id) !== categoryId) return false;
        return !q || `${i.name} ${i.assetTag} ${i.categoryId?.name || ""} ${i.supplier || ""}`.toLowerCase().includes(q.toLowerCase());
    }), [items, q, categoryId]);

    const stats = useMemo(() => {
        const list = items || [];
        const low = list.filter((i) => (i.reorderLevel || 0) > 0 && i.quantity <= i.reorderLevel);
        const out = list.filter((i) => i.quantity === 0);
        const value = list.reduce((s, i) => s + (i.quantity || 0) * (i.purchase?.cost || 0), 0);
        return { count: list.length, low: low.length, out: out.length, value };
    }, [items]);

    const setLowOnly = (v) => {
        const n = new URLSearchParams(params.toString());
        v ? n.set("lowStock", "true") : n.delete("lowStock");
        router.replace(`${pathname}?${n.toString()}`, { scroll: false });
    };

    return (
        <InventoryShell
            title="Consumables"
            subtitle="Stock that gets used up — receive deliveries, issue to people, and reorder in time."
            actions={<Button size="sm" onClick={() => setAddOpen(true)} style={{ background: accent }} className="text-white"><Plus className="h-4 w-4 mr-1.5" /> New item</Button>}
        >
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <Stat label="Items" value={stats.count} />
                <Stat label="At / below reorder level" value={stats.low} tone={stats.low ? "text-amber-600 dark:text-amber-400" : undefined} onClick={() => setLowOnly(true)} />
                <Stat label="Out of stock" value={stats.out} tone={stats.out ? "text-red-600 dark:text-red-400" : undefined} />
                <Stat label="Stock value" value={formatMoney(stats.value, "INR", true)} />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2"><TrendingDown className="h-4 w-4" /> Consumption — last 6 months</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {!consumption?.byMonth?.length ? <p className="text-sm text-muted-foreground py-10 text-center">Nothing issued yet.</p> : (
                            <div className="h-56">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={consumption.byMonth} margin={{ left: -10, right: 8 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} formatter={(v, n) => (n === "value" ? [formatMoney(v), "Value"] : [v, "Units"])} />
                                        <Bar dataKey="units" fill={accent} radius={[6, 6, 0, 0]} barSize={28} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">By department</CardTitle></CardHeader>
                    <CardContent>
                        {!consumption?.byDepartment?.length ? <p className="text-sm text-muted-foreground py-10 text-center">—</p> : (
                            <ul className="space-y-2.5">
                                {consumption.byDepartment.slice(0, 7).map((d) => {
                                    const max = consumption.byDepartment[0].units || 1;
                                    return (
                                        <li key={d.department}>
                                            <div className="flex justify-between text-sm"><span className="text-foreground truncate">{d.department}</span><span className="text-muted-foreground">{d.units}{d.value ? ` · ${formatMoney(d.value, "INR", true)}` : ""}</span></div>
                                            <div className="h-1.5 rounded-full bg-muted mt-1 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(d.units / max) * 100}%`, background: accent }} /></div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>

            <div className="flex flex-col md:flex-row gap-2 md:items-center">
                <div className="relative flex-1">
                    <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input className="pl-9" placeholder="Search items, suppliers…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <Select value={categoryId} onValueChange={setCategoryId}>
                    <SelectTrigger className="md:w-52"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All categories</SelectItem>
                        {categories.map((c) => <SelectItem key={c._id} value={String(c._id)}>{c.name}</SelectItem>)}
                    </SelectContent>
                </Select>
                {lowOnly && <Button variant="outline" size="sm" onClick={() => setLowOnly(false)}><X className="h-3.5 w-3.5 mr-1" /> Low stock only</Button>}
            </div>

            <Card>
                <CardContent className="p-0 overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-muted/50 text-xs text-muted-foreground">
                            <tr>
                                <th className="text-left font-medium px-4 py-3">Item</th>
                                <th className="text-left font-medium px-3 py-3 w-64">In stock</th>
                                <th className="text-left font-medium px-3 py-3 hidden lg:table-cell">Supplier</th>
                                <th className="text-right font-medium px-3 py-3 hidden md:table-cell">Unit cost</th>
                                <th className="text-right font-medium px-4 py-3">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {items === null ? (
                                [...Array(5)].map((_, i) => <tr key={i}><td colSpan={5} className="px-4 py-2"><Skeleton className="h-10 w-full" /></td></tr>)
                            ) : !filtered.length ? (
                                <tr><td colSpan={5} className="py-14 text-center">
                                    <div className="text-4xl mb-2">🧃</div>
                                    <p className="font-medium text-foreground">{items.length ? "No items match" : "No consumables yet"}</p>
                                    <p className="text-sm text-muted-foreground mt-1">{items.length ? "Try another filter." : "Add stationery, toner, pantry or cleaning items with an opening stock."}</p>
                                </td></tr>
                            ) : filtered.map((i) => {
                                const unit = i.categoryId?.unit || "pcs";
                                const lvl = i.reorderLevel || 0;
                                const low = lvl > 0 && i.quantity <= lvl;
                                const scale = Math.max(i.quantity, lvl * 3, 1);
                                return (
                                    <tr key={i._id} className="hover:bg-muted/30">
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-3">
                                                <span className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${i.categoryId?.color || "#94a3b8"}1f`, color: i.categoryId?.color || "#64748b" }}>
                                                    <CategoryIcon name={i.categoryId?.icon} className="h-4 w-4" />
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="font-medium text-foreground truncate">{i.name}</p>
                                                    <p className="text-xs text-muted-foreground">{i.categoryId?.name} · <span className="font-mono">{i.assetTag}</span></p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="flex items-baseline gap-1.5">
                                                <span className={`text-lg font-bold ${i.quantity === 0 ? "text-red-600 dark:text-red-400" : low ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>{i.quantity}</span>
                                                <span className="text-xs text-muted-foreground">{unit}</span>
                                                {low && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 px-2 py-0.5 text-[10px] font-medium"><AlertTriangle className="h-3 w-3" /> Reorder{i.reorderQty ? ` ${i.reorderQty}` : ""}</span>}
                                            </div>
                                            {lvl > 0 && (
                                                <div className="relative h-1.5 rounded-full bg-muted mt-1.5 overflow-hidden" title={`Reorder at ${lvl}`}>
                                                    <div className={`h-full rounded-full ${low ? "bg-amber-500" : ""}`} style={{ width: `${(i.quantity / scale) * 100}%`, ...(low ? {} : { background: accent }) }} />
                                                    <div className="absolute top-0 h-full w-0.5 bg-foreground/40" style={{ left: `${(lvl / scale) * 100}%` }} />
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-3 py-3 hidden lg:table-cell text-muted-foreground">{i.supplier || "—"}{i.leadTimeDays ? ` · ${i.leadTimeDays}d` : ""}</td>
                                        <td className="px-3 py-3 hidden md:table-cell text-right text-foreground">{i.purchase?.cost ? formatMoney(i.purchase.cost, i.purchase.currency) : "—"}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex justify-end gap-1">
                                                <Button size="sm" variant="outline" onClick={() => setAction({ type: "issue", item: i })} disabled={i.quantity === 0}><PackageMinus className="h-4 w-4 mr-1" /> Issue</Button>
                                                <Button size="sm" variant="outline" onClick={() => setAction({ type: "receive", item: i })}><PackagePlus className="h-4 w-4 mr-1" /> Receive</Button>
                                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setAction({ type: "adjust", item: i })} aria-label="Adjust stock" title="Adjust / write off"><SlidersHorizontal className="h-4 w-4" /></Button>
                                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setLedgerFor(i)} aria-label="Stock history" title="Stock history"><History className="h-4 w-4" /></Button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </CardContent>
            </Card>

            <AssetFormDialog open={addOpen} onOpenChange={setAddOpen} tracking="consumable" onSaved={load} />
            {action && <StockDialog action={action} api={api} onClose={() => setAction(null)} onDone={() => { setAction(null); load(); }} />}
            {ledgerFor && <LedgerSheet item={ledgerFor} api={api} onClose={() => setLedgerFor(null)} />}
        </InventoryShell>
    );
}

function Stat({ label, value, tone, onClick }) {
    return (
        <Card className={onClick ? "cursor-pointer hover:shadow-md transition-shadow" : ""} onClick={onClick}>
            <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className={`text-2xl font-bold mt-1 ${tone || "text-foreground"}`}>{value}</p>
            </CardContent>
        </Card>
    );
}

const TITLES = { receive: "Receive stock", issue: "Issue stock", adjust: "Adjust stock" };

function StockDialog({ action, api, onClose, onDone }) {
    const { type, item } = action;
    const unit = item.categoryId?.unit || "pcs";
    const [qty, setQty] = useState(type === "issue" ? 1 : "");
    const [employeeId, setEmployeeId] = useState("");
    const [department, setDepartment] = useState("");
    const [toDept, setToDept] = useState(false);
    const [unitCost, setUnitCost] = useState(item.purchase?.cost ?? "");
    const [reference, setReference] = useState("");
    const [notes, setNotes] = useState("");
    const [adjustType, setAdjustType] = useState("adjust");
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        setBusy(true);
        const body =
            type === "receive" ? { qty: Number(qty), unitCost: unitCost === "" ? undefined : Number(unitCost), reference, notes }
                : type === "issue" ? { qty: Number(qty), ...(toDept ? { department } : { employeeId }), notes }
                    : { qty: Number(qty), type: adjustType, notes };
        const res = await api.mutate("post", `stock/${item._id}/${type}`, body, { error: `Couldn't ${type} stock` });
        setBusy(false);
        if (res) onDone();
    };

    const valid = Number(qty) !== 0 && !isNaN(Number(qty)) &&
        (type !== "issue" || (toDept ? department.trim() : employeeId)) &&
        (type !== "adjust" || adjustType === "return" || notes.trim());

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{TITLES[type]} — {item.name}</DialogTitle>
                    <DialogDescription>{item.quantity} {unit} in stock now.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    {type === "adjust" && (
                        <div className="grid grid-cols-3 gap-1.5">
                            {[["adjust", "Stock-take ±"], ["write_off", "Write off"], ["return", "Returned"]].map(([v, l]) => (
                                <button key={v} type="button" onClick={() => setAdjustType(v)} className={`rounded-lg border px-2 py-2 text-xs font-medium ${adjustType === v ? "border-foreground/40 bg-muted text-foreground" : "border-border text-muted-foreground"}`}>{l}</button>
                            ))}
                        </div>
                    )}
                    <div className="space-y-1">
                        <Label className="text-xs">{type === "adjust" && adjustType === "adjust" ? `Change (${unit}, use − to reduce)` : `Quantity (${unit})`}</Label>
                        <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus max={type === "issue" ? item.quantity : undefined} />
                        {type === "issue" && Number(qty) > item.quantity && <p className="text-xs text-red-600">Only {item.quantity} {unit} available.</p>}
                    </div>
                    {type === "issue" && (
                        <>
                            <div className="flex gap-1.5">
                                <button type="button" onClick={() => setToDept(false)} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium ${!toDept ? "border-foreground/40 bg-muted text-foreground" : "border-border text-muted-foreground"}`}>To a person</button>
                                <button type="button" onClick={() => setToDept(true)} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium ${toDept ? "border-foreground/40 bg-muted text-foreground" : "border-border text-muted-foreground"}`}>To a department / common use</button>
                            </div>
                            {toDept
                                ? <Input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Pantry, Reception, Design team" />
                                : <EmployeeCombobox value={employeeId} onChange={setEmployeeId} />}
                        </>
                    )}
                    {type === "receive" && (
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1"><Label className="text-xs">Unit cost</Label><Input type="number" min={0} value={unitCost} onChange={(e) => setUnitCost(e.target.value)} /></div>
                            <div className="space-y-1"><Label className="text-xs">Invoice / GRN no.</Label><Input value={reference} onChange={(e) => setReference(e.target.value)} /></div>
                        </div>
                    )}
                    <div className="space-y-1">
                        <Label className="text-xs">{type === "adjust" && adjustType !== "return" ? "Reason *" : "Notes"}</Label>
                        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={type === "adjust" ? "Monthly stock count / expired / damaged…" : ""} />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={submit} disabled={busy || !valid || (type === "issue" && Number(qty) > item.quantity)}>{busy ? "Saving…" : TITLES[type]}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

const MOVE_LABEL = { receive: "Received", issue: "Issued", return: "Returned", adjust: "Adjusted", write_off: "Written off" };

function LedgerSheet({ item, api, onClose }) {
    const [data, setData] = useState(null);
    useEffect(() => {
        api.get(`stock/${item._id}/ledger`).then(setData).catch(() => setData({ movements: [] }));
    }, [item._id, api]);
    const unit = item.categoryId?.unit || "pcs";
    return (
        <Sheet open onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
                <SheetHeader>
                    <SheetTitle>{item.name}</SheetTitle>
                    <SheetDescription>Stock ledger · {item.quantity} {unit} in stock</SheetDescription>
                </SheetHeader>
                <div className="mt-5">
                    {!data ? <Skeleton className="h-64 w-full" /> : !data.movements?.length ? <p className="text-sm text-muted-foreground text-center py-10">No movements yet.</p> : (
                        <ul className="divide-y divide-border rounded-xl border border-border">
                            {data.movements.map((m) => (
                                <li key={m._id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                                    <div className="min-w-0">
                                        <p className="text-sm text-foreground">
                                            {MOVE_LABEL[m.type]}{m.employeeId ? ` to ${employeeName(m.employeeId)}` : m.department && m.type === "issue" ? ` to ${m.department}` : ""}
                                        </p>
                                        <p className="text-xs text-muted-foreground truncate">
                                            {new Date(m.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                            {m.by ? ` · by ${m.by.firstName || ""}` : ""}{m.reference ? ` · ${m.reference}` : ""}{m.notes ? ` · ${m.notes}` : ""}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className={`text-sm font-semibold ${m.qty > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>{m.qty > 0 ? "+" : ""}{m.qty}</p>
                                        <p className="text-[11px] text-muted-foreground">bal {m.balanceAfter}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}

function ConsumablesPage() {
    return (
        <Suspense fallback={<div className="p-6"><Skeleton className="h-96 w-full" /></div>}>
            <ConsumablesView />
        </Suspense>
    );
}

export default isAuth(ConsumablesPage);
