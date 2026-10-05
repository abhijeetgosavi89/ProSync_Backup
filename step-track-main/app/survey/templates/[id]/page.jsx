"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { Reorder, useDragControls } from "framer-motion";
import { ChevronLeft, Save, Plus, Trash2, GripVertical, Star, ListChecks, Type, Eye, AlertTriangle, ChevronDown, ChevronUp, Layers } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { RatingScale, useAccent } from "@/app/components/survey/surveyUi";

const DEFAULT_SCALE = ["Needs Improvement", "Average", "Good", "Very Good", "Excellent"].map((label, i) => ({ value: i + 1, label, short: ["NI", "A", "G", "VG", "E"][i], guide: "" }));
const TYPES = [
    { value: "rating", label: "Rating", icon: Star },
    { value: "single_choice", label: "Choice", icon: ListChecks },
    { value: "text", label: "Text", icon: Type },
];
let uid = 0;
const nid = (p) => `${p}${Date.now().toString(36)}${(uid++).toString(36)}`;
const blankQ = (type = "rating") => ({ _uid: nid("q"), key: "", title: "", prompt: "", type, required: type !== "text", options: type === "single_choice" ? ["", ""] : [], allowOther: false });
const withUids = (t) => ({ ...t, sections: (t.sections || []).map((s) => ({ ...s, _uid: nid("s"), questions: (s.questions || []).map((q) => ({ ...q, _uid: nid("q") })) })) });

