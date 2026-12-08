"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import Link from "next/link";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { GetCall, PostCall, PutCall, DeleteCall, PatchCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import { List, Columns3, Rocket, ArrowLeft } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import useUiPrefs from "@/app/hooks/useUiPrefs";
import ForumHeader from "./components/ForumHeader";
import ForumPostList from "./components/ForumPostList";
import ForumPostDetail from "./components/ForumPostDetail";
import ForumNewPostDialog from "./components/ForumNewPostDialog";
import ForumBoard from "./components/ForumBoard";
import ForumRoadmap from "./components/ForumRoadmap";
import ForumRail from "./components/ForumRail";
import { isManager, TYPES, TYPE_SHORT, useForumTopics } from "./feedbackConstants";

const OPEN_STATUSES = "New,Under review,Planned,In progress";
const VIEWS = [
    { k: "list", label: "List", icon: List },
    { k: "board", label: "Board", icon: Columns3 },
    { k: "roadmap", label: "Roadmap", icon: Rocket },
];

/** postId set → the shareable single-post page (/super-admin/forum/<id>); otherwise the hub. */
function ForumPage({ postId = null }) {
    const user = useSelector((state) => state.user.user);
    const router = useRouter();
    const [prefs, setPrefs] = useUiPrefs("forum", { view: "list", sort: "latest" });
    const view = prefs.view || "list";
    const sort = prefs.sort || "latest";

    // State
    const [posts, setPosts] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState(null);
    const [category, setCategory] = useState("all");
    const [status, setStatus] = useState("all");
    const [area, setArea] = useState("all");
    const [topic, setTopic] = useState("all");
    const [counts, setCounts] = useState(null);
    const { topics } = useForumTopics(user?.token);
    const searchRef = useRef(null);
    const [scope, setScope] = useState("all");
    const [search, setSearch] = useState("");
    const [selectedPost, setSelectedPost] = useState(null);
    const [selectedPostReplies, setSelectedPostReplies] = useState([]);
    const [detailLoading, setDetailLoading] = useState(!!postId);
    const [createOpen, setCreateOpen] = useState(false);
    const [roadmapKey, setRoadmapKey] = useState(0);

    const searchTimer = useRef(null);
    const [searchInput, setSearchInput] = useState("");

    const handleSearchInput = useCallback((val) => {
        setSearchInput(val);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => { setSearch(val); setPage(1); }, 400);
    }, []);

    // Fetch posts (the board shows up to 200 of the filtered posts, by votes)
    const fetchPosts = useCallback(async () => {
        if (!user?.token || view === "roadmap") return;
        setLoading(true);
        try {
            const board = view === "board";
            const params = { page: board ? 1 : page, limit: board ? 200 : 20, sort: board ? "top" : sort };
            if (category !== "all") params.category = category;
            if (area !== "all") params.area = area;
            if (topic !== "all") params.topic = topic;
            if (scope === "inbox") params.inbox = 1;
            if (!board && status !== "all") params.status = status === "open" ? OPEN_STATUSES : status;
            if (scope === "mine") params.mine = 1;
            if (scope === "following") params.following = 1;
            if (search) params.search = search;
            const res = await GetCall("forum/posts", params, user.token);
            if (res?.data?.success) {
                setPosts(res.data.data.posts || []);
                setTotalCount(res.data.data.totalCount || 0);
            }
        } catch (e) { console.error("Failed to fetch posts:", e); }
        finally { setLoading(false); }
    }, [user?.token, page, category, search, sort, status, area, topic, scope, view]);

    /** Header stats and the left rail's counts. */
    const fetchStats = useCallback(async () => {
        if (!user?.token) return;
        try {
            const [res, c] = await Promise.all([
                GetCall("forum/stats", null, user.token),
                GetCall("forum/counts", null, user.token, { suppressErrorToast: true }),
            ]);
            if (res?.data?.success) setStats(res.data.data);
            if (c?.data?.success) setCounts(c.data.data);
        } catch (e) { console.error("Failed to fetch stats:", e); }
    }, [user?.token]);

    useEffect(() => { fetchPosts(); }, [fetchPosts]);
    useEffect(() => { fetchStats(); }, [fetchStats]);

    // Open post detail
    const openPost = useCallback(async (post) => {
        if (!user?.token || !post?._id) return;
        setSelectedPost((prev) => (prev?._id === post._id ? prev : post));
        setDetailLoading(true);
        try {
            const res = await GetCall(`forum/posts/${post._id}`, null, user.token);
            if (res?.data?.success) {
                setSelectedPost(res.data.data.post);
                setSelectedPostReplies(res.data.data.replies || []);
            } else if (postId) setSelectedPost(null);
        } catch (e) { console.error("Failed to load post:", e); if (postId) setSelectedPost(null); }
        finally { setDetailLoading(false); }
    }, [user?.token, postId]);

    // Deep link: /super-admin/forum/<id>, or /super-admin/forum?post=<id> from a notification
    useEffect(() => {
        if (!user?.token || typeof window === "undefined") return;
        const id = postId || new URLSearchParams(window.location.search).get("post");
        if (id && /^[a-f0-9]{24}$/i.test(id)) openPost({ _id: id });
    }, [user?.token, openPost, postId]);

    const closeDetail = () => {
        setSelectedPost(null);
        setSelectedPostReplies([]);
        if (postId) router.push("/super-admin/forum");
    };

    /** Patch one post everywhere it is shown. */
    const patchPost = useCallback((postId, patch) => {
        setPosts((prev) => prev.map((p) => (p._id === postId ? { ...p, ...patch } : p)));
        setSelectedPost((prev) => (prev?._id === postId ? { ...prev, ...patch } : prev));
    }, []);

    const handleCreatePost = useCallback(async (formData) => {
        if (!user?.token) return;
        try {
            const res = await PostCall("forum/posts", formData, user.token);
            if (res?.data?.success) {
                toast.success("Posted — thank you!");
                setCreateOpen(false);
                fetchPosts();
                fetchStats();
                return true;
            }
        } catch (e) { toast.error("Failed to create post"); }
        return false;
    }, [user?.token, fetchPosts, fetchStats]);

    const handleReply = useCallback(async (postId, formData) => {
        if (!user?.token) return;
        try {
            const res = await PostCall(`forum/posts/${postId}/reply`, formData, user.token);
            if (res?.data?.success) {
                toast.success("Reply posted!");
                openPost({ _id: postId });
                fetchPosts();
                return true;
            }
        } catch (e) { toast.error("Failed to reply"); }
        return false;
    }, [user?.token, openPost, fetchPosts]);

    const handleReaction = useCallback(async (postId, emoji) => {
        if (!user?.token) return;
        try {
            const res = await PostCall(`forum/posts/${postId}/react`, { emoji }, user.token);
            if (res?.data?.success) {
                const newReactions = res.data.data.reactions;
                patchPost(postId, { reactions: newReactions });
                setSelectedPostReplies((prev) => prev.map((r) => (r._id === postId ? { ...r, reactions: newReactions } : r)));
            }
        } catch (e) { console.error("Reaction failed:", e); }
    }, [user?.token, patchPost]);

    const handleVote = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PostCall(`forum/posts/${postId}/vote`, {}, user.token);
            if (res?.data?.success) patchPost(postId, res.data.data);
        } catch (e) { console.error("Vote failed:", e); }
    }, [user?.token, patchPost]);

    const handleFollow = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PostCall(`forum/posts/${postId}/follow`, {}, user.token);
            if (res?.data?.success) {
                const isFollowing = res.data.data.isFollowing;
                setSelectedPost((prev) => (prev?._id === postId ? { ...prev, isFollowing, followerCount: Math.max(0, (prev.followerCount || 0) + (isFollowing ? 1 : -1)) } : prev));
                toast.success(isFollowing ? "You'll be told about updates" : "Unfollowed");
            }
        } catch (e) { console.error("Follow failed:", e); }
    }, [user?.token]);

    const handleStatus = useCallback(async (postId, next, note) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/status`, { status: next, note }, user.token);
            if (res?.data?.success) {
                const p = res.data.data;
                patchPost(postId, { status: p.status, effectiveStatus: p.effectiveStatus, isResolved: p.isResolved, statusHistory: p.statusHistory, doneAt: p.doneAt });
                toast.success(`Status: ${next}`);
                setRoadmapKey((k) => k + 1);
                fetchStats();
            }
        } catch (e) { toast.error("Status not changed"); }
    }, [user?.token, patchPost, fetchStats]);

    const handleOwner = useCallback(async (postId, ownerId) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/owner`, { ownerId }, user.token);
            if (res?.data?.success) { patchPost(postId, res.data.data); toast.success(ownerId ? "Owner set" : "Owner removed"); }
        } catch (e) { toast.error("Owner not changed"); }
    }, [user?.token, patchPost]);

    const handleResponse = useCallback(async (postId, text) => {
        if (!user?.token) return;
        try {
            const res = await PutCall(`forum/posts/${postId}/response`, { text }, user.token);
            if (res?.data?.success) { patchPost(postId, res.data.data); toast.success(text ? "Response published" : "Response removed"); }
        } catch (e) { toast.error("Response not saved"); }
    }, [user?.token, patchPost]);

    const handleMerge = useCallback(async (postId, intoId) => {
        if (!user?.token) return;
        try {
            const res = await PostCall(`forum/posts/${postId}/merge`, { intoId }, user.token);
            if (res?.data?.success) {
                toast.success("Merged");
                fetchPosts();
                openPost({ _id: intoId });
            }
        } catch (e) { toast.error("Merge failed"); }
    }, [user?.token, fetchPosts, openPost]);

    /** "Track as project" (first time) or "+ New version" — System Admin project with versions. */
    const handleTrack = useCallback(async (postId, body, { newVersion = false } = {}) => {
        if (!user?.token) return false;
        try {
            const res = await PostCall(`forum/posts/${postId}/${newVersion ? "versions" : "track-project"}`, body, user.token);
            if (res?.data?.success) {
                const d = res.data.data || {};
                toast.success(newVersion ? `v${d.version} added` : `Tracked as System Admin project — v${d.version || 1} created`);
                openPost({ _id: postId });
                fetchPosts();
                fetchStats();
                setRoadmapKey((k) => k + 1);
                return true;
            }
        } catch (e) { toast.error("Not saved"); }
        return false;
    }, [user?.token, openPost, fetchPosts, fetchStats]);

    const handleDelete = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await DeleteCall(`forum/posts/${postId}`, {}, user.token);
            if (res?.data?.success) {
                toast.success("Post deleted");
                if (selectedPost?._id === postId) closeDetail();
                fetchPosts(); fetchStats();
            }
        } catch (e) { toast.error("Failed to delete"); }
    }, [user?.token, selectedPost, fetchPosts, fetchStats]);

    const handlePin = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/pin`, {}, user.token);
            if (res?.data?.success) { toast.success(res.data.data.isPinned ? "Post pinned" : "Post unpinned"); patchPost(postId, { isPinned: res.data.data.isPinned }); fetchPosts(); }
        } catch (e) { toast.error("Failed to pin"); }
    }, [user?.token, fetchPosts, patchPost]);

    const handleResolve = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/resolve`, {}, user.token);
            if (res?.data?.success) { toast.success(res.data.data.isResolved ? "Marked Done" : "Reopened"); fetchPosts(); openPost({ _id: postId }); }
        } catch (e) { toast.error("Failed to resolve"); }
    }, [user?.token, fetchPosts, openPost]);

    const handleHide = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/hide`, {}, user.token);
            if (res?.data?.success) { toast.success(res.data.data.isHidden ? "Post hidden" : "Post visible"); patchPost(postId, { isHidden: res.data.data.isHidden }); fetchPosts(); }
        } catch (e) { toast.error("Failed to hide"); }
    }, [user?.token, fetchPosts, patchPost]);

    const handleEdit = useCallback(async (postId, data) => {
        if (!user?.token) return;
        try {
            const res = await PutCall(`forum/posts/${postId}`, data, user.token);
            if (res?.data?.success) { toast.success("Post updated"); fetchPosts(); if (selectedPost?._id === postId) openPost({ _id: postId }); return true; }
        } catch (e) { toast.error("Failed to update"); }
        return false;
    }, [user?.token, fetchPosts, selectedPost, openPost]);

    const userRole = user?.userRole || "";
    const isSuper = ["Super", "Super Developer"].includes(userRole);
    const isAdmin = isSuper || ["Admin", "admin"].includes(userRole);

    const detail = (
        <ForumPostDetail
            post={selectedPost}
            replies={selectedPostReplies}
            loading={detailLoading}
            onClose={closeDetail}
            onReply={handleReply}
            onReaction={handleReaction}
            onDelete={handleDelete}
            onPin={handlePin}
            onResolve={handleResolve}
            onHide={handleHide}
            onEdit={handleEdit}
            userId={user?._id}
            userRole={userRole}
            isSuper={isSuper}
            isAdmin={isAdmin}
            onVote={handleVote}
            onFollow={handleFollow}
            onStatus={handleStatus}
            onOwner={handleOwner}
            onResponse={handleResponse}
            onMerge={handleMerge}
            onTrack={handleTrack}
            onOpenPost={postId ? (p) => p?._id && router.push(`/super-admin/forum/${p._id}`) : openPost}
            fullPage={!!postId}
        />
    );


    const listProps = {
        posts, loading, totalCount, page, onPageChange: setPage,
        category, onCategoryChange: (c) => { setCategory(c); setPage(1); },
        searchInput, onSearchChange: handleSearchInput,
        sort, onSortChange: (s) => { setPrefs({ sort: s }); setPage(1); },
        onSelect: openPost, selectedId: selectedPost?._id, onVote: handleVote,
        status, onStatusChange: (s) => { setStatus(s); setPage(1); },
        area, onAreaChange: (a) => { setArea(a); setPage(1); },
        scope, onScopeChange: (s) => { setScope(s); setPage(1); },
        topic, onTopicChange: (t) => { setTopic(t); setArea("all"); setPage(1); },
        topics, searchRef, showWaiting: isManager(userRole),
    };

    // Keyboard: "/" search · "n" new post · "j"/"k" next / previous post (list view)
    useEffect(() => {
        const onKey = (e) => {
            const tag = (e.target?.tagName || "").toLowerCase();
            if (e.ctrlKey || e.metaKey || e.altKey || tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable) return;
            if (createOpen) return;
            if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
            else if (e.key === "n") { e.preventDefault(); setCreateOpen(true); }
            else if ((e.key === "j" || e.key === "k") && view === "list" && posts.length) {
                e.preventDefault();
                const i = posts.findIndex((p) => p._id === selectedPost?._id);
                const next = e.key === "j" ? Math.min(posts.length - 1, i + 1) : Math.max(0, (i < 0 ? 1 : i) - 1);
                openPost(posts[next]);
                document.getElementById(`forum-post-${posts[next]._id}`)?.scrollIntoView({ block: "nearest" });
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [createOpen, view, posts, selectedPost?._id, openPost]);

    if (postId) {
        return (
            <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-3 min-h-screen">
                <Link href="/super-admin/forum" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
                    <ArrowLeft className="h-4 w-4" /> All feedback &amp; ideas
                </Link>
                {!selectedPost && !detailLoading ? (
                    <div className="rounded-2xl border bg-card p-10 text-center text-sm text-muted-foreground">
                        This post was not found, or you can&apos;t see it.
                    </div>
                ) : (
                    <div className="flex h-[calc(100vh-140px)]">{detail}</div>
                )}
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 max-w-[2000px] mx-auto space-y-4 min-h-screen">
            <ForumHeader stats={stats} onNewPost={() => setCreateOpen(true)} user={user} />

            <div className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-4">
            <aside className="hidden lg:block">
                <div className="sticky top-4 rounded-2xl border bg-card/80 backdrop-blur p-2.5 shadow-sm max-h-[calc(100dvh-2rem)] overflow-y-auto">
                    <ForumRail
                        counts={counts}
                        scope={scope}
                        onScope={(s) => { setScope(s); setPage(1); }}
                        status={status}
                        onStatus={(s) => { setStatus(s); setPage(1); if (s !== "all" && view === "board") setPrefs({ view: "list" }); }}
                        topic={topic}
                        onTopic={(t) => { setTopic(t); setArea("all"); setPage(1); }}
                        topics={topics}
                        isManager={isManager(userRole)}
                        canEditTopics={isManager(userRole)}
                    />
                </div>
            </aside>
            <div className="min-w-0 space-y-4">

            {/* View switch */}
            <div className="flex items-center gap-2">
                <div className="flex rounded-xl border p-0.5 bg-card">
                    {VIEWS.map(({ k, label, icon: Icon }) => (
                        <button
                            key={k}
                            type="button"
                            onClick={() => { setPrefs({ view: k }); if (k !== "list") closeDetail(); }}
                            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${view === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                        >
                            <Icon className="w-3.5 h-3.5" /> {label}
                        </button>
                    ))}
                </div>
                {view === "board" && (
                    <span className="text-[11px] text-muted-foreground">
                        {isManager(userRole) ? "Drag a card to another column to change its status." : "Vote on the ideas you want most."}
                    </span>
                )}
            </div>

            {view === "list" && (
                <FillHeight className="flex gap-5">
                    <ForumPostList {...listProps} />
                    {detail}
                </FillHeight>
            )}

            {view === "board" && (
                <div className="space-y-3">
                    <div className="max-w-3xl">
                        {/* same filters as the list, without paging and status */}
                        <BoardFilters {...listProps} />
                    </div>
                    <ForumBoard
                        posts={posts}
                        loading={loading}
                        total={totalCount}
                        canDrag={isManager(userRole)}
                        onStatus={handleStatus}
                        onSelect={openPost}
                        onVote={handleVote}
                    />
                </div>
            )}

            {view === "roadmap" && <ForumRoadmap onSelect={openPost} refreshKey={roadmapKey} />}
            </div>
            </div>

            {/* Board / Roadmap open posts in a side panel */}
            {view !== "list" && (
                <Sheet open={!!selectedPost} onOpenChange={(v) => { if (!v) closeDetail(); }}>
                    <SheetContent side="right" className="w-full sm:max-w-2xl p-0 flex">
                        <SheetTitle className="sr-only">{selectedPost?.title || "Post"}</SheetTitle>
                        {detail}
                    </SheetContent>
                </Sheet>
            )}

            <ForumNewPostDialog
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreate={handleCreatePost}
                onOpenPost={(p) => { setPrefs({ view: "list" }); openPost(p); }}
            />
        </div>
    );
}

/** Fills the rest of the window below where it starts (no dead band under the panes), min 520px. */
function FillHeight({ className = "", children }) {
    const ref = useRef(null);
    const [h, setH] = useState(null);
    useEffect(() => {
        const fit = () => { const el = ref.current; if (el) setH(Math.max(520, window.innerHeight - el.getBoundingClientRect().top - 20)); };
        fit();
        window.addEventListener("resize", fit);
        const t = setTimeout(fit, 300); // after fonts / header settle
        return () => { window.removeEventListener("resize", fit); clearTimeout(t); };
    }, []);
    return <div ref={ref} className={className} style={{ height: h || "calc(100dvh - 300px)" }}>{children}</div>;
}

/** Compact filter row for the board (type, topic, scope, search). */
function BoardFilters({ category, onCategoryChange, topic, onTopicChange, topics, scope, onScopeChange, searchInput, onSearchChange }) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            <select value={category} onChange={(e) => onCategoryChange(e.target.value)} className="h-8 rounded-lg border px-2 text-xs bg-background">
                <option value="all">All types</option>
                {TYPES.map((c) => <option key={c} value={c}>{TYPE_SHORT[c] || c}</option>)}
            </select>
            <select value={topic} onChange={(e) => onTopicChange(e.target.value)} className="h-8 rounded-lg border px-2 text-xs bg-background">
                <option value="all">Any topic</option>
                {(topics || []).map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
            <select value={scope} onChange={(e) => onScopeChange(e.target.value)} className="h-8 rounded-lg border px-2 text-xs bg-background">
                <option value="all">Everyone</option>
                <option value="mine">Mine</option>
                <option value="following">Following</option>
                <option value="inbox">Needs response</option>
            </select>
            <input value={searchInput} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search…" className="h-8 flex-1 min-w-[160px] rounded-lg border px-2 text-xs bg-background" />
        </div>
    );
}

export default isAuth(ForumPage, ["admin", "super", "super developer", "employee"]);
