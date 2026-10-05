"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { LayoutDashboard, Boxes, KeyRound, Users, Clock, Tags, ShoppingBasket, Inbox, ShieldCheck, Monitor, Building2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/lib/utils";
import { useInventoryDomain, setInventoryDomain } from "./useInventoryApi";

const TABS = [
    { href: "/super-admin/inventory", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/super-admin/inventory/assets", label: "Assets", icon: Boxes },
    { href: "/super-admin/inventory/consumables", label: "Consumables", icon: ShoppingBasket },
    { href: "/super-admin/inventory/requests", label: "Requests", icon: Inbox },
    { href: "/super-admin/inventory/licenses", label: "Licenses", icon: KeyRound, itOnly: true },
    { href: "/super-admin/inventory/people", label: "People", icon: Users },
    { href: "/super-admin/inventory/pending", label: "Pending", icon: Clock },
    { href: "/super-admin/inventory/categories", label: "Categories", icon: Tags },
    { href: "/super-admin/inventory/access", label: "Access", icon: ShieldCheck, superDevOnly: true },
];

// One access lookup per page load (scope rarely changes).
let accessPromise = null;
function loadAccess(token) {
    if (!accessPromise) {
        accessPromise = GetCall("inventory/my/access", null, token, { silent: true })
            .then((r) => r?.data || { scope: [] })
            .catch(() => { accessPromise = null; return { scope: [] }; });
    }
    return accessPromise;
}

/**
 * Frame shared by every Inventory screen: IT / Admin switch, tabs and the
 * access guard. Super Developer sees both domains; Admin inventory managers
 * see Admin only. The backend enforces the same scopes.
 */
export default function InventoryShell({ title, subtitle, actions, children, hideTabs = false }) {
    const user = useSelector((s) => s.user?.user);
    const pathname = usePathname();
    const router = useRouter();
    const domain = useInventoryDomain();
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const [scope, setScope] = useState(null);

    useEffect(() => {
        if (!user?.token) return;
        loadAccess(user.token).then((a) => setScope(a.scope || []));
    }, [user?.token]);

    // Keep the active domain inside the caller's scope (e.g. an admin manager landing on ?domain=it).
    const active = scope && (scope.includes(domain) ? domain : scope[0]);
    useEffect(() => {
        if (scope?.length && active && active !== domain) setInventoryDomain(active);
    }, [scope, active, domain]);

    const switchDomain = (d) => {
        if (d === active) return;
        setInventoryDomain(d);
        const q = new URLSearchParams(window.location.search);
        q.set("domain", d);
        // Licenses are IT-only — leave that tab when switching to Admin.
        const path = d === "admin" && pathname?.startsWith("/super-admin/inventory/licenses") ? "/super-admin/inventory" : pathname;
        router.replace(`${path}?${q.toString()}`, { scroll: false });
    };

    if (scope === null) {
        return <div className="p-4 md:p-6 space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-96 w-full" /></div>;
    }
    if (!scope.length) {
        return (
            <div className="p-6">
                <Card>
                    <CardContent className="py-12 text-center">
                        <div className="text-4xl mb-3">🔒</div>
                        <h2 className="text-lg font-semibold text-foreground">Inventory access required</h2>
                        <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                            Inventory is managed by the Super Developer and the admin team. You can see what&apos;s issued to you — and request items — under <b>My Assets</b>.
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    const isSuperDev = scope.includes("it");
    const tabs = TABS.filter((t) => (!t.itOnly || active === "it") && (!t.superDevOnly || isSuperDev));

    return (
        <div className="p-4 md:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
                <div className="flex items-end gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: accent }}>
                            {active === "admin" ? "Admin inventory" : "IT inventory"}
                        </p>
                        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
                        {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {scope.length > 1 && (
                        <div className="inline-flex rounded-xl border border-border bg-card p-1" role="tablist" aria-label="Inventory">
                            {[{ v: "it", label: "IT", icon: Monitor }, { v: "admin", label: "Admin", icon: Building2 }].map((d) => {
                                const on = active === d.v;
                                return (
                                    <button
                                        key={d.v}
                                        role="tab"
                                        aria-selected={on}
                                        onClick={() => switchDomain(d.v)}
                                        className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors", on ? "text-white shadow" : "text-muted-foreground hover:text-foreground")}
                                        style={on ? { background: accent } : undefined}
                                    >
                                        <d.icon className="h-4 w-4" /> {d.label}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {actions}
                </div>
            </div>

            {!hideTabs && (
                <nav className="flex gap-1 overflow-x-auto border-b border-border -mx-1 px-1">
                    {tabs.map((t) => {
                        const on = t.exact ? pathname === t.href : pathname?.startsWith(t.href);
                        const Icon = t.icon;
                        return (
                            <Link
                                key={t.href}
                                href={`${t.href}?domain=${active}`}
                                className={cn(
                                    "flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors",
                                    on ? "" : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                                )}
                                style={on ? { borderColor: accent, color: accent } : undefined}
                            >
                                <Icon className="h-4 w-4" />
                                {t.label}
                            </Link>
                        );
                    })}
                </nav>
            )}

            {children}
        </div>
    );
}
