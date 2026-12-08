"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
    Mail, Phone, Building2, Calendar, Clock, Shield, ClipboardList, Pencil, MessageSquarePlus, Copy, Check, ChevronRight, DoorOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AvatarRing, Chip, PersonDot, fmt, nameOf, initialsOf, tenure } from "./ui";
import { usePhotoOf } from "@/app/hooks/usePeoplePhotos";
import { resolveApiUrl } from "@/app/assets/apicall";
import ProfilePhotoEditor from "@/app/components/people/ProfilePhotoEditor";

/**
 * Left-hand identity card: who this is, how to reach them, who they report to,
 * what they can do here, and how complete the profile is. Sticky on desktop.
 */
export default function IdentityCard({
    emp, priv, shift, accent, completion, onboardingStatus, isSelf, isHr, canEdit,
    onDialog, onTab, onOnboarding,
}) {
    const currentShift = shift?.shift;
    const missing = priv?.completion?.missing || [];
    const manager = emp.reportingToInfo;
    const photoOf = usePhotoOf();
    const [photoOverride, setPhotoOverride] = useState(undefined);
    const [photoOpen, setPhotoOpen] = useState(false);
    const photo = photoOverride !== undefined ? (photoOverride ? resolveApiUrl(photoOverride) : null) : photoOf(emp);
    const canEditPhoto = isSelf || isHr || canEdit;

    return (
        <aside className="rounded-3xl border border-border bg-card overflow-hidden lg:sticky lg:top-0 lg:self-start lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto [scrollbar-width:thin]">
            {/* Cover */}
            {/* Accent-based gradient (inline) so custom themes without a compiled Tailwind gradient still get a cover. */}
            <div className="h-24 relative" style={{ background: `linear-gradient(120deg, ${accent} 0%, color-mix(in srgb, ${accent} 78%, #0f172a) 100%)` }}>
                <div className="absolute inset-0 opacity-25" style={{ backgroundImage: "radial-gradient(circle at 15% 30%, white 0, transparent 38%), radial-gradient(circle at 85% 0%, white 0, transparent 32%)" }} />
                {emp.employmentStatus && emp.employmentStatus !== "active" && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                        <DoorOpen className="h-3.5 w-3.5" /> {emp.employmentStatus === "notice" ? "Serving notice" : "Exited"}
                    </span>
                )}
            </div>

            {/* Identity — avatar overlaps the cover; text sits below it in normal flow so it's never hidden. */}
            <div className="px-5 pb-5">
                <div className="flex flex-row lg:flex-col items-end lg:items-center gap-4 -mt-12">
                    <AvatarRing color={emp.color} initials={initialsOf(emp)} percent={completion} accent={accent} photo={photo} onEditPhoto={canEditPhoto ? () => setPhotoOpen(true) : undefined} />
                    {canEditPhoto && (
                        <ProfilePhotoEditor employeeId={emp._id} name={nameOf(emp)} hasPhoto={!!photo} open={photoOpen} onOpenChange={setPhotoOpen} onSaved={(url) => setPhotoOverride(url || "")} />
                    )}
                </div>
                <div className="mt-3 text-left lg:text-center">
                    <h1 className="text-xl font-bold text-foreground leading-tight break-words">{nameOf(emp)}</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">{[emp.designation, emp.department].filter(Boolean).join(" · ") || "—"}</p>
                    <div className="flex flex-wrap lg:justify-center gap-1.5 mt-3">
                        {emp.dateOfJoining && <Chip icon={Clock}>{tenure(emp.dateOfJoining)}</Chip>}
                        {currentShift && (
                            <Chip icon={Calendar} style={{ background: `${currentShift.color}1f`, color: currentShift.color }}>
                                {currentShift.name} · {currentShift.startTime}–{currentShift.endTime}
                            </Chip>
                        )}
                        {emp.userRole && <Chip icon={Shield}>{emp.userRole}</Chip>}
                        {onboardingStatus && onboardingStatus !== "submitted" && (isHr || (isSelf && onboardingStatus !== "not_initiated")) && (
                            <Chip icon={ClipboardList} className="bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                                Onboarding {onboardingStatus === "draft" ? "in progress" : onboardingStatus === "not_initiated" ? "not initiated" : "not started"}
                            </Chip>
                        )}
                    </div>
                </div>

                {/* Actions */}
                {(isSelf || (!isSelf && canEdit)) && (
                    <div className="grid grid-cols-2 gap-2 mt-4">
                        {isSelf && (
                            <Button variant="outline" size="sm" onClick={() => onDialog("prefs")} className={onboardingStatus === "submitted" ? "" : "col-span-2"}>
                                <Pencil className="h-3.5 w-3.5 mr-1.5" /> Preferences
                            </Button>
                        )}
                        {isSelf && onboardingStatus === "submitted" && (
                            <Button variant="outline" size="sm" onClick={() => onDialog("change")}><MessageSquarePlus className="h-3.5 w-3.5 mr-1.5" /> Request change</Button>
                        )}
                        {!isSelf && canEdit && (
                            <Button size="sm" onClick={() => onDialog("hrEdit")} style={{ background: accent }} className="text-white col-span-2"><Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit profile</Button>
                        )}
                    </div>
                )}

                {/* Contact */}
                <Section title="Contact">
                    <ContactRow icon={Mail} label="Work email" value={emp.email} copy />
                    {priv?.officialEmail && priv.officialEmail !== emp.email && <ContactRow icon={Mail} label="Official email" value={priv.officialEmail} copy />}
                    {priv?.phone && <ContactRow icon={Phone} label="Mobile" value={`+91 ${priv.phone}`} copy />}
                    <ContactRow icon={Building2} label="Department" value={emp.department} />
                    <ContactRow icon={Calendar} label="Joined" value={fmt(emp.dateOfJoining)} />
                </Section>

                {/* Reports to */}
                {manager && (
                    <Section title="Reports to">
                        {isHr ? (
                            <Link href={`/hr/employee/${manager._id}`} className="flex items-center gap-3 rounded-xl p-2 -mx-2 hover:bg-muted/60 transition-colors">
                                <ManagerInner manager={manager} />
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            </Link>
                        ) : (
                            <div className="flex items-center gap-3 p-2 -mx-2"><ManagerInner manager={manager} /></div>
                        )}
                    </Section>
                )}

                {/* Completion */}
                {typeof completion === "number" && (isSelf || isHr) && (
                    <Section title="Profile completion">
                        <div className="flex items-center gap-3">
                            <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${completion}%`, background: completion === 100 ? "#10b981" : accent }} />
                            </div>
                            <span className="text-xs font-semibold text-foreground tabular-nums">{completion}%</span>
                        </div>
                        {missing.length > 0 && (
                            <ul className="mt-3 space-y-1">
                                {missing.map((m) => (
                                    <li key={m.key}>
                                        <button
                                            type="button"
                                            onClick={() => (isSelf && onboardingStatus !== "submitted" ? onOnboarding() : onTab("personal"))}
                                            className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 -mx-2 text-left text-sm text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/10"
                                        >
                                            <span className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> {m.label}</span>
                                            <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Section>
                )}
            </div>
        </aside>
    );
}

function Section({ title, children }) {
    return (
        <div className="mt-5 pt-4 border-t border-border">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">{title}</p>
            {children}
        </div>
    );
}

function ManagerInner({ manager }) {
    return (
        <>
            <PersonDot person={manager} size={9} />
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground truncate">{nameOf(manager)}</span>
                <span className="block text-xs text-muted-foreground truncate">{manager.designation || "—"}</span>
            </span>
        </>
    );
}

function ContactRow({ icon: Icon, label, value, copy = false }) {
    const [copied, setCopied] = useState(false);
    if (!value || value === "—") return null;
    const doCopy = async () => {
        try {
            await navigator.clipboard.writeText(String(value).replace(/^\+91 /, ""));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard blocked */ }
    };
    return (
        <div className="group flex items-center gap-3 py-1.5">
            <span className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center shrink-0"><Icon className="h-4 w-4 text-muted-foreground" /></span>
            <span className="min-w-0 flex-1">
                <span className="block text-[11px] text-muted-foreground">{label}</span>
                <span className="block text-sm text-foreground truncate" title={String(value)}>{value}</span>
            </span>
            {copy && (
                <button type="button" onClick={doCopy} title={copied ? "Copied" : "Copy"} aria-label={`Copy ${label}`}
                    className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-muted transition-opacity">
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
            )}
        </div>
    );
}

