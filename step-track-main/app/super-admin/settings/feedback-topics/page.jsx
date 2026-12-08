"use client";

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import { Plus, Trash2, ArrowUp, ArrowDown, Save, Loader2, X, Info, Undo2, Briefcase, Lightbulb } from "lucide-react";
import { PutCall } from "@/app/assets/apicall";
import { Switch } from "@/components/ui/switch";
import { isManager, useForumTopics } from "../../forum/feedbackConstants";

/**
 * Settings → Feedback Topics (Admin / Super).
 * What Feedback & Ideas posts can be about (ProSync, Office, IT & Tools, Client & Projects…).
 * Removing a topic only switches it off — posts that already use it keep their topic.
 */
const blank = () => ({ name: "", color: "#2563EB", subTopics: [], needsClient: false, isActive: true });
const copy = (list) => list.map((t) => ({ ...t, subTopics: [...(t.subTopics || [])], needsClient: !!t.needsClient, isActive: t.isActive !== false }));

export default function FeedbackTopicsPage() {
    const user = useSelector((s) => s.user?.user);
    const canEdit = isManager(user?.userRole);
    const { topics, refresh } = useForumTopics(canEdit ? user?.token : null, { all: true });
    const [draft, setDraft] = useState(null);
    const [loaded, setLoaded] = useState(false);
    const [subInput, setSubInput] = useState({});
    const [saving, setSaving] = useState(false);

    // useForumTopics starts with the built-in defaults and swaps in the saved list when it arrives.
    useEffect(() => {
        if (!loaded) setDraft(copy(topics));
    }, [topics, loaded]);

    if (!canEdit) return <div className="p-8 text-sm text-muted-foreground">Feedback topics are managed by Admin and Super users.</div>;
    if (!draft) return <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading topics…</div>;

    const touch = () => setLoaded(true); // stop server reloads overwriting edits
    const set = (i, patch) => { touch(); setDraft((d) => d.map((c, j) => (j === i ? { ...c, ...patch } : c))); };
    const move = (i, dir) => { touch(); setDraft((d) => {
        const j = i + dir;
        if (j < 0 || j >= d.length) return d;
        const n = [...d];
        [n[i], n[j]] = [n[j], n[i]];
        return n;
    }); };
    const addSub = (i) => {
        const v = (subInput[i] || "").trim();
        if (!v) return;
        if (!draft[i].subTopics.some((x) => x.toLowerCase() === v.toLowerCase())) set(i, { subTopics: [...draft[i].subTopics, v] });
        setSubInput((s) => ({ ...s, [i]: "" }));
    };

    const save = async () => {
        const names = draft.map((c) => c.name.trim().toLowerCase());
        if (names.some((n) => !n)) return addToast({ title: "Every topic needs a name", color: "warning" });
        if (new Set(names).size !== names.length) return addToast({ title: "Two topics have the same name", color: "warning" });
        setSaving(true);
        try {
            // Topics removed from the list are switched off on the server, not deleted.
            const r = await PutCall("forum/topics", { topics: draft.map((c) => ({ ...c, name: c.name.trim() })) }, user.token);
            const list = r?.data?.data?.topics;
            if (list) {
                setDraft(copy(list));
                setLoaded(true);
                refresh(); // clears the shared cache so the Feedback page picks up the new list
                addToast({ title: "Feedback topics saved", color: "success" });
            }
        } catch {
            /* toast shown by apicall */
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-sm">
                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Lightbulb className="h-5 w-5" /></div>
                    <div>
                        <h1 className="text-xl font-bold">Feedback Topics</h1>
                        <p className="text-sm text-muted-foreground">What posts on Feedback &amp; Ideas can be about. People pick a topic (and optionally a sub-topic) when they post; the left rail counts posts per topic.</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => { setLoaded(false); setDraft(null); refresh(); }} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-muted" title="Discard changes">
                        <Undo2 className="h-4 w-4" /> Discard
                    </button>
                    <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
                    </button>
                </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                Renaming a topic creates a new one — older posts keep the old name. Turn on <b className="mx-1">Client</b> for topics where people should choose which client it is about.
            </div>

            <div className="space-y-3">
                {draft.map((c, i) => (
                    <section key={c._id || `t-${i}`} className={`rounded-xl border bg-card p-4 shadow-sm ${c.isActive ? "" : "border-dashed opacity-60"}`}>
                        <div className="flex flex-wrap items-center gap-2">
                            <input type="color" value={c.color || "#2563EB"} onChange={(e) => set(i, { color: e.target.value })} className="h-8 w-8 cursor-pointer rounded border" title="Colour" />
                            <input
                                value={c.name}
                                maxLength={60}
                                onChange={(e) => set(i, { name: e.target.value })}
                                placeholder="Topic name"
                                className="h-9 min-w-[200px] flex-1 rounded-md border bg-background px-2 text-sm font-semibold"
                            />
                            <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title="Posts under this topic choose a client">
                                <Switch checked={c.needsClient} onCheckedChange={(v) => set(i, { needsClient: v })} /> <Briefcase className="h-3.5 w-3.5" /> Client
                            </label>
                            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Switch checked={c.isActive} onCheckedChange={(v) => set(i, { isActive: v })} /> Active
                            </label>
                            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1.5 hover:bg-muted disabled:opacity-30" title="Move up"><ArrowUp className="h-4 w-4" /></button>
                            <button type="button" onClick={() => move(i, 1)} disabled={i === draft.length - 1} className="rounded p-1.5 hover:bg-muted disabled:opacity-30" title="Move down"><ArrowDown className="h-4 w-4" /></button>
                            <button
                                type="button"
                                onClick={() => { touch(); setDraft((d) => d.filter((_, j) => j !== i)); }}
                                className="rounded p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                                title="Remove (switched off on save; posts keep their topic)"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            {c.subTopics.map((s, k) => (
                                <span key={s} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs" style={{ borderColor: c.color, color: c.color }}>
                                    {s}
                                    <button type="button" onClick={() => set(i, { subTopics: c.subTopics.filter((_, x) => x !== k) })} title="Remove"><X className="h-3 w-3" /></button>
                                </span>
                            ))}
                            <input
                                value={subInput[i] || ""}
                                onChange={(e) => setSubInput((s) => ({ ...s, [i]: e.target.value }))}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSub(i); } }}
                                placeholder="Add sub-topic + Enter"
                                maxLength={60}
                                className="h-7 w-48 rounded-md border bg-background px-2 text-xs"
                            />
                        </div>
                    </section>
                ))}
            </div>

            <button type="button" onClick={() => { touch(); setDraft((d) => [...d, blank()]); }} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-sm hover:bg-muted">
                <Plus className="h-4 w-4" /> Add topic
            </button>
        </div>
    );
}
