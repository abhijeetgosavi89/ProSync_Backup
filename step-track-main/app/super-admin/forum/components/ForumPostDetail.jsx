"use client";
import React, { useState, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import {
    X, Send, Paperclip, Pin, CheckCircle2, Trash2, EyeOff, Eye,
    Pencil, Loader2, FileText, Download, MessageSquare, Image as ImageIcon
} from "lucide-react";
import Link from "next/link";
import { Link2, Briefcase, Hourglass } from "lucide-react";
import { StatusPill, statusOf, isManager, typeLabel, topicOf, subTopicOf, needsResponse } from "../feedbackConstants";
import { FeedbackSummary, FeedbackManageBar } from "./FeedbackPanels";

const CATEGORY_COLORS = {
    Feedback: "text-purple-600 bg-purple-50 dark:bg-purple-900/20",
    Suggestion: "text-blue-600 bg-blue-50 dark:bg-blue-900/20",
    "Bug Report": "text-red-600 bg-red-50 dark:bg-red-900/20",
    Question: "text-amber-600 bg-amber-50 dark:bg-amber-900/20",
    General: "text-gray-600 bg-gray-50 dark:bg-gray-800",
    Kudos: "text-pink-600 bg-pink-50 dark:bg-pink-900/20",
};

const EMOJIS = ["👍", "❤️", "🎉", "💡"];

function timeAgo(dateStr) {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = (now - d) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function AttachmentPreview({ attachment, baseUrl }) {
    const url = baseUrl ? `${baseUrl}${attachment.fileUrl}` : attachment.fileUrl;
    const isImage = attachment.fileType?.startsWith("image/");
    const isVideo = attachment.fileType?.startsWith("video/");

    if (isImage) {
        return (
            <a href={url} target="_blank" rel="noopener noreferrer" className="block rounded-lg overflow-hidden border hover:opacity-90 transition-opacity max-w-[200px]">
                <img src={url} alt={attachment.fileName} className="w-full h-auto max-h-[150px] object-cover" loading="lazy" />
            </a>
        );
    }
    if (isVideo) {
        return (
            <video controls className="rounded-lg max-w-[280px] max-h-[200px] border" preload="metadata">
                <source src={url} type={attachment.fileType} />
            </video>
        );
    }
    return (
        <a href={url} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-2 px-3 py-2 rounded-lg border bg-muted/30 hover:bg-muted/60 transition-colors text-sm">
            <FileText className="w-4 h-4 text-blue-500 shrink-0" />
            <span className="truncate max-w-[160px]">{attachment.fileName}</span>
            <Download className="w-3.5 h-3.5 text-muted-foreground ml-auto shrink-0" />
        </a>
    );
}

export default function ForumPostDetail({
    post, replies, loading, onClose, onReply, onReaction,
    onDelete, onPin, onResolve, onHide, onEdit,
    userId, userRole, isSuper, isAdmin,
    onVote, onFollow, onStatus, onOwner, onResponse, onMerge, onTrack, onOpenPost, fullPage = false,
}) {
    const [replyContent, setReplyContent] = useState("");
    const [replyFiles, setReplyFiles] = useState([]);
    const [replying, setReplying] = useState(false);
    const [editing, setEditing] = useState(false);
    const [editContent, setEditContent] = useState("");
    const [editTitle, setEditTitle] = useState("");
    const fileInputRef = useRef(null);
    const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "";

    if (!post) {
        return (
            <div className="flex-1 hidden lg:flex flex-col items-center justify-center text-muted-foreground rounded-2xl border-2 border-dashed">
                <MessageSquare className="w-16 h-16 mb-4 opacity-20" />
                <p className="font-medium text-lg">Select a post</p>
                <p className="text-sm mt-1">Click on a post to view details and replies</p>
            </div>
        );
    }

    // anonymous posts hide authorId, so the server tells us whether it's ours
    const isAuthor = post.isMine === true || (!!post.authorId && String(post.authorId) === String(userId));

    const handleSubmitReply = async () => {
        if (!replyContent.trim() && replyFiles.length === 0) return;
        setReplying(true);
        const formData = new FormData();
        formData.append("content", replyContent);
        replyFiles.forEach(f => formData.append("attachments", f));
        const ok = await onReply(post._id, formData);
        if (ok) { setReplyContent(""); setReplyFiles([]); }
        setReplying(false);
    };

    const handleFileSelect = (e) => {
        const files = Array.from(e.target.files || []);
        const valid = files.filter(f => f.size <= 10 * 1024 * 1024);
        setReplyFiles(prev => [...prev, ...valid].slice(0, 5));
        e.target.value = "";
    };

    const startEdit = () => {
        setEditTitle(post.title || "");
        setEditContent(post.content || "");
        setEditing(true);
    };

    const submitEdit = async () => {
        const ok = await onEdit(post._id, { title: editTitle, content: editContent });
        if (ok) setEditing(false);
    };

    return (
        <div className={`flex-1 ${fullPage ? "flex" : "hidden lg:flex"} flex-col rounded-2xl border bg-card overflow-hidden shadow-sm`}>
            {/* Header */}
            <div className="p-5 border-b bg-muted/20 shrink-0">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <Badge variant="outline" className={`text-xs ${CATEGORY_COLORS[post.category] || ""}`}>{typeLabel(post.category)}</Badge>
                            {post.postNumber && <Badge variant="secondary" className="text-[10px] font-mono">{post.postNumber}</Badge>}
                            {post.isPinned && <Badge className="bg-amber-100 text-amber-700 text-[10px] gap-1"><Pin className="w-3 h-3" />Pinned</Badge>}
                            <StatusPill status={statusOf(post)} />
                            <Badge variant="secondary" className="text-[10px]">{topicOf(post)}{subTopicOf(post) ? ` · ${subTopicOf(post)}` : ""}</Badge>
                            {post.clientName && <Badge variant="outline" className="text-[10px] gap-1 text-amber-700 border-amber-300"><Briefcase className="w-3 h-3" />{post.clientName}</Badge>}
                            {isManager(userRole) && needsResponse(post) && <Badge className="text-[10px] gap-1 bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-100"><Hourglass className="w-3 h-3" />Needs response</Badge>}
                            {post.impact && <Badge variant="outline" className="text-[10px]">{post.impact} impact</Badge>}
                            {post.isAnonymous && <Badge variant="outline" className="text-[10px]">Anonymous{post.isMine ? " (you)" : ""}</Badge>}
                            {post.isHidden && <Badge variant="destructive" className="text-[10px] gap-1"><EyeOff className="w-3 h-3" />Hidden</Badge>}
                        </div>

                        {editing ? (
                            <input value={editTitle} onChange={e => setEditTitle(e.target.value)}
                                className="text-xl font-bold w-full border rounded-lg px-3 py-1.5 mb-2" />
                        ) : (
                            <h2 className="text-xl font-bold mb-1">{post.title || "Untitled"}</h2>
                        )}

                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-[10px] font-bold">
                                {post.authorInitial || "?"}
                            </div>
                            <span className="font-medium text-foreground">{post.authorName}</span>
                            <span>·</span>
                            <span>{timeAgo(post.createdAt)}</span>
                            {post.editedAt && <span className="italic">(edited)</span>}
                            <span>·</span>
                            <span><Eye className="w-3 h-3 inline mr-0.5" />{post.viewCount || 0} views</span>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                        {isAuthor && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={editing ? submitEdit : startEdit}><Pencil className="w-4 h-4" /></Button>}
                        {isSuper && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onPin(post._id)}><Pin className={`w-4 h-4 ${post.isPinned ? "text-amber-500" : ""}`} /></Button>}
                        {isAdmin && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onResolve(post._id)}><CheckCircle2 className={`w-4 h-4 ${post.isResolved ? "text-green-500" : ""}`} /></Button>}
                        {isAdmin && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onHide(post._id)}><EyeOff className={`w-4 h-4 ${post.isHidden ? "text-red-500" : ""}`} /></Button>}
                        {(isAuthor || isSuper) && <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600" onClick={() => { if (confirm("Delete this post?")) onDelete(post._id); }}><Trash2 className="w-4 h-4" /></Button>}
                        {!fullPage && (
                            <Button variant="ghost" size="icon" className="h-8 w-8" asChild title="Open as a page (shareable link)">
                                <Link href={`/super-admin/forum/${post._id}`}><Link2 className="w-4 h-4" /></Link>
                            </Button>
                        )}
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} title={fullPage ? "Back to all posts" : "Close"}><X className="w-4 h-4" /></Button>
                    </div>
                </div>
            </div>

            {/* Content + Replies */}
            <ScrollArea className="flex-1 px-5 py-4">
                {loading ? (
                    <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
                ) : (
                    <div className="space-y-5">
                        {/* Votes, follow, owner, IT task, official response, timeline */}
                        {onVote && (
                            <FeedbackSummary post={post} onVote={onVote} onFollow={onFollow} onOpenPost={onOpenPost} />
                        )}
                        {onStatus && isManager(userRole) && (
                            <FeedbackManageBar
                                post={post}
                                userRole={userRole}
                                onStatus={onStatus}
                                onOwner={onOwner}
                                onResponse={onResponse}
                                onMerge={onMerge}
                                onTrack={onTrack}
                            />
                        )}

                        {/* Post Content */}
                        {editing ? (
                            <div className="space-y-2">
                                <Textarea value={editContent} onChange={e => setEditContent(e.target.value)} className="min-h-[120px]" />
                                <div className="flex gap-2">
                                    <Button size="sm" onClick={submitEdit}>Save</Button>
                                    <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                                </div>
                            </div>
                        ) : (
                            <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed text-sm">
                                {post.content}
                            </div>
                        )}

                        {/* Attachments */}
                        {post.attachments?.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1"><Paperclip className="w-3.5 h-3.5" /> Attachments</p>
                                <div className="flex flex-wrap gap-2">
                                    {post.attachments.map((a, i) => <AttachmentPreview key={i} attachment={a} baseUrl={baseUrl} />)}
                                </div>
                            </div>
                        )}

                        {/* Reactions */}
                        <div className="flex items-center gap-1.5 pt-2 border-t">
                            {EMOJIS.map(emoji => {
                                const count = (post.reactions || []).filter(r => r.emoji === emoji).length;
                                const has = (post.reactions || []).some(r => r.emoji === emoji && r.userId === userId);
                                return (
                                    <button key={emoji} onClick={() => onReaction(post._id, emoji)}
                                        className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border transition-all ${has ? "bg-primary/10 border-primary/40" : "bg-muted/30 border-transparent hover:border-muted-foreground/20"}`}>
                                        <span>{emoji}</span>
                                        {count > 0 && <span className="font-medium">{count}</span>}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Replies */}
                        {replies.length > 0 && (
                            <div className="space-y-3 pt-3 border-t">
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Replies ({replies.length})</p>
                                {replies.map(reply => {
                                    const isOwn = reply.isMine === true || (!!reply.authorId && String(reply.authorId) === String(userId));
                                    return (
                                        <div key={reply._id} className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
                                            <div className={`max-w-[80%] rounded-2xl p-3 ${isOwn ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted rounded-bl-md"}`}>
                                                {!isOwn && (
                                                    <div className="flex items-center gap-2 mb-1.5">
                                                        <div className="w-5 h-5 rounded-full bg-primary/80 flex items-center justify-center text-primary-foreground text-[8px] font-bold">{reply.authorInitial}</div>
                                                        <span className="text-[11px] font-semibold">{reply.authorName}</span>
                                                    </div>
                                                )}
                                                <p className={`text-sm whitespace-pre-wrap ${isOwn ? "text-white" : "text-foreground"}`}>{reply.content}</p>
                                                {reply.attachments?.length > 0 && (
                                                    <div className="flex flex-wrap gap-1.5 mt-2">
                                                        {reply.attachments.map((a, i) => <AttachmentPreview key={i} attachment={a} baseUrl={baseUrl} />)}
                                                    </div>
                                                )}
                                                <div className={`flex items-center justify-between mt-2 ${isOwn ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                                                    <span className="text-[10px]">{timeAgo(reply.createdAt)}</span>
                                                    <div className="flex items-center gap-1">
                                                        {EMOJIS.map(emoji => {
                                                            const c = (reply.reactions || []).filter(r => r.emoji === emoji).length;
                                                            if (c === 0) return null;
                                                            const has = (reply.reactions || []).some(r => r.emoji === emoji && r.userId === userId);
                                                            return (
                                                                <button key={emoji} onClick={() => onReaction(reply._id, emoji)}
                                                                    className={`text-[10px] px-1 rounded ${has ? "bg-white/20" : "hover:bg-white/10"}`}>
                                                                    {emoji} {c}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </ScrollArea>

            {/* Reply Input */}
            <div className="p-4 border-t bg-muted/10 shrink-0">
                {replyFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                        {replyFiles.map((f, i) => (
                            <Badge key={i} variant="secondary" className="text-[10px] gap-1 pr-1">
                                {f.type?.startsWith("image/") ? <ImageIcon className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                                {f.name.length > 20 ? f.name.slice(0, 17) + "..." : f.name}
                                <button onClick={() => setReplyFiles(prev => prev.filter((_, j) => j !== i))} className="ml-0.5 hover:text-red-500">×</button>
                            </Badge>
                        ))}
                    </div>
                )}
                <div className="flex gap-2 items-end">
                    <input ref={fileInputRef} type="file" multiple accept="image/*,video/*,.pdf,.txt,.doc,.docx,.xls,.xlsx,.csv" onChange={handleFileSelect} className="hidden" />
                    <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => fileInputRef.current?.click()}>
                        <Paperclip className="w-4 h-4" />
                    </Button>
                    <Textarea
                        placeholder="Write a reply..."
                        value={replyContent}
                        onChange={(e) => setReplyContent(e.target.value)}
                        className="min-h-[40px] max-h-[120px] resize-none text-sm"
                        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmitReply(); } }}
                    />
                    <Button size="icon" className="h-9 w-9 shrink-0" onClick={handleSubmitReply} disabled={replying || (!replyContent.trim() && replyFiles.length === 0)}>
                        {replying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </Button>
                </div>
            </div>
        </div>
    );
}
