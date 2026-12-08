"use client";
/**
 * Left navigation of the Feedback & Ideas hub, with live counts:
 *   Needs response (managers) · My posts · Following · All — then by Status and by Topic.
 * One selection per group: scope (inbox/mine/following/all), status, topic. Clicking the active item clears it.
 */
import React from "react";
import { Inbox, UserRound, Bell, LayoutList, Settings2 } from "lucide-react";
import Link from "next/link";
import { STATUSES, STATUS_STYLE } from "../feedbackConstants";

function Item({ active, onClick, icon: Icon, dot, label, count, tone, title }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            className={`group flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                active ? "bg-primary/10 text-primary font-semibold" : "text-foreground/80 hover:bg-muted"
            }`}
        >
            {Icon ? <Icon className="h-4 w-4 shrink-0" /> : <span className={`h-2 w-2 shrink-0 rounded-full ${dot || ""}`} style={tone ? { background: tone } : undefined} />}
            <span className="flex-1 truncate">{label}</span>
            {count !== undefined && count !== null && (
                <span className={`min-w-[22px] rounded-full px-1.5 text-center text-[11px] tabular-nums ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                    {count}
                </span>
            )}
        </button>
    );
}

export default function ForumRail({ counts, scope, onScope, status, onStatus, topic, onTopic, topics, isManager, canEditTopics }) {
    const c = counts || {};
    return (
        <nav className="space-y-4 text-sm" aria-label="Feedback navigation">
            <div className="space-y-0.5">
                {isManager && (
                    <button
                        type="button"
                        onClick={() => onScope(scope === "inbox" ? "all" : "inbox")}
                        title="No reply from anyone but the author after 2 working days"
                        className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                            scope === "inbox" ? "bg-amber-100 text-amber-800 font-semibold dark:bg-amber-900/30 dark:text-amber-300" : "text-foreground/80 hover:bg-muted"
                        }`}
                    >
                        <Inbox className="h-4 w-4 shrink-0" />
                        <span className="flex-1 truncate">Needs response</span>
                        <span className={`min-w-[22px] rounded-full px-1.5 text-center text-[11px] font-bold tabular-nums ${c.inbox ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground"}`}>
                            {c.inbox ?? "–"}
                        </span>
                    </button>
                )}
                <Item active={scope === "all"} onClick={() => onScope("all")} icon={LayoutList} label="All posts" count={c.all} />
                <Item active={scope === "mine"} onClick={() => onScope(scope === "mine" ? "all" : "mine")} icon={UserRound} label="My posts" count={c.mine} />
                <Item active={scope === "following"} onClick={() => onScope(scope === "following" ? "all" : "following")} icon={Bell} label="Following" count={c.following} />
            </div>

            <div>
                <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Status</p>
                <div className="space-y-0.5">
                    <Item active={status === "open"} onClick={() => onStatus(status === "open" ? "all" : "open")} dot="bg-primary" label="Open (not done)"
                        count={STATUSES.filter((s) => s !== "Done" && s !== "Declined").reduce((n, s) => n + (c.byStatus?.[s] || 0), 0)} />
                    {STATUSES.map((s) => (
                        <Item key={s} active={status === s} onClick={() => onStatus(status === s ? "all" : s)} dot={STATUS_STYLE[s]?.dot} label={s} count={c.byStatus?.[s] || 0} />
                    ))}
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between px-2.5 pb-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Topics</p>
                    {canEditTopics && (
                        <Link href="/super-admin/settings/feedback-topics" className="text-muted-foreground hover:text-primary" title="Edit topics">
                            <Settings2 className="h-3.5 w-3.5" />
                        </Link>
                    )}
                </div>
                <div className="space-y-0.5">
                    {(topics || []).map((t) => (
                        <Item key={t.name} active={topic === t.name} onClick={() => onTopic(topic === t.name ? "all" : t.name)} tone={t.color} label={t.name} count={c.byTopic?.[t.name] || 0} />
                    ))}
                </div>
            </div>
        </nav>
    );
}
