"use client";

import React, { useState } from "react";
import { Building2, GraduationCap, Trophy, Mountain, LifeBuoy, Target, Rocket, Briefcase } from "lucide-react";
import { Field, TextInput, TextArea, ChipGroup, TagInput, StarRating, RepeaterCard, AddButton, Grid, useAccent } from "../components/ui";

// ─── 5. Experience ───────────────────────────────────────────────────

export function ExperienceStep({ data, set }) {
    const a = useAccent();
    const exp = data.experience || { previousCompanies: [] };
    const companies = exp.previousCompanies || [];
    const education = data.education || [];
    const setExp = (patch) => set("experience", { ...exp, ...patch });
    const updCo = (i, patch) => setExp({ previousCompanies: companies.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) });
    const updEd = (i, patch) => set("education", education.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
    const years = exp.totalYears ?? 0;

    return (
        <div className="space-y-7">
            <Field label="Total work experience">
                <div className="rounded-2xl border border-border bg-card p-4">
                    <div className="flex items-baseline justify-between mb-3">
                        <span className="text-3xl font-bold" style={{ color: a.solid }}>{years}{years >= 30 ? "+" : ""}</span>
                        <span className="text-sm text-muted-foreground">{years === 0 ? "Fresher / first job" : years === 1 ? "year" : "years"}</span>
                    </div>
                    <input type="range" min={0} max={30} step={0.5} value={years} onChange={(e) => setExp({ totalYears: Number(e.target.value) })} className="w-full" style={{ accentColor: a.solid }} />
                </div>
            </Field>

            <div className="space-y-3">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2"><Building2 className="h-4 w-4" /> Previous companies</p>
                {companies.map((c, i) => (
                    <RepeaterCard key={i} title={c.company || `Company ${i + 1}`} onRemove={() => setExp({ previousCompanies: companies.filter((_, idx) => idx !== i) })}>
                        <Grid>
                            <Field label="Company"><TextInput value={c.company || ""} onChange={(e) => updCo(i, { company: e.target.value })} /></Field>
                            <Field label="Role / designation"><TextInput value={c.role || ""} onChange={(e) => updCo(i, { role: e.target.value })} /></Field>
                            <Field label="From"><TextInput type="month" value={c.from || ""} onChange={(e) => updCo(i, { from: e.target.value })} /></Field>
                            <Field label="To"><TextInput type="month" value={c.to || ""} onChange={(e) => updCo(i, { to: e.target.value })} /></Field>
                        </Grid>
                        <Field label="Key work & achievements"><TextArea value={c.highlights || ""} onChange={(e) => updCo(i, { highlights: e.target.value })} placeholder="Led migration of…, delivered…" /></Field>
                        <Field label="Reason for moving on (optional)"><TextInput value={c.reasonForLeaving || ""} onChange={(e) => updCo(i, { reasonForLeaving: e.target.value })} /></Field>
                    </RepeaterCard>
                ))}
                <AddButton onClick={() => setExp({ previousCompanies: [...companies, { company: "" }] })}>Add a company</AddButton>
            </div>

            <div className="space-y-3">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2"><GraduationCap className="h-4 w-4" /> Education</p>
                {education.map((ed, i) => (
                    <RepeaterCard key={i} title={ed.degree || `Qualification ${i + 1}`} onRemove={() => set("education", education.filter((_, idx) => idx !== i))}>
                        <Grid>
                            <Field label="Degree / course"><TextInput value={ed.degree || ""} onChange={(e) => updEd(i, { degree: e.target.value })} placeholder="B.E. Civil Engineering" /></Field>
                            <Field label="Institution"><TextInput value={ed.institution || ""} onChange={(e) => updEd(i, { institution: e.target.value })} /></Field>
                            <Field label="Year"><TextInput inputMode="numeric" maxLength={4} value={ed.year || ""} onChange={(e) => updEd(i, { year: e.target.value.replace(/\D/g, "") })} /></Field>
                            <Field label="Score / grade"><TextInput value={ed.score || ""} onChange={(e) => updEd(i, { score: e.target.value })} placeholder="8.2 CGPA / 72%" /></Field>
                        </Grid>
                    </RepeaterCard>
                ))}
                <AddButton onClick={() => set("education", [...education, { degree: "" }])}>Add a qualification</AddButton>
            </div>
        </div>
    );
}

