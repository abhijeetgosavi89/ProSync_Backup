"use client";

import React from "react";
import { Pencil, ShieldCheck, HeartPulse } from "lucide-react";
import { Field, TextInput, TextArea, ChipGroup, TagInput, Grid, useAccent } from "../components/ui";

// ─── 8. About you ────────────────────────────────────────────────────

const HOBBIES = ["Reading", "Music", "Cricket", "Football", "Travel", "Cooking", "Gaming", "Fitness", "Photography", "Movies", "Art", "Trekking", "Yoga", "Chess"];

export function AboutStep({ data, set }) {
    const about = data.about || {};
    const adv = data.advancedPersonal || {};
    const setAbout = (p) => set("about", { ...about, ...p });
    const setAdv = (p) => set("advancedPersonal", { ...adv, ...p });
    return (
        <div className="space-y-6">
            <Field label="A short bio" hint="A line or two your teammates will see on your profile.">
                <TextArea rows={2} value={about.bio || ""} onChange={(e) => setAbout({ bio: e.target.value })} placeholder="Structural detailer who loves clean models and cleaner code." />
            </Field>
            <Field label="Hobbies">
                <TagInput value={about.hobbies || []} onChange={(v) => setAbout({ hobbies: v })} suggestions={HOBBIES} />
            </Field>
            <Field label="Other interests">
                <TagInput value={about.interests || []} onChange={(v) => setAbout({ interests: v })} suggestions={["Tech", "Startups", "Sustainability", "Architecture", "Finance", "Volunteering"]} />
            </Field>
            <Field label="A fun fact about you 🎉">
                <TextInput value={about.funFact || ""} onChange={(e) => setAbout({ funFact: e.target.value })} placeholder="I've visited 14 forts in Maharashtra" />
            </Field>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
                <div>
                    <p className="text-sm font-semibold text-foreground">More about you <span className="text-xs font-normal text-muted-foreground">(optional — private to you & HR)</span></p>
                    <p className="text-xs text-muted-foreground">Helps with events, team lunches and swag.</p>
                </div>
                <Field label="Food preference">
                    <ChipGroup value={adv.dietary} onChange={(v) => setAdv({ dietary: v })} options={["Vegetarian", "Non-vegetarian", "Eggetarian", "Vegan", "Jain"]} />
                </Field>
                <Field label="T-shirt size">
                    <ChipGroup value={adv.tshirtSize} onChange={(v) => setAdv({ tshirtSize: v })} options={["XS", "S", "M", "L", "XL", "XXL", "3XL"]} />
                </Field>
                <Field label="Family (optional)" hint="e.g. spouse / children — useful for family events and insurance.">
                    <TextArea rows={2} value={adv.familyNotes || ""} onChange={(e) => setAdv({ familyNotes: e.target.value })} />
                </Field>
                <label className="flex items-start gap-2.5 text-sm text-foreground cursor-pointer">
                    <input type="checkbox" className="h-4 w-4 mt-0.5 rounded" checked={!!adv.medicalConsent} onChange={(e) => setAdv({ medicalConsent: e.target.checked, ...(e.target.checked ? {} : { medicalNotes: "" }) })} />
                    <span>I&apos;d like to share medical information HR should know in an emergency (allergies, conditions).</span>
                </label>
                {adv.medicalConsent && (
                    <Field label={<span className="inline-flex items-center gap-1.5"><HeartPulse className="h-4 w-4 text-red-500" /> Medical notes</span>}>
                        <TextArea rows={2} value={adv.medicalNotes || ""} onChange={(e) => setAdv({ medicalNotes: e.target.value })} placeholder="e.g. Allergic to penicillin" />
                    </Field>
                )}
            </div>
        </div>
    );
}

// ─── 9. Review & consent ─────────────────────────────────────────────

