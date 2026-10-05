"use client";

import React, { useState } from "react";
import { Fingerprint, CreditCard, Landmark, Pencil, ShieldAlert } from "lucide-react";
import { Field, TextInput, Grid, PrivacyNote, useAccent } from "../components/ui";
import {
    formatAadhaar, isValidAadhaar, isValidPan, isValidIfsc, isValidAccount, bankFromIfsc, digitsOnly,
} from "@/lib/validations/indianIds";

/**
 * A stored secret shows its masked value with "Change"; typing a new one sends
 * it (plain, over HTTPS) once valid — the server encrypts it.
 */
function SecretField({ label, icon: Icon, stored, value, onChange, format, placeholder, error, valid, inputMode, hint, maxLength }) {
    const a = useAccent();
    const [editing, setEditing] = useState(!stored?.hasValue);
    if (!editing && stored?.hasValue) {
        return (
            <Field label={label} required>
                <div className="flex items-center justify-between h-11 rounded-xl border border-border bg-muted/50 px-3.5">
                    <span className="flex items-center gap-2 font-mono text-sm text-foreground">
                        <Icon className="h-4 w-4" style={{ color: a.solid }} /> {stored.masked}
                    </span>
                    <button type="button" onClick={() => setEditing(true)} className="text-xs font-medium inline-flex items-center gap-1" style={{ color: a.solid }}>
                        <Pencil className="h-3 w-3" /> Change
                    </button>
                </div>
            </Field>
        );
    }
    return (
        <Field label={label} required error={error} hint={hint}>
            <TextInput
                autoComplete="off"
                spellCheck={false}
                inputMode={inputMode}
                maxLength={maxLength}
                value={format ? format(value) : value || ""}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                invalid={!!error}
                valid={valid}
                className="font-mono tracking-wider"
            />
        </Field>
    );
}

export function IdentityStep({ data, set, errors, profile }) {
    const identity = profile?.identity || {};
    const bank = data.bank || {};
    const setBank = (patch) => set("bank", { ...bank, ...patch });
    const derivedBank = bankFromIfsc(bank.ifsc);

    if (profile && profile.piiEnabled === false) {
        return (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-semibold flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> Secure storage isn&apos;t switched on yet</p>
                <p className="text-sm mt-1">
                    Your administrator hasn&apos;t configured encryption, so ID and bank details can&apos;t be saved safely right now.
                    Continue with the other steps — HR will ask for these later.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PrivacyNote>Encrypted before it&apos;s stored. Only you and HR can view it, and every view is logged.</PrivacyNote>

            <Grid>
                <SecretField
                    label="Aadhaar number"
                    icon={Fingerprint}
                    stored={identity.aadhaar}
                    value={data.aadhaar}
                    onChange={(v) => set("aadhaar", digitsOnly(v).slice(0, 12))}
                    format={formatAadhaar}
                    inputMode="numeric"
                    placeholder="1234 5678 9012"
                    error={errors.aadhaar}
                    valid={isValidAadhaar(data.aadhaar)}
                    hint="12 digits — checked automatically"
                />
                <SecretField
                    label="PAN"
                    icon={CreditCard}
                    stored={identity.pan}
                    value={data.pan}
                    onChange={(v) => set("pan", v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
                    placeholder="ABCDE1234F"
                    maxLength={10}
                    error={errors.pan}
                    valid={isValidPan(data.pan)}
                />
            </Grid>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2"><Landmark className="h-4 w-4" /> Salary bank account</p>
                <Grid>
                    <Field label="Account holder name" required error={errors.holderName} className="sm:col-span-2" hint="Exactly as it appears in your bank records">
                        <TextInput value={bank.holderName || ""} onChange={(e) => setBank({ holderName: e.target.value })} invalid={!!errors.holderName} />
                    </Field>
                    <SecretField
                        label="Account number"
                        icon={Landmark}
                        stored={identity.bankAccount}
                        value={data.bankAccount}
                        onChange={(v) => set("bankAccount", digitsOnly(v).slice(0, 18))}
                        inputMode="numeric"
                        placeholder="9–18 digits"
                        error={errors.bankAccount}
                        valid={isValidAccount(data.bankAccount)}
                    />
                    {(data.bankAccount || !identity.bankAccount?.hasValue) && (
                        <Field label="Confirm account number" required error={errors.bankAccountConfirm} hint="Type it again — paste is disabled">
                            <TextInput
                                autoComplete="off"
                                inputMode="numeric"
                                value={data.bankAccountConfirm || ""}
                                onPaste={(e) => e.preventDefault()}
                                onChange={(e) => set("bankAccountConfirm", digitsOnly(e.target.value).slice(0, 18))}
                                className="font-mono tracking-wider"
                                invalid={!!errors.bankAccountConfirm}
                                valid={!!data.bankAccount && data.bankAccountConfirm === data.bankAccount}
                            />
                        </Field>
                    )}
                    <Field label="IFSC" required error={errors.ifsc} hint={derivedBank ? `🏦 ${derivedBank}` : "11 characters, e.g. HDFC0001234"}>
                        <TextInput
                            value={bank.ifsc || ""}
                            maxLength={11}
                            onChange={(e) => {
                                const ifsc = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
                                const name = bankFromIfsc(ifsc);
                                setBank({ ifsc, ...(name && !bank.bankName ? { bankName: name } : {}) });
                            }}
                            placeholder="HDFC0001234"
                            className="font-mono tracking-wider"
                            invalid={!!errors.ifsc}
                            valid={isValidIfsc(bank.ifsc)}
                        />
                    </Field>
                    <Field label="Bank name">
                        <TextInput value={bank.bankName || ""} onChange={(e) => setBank({ bankName: e.target.value })} placeholder={derivedBank || "Bank name"} />
                    </Field>
                    <Field label="Branch">
                        <TextInput value={bank.branch || ""} onChange={(e) => setBank({ branch: e.target.value })} placeholder="Baner, Pune" />
                    </Field>
                </Grid>
            </div>
        </div>
    );
}

export function validateIdentity(d, profile) {
    if (profile && profile.piiEnabled === false) return {};
    const id = profile?.identity || {};
    const e = {};
    if (d.aadhaar ? !isValidAadhaar(d.aadhaar) : !id.aadhaar?.hasValue) e.aadhaar = d.aadhaar ? "This Aadhaar number doesn't pass the check — re-check the digits" : "Aadhaar is required";
    if (d.pan ? !isValidPan(d.pan) : !id.pan?.hasValue) e.pan = d.pan ? "PAN looks like ABCDE1234F" : "PAN is required";
    if (d.bankAccount ? !isValidAccount(d.bankAccount) : !id.bankAccount?.hasValue) e.bankAccount = d.bankAccount ? "9–18 digits" : "Account number is required";
    if (d.bankAccount && d.bankAccountConfirm !== d.bankAccount) e.bankAccountConfirm = "Numbers don't match";
    if (!isValidIfsc(d.bank?.ifsc)) e.ifsc = "Enter a valid IFSC";
    if (!d.bank?.holderName?.trim()) e.holderName = "Required";
    return e;
}
