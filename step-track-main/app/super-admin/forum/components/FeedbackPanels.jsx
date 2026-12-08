"use client";
/**
 * Feedback & Ideas hub — blocks for the post detail:
 *  - FeedbackSummary: vote / follow, owner, System Admin project + versions, merged notice, official response, status timeline
 *  - FeedbackManageBar: status, owner, official response, merge, Track as project / + New version (Super)
 */
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
    Bell, BellOff, ShieldCheck, Wrench, GitMerge, History, UserCog, Loader2, ExternalLink, Megaphone, FolderKanban, Plus, CheckCircle2, Circle, CircleDot, ThumbsUp, ThumbsDown,
} from "lucide-react";
import { GetCall, PostCall } from "@/app/assets/apicall";
import useEmployees from "@/app/hooks/useEmployees";
import { STATUSES, StatusPill, statusOf, timeAgo, isSuperRole } from "../feedbackConstants";
import { VoteButton } from "./ForumPostList";

const fmt = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export function FeedbackSummary({ post, onVote, onFollow, onOpenPost }) {
    const role = useSelector((s) => s.user?.user?.userRole);
    const taskBase = ["Super", "Super Developer", "Admin", "admin"].includes(role) ? "/super-admin/task" : "/employee/task";
    const [showHistory, setShowHistory] = useState(false);
    const history = post.statusHistory || [];
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-3">
                <VoteButton post={post} onVote={onVote} size="lg" />
                <div className="text-xs text-muted-foreground space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                        <StatusPill status={statusOf(post)} />
                        {post.ownerName && <span className="flex items-center gap-1"><UserCog className="w-3 h-3" /> Owner: <b className="text-foreground">{post.ownerName}</b></span>}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onFollow(post._id)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${post.isFollowing ? "bg-primary/10 border-primary/40 text-primary" : "hover:bg-muted"}`}
                        >
                            {post.isFollowing ? <BellOff className="w-3 h-3" /> : <Bell className="w-3 h-3" />}
                            {post.isFollowing ? "Following" : "Follow"}
                        </button>
                        <span>{post.followerCount || 0} following</span>
                        {history.length > 0 && (
                            <button type="button" onClick={() => setShowHistory((v) => !v)} className="inline-flex items-center gap-1 hover:text-foreground">
                                <History className="w-3 h-3" /> {showHistory ? "Hide" : "Show"} timeline
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {post.mergedIntoPost && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs flex items-center gap-2">
                    <GitMerge className="w-4 h-4 text-slate-500" />
                    Merged into
                    <button type="button" className="font-semibold text-primary hover:underline" onClick={() => onOpenPost?.({ _id: post.mergedIntoPost._id })}>
                        {post.mergedIntoPost.postNumber} {post.mergedIntoPost.title}
                    </button>
                    — votes and followers moved there.
                </div>
            )}

            {post.linkedTask && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/20 p-2.5 text-xs flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="flex-1 min-w-0 truncate">
                        IT task <b>{post.linkedTask.projectNumber}</b> · {post.linkedTask.title} · <b>{post.linkedTask.status}</b>
                    </span>
                    <Link href={`${taskBase}/${post.linkedTask._id}`} className="inline-flex items-center gap-1 text-emerald-700 hover:underline shrink-0">
                        Open <ExternalLink className="w-3 h-3" />
                    </Link>
                </div>
            )}

            {post.linkedProjectId && <ProjectVersions postId={post._id} refreshKey={`${post.status}-${post.updatedAt}`} />}

            {statusOf(post) === "Done" && <ReleaseFeedback post={post} />}

            {post.officialResponse?.text && (
                <div className="rounded-xl border-2 border-primary/40 bg-primary/5 p-3">
                    <p className="text-[11px] font-bold text-primary flex items-center gap-1 mb-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> Official response · {post.officialResponse.byName} · {timeAgo(post.officialResponse.at)}
                    </p>
                    <p className="text-sm whitespace-pre-wrap">{post.officialResponse.text}</p>
                </div>
            )}

            {showHistory && history.length > 0 && (
                <ol className="border-l-2 border-muted ml-1 pl-3 space-y-1.5">
                    {[...history].reverse().map((h, i) => (
                        <li key={i} className="text-[11px] text-muted-foreground">
                            <span className="text-foreground font-medium">{h.from ? `${h.from} → ` : ""}{h.to}</span> · {h.byName || "—"} · {fmt(h.at)}
                            {h.note && <span className="block italic">“{h.note}”</span>}
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
}

export function FeedbackManageBar({ post, userRole, onStatus, onOwner, onResponse, onMerge, onTrack }) {
    const token = useSelector((s) => s.user?.user?.token);
    const [note, setNote] = useState("");
    const [respOpen, setRespOpen] = useState(false);
    const [resp, setResp] = useState("");
    const [mergeOpen, setMergeOpen] = useState(false);
    const [mergeQuery, setMergeQuery] = useState("");
    const [mergeHits, setMergeHits] = useState([]);
    const [itOpen, setItOpen] = useState(false);
    const { data: people = [] } = useEmployees({ includeArchived: false, enabled: true });
    const st = statusOf(post);
    const superUser = isSuperRole(userRole);

    useEffect(() => { setResp(post.officialResponse?.text || ""); setNote(""); }, [post._id, post.officialResponse?.text]);

    useEffect(() => {
        if (!mergeOpen || mergeQuery.trim().length < 3 || !token) { setMergeHits([]); return; }
        const t = setTimeout(async () => {
            const r = await GetCall("forum/posts", { search: mergeQuery.trim(), limit: 8 }, token, { suppressErrorToast: true });
            setMergeHits((r?.data?.data?.posts || []).filter((p) => p._id !== post._id));
        }, 350);
        return () => clearTimeout(t);
    }, [mergeQuery, mergeOpen, token, post._id]);

    return (
        <div className="rounded-xl border bg-muted/20 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-muted-foreground">Manage</span>
                <Select value={st} onValueChange={(v) => onStatus(post._id, v, note.trim() || undefined).then(() => setNote(""))}>
                    <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                </Select>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the status change (optional)" className="h-8 text-xs flex-1 min-w-[160px]" maxLength={300} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Select value={post.ownerId ? String(post.ownerId) : "none"} onValueChange={(v) => onOwner(post._id, v === "none" ? null : v)}>
                    <SelectTrigger className="h-8 w-[180px] text-xs"><UserCog className="w-3.5 h-3.5 mr-1" /><SelectValue placeholder="Owner" /></SelectTrigger>
                    <SelectContent className="max-h-72">
                        <SelectItem value="none">No owner</SelectItem>
                        {post.ownerId && !people.some((p) => String(p._id) === String(post.ownerId)) && (
                            <SelectItem value={String(post.ownerId)}>{post.ownerName || "Owner"}</SelectItem>
                        )}
                        {people.map((p) => (
                            <SelectItem key={p._id} value={String(p._id)}>{`${p.firstName || ""} ${p.lastName || ""}`.trim()}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Popover open={respOpen} onOpenChange={setRespOpen}>
                    <PopoverTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1"><Megaphone className="w-3.5 h-3.5" /> {post.officialResponse ? "Edit response" : "Official response"}</Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-96 space-y-2" align="start">
                        <p className="text-xs font-semibold">Official response (shown highlighted under the post)</p>
                        <Textarea value={resp} onChange={(e) => setResp(e.target.value)} className="min-h-[110px] text-sm" maxLength={5000} />
                        <div className="flex justify-between">
                            {post.officialResponse ? (
                                <Button variant="ghost" size="sm" className="text-red-600" onClick={() => onResponse(post._id, "").then(() => setRespOpen(false))}>Remove</Button>
                            ) : <span />}
                            <Button size="sm" disabled={!resp.trim()} onClick={() => onResponse(post._id, resp).then(() => setRespOpen(false))}>Publish</Button>
                        </div>
                    </PopoverContent>
                </Popover>

                <Popover open={mergeOpen} onOpenChange={setMergeOpen}>
                    <PopoverTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1" disabled={!!post.mergedIntoPost}><GitMerge className="w-3.5 h-3.5" /> Merge</Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-96 space-y-2" align="start">
                        <p className="text-xs font-semibold">Merge this post into the main one</p>
                        <p className="text-[11px] text-muted-foreground">Votes and followers move to the main post; this one is marked Declined (merged).</p>
                        <Input value={mergeQuery} onChange={(e) => setMergeQuery(e.target.value)} placeholder="Search title or FORUM-0012" className="h-8 text-xs" />
                        <div className="max-h-60 overflow-y-auto space-y-1">
                            {mergeHits.map((p) => (
                                <button
                                    key={p._id}
                                    type="button"
                                    onClick={() => { if (confirm(`Merge into ${p.postNumber} "${p.title}"?`)) onMerge(post._id, p._id).then(() => setMergeOpen(false)); }}
                                    className="w-full flex items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-muted"
                                >
                                    <span className="font-mono text-[10px] text-muted-foreground">{p.postNumber}</span>
                                    <span className="truncate flex-1">{p.title}</span>
                                    <span className="text-primary font-bold">{p.voteCount || 0}</span>
                                </button>
                            ))}
                        </div>
                    </PopoverContent>
                </Popover>

                {superUser && post.category !== "Kudos" && !post.mergedIntoPost && (
                    post.linkedProjectId ? (
                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1 border-emerald-300 text-emerald-700" onClick={() => setItOpen("version")}>
                            <Plus className="w-3.5 h-3.5" /> New version
                        </Button>
                    ) : (
                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1 border-emerald-300 text-emerald-700" onClick={() => setItOpen("track")}
                            title="Create (or link) a System Admin project for this post; its tasks are versions v1, v2…">
                            <FolderKanban className="w-3.5 h-3.5" /> Track as project
                        </Button>
                    )
                )}
            </div>
            {itOpen && <TrackProjectDialog post={post} mode={itOpen} open={!!itOpen} onOpenChange={(v) => !v && setItOpen(false)} onSave={onTrack} people={people} />}
        </div>
    );
}

const VERSION_TONE = (st) => (/complete|done|deliver/i.test(st || "") ? "text-emerald-600" : /progress|review|hold/i.test(st || "") ? "text-amber-600" : "text-slate-400");
const VERSION_ICON = (st) => (/complete|done|deliver/i.test(st || "") ? CheckCircle2 : /progress|review|hold/i.test(st || "") ? CircleDot : Circle);
const day = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }) : "");

/** The System Admin project tracking this post: versions (v1, v2…) and history. */
export function ProjectVersions({ postId, refreshKey }) {
    const token = useSelector((s) => s.user?.user?.token);
    const [data, setData] = useState(null);
    const [showHistory, setShowHistory] = useState(false);
    useEffect(() => {
        if (!token || !postId) return;
        let alive = true;
        GetCall(`forum/posts/${postId}/project`, null, token, { suppressErrorToast: true })
            .then((r) => alive && setData(r?.data?.data || null))
            .catch(() => undefined);
        return () => { alive = false; };
    }, [token, postId, refreshKey]);
    if (!data) return null;
    const versions = data.versions || [];
    const done = versions.filter((v) => /complete|done|deliver/i.test(v.taskStatus || "")).length;
    return (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/10 p-3 space-y-2">
            <div className="flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">System Admin project · {data.project?.projectName}</p>
                    <p className="text-[10px] text-muted-foreground">{data.project?.category} · {done}/{versions.length} version{versions.length === 1 ? "" : "s"} done</p>
                </div>
                <Link href="/super-admin/taskScheduleV2" className="text-[11px] text-emerald-700 hover:underline inline-flex items-center gap-0.5 shrink-0">
                    Task Schedule <ExternalLink className="w-3 h-3" />
                </Link>
            </div>
            <ol className="relative ml-1 space-y-2 border-l border-emerald-200 dark:border-emerald-900 pl-3">
                {versions.map((v) => {
                    const Icon = VERSION_ICON(v.taskStatus);
                    return (
                        <li key={v._id} className="relative">
                            <span className="absolute -left-[20px] top-0 rounded-full bg-background"><Icon className={`w-3.5 h-3.5 ${VERSION_TONE(v.taskStatus)}`} /></span>
                            <div className="flex flex-wrap items-baseline gap-x-2">
                                <span className="text-xs font-semibold">{v.taskName}</span>
                                <span className={`text-[10px] font-semibold ${VERSION_TONE(v.taskStatus)}`}>{v.taskStatus}</span>
                            </div>
                            <p className="text-[10px] text-muted-foreground">
                                {v.people?.length ? `${v.people.join(", ")} · ` : ""}{v.hours ? `${v.hours} h · ` : ""}started {day(v.assignedDate)}
                                {v.dueDate ? ` · due ${day(v.dueDate)}` : ""}{v.completedAt ? ` · done ${day(v.completedAt)}` : ""}
                                {v.subTasks?.total ? ` · ${v.subTasks.done}/${v.subTasks.total} sub-tasks` : ""}
                            </p>
                        </li>
                    );
                })}
            </ol>
            {data.history?.length > 0 && (
                <div>
                    <button type="button" onClick={() => setShowHistory((x) => !x)} className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
                        <History className="w-3 h-3" /> {showHistory ? "Hide" : "Show"} project history ({data.history.length})
                    </button>
                    {showHistory && (
                        <ul className="mt-1 space-y-0.5 max-h-48 overflow-y-auto">
                            {data.history.map((h, i) => (
                                <li key={i} className="text-[10px] text-muted-foreground"><span className="tabular-nums">{fmt(h.at)}</span> · {h.text}</li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}

/** "Track as project" (creates / links a System Admin project + v1) or "+ New version". */
function TrackProjectDialog({ post, mode, open, onOpenChange, onSave, people }) {
    const token = useSelector((s) => s.user?.user?.token);
    const isVersion = mode === "version";
    const [projects, setProjects] = useState([]);
    const [projectId, setProjectId] = useState("new");
    const [projectName, setProjectName] = useState(String(post.title || "").slice(0, 200));
    const [title, setTitle] = useState(isVersion ? "" : String(post.title || ""));
    const [description, setDescription] = useState(isVersion ? "" : String(post.content || "").slice(0, 5000));
    const [assigneeId, setAssigneeId] = useState("");
    const [due, setDue] = useState("");
    const [priority, setPriority] = useState(post.impact === "High" ? "High" : "Normal");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open || !token || isVersion) return;
        GetCall("it-project/active", "", token, { suppressErrorToast: true }).then((r) => setProjects(r?.data?.projects || []));
    }, [open, token, isVersion]);

    const submit = async () => {
        setSaving(true);
        const body = {
            title: title.trim() || post.title,
            description,
            assigneeId: assigneeId || undefined,
            due: due || undefined,
            priority,
            ...(isVersion ? {} : projectId === "new" ? { projectName: projectName.trim() } : { projectId }),
        };
        const ok = await onSave(post._id, body, { newVersion: isVersion });
        setSaving(false);
        if (ok) onOpenChange(false);
    };
    const canSave = isVersion ? !!title.trim() : projectId !== "new" || projectName.trim().length >= 2;

    return (
        <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FolderKanban className="w-5 h-5 text-emerald-600" />
                        {isVersion ? "Add the next version" : "Track as a System Admin project"}
                    </DialogTitle>
                    <DialogDescription>
                        {isVersion
                            ? "A new task in the same project (v2, v3…). The post follows its versions: In progress while one is being worked on, Done when all are complete."
                            : `“${post.title}” gets its own System Admin project. v1 is created now; later follow-ups become v2, v3… The post moves to Planned, then In progress and Done with the work — the author, followers and voters are told.`}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    {!isVersion && (
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Project</span>
                            <select className="h-9 w-full rounded-md border px-2 text-sm bg-background" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                                <option value="new">+ New project</option>
                                {projects.map((p) => <option key={p._id} value={p._id}>{p.projectName}{p.category ? ` · ${p.category}` : ""}</option>)}
                            </select>
                            {projectId === "new" && (
                                <Input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Project name" className="h-9 mt-1.5" maxLength={200} />
                            )}
                        </label>
                    )}
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">{isVersion ? "What this version adds *" : "v1 task"}</span>
                        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isVersion ? "e.g. Export to Excel" : post.title} className="h-9" maxLength={200} />
                    </label>
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Description</span>
                        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-[80px] text-sm" maxLength={5000} />
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                        <label className="block space-y-1 col-span-3 sm:col-span-1">
                            <span className="text-xs font-medium text-muted-foreground">Assign to</span>
                            <select className="h-9 w-full rounded-md border px-2 text-sm bg-background" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                                <option value="">Nobody yet</option>
                                {people.map((p) => <option key={p._id} value={p._id}>{`${p.firstName || ""} ${p.lastName || ""}`.trim()}</option>)}
                            </select>
                        </label>
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Due</span>
                            <input type="date" className="h-9 w-full rounded-md border px-2 text-sm bg-background" value={due} onChange={(e) => setDue(e.target.value)} />
                        </label>
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Priority</span>
                            <select className="h-9 w-full rounded-md border px-2 text-sm bg-background" value={priority} onChange={(e) => setPriority(e.target.value)}>
                                {["Low", "Normal", "High", "Urgent"].map((p) => <option key={p}>{p}</option>)}
                            </select>
                        </label>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
                    <Button onClick={submit} disabled={!canSave || saving} className="gap-1">
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : isVersion ? <Plus className="w-4 h-4" /> : <Wrench className="w-4 h-4" />}
                        {isVersion ? "Add version" : "Create project + v1"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** "Did this solve it?" - shown once the work is Done. One answer per person; "Not yet" notifies the owner and followers. */
function ReleaseFeedback({ post }) {
    const token = useSelector((s) => s.user?.user?.token);
    const me = useSelector((s) => s.user?.user?._id);
    const [list, setList] = useState(post.releaseFeedback || []);
    const [busy, setBusy] = useState(false);
    const [comment, setComment] = useState("");
    useEffect(() => { setList(post.releaseFeedback || []); setComment(""); }, [post._id, post.releaseFeedback]);
    const mine = list.find((x) => String(x.userId) === String(me));
    const yes = list.filter((x) => x.verdict === "yes").length;
    const no = list.length - yes;
    const send = async (verdict) => {
        setBusy(true);
        try {
            const res = await PostCall(`forum/posts/${post._id}/release-feedback`, { verdict, comment }, token);
            setList(res?.data?.data?.releaseFeedback || []);
        } finally { setBusy(false); }
    };
    return (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Did this solve it?</p>
                <span className="text-[11px] text-muted-foreground">{list.length ? `${yes} yes · ${no} not yet` : "No answers yet"}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant={mine?.verdict === "yes" ? "default" : "outline"} className="h-8 gap-1 text-xs" disabled={busy} onClick={() => send("yes")}><ThumbsUp className="w-3.5 h-3.5" /> Yes, works</Button>
                <Button size="sm" variant={mine?.verdict === "no" ? "destructive" : "outline"} className="h-8 gap-1 text-xs" disabled={busy} onClick={() => send("no")}><ThumbsDown className="w-3.5 h-3.5" /> Not yet</Button>
                <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What is still missing? (optional)" className="h-8 min-w-[180px] flex-1 text-xs" maxLength={1000} />
            </div>
            {list.filter((x) => x.comment).slice(-3).map((x, i) => (
                <p key={i} className="text-[11px] text-muted-foreground"><span className="font-medium text-foreground">{x.userName}</span> {x.verdict === "yes" ? "👍" : "👎"} “{x.comment}”</p>
            ))}
        </div>
    );
}
