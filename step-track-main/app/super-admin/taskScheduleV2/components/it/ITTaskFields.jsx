"use client";

/**
 * IT task fields for the main task editor (IT on the Design engine).
 *  - ITTaskFields: Category + Sub-category (two grid cells)
 *  - ITSubTasksEditor: full-width list of sub-tasks with progress
 * Both are controlled: they read `value` and report changes through `onChange(patch)`.
 */
import { Plus, Trash2, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";

const selectCls =
    "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
const SUB_STATUSES = ["Open", "In Progress", "Done"];

export const subTaskProgress = (subTasks = []) => {
    const list = (subTasks || []).filter((s) => (s?.title || "").trim());
    const done = list.filter((s) => s.status === "Done").length;
    return { done, total: list.length, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
};

export default function ITTaskFields({ categories = [], value = {}, error, onChange }) {
    const active = categories.filter((c) => c.isActive !== false);
    const cat = active.find((c) => c.name === value.itCategory) || categories.find((c) => c.name === value.itCategory);
    const subs = cat?.subCategories || [];
    return (
        <>
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                    Category <span className="text-red-500">*</span>
                </label>
                <select
                    className={cn(selectCls, error && "border-red-500 bg-red-50 dark:bg-red-950/20")}
                    value={value.itCategory || ""}
                    onChange={(e) => onChange({ itCategory: e.target.value, itSubCategory: "" })}
                >
                    <option value="">Choose a category…</option>
                    {active.map((c) => (
                        <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                    {value.itCategory && !active.some((c) => c.name === value.itCategory) && (
                        <option value={value.itCategory}>{value.itCategory}</option>
                    )}
                </select>
                {error && <p className="text-[11px] text-red-600">{error}</p>}
            </div>
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Sub-category</label>
                <select
                    className={selectCls}
                    value={value.itSubCategory || ""}
                    disabled={!value.itCategory}
                    onChange={(e) => onChange({ itSubCategory: e.target.value })}
                >
                    <option value="">—</option>
                    {subs.map((s) => (
                        <option key={s} value={s}>{s}</option>
                    ))}
                    {value.itSubCategory && !subs.includes(value.itSubCategory) && (
                        <option value={value.itSubCategory}>{value.itSubCategory}</option>
                    )}
                </select>
            </div>
        </>
    );
}

export function ITSubTasksEditor({ categories = [], value = {}, employees = [], onChange }) {
    const list = value.subTasks || [];
    const cat = categories.find((c) => c.name === value.itCategory);
    const subs = cat?.subCategories || [];
    const { done, total, pct } = subTaskProgress(list);
    const people = (employees || [])
        .map((e) => ({ id: String(e?._id || ""), name: e?.name || `${e?.firstName || ""} ${e?.lastName || ""}`.trim() }))
        .filter((p) => p.id);

    const setAt = (i, patch) => onChange({ subTasks: list.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
    const add = () => onChange({ subTasks: [...list, { title: "", subCategory: "", status: "Open", due: null, hours: 0 }] });
    const remove = (i) => onChange({ subTasks: list.filter((_, j) => j !== i) });

    return (
        <div className="lg:col-span-4 space-y-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-3">
            <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-emerald-600" />
                <span className="text-xs font-semibold">Sub-tasks</span>
                {total > 0 && (
                    <>
                        <div className="h-1.5 w-28 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[11px] text-muted-foreground">{done}/{total} done</span>
                    </>
                )}
                <button
                    type="button"
                    onClick={add}
                    className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted"
                >
                    <Plus className="h-3.5 w-3.5" /> Add sub-task
                </button>
            </div>
            {list.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">Optional — split the job into smaller steps (e.g. set up laptop, install CAD, create email).</p>
            ) : (
                <div className="space-y-1.5">
                    {list.map((s, i) => (
                        <div key={s._id || i} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                                className={cn(selectCls, "col-span-12 md:col-span-4", s.status === "Done" && "line-through text-muted-foreground")}
                                placeholder={`Sub-task ${i + 1}`}
                                value={s.title || ""}
                                maxLength={200}
                                onChange={(e) => setAt(i, { title: e.target.value })}
                            />
                            <select
                                className={cn(selectCls, "col-span-6 md:col-span-2")}
                                value={s.subCategory || ""}
                                onChange={(e) => setAt(i, { subCategory: e.target.value })}
                                title="Sub-category"
                            >
                                <option value="">Sub-category</option>
                                {subs.map((x) => <option key={x} value={x}>{x}</option>)}
                                {s.subCategory && !subs.includes(s.subCategory) && <option value={s.subCategory}>{s.subCategory}</option>}
                            </select>
                            <select
                                className={cn(selectCls, "col-span-6 md:col-span-2")}
                                value={s.assigneeId ? String(s.assigneeId) : ""}
                                onChange={(e) => {
                                    const p = people.find((x) => x.id === e.target.value);
                                    setAt(i, { assigneeId: p?.id || null, assigneeName: p?.name || "" });
                                }}
                                title="Assignee (people on this task)"
                            >
                                <option value="">Anyone</option>
                                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                {s.assigneeId && !people.some((p) => p.id === String(s.assigneeId)) && (
                                    <option value={String(s.assigneeId)}>{s.assigneeName || "Assignee"}</option>
                                )}
                            </select>
                            <select
                                className={cn(selectCls, "col-span-4 md:col-span-1 px-1")}
                                value={s.status || "Open"}
                                onChange={(e) => setAt(i, { status: e.target.value, doneAt: e.target.value === "Done" ? (s.doneAt || new Date().toISOString()) : null })}
                            >
                                {SUB_STATUSES.map((x) => <option key={x} value={x}>{x}</option>)}
                            </select>
                            <input
                                type="date"
                                className={cn(selectCls, "col-span-4 md:col-span-2 px-1")}
                                value={s.due ? String(s.due).slice(0, 10) : ""}
                                onChange={(e) => setAt(i, { due: e.target.value || null })}
                                title="Due"
                            />
                            <div className="col-span-4 md:col-span-1 flex items-center gap-1">
                                <input
                                    type="number"
                                    min={0}
                                    step={0.25}
                                    className={cn(selectCls, "px-1")}
                                    value={s.hours ?? 0}
                                    onChange={(e) => setAt(i, { hours: e.target.value })}
                                    title="Hours"
                                />
                                <button type="button" onClick={() => remove(i)} className="p-1 text-muted-foreground hover:text-red-600" title="Remove">
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
