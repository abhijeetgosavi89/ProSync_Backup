"use client";

import React, { useState } from "react";
import { History, RotateCcw, ClipboardList } from "lucide-react";
import { PostCall, PatchCall, toastApiError } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { fmt, Card, Row, Empty } from "../ui";

export function ActivityTab({ priv, employeeId, viewer, onChanged, emp }) {
    const log = (priv.changeLog || []).slice().reverse();
    const [busy, setBusy] = useState(false);
    const reopen = async () => {
        setBusy(true);
        try {
            await PostCall(`hr/employees/${employeeId}/reopen`, {}, viewer.token, { suppressErrorToast: true });
            addToast({ title: "Onboarding reopened", description: "The employee will be asked to update their profile.", color: "success" });
            onChanged();
        } catch (err) { toastApiError(err, "Couldn't reopen"); } finally { setBusy(false); }
    };
    const toggleExempt = async (v) => {
        try {
            await PatchCall(`hr/employees/${employeeId}/exempt`, { exempt: v }, viewer.token, { suppressErrorToast: true });
            addToast({ title: v ? "Exempted from onboarding" : "Onboarding required", color: "success" });
            onChanged();
        } catch (err) { toastApiError(err, "Couldn't update"); }
    };
    return (
        <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Change history" icon={History} className="lg:col-span-2">
                {!log.length ? <Empty>No changes recorded yet.</Empty> : (
                    <ol className="relative border-l border-border ml-2 space-y-3">
                        {log.map((l, i) => (
                            <li key={i} className="ml-4">
                                <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-card bg-muted-foreground" />
                                <p className="text-sm text-foreground">{l.note || (l.fields?.length ? `Updated ${l.fields.join(", ")}` : "Updated")}</p>
                                <p className="text-xs text-muted-foreground">{new Date(l.at).toLocaleString("en-IN")} · {String(l.by) === String(employeeId) ? "by employee" : "by HR"}</p>
                            </li>
                        ))}
                    </ol>
                )}
            </Card>
            <Card title="Onboarding" icon={ClipboardList}>
                <Row label="Status" value={priv.onboarding?.status?.replace("_", " ")} />
                <Row label="Submitted" value={fmt(priv.onboarding?.submittedAt)} />
                <Row label="Consent" value={priv.consent?.accepted ? `Accepted ${fmt(priv.consent.at)} (v${priv.consent.version})` : "Not yet"} />
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                    {priv.onboarding?.status === "submitted" && (
                        <Button variant="outline" className="w-full" disabled={busy} onClick={reopen}><RotateCcw className="h-4 w-4 mr-1.5" /> Reopen for employee edits</Button>
                    )}
                    <label className="flex items-center justify-between text-sm text-foreground">
                        Exempt from onboarding
                        <Switch checked={!!emp.onboardingExempt} onCheckedChange={toggleExempt} />
                    </label>
                    <p className="text-[11px] text-muted-foreground">Use for shared or service accounts only.</p>
                </div>
            </Card>
        </div>
    );
}
