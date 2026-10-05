"use client";

import React from "react";
import { Briefcase, UserRound, Sparkles, GraduationCap, Trophy, Wrench, Languages, Target } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import { Card, Row, Empty } from "../ui";

export function SkillsTab({ priv, accent }) {
    const skills = (priv.expertise || []).slice().sort((a, b) => b.level - a.level);
    const companies = priv.experience?.previousCompanies || [];
    const ch = priv.challenges || {};
    const gr = priv.growth || {};
    return (
        <div className="grid gap-5 lg:grid-cols-3 2xl:grid-cols-4">
            <div className="lg:col-span-2 2xl:col-span-3 space-y-5">
                <Card title="Skills" icon={Sparkles}>
                    {!skills.length ? <Empty>No skills added yet.</Empty> : (
                        <div style={{ height: Math.max(160, skills.length * 34) }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={skills} layout="vertical" margin={{ left: 10, right: 20 }}>
                                    <XAxis type="number" domain={[0, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 11 }} />
                                    <YAxis type="category" dataKey="skill" width={140} tick={{ fontSize: 12 }} />
                                    <Tooltip formatter={(v) => [["", "Beginner", "Basic", "Intermediate", "Advanced", "Expert"][v], "Level"]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                                    <Bar dataKey="level" radius={[0, 6, 6, 0]} barSize={16}>
                                        {skills.map((s) => <Cell key={s.skill} fill={accent} fillOpacity={0.35 + s.level * 0.13} />)}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </Card>
                <Card title={`Experience${priv.experience?.totalYears != null ? ` · ${priv.experience.totalYears} yrs` : ""}`} icon={Briefcase}>
                    {!companies.length ? <Empty>No previous companies listed.</Empty> : (
                        <ol className="relative border-l-2 border-border ml-2 space-y-5">
                            {companies.map((c, i) => (
                                <li key={i} className="ml-5">
                                    <span className="absolute -left-[9px] mt-1 h-4 w-4 rounded-full border-4 border-card" style={{ background: accent }} />
                                    <p className="font-semibold text-foreground">{c.role || "—"} <span className="font-normal text-muted-foreground">at {c.company}</span></p>
                                    <p className="text-xs text-muted-foreground">{[c.from, c.to].filter(Boolean).join(" → ")}</p>
                                    {c.highlights && <p className="text-sm text-foreground mt-1">{c.highlights}</p>}
                                </li>
                            ))}
                        </ol>
                    )}
                </Card>
                {(ch.overcome || ch.current || gr.goals6m || gr.goals12m) && (
                    <Card title="Challenges & growth" icon={Target}>
                        <div className="grid sm:grid-cols-2 gap-4 text-sm">
                            {ch.overcome && <div><p className="text-xs text-muted-foreground mb-1">Proud of solving</p><p className="text-foreground">{ch.overcome}</p></div>}
                            {ch.current && <div><p className="text-xs text-muted-foreground mb-1">Current challenges</p><p className="text-foreground">{ch.current}</p></div>}
                            {ch.supportNeeded && <div><p className="text-xs text-muted-foreground mb-1">Support needed</p><p className="text-foreground">{ch.supportNeeded.split("|").join(", ")}</p></div>}
                            {gr.goals6m && <div><p className="text-xs text-muted-foreground mb-1">6-month goal</p><p className="text-foreground">{gr.goals6m}</p></div>}
                            {gr.goals12m && <div><p className="text-xs text-muted-foreground mb-1">12-month goal</p><p className="text-foreground">{gr.goals12m}</p></div>}
                            {(gr.learningInterests || []).length > 0 && <div><p className="text-xs text-muted-foreground mb-1">Wants to learn</p><p className="text-foreground">{gr.learningInterests.join(", ")}</p></div>}
                        </div>
                    </Card>
                )}
            </div>
            <div className="space-y-5">
                <Card title="Education" icon={GraduationCap}>
                    {!(priv.education || []).length ? <Empty>—</Empty> : priv.education.map((e, i) => (
                        <Row key={i} icon={GraduationCap} label={[e.institution, e.year].filter(Boolean).join(" · ")} value={`${e.degree}${e.score ? ` (${e.score})` : ""}`} />
                    ))}
                </Card>
                <Card title="Certifications" icon={Trophy}>
                    {!(priv.certifications || []).length ? <Empty>—</Empty> : priv.certifications.map((c, i) => (
                        <Row key={i} icon={Trophy} label={[c.issuer, c.year].filter(Boolean).join(" · ")} value={c.name} />
                    ))}
                </Card>
                <Card title="Tools & languages" icon={Wrench}>
                    <div className="flex flex-wrap gap-1.5 mb-3">{(priv.tools || []).map((t) => <span key={t} className="rounded-full bg-muted px-2.5 py-1 text-xs text-foreground">{t}</span>)}</div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Languages className="h-3.5 w-3.5" /> {(priv.languages || []).join(", ") || "—"}</p>
                </Card>
                {priv.workStyle && Object.values(priv.workStyle).some(Boolean) && (
                    <Card title="Works best" icon={UserRound}>
                        <Row label="Hours" value={priv.workStyle.preferredHours} />
                        <Row label="Communication" value={priv.workStyle.communication} />
                        <Row label="Collaboration" value={priv.workStyle.collaboration} />
                    </Card>
                )}
            </div>
        </div>
    );
}