/** Form builder: sections + questions on the left, live preview on the right. */
export default function TemplateBuilderPage() {
    const { id } = useParams();
    const isNew = id === "new";
    const router = useRouter();
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccent();
    const [form, setForm] = useState(isNew ? { name: "", description: "", raterLabel: "", subjectLabel: "", includeOverall: true, ratingScale: DEFAULT_SCALE, sections: [{ _uid: nid("s"), key: "s1", title: "Section 1", description: "", questions: [blankQ()] }] } : null);
    const [meta, setMeta] = useState({ version: 1, usedByLaunched: false });
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState(true);
    const [openQ, setOpenQ] = useState(null);
    const [dirty, setDirty] = useState(false);

    useEffect(() => {
        if (isNew || !user?.token) return;
        GetCall(`survey/templates/${id}`, null, user.token, { suppressErrorToast: true })
            .then((r) => { setForm(withUids(r.data.template)); setMeta({ version: r.data.template.version, usedByLaunched: r.data.usedByLaunched }); })
            .catch((err) => { toast.error(err?.response?.data?.message || "Couldn't load the form"); router.push("/survey/templates"); });
    }, [id, isNew, user?.token, router]);

    useEffect(() => {
        const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", h);
        return () => window.removeEventListener("beforeunload", h);
    }, [dirty]);

    const set = (fn) => { setDirty(true); setForm((f) => fn(f)); };
    const setSection = (si, patch) => set((f) => ({ ...f, sections: f.sections.map((s, i) => (i === si ? { ...s, ...patch } : s)) }));
    const setQ = (si, qi, patch) => set((f) => ({ ...f, sections: f.sections.map((s, i) => (i !== si ? s : { ...s, questions: s.questions.map((q, j) => (j === qi ? { ...q, ...patch } : q)) })) }));

    const stats = useMemo(() => {
        const qs = (form?.sections || []).flatMap((s) => s.questions);
        return { total: qs.length, ratings: qs.filter((q) => q.type === "rating").length };
    }, [form]);

    const save = async () => {
        setSaving(true);
        const payload = {
            ...form,
            // Strip the editor-only _uid keys before saving.
            sections: form.sections.map((sec) => { const s = { ...sec }; delete s._uid; return { ...s, questions: s.questions.map((qq) => { const q = { ...qq }; delete q._uid; return { ...q, options: (q.options || []).filter((o) => String(o).trim()) }; }) }; }),
        };
        try {
            const r = isNew
                ? await PostCall("survey/templates", payload, user.token, { suppressErrorToast: true })
                : await PutCall(`survey/templates/${id}`, payload, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || "Saved");
            setDirty(false);
            const newId = r?.data?.template?._id;
            if (newId && newId !== id) router.replace(`/survey/templates/${newId}`);
            else if (r?.data?.template) { setForm(withUids(r.data.template)); setMeta((m) => ({ ...m, version: r.data.template.version })); }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Couldn't save the form");
        } finally { setSaving(false); }
    };

    if (!form) return <SurveyShell title="Form"><Skeleton className="h-[70vh] rounded-2xl" /></SurveyShell>;

    return (
        <SurveyShell
            title={isNew ? "New form" : form.name || "Form"}
            subtitle={<Link href="/survey/templates" className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="h-4 w-4" /> All forms</Link>}
            actions={
                <>
                    <span className="text-xs text-muted-foreground">{stats.total} questions · {stats.ratings} ratings{!isNew ? ` · v${meta.version}` : ""}</span>
                    <Button variant="outline" onClick={() => setPreview((p) => !p)}><Eye className="h-4 w-4 mr-1.5" /> {preview ? "Hide" : "Show"} preview</Button>
                    <Button onClick={save} disabled={saving} className="text-white" style={{ background: accent }}><Save className="h-4 w-4 mr-1.5" /> {saving ? "Saving…" : "Save form"}</Button>
                </>
            }
        >
            {meta.usedByLaunched && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 px-4 py-2.5 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> This form has been used by launched surveys. Saving creates <b className="mx-1">version {meta.version + 1}</b> — those surveys keep the questions they were sent with.
                </div>
            )}

            <div className={`grid gap-5 items-start ${preview ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}>
                {/* Editor */}
                <div className="space-y-4 min-w-0">
                    <section className="rounded-2xl border bg-card p-5 space-y-3">
                        <label className="block space-y-1"><span className="text-xs font-medium text-muted-foreground">Form name *</span>
                            <Input value={form.name} onChange={(e) => set((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Team Leader Feedback" /></label>
                        <label className="block space-y-1"><span className="text-xs font-medium text-muted-foreground">Description</span>
                            <Input value={form.description} onChange={(e) => set((f) => ({ ...f, description: e.target.value }))} placeholder="Who fills it and why" /></label>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">Filled by (rater)</span>
                                <Input value={form.raterLabel} onChange={(e) => set((f) => ({ ...f, raterLabel: e.target.value }))} placeholder="e.g. Junior / Senior" /></label>
                            <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">About (person rated)</span>
                                <Input value={form.subjectLabel} onChange={(e) => set((f) => ({ ...f, subjectLabel: e.target.value }))} placeholder="e.g. Team Leader" /></label>
                        </div>
                        <details className="rounded-xl border p-3">
                            <summary className="cursor-pointer text-sm font-medium text-foreground">Rating scale &amp; guide</summary>
                            <div className="mt-3 space-y-2">
                                {form.ratingScale.map((s, i) => (
                                    <div key={i} className="grid grid-cols-[28px_1fr_2fr] gap-2 items-center">
                                        <span className="text-sm font-bold text-center text-muted-foreground">{i + 1}</span>
                                        <Input value={s.label} onChange={(e) => set((f) => ({ ...f, ratingScale: f.ratingScale.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) }))} className="h-9" />
                                        <Input value={s.guide || ""} placeholder="Guide text shown to raters" onChange={(e) => set((f) => ({ ...f, ratingScale: f.ratingScale.map((x, j) => (j === i ? { ...x, guide: e.target.value } : x)) }))} className="h-9" />
                                    </div>
                                ))}
                            </div>
                        </details>
                    </section>

                    <Reorder.Group axis="y" values={form.sections} onReorder={(v) => set((f) => ({ ...f, sections: v }))} className="space-y-4">
                        {form.sections.map((s, si) => (
                            <SectionEditor key={s._uid} section={s} si={si} accent={accent} soft={soft} openQ={openQ} setOpenQ={setOpenQ}
                                onChange={(patch) => setSection(si, patch)}
                                onQ={(qi, patch) => setQ(si, qi, patch)}
                                onRemove={() => set((f) => ({ ...f, sections: f.sections.filter((_, i) => i !== si) }))}
                                onReorderQ={(qs) => setSection(si, { questions: qs })}
                                onAddQ={(type) => { const q = blankQ(type); setSection(si, { questions: [...s.questions, q] }); setOpenQ(q._uid); }}
                                onRemoveQ={(qi) => setSection(si, { questions: s.questions.filter((_, j) => j !== qi) })}
                            />
                        ))}
                    </Reorder.Group>
                    <Button variant="outline" className="w-full border-dashed" onClick={() => set((f) => ({ ...f, sections: [...f.sections, { _uid: nid("s"), key: `s${f.sections.length + 1}`, title: `Section ${f.sections.length + 1}`, description: "", questions: [blankQ()] }] }))}>
                        <Layers className="h-4 w-4 mr-1.5" /> Add section
                    </Button>
                </div>

                {/* Live preview */}
                {preview && (
                    <aside className="xl:sticky xl:top-4 rounded-2xl border bg-muted/20 p-4 space-y-4 max-h-[calc(100vh-7rem)] overflow-y-auto">
                        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5"><Eye className="h-3.5 w-3.5" /> What raters see</p>
                        {form.sections.map((s, si) => (
                            <div key={s._uid} className="space-y-3">
                                <p className="text-sm font-bold text-foreground">{si + 1}. {s.title}</p>
                                {s.questions.map((q) => (
                                    <div key={q._uid} className="rounded-xl border bg-card p-3">
                                        <p className="text-sm font-semibold text-foreground">{q.title || <span className="text-muted-foreground italic">Untitled question</span>}{!q.required && <span className="ml-1 text-xs font-normal text-muted-foreground">optional</span>}</p>
                                        {q.prompt && <p className="text-xs text-muted-foreground mb-2">{q.prompt}</p>}
                                        {q.type === "rating" && <RatingScale scale={form.ratingScale} value={null} onChange={() => {}} compact name={q.title} />}
                                        {q.type === "single_choice" && <div className="flex flex-wrap gap-1.5 mt-1">{[...q.options.filter(Boolean), ...(q.allowOther ? ["Other…"] : [])].map((o) => <span key={o} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground">{o}</span>)}</div>}
                                        {q.type === "text" && <div className="mt-1 h-14 rounded-lg border bg-background" />}
                                    </div>
                                ))}
                            </div>
                        ))}
                    </aside>
                )}
            </div>
        </SurveyShell>
    );
}

function SectionEditor({ section: s, si, accent, soft, openQ, setOpenQ, onChange, onQ, onRemove, onReorderQ, onAddQ, onRemoveQ }) {
    const controls = useDragControls();
    return (
        <Reorder.Item value={s} dragListener={false} dragControls={controls} className="rounded-2xl border bg-card">
            <div className="flex items-center gap-2 px-4 py-3 border-b" style={{ background: soft }}>
                <button type="button" onPointerDown={(e) => controls.start(e)} className="cursor-grab text-muted-foreground touch-none" aria-label="Drag section"><GripVertical className="h-4 w-4" /></button>
                <span className="text-xs font-bold" style={{ color: accent }}>{si + 1}</span>
                <input value={s.title} onChange={(e) => onChange({ title: e.target.value })} className="flex-1 bg-transparent font-semibold text-foreground outline-none" placeholder="Section title" />
                <button type="button" onClick={onRemove} className="text-muted-foreground hover:text-red-600" aria-label="Remove section"><Trash2 className="h-4 w-4" /></button>
            </div>
            <Reorder.Group axis="y" values={s.questions} onReorder={onReorderQ} className="divide-y">
                {s.questions.map((q, qi) => (
                    <QuestionEditor key={q._uid} q={q} open={openQ === q._uid} onToggle={() => setOpenQ(openQ === q._uid ? null : q._uid)} accent={accent}
                        onChange={(patch) => onQ(qi, patch)} onRemove={() => onRemoveQ(qi)} />
                ))}
            </Reorder.Group>
            <div className="flex flex-wrap gap-1 px-3 py-2 border-t">
                {TYPES.map((t) => <Button key={t.value} size="sm" variant="ghost" className="h-8 text-xs" onClick={() => onAddQ(t.value)}><Plus className="h-3.5 w-3.5 mr-1" /> {t.label}</Button>)}
            </div>
        </Reorder.Item>
    );
}

function QuestionEditor({ q, open, onToggle, onChange, onRemove, accent }) {
    const controls = useDragControls();
    const T = TYPES.find((t) => t.value === q.type) || TYPES[0];
    return (
        <Reorder.Item value={q} dragListener={false} dragControls={controls} className="bg-card">
            <div className="flex items-center gap-2 px-4 py-2.5">
                <button type="button" onPointerDown={(e) => controls.start(e)} className="cursor-grab text-muted-foreground touch-none" aria-label="Drag question"><GripVertical className="h-4 w-4" /></button>
                <T.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                <button type="button" onClick={onToggle} className="flex-1 min-w-0 text-left">
                    <span className={`block truncate text-sm ${q.title ? "text-foreground" : "text-muted-foreground italic"}`}>{q.title || "Untitled question"}</span>
                </button>
                {!q.required && <span className="text-[10px] rounded-full bg-muted px-1.5 text-muted-foreground">optional</span>}
                <button type="button" onClick={onToggle} className="text-muted-foreground" aria-label={open ? "Collapse" : "Expand"}>{open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
                <button type="button" onClick={onRemove} className="text-muted-foreground hover:text-red-600" aria-label="Remove question"><Trash2 className="h-4 w-4" /></button>
            </div>
            {open && (
                <div className="px-4 pb-4 pl-12 space-y-2.5">
                    <div className="flex gap-1 rounded-lg border p-0.5 w-fit">
                        {TYPES.map((t) => (
                            <button key={t.value} type="button" onClick={() => onChange({ type: t.value, options: t.value === "single_choice" && !q.options?.length ? ["", ""] : q.options, required: t.value === "text" ? false : q.required })}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${q.type === t.value ? "text-white" : "text-muted-foreground"}`} style={q.type === t.value ? { background: accent } : undefined}>
                                <t.icon className="h-3.5 w-3.5" /> {t.label}
                            </button>
                        ))}
                    </div>
                    <Input value={q.title} onChange={(e) => onChange({ title: e.target.value })} placeholder="Short title, e.g. Communication" autoFocus />
                    <textarea rows={2} value={q.prompt} onChange={(e) => onChange({ prompt: e.target.value })} placeholder="Full question shown under the title"
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none" />
                    {q.type === "single_choice" && (
                        <div className="space-y-1.5">
                            {q.options.map((o, i) => (
                                <div key={i} className="flex gap-1.5">
                                    <Input value={o} onChange={(e) => onChange({ options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Option ${i + 1}`} className="h-9" />
                                    <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => onChange({ options: q.options.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
                                </div>
                            ))}
                            <div className="flex items-center justify-between">
                                <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => onChange({ options: [...q.options, ""] })}><Plus className="h-3.5 w-3.5 mr-1" /> Option</Button>
                                <label className="flex items-center gap-2 text-xs text-foreground">Allow “Other” <Switch checked={!!q.allowOther} onCheckedChange={(v) => onChange({ allowOther: v })} /></label>
                            </div>
                        </div>
                    )}
                    <label className="flex items-center gap-2 text-xs text-foreground w-fit">Required <Switch checked={!!q.required} onCheckedChange={(v) => onChange({ required: v })} /></label>
                </div>
            )}
        </Reorder.Item>
    );
}
