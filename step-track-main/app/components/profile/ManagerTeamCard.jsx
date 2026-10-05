"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Network, ArrowUpRight, UsersRound } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { Card, PersonDot, nameOf } from "./ui";

// The org chart is the same for every profile you open — fetch it once per minute.
let cache = { at: 0, promise: null };
function loadOrgChart(token) {
    if (!cache.promise || Date.now() - cache.at > 60_000) {
        cache = {
            at: Date.now(),
            promise: GetCall("hr/org-chart", null, token, { suppressErrorToast: true, silent: true })
                .then((r) => r?.data?.people || [])
                .catch(() => { cache.promise = null; return null; }),
        };
    }
    return cache.promise;
}

/** Reports-to, direct reports and teammates (public fields from the org chart). */
export default function ManagerTeamCard({ employeeId, viewer, isHr, accent, className = "" }) {
    const [people, setPeople] = useState(null);

    useEffect(() => {
        if (!viewer?.token) return;
        let live = true;
        loadOrgChart(viewer.token).then((p) => { if (live) setPeople(p); });
        return () => { live = false; };
    }, [viewer?.token]);

    const { me, manager, reports, peers } = useMemo(() => {
        const list = people || [];
        const me = list.find((p) => String(p._id) === String(employeeId));
        const manager = me?.managerId ? list.find((p) => String(p._id) === me.managerId) : null;
        return {
            me,
            manager,
            reports: list.filter((p) => p.managerId === String(employeeId)),
            peers: manager ? list.filter((p) => p.managerId === String(manager._id) && String(p._id) !== String(employeeId)) : [],
        };
    }, [people, employeeId]);

    if (!people || !me || (!manager && !reports.length)) return null;

    const profileHref = (p) => (isHr ? `/hr/employee/${p._id}` : null);
    const orgHref = isHr ? "/hr/org-chart" : "/org-chart";

    return (
        <Card title="Manager & team" icon={UsersRound} interactive className={className}
            action={<Link href={orgHref} className="inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: accent }}><Network className="h-3.5 w-3.5" /> Org chart</Link>}>
            {manager && (
                <PersonLink person={manager} href={profileHref(manager)} caption="Reports to" />
            )}
            {reports.length > 0 && <Stack title={`Direct reports · ${reports.length}`} people={reports} href={profileHref} />}
            {peers.length > 0 && <Stack title={`Teammates · ${peers.length}`} people={peers} href={profileHref} />}
        </Card>
    );
}

function PersonLink({ person, href, caption }) {
    const inner = (
        <>
            <PersonDot person={person} size={10} />
            <span className="min-w-0 flex-1">
                <span className="block text-[11px] text-muted-foreground">{caption}</span>
                <span className="block text-sm font-semibold text-foreground truncate">{nameOf(person)}</span>
                <span className="block text-xs text-muted-foreground truncate">{person.designation || person.department || "—"}</span>
            </span>
            {href && <ArrowUpRight className="h-4 w-4 text-muted-foreground" />}
        </>
    );
    return href
        ? <Link href={href} className="flex items-center gap-3 rounded-xl p-2 -mx-2 hover:bg-muted/60 transition-colors">{inner}</Link>
        : <div className="flex items-center gap-3 p-2 -mx-2">{inner}</div>;
}

function Stack({ title, people, href }) {
    const shown = people.slice(0, 7);
    return (
        <div className="mt-3 pt-3 border-t border-border">
            <p className="text-[11px] text-muted-foreground mb-2">{title}</p>
            <div className="flex items-center -space-x-2">
                {shown.map((p) => {
                    const h = href(p);
                    const dot = <PersonDot key={p._id} person={p} size={8} ring />;
                    return h ? <Link key={p._id} href={h} className="transition-transform hover:-translate-y-0.5 hover:z-10">{dot}</Link> : <span key={p._id}>{dot}</span>;
                })}
                {people.length > shown.length && (
                    <span className="h-8 w-8 rounded-full ring-2 ring-card bg-muted text-[11px] font-semibold text-muted-foreground flex items-center justify-center">+{people.length - shown.length}</span>
                )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground truncate">{shown.slice(0, 3).map(nameOf).join(", ")}{people.length > 3 ? "…" : ""}</p>
        </div>
    );
}
