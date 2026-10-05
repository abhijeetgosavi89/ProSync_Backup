"use client";

import React, { useEffect, useState } from "react";
import { GetCall } from "@/app/assets/apicall";
import { Clock, ShieldCheck, Save, Sparkles, UserRound } from "lucide-react";
import { Field, TextInput, SelectInput, ChipGroup, Grid, RepeaterCard, AddButton, useAccent, PrivacyNote } from "../components/ui";
import { formatPhone, isValidEmail, isValidPhone, isValidPincode, stateFromPincode, digitsOnly } from "@/lib/validations/indianIds";

export const RELATIONS = ["Father", "Mother", "Spouse", "Sibling", "Friend", "Guardian", "Other"];
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// ─── 0. Welcome ──────────────────────────────────────────────────────

export function WelcomeStep({ data, setEmployee, user, errors }) {
    const a = useAccent();
    const color = data.employee?.color || user?.color || "#3b82f6";
    // Colours are unique per employee, so offer the current one plus a few free ones.
    const [options, setOptions] = useState([]);
    useEffect(() => {
        if (!user?.token) return;
        GetCall("user/colors/recommended", { excludeUserId: user._id }, user.token, { silent: true })
            .then((r) => setOptions(Array.isArray(r?.data?.data) ? r.data.data : []))
            .catch(() => setOptions([]));
    }, [user?.token, user?._id]);
    const palette = [...new Set([user?.color, ...options].filter(Boolean))];
    const initials = `${user?.firstName?.[0] || ""}${user?.lastName?.[0] || ""}`.toUpperCase();
    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative">
                    <div className="h-24 w-24 rounded-3xl flex items-center justify-center text-3xl font-bold text-white shadow-xl transition-colors" style={{ background: color }}>
                        {initials || <UserRound className="h-10 w-10" />}
                    </div>
                    <Sparkles className="h-6 w-6 absolute -top-2 -right-2" style={{ color: a.solid }} />
                </div>
                <div className="text-center sm:text-left">
                    <h2 className="text-3xl font-bold text-foreground">Welcome, {user?.firstName || "there"}! 👋</h2>
                    <p className="text-muted-foreground mt-1 max-w-md">
                        Let&apos;s set up your profile. It helps HR support you, payroll pay you correctly, and teammates get to know you.
                    </p>
                </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
                {[
                    { icon: Clock, title: "About 10 minutes", text: "Ten short steps. Skip the optional ones for now." },
                    { icon: Save, title: "Saved as you type", text: "Close the tab anytime — you'll resume right here." },
                    { icon: ShieldCheck, title: "Private to you & HR", text: "ID and bank details are encrypted and masked." },
                ].map((c) => (
                    <div key={c.title} className="rounded-2xl border border-border bg-card p-4">
                        <span className="h-9 w-9 rounded-xl flex items-center justify-center mb-2" style={{ background: a.soft, color: a.solid }}><c.icon className="h-4 w-4" /></span>
                        <p className="text-sm font-semibold text-foreground">{c.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{c.text}</p>
                    </div>
                ))}
            </div>

            <Field label="Your avatar colour" hint="Shown next to your name across ProSync. Keep yours or pick a free one." error={errors?.color}>
                <div className="flex flex-wrap gap-2.5">
                    {palette.map((c) => (
                        <button
                            key={c}
                            type="button"
                            aria-label={`Colour ${c}`}
                            onClick={() => setEmployee({ color: c })}
                            className="h-9 w-9 rounded-full transition-transform hover:scale-110"
                            style={{ background: c, boxShadow: color === c ? `0 0 0 3px hsl(var(--background)), 0 0 0 5px ${c}` : undefined }}
                        />
                    ))}
                </div>
            </Field>
        </div>
    );
}

// ─── 1. Contact ──────────────────────────────────────────────────────

