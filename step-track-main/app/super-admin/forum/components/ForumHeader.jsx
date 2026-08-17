"use client";
import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MessageSquare, Plus, TrendingUp, CheckCircle2, Bell, Sparkles } from "lucide-react";
import { GetCall, PutCall } from "@/app/assets/apicall";

const CATEGORIES = ["Feedback", "Suggestion", "Bug Report", "Question", "General"];

export default function ForumHeader({ stats, onNewPost, user }) {
    const [notifPrefs, setNotifPrefs] = useState(null);
    const [notifOpen, setNotifOpen] = useState(false);

    useEffect(() => {
        if (!user?.token || !notifOpen) return;
        (async () => {
            try {
                const res = await GetCall("forum/notif-prefs", null, user.token);
                if (res?.data?.success) setNotifPrefs(res.data.data);
            } catch (e) { console.error(e); }
        })();
    }, [user?.token, notifOpen]);

    const updatePref = useCallback(async (key, value) => {
        if (!user?.token) return;
        setNotifPrefs(prev => ({ ...prev, [key]: value }));
        try {
            await PutCall("forum/notif-prefs", { [key]: value }, user.token);
        } catch (e) { console.error(e); }
    }, [user?.token]);

    const toggleCategory = useCallback(async (cat) => {
        if (!notifPrefs) return;
        const cats = notifPrefs.subscribedCategories || [];
        const newCats = cats.includes(cat) ? cats.filter(c => c !== cat) : [...cats, cat];
        updatePref("subscribedCategories", newCats);
    }, [notifPrefs, updatePref]);

    return (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-6 shadow-2xl">
            <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg%20width%3D%2260%22%20height%3D%2260%22%20viewBox%3D%220%200%2060%2060%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cg%20fill%3D%22none%22%20fill-rule%3D%22evenodd%22%3E%3Cg%20fill%3D%22%23fff%22%20fill-opacity%3D%220.05%22%3E%3Cpath%20d%3D%22M36%2034v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6%2034v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6%204V0H4v4H0v2h4v4h2V6h4V4H6z%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fsvg%3E')] opacity-30" />

            <div className="relative z-10 flex items-center justify-between flex-wrap gap-4">
                <div>
                    <div className="flex items-center gap-3 mb-1">
                        <Sparkles className="w-7 h-7 text-yellow-300" />
                        <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
                            Feedback & Suggestions
                        </h1>
                    </div>
                    <p className="text-violet-200 text-sm ml-10">Share ideas, report issues, and help us improve</p>
                </div>

                <div className="flex items-center gap-3">
                    {/* Stats Pills */}
                    {stats && (
                        <div className="hidden md:flex items-center gap-2">
                            <Badge className="bg-white/15 hover:bg-white/25 text-white border-white/20 backdrop-blur-sm gap-1.5 px-3 py-1.5">
                                <MessageSquare className="w-3.5 h-3.5" />
                                {stats.totalPosts} Posts
                            </Badge>
                            <Badge className="bg-white/15 hover:bg-white/25 text-white border-white/20 backdrop-blur-sm gap-1.5 px-3 py-1.5">
                                <TrendingUp className="w-3.5 h-3.5" />
                                {stats.activeToday} Today
                            </Badge>
                            <Badge className="bg-white/15 hover:bg-white/25 text-white border-white/20 backdrop-blur-sm gap-1.5 px-3 py-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {stats.resolvedCount} Resolved
                            </Badge>
                        </div>
                    )}

                    {/* Notification Settings */}
                    <Popover open={notifOpen} onOpenChange={setNotifOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className="text-white hover:bg-white/15 rounded-xl">
                                <Bell className="w-5 h-5" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80 p-4" align="end">
                            <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
                                <Bell className="w-4 h-4" /> Forum Notifications
                            </h3>
                            {notifPrefs && (
                                <div className="space-y-3">
                                    {[
                                        { key: "notifyOnReply", label: "Replies to my posts" },
                                        { key: "notifyOnReaction", label: "Reactions on my posts" },
                                        { key: "notifyOnPinned", label: "My post pinned" },
                                        { key: "notifyOnResolved", label: "My post resolved" },
                                    ].map(item => (
                                        <div key={item.key} className="flex items-center justify-between">
                                            <Label className="text-xs cursor-pointer">{item.label}</Label>
                                            <Switch
                                                checked={notifPrefs[item.key] !== false}
                                                onCheckedChange={(v) => updatePref(item.key, v)}
                                            />
                                        </div>
                                    ))}
                                    <div className="pt-2 border-t">
                                        <Label className="text-xs font-semibold text-muted-foreground">New posts in categories:</Label>
                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                            {CATEGORIES.map(cat => (
                                                <button
                                                    key={cat}
                                                    onClick={() => toggleCategory(cat)}
                                                    className={`text-[10px] px-2 py-1 rounded-full border transition-all ${
                                                        (notifPrefs.subscribedCategories || []).includes(cat)
                                                            ? "bg-violet-100 border-violet-300 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
                                                            : "bg-muted/50 border-muted text-muted-foreground hover:bg-muted"
                                                    }`}
                                                >
                                                    {cat}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </PopoverContent>
                    </Popover>

                    {/* New Post Button */}
                    <Button
                        onClick={onNewPost}
                        className="bg-white text-violet-700 hover:bg-violet-50 font-bold shadow-lg shadow-black/10 gap-2 rounded-xl"
                    >
                        <Plus className="w-4 h-4" /> New Post
                    </Button>
                </div>
            </div>
        </div>
    );
}
