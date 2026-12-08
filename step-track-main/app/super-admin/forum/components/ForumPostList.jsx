"use client";
import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    Search, MessageSquare, Eye, Pin, Paperclip, Image as ImageIcon, Video, Loader2, EyeOff, ChevronUp, UserRound, FolderKanban, Hourglass, Briefcase,
} from "lucide-react";
import { STATUSES, TYPE_STYLE, TYPE_SHORT, StatusPill, statusOf, timeAgo, topicOf, subTopicOf, topicColor, needsResponse } from "../feedbackConstants";

function getAttachmentCounts(attachments) {
    if (!attachments?.length) return null;
    let images = 0, videos = 0, docs = 0;
    attachments.forEach((a) => {
        if (a.fileType?.startsWith("image/")) images++;
        else if (a.fileType?.startsWith("video/")) videos++;
        else docs++;
    });
    return { images, videos, docs, total: attachments.length };
}

/** Vote button (one per person). Used in the list, the board and the detail panel. */
export function VoteButton({ post, onVote, size = "md" }) {
    const big = size === "lg";
    return (
        <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onVote?.(post._id); }}
            title={post.hasVoted ? "Remove your vote" : "Vote for this"}
            className={`flex flex-col items-center justify-center rounded-xl border transition-all shrink-0 ${big ? "w-14 h-14" : "w-11 h-12"} ${
                post.hasVoted
                    ? "bg-primary border-primary text-primary-foreground shadow"
                    : "bg-card border-border text-muted-foreground hover:border-primary/60 hover:text-primary"
            }`}
        >
            <ChevronUp className={big ? "w-5 h-5" : "w-4 h-4"} />
            <span className={`font-bold leading-none ${big ? "text-base" : "text-sm"}`}>{post.voteCount || 0}</span>
        </button>
    );
}

