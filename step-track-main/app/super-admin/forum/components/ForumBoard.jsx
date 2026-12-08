"use client";
/** Board view: one column per status. Admin / Super drag cards between columns to change the status. */
import React, { useMemo, useState } from "react";
import { Loader2, MessageSquare, Wrench } from "lucide-react";
import { STATUSES, STATUS_STYLE, TYPE_STYLE, statusOf, topicOf, subTopicOf } from "../feedbackConstants";
import { VoteButton } from "./ForumPostList";

export default function ForumBoard({ posts, loading, canDrag, onStatus, onSelect, onVote, total }) {
    const [dragId, setDragId] = useState(null);
    const [over, setOver] = useState(null);
    const cols = useMemo(() => {
        const m = Object.fromEntries(STATUSES.map((s) => [s, []]));
        for (const p of posts) (m[statusOf(p)] || m.New).push(p);
        for (const s of STATUSES) m[s].sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0));
        return m;
    }, [posts]);

    if (loading) {
        return <div className="flex items-center justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
    }

    const drop = (status) => {
        const p = posts.find((x) => x._id === dragId);
        setDragId(null);
        setOver(null);
        if (p && statusOf(p) !== status) onStatus(p._id, status);
    };

    return (
        <div className="space-y-2">
            {total > posts.length && (
                <p className="text-[11px] text-muted-foreground">Showing the {posts.length} most relevant of {total} posts — narrow the filters to see the rest.</p>
            )}
            <div className="flex gap-3 overflow-x-auto pb-2">
                {STATUSES.map((s) => (
                    <div
                        key={s}
                        onDragOver={(e) => { if (canDrag && dragId) { e.preventDefault(); setOver(s); } }}
                        onDragLeave={() => setOver((o) => (o === s ? null : o))}
                        onDrop={(e) => { e.preventDefault(); if (canDrag) drop(s); }}
                        className={`w-72 shrink-0 rounded-xl border-t-4 ${STATUS_STYLE[s].col} bg-muted/30 p-2 transition-colors ${over === s ? "ring-2 ring-primary/50 bg-primary/5" : ""}`}
                    >
                        <div className="flex items-center justify-between px-1 pb-2">
                            <span className="text-xs font-bold">{s}</span>
                            <span className="text-[11px] text-muted-foreground">{cols[s].length}</span>
                        </div>
                        <div className="space-y-2 max-h-[calc(100vh-330px)] overflow-y-auto pr-0.5">
                            {cols[s].map((p) => (
                                <div
                                    key={p._id}
                                    draggable={canDrag}
                                    onDragStart={(e) => { setDragId(p._id); e.dataTransfer.effectAllowed = "move"; }}
                                    onDragEnd={() => { setDragId(null); setOver(null); }}
                                    onClick={() => onSelect(p)}
                                    className={`rounded-lg border bg-white dark:bg-gray-900 p-2 shadow-sm hover:shadow cursor-pointer flex gap-2 ${dragId === p._id ? "opacity-50" : ""} ${canDrag ? "active:cursor-grabbing" : ""}`}
                                >
                                    <VoteButton post={p} onVote={onVote} />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold line-clamp-2">{p.title || "Untitled"}</p>
                                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                                            <span className={`rounded border px-1 text-[9px] ${TYPE_STYLE[p.category] || TYPE_STYLE.General}`}>{p.category === "Bug Report" ? "Bug" : p.category}</span>
                                            <span className="rounded bg-muted px-1 text-[9px]">{subTopicOf(p) || topicOf(p)}</span>
                                            {p.linkedTaskId && <Wrench className="w-3 h-3 text-emerald-600" />}
                                            <span className="ml-auto flex items-center gap-0.5 text-[10px] text-muted-foreground"><MessageSquare className="w-3 h-3" />{p.replyCount || 0}</span>
                                        </div>
                                        {p.ownerName && <p className="text-[10px] text-muted-foreground mt-0.5 truncate">Owner: {p.ownerName}</p>}
                                    </div>
                                </div>
                            ))}
                            {!cols[s].length && <p className="text-[11px] text-muted-foreground text-center py-6">{canDrag ? "Drop here" : "—"}</p>}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
