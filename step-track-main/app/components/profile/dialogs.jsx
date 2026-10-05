"use client";

import React, { useState } from "react";
import { PostCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

export function PreferencesDialog({ emp, viewer, onClose, onSaved }) {
    const [prefs, setPrefs] = useState({ showBirthday: true, showAnniversary: true, allowWishes: true, ...(emp.celebrationPreferences || {}) });
    const [saving, setSaving] = useState(false);
    const save = async () => {
        setSaving(true);
        try {
            await PutCall("user", { id: emp._id, celebrationPreferences: prefs, updatedBy: viewer._id }, viewer.token, { suppressErrorToast: true });
            addToast({ title: "Preferences saved", color: "success" });
            onSaved({});
            onClose();
        } catch (err) { toastApiError(err, "Couldn't save"); } finally { setSaving(false); }
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Celebration preferences</DialogTitle>
                    <DialogDescription>Choose what colleagues see and celebrate.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    {[["showBirthday", "Show my birthday"], ["showAnniversary", "Show my work anniversary"], ["allowWishes", "Allow colleagues to send wishes"]].map(([k, l]) => (
                        <label key={k} className="flex items-center justify-between rounded-xl border border-border p-3 text-sm text-foreground">
                            {l}
                            <Switch checked={!!prefs[k]} onCheckedChange={(v) => setPrefs((p) => ({ ...p, [k]: v }))} />
                        </label>
                    ))}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function ChangeRequestDialog({ viewer, onClose }) {
    const [message, setMessage] = useState("");
    const [sending, setSending] = useState(false);
    const send = async () => {
        setSending(true);
        try {
            await PostCall("hr/me/private/change-request", { message }, viewer.token, { suppressErrorToast: true });
            addToast({ title: "Request sent to HR", color: "success" });
            onClose();
        } catch (err) { toastApiError(err, "Couldn't send"); } finally { setSending(false); }
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Request a change</DialogTitle>
                    <DialogDescription>Your details are locked after onboarding. Tell HR what needs updating.</DialogDescription>
                </DialogHeader>
                <Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. New mobile number: 98xxxxxx21" />
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={send} disabled={sending || !message.trim()}>{sending ? "Sending…" : "Send to HR"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
