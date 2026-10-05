"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Building2, Monitor, Trash2, UserPlus } from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import InventoryShell from "../components/InventoryShell";
import useInventoryApi from "../components/useInventoryApi";
import { isSuperDeveloper } from "../components/inventoryUtils";

/** Super Developer delegates the Admin (office) inventory to named people. */
function InventoryAccessPage() {
    const user = useSelector((s) => s.user?.user);
    const api = useInventoryApi();
    const [members, setMembers] = useState(null);
    const [adding, setAdding] = useState([]);

    const load = useCallback(async () => {
        if (!api.token || !isSuperDeveloper(user)) return;
        try {
            const r = await api.get("access/admin-managers");
            setMembers(r?.members || []);
        } catch {
            setMembers([]);
        }
    }, [api, user]);
    useEffect(() => { load(); }, [load]);

    const add = async () => {
        const res = await api.mutate("post", "access/admin-managers", { employeeIds: adding }, { error: "Couldn't add" });
        if (res) { setAdding([]); load(); }
    };
    const remove = async (m) => {
        if (!window.confirm(`Remove ${m.employeeId?.firstName}'s access to the Admin inventory?`)) return;
        const res = await api.mutate("delete", `access/admin-managers/${m.employeeId?._id}`, {}, { success: "Access removed" });
        if (res) load();
    };

    return (
        <InventoryShell title="Access" subtitle="Who can manage each inventory.">
            {!isSuperDeveloper(user) ? (
                <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Only the Super Developer can change inventory access.</CardContent></Card>
            ) : (
                <div className="grid gap-5 lg:grid-cols-3">
                    <Card className="lg:col-span-2">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2"><Building2 className="h-4 w-4" /> Admin inventory managers</CardTitle>
                            <p className="text-xs text-muted-foreground">Office assets, furniture, access cards and consumables. They can&apos;t see IT assets or software licenses.</p>
                        </CardHeader>
                        <CardContent className="p-0">
                            {members === null ? <div className="p-5"><Skeleton className="h-24 w-full" /></div> : !members.length ? (
                                <p className="px-6 pb-6 text-sm text-muted-foreground">No one yet — only you manage the Admin inventory.</p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {members.map((m) => (
                                        <li key={m._id} className="flex items-center gap-3 px-6 py-3">
                                            <span className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold text-white" style={{ background: m.employeeId?.color || "#64748b" }}>
                                                {m.employeeId?.firstName?.[0]}{m.employeeId?.lastName?.[0]}
                                            </span>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">{m.employeeId ? `${m.employeeId.firstName} ${m.employeeId.lastName}` : "Deleted user"}</p>
                                                <p className="text-xs text-muted-foreground truncate">{[m.employeeId?.designation, m.employeeId?.email].filter(Boolean).join(" · ")}</p>
                                            </div>
                                            <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-red-600" onClick={() => remove(m)} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                    <div className="space-y-4">
                        <Card>
                            <CardContent className="p-5 space-y-3">
                                <p className="text-sm font-semibold text-foreground flex items-center gap-2"><UserPlus className="h-4 w-4" /> Add managers</p>
                                <EmployeeCombobox multiple value={adding} onChange={setAdding} exclude={(members || []).map((m) => m.employeeId?._id)} />
                                <Button className="w-full" disabled={!adding.length} onClick={add}>Grant Admin inventory access</Button>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-5 text-sm space-y-1.5">
                                <p className="font-semibold text-foreground flex items-center gap-2"><Monitor className="h-4 w-4" /> IT inventory</p>
                                <p className="text-muted-foreground">IT assets and software licenses stay with the Super Developer account only.</p>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            )}
        </InventoryShell>
    );
}

export default isAuth(InventoryAccessPage);