export default function ForumPostList({
    posts, loading, totalCount, page, onPageChange,
    category, onCategoryChange, searchInput, onSearchChange,
    sort, onSortChange, onSelect, selectedId, onVote,
    status, onStatusChange, area, onAreaChange, scope, onScopeChange, wide = false,
    topic = "all", onTopicChange, topics = [], searchRef, showWaiting = false,
}) {
    const totalPages = Math.ceil(totalCount / 20);
    const activeTopic = topics.find((t) => t.name === topic);
    const subTopics = activeTopic?.subTopics || [];

    return (
        <div className={`${wide ? "w-full" : "w-full lg:w-[400px] xl:w-[440px] 2xl:w-[480px] shrink-0"} flex flex-col gap-3`}>
            {/* Type tabs */}
            <Tabs value={category} onValueChange={onCategoryChange}>
                <TabsList className="w-full flex overflow-x-auto bg-muted/50 p-1 rounded-xl">
                    <TabsTrigger value="all" className="text-xs flex-1 rounded-lg">All</TabsTrigger>
                    <TabsTrigger value="Suggestion" className="text-xs flex-1 rounded-lg">Ideas</TabsTrigger>
                    <TabsTrigger value="Bug Report" className="text-xs flex-1 rounded-lg">Problems</TabsTrigger>
                    <TabsTrigger value="Tool Request" className="text-xs flex-1 rounded-lg">Tools</TabsTrigger>
                    <TabsTrigger value="Feedback" className="text-xs flex-1 rounded-lg">Feedback</TabsTrigger>
                    <TabsTrigger value="Question" className="text-xs flex-1 rounded-lg">Questions</TabsTrigger>
                    <TabsTrigger value="Kudos" className="text-xs flex-1 rounded-lg">Kudos</TabsTrigger>
                </TabsList>
            </Tabs>

            {/* Search + Sort */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        ref={searchRef}
                        placeholder="Search title, text or FORUM-0012…  ( / )"
                        className="pl-9 h-9 rounded-xl text-sm"
                        value={searchInput}
                        onChange={(e) => onSearchChange(e.target.value)}
                    />
                </div>
                <Select value={sort} onValueChange={onSortChange}>
                    <SelectTrigger className="w-[124px] h-9 rounded-xl text-xs">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="latest">Newest</SelectItem>
                        <SelectItem value="top">Top voted</SelectItem>
                        <SelectItem value="trending">Trending</SelectItem>
                        <SelectItem value="mostReplied">Most replied</SelectItem>
                        <SelectItem value="mostReacted">Most reacted</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Status / area / mine / following */}
            <div className="flex flex-wrap gap-2">
                <Select value={status} onValueChange={onStatusChange}>
                    <SelectTrigger className="w-[136px] h-8 rounded-lg text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Any status</SelectItem>
                        <SelectItem value="open">Open (not Done)</SelectItem>
                        {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                </Select>
                <Select value={topic} onValueChange={(v) => onTopicChange?.(v)}>
                    <SelectTrigger className="w-[150px] h-8 rounded-lg text-xs"><SelectValue placeholder="Topic" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Any topic</SelectItem>
                        {topics.map((t) => <SelectItem key={t.name} value={t.name}>{t.name}</SelectItem>)}
                    </SelectContent>
                </Select>
                {subTopics.length > 0 && (
                    <Select value={area} onValueChange={onAreaChange}>
                        <SelectTrigger className="w-[140px] h-8 rounded-lg text-xs"><SelectValue placeholder="Sub-topic" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Any {topic === "ProSync" ? "module" : "sub-topic"}</SelectItem>
                            {subTopics.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                        </SelectContent>
                    </Select>
                )}
                <div className="flex rounded-lg border p-0.5 text-xs lg:hidden">
                    {[["all", "Everyone"], ["mine", "Mine"], ["following", "Following"], ...(showWaiting ? [["inbox", "Needs response"]] : [])].map(([k, label]) => (
                        <button
                            key={k}
                            type="button"
                            onClick={() => onScopeChange(k)}
                            className={`rounded-md px-2 py-1 ${scope === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Posts */}
            <ScrollArea className="flex-1">
                <div className="space-y-2 pr-2">
                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 className="w-6 h-6 animate-spin text-primary" />
                        </div>
                    ) : posts.length === 0 ? (
                        <div className="text-center py-20 text-muted-foreground">
                            <MessageSquare className="mx-auto mb-3 opacity-30 w-12 h-12" />
                            <p className="font-medium">Nothing here</p>
                            <p className="text-xs mt-1">Try other filters, or share the first idea.</p>
                        </div>
                    ) : (
                        posts.map((post) => {
                            const attachCounts = getAttachmentCounts(post.attachments);
                            const isSelected = selectedId === post._id;
                            const st = statusOf(post);
                            const tp = topicOf(post);
                            const sub = subTopicOf(post);
                            const waiting = showWaiting && needsResponse(post);
                            return (
                                <Card
                                    key={post._id}
                                    id={`forum-post-${post._id}`}
                                    onClick={() => onSelect(post)}
                                    className={`p-3 cursor-pointer transition-all duration-200 hover:shadow-md border-l-4 ${
                                        isSelected
                                            ? "border-l-primary bg-primary/5 shadow-md"
                                            : waiting
                                              ? "border-l-amber-400 bg-amber-50/40 dark:bg-amber-950/10"
                                              : "border-l-transparent hover:border-l-primary/40"
                                    } ${post.isHidden ? "opacity-60" : ""}`}
                                >
                                    <div className="flex gap-3">
                                        <VoteButton post={post} onVote={onVote} />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-start justify-between gap-2">
                                                <h3 className="font-bold text-sm line-clamp-1">{post.title || "Untitled"}</h3>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    {post.isPinned && <Pin className="w-3.5 h-3.5 text-amber-500" />}
                                                    {post.isHidden && <EyeOff className="w-3.5 h-3.5 text-red-400" />}
                                                    {waiting && <span title="Waiting for a response for more than 2 working days"><Hourglass className="w-3.5 h-3.5 text-amber-500" /></span>}
                                                    {post.linkedProjectId && <span title={`Tracked as System Admin project: ${post.linkedProjectName || ""}`}><FolderKanban className="w-3.5 h-3.5 text-emerald-600" /></span>}
                                                </div>
                                            </div>
                                            <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5 leading-relaxed">{post.content}</p>

                                            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                                <StatusPill status={st} />
                                                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${TYPE_STYLE[post.category] || TYPE_STYLE.General}`}>
                                                    {TYPE_SHORT[post.category] || post.category}
                                                </Badge>
                                                <span className="inline-flex items-center gap-1 rounded-full border px-1.5 text-[10px] text-muted-foreground" title="Topic">
                                                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: topicColor(topics, tp) }} />
                                                    {tp}{sub ? ` · ${sub}` : ""}
                                                </span>
                                                {post.clientName && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300" title="Client"><Briefcase className="w-3 h-3" />{post.clientName}</span>
                                                )}
                                                {post.impact === "High" && <span className="text-[10px] font-semibold text-red-600">High impact</span>}
                                                {attachCounts && (
                                                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                                                        {attachCounts.images > 0 && <><ImageIcon className="w-3 h-3" /> {attachCounts.images}</>}
                                                        {attachCounts.videos > 0 && <><Video className="w-3 h-3 ml-1" /> {attachCounts.videos}</>}
                                                        {attachCounts.docs > 0 && <><Paperclip className="w-3 h-3 ml-1" /> {attachCounts.docs}</>}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between mt-2 text-[10px] text-muted-foreground">
                                                <span className="flex items-center gap-1 truncate">
                                                    <UserRound className="w-3 h-3" />
                                                    {post.authorName}{post.isMine && post.isAnonymous ? " (you)" : ""} · {timeAgo(post.createdAt)}
                                                    {post.postNumber && <span className="font-mono ml-1">{post.postNumber}</span>}
                                                </span>
                                                <span className="flex items-center gap-3 shrink-0">
                                                    <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" /> {post.replyCount || 0}</span>
                                                    <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {post.viewCount || 0}</span>
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </Card>
                            );
                        })
                    )}
                </div>

                {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 py-3">
                        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="text-xs h-7">Prev</Button>
                        <span className="text-xs text-muted-foreground">Page {page} of {totalPages}</span>
                        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} className="text-xs h-7">Next</Button>
                    </div>
                )}
            </ScrollArea>
        </div>
    );
}
