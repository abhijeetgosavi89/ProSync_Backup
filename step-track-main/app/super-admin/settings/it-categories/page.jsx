"use client";

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { addToast } from "@heroui/toast";
import { Plus, Trash2, ArrowUp, ArrowDown, Save, Loader2, X, Info, Undo2 } from "lucide-react";
import { PutCall } from "@/app/assets/apicall";
import { Switch } from "@/components/ui/switch";
import useItCategories from "@/app/hooks/useItCategories";

/**
 * Settings → IT Categories (Super / Super Developer).
 * The categories and sub-categories an IT task can have. Removing a category only switches it off —
 * tasks that already use it keep their category name.
 */
const blank = () => ({ name: "", color: "#2563EB", subCategories: [], isActive: true });

export default function ItCategoriesPage() {
    const user = useSelector((s) => s.user?.user);
    const isSuper = ["Super", "Super Developer"].includes(user?.userRole);
    const qc = useQueryClient();
    const { categories, defaults, isLoading } = useItCategories({ all: true, enabled: isSuper });
    const [draft, setDraft] = useState(null);
    const [subInput, setSubInput] = useState({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isLoading && draft === null) setDraft(categories.map((c) => ({ ...c, subCategories: [...(c.subCategories || [])], isActive: c.isActive !== false })));
    }, [isLoading, categories, draft]);

    if (!isSuper) return <div className="p-8 text-sm text-slate-500">IT categories are managed by Super users.</div>;
    if (!draft) return <div className="flex items-center gap-2 p-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading IT categories…</div>;

    const set = (i, patch) => setDraft((d) => d.map((c, j) => (j === i ? { ...c, ...patch } : c)));
    const move = (i, dir) => setDraft((d) => {
        const j = i + dir;
        if (j < 0 || j >= d.length) return d;
        const n = [...d];
        [n[i], n[j]] = [n[j], n[i]];
        return n;
    });
    const addSub = (i) => {
        const v = (subInput[i] || "").trim();
        if (!v) return;
        if (!draft[i].subCategories.some((x) => x.toLowerCase() === v.toLowerCase())) set(i, { subCategories: [...draft[i].subCategories, v] });
        setSubInput((s) => ({ ...s, [i]: "" }));
    };

    const save = async () => {
        const names = draft.map((c) => c.name.trim().toLowerCase());
        if (names.some((n) => !n)) return addToast({ title: "Every category needs a name", color: "warning" });
        if (new Set(names).size !== names.length) return addToast({ title: "Two categories have the same name", color: "warning" });
        setSaving(true);
        try {
            // Categories removed from the list are switched off on the server, not deleted.
            const r = await PutCall("it-categories", { categories: draft.map((c) => ({ ...c, name: c.name.trim() })) }, user.token);
            if (r?.data?.categories) {
                setDraft(r.data.categories.map((c) => ({ ...c, subCategories: [...(c.subCategories || [])] })));
                qc.invalidateQueries({ queryKey: ["itCategories"] });
                addToast({ title: "IT categories saved", color: "success" });
            }
        } catch {
            /* toast shown by apicall */
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-bold text-slate-900 dark:text-white">IT Categories</h1>
                    <p className="text-sm text-slate-500">Categories and sub-categories for IT tasks. The category is also the task&apos;s order type, so filters and reports group by it.</p>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setDraft(null)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-slate-50" title="Discard changes">
                        <Undo2 className="h-4 w-4" /> Discard
                    </button>
                    <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
                    </button>
                </div>
            </div>

            {defaults && (
                <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" /> These are the built-in defaults. Nothing is stored until you press Save.
                </div>
            )}

            <div className="space-y-3">
                {draft.map((c, i) => (
                    <section key={c._id || `new-${i}`} className={`rounded-xl border bg-white p-4 shadow-sm dark:bg-slate-900 ${c.isActive ? "border-slate-200 dark:border-slate-800" : "border-dashed border-slate-300 opacity-60"}`}>
                        <div className="flex flex-wrap items-center gap-2">
                            <input type="color" value={c.color || "#2563EB"} onChange={(e) => set(i, { color: e.target.value })} className="h-8 w-8 cursor-pointer rounded border" title="Colour" />
                            <input
                                value={c.name}
                                maxLength={80}
                                onChange={(e) => set(i, { name: e.target.value })}
                                placeholder="Category name"
                                className="h-9 min-w-[200px] flex-1 rounded-md border px-2 text-sm font-semibold"
                            />
                            <label className="flex items-center gap-1.5 text-xs text-slate-500">
                                <Switch checked={c.isActive} onCheckedChange={(v) => set(i, { isActive: v })} /> Active
                            </label>
                            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-30" title="Move up"><ArrowUp className="h-4 w-4" /></button>
                            <button type="button" onClick={() => move(i, 1)} disabled={i === draft.length - 1} className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-30" title="Move down"><ArrowDown className="h-4 w-4" /></button>
                            <button
                                type="button"
                                onClick={() => setDraft((d) => d.filter((_, j) => j !== i))}
                                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                title="Remove (switched off on save; tasks keep their category)"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            {c.subCategories.map((s, k) => (
                                <span key={s} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs" style={{ borderColor: c.color, color: c.color }}>
                                    {s}
                                    <button type="button" onClick={() => set(i, { subCategories: c.subCategories.filter((_, x) => x !== k) })} title="Remove"><X className="h-3 w-3" /></button>
                                </span>
                            ))}
                            <input
                                value={subInput[i] || ""}
                                onChange={(e) => setSubInput((s) => ({ ...s, [i]: e.target.value }))}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSub(i); } }}
                                placeholder="Add sub-category + Enter"
                                maxLength={80}
                                className="h-7 w-48 rounded-md border px-2 text-xs"
                            />
                        </div>
                    </section>
                ))}
            </div>

            <button type="button" onClick={() => setDraft((d) => [...d, blank()])} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-sm hover:bg-slate-50">
                <Plus className="h-4 w-4" /> Add category
            </button>
        </div>
    );
}
