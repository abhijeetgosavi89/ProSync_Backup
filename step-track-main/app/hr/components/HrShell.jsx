"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { LayoutDashboard, Users, CalendarClock, ClipboardList, ShieldCheck, FolderLock, Network, FileSignature, BadgeCheck, DoorOpen, ScrollText, Settings } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";
import HrGuard, { isSuperDeveloper } from "./HrGuard";

const TABS = [
    { href: "/hr", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/hr/records", label: "Employee records", icon: Users },
    { href: "/hr/shifts", label: "Shifts & roster", icon: CalendarClock },
    { href: "/hr/onboarding", label: "Onboarding", icon: ClipboardList },
    { href: "/hr/documents", label: "Documents", icon: FolderLock },
    { href: "/hr/org-chart", label: "Org chart", icon: Network },
    { href: "/hr/probation", label: "Probation", icon: BadgeCheck },
    { href: "/hr/exits", label: "Exits", icon: DoorOpen },
    { href: "/hr/letters", label: "Letters", icon: FileSignature },
    { href: "/hr/policies", label: "Policies", icon: ScrollText },
    { href: "/hr/settings", label: "Settings", icon: Settings },
    { href: "/hr/access", label: "HR access", icon: ShieldCheck, superDev: true },
];

/** Shared frame for HR screens: guard, title, and a scheme-coloured tab bar. */
export default function HrShell({ title, subtitle, actions, children }) {
    const pathname = usePathname();
    const user = useSelector((s) => s.user?.user);
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;

    return (
        <HrGuard>
            <div className="p-3 md:p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: accent }}>HR</p>
                        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
                        {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
                    </div>
                    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                </div>
                <nav className="flex gap-1 overflow-x-auto border-b border-border">
                    {TABS.filter((t) => !t.superDev || isSuperDeveloper(user)).map((t) => {
                        const active = t.exact ? pathname === t.href : pathname?.startsWith(t.href);
                        return (
                            <Link
                                key={t.href}
                                href={t.href}
                                className={`flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${active ? "" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                                style={active ? { borderColor: accent, color: accent } : undefined}
                            >
                                <t.icon className="h-4 w-4" /> {t.label}
                            </Link>
                        );
                    })}
                </nav>
                {children}
            </div>
        </HrGuard>
    );
}

export function useAccentColors() {
    const { currentColors } = useTheme();
    const p = currentColors?.primary || "217 91% 60%";
    return { accent: `hsl(${p})`, soft: `hsl(${p} / 0.12)`, gradient: currentColors?.gradient || "from-blue-500 to-cyan-500" };
}
