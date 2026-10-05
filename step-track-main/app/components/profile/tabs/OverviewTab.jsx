"use client";

import React from "react";
import { UserRound, Briefcase, Mail, Building2, Calendar, Sparkles, Cake, Trophy, PartyPopper, Heart } from "lucide-react";
import { Card, Row, fmt, daysToNext } from "../ui";
import StatsStrip from "../StatsStrip";
import ManagerTeamCard from "../ManagerTeamCard";
import MilestoneTimeline from "../MilestoneTimeline";

const LEVELS = ["", "Beginner", "Basic", "Intermediate", "Advanced", "Expert"];

/**
 * Overview bento (12 cols on xl): stats strip, About + Celebrations,
 * Work · Manager & team · Top skills, Timeline + Beyond work.
 * Cards with nothing to show are left out and the row reflows.
 */
export function OverviewTab({ emp, priv, shift, assets, accent, accentSoft, isSelf, isHr, viewer, employeeId, showAttendance, showProbation, completion, onTab }) {
    const topSkills = (priv?.expertise || []).slice().sort((a, b) => b.level - a.level).slice(0, 6);
    const bio = priv?.about?.bio;
    const beyond = priv?.about && ((priv.about.hobbies || []).length > 0 || priv.about.funFact);

    return (
        <div className="space-y-5">
            <StatsStrip employeeId={employeeId} viewer={viewer} showAttendance={showAttendance} emp={emp} assets={assets} completion={completion} accent={accent} onTab={onTab} />

            <div className="grid gap-5 grid-cols-1 md:grid-cols-6 xl:grid-cols-12">
                {bio && (
                    <Card title="About" icon={UserRound} className="md:col-span-6 xl:col-span-8">
                        <p className="text-[15px] text-foreground leading-relaxed whitespace-pre-line">{bio}</p>
                    </Card>
                )}
                <Celebrations emp={emp} isSelf={isSelf} accent={accent} accentSoft={accentSoft} className={bio ? "md:col-span-6 xl:col-span-4" : "md:col-span-3 xl:col-span-4"} />

                <Card title="Work" icon={Briefcase} className={`md:col-span-3 xl:col-span-4 ${bio ? "" : "xl:col-span-4"}`}>
                    <Row icon={Mail} label="Work email" value={emp.email} />
                    <Row icon={Building2} label="Department" value={emp.department} />
                    <Row icon={Briefcase} label="Designation" value={emp.designation} />
                    <Row icon={Calendar} label="Joined" value={fmt(emp.dateOfJoining)} />
                </Card>

                <ManagerTeamCard employeeId={employeeId} viewer={viewer} isHr={isHr} accent={accent} className="md:col-span-3 xl:col-span-4" />

                {topSkills.length > 0 && (
                    <Card title="Top skills" icon={Sparkles} interactive className="md:col-span-3 xl:col-span-4"
                        action={<button type="button" onClick={() => onTab("skills")} className="text-xs font-medium hover:underline" style={{ color: accent }}>All skills</button>}>
                        <ul className="space-y-3">
                            {topSkills.map((s) => (
                                <li key={s.skill}>
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="font-medium text-foreground truncate">{s.skill}</span>
                                        <span className="text-[11px] text-muted-foreground">{LEVELS[s.level] || ""}</span>
                                    </div>
                                    <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(s.level / 5) * 100}%`, background: accent }} />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}

                <MilestoneTimeline
                    emp={emp} priv={priv} shift={shift} employeeId={employeeId} viewer={viewer}
                    showProbation={showProbation} showActivity={isHr && !isSelf} isSelf={isSelf} accent={accent}
                    className={beyond ? "md:col-span-6 xl:col-span-8" : "md:col-span-6 xl:col-span-12"}
                />

                {beyond && (
                    <Card title="Beyond work" icon={Heart} className="md:col-span-6 xl:col-span-4">
                        <div className="flex flex-wrap gap-1.5">
                            {(priv.about.hobbies || []).map((h) => (
                                <span key={h} className="rounded-full px-3 py-1 text-xs font-medium" style={{ background: accentSoft, color: accent }}>{h}</span>
                            ))}
                        </div>
                        {priv.about.funFact && (
                            <div className="mt-4 rounded-xl bg-muted/50 p-3">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Fun fact</p>
                                <p className="text-sm text-foreground">{priv.about.funFact}</p>
                            </div>
                        )}
                    </Card>
                )}
            </div>
        </div>
    );
}

function Celebrations({ emp, isSelf, accent, accentSoft, className }) {
    const showBday = emp.dateOfBirth && (emp.celebrationPreferences?.showBirthday !== false || isSelf);
    const items = [
        { icon: Cake, label: "Birthday", date: showBday ? emp.dateOfBirth : null, hidden: !!emp.dateOfBirth && !showBday },
        { icon: Trophy, label: "Work anniversary", date: emp.dateOfJoining },
    ];
    return (
        <Card title="Celebrations" icon={PartyPopper} className={className}>
            <div className="space-y-3">
                {items.map((it) => {
                    const days = it.date ? daysToNext(it.date) : null;
                    const soon = days !== null && days <= 7;
                    return (
                        <div key={it.label} className="flex items-center gap-3 rounded-xl p-3" style={soon ? { background: accentSoft } : undefined}>
                            <span className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: soon ? accent : "hsl(var(--muted))", color: soon ? "white" : "hsl(var(--muted-foreground))" }}>
                                <it.icon className="h-5 w-5" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-[11px] text-muted-foreground">{it.label}</p>
                                <p className="text-sm font-semibold text-foreground">{it.hidden ? "Hidden" : it.date ? fmt(it.date, { day: "numeric", month: "long" }) : "—"}</p>
                            </div>
                            {days !== null && (
                                <span className={`text-xs font-medium ${soon ? "" : "text-muted-foreground"}`} style={soon ? { color: accent } : undefined}>
                                    {days === 0 ? "Today 🎉" : `in ${days}d`}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}
