"use client";

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import { Plus, Trash2, ArrowUp, ArrowDown, Save, Loader2, Info, Undo2, CalendarClock } from "lucide-react";
import { PutCall } from "@/app/assets/apicall";
import { Switch } from "@/components/ui/switch";
import { useDueDateReasons } from "@/app/hooks/useDueDateReasons";

/**
 * Settings → Due Date Reasons (Super).
 * The list people choose from when they change a task's Due Date or Client End Date.
 * Removing a reason only switches it off: older history entries keep their text.
 */
const copy = (list) => list.map((r) => ({ name: r.name, isActive: r.isActive !== false }));

export default function DueDateReasonsPage() {
    const user = useSelector((s) => s.user?.user);
    const canEdit = ["Super", "Super Developer"].includes(user?.userRole); // the server allows only these roles to save
    const { reasons, refresh } = useDueDateReasons({ all: true, enabled: canEdit });
    const [draft, setDraft] = useState(null);
    const [touched, setTouched] = useState(false);
    const [saving, setSaving] = useState(false);
    const [text, setText] = useState("");

    // Start from the saved list; once the user edits, server reloads never overwrite their changes.
    useEffect(() => {
        if (!touched) setDraft(copy(reasons));
    }, [reasons, touched]);

    if (!canEdit) return <div className="p-8 text-sm text-muted-foreground">Due date reasons are managed by Super users.</div>;
    if (!draft) return <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading reasons…</div>;

    const edit = (fn) => { setTouched(true); setDraft(fn); };
    const set = (i, patch) => edit((d) => d.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const move = (i, dir) => edit((d) => {
        const j = i + dir;
        if (j < 0 || j >= d.length) return d;
        const n = [...d];
        [n[i], n[j]] = [n[j], n[i]];
        return n;
    });
    const add = () => {
        const v = text.trim().replace(/\s+/g, " ");
        if (!v) return;
        if (draft.some((r) => r.name.toLowerCase() === v.toLowerCase())) return addToast({ title: "That reason is already in the list", color: "warning" });
        edit((d) => [...d, { name: v, isActive: true }]);
        setText("");
    };

    const save = async () => {
        const names = draft.map((r) => r.name.trim().toLowerCase());
        if (names.some((n) => !n)) return addToast({ title: "Every reason needs a name", color: "warning" });
        if (new Set(names).size !== names.length) return addToast({ title: "Two reasons have the same name", color: "warning" });
        if (!draft.some((r) => r.isActive)) return addToast({ title: "Keep at least one reason active", color: "warning" });
        setSaving(true);
        try {
            const r = await PutCall("due-date-reasons", { reasons: draft.map((x) => ({ name: x.name.trim(), isActive: x.isActive })) }, user.token);
            if (r?.data?.reasons) {
                setDraft(copy(r.data.reasons));
                setTouched(false);
                refresh(); // the task editor picks the new list up straight away
                addToast({ title: "Due date reasons saved", color: "success" });
            }
        } catch {
            /* toast shown by apicall */
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-sm">
                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><CalendarClock className="h-5 w-5" /></div>
                    <div>
                        <h1 className="text-xl font-bold">Due Date Reasons</h1>
                        <p className="text-sm text-muted-foreground">Shown as a drop-down when someone changes a task&apos;s Due Date or Client End Date. The choice is saved in the task history.</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => { setTouched(false); refresh(); }} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-muted" title="Discard changes">
                        <Undo2 className="h-4 w-4" /> Discard
                    </button>
                    <button type="button" onClick={save} disabled={saving || !touched} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
                    </button>
                </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                New reasons appear in the Edit Task drop-down within a minute of saving (or straight away after a refresh). Switching a reason off hides it from the drop-down; tasks that already used it keep it in their history.
            </div>

            <div className="space-y-2">
                {draft.map((r, i) => (
                    <div key={`${r.name}-${i}`} className={`flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 shadow-sm ${r.isActive ? "" : "border-dashed opacity-60"}`}>
                        <input
                            value={r.name}
                            maxLength={120}
                            onChange={(e) => set(i, { name: e.target.value })}
                            className="h-9 min-w-[220px] flex-1 rounded-md border bg-background px-2 text-sm font-medium"
                        />
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Switch checked={r.isActive} onCheckedChange={(v) => set(i, { isActive: v })} /> Active
                        </label>
                        <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1.5 hover:bg-muted disabled:opacity-30" title="Move up"><ArrowUp className="h-4 w-4" /></button>
                        <button type="button" onClick={() => move(i, 1)} disabled={i === draft.length - 1} className="rounded p-1.5 hover:bg-muted disabled:opacity-30" title="Move down"><ArrowDown className="h-4 w-4" /></button>
                        <button type="button" onClick={() => edit((d) => d.filter((_, j) => j !== i))} className="rounded p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600" title="Remove (switched off on save)">
                            <Trash2 className="h-4 w-4" />
                        </button>
                    </div>
                ))}
            </div>

            <div className="flex items-center gap-2">
                <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
                    placeholder="Add a reason, then press Enter"
                    maxLength={120}
                    className="h-9 flex-1 rounded-md border bg-background px-3 text-sm"
                />
                <button type="button" onClick={add} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-sm hover:bg-muted">
                    <Plus className="h-4 w-4" /> Add reason
                </button>
            </div>
        </div>
    );
}