// ─── 6. Expertise ────────────────────────────────────────────────────

const SKILL_SUGGESTIONS = [
    "AutoCAD", "Revit", "Tekla Structures", "STAAD.Pro", "ETABS", "SAP2000", "Navisworks", "BIM", "Structural Detailing",
    "Steel Detailing", "Rebar Detailing", "Estimation", "Quantity Take-off", "Project Management", "Quality Control",
    "Excel", "Power BI", "Python", "JavaScript", "React", "Node.js", "SQL", "Communication", "Team Leadership", "Client Handling",
];
const TOOL_SUGGESTIONS = ["Microsoft 365", "Google Workspace", "Bluebeam", "Adobe Acrobat", "Jira", "Slack", "Teams", "Git", "Figma", "SketchUp"];
const LANGS = ["English", "Hindi", "Marathi", "Gujarati", "Tamil", "Telugu", "Kannada", "Malayalam", "Bengali", "Punjabi"];

export function ExpertiseStep({ data, set }) {
    const skills = data.expertise || [];
    const [draft, setDraft] = useState("");
    const addSkill = (name) => {
        const v = String(name || "").trim();
        if (!v || skills.some((s) => s.skill.toLowerCase() === v.toLowerCase())) return setDraft("");
        set("expertise", [...skills, { skill: v, level: 3 }]);
        setDraft("");
    };
    const upd = (i, patch) => set("expertise", skills.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
    const certs = data.certifications || [];
    const remaining = SKILL_SUGGESTIONS.filter((s) => !skills.some((k) => k.skill.toLowerCase() === s.toLowerCase()));

    return (
        <div className="space-y-7">
            <div className="space-y-3">
                <Field label="Your skills" hint="Add skills, then rate how strong you are in each.">
                    <div className="flex gap-2">
                        <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSkill(draft); } }} placeholder="e.g. Tekla Structures — press Enter" />
                    </div>
                </Field>
                <div className="flex flex-wrap gap-1.5">
                    {remaining.filter((s) => !draft || s.toLowerCase().includes(draft.toLowerCase())).slice(0, 12).map((s) => (
                        <button key={s} type="button" onClick={() => addSkill(s)} className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted">+ {s}</button>
                    ))}
                </div>
                {skills.length > 0 && (
                    <div className="rounded-2xl border border-border bg-card divide-y divide-border">
                        {skills.map((s, i) => (
                            <div key={s.skill} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-2.5">
                                <span className="flex-1 text-sm font-medium text-foreground">{s.skill}</span>
                                <StarRating value={s.level} onChange={(level) => upd(i, { level })} />
                                <div className="flex items-center gap-2">
                                    <input type="number" min={0} max={40} value={s.years ?? ""} onChange={(e) => upd(i, { years: e.target.value === "" ? undefined : Number(e.target.value) })} placeholder="yrs" className="w-16 h-8 rounded-lg border border-border bg-background px-2 text-sm text-foreground" />
                                    <button type="button" onClick={() => set("expertise", skills.filter((_, idx) => idx !== i))} className="text-xs text-muted-foreground hover:text-red-600">Remove</button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <Field label="Tools & software you use daily">
                <TagInput value={data.tools || []} onChange={(v) => set("tools", v)} suggestions={TOOL_SUGGESTIONS} />
            </Field>

            <Field label="Languages you speak">
                <ChipGroup multiple value={data.languages || []} onChange={(v) => set("languages", v)} options={LANGS} />
            </Field>

            <div className="space-y-3">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2"><Trophy className="h-4 w-4" /> Certifications</p>
                {certs.map((c, i) => (
                    <RepeaterCard key={i} title={c.name || `Certification ${i + 1}`} onRemove={() => set("certifications", certs.filter((_, idx) => idx !== i))}>
                        <Grid cols={3}>
                            <Field label="Name"><TextInput value={c.name || ""} onChange={(e) => set("certifications", certs.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))} /></Field>
                            <Field label="Issued by"><TextInput value={c.issuer || ""} onChange={(e) => set("certifications", certs.map((x, idx) => (idx === i ? { ...x, issuer: e.target.value } : x)))} /></Field>
                            <Field label="Year"><TextInput maxLength={4} value={c.year || ""} onChange={(e) => set("certifications", certs.map((x, idx) => (idx === i ? { ...x, year: e.target.value.replace(/\D/g, "") } : x)))} /></Field>
                        </Grid>
                    </RepeaterCard>
                ))}
                <AddButton onClick={() => set("certifications", [...certs, { name: "" }])}>Add a certification</AddButton>
            </div>
        </div>
    );
}

// ─── 7. Challenges & growth ──────────────────────────────────────────

function Prompt({ icon: Icon, title, hint, children }) {
    const a = useAccent();
    return (
        <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5">
            <div className="flex items-start gap-3">
                <span className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center" style={{ background: a.soft, color: a.solid }}><Icon className="h-4 w-4" /></span>
                <div>
                    <p className="text-sm font-semibold text-foreground">{title}</p>
                    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
                </div>
            </div>
            {children}
        </div>
    );
}

export function ChallengesStep({ data, set }) {
    const ch = data.challenges || {};
    const gr = data.growth || {};
    const ws = data.workStyle || {};
    const setCh = (p) => set("challenges", { ...ch, ...p });
    const setGr = (p) => set("growth", { ...gr, ...p });
    const setWs = (p) => set("workStyle", { ...ws, ...p });
    return (
        <div className="space-y-4">
            <Prompt icon={Mountain} title="A challenge you're proud of solving" hint="The situation, what you did, and the result.">
                <TextArea value={ch.overcome || ""} onChange={(e) => setCh({ overcome: e.target.value })} placeholder="e.g. A tight deadline on a 40-storey tower — I split the model into zones and…" />
            </Prompt>
            <Prompt icon={Target} title="What's hard in your role right now?" hint="Honest answers help HR and your manager plan support.">
                <TextArea value={ch.current || ""} onChange={(e) => setCh({ current: e.target.value })} />
            </Prompt>
            <Prompt icon={LifeBuoy} title="What support would help you most?">
                <ChipGroup multiple value={(ch.supportNeeded || "").split("|").filter(Boolean)} onChange={(v) => setCh({ supportNeeded: v.join("|") })} options={["Training", "Mentoring", "Better tools", "Clearer priorities", "More feedback", "Flexible hours", "Team collaboration"]} />
            </Prompt>
            <Prompt icon={Rocket} title="Your goals" hint="Where do you want to be?">
                <Grid>
                    <Field label="In 6 months"><TextArea rows={2} value={gr.goals6m || ""} onChange={(e) => setGr({ goals6m: e.target.value })} /></Field>
                    <Field label="In 12 months"><TextArea rows={2} value={gr.goals12m || ""} onChange={(e) => setGr({ goals12m: e.target.value })} /></Field>
                </Grid>
                <Field label="What would you like to learn?">
                    <TagInput value={gr.learningInterests || []} onChange={(v) => setGr({ learningInterests: v })} suggestions={["Advanced BIM", "Leadership", "Client communication", "Automation", "Data analysis", "Project planning", "AI tools"]} />
                </Field>
            </Prompt>
            <Prompt icon={Briefcase} title="How you work best">
                <Field label="Preferred working hours">
                    <ChipGroup value={ws.preferredHours} onChange={(v) => setWs({ preferredHours: v })} options={["Early bird", "Standard hours", "Late starter", "Flexible"]} />
                </Field>
                <Field label="Communication style">
                    <ChipGroup value={ws.communication} onChange={(v) => setWs({ communication: v })} options={["Chat", "Call", "Email", "Face to face"]} />
                </Field>
                <Field label="I do my best work…">
                    <ChipGroup value={ws.collaboration} onChange={(v) => setWs({ collaboration: v })} options={["Independently", "In pairs", "In a team", "A mix"]} />
                </Field>
            </Prompt>
        </div>
    );
}
