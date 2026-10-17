"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FileText, ShieldCheck, Lock, ClipboardList, Route, Inbox, BarChart3 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccent, useSurveyMe } from "./surveyUi";

const TABS = [
    { href: "/survey", label: "Surveys", icon: LayoutDashboard, match: (p) => p === "/survey" || /^\/survey\/(new|[0-9a-f]{24})/.test(p) },
    { href: "/survey/results", label: "Results", icon: BarChart3, match: (p) => p.startsWith("/survey/results") },
    { href: "/survey/templates", label: "Forms", icon: FileText, match: (p) => p.startsWith("/survey/templates") },
    { href: "/survey/routing", label: "Form routing", icon: Route, match: (p) => p.startsWith("/survey/routing") },
    { href: "/survey/admin", label: "Submissions", icon: Inbox, superDev: true, match: (p) => p.startsWith("/survey/admin") },
    { href: "/survey/access", label: "Access", icon: ShieldCheck, superDev: true, match: (p) => p.startsWith("/survey/access") },
];

/** Frame for 360° Survey management: access guard + header + tabs. */
export default function SurveyShell({ title, subtitle, actions, children, superDevOnly = false }) {
    const pathname = usePathname() || "";
    const { accent } = useAccent();
    const { data } = useSurveyMe();

    if (!data) return <div className="p-6 space-y-4"><Skeleton className="h-16 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>;
    const allowed = superDevOnly ? data.isSuperDeveloper : data.isManager;
    if (!allowed) {
        return (
            <div className="p-6">
                <div className="max-w-lg mx-auto rounded-3xl border bg-card py-14 px-6 text-center">
                    <Lock className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                    <h2 className="text-lg font-semibold text-foreground">{superDevOnly ? "Super Developer only" : "360° Survey management"}</h2>
                    <p className="text-sm text-muted-foreground mt-2">
                        {superDevOnly ? "Only the Super Developer can open this page." : "Ask the Super Developer for access to create and launch surveys."}
                    </p>
                    <Link href="/survey/my" className="inline-flex items-center gap-1.5 mt-4 text-sm font-medium hover:underline" style={{ color: accent }}><ClipboardList className="h-4 w-4" /> Go to my surveys</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="p-3 md:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>360° Survey</p>
                    <h1 className="text-2xl font-bold text-foreground">{title}</h1>
                    {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
            <nav className="flex gap-1 overflow-x-auto border-b border-border">
                {TABS.filter((t) => !t.superDev || data.isSuperDeveloper).map((t) => {
                    const active = t.match(pathname);
                    return (
                        <Link key={t.href} href={t.href}
                            className={`flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${active ? "" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                            style={active ? { borderColor: accent, color: accent } : undefined}>
                            <t.icon className="h-4 w-4" /> {t.label}
                        </Link>
                    );
                })}
            </nav>
            {children}
        </div>
    );
}
