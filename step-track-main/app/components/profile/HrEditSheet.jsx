"use client";

import React, { useEffect, useMemo, useState } from "react";
import { addToast } from "@heroui/toast";
import { Briefcase, Camera, UserRound, Sparkles, ShieldCheck } from "lucide-react";
import PersonAvatar from "@/app/components/people/PersonAvatar";
import ProfilePhotoEditor from "@/app/components/people/ProfilePhotoEditor";
import { usePhotoOf } from "@/app/hooks/usePeoplePhotos";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { GetCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { Field, TextInput, TextArea, SelectInput, Grid, RepeaterCard, AddButton, ChipGroup, TagInput, StarRating } from "@/app/onboarding/components/ui";
import { RELATIONS } from "@/app/onboarding/steps/BasicSteps";
import {
    digitsOnly, formatAadhaar, isValidAadhaar, isValidPan, isValidIfsc, isValidAccount, isValidEmail, isValidPhone, bankFromIfsc,
} from "@/lib/validations/indianIds";

/**
 * HR / Super Developer editing an employee directly — job details, personal
 * record and about/skills. ID numbers are write-only: leave blank to keep the
 * stored value. Only changed sections are sent; every save is audit-logged.
 *
 *   Job & employment   → PUT hr/employees/:id/job
 *   Personal / About   → PUT hr/employees/:id/private
 */

const SECTIONS = [
    { key: "job", label: "Job & employment", icon: Briefcase },
    { key: "personal", label: "Personal & contact", icon: UserRound },
    { key: "about", label: "About & skills", icon: Sparkles },
];
const GENDERS = [
    { value: "male", label: "Male" }, { value: "female", label: "Female" },
    { value: "other", label: "Other" }, { value: "prefer-not-to-say", label: "Prefer not to say" },
];
const CONFIRMATION = [
    { value: "on_probation", label: "On probation" }, { value: "extended", label: "Probation extended" },
    { value: "confirmed", label: "Confirmed" }, { value: "not_applicable", label: "Not applicable" },
];

/** Date → "YYYY-MM-DD" in IST for <input type="date">. */
const toInput = (d) => {
    if (!d) return "";
    const x = new Date(d);
    return isNaN(x.getTime()) ? "" : x.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};

const jobFrom = (emp = {}) => ({
    firstName: emp.firstName || "",
    middleName: emp.middleName || "",
    lastName: emp.lastName || "",
    designation: emp.designation || "",
    department: emp.department || "",
    departmentId: emp.departmentId?._id || emp.departmentId || "",
    dateOfJoining: toInput(emp.dateOfJoining),
    dateOfConfirmation: toInput(emp.dateOfConfirmation),
    probationEndDate: toInput(emp.probationEndDate),
    confirmationStatus: emp.confirmationStatus || "",
    dateOfBirth: toInput(emp.dateOfBirth),
    gender: emp.gender || "",
    biometricId: emp.biometricId || "",
});

const privateFrom = (p = {}) => ({
    officialEmail: p.officialEmail || "",
    personalEmail: p.personalEmail || "",
    phone: p.phone || "",
    altPhone: p.altPhone || "",
    bloodGroup: p.bloodGroup || "",
    maritalStatus: p.maritalStatus || "",
    addresses: p.addresses || { current: {}, permanent: {} },
    emergencyContacts: p.emergencyContacts?.length ? p.emergencyContacts : [{ name: "", relation: "", phone: "" }],
    bank: { ...(p.bank || {}) },
    aadhaar: "", pan: "", bankAccount: "",
});

const aboutFrom = (p = {}) => ({
    about: { bio: p.about?.bio || "", funFact: p.about?.funFact || "", hobbies: p.about?.hobbies || [], interests: p.about?.interests || [] },
    languages: p.languages || [],
    tools: p.tools || [],
    expertise: (p.expertise || []).map((s) => ({ skill: s.skill || "", level: s.level || 3, years: s.years })),
});

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function HrEditSheet({ employeeId, emp, profile, viewer, onClose, onSaved, initialSection = "job" }) {
    const [section, setSection] = useState(SECTIONS.some((s) => s.key === initialSection) ? initialSection : "job");
    const jobInit = useMemo(() => jobFrom(emp), [emp]);
    const photoOf = usePhotoOf();
    const [photoOpen, setPhotoOpen] = useState(false);
    const [photoOverride, setPhotoOverride] = useState(null);
    const photo = photoOverride !== null ? photoOverride : (emp ? photoOf(emp) : null);
    const empName = `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim();
    const privInit = useMemo(() => privateFrom(profile || {}), [profile]);
    const aboutInit = useMemo(() => aboutFrom(profile || {}), [profile]);
    const [job, setJob] = useState(jobInit);
    const [f, setF] = useState(privInit);
    const [ab, setAb] = useState(aboutInit);
    const [saving, setSaving] = useState(false);
    const [serverErr, setServerErr] = useState({});
    const [designations, setDesignations] = useState([]);
    const [departments, setDepartments] = useState([]);

    useEffect(() => {
        if (!viewer?.token) return;
        const opt = { suppressErrorToast: true, silent: true };
        GetCall("designation", "", viewer.token, opt).then((r) => setDesignations((r?.data?.designations || []).map((d) => d.name).filter(Boolean))).catch(() => {});
        GetCall("department", "", viewer.token, opt).then((r) => setDepartments((r?.data?.departments || []).map((d) => ({ id: d._id, name: d.name })))).catch(() => {});
    }, [viewer?.token]);

    const setJ = (k, v) => { setJob((x) => ({ ...x, [k]: v })); setServerErr((e) => ({ ...e, [k]: undefined })); };
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
    const cur = f.addresses.current || {};
    const setCur = (p) => set("addresses", { ...f.addresses, current: { ...cur, ...p } });

    const errors = {};
    if (!job.firstName.trim()) errors.firstName = "Required";
    if (!job.lastName.trim()) errors.lastName = "Required";
    if (!job.dateOfJoining) errors.dateOfJoining = "Required";
    if (job.dateOfConfirmation && job.dateOfJoining && job.dateOfConfirmation < job.dateOfJoining) errors.dateOfConfirmation = "Before joining date";
    if (job.probationEndDate && job.dateOfJoining && job.probationEndDate < job.dateOfJoining) errors.probationEndDate = "Before joining date";
    if (f.personalEmail && !isValidEmail(f.personalEmail)) errors.personalEmail = "Invalid email";
    if (f.phone && !isValidPhone(f.phone)) errors.phone = "10 digits";
    if (f.aadhaar && !isValidAadhaar(f.aadhaar)) errors.aadhaar = "Invalid Aadhaar";
    if (f.pan && !isValidPan(f.pan)) errors.pan = "Invalid PAN";
    if (f.bankAccount && !isValidAccount(f.bankAccount)) errors.bankAccount = "9–18 digits";
    if (f.bank.ifsc && !isValidIfsc(f.bank.ifsc)) errors.ifsc = "Invalid IFSC";
    const allErr = { ...errors, ...Object.fromEntries(Object.entries(serverErr).filter(([, v]) => v)) };
    const errIn = {
        job: ["firstName", "lastName", "dateOfJoining", "dateOfConfirmation", "probationEndDate", "biometricId", "gender", "dateOfBirth"].some((k) => allErr[k]),
        personal: ["personalEmail", "phone", "aadhaar", "pan", "bankAccount", "ifsc"].some((k) => allErr[k]),
        about: false,
    };

    const jobDirty = !same(job, jobInit);
    const privDirty = !same({ ...f, aadhaar: "", pan: "", bankAccount: "" }, privInit) || !!(f.aadhaar || f.pan || f.bankAccount);
    const aboutDirty = !same(ab, aboutInit);
    const dirty = { job: jobDirty, personal: privDirty, about: aboutDirty };
    const anyDirty = jobDirty || privDirty || aboutDirty;

    const save = async () => {
        setSaving(true);
        setServerErr({});
        const saved = [];
        try {
            if (jobDirty) {
                // Send only the fields that changed.
                const body = Object.fromEntries(Object.entries(job).filter(([k, v]) => v !== jobInit[k]));
                if (body.department !== undefined && body.departmentId === undefined) body.departmentId = job.departmentId || null;
                try {
                    await PutCall(`hr/employees/${employeeId}/job`, body, viewer.token, { suppressErrorToast: true });
                    saved.push("job details");
                } catch (err) {
                    const field = err?.response?.data?.field;
                    if (field) setServerErr({ [field]: err?.response?.data?.message });
                    setSection("job");
                    throw err;
                }
            }
            if (privDirty || aboutDirty) {
                const payload = {};
                if (privDirty) {
                    Object.assign(payload, f, { emergencyContacts: f.emergencyContacts.filter((c) => c.name && c.phone) });
                    ["aadhaar", "pan", "bankAccount"].forEach((k) => { if (!payload[k]) delete payload[k]; });
                }
                if (aboutDirty) {
                    Object.assign(payload, {
                        about: { ...(profile?.about || {}), ...ab.about },
                        languages: ab.languages,
                        tools: ab.tools,
                        expertise: ab.expertise.filter((s) => s.skill.trim()).map((s) => ({ ...s, skill: s.skill.trim() })),
                    });
                }
                await PutCall(`hr/employees/${employeeId}/private`, payload, viewer.token, { suppressErrorToast: true });
                saved.push(privDirty && aboutDirty ? "personal record and skills" : privDirty ? "personal record" : "about & skills");
            }
            addToast({ title: "Profile updated", description: `Saved ${saved.join(" and ")}. The change is in the audit log.`, color: "success" });
            onSaved?.();
            onClose();
        } catch (err) {
            if (saved.length) onSaved?.();
            toastApiError(err, saved.length ? `Saved ${saved.join(", ")} — but the rest failed` : "Couldn't save");
        } finally {
            setSaving(false);
        }
    };

    const deptOptions = departments.length ? departments.map((d) => ({ value: d.id, label: d.name })) : null;
    const desigOptions = [...new Set([job.designation, ...designations].filter(Boolean))];

    return (
        <Sheet open onOpenChange={(o) => !o && !saving && onClose()}>
            <SheetContent className="w-full sm:max-w-3xl overflow-y-auto p-0">
                <div className="px-6 pt-6">
                    <SheetHeader>
                        <div className="flex items-center gap-4">
                            <div className="relative shrink-0">
                                {photo
                                    ? <img src={photo} alt="" className="w-16 h-16 rounded-full object-cover ring-2 ring-border" style={{ background: emp?.color || "#64748B" }} />
                                    : <PersonAvatar person={emp} size={64} title="" />}
                                <button
                                    type="button"
                                    onClick={() => setPhotoOpen(true)}
                                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-primary text-primary-foreground inline-flex items-center justify-center shadow ring-2 ring-background hover:scale-105 transition-transform"
                                    title={photo ? "Change photo" : "Add photo"}
                                    aria-label={photo ? "Change photo" : "Add photo"}
                                >
                                    <Camera className="h-3.5 w-3.5" />
                                </button>
                            </div>
                            <div className="min-w-0 text-left">
                                <SheetTitle>Edit {empName || "employee"}</SheetTitle>
                                <SheetDescription className="flex items-center gap-1.5">
                                    <ShieldCheck className="h-3.5 w-3.5" /> HR edit — every change is recorded in the audit log.
                                </SheetDescription>
                            </div>
                        </div>
                    </SheetHeader>
                    {(employeeId || emp?._id) && (
                        <ProfilePhotoEditor
                            employeeId={employeeId || emp?._id}
                            name={empName}
                            hasPhoto={!!photo}
                            open={photoOpen}
                            onOpenChange={setPhotoOpen}
                            onSaved={(url) => setPhotoOverride(url || "")}
                        />
                    )}

                    <div role="tablist" className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/40 p-1">
                        {SECTIONS.map((s) => {
                            const active = s.key === section;
                            return (
                                <button
                                    key={s.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setSection(s.key)}
                                    className={`relative flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs sm:text-sm font-medium transition-colors ${active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                                >
                                    <s.icon className="h-4 w-4 shrink-0" />
                                    <span className="truncate">{s.label}</span>
                                    {errIn[s.key] ? <span className="h-2 w-2 rounded-full bg-red-500" title="Needs attention" />
                                        : dirty[s.key] ? <span className="h-2 w-2 rounded-full bg-amber-500" title="Unsaved changes" /> : null}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="px-6 py-6 space-y-6">
                    {section === "job" && (
                        <>
                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Name</p>
                                <Grid cols={3}>
                                    <Field label="First name" required error={allErr.firstName}><TextInput value={job.firstName} onChange={(e) => setJ("firstName", e.target.value)} invalid={!!allErr.firstName} /></Field>
                                    <Field label="Middle name"><TextInput value={job.middleName} onChange={(e) => setJ("middleName", e.target.value)} /></Field>
                                    <Field label="Last name" required error={allErr.lastName}><TextInput value={job.lastName} onChange={(e) => setJ("lastName", e.target.value)} invalid={!!allErr.lastName} /></Field>
                                </Grid>
                            </section>

                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Role</p>
                                <Grid>
                                    <Field label="Designation">
                                        {desigOptions.length > 1 ? (
                                            <SelectInput value={job.designation} onChange={(v) => setJ("designation", v)} options={desigOptions} />
                                        ) : (
                                            <TextInput value={job.designation} onChange={(e) => setJ("designation", e.target.value)} />
                                        )}
                                    </Field>
                                    <Field label="Department">
                                        {deptOptions ? (
                                            <SelectInput
                                                value={job.departmentId || departments.find((d) => d.name === job.department)?.id || ""}
                                                onChange={(id) => { const d = departments.find((x) => x.id === id); setJob((x) => ({ ...x, departmentId: id, department: d?.name || x.department })); }}
                                                options={deptOptions}
                                            />
                                        ) : (
                                            <TextInput value={job.department} onChange={(e) => setJ("department", e.target.value)} />
                                        )}
                                    </Field>
                                    <Field label="Biometric ID" hint="Must match the attendance device" error={allErr.biometricId}>
                                        <TextInput value={job.biometricId} onChange={(e) => setJ("biometricId", e.target.value.trim())} invalid={!!allErr.biometricId} />
                                    </Field>
                                    <Field label="Gender" error={allErr.gender}><SelectInput value={job.gender} onChange={(v) => setJ("gender", v)} options={GENDERS} /></Field>
                                </Grid>
                            </section>

                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Key dates</p>
                                <Grid>
                                    <Field label="Date of joining" required error={allErr.dateOfJoining}><TextInput type="date" value={job.dateOfJoining} onChange={(e) => setJ("dateOfJoining", e.target.value)} invalid={!!allErr.dateOfJoining} /></Field>
                                    <Field label="Date of birth" error={allErr.dateOfBirth}><TextInput type="date" value={job.dateOfBirth} onChange={(e) => setJ("dateOfBirth", e.target.value)} /></Field>
                                    <Field label="Confirmation status"><SelectInput value={job.confirmationStatus} onChange={(v) => setJ("confirmationStatus", v)} options={CONFIRMATION} placeholder="Not set" /></Field>
                                    <Field label="Probation ends" error={allErr.probationEndDate}><TextInput type="date" value={job.probationEndDate} onChange={(e) => setJ("probationEndDate", e.target.value)} invalid={!!allErr.probationEndDate} /></Field>
                                    <Field label="Date of confirmation" error={allErr.dateOfConfirmation}><TextInput type="date" value={job.dateOfConfirmation} onChange={(e) => setJ("dateOfConfirmation", e.target.value)} invalid={!!allErr.dateOfConfirmation} /></Field>
                                </Grid>
                                <p className="text-xs text-muted-foreground">Reporting manager is changed from the <b>Job &amp; Shift</b> tab. Role, email and password stay on the Employees screen.</p>
                            </section>
                        </>
                    )}

                    {section === "personal" && (
                        <>
                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Contact</p>
                                <Grid>
                                    <Field label="Official email"><TextInput value={f.officialEmail} onChange={(e) => set("officialEmail", e.target.value.trim())} /></Field>
                                    <Field label="Personal email" error={errors.personalEmail}><TextInput value={f.personalEmail} onChange={(e) => set("personalEmail", e.target.value.trim())} invalid={!!errors.personalEmail} /></Field>
                                    <Field label="Mobile" error={errors.phone}><TextInput inputMode="numeric" value={f.phone} onChange={(e) => set("phone", digitsOnly(e.target.value).slice(0, 10))} invalid={!!errors.phone} /></Field>
                                    <Field label="Alternate"><TextInput inputMode="numeric" value={f.altPhone} onChange={(e) => set("altPhone", digitsOnly(e.target.value).slice(0, 10))} /></Field>
                                    <Field label="Blood group"><SelectInput value={f.bloodGroup} onChange={(v) => set("bloodGroup", v)} options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]} /></Field>
                                    <Field label="Marital status"><SelectInput value={f.maritalStatus} onChange={(v) => set("maritalStatus", v)} options={["Single", "Married", "Divorced", "Widowed", "Prefer not to say"]} /></Field>
                                </Grid>
                            </section>

                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Current address</p>
                                <Grid>
                                    <Field label="Line 1" className="sm:col-span-2"><TextInput value={cur.line1 || ""} onChange={(e) => setCur({ line1: e.target.value })} /></Field>
                                    <Field label="Line 2" className="sm:col-span-2"><TextInput value={cur.line2 || ""} onChange={(e) => setCur({ line2: e.target.value })} /></Field>
                                    <Field label="City"><TextInput value={cur.city || ""} onChange={(e) => setCur({ city: e.target.value })} /></Field>
                                    <Field label="State"><TextInput value={cur.state || ""} onChange={(e) => setCur({ state: e.target.value })} /></Field>
                                    <Field label="Pincode"><TextInput value={cur.pincode || ""} onChange={(e) => setCur({ pincode: digitsOnly(e.target.value).slice(0, 6) })} /></Field>
                                </Grid>
                            </section>

                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Emergency contacts</p>
                                {f.emergencyContacts.map((c, i) => (
                                    <RepeaterCard key={i} title={`Contact ${i + 1}`} onRemove={f.emergencyContacts.length > 1 ? () => set("emergencyContacts", f.emergencyContacts.filter((_, x) => x !== i)) : undefined}>
                                        <Grid>
                                            <Field label="Name"><TextInput value={c.name || ""} onChange={(e) => set("emergencyContacts", f.emergencyContacts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></Field>
                                            <Field label="Phone"><TextInput value={c.phone || ""} onChange={(e) => set("emergencyContacts", f.emergencyContacts.map((x, j) => (j === i ? { ...x, phone: digitsOnly(e.target.value).slice(0, 10) } : x)))} /></Field>
                                        </Grid>
                                        <ChipGroup value={c.relation} onChange={(v) => set("emergencyContacts", f.emergencyContacts.map((x, j) => (j === i ? { ...x, relation: v } : x)))} options={RELATIONS} />
                                    </RepeaterCard>
                                ))}
                                <AddButton disabled={f.emergencyContacts.length >= 3} onClick={() => set("emergencyContacts", [...f.emergencyContacts, { name: "", relation: "", phone: "" }])}>Add contact</AddButton>
                            </section>

                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Identity & bank</p>
                                <p className="text-xs text-muted-foreground -mt-1">ID numbers are write-only — leave blank to keep the stored value.</p>
                                <Grid>
                                    <Field label={`Aadhaar ${profile?.identity?.aadhaar?.masked ? `(stored ${profile.identity.aadhaar.masked})` : ""}`} error={errors.aadhaar}>
                                        <TextInput value={formatAadhaar(f.aadhaar)} onChange={(e) => set("aadhaar", digitsOnly(e.target.value).slice(0, 12))} placeholder="Replace…" invalid={!!errors.aadhaar} autoComplete="off" />
                                    </Field>
                                    <Field label={`PAN ${profile?.identity?.pan?.masked ? `(stored ${profile.identity.pan.masked})` : ""}`} error={errors.pan}>
                                        <TextInput value={f.pan} onChange={(e) => set("pan", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} placeholder="Replace…" invalid={!!errors.pan} autoComplete="off" />
                                    </Field>
                                    <Field label={`Account no. ${profile?.identity?.bankAccount?.masked ? `(stored ${profile.identity.bankAccount.masked})` : ""}`} error={errors.bankAccount}>
                                        <TextInput value={f.bankAccount} onChange={(e) => set("bankAccount", digitsOnly(e.target.value).slice(0, 18))} placeholder="Replace…" invalid={!!errors.bankAccount} autoComplete="off" />
                                    </Field>
                                    <Field label="IFSC" error={errors.ifsc} hint={bankFromIfsc(f.bank.ifsc) || undefined}>
                                        <TextInput value={f.bank.ifsc || ""} onChange={(e) => set("bank", { ...f.bank, ifsc: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11) })} invalid={!!errors.ifsc} />
                                    </Field>
                                    <Field label="Bank name"><TextInput value={f.bank.bankName || ""} onChange={(e) => set("bank", { ...f.bank, bankName: e.target.value })} /></Field>
                                    <Field label="Account holder"><TextInput value={f.bank.holderName || ""} onChange={(e) => set("bank", { ...f.bank, holderName: e.target.value })} /></Field>
                                </Grid>
                            </section>
                        </>
                    )}

                    {section === "about" && (
                        <>
                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">About</p>
                                <Field label="Short bio"><TextArea rows={3} maxLength={600} value={ab.about.bio} onChange={(e) => setAb((x) => ({ ...x, about: { ...x.about, bio: e.target.value } }))} /></Field>
                                <Field label="Fun fact"><TextInput maxLength={200} value={ab.about.funFact} onChange={(e) => setAb((x) => ({ ...x, about: { ...x.about, funFact: e.target.value } }))} /></Field>
                                <Field label="Hobbies"><TagInput value={ab.about.hobbies} onChange={(v) => setAb((x) => ({ ...x, about: { ...x.about, hobbies: v } }))} /></Field>
                                <Field label="Languages"><TagInput value={ab.languages} onChange={(v) => setAb((x) => ({ ...x, languages: v }))} suggestions={["English", "Hindi", "Marathi"]} /></Field>
                            </section>

                            <section className="space-y-3">
                                <p className="text-sm font-semibold text-foreground">Skills</p>
                                {ab.expertise.map((s, i) => (
                                    <RepeaterCard key={i} title={s.skill || `Skill ${i + 1}`} onRemove={() => setAb((x) => ({ ...x, expertise: x.expertise.filter((_, j) => j !== i) }))}>
                                        <Grid>
                                            <Field label="Skill"><TextInput value={s.skill} onChange={(e) => setAb((x) => ({ ...x, expertise: x.expertise.map((y, j) => (j === i ? { ...y, skill: e.target.value } : y)) }))} /></Field>
                                            <Field label="Level"><StarRating value={s.level} onChange={(level) => setAb((x) => ({ ...x, expertise: x.expertise.map((y, j) => (j === i ? { ...y, level } : y)) }))} /></Field>
                                        </Grid>
                                    </RepeaterCard>
                                ))}
                                <AddButton disabled={ab.expertise.length >= 15} onClick={() => setAb((x) => ({ ...x, expertise: [...x.expertise, { skill: "", level: 3 }] }))}>Add skill</AddButton>
                                <Field label="Tools & software"><TagInput value={ab.tools} onChange={(v) => setAb((x) => ({ ...x, tools: v }))} suggestions={["Revit", "AutoCAD", "Navisworks", "Excel", "Dynamo"]} /></Field>
                            </section>
                        </>
                    )}
                </div>

                <div className="sticky bottom-0 px-6 py-3 border-t border-border bg-background flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                        {anyDirty ? `Unsaved: ${SECTIONS.filter((s) => dirty[s.key]).map((s) => s.label).join(", ")}` : "No changes yet"}
                    </span>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                        <Button onClick={save} disabled={saving || !anyDirty || Object.keys(errors).length > 0}>{saving ? "Saving…" : "Save changes"}</Button>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    );
}
