"use client";

import React, { useState, useEffect } from "react";
import { Mail, Phone, MapPin, Shield, Eye, EyeOff, Lock, UserRound, Siren, Landmark, Fingerprint, CreditCard, HeartPulse, Sparkles, Users, Droplet } from "lucide-react";
import { PostCall, toastApiError } from "@/app/assets/apicall";
import { Card, Row, Empty } from "../ui";

export function RevealRow({ icon: Icon, label, masked, field, employeeId, viewer, accent }) {
    const [value, setValue] = useState(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!value) return;
        const t = setTimeout(() => setValue(null), 30000); // re-mask automatically
        return () => clearTimeout(t);
    }, [value]);
    const reveal = async () => {
        if (value) return setValue(null);
        setBusy(true);
        try {
            const res = await PostCall(`hr/employees/${employeeId}/private/reveal`, { field }, viewer.token, { suppressErrorToast: true });
            setValue(res?.data?.value || null);
        } catch (err) {
            toastApiError(err, "Couldn't reveal");
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="flex items-center justify-between gap-3 py-2">
            <div className="flex items-start gap-3 min-w-0">
                <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-sm font-mono text-foreground tracking-wider">{value || masked || <span className="font-sans text-muted-foreground">Not provided</span>}</p>
                </div>
            </div>
            {masked && (
                <button onClick={reveal} disabled={busy} className="inline-flex items-center gap-1 text-xs font-medium rounded-lg px-2 py-1 hover:bg-muted" style={{ color: accent }} title="Every reveal is recorded in the audit log">
                    {value ? <><EyeOff className="h-3.5 w-3.5" /> Hide</> : <><Eye className="h-3.5 w-3.5" /> {busy ? "…" : "Reveal"}</>}
                </button>
            )}
        </div>
    );
}

export function PersonalTab({ priv, employeeId, viewer, accent }) {
    const c = priv.addresses?.current || {};
    const p = priv.addresses?.permanent || {};
    const addr = (a) => [a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ");
    const adv = priv.advancedPersonal || {};
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Lock className="h-4 w-4" /> Visible only to this employee and HR. Revealing an ID is recorded in the audit log.
            </div>
            <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
                <Card title="Contact" icon={Phone}>
                    <Row icon={Mail} label="Official email" value={priv.officialEmail} />
                    <Row icon={Mail} label="Personal email" value={priv.personalEmail} />
                    <Row icon={Phone} label="Mobile" value={priv.phone && `+91 ${priv.phone}`} />
                    <Row icon={Phone} label="Alternate" value={priv.altPhone && `+91 ${priv.altPhone}`} />
                </Card>
                <Card title="Identity & bank" icon={Shield}>
                    {priv.piiEnabled === false && <p className="text-xs text-amber-600 mb-2">Secure storage isn&apos;t configured on the server yet.</p>}
                    <RevealRow icon={Fingerprint} label="Aadhaar" masked={priv.identity?.aadhaar?.masked} field="aadhaar" employeeId={employeeId} viewer={viewer} accent={accent} />
                    <RevealRow icon={CreditCard} label="PAN" masked={priv.identity?.pan?.masked} field="pan" employeeId={employeeId} viewer={viewer} accent={accent} />
                    <RevealRow icon={Landmark} label="Bank account" masked={priv.identity?.bankAccount?.masked} field="bankAccount" employeeId={employeeId} viewer={viewer} accent={accent} />
                    <Row icon={Landmark} label="IFSC · bank · branch" value={[priv.bank?.ifsc, priv.bank?.bankName, priv.bank?.branch].filter(Boolean).join(" · ")} />
                    <Row icon={UserRound} label="Account holder" value={priv.bank?.holderName} />
                </Card>
                <Card title="Address" icon={MapPin}>
                    <Row icon={MapPin} label="Current" value={addr(c)} />
                    <Row icon={MapPin} label="Permanent" value={priv.addresses?.sameAsCurrent ? "Same as current" : addr(p)} />
                </Card>
                <Card title="Emergency contacts" icon={Siren}>
                    {!(priv.emergencyContacts || []).length ? <Empty>None added.</Empty> : priv.emergencyContacts.map((e, i) => (
                        <Row key={i} icon={Siren} label={e.relation || `Contact ${i + 1}`} value={`${e.name} · +91 ${e.phone}`} />
                    ))}
                </Card>
                <Card title="Other" icon={HeartPulse} className="lg:col-span-2 2xl:col-span-3">
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6">
                        <Row icon={Droplet} label="Blood group" value={priv.bloodGroup} />
                        <Row icon={Users} label="Marital status" value={priv.maritalStatus} />
                        <Row icon={Sparkles} label="Food preference" value={adv.dietary} />
                        <Row icon={UserRound} label="T-shirt size" value={adv.tshirtSize} />
                        {adv.medicalConsent && <Row icon={HeartPulse} label="Medical notes" value={adv.medicalNotes} />}
                        {adv.familyNotes && <Row icon={Users} label="Family" value={adv.familyNotes} />}
                    </div>
                </Card>
            </div>
        </div>
    );
}
