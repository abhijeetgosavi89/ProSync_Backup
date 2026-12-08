"use client";

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Save, Building2, Timer, FileCheck2 } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Field, TextInput, TextArea, ChipGroup, Grid } from "@/app/onboarding/components/ui";
import HrShell, { useAccentColors } from "../components/HrShell";
import { DOCUMENT_CATEGORIES } from "../components/hrUtils";
import TeamsSection from "./TeamsSection";

/** HR-wide settings: onboarding grace period, probation, letterhead, required documents. */
export default function HrSettingsPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [s, setS] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("hr/settings", null, user.token, { suppressErrorToast: true })
            .then((r) => setS(r?.data?.settings || {}))
            .catch((err) => { toastApiError(err, "Couldn't load settings"); setS({}); });
    }, [user?.token]);

    const set = (k, v) => setS((x) => ({ ...x, [k]: v }));
    const setCo = (k, v) => setS((x) => ({ ...x, company: { ...(x.company || {}), [k]: v } }));

    const save = async () => {
        setSaving(true);
        try {
            const r = await PutCall("hr/settings", s, user.token, { suppressErrorToast: true });
            setS(r?.data?.settings || s);
            addToast({ title: "HR settings saved", color: "success" });
        } catch (err) {
            toastApiError(err, "Couldn't save");
        } finally {
            setSaving(false);
        }
    };

    return (
        <HrShell
            title="HR settings"
            subtitle="Defaults used by onboarding, probation, letters and the document vault."
            actions={<Button onClick={save} disabled={saving || !s} className="text-white" style={{ background: accent }}><Save className="h-4 w-4 mr-1.5" /> {saving ? "Saving…" : "Save"}</Button>}
        >
            {!s ? <Skeleton className="h-96 w-full rounded-2xl" /> : (
                <div className="grid gap-5 lg:grid-cols-2">
                    <Section icon={Timer} title="Onboarding & probation">
                        <Grid>
                            <Field label="Onboarding grace period (days)" hint="How long someone can “Save & finish later” before the wizard is required again.">
                                <TextInput type="number" min={0} max={90} value={s.onboardingGraceDays ?? 7} onChange={(e) => set("onboardingGraceDays", e.target.value)} />
                            </Field>
                            <Field label="Default probation (months)" hint="Every new joiner is on probation this long from their joining date (unless HR sets an end date).">
                                <TextInput type="number" min={0} max={24} value={s.probationDefaultMonths ?? 6} onChange={(e) => set("probationDefaultMonths", e.target.value)} />
                            </Field>
                        </Grid>
                    </Section>

                    <Section icon={FileCheck2} title="Required documents" subtitle="Everyone should have these in their vault; missing ones show on the HR Documents page.">
                        <ChipGroup multiple value={s.requiredDocuments || []} onChange={(v) => set("requiredDocuments", v)} options={DOCUMENT_CATEGORIES.map((c) => ({ value: c.value, label: c.label.split(" (")[0] }))} />
                    </Section>

                    <TeamsSection token={user?.token} teams={s.teams || {}} onChange={(v) => set("teams", v)} accent={accent} />

                    <Section icon={Building2} title="Company letterhead" subtitle="Printed on generated letters (experience, relieving, address proof…)." className="lg:col-span-2">
                        <Grid>
                            <Field label="Company name"><TextInput value={s.company?.name || ""} onChange={(e) => setCo("name", e.target.value)} /></Field>
                            <Field label="Letter reference prefix" hint="e.g. STP/HR → STP/HR/2026/0012"><TextInput value={s.letterRefPrefix || ""} onChange={(e) => set("letterRefPrefix", e.target.value)} /></Field>
                            <Field label="Address" className="sm:col-span-2"><TextArea rows={2} value={s.company?.address || ""} onChange={(e) => setCo("address", e.target.value)} /></Field>
                            <Field label="Phone"><TextInput value={s.company?.phone || ""} onChange={(e) => setCo("phone", e.target.value)} /></Field>
                            <Field label="Email"><TextInput value={s.company?.email || ""} onChange={(e) => setCo("email", e.target.value)} /></Field>
                            <Field label="Website"><TextInput value={s.company?.website || ""} onChange={(e) => setCo("website", e.target.value)} /></Field>
                            <Field label="Logo URL" hint="Public https URL or /logo.png"><TextInput value={s.company?.logoUrl || ""} onChange={(e) => setCo("logoUrl", e.target.value)} /></Field>
                            <Field label="Signatory name"><TextInput value={s.company?.signatoryName || ""} onChange={(e) => setCo("signatoryName", e.target.value)} /></Field>
                            <Field label="Signatory designation"><TextInput value={s.company?.signatoryDesignation || ""} onChange={(e) => setCo("signatoryDesignation", e.target.value)} /></Field>
                            <Field label="Signature image URL" hint="Optional — printed above the signatory name" className="sm:col-span-2"><TextInput value={s.company?.signatureUrl || ""} onChange={(e) => setCo("signatureUrl", e.target.value)} /></Field>
                        </Grid>
                    </Section>
                </div>
            )}
        </HrShell>
    );
}

function Section({ icon: Icon, title, subtitle, children, className = "" }) {
    return (
        <section className={`rounded-2xl border border-border bg-card p-5 space-y-4 ${className}`}>
            <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground" /> {title}</h3>
                {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
            </div>
            {children}
        </section>
    );
}
