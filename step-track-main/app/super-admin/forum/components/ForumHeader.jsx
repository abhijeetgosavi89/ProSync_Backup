"use client";
import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MessageSquare, Plus, TrendingUp, CheckCircle2, Bell, Lightbulb } from "lucide-react";
import { GetCall, PutCall } from "@/app/assets/apicall";

import { TYPES as CATEGORIES, typeLabel } from "../feedbackConstants";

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
        <div className="flex items-center justify-between flex-wrap gap-3 rounded-2xl border bg-card/80 backdrop-blur px-4 py-3 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <Lightbulb className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                    <h1 className="text-lg md:text-xl font-bold tracking-tight">Feedback &amp; Ideas</h1>
                    <p className="text-xs text-muted-foreground truncate">Ideas, problems, tool requests and feedback — for ProSync, the office, IT, clients or the way we work</p>
                </div>
            </div>

                <div className="flex items-center gap-2">
                    {stats && (
                        <div className="hidden md:flex items-center gap-1.5">
                            <Badge variant="secondary" className="gap-1.5 px-2.5 py-1 font-medium">
                                <MessageSquare className="w-3.5 h-3.5" />
                                {stats.totalPosts} posts
                            </Badge>
                            <Badge variant="secondary" className="gap-1.5 px-2.5 py-1 font-medium">
                                <TrendingUp className="w-3.5 h-3.5" />
                                {stats.activeToday} today
                            </Badge>
                            <Badge variant="secondary" className="gap-1.5 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {stats.resolvedCount} done
                            </Badge>
                        </div>
                    )}
                    <span className="hidden xl:inline text-[11px] text-muted-foreground" title="Keyboard shortcuts">
                        <kbd className="rounded border px-1">/</kbd> search · <kbd className="rounded border px-1">n</kbd> new · <kbd className="rounded border px-1">j</kbd>/<kbd className="rounded border px-1">k</kbd> move
                    </span>

                    {/* Notification Settings */}
                    <Popover open={notifOpen} onOpenChange={setNotifOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="icon" className="rounded-xl h-9 w-9" title="Notification settings">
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
                                        { key: "notifyOnResolved", label: "Status changes & official responses" },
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
                                                            ? "bg-primary/10 border-primary/40 text-primary"
                                                            : "bg-muted/50 border-muted text-muted-foreground hover:bg-muted"
                                                    }`}
                                                >
                                                    {typeLabel(cat)}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </PopoverContent>
                    </Popover>

                    {/* New Post Button */}
                    <Button onClick={onNewPost} className="font-semibold gap-2 rounded-xl h-9">
                        <Plus className="w-4 h-4" /> New post
                    </Button>
                </div>
        </div>
    );
}
