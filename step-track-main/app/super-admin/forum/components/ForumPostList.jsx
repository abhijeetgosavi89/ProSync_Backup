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
    Search, MessageSquare, Eye, Pin, CheckCircle2, Paperclip,
    Image as ImageIcon, Video, ThumbsUp, Heart, PartyPopper, Lightbulb, Loader2, EyeOff
} from "lucide-react";

const CATEGORY_COLORS = {
    Feedback: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200",
    Suggestion: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200",
    "Bug Report": "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300 border-red-200",
    Question: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200",
    General: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-gray-200",
};

const EMOJI_MAP = { "👍": ThumbsUp, "❤️": Heart, "🎉": PartyPopper, "💡": Lightbulb };
const EMOJIS = ["👍", "❤️", "🎉", "💡"];

function getAttachmentCounts(attachments) {
    if (!attachments?.length) return null;
    let images = 0, videos = 0, docs = 0;
    attachments.forEach(a => {
        if (a.fileType?.startsWith("image/")) images++;
        else if (a.fileType?.startsWith("video/")) videos++;
        else docs++;
    });
    return { images, videos, docs, total: attachments.length };
}

function timeAgo(dateStr) {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = (now - d) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function ForumPostList({
    posts, loading, totalCount, page, onPageChange,
    category, onCategoryChange, searchInput, onSearchChange,
    sort, onSortChange, onSelect, selectedId, onReaction, userId
}) {
    const totalPages = Math.ceil(totalCount / 20);

    return (
        <div className="w-full lg:w-[420px] xl:w-[460px] flex flex-col gap-3 shrink-0">
            {/* Category Tabs */}
            <Tabs value={category} onValueChange={onCategoryChange}>
                <TabsList className="w-full flex overflow-x-auto bg-muted/50 p-1 rounded-xl">
                    <TabsTrigger value="all" className="text-xs flex-1 rounded-lg">All</TabsTrigger>
                    <TabsTrigger value="Feedback" className="text-xs flex-1 rounded-lg">Feedback</TabsTrigger>
                    <TabsTrigger value="Suggestion" className="text-xs flex-1 rounded-lg">Suggest</TabsTrigger>
                    <TabsTrigger value="Bug Report" className="text-xs flex-1 rounded-lg">Bug</TabsTrigger>
                    <TabsTrigger value="Question" className="text-xs flex-1 rounded-lg">Question</TabsTrigger>
                </TabsList>
            </Tabs>

            {/* Search + Sort */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search posts..."
                        className="pl-9 h-9 rounded-xl text-sm"
                        value={searchInput}
                        onChange={(e) => onSearchChange(e.target.value)}
                    />
                </div>
                <Select value={sort} onValueChange={onSortChange}>
                    <SelectTrigger className="w-[120px] h-9 rounded-xl text-xs">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="latest">Latest</SelectItem>
                        <SelectItem value="mostReplied">Most Replied</SelectItem>
                        <SelectItem value="mostReacted">Most Reacted</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Posts List */}
            <ScrollArea className="flex-1">
                <div className="space-y-2 pr-2">
                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 className="w-6 h-6 animate-spin text-violet-500" />
                        </div>
                    ) : posts.length === 0 ? (
                        <div className="text-center py-20 text-muted-foreground">
                            <MessageSquare className="mx-auto mb-3 opacity-30 w-12 h-12" />
                            <p className="font-medium">No posts yet</p>
                            <p className="text-xs mt-1">Be the first to share your thoughts!</p>
                        </div>
                    ) : (
                        posts.map(post => {
                            const attachCounts = getAttachmentCounts(post.attachments);
                            const isSelected = selectedId === post._id;
                            return (
                                <Card
                                    key={post._id}
                                    onClick={() => onSelect(post)}
                                    className={`p-4 cursor-pointer transition-all duration-200 hover:shadow-md border-l-4 group ${
                                        isSelected
                                            ? "border-l-violet-500 bg-violet-50/50 dark:bg-violet-950/20 shadow-md"
                                            : "border-l-transparent hover:border-l-violet-300"
                                    } ${post.isHidden ? "opacity-60" : ""}`}
                                >
                                    {/* Top row: Author + Badges */}
                                    <div className="flex items-start justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                                                {post.authorInitial || "?"}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold truncate">{post.authorName}</p>
                                                <p className="text-[10px] text-muted-foreground">{timeAgo(post.createdAt)}{post.editedAt && " · edited"}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            {post.isPinned && <Pin className="w-3.5 h-3.5 text-amber-500" />}
                                            {post.isResolved && <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />}
                                            {post.isHidden && <EyeOff className="w-3.5 h-3.5 text-red-400" />}
                                        </div>
                                    </div>

                                    {/* Title */}
                                    <h3 className="font-bold text-sm mb-1 line-clamp-1">{post.title || "Untitled"}</h3>

                                    {/* Content preview */}
                                    <p className="text-xs text-muted-foreground line-clamp-2 mb-2.5 leading-relaxed">{post.content}</p>

                                    {/* Category + Attachments */}
                                    <div className="flex items-center gap-2 mb-2.5 flex-wrap">
                                        <Badge variant="outline" className={`text-[10px] px-2 py-0.5 ${CATEGORY_COLORS[post.category] || CATEGORY_COLORS.General}`}>
                                            {post.category}
                                        </Badge>
                                        {post.tags?.slice(0, 2).map(t => (
                                            <Badge key={t} variant="secondary" className="text-[10px] px-1.5 py-0">{t}</Badge>
                                        ))}
                                        {attachCounts && (
                                            <span className="text-[10px] text-muted-foreground flex items-center gap-1 ml-auto">
                                                {attachCounts.images > 0 && <><ImageIcon className="w-3 h-3" /> {attachCounts.images}</>}
                                                {attachCounts.videos > 0 && <><Video className="w-3 h-3 ml-1" /> {attachCounts.videos}</>}
                                                {attachCounts.docs > 0 && <><Paperclip className="w-3 h-3 ml-1" /> {attachCounts.docs}</>}
                                            </span>
                                        )}
                                    </div>

                                    {/* Bottom: Reactions + Stats */}
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1">
                                            {EMOJIS.map(emoji => {
                                                const count = (post.reactions || []).filter(r => r.emoji === emoji).length;
                                                const hasReacted = (post.reactions || []).some(r => r.emoji === emoji && r.userId === userId);
                                                if (count === 0 && !isSelected) return null;
                                                return (
                                                    <button
                                                        key={emoji}
                                                        onClick={(e) => { e.stopPropagation(); onReaction(post._id, emoji); }}
                                                        className={`flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full border transition-all ${
                                                            hasReacted
                                                                ? "bg-violet-100 border-violet-300 dark:bg-violet-900/30"
                                                                : "bg-muted/30 border-transparent hover:border-muted-foreground/20"
                                                        }`}
                                                    >
                                                        <span className="text-xs">{emoji}</span>
                                                        {count > 0 && <span>{count}</span>}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                                            <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" /> {post.replyCount || 0}</span>
                                            <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {post.viewCount || 0}</span>
                                        </div>
                                    </div>
                                </Card>
                            );
                        })
                    )}
                </div>

                {/* Pagination */}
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
