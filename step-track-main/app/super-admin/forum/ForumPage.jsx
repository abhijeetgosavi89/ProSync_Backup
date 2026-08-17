"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { GetCall, PostCall, PutCall, DeleteCall, PatchCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import ForumHeader from "./components/ForumHeader";
import ForumPostList from "./components/ForumPostList";
import ForumPostDetail from "./components/ForumPostDetail";
import ForumNewPostDialog from "./components/ForumNewPostDialog";

function ForumPage() {
    const user = useSelector((state) => state.user.user);

    // State
    const [posts, setPosts] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState(null);
    const [category, setCategory] = useState("all");
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState("latest");
    const [selectedPost, setSelectedPost] = useState(null);
    const [selectedPostReplies, setSelectedPostReplies] = useState([]);
    const [detailLoading, setDetailLoading] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);

    const searchTimer = useRef(null);
    const [searchInput, setSearchInput] = useState("");

    // Debounced search
    const handleSearchInput = useCallback((val) => {
        setSearchInput(val);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => { setSearch(val); setPage(1); }, 400);
    }, []);

    // Fetch posts
    const fetchPosts = useCallback(async () => {
        if (!user?.token) return;
        setLoading(true);
        try {
            const params = { page, limit: 20, sort };
            if (category !== "all") params.category = category;
            if (search) params.search = search;
            const res = await GetCall("forum/posts", params, user.token);
            if (res?.data?.success) {
                setPosts(res.data.data.posts || []);
                setTotalCount(res.data.data.totalCount || 0);
            }
        } catch (e) { console.error("Failed to fetch posts:", e); }
        finally { setLoading(false); }
    }, [user?.token, page, category, search, sort]);

    // Fetch stats
    const fetchStats = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("forum/stats", null, user.token);
            if (res?.data?.success) setStats(res.data.data);
        } catch (e) { console.error("Failed to fetch stats:", e); }
    }, [user?.token]);

    useEffect(() => { fetchPosts(); }, [fetchPosts]);
    useEffect(() => { fetchStats(); }, [fetchStats]);

    // Open post detail
    const openPost = useCallback(async (post) => {
        if (!user?.token) return;
        setSelectedPost(post);
        setDetailLoading(true);
        try {
            const res = await GetCall(`forum/posts/${post._id}`, null, user.token);
            if (res?.data?.success) {
                setSelectedPost(res.data.data.post);
                setSelectedPostReplies(res.data.data.replies || []);
            }
        } catch (e) { console.error("Failed to load post:", e); }
        finally { setDetailLoading(false); }
    }, [user?.token]);

    // Create post
    const handleCreatePost = useCallback(async (formData) => {
        if (!user?.token) return;
        try {
            const res = await PostCall("forum/posts", formData, user.token);
            if (res?.data?.success) {
                toast.success("Post created!");
                setCreateOpen(false);
                fetchPosts();
                fetchStats();
                return true;
            }
        } catch (e) { toast.error("Failed to create post"); }
        return false;
    }, [user?.token, fetchPosts, fetchStats]);

    // Reply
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

    // Reaction
    const handleReaction = useCallback(async (postId, emoji) => {
        if (!user?.token) return;
        try {
            const res = await PostCall(`forum/posts/${postId}/react`, { emoji }, user.token);
            if (res?.data?.success) {
                const newReactions = res.data.data.reactions;
                setPosts(prev => prev.map(p => p._id === postId ? { ...p, reactions: newReactions } : p));
                if (selectedPost?._id === postId) setSelectedPost(prev => ({ ...prev, reactions: newReactions }));
                setSelectedPostReplies(prev => prev.map(r => r._id === postId ? { ...r, reactions: newReactions } : r));
            }
        } catch (e) { console.error("Reaction failed:", e); }
    }, [user?.token, selectedPost]);

    // Delete
    const handleDelete = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await DeleteCall(`forum/posts/${postId}`, {}, user.token);
            if (res?.data?.success) {
                toast.success("Post deleted");
                if (selectedPost?._id === postId) { setSelectedPost(null); setSelectedPostReplies([]); }
                fetchPosts(); fetchStats();
            }
        } catch (e) { toast.error("Failed to delete"); }
    }, [user?.token, selectedPost, fetchPosts, fetchStats]);

    // Pin
    const handlePin = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/pin`, {}, user.token);
            if (res?.data?.success) { toast.success(res.data.data.isPinned ? "Post pinned" : "Post unpinned"); fetchPosts(); }
        } catch (e) { toast.error("Failed to pin"); }
    }, [user?.token, fetchPosts]);

    // Resolve
    const handleResolve = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/resolve`, {}, user.token);
            if (res?.data?.success) { toast.success(res.data.data.isResolved ? "Marked resolved" : "Unmarked"); fetchPosts(); }
        } catch (e) { toast.error("Failed to resolve"); }
    }, [user?.token, fetchPosts]);

    // Hide
    const handleHide = useCallback(async (postId) => {
        if (!user?.token) return;
        try {
            const res = await PatchCall(`forum/posts/${postId}/hide`, {}, user.token);
            if (res?.data?.success) { toast.success(res.data.data.isHidden ? "Post hidden" : "Post visible"); fetchPosts(); }
        } catch (e) { toast.error("Failed to hide"); }
    }, [user?.token, fetchPosts]);

    // Edit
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

    return (
        <div className="p-4 md:p-6 max-w-[1600px] mx-auto space-y-5 min-h-screen">
            <ForumHeader
                stats={stats}
                onNewPost={() => setCreateOpen(true)}
                user={user}
            />

            <div className="flex gap-5 h-[calc(100vh-260px)]">
                <ForumPostList
                    posts={posts}
                    loading={loading}
                    totalCount={totalCount}
                    page={page}
                    onPageChange={setPage}
                    category={category}
                    onCategoryChange={(c) => { setCategory(c); setPage(1); }}
                    searchInput={searchInput}
                    onSearchChange={handleSearchInput}
                    sort={sort}
                    onSortChange={(s) => { setSort(s); setPage(1); }}
                    onSelect={openPost}
                    selectedId={selectedPost?._id}
                    onReaction={handleReaction}
                    userId={user?._id}
                />

                <ForumPostDetail
                    post={selectedPost}
                    replies={selectedPostReplies}
                    loading={detailLoading}
                    onClose={() => { setSelectedPost(null); setSelectedPostReplies([]); }}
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
                />
            </div>

            <ForumNewPostDialog
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreate={handleCreatePost}
            />
        </div>
    );
}

export default isAuth(ForumPage, ["admin", "super", "super developer", "employee"]);
