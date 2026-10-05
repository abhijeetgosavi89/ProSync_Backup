"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import InventoryShell from "../components/InventoryShell";
import EmployeeHoldingsSheet from "../components/EmployeeHoldingsSheet";
import useInventoryApi from "../components/useInventoryApi";
import { EmployeeChip, employeeName } from "../components/inventoryUtils";

const FILTERS = [
    { value: "holding", label: "Holding items" },
    { value: "pending", label: "Pending" },
    { value: "none", label: "Nothing issued" },
    { value: "all", label: "Everyone" },
];

function PeoplePage() {
    const api = useInventoryApi();
    const [people, setPeople] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("holding");
    const [selected, setSelected] = useState(null);

    const load = useCallback(async () => {
        if (!api.token) return;
        setLoading(true);
        try {
            const r = await api.get("people");
            setPeople(r?.people || []);
        } catch {
            setPeople([]);
        } finally {
            setLoading(false);
        }
    }, [api]);
    useEffect(() => { load(); }, [load]);

    const rows = useMemo(() => {
        const q = search.toLowerCase();
        return people.filter((p) => {
            const holding = p.assets + p.licenses > 0;
            const pending = p.pendingReturn + p.pendingRevoke + p.pendingAck > 0;
            if (filter === "holding" && !holding) return false;
            if (filter === "pending" && !pending) return false;
            if (filter === "none" && holding) return false;
            if (!q) return true;
            return `${employeeName(p.employee)} ${p.employee.email || ""} ${p.employee.department || ""}`.toLowerCase().includes(q);
        });
    }, [people, search, filter]);

    const counts = useMemo(() => ({
        holding: people.filter((p) => p.assets + p.licenses > 0).length,
        pending: people.filter((p) => p.pendingReturn + p.pendingRevoke + p.pendingAck > 0).length,
        none: people.filter((p) => p.assets + p.licenses === 0).length,
        all: people.length,
    }), [people]);

    return (
        <InventoryShell title="People" subtitle="What each employee holds — and what to collect when someone leaves.">
            <div className="flex flex-col md:flex-row gap-2 md:items-center">
                <div className="relative flex-1 max-w-md">
                    <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input className="pl-9" placeholder="Search employees…" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div className="flex gap-1 flex-wrap">
                    {FILTERS.map((f) => (
                        <button
                            key={f.value}
                            onClick={() => setFilter(f.value)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium ${filter === f.value ? "bg-primary text-primary-foreground border-transparent" : "border-border text-muted-foreground hover:bg-muted"}`}
                        >
                            {f.label} <span className="opacity-70">{counts[f.value]}</span>
                        </button>
                    ))}
                </div>
            </div>

            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead className="text-center">Assets</TableHead>
                                <TableHead className="text-center">Licenses</TableHead>
                                <TableHead>Pending</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                [...Array(6)].map((_, i) => <TableRow key={i}><TableCell colSpan={4}><Skeleton className="h-9 w-full" /></TableCell></TableRow>)
                            ) : !rows.length ? (
                                <TableRow><TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">Nobody matches.</TableCell></TableRow>
                            ) : rows.map((p) => (
                                <TableRow key={p.employee._id} className="cursor-pointer" onClick={() => setSelected(p.employee)}>
                                    <TableCell><EmployeeChip employee={p.employee} sub={[p.employee.designation, p.employee.department].filter(Boolean).join(" · ")} /></TableCell>
                                    <TableCell className="text-center font-medium">{p.assets || <span className="text-muted-foreground">0</span>}</TableCell>
                                    <TableCell className="text-center font-medium">{p.licenses || <span className="text-muted-foreground">0</span>}</TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-1">
                                            {p.pendingReturn > 0 && <Pill tone="orange">{p.pendingReturn} to return</Pill>}
                                            {p.pendingRevoke > 0 && <Pill tone="orange">{p.pendingRevoke} seat(s) to revoke</Pill>}
                                            {p.pendingAck > 0 && <Pill tone="blue">{p.pendingAck} unacknowledged</Pill>}
                                            {!p.pendingReturn && !p.pendingRevoke && !p.pendingAck && <span className="text-xs text-muted-foreground">—</span>}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <EmployeeHoldingsSheet employee={selected} onOpenChange={(o) => !o && setSelected(null)} onChanged={load} />
        </InventoryShell>
    );
}

function Pill({ tone, children }) {
    const cls = tone === "orange"
        ? "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300"
        : "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300";
    return <span className={`text-[11px] rounded-full px-2 py-0.5 ${cls}`}>{children}</span>;
}

export default isAuth(PeoplePage);
