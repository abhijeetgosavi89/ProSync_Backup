"use client";

import { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GetCall, PostCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";
import DashboardCard from "./components/DashboardCard";
import AskCard from "./components/AskCard";
import {
    Sparkles, MessageSquare, Gauge, TrendingUp, AlertTriangle,
    Users, BarChart3, ExternalLink,
} from "lucide-react";
import Link from "next/link";

/**
 * AI Dashboard — Super admins only.
 *
 * Every card fetches independently and renders its own failure. Nothing here
 * runs on a schedule: cards load on mount and otherwise only when refreshed,
 * because each one spends from a shared daily request budget.
 */

/** Shared fetch hook with per-card error text. Cards never share state. */
const useCardData = (fetcher, deps = []) => {
    const [state, setState] = useState({ data: null, loading: true, error: null });

    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true, error: null }));
        try {
            const data = await fetcher();
            setState({ data, loading: false, error: null });
        } catch (error) {
            setState({
                data: null,
                loading: false,
                error:
                    error?.response?.data?.message ||
                    error?.message ||
                    "This card could not load. Other cards are unaffected.",
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    useEffect(() => {
        load();
    }, [load]);

    return { ...state, reload: load };
};

function AIDashboardPage() {
    const user = useSelector((state) => state.user.user);
    const token = user?.token;

    // ── Usage & budget ──────────────────────────────────────────────────
    // Axios wraps the body in `res.data`, and the controller wraps the summary
    // in `{ success, data }` — so the payload itself is `res.data.data`.
    const usage = useCardData(
        async () => {
            const res = await GetCall("ai-bot/usage", null, token);
            return res?.data?.data || null;
        },
        [token]
    );

    // ── Workload snapshot (no model call — plain aggregation) ───────────
    const workload = useCardData(
        async () => {
            const res = await GetCall("api/ai/workload-summary", null, token);
            return res?.data?.data || null;
        },
        [token]
    );

    // ── Narrative summaries. These DO spend budget, so they are manual. ──
    const [narrative, setNarrative] = useState({ data: null, loading: false, error: null });
    const [standup, setStandup] = useState({ data: null, loading: false, error: null });

    const runNarrative = async (prompt, setter) => {
        setter({ data: null, loading: true, error: null });
        try {
            // Narrative cards run a tool loop; the 30s CRUD default is far too short.
            const res = await PostCall("api/ai/chat", { query: prompt }, token, { timeout: 90000 });
            const payload = res?.data;
            if (payload?.quotaBlocked) {
                setter({ data: null, loading: false, error: payload.answer });
                return;
            }
            setter({
                data: {
                    text: payload?.answer || payload?.message,
                    tools: payload?.toolsUsed || [],
                    model: payload?.modelUsed,
                },
                loading: false,
                error: null,
            });
        } catch (error) {
            setter({
                data: null,
                loading: false,
                error: error?.response?.data?.message || error?.message || "Generation failed.",
            });
        }
    };

    const org = usage.data?.org;
    const orgPercent = org?.percentUsed ?? 0;

    return (
        <div className="space-y-6 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-bold">
                        <Sparkles size={22} /> AI Dashboard
                    </h1>
                    <p className="text-muted-foreground">
                        Ask questions across the app&apos;s data. Every figure is read from the database — the
                        model narrates results, it never produces a number.
                    </p>
                </div>
                <Link href="/super-admin/ai-bot">
                    <Button variant="outline" size="sm">
                        Configure models & limits <ExternalLink size={14} className="ml-2" />
                    </Button>
                </Link>
            </div>

            {/* Budget warning sits above everything: nobody should discover the
                daily cap by hitting a wall mid-question. */}
            {org?.warn && (
                <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                    <span>
                        {org.used} of {org.limit} daily AI requests used ({orgPercent}%) — resets 00:00 IST.
                        Scheduled digests keep their reserved {org.digestReserve} requests regardless.
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Ask — the main surface, given the most room. */}
                <DashboardCard
                    title="Ask"
                    description="Natural-language questions over tasks, employees, worklogs, projects and leave."
                    icon={MessageSquare}
                    className="lg:col-span-2 lg:row-span-2"
                >
                    <AskCard token={token} />
                </DashboardCard>

                {/* Usage & budget */}
                <DashboardCard
                    title="Usage & budget"
                    description="Today, IST."
                    icon={Gauge}
                    loading={usage.loading}
                    error={usage.error}
                    onRefresh={usage.reload}
                >
                    {org ? (
                        <div className="space-y-4">
                            <div>
                                <div className="flex items-baseline justify-between">
                                    <span className="text-2xl font-semibold">{org.used ?? 0}</span>
                                    <span className="text-sm text-muted-foreground">of {org.limit ?? "?"}</span>
                                </div>
                                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={`h-full ${org.warn ? "bg-amber-500" : "bg-primary"}`}
                                        style={{ width: `${Math.min(orgPercent, 100)}%` }}
                                    />
                                </div>
                            </div>

                            <dl className="space-y-1.5 text-sm">
                                <div className="flex justify-between">
                                    <dt className="text-muted-foreground">Available to chat</dt>
                                    <dd>{Math.max((org.interactiveLimit ?? 0) - (org.used ?? 0), 0)}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-muted-foreground">Reserved for digests</dt>
                                    <dd>{org.digestReserve ?? "—"}</dd>
                                </div>
                                {(usage.data.byKind || []).map((kind) => (
                                    <div key={kind._id} className="flex justify-between">
                                        <dt className="text-muted-foreground capitalize">{kind._id || "other"}</dt>
                                        <dd>{kind.count}</dd>
                                    </div>
                                ))}
                            </dl>

                            {(usage.data.topUsers || []).length > 0 && (
                                <div className="space-y-1 border-t pt-3">
                                    <p className="text-xs font-medium text-muted-foreground">Top users today</p>
                                    {usage.data.topUsers.slice(0, 5).map((entry) => (
                                        <div key={String(entry._id)} className="flex justify-between text-sm">
                                            <span className="truncate pr-2">
                                                {entry.user
                                                    ? `${entry.user.firstName || ""} ${entry.user.lastName || ""}`.trim() ||
                                                      entry.user.email
                                                    : "Unknown"}
                                            </span>
                                            <span className="text-muted-foreground">
                                                {entry.count}
                                                {entry.overrides > 0 ? ` (${entry.overrides} override)` : ""}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">No usage recorded yet today.</p>
                    )}
                </DashboardCard>

                {/* Team workload — aggregation only, no model spend. */}
                <DashboardCard
                    title="Team workload"
                    description="Live aggregation — no AI request used."
                    icon={Users}
                    loading={workload.loading}
                    error={workload.error}
                    onRefresh={workload.reload}
                >
                    {/* The service returns capacity bands, not per-employee rows:
                        { overloaded, balanced, underutilized, onLeave }. */}
                    {workload.data ? (
                        <dl className="space-y-2">
                            {[
                                { key: "overloaded", label: "Overloaded (5+ active tasks)", tone: "text-destructive" },
                                { key: "balanced", label: "Balanced (2-4 tasks)", tone: "" },
                                { key: "underutilized", label: "Under-utilised (<2 tasks)", tone: "" },
                                { key: "onLeave", label: "On leave today", tone: "" },
                            ].map((band) => (
                                <div key={band.key} className="flex items-center justify-between text-sm">
                                    <dt className="text-muted-foreground">{band.label}</dt>
                                    <dd>
                                        <Badge variant="secondary" className={band.tone}>
                                            {workload.data[band.key] ?? 0}
                                        </Badge>
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    ) : (
                        <p className="text-sm text-muted-foreground">No workload data for the current period.</p>
                    )}
                </DashboardCard>

                {/* Weekly narrative — explicit run, because it costs a request. */}
                <DashboardCard
                    title="Weekly narrative"
                    description="A written summary of the last 7 days."
                    icon={TrendingUp}
                    loading={narrative.loading}
                    error={narrative.error}
                >
                    {narrative.data ? (
                        <div className="space-y-2">
                            <p className="whitespace-pre-wrap text-sm">{narrative.data.text}</p>
                            <p className="text-[11px] text-muted-foreground">
                                {narrative.data.tools.join(", ") || "no tools"} · {narrative.data.model}
                            </p>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    runNarrative(
                                        "Summarise the last 7 days: task completion, overdue work, and logged hours. Be specific and cite the figures.",
                                        setNarrative
                                    )
                                }
                            >
                                Regenerate
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <p className="text-sm text-muted-foreground">
                                Uses one AI request from the daily budget.
                            </p>
                            <Button
                                size="sm"
                                onClick={() =>
                                    runNarrative(
                                        "Summarise the last 7 days: task completion, overdue work, and logged hours. Be specific and cite the figures.",
                                        setNarrative
                                    )
                                }
                            >
                                Generate
                            </Button>
                        </div>
                    )}
                </DashboardCard>

                {/* Standup summary */}
                <DashboardCard
                    title="Standup summary"
                    description="What moved yesterday, and what is due today."
                    icon={BarChart3}
                    loading={standup.loading}
                    error={standup.error}
                >
                    {standup.data ? (
                        <div className="space-y-2">
                            <p className="whitespace-pre-wrap text-sm">{standup.data.text}</p>
                            <p className="text-[11px] text-muted-foreground">
                                {standup.data.tools.join(", ") || "no tools"} · {standup.data.model}
                            </p>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    runNarrative(
                                        "Give me a standup summary: tasks completed in the last 24 hours, tasks due today, and anything overdue. Group by assignee.",
                                        setStandup
                                    )
                                }
                            >
                                Regenerate
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <p className="text-sm text-muted-foreground">
                                Uses one AI request from the daily budget.
                            </p>
                            <Button
                                size="sm"
                                onClick={() =>
                                    runNarrative(
                                        "Give me a standup summary: tasks completed in the last 24 hours, tasks due today, and anything overdue. Group by assignee.",
                                        setStandup
                                    )
                                }
                            >
                                Generate
                            </Button>
                        </div>
                    )}
                </DashboardCard>
            </div>
        </div>
    );
}

// Super admins only. The dashboard reaches across every entity in the app, so
// the same guard applies here as on the backend routes it calls.
export default isAuth(AIDashboardPage, ["super", "super developer"]);
