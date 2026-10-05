"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";
import { Users, UserPlus, ClipboardCheck, Cake, Trophy, Hourglass, AlertCircle, Send, CalendarCheck, ArrowRight, Rocket } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import HrShell, { useAccentColors } from "./components/HrShell";

const FUNNEL = [
    { key: "submitted", label: "Completed", color: "#10b981" },
    { key: "draft", label: "In progress", color: "#f59e0b" },
    { key: "not_started", label: "Invited", color: "#ef4444" },
    { key: "not_initiated", label: "Not initiated", color: "#cbd5e1" },
    { key: "exempt", label: "Exempt", color: "#94a3b8" },
];
const ATT = [
    { key: "present", label: "Present", color: "#10b981" },
    { key: "late", label: "Late", color: "#f59e0b" },
    { key: "half_day", label: "Half day", color: "#f97316" },
    { key: "leave", label: "On leave", color: "#0ea5e9" },
    { key: "absent", label: "Absent", color: "#ef4444" },
];

export default function HrDashboardPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft, gradient } = useAccentColors();
    const [data, setData] = useState(null);
    const [nudging, setNudging] = useState(false);

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("hr/dashboard", null, user.token, { suppressErrorToast: true });
            setData(res?.data?.dashboard || null);
        } catch (err) {
            toastApiError(err, "Couldn't load HR dashboard");
            setData(false);
        }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const nudgeAll = async () => {
        setNudging(true);
        try {
            const dir = await GetCall("hr/employees", null, user.token, { suppressErrorToast: true });
            // Only people whose onboarding was initiated and is still open.
            const ids = (dir?.data?.employees || []).filter((e) => ["not_started", "draft"].includes(e.onboardingStatus)).map((e) => e.employee._id);
            const res = await PostCall("hr/nudge", { employeeIds: ids }, user.token, { suppressErrorToast: true });
            addToast({ title: res?.data?.message || "Reminders sent", color: "success" });
        } catch (err) { toastApiError(err, "Couldn't send reminders"); } finally { setNudging(false); }
    };

    const pending = data ? (data.funnel.not_started || 0) + (data.funnel.draft || 0) : 0;
    const attTotal = data ? ATT.reduce((s, a) => s + (data.attendanceToday[a.key] || 0), 0) : 0;

    return (
        <HrShell title="HR dashboard" subtitle="People, onboarding and today's attendance at a glance.">
            {data === null ? (
                <div className="grid gap-4 md:grid-cols-4">{[...Array(8)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
            ) : data === false ? (
                <p className="text-sm text-muted-foreground">Couldn&apos;t load the dashboard.</p>
            ) : (
                <div className="space-y-5">
                    <div className={`rounded-3xl bg-gradient-to-r ${gradient} p-6 text-white relative overflow-hidden`}>
                        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
                        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                            <div>
                                <p className="text-sm !text-white/90">Profile completeness across the company</p>
                                <p className="text-4xl font-bold mt-1 !text-white">{data.avgCompletion}%</p>
                                <p className="text-sm !text-white/90 mt-1">
                                    {pending ? `${pending} employee(s) still need to finish onboarding` : data.funnel.not_initiated ? "Nobody invited is pending" : "Everyone has completed onboarding 🎉"}
                                    {data.funnel.not_initiated ? ` · ${data.funnel.not_initiated} not initiated yet` : ""}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {data.funnel.not_initiated > 0 && (
                                    <Button asChild className="bg-white/95 hover:bg-white text-slate-900">
                                        <Link href="/hr/onboarding"><Rocket className="h-4 w-4 mr-1.5" /> Initiate onboarding</Link>
                                    </Button>
                                )}
                                {pending > 0 && (
                                    <Button onClick={nudgeAll} disabled={nudging} className="bg-white/20 hover:bg-white/30 text-white ring-1 ring-white/40">
                                        <Send className="h-4 w-4 mr-1.5" /> {nudging ? "Sending…" : `Nudge ${pending} employee(s)`}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                        <Kpi icon={Users} label="Headcount" value={data.headcount} href="/hr/records" soft={soft} accent={accent} />
                        <Kpi icon={UserPlus} label="Joined this month" value={data.joinersThisMonth} soft={soft} accent={accent} />
                        <Kpi icon={ClipboardCheck} label="Onboarding complete" value={`${data.funnel.submitted || 0}/${data.headcount - (data.funnel.exempt || 0)}`} href="/hr/onboarding" soft={soft} accent={accent} />
                        <Kpi icon={Hourglass} label="Probation ending ≤ 30d" value={data.probation.length} soft={soft} accent={accent} />
                    </div>

                    <div className="grid gap-4 lg:grid-cols-3">
                        <Panel title="Onboarding funnel" action={<Link href="/hr/onboarding" className="text-xs font-medium" style={{ color: accent }}>Tracker →</Link>}>
                            <div className="h-44">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        {(() => {
                                            const slices = FUNNEL.map((f) => ({ ...f, value: data.funnel[f.key] || 0 })).filter((f) => f.value);
                                            return (
                                                <Pie data={slices} dataKey="value" nameKey="label" innerRadius={48} outerRadius={72} paddingAngle={2} stroke="none">
                                                    {slices.map((f) => <Cell key={f.key} fill={f.color} />)}
                                                </Pie>
                                            );
                                        })()}
                                        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <Legend items={FUNNEL.map((f) => ({ ...f, value: data.funnel[f.key] || 0 }))} />
                        </Panel>

                        <Panel title="Today's attendance" action={<Link href="/super-admin/attendance" className="text-xs font-medium" style={{ color: accent }}>Open →</Link>}>
                            {!attTotal ? <p className="text-sm text-muted-foreground py-10 text-center">No attendance recorded yet today.</p> : (
                                <>
                                    <div className="flex h-3 rounded-full overflow-hidden bg-muted my-4">
                                        {ATT.map((a) => <div key={a.key} style={{ width: `${((data.attendanceToday[a.key] || 0) / attTotal) * 100}%`, background: a.color }} />)}
                                    </div>
                                    <Legend items={ATT.map((a) => ({ ...a, value: data.attendanceToday[a.key] || 0 }))} />
                                </>
                            )}
                        </Panel>

                        <Panel title="Missing mandatory data">
                            {!data.missingByField.length ? <p className="text-sm text-muted-foreground py-10 text-center">Nothing missing 🎉</p> : (
                                <ul className="space-y-2.5">
                                    {data.missingByField.map((m) => (
                                        <li key={m.label}>
                                            <div className="flex justify-between text-sm"><span className="text-foreground flex items-center gap-1.5"><AlertCircle className="h-3.5 w-3.5 text-amber-500" />{m.label}</span><span className="text-muted-foreground">{m.count}</span></div>
                                            <div className="h-1.5 rounded-full bg-muted mt-1 overflow-hidden"><div className="h-full rounded-full bg-amber-500" style={{ width: `${(m.count / data.headcount) * 100}%` }} /></div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>

                    <div className="grid gap-4 lg:grid-cols-3">
                        <PeopleList title="Upcoming birthdays" icon={Cake} items={data.birthdays} render={(b) => `${new Date(b.next).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${b.inDays === 0 ? "today 🎂" : `in ${b.inDays}d`}`} />
                        <PeopleList title="Work anniversaries" icon={Trophy} items={data.anniversaries} render={(a) => `${a.years} yr${a.years > 1 ? "s" : ""} · ${a.inDays === 0 ? "today" : `in ${a.inDays}d`}`} />
                        <PeopleList title="Probation ending" icon={CalendarCheck} items={data.probation} render={(p) => `${new Date(p.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${p.inDays}d left`} empty="No confirmations due in 30 days." />
                    </div>

                    <div className="grid gap-4 lg:grid-cols-2">
                        <Panel title="Headcount by department">
                            <div style={{ height: Math.max(160, data.byDepartment.length * 30) }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={data.byDepartment} layout="vertical" margin={{ left: 10, right: 16 }}>
                                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
                                        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                                        <Bar dataKey="count" fill={accent} radius={[0, 6, 6, 0]} barSize={16} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </Panel>
                        <Panel title="Employees by shift" action={<Link href="/hr/shifts" className="text-xs font-medium" style={{ color: accent }}>Roster →</Link>}>
                            <ul className="space-y-2.5">
                                {data.byShift.map((s) => (
                                    <li key={s.name} className="flex items-center gap-3">
                                        <span className="h-3 w-3 rounded" style={{ background: s.color || accent }} />
                                        <span className="flex-1 text-sm text-foreground">{s.name}</span>
                                        <span className="text-sm font-semibold text-foreground">{s.count}</span>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    </div>
                </div>
            )}
        </HrShell>
    );
}

function Kpi({ icon: Icon, label, value, href, soft, accent }) {
    const body = (
        <div className={`h-full rounded-2xl border border-border bg-card p-4 ${href ? "hover:shadow-md hover:-translate-y-0.5 transition-all" : ""}`}>
            <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <span className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: soft, color: accent }}><Icon className="h-4 w-4" /></span>
            </div>
            <p className="text-2xl font-bold text-foreground mt-1">{value}</p>
        </div>
    );
    return href ? <Link href={href}>{body}</Link> : body;
}

function Panel({ title, action, children }) {
    return (
        <section className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                {action}
            </div>
            {children}
        </section>
    );
}

function Legend({ items }) {
    return (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
            {items.map((i) => (
                <div key={i.key} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><span className="h-2 w-2 rounded-full" style={{ background: i.color }} />{i.label}</span>
                    <span className="font-semibold text-foreground">{i.value}</span>
                </div>
            ))}
        </div>
    );
}

function PeopleList({ title, icon: Icon, items, render, empty = "Nothing in the next 30 days." }) {
    return (
        <Panel title={<span className="flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground" />{title}</span>}>
            {!items.length ? <p className="text-sm text-muted-foreground py-6 text-center">{empty}</p> : (
                <ul className="divide-y divide-border">
                    {items.map((x) => (
                        <li key={x.employee._id}>
                            <Link href={`/hr/employee/${x.employee._id}`} className="flex items-center gap-3 py-2 group">
                                <span className="h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0" style={{ background: x.employee.color || "#64748b" }}>
                                    {x.employee.initials || x.employee.firstName?.[0]}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-medium text-foreground truncate group-hover:underline">{x.employee.firstName} {x.employee.lastName}</span>
                                    <span className="block text-xs text-muted-foreground">{render(x)}</span>
                                </span>
                                <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100" />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}