export function ContactStep({ data, set, setEmployee, errors }) {
    return (
        <div className="space-y-5">
            <Grid>
                <Field label="Official email" hint="Your work login — HR can change it.">
                    <TextInput value={data.officialEmail || ""} disabled className="opacity-70" />
                </Field>
                <Field label="Personal email" required error={errors.personalEmail}>
                    <TextInput type="email" value={data.personalEmail || ""} onChange={(e) => set("personalEmail", e.target.value.trim())} placeholder="you@gmail.com" invalid={!!errors.personalEmail} valid={isValidEmail(data.personalEmail)} />
                </Field>
                <Field label="Mobile number" required error={errors.phone}>
                    <div className="flex gap-2">
                        <span className="h-11 px-3 rounded-xl border border-border bg-muted text-sm text-muted-foreground flex items-center">+91</span>
                        <TextInput inputMode="numeric" value={formatPhone(data.phone)} onChange={(e) => set("phone", digitsOnly(e.target.value).slice(0, 10))} placeholder="98765 43210" invalid={!!errors.phone} valid={isValidPhone(data.phone)} />
                    </div>
                </Field>
                <Field label="Alternate number">
                    <div className="flex gap-2">
                        <span className="h-11 px-3 rounded-xl border border-border bg-muted text-sm text-muted-foreground flex items-center">+91</span>
                        <TextInput inputMode="numeric" value={formatPhone(data.altPhone)} onChange={(e) => set("altPhone", digitsOnly(e.target.value).slice(0, 10))} placeholder="Optional" />
                    </div>
                </Field>
                <Field label="Date of birth" required error={errors.dateOfBirth}>
                    <TextInput type="date" max={new Date(Date.now() - 16 * 365.25 * 864e5).toISOString().slice(0, 10)} value={data.employee?.dateOfBirth ? String(data.employee.dateOfBirth).slice(0, 10) : ""} onChange={(e) => setEmployee({ dateOfBirth: e.target.value })} invalid={!!errors.dateOfBirth} />
                </Field>
                <Field label="Blood group">
                    <SelectInput value={data.bloodGroup} onChange={(v) => set("bloodGroup", v)} options={BLOOD} />
                </Field>
            </Grid>
            <Field label="Gender" required error={errors.gender}>
                <ChipGroup value={data.employee?.gender} onChange={(v) => setEmployee({ gender: v })} options={[
                    { value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" }, { value: "prefer-not-to-say", label: "Prefer not to say" },
                ]} />
            </Field>
            <Field label="Marital status">
                <ChipGroup value={data.maritalStatus} onChange={(v) => set("maritalStatus", v)} options={["Single", "Married", "Divorced", "Widowed", "Prefer not to say"]} />
            </Field>
        </div>
    );
}

export function validateContact(d) {
    const e = {};
    if (!isValidEmail(d.personalEmail)) e.personalEmail = "Enter a valid personal email";
    if (!isValidPhone(d.phone)) e.phone = "Enter a 10-digit mobile number";
    if (!d.employee?.dateOfBirth) e.dateOfBirth = "Date of birth is required";
    if (!d.employee?.gender) e.gender = "Please choose one";
    return e;
}

// ─── 2. Address ──────────────────────────────────────────────────────

function AddressFields({ value = {}, onChange, errors = {}, prefix }) {
    const upd = (k, v) => {
        const next = { ...value, [k]: v };
        if (k === "pincode" && isValidPincode(v) && !value.state) next.state = stateFromPincode(v);
        onChange(next);
    };
    return (
        <Grid>
            <Field label="House / flat, building" required={prefix === "current"} error={errors[`${prefix}.line1`]} className="sm:col-span-2">
                <TextInput value={value.line1 || ""} onChange={(e) => upd("line1", e.target.value)} placeholder="Flat 402, Sunrise Towers" invalid={!!errors[`${prefix}.line1`]} />
            </Field>
            <Field label="Street, area, landmark" className="sm:col-span-2">
                <TextInput value={value.line2 || ""} onChange={(e) => upd("line2", e.target.value)} placeholder="Baner Road, near …" />
            </Field>
            <Field label="Pincode" required={prefix === "current"} error={errors[`${prefix}.pincode`]}>
                <TextInput inputMode="numeric" value={value.pincode || ""} onChange={(e) => upd("pincode", digitsOnly(e.target.value).slice(0, 6))} placeholder="411045" invalid={!!errors[`${prefix}.pincode`]} valid={isValidPincode(value.pincode)} />
            </Field>
            <Field label="City" required={prefix === "current"} error={errors[`${prefix}.city`]}>
                <TextInput value={value.city || ""} onChange={(e) => upd("city", e.target.value)} placeholder="Pune" invalid={!!errors[`${prefix}.city`]} />
            </Field>
            <Field label="State" hint={value.pincode && stateFromPincode(value.pincode) ? "Filled from pincode — edit if needed" : undefined}>
                <TextInput value={value.state || ""} onChange={(e) => upd("state", e.target.value)} placeholder="Maharashtra" />
            </Field>
            <Field label="Country">
                <TextInput value={value.country || "India"} onChange={(e) => upd("country", e.target.value)} />
            </Field>
        </Grid>
    );
}

export function AddressStep({ data, set, errors }) {
    const addresses = data.addresses || {};
    const setAddr = (patch) => set("addresses", { ...addresses, ...patch });
    return (
        <div className="space-y-6">
            <div>
                <p className="text-sm font-semibold text-foreground mb-3">Current address</p>
                <AddressFields prefix="current" value={addresses.current} errors={errors} onChange={(v) => setAddr({ current: v, ...(addresses.sameAsCurrent ? { permanent: v } : {}) })} />
            </div>
            <div className="space-y-3">
                <label className="flex items-center gap-2.5 text-sm text-foreground cursor-pointer select-none">
                    <input type="checkbox" className="h-4 w-4 rounded" checked={!!addresses.sameAsCurrent} onChange={(e) => setAddr({ sameAsCurrent: e.target.checked, ...(e.target.checked ? { permanent: addresses.current } : {}) })} />
                    Permanent address is the same as current
                </label>
                {!addresses.sameAsCurrent && (
                    <div>
                        <p className="text-sm font-semibold text-foreground mb-3">Permanent address</p>
                        <AddressFields prefix="permanent" value={addresses.permanent} errors={errors} onChange={(v) => setAddr({ permanent: v })} />
                    </div>
                )}
            </div>
        </div>
    );
}

export function validateAddress(d) {
    const c = d.addresses?.current || {};
    const e = {};
    if (!c.line1?.trim()) e["current.line1"] = "Required";
    if (!c.city?.trim()) e["current.city"] = "Required";
    if (!isValidPincode(c.pincode)) e["current.pincode"] = "Enter a 6-digit pincode";
    return e;
}

// ─── 3. Emergency contacts ───────────────────────────────────────────

export function EmergencyStep({ data, set, errors }) {
    const list = data.emergencyContacts?.length ? data.emergencyContacts : [{ name: "", relation: "", phone: "" }];
    const update = (i, patch) => set("emergencyContacts", list.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
    return (
        <div className="space-y-4">
            <PrivacyNote>Only used in an emergency. Visible to you and HR.</PrivacyNote>
            {list.map((c, i) => (
                <RepeaterCard key={i} title={i === 0 ? "Primary contact" : `Contact ${i + 1}`} onRemove={list.length > 1 ? () => set("emergencyContacts", list.filter((_, idx) => idx !== i)) : undefined}>
                    <Grid>
                        <Field label="Full name" required error={errors[`${i}.name`]}>
                            <TextInput value={c.name || ""} onChange={(e) => update(i, { name: e.target.value })} invalid={!!errors[`${i}.name`]} />
                        </Field>
                        <Field label="Phone" required error={errors[`${i}.phone`]}>
                            <TextInput inputMode="numeric" value={formatPhone(c.phone)} onChange={(e) => update(i, { phone: digitsOnly(e.target.value).slice(0, 10) })} invalid={!!errors[`${i}.phone`]} valid={isValidPhone(c.phone)} />
                        </Field>
                    </Grid>
                    <Field label="Relation">
                        <ChipGroup value={c.relation} onChange={(v) => update(i, { relation: v })} options={RELATIONS} />
                    </Field>
                </RepeaterCard>
            ))}
            <AddButton disabled={list.length >= 3} onClick={() => set("emergencyContacts", [...list, { name: "", relation: "", phone: "" }])}>
                Add another contact {list.length >= 3 ? "(max 3)" : ""}
            </AddButton>
        </div>
    );
}

export function validateEmergency(d) {
    const e = {};
    const list = d.emergencyContacts || [];
    if (!list.length) e["0.name"] = "Add at least one contact";
    list.forEach((c, i) => {
        if (!c.name?.trim()) e[`${i}.name`] = "Required";
        if (!isValidPhone(c.phone)) e[`${i}.phone`] = "Enter a 10-digit number";
    });
    return e;
}
