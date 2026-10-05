"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import {
    Plus, Upload, Download, Search, MoreHorizontal, QrCode, X, UserPlus, Undo2, Pencil, Trash2, RefreshCcw, Eye,
} from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import InventoryShell from "../components/InventoryShell";
import AssetFormDialog from "../components/AssetFormDialog";
import ImportDialog from "../components/ImportDialog";
import { AssignDialog, ReturnDialog, StatusDialog, ConfirmDialog } from "../components/AssetActionDialogs";
import useInventoryApi from "../components/useInventoryApi";
import {
    STATUS_META, STATUS_ORDER, StatusBadge, CategoryIcon, EmployeeChip, formatMoney, formatDate, daysUntil,
} from "../components/inventoryUtils";

const PAGE_SIZE = 25;

function AssetsView() {
    const api = useInventoryApi();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();

    // Filters live in the URL so dashboard links and the back button work.
    const filters = {
        search: params.get("search") || "",
        status: params.get("status") || "",
        categoryId: params.get("categoryId") || "",
        warranty: params.get("warranty") || "",
        sort: params.get("sort") || "newest",
        page: parseInt(params.get("page") || "1", 10),
    };
    const setFilter = useCallback((patch) => {
        const next = new URLSearchParams(params.toString());
        Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)));
        if (!("page" in patch)) next.delete("page");
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }, [params, pathname, router]);

    const [searchText, setSearchText] = useState(filters.search);
    const [categories, setCategories] = useState([]);
    const [data, setData] = useState({ items: [], total: 0, totalPages: 1 });
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(new Set());

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [importOpen, setImportOpen] = useState(false);
    const [assignFor, setAssignFor] = useState(null);
    const [returnFor, setReturnFor] = useState(null);
    const [statusFor, setStatusFor] = useState(null);
    const [deleteFor, setDeleteFor] = useState(null);

    useEffect(() => { setSearchText(filters.search); }, [filters.search]);
    useEffect(() => {
        const t = setTimeout(() => { if (searchText !== filters.search) setFilter({ search: searchText }); }, 350);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchText]);

    useEffect(() => {
        if (!api.token) return;
        api.get("categories").then((r) => setCategories((r?.categories || []).filter((c) => c.trackingMode !== "consumable"))).catch(() => { });
    }, [api]);

    const queryKey = params.toString();
    const load = useCallback(async () => {
        if (!api.token) return;
        setLoading(true);
        try {
            const res = await api.get("assets", {
                search: filters.search || undefined,
                status: filters.status || undefined,
                categoryId: filters.categoryId || undefined,
                warranty: filters.warranty || undefined,
                sort: filters.sort,
                page: filters.page,
                limit: PAGE_SIZE,
                tracking: "asset",
            });
            setData({ items: res?.items || [], total: res?.total || 0, totalPages: res?.totalPages || 1 });
        } catch {
            setData({ items: [], total: 0, totalPages: 1 });
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, queryKey]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { setSelected(new Set()); }, [queryKey]);

    const statusSet = useMemo(() => new Set(filters.status ? filters.status.split(",") : []), [filters.status]);
    const toggleStatus = (s) => {
        const next = new Set(statusSet);
        next.has(s) ? next.delete(s) : next.add(s);
        setFilter({ status: [...next].join(",") });
    };
    const hasFilters = filters.search || filters.status || filters.categoryId || filters.warranty;

    const allSelected = data.items.length > 0 && data.items.every((a) => selected.has(a._id));
    const toggleAll = () => setSelected(allSelected ? new Set() : new Set(data.items.map((a) => a._id)));
    const toggleOne = (id) => setSelected((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

    const doDelete = async () => {
        const res = await api.mutate("delete", `assets/${deleteFor._id}`, {}, { success: "Asset deleted", error: "Couldn't delete" });
        if (res) { setDeleteFor(null); load(); }
    };

    const exportParams = {
        search: filters.search || undefined, status: filters.status || undefined,
        categoryId: filters.categoryId || undefined, warranty: filters.warranty || undefined,
    };

    return (
        <InventoryShell
            title="Assets"
            subtitle="Every device and accessory, where it is and who has it."
            actions={
                <>
                    <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4 mr-1.5" /> Import</Button>
                    <Button variant="outline" size="sm" onClick={() => api.download("assets/export", exportParams, "ProSync_Inventory.xlsx")}><Download className="h-4 w-4 mr-1.5" /> Export</Button>
                    <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4 mr-1.5" /> Add asset</Button>
                </>
            }
        >
            {/* Filters */}
            <Card>
                <CardContent className="p-3 space-y-3">
                    <div className="flex flex-col lg:flex-row gap-2">
                        <div className="relative flex-1">
                            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input className="pl-9" placeholder="Search tag, name, serial, model, location…" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
                        </div>
                        <Select value={filters.categoryId || "all"} onValueChange={(v) => setFilter({ categoryId: v === "all" ? "" : v })}>
                            <SelectTrigger className="lg:w-52"><SelectValue placeholder="All categories" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All categories</SelectItem>
                                {categories.map((c) => <SelectItem key={c._id} value={String(c._id)}>{c.name} ({c.assetCount})</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <Select value={filters.warranty || "any"} onValueChange={(v) => setFilter({ warranty: v === "any" ? "" : v })}>
                            <SelectTrigger className="lg:w-44"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="any">Any warranty</SelectItem>
                                <SelectItem value="expiring">Expiring ≤ 90 days</SelectItem>
                                <SelectItem value="expired">Expired</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={filters.sort} onValueChange={(v) => setFilter({ sort: v })}>
                            <SelectTrigger className="lg:w-40"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="newest">Newest first</SelectItem>
                                <SelectItem value="oldest">Oldest first</SelectItem>
                                <SelectItem value="tag">Asset tag</SelectItem>
                                <SelectItem value="name">Name</SelectItem>
                                <SelectItem value="warranty">Warranty ending</SelectItem>
                                <SelectItem value="cost">Highest cost</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {STATUS_ORDER.map((s) => (
                            <button
                                key={s}
                                onClick={() => toggleStatus(s)}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${statusSet.has(s) ? `${STATUS_META[s].tone} border-transparent` : "border-border text-muted-foreground hover:bg-muted"}`}
                            >
                                <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_META[s].dot }} />
                                {STATUS_META[s].label}
                            </button>
                        ))}
                        {hasFilters && (
                            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setSearchText(""); router.replace(pathname); }}>
                                <X className="h-3 w-3 mr-1" /> Clear filters
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Bulk bar */}
            {selected.size > 0 && (
                <div className="sticky top-2 z-10 flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 backdrop-blur">
                    <span className="text-sm font-medium text-foreground">{selected.size} selected</span>
                    <Button size="sm" variant="outline" asChild>
                        <Link href={`/super-admin/inventory/labels?ids=${[...selected].join(",")}`}><QrCode className="h-4 w-4 mr-1.5" /> Print QR labels</Link>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
                </div>
            )}

            {/* Table */}
            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10"><Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Select all" /></TableHead>
                                <TableHead>Asset</TableHead>
                                <TableHead className="hidden md:table-cell">Category</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Assigned to</TableHead>
                                <TableHead className="hidden lg:table-cell">Warranty</TableHead>
                                <TableHead className="hidden lg:table-cell text-right">Value</TableHead>
                                <TableHead className="w-10" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading && !data.items.length ? (
                                [...Array(6)].map((_, i) => (
                                    <TableRow key={i}><TableCell colSpan={8}><Skeleton className="h-9 w-full" /></TableCell></TableRow>
                                ))
                            ) : !data.items.length ? (
                                <TableRow>
                                    <TableCell colSpan={8}>
                                        <div className="py-14 text-center">
                                            <div className="text-4xl mb-2">📦</div>
                                            <p className="font-medium text-foreground">{hasFilters ? "No assets match these filters" : "No assets yet"}</p>
                                            <p className="text-sm text-muted-foreground mt-1 mb-4">
                                                {hasFilters ? "Try clearing a filter." : "Add assets one by one, or import your existing register from Excel."}
                                            </p>
                                            {!hasFilters && (
                                                <div className="flex justify-center gap-2">
                                                    <Button variant="outline" onClick={() => setImportOpen(true)}>Import from Excel</Button>
                                                    <Button onClick={() => setFormOpen(true)}>Add asset</Button>
                                                </div>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                data.items.map((a) => (
                                    <AssetRow
                                        key={a._id}
                                        asset={a}
                                        selected={selected.has(a._id)}
                                        onSelect={() => toggleOne(a._id)}
                                        onOpen={() => router.push(`/super-admin/inventory/assets/${a._id}`)}
                                        onEdit={() => { setEditing(a); setFormOpen(true); }}
                                        onAssign={() => setAssignFor(a)}
                                        onReturn={() => setReturnFor(a)}
                                        onStatus={() => setStatusFor(a)}
                                        onDelete={() => setDeleteFor(a)}
                                    />
                                ))
                            )}
                        </TableBody>
                    </Table>
                    <div className="flex items-center justify-between px-4 py-3 border-t border-border text-sm">
                        <span className="text-muted-foreground">{data.total} asset record(s)</span>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => setFilter({ page: filters.page - 1 })}>Previous</Button>
                            <span className="text-muted-foreground">Page {filters.page} of {data.totalPages}</span>
                            <Button variant="outline" size="sm" disabled={filters.page >= data.totalPages} onClick={() => setFilter({ page: filters.page + 1 })}>Next</Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <AssetFormDialog
                open={formOpen}
                onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null); }}
                asset={editing}
                defaultCategoryId={filters.categoryId || undefined}
                onSaved={load}
            />
            <ImportDialog open={importOpen} onOpenChange={setImportOpen} onImported={load} />
            {assignFor && <AssignDialog asset={assignFor} open onOpenChange={(o) => !o && setAssignFor(null)} onDone={load} />}
            {returnFor && <ReturnDialog asset={returnFor} open onOpenChange={(o) => !o && setReturnFor(null)} onDone={load} />}
            {statusFor && <StatusDialog asset={statusFor} open onOpenChange={(o) => !o && setStatusFor(null)} onDone={load} />}
            <ConfirmDialog
                open={!!deleteFor}
                onOpenChange={(o) => !o && setDeleteFor(null)}
                title={`Delete ${deleteFor?.assetTag}?`}
                description="The asset is removed from the register. Its history is kept for audit."
                confirmLabel="Delete"
                destructive
                onConfirm={doDelete}
            />
        </InventoryShell>
    );
}

function AssetRow({ asset: a, selected, onSelect, onOpen, onEdit, onAssign, onReturn, onStatus, onDelete }) {
    const qty = a.categoryId?.trackingMode === "quantity";
    const avail = Math.max(0, (a.quantity || 0) - (a.assignedQuantity || 0));
    const canAssign = qty ? ["in_stock", "assigned"].includes(a.status) && avail > 0 : a.status === "in_stock";
    const canReturn = (a.assignedQuantity || 0) > 0;
    const wDays = daysUntil(a.warrantyExpiry);

    return (
        <TableRow className={`cursor-pointer ${selected ? "bg-primary/5" : ""}`} onClick={onOpen}>
            <TableCell onClick={(e) => e.stopPropagation()}>
                <Checkbox checked={selected} onCheckedChange={onSelect} aria-label="Select row" />
            </TableCell>
            <TableCell>
                <div className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${a.categoryId?.color || "#94a3b8"}1f`, color: a.categoryId?.color || "#64748b" }}>
                        <CategoryIcon name={a.categoryId?.icon} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate max-w-[260px]">{a.name}</p>
                        <p className="text-xs text-muted-foreground font-mono truncate">
                            {a.assetTag}{a.serialNumber ? ` · ${a.serialNumber}` : ""}
                        </p>
                    </div>
                </div>
            </TableCell>
            <TableCell className="hidden md:table-cell text-sm text-foreground">{a.categoryId?.name || "—"}</TableCell>
            <TableCell>
                <StatusBadge status={a.status} />
                {qty && <p className="text-[11px] text-muted-foreground mt-1">{avail} free of {a.quantity}</p>}
            </TableCell>
            <TableCell>
                {qty ? (
                    <span className="text-sm text-muted-foreground">{a.assignedQuantity ? `${a.assignedQuantity} unit(s) issued` : "—"}</span>
                ) : (
                    <EmployeeChip employee={a.currentAssignee} />
                )}
            </TableCell>
            <TableCell className="hidden lg:table-cell text-sm">
                {a.warrantyExpiry ? (
                    <span className={wDays < 0 ? "text-muted-foreground line-through" : wDays <= 30 ? "text-red-600 font-medium" : wDays <= 90 ? "text-amber-600" : "text-foreground"}>
                        {formatDate(a.warrantyExpiry)}
                    </span>
                ) : <span className="text-muted-foreground">—</span>}
            </TableCell>
            <TableCell className="hidden lg:table-cell text-right text-sm text-foreground">{a.purchase?.cost ? formatMoney(a.currentValue, a.purchase?.currency) : "—"}</TableCell>
            <TableCell onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={onOpen}><Eye className="h-4 w-4 mr-2" /> View details</DropdownMenuItem>
                        {canAssign && <DropdownMenuItem onClick={onAssign}><UserPlus className="h-4 w-4 mr-2" /> Assign</DropdownMenuItem>}
                        {canReturn && <DropdownMenuItem onClick={onReturn}><Undo2 className="h-4 w-4 mr-2" /> Return</DropdownMenuItem>}
                        {!canReturn && <DropdownMenuItem onClick={onStatus}><RefreshCcw className="h-4 w-4 mr-2" /> Change status</DropdownMenuItem>}
                        <DropdownMenuItem onClick={onEdit}><Pencil className="h-4 w-4 mr-2" /> Edit</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={onDelete} disabled={canReturn} className="text-red-600 focus:text-red-600">
                            <Trash2 className="h-4 w-4 mr-2" /> Delete
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </TableCell>
        </TableRow>
    );
}

function AssetsPage() {
    return (
        <Suspense fallback={<div className="p-6"><Skeleton className="h-96 w-full" /></div>}>
            <AssetsView />
        </Suspense>
    );
}

export default isAuth(AssetsPage);