function Section({ title, step, onEdit, rows, done }) {
    const a = useAccent();
    return (
        <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${done ? "bg-emerald-500" : "bg-amber-500"}`} /> {title}
                </p>
                <button type="button" onClick={() => onEdit(step)} className="text-xs font-medium inline-flex items-center gap-1" style={{ color: a.solid }}>
                    <Pencil className="h-3 w-3" /> Edit
                </button>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                {rows.filter(([, v]) => v !== undefined).map(([k, v]) => (
                    <div key={k} className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{k}</dt>
                        <dd className="text-foreground truncate">{v || <span className="text-muted-foreground">—</span>}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

export function ReviewStep({ data, profile, goTo, consent, setConsent, stepStatus }) {
    const id = profile?.identity || {};
    const c = data.addresses?.current || {};
    const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
    return (
        <div className="space-y-4">
            <Section title="Contact" step={1} onEdit={goTo} done={stepStatus[1]} rows={[
                ["Personal email", data.personalEmail], ["Mobile", data.phone ? `+91 ${data.phone}` : ""],
                ["Date of birth", fmtDate(data.employee?.dateOfBirth)], ["Gender", data.employee?.gender],
                ["Blood group", data.bloodGroup], ["Marital status", data.maritalStatus],
            ]} />
            <Section title="Address" step={2} onEdit={goTo} done={stepStatus[2]} rows={[
                ["Current", [c.line1, c.line2, c.city, c.state, c.pincode].filter(Boolean).join(", ")],
                ["Permanent", data.addresses?.sameAsCurrent ? "Same as current" : [data.addresses?.permanent?.line1, data.addresses?.permanent?.city].filter(Boolean).join(", ")],
            ]} />
            <Section title="Emergency contacts" step={3} onEdit={goTo} done={stepStatus[3]} rows={(data.emergencyContacts || []).map((e, i) => [`Contact ${i + 1}`, `${e.name}${e.relation ? ` (${e.relation})` : ""} · ${e.phone}`])} />
            {profile?.piiEnabled !== false && (
                <Section title="Identity & bank 🔒" step={4} onEdit={goTo} done={stepStatus[4]} rows={[
                    ["Aadhaar", data.aadhaar ? `XXXX XXXX ${data.aadhaar.slice(-4)}` : id.aadhaar?.masked],
                    ["PAN", data.pan ? `XXXXXX${data.pan.slice(-4)}` : id.pan?.masked],
                    ["Account", data.bankAccount ? `XXXXXXXX${data.bankAccount.slice(-4)}` : id.bankAccount?.masked],
                    ["IFSC / bank", [data.bank?.ifsc, data.bank?.bankName].filter(Boolean).join(" · ")],
                ]} />
            )}
            <Section title="Experience & skills" step={5} onEdit={goTo} done={stepStatus[5] || stepStatus[6]} rows={[
                ["Experience", data.experience?.totalYears != null ? `${data.experience.totalYears} years` : ""],
                ["Previous companies", (data.experience?.previousCompanies || []).map((p) => p.company).filter(Boolean).join(", ")],
                ["Top skills", (data.expertise || []).slice().sort((x, y) => y.level - x.level).slice(0, 5).map((s) => s.skill).join(", ")],
                ["Tools", (data.tools || []).join(", ")],
            ]} />
            <Section title="Growth & about you" step={7} onEdit={goTo} done={stepStatus[7] || stepStatus[8]} rows={[
                ["6-month goal", data.growth?.goals6m], ["Hobbies", (data.about?.hobbies || []).join(", ")], ["Fun fact", data.about?.funFact],
            ]} />

            <label className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-4 cursor-pointer">
                <input type="checkbox" className="h-5 w-5 mt-0.5 rounded" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span className="text-sm text-foreground">
                    <span className="font-semibold flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-500" /> I confirm these details are correct and consent to their use</span>
                    <span className="text-muted-foreground block mt-1">
                        My information will be used only for employment purposes — payroll, statutory compliance, emergencies and HR records —
                        as permitted under India&apos;s Digital Personal Data Protection Act, 2023. After submitting, only HR can edit it; I can request changes anytime.
                    </span>
                </span>
            </label>
        </div>
    );
}
