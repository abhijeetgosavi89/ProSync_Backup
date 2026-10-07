"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { Plus, Trash2, ArrowUp, ArrowDown, Save, RotateCcw, Wand2, Users, Info, ArrowRight, Search, X } from "lucide-react";
import { GetCall, PutCall } from "@/app/assets/apicall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { useAccent } from "@/app/components/survey/surveyUi";

const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/\s*[-–]\s*/g, " - ");
const GROUP_TONES = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#ef4444"];

/**
 * Form routing — which 360° form a rater fills about someone, by designation.
 * 1) Designation groups (rank 1 = most senior). 2) Rater group × person group → form.
 * Empty cells use the closest form automatically.
 */
export default function SurveyRoutingPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccent();
    const [data, setData] = useState(null);
    const [groups, setGroups] = useState([]);
    const [rules, setRules] = useState({}); // "rater|subject" → seriesId
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [q, setQ] = useState("");

    const load = () => GetCall("survey/routing", null, user.token, { suppressErrorToast: true })
        .then((r) => {
            const d = r?.data || {};
            setData(d);
            setGroups([...(d.groups || [])].sort((a, b) => a.rank - b.rank));
            setRules(Object.fromEntries((d.rules || []).map((x) => [`${x.raterGroup}|${x.subjectGroup}`, String(x.seriesId)])));
            setDirty(false);
        })
        .catch((e) => { toast.error(e?.response?.data?.message || "Couldn't load form routing"); setData({ error: true }); });
    useEffect(() => { if (user?.token) load(); }, [user?.token]); // eslint-disable-line react-hooks/exhaustive-deps

    const mark = () => setDirty(true);
    const groupOfDesig = useMemo(() => {
        const m = new Map();
        groups.forEach((g, i) => g.designations.forEach((d) => m.set(norm(d), i)));
        return m;
    }, [groups]);
    const designations = data?.designations || [];
    const unassigned = designations.filter((d) => !groupOfDesig.has(norm(d.name)) && d.active !== false);
    const forms = data?.forms || [];
    const formName = (sid) => forms.find((f) => f.seriesId === sid)?.name;

    const moveDesig = (name, toIdx) => {
        setGroups((gs) => gs.map((g, i) => {
            const without = g.designations.filter((d) => norm(d) !== norm(name));
            return i === toIdx ? { ...g, designations: [...without, name] } : { ...g, designations: without };
        }));
        mark();
    };
    const removeDesig = (gi, name) => { setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, designations: g.designations.filter((d) => d !== name) } : g))); mark(); };
    const moveGroup = (i, dir) => {
        setGroups((gs) => {
            const a = [...gs]; const j = i + dir;
            if (j < 0 || j >= a.length) return gs;
            [a[i], a[j]] = [a[j], a[i]];
            return a.map((g, k) => ({ ...g, rank: k + 1 }));
        });
        mark();
    };
    const addGroup = () => {
        const n = groups.length + 1;
        setGroups((gs) => [...gs, { key: `group_${Date.now().toString(36)}`, label: `Group ${n}`, rank: n, designations: [] }]);
        mark();
    };
    const deleteGroup = (i) => {
        const key = groups[i].key;
        setGroups((gs) => gs.filter((_, k) => k !== i).map((g, k) => ({ ...g, rank: k + 1 })));
        setRules((rs) => Object.fromEntries(Object.entries(rs).filter(([k]) => !k.split("|").includes(key))));
        mark();
    };

    const save = async () => {
        setSaving(true);
        try {
            const body = {
                groups: groups.map((g, i) => ({ ...g, rank: i + 1 })),
                rules: Object.entries(rules).filter(([, sid]) => sid).map(([k, seriesId]) => { const [raterGroup, subjectGroup] = k.split("|"); return { raterGroup, subjectGroup, seriesId }; }),
            };
            const r = await PutCall("survey/routing", body, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || "Saved", { description: "New and draft surveys use these rules. Launched surveys keep their forms." });
            await load();
        } catch (e) { toast.error(e?.response?.data?.message || "Couldn't save"); }
        finally { setSaving(false); }
    };

    if (!data) return <SurveyShell title="Form routing"><Skeleton className="h-[60vh] rounded-2xl" /></SurveyShell>;

    return (
        <SurveyShell
            title="Form routing"
            subtitle="Which form a rater fills about someone is picked from their designations. Change groups and rules here."
            actions={
                <div className="flex gap-2">
                    {dirty && <Button variant="outline" onClick={load} disabled={saving}><RotateCcw className="h-4 w-4 mr-1.5" /> Discard</Button>}
                    <Button onClick={save} disabled={!dirty || saving} className="text-white" style={{ background: accent }}><Save className="h-4 w-4 mr-1.5" /> {saving ? "Saving…" : "Save changes"}</Button>
                </div>
            }
        >
            {data.isDefault && (
                <p className="rounded-xl border px-4 py-2.5 text-sm text-foreground flex items-center gap-2" style={{ background: soft }}>
                    <Wand2 className="h-4 w-4 shrink-0" style={{ color: accent }} /> Using the standard setup. Adjust anything below and save to make it yours.
                </p>
            )}

            {/* 1. Groups */}
            <section className="rounded-2xl border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                        <p className="font-semibold text-foreground">1. Designation groups</p>
                        <p className="text-xs text-muted-foreground">Top = most senior. Used for rules below and to find the closest form for peers or unusual pairs.</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={addGroup}><Plus className="h-4 w-4 mr-1" /> Add group</Button>
                </div>

                <div className="grid gap-3 lg:grid-cols-3">
                    {groups.map((g, i) => {
                        const tone = GROUP_TONES[i % GROUP_TONES.length];
                        const people = g.designations.reduce((n, d) => n + (designations.find((x) => norm(x.name) === norm(d))?.people || 0), 0);
                        return (
                            <div key={g.key} className="rounded-2xl border p-3 space-y-2" style={{ borderTop: `3px solid ${tone}` }}>
                                <div className="flex items-center gap-2">
                                    <span className="h-6 w-6 shrink-0 rounded-full text-[11px] font-bold text-white flex items-center justify-center" style={{ background: tone }}>{i + 1}</span>
                                    <Input value={g.label} onChange={(e) => { const v = e.target.value; setGroups((gs) => gs.map((x, k) => (k === i ? { ...x, label: v } : x))); mark(); }} className="h-8 font-semibold" aria-label="Group name" />
                                    <button type="button" onClick={() => moveGroup(i, -1)} disabled={i === 0} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="More senior"><ArrowUp className="h-4 w-4" /></button>
                                    <button type="button" onClick={() => moveGroup(i, 1)} disabled={i === groups.length - 1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Less senior"><ArrowDown className="h-4 w-4" /></button>
                                    {groups.length > 1 && <button type="button" onClick={() => deleteGroup(i)} className="p-1 text-muted-foreground hover:text-red-600" aria-label="Delete group"><Trash2 className="h-4 w-4" /></button>}
                                </div>
                                <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {g.designations.length} designation(s) · {people} people</p>
                                <div className="flex flex-wrap gap-1.5 min-h-[32px]">
                                    {g.designations.map((d) => {
                                        const info = designations.find((x) => norm(x.name) === norm(d));
                                        return (
                                            <span key={d} className="group inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-foreground" style={{ borderColor: `${tone}66`, background: `${tone}12` }}>
                                                {d}{info?.level != null && <span className="text-[10px] text-muted-foreground">L{info.level}</span>}
                                                <select aria-label={`Move ${d}`} value={i} onChange={(e) => moveDesig(d, Number(e.target.value))} className="w-4 bg-transparent text-[10px] text-muted-foreground cursor-pointer" title="Move to another group">
                                                    {groups.map((x, k) => <option key={x.key} value={k}>{x.label}</option>)}
                                                </select>
                                                <button type="button" onClick={() => removeDesig(i, d)} className="text-muted-foreground hover:text-red-600" aria-label={`Remove ${d}`}><X className="h-3 w-3" /></button>
                                            </span>
                                        );
                                    })}
                                    {!g.designations.length && <span className="text-xs text-muted-foreground">No designations yet</span>}
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="rounded-xl border border-dashed p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <p className="text-sm font-medium text-foreground">Not in a group ({unassigned.length})</p>
                        <div className="relative w-56"><Search className="h-4 w-4 absolute left-2.5 top-2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" className="pl-8 h-8" /></div>
                    </div>
                    {!unassigned.length ? <p className="text-xs text-muted-foreground">Every active designation is in a group. 🎉</p> : (
                        <>
                            <div className="flex flex-wrap gap-1.5">
                                {unassigned.filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase())).map((d) => (
                                    <span key={d.name} className="inline-flex items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-xs text-foreground">
                                        {d.name}{d.level != null && <span className="text-[10px] text-muted-foreground">L{d.level}</span>}<span className="text-[10px] text-muted-foreground">· {d.people}</span>
                                        <select aria-label={`Add ${d.name} to a group`} value="" onChange={(e) => e.target.value !== "" && moveDesig(d.name, Number(e.target.value))} className="bg-transparent text-[10px] font-medium cursor-pointer" style={{ color: accent }}>
                                            <option value="">Add to…</option>
                                            {groups.map((x, k) => <option key={x.key} value={k}>{x.label}</option>)}
                                        </select>
                                    </span>
                                ))}
                            </div>
                            <p className="mt-2 text-[11px] text-muted-foreground flex items-center gap-1"><Info className="h-3.5 w-3.5" /> Ungrouped designations are placed in the group with the nearest level, and their pairs are marked as a closest-form guess.</p>
                        </>
                    )}
                </div>
            </section>

            {/* 2. Rules */}
            <section className="rounded-2xl border bg-card p-5 space-y-3">
                <div>
                    <p className="font-semibold text-foreground">2. Which form to use</p>
                    <p className="text-xs text-muted-foreground">Rows are the rater, columns the person being rated. Leave a cell on “Closest form” and the nearest rule is used.</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm border-separate border-spacing-1">
                        <thead>
                            <tr>
                                <th className="text-left text-[11px] font-medium text-muted-foreground px-2">Rater ↓ · Person rated →</th>
                                {groups.map((g, i) => <th key={g.key} className="text-left px-2 py-1"><span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground"><span className="h-2.5 w-2.5 rounded-full" style={{ background: GROUP_TONES[i % GROUP_TONES.length] }} />{g.label}</span></th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {groups.map((r, ri) => (
                                <tr key={r.key}>
                                    <td className="px-2 py-1 whitespace-nowrap"><span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground"><span className="h-2.5 w-2.5 rounded-full" style={{ background: GROUP_TONES[ri % GROUP_TONES.length] }} />{r.label}</span></td>
                                    {groups.map((s) => {
                                        const k = `${r.key}|${s.key}`, v = rules[k] || "";
                                        return (
                                            <td key={s.key} className="px-1 py-1 min-w-[200px]">
                                                <select value={v} onChange={(e) => { const val = e.target.value; setRules((x) => ({ ...x, [k]: val })); mark(); }}
                                                    className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${v ? "text-foreground" : "text-muted-foreground italic"}`}
                                                    style={v ? { background: soft, borderColor: accent } : undefined}>
                                                    <option value="">Closest form (automatic)</option>
                                                    {forms.map((f) => <option key={f.seriesId} value={f.seriesId}>{f.name}</option>)}
                                                </select>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                    {groups.flatMap((r) => groups.map((s) => ({ r, s, sid: rules[`${r.key}|${s.key}`] }))).filter((x) => x.sid).map(({ r, s, sid }) => (
                        <p key={`${r.key}|${s.key}`} className="text-xs text-muted-foreground flex items-center gap-1.5"><b className="text-foreground">{r.label}</b> <ArrowRight className="h-3 w-3" /> <b className="text-foreground">{s.label}</b> = {formName(sid) || "missing form"}</p>
                    ))}
                </div>
            </section>
        </SurveyShell>
    );
}
