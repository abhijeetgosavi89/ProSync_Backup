"use client";

import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Eye, Send } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import { SelectInput } from "@/app/onboarding/components/ui";
import { useAccentColors } from "./HrShell";

/**
 * Pick employee + template → preview → issue. The PDF lands in the employee's
 * vault; emailing it is opt-in.
 */
export default function IssueLetterDialog({ open, onOpenChange, employeeId: presetEmployee, templateKey, onIssued }) {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [templates, setTemplates] = useState([]);
    const [employeeId, setEmployeeId] = useState("");
    const [templateId, setTemplateId] = useState("");
    const [email, setEmail] = useState(false);
    const [html, setHtml] = useState("");
    const [busy, setBusy] = useState(null);

    useEffect(() => {
        if (!open || !user?.token) return;
        setEmployeeId(presetEmployee || "");
        setHtml("");
        setEmail(false);
        GetCall("hr/letters/templates", null, user.token, { suppressErrorToast: true })
            .then((r) => {
                const list = r?.data?.templates || [];
                setTemplates(list);
                setTemplateId(list.find((t) => t.key === templateKey)?._id || "");
            })
            .catch((err) => toastApiError(err, "Couldn't load templates"));
    }, [open, user?.token, presetEmployee, templateKey]);

    useEffect(() => { setHtml(""); }, [employeeId, templateId]);

    const preview = async () => {
        setBusy("preview");
        try {
            const r = await PostCall("hr/letters/preview", { templateId, employeeId }, user.token, { suppressErrorToast: true });
            setHtml(r?.data?.html || "");
        } catch (err) { toastApiError(err, "Couldn't render the preview"); }
        finally { setBusy(null); }
    };

    const issue = async () => {
        setBusy("issue");
        try {
            const r = await PostCall("hr/letters/issue", { templateId, employeeId, email }, user.token, { suppressErrorToast: true, timeout: 120000 });
            addToast({ title: r?.data?.message || "Letter issued", description: "Saved to the employee's documents.", color: "success" });
            onOpenChange(false);
            onIssued?.(r?.data);
        } catch (err) { toastApiError(err, "Couldn't issue the letter"); }
        finally { setBusy(null); }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Issue a letter</DialogTitle>
                    <DialogDescription>The PDF gets a reference number and is saved to the employee&apos;s document vault.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Employee</span>
                        <EmployeeCombobox value={employeeId} onChange={setEmployeeId} disabled={!!presetEmployee} />
                    </label>
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Template</span>
                        <SelectInput value={templateId} onChange={setTemplateId} options={templates.map((t) => ({ value: t._id, label: t.name }))} placeholder="Choose a template…" className="h-10" />
                    </label>
                </div>
                <div className="rounded-xl border border-border bg-muted/30 overflow-hidden">
                    {html ? (
                        <iframe title="Letter preview" srcDoc={html} sandbox="" className="w-full h-[55vh] bg-white" />
                    ) : (
                        <div className="h-40 flex items-center justify-center text-sm text-muted-foreground">
                            {employeeId && templateId ? "Preview the letter before issuing it." : "Choose an employee and a template."}
                        </div>
                    )}
                </div>
                <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                    <span className="text-sm text-foreground">Also email the PDF to the employee</span>
                    <Switch checked={email} onCheckedChange={setEmail} />
                </label>
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={preview} disabled={!employeeId || !templateId || !!busy}><Eye className="h-4 w-4 mr-1.5" /> {busy === "preview" ? "Rendering…" : "Preview"}</Button>
                    <Button onClick={issue} disabled={!employeeId || !templateId || !html || !!busy} className="text-white" style={{ background: accent }}>
                        <Send className="h-4 w-4 mr-1.5" /> {busy === "issue" ? "Generating PDF…" : "Issue letter"}
                    </Button>
                </DialogFooter>
                {!html && employeeId && templateId && <p className="text-[11px] text-muted-foreground text-right -mt-2">Preview first to enable issuing.</p>}
            </DialogContent>
        </Dialog>
    );
}
