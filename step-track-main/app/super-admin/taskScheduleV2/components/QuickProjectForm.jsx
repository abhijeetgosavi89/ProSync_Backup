"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import moment from "moment";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, Building2, CheckCircle2, FolderKanban, GraduationCap, Loader2, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { cn } from "@/lib/utils";
import { createProject, findProjectsByNumber } from "@/app/utils/projectCreate";

const KINDS = [
    { id: "live", label: "Live client", icon: Building2, tone: "blue" },
    { id: "training", label: "Training", icon: GraduationCap, tone: "orange" },
    { id: "management", label: "Management", icon: Settings, tone: "purple" },
    { id: "it", label: "IT Support", icon: FolderKanban, tone: "red" },
    { id: "dev", label: "Development", icon: FolderKanban, tone: "indigo" },
];
const MGMT_CATEGORIES = ["General", "Internal", "R&D", "Admin", "Process", "Training"];
const IT_CATEGORIES = [
    ["Software", "Software Development"], ["Hardware", "Hardware Infrastructure"], ["Network", "Network & Systems"],
    ["Security", "Cybersecurity & Access"], ["Support", "IT Support / Helpdesk"], ["Infrastructure", "Cloud & Devops"], ["Other", "Other"],
];

const field = "w-full h-9 px-2.5 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40";
const looksLikeCode = (s) => /^[A-Za-z0-9][A-Za-z0-9_.\-/]*\d[A-Za-z0-9_.\-/]*$/.test(String(s || "").trim()) && !/\s/.test(String(s).trim());

/**
 * Create a project without leaving Add Task. Asks only what the chosen kind needs, checks the
 * project number live, and hands the new project straight back to the task editor.
 */
export default function QuickProjectForm({ user, defaultKind = "live", initialText = "", allowIT = false, trainingOnly = false, onCreated, onUseExisting, onCancel }) {
    const kinds = KINDS.filter((k) => (trainingOnly ? k.id === "training" : allowIT || (k.id !== "it" && k.id !== "dev")));
    const [kind, setKind] = useState(trainingOnly ? "training" : kinds.some((k) => k.id === defaultKind) ? defaultKind : "live");
    const [clients, setClients] = useState([]);
    const [teams, setTeams] = useState([]);
    const [orderTypes, setOrderTypes] = useState([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [form, setForm] = useState(() => ({
        projectNumber: looksLikeCode(initialText) ? initialText.trim() : "",
        projectName: looksLikeCode(initialText) ? "" : initialText.trim(),
        clientId: "",
        department: "",
        orderType: "",
        projectDate: moment().format("YYYY-MM-DD"),
        description: "",
        category: "",
    }));
    const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setError(""); };

    // Dropdown data (same sources as the Projects page).
    useEffect(() => {
        if (!user?.token) return;
        GetCall("client/all", "", user.token, { suppressErrorToast: true }).then((r) => setClients(r?.data?.data?.clients || [])).catch(() => undefined);
        GetCall("v1/teams", "", user.token, { suppressErrorToast: true }).then((r) => setTeams(r?.data?.teams || [])).catch(() => undefined);
        GetCall("v1/order-types", "", user.token, { suppressErrorToast: true }).then((r) => setOrderTypes((r?.data?.orderTypes || []).filter((o) => o.isActive))).catch(() => undefined);
    }, [user?.token]);

    // Client departments are kept for parity with the Projects page (some clients use them as teams).
    const [clientDepartments, setClientDepartments] = useState([]);
    useEffect(() => {
        setClientDepartments([]);
        if (!form.clientId || !user?.token) return;
        PostCall("client-department", { id: form.clientId }, user.token, { suppressErrorToast: true })
            .then((r) => { const d = r?.data?.data || r?.data || []; setClientDepartments(Array.isArray(d) ? d.filter((x) => typeof x === "string") : []); })
            .catch(() => undefined);
    }, [form.clientId, user?.token]);
    const teamOptions = useMemo(() => [...new Set([...teams.map((t) => t.name), ...clientDepartments])].filter(Boolean), [teams, clientDepartments]);

    // Live duplicate check on the project number.
    const [dupes, setDupes] = useState([]);
    const [checking, setChecking] = useState(false);
    const checkSeq = useRef(0);
    useEffect(() => {
        if (kind !== "live" || !form.projectNumber.trim()) { setDupes([]); return; }
        const seq = ++checkSeq.current;
        setChecking(true);
        const t = setTimeout(async () => {
            const found = await findProjectsByNumber(form.projectNumber, user);
            if (seq === checkSeq.current) { setDupes(found); setChecking(false); }
        }, 350);
        return () => clearTimeout(t);
    }, [form.projectNumber, kind, user]);

    const client = clients.find((c) => c._id === form.clientId) || null;
    const exactDupe = dupes.find((p) => !form.orderType || (p.projectType || "") === form.orderType) || null;
    const missing = (() => {
        if (!form.projectName.trim()) return "Project name";
        if (kind === "live") {
            if (!form.projectNumber.trim()) return "Project number";
            if (!client) return "Client";
        }
        if (kind === "training" && !client) return "Client";
        return null;
    })();

    const submit = async (e) => {
        e?.preventDefault();
        if (missing) { setError(`${missing} is required`); return; }
        if (kind === "live" && exactDupe) { setError("This project number already exists — use the existing project below."); return; }
        setSaving(true);
        const res = await createProject(kind, { ...form, client }, user);
        setSaving(false);
        if (res.error) { setError(res.error); return; }
        toast.success(`Project “${res.project.projectName}” created`);
        onCreated?.(res.project);
    };

    return (
        <form onSubmit={submit} className="flex flex-col h-full">
            <div className="px-5 py-3 border-b flex items-center gap-2 bg-muted/30">
                <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to list
                </button>
                <span className="text-sm font-bold ml-2">New project</span>
                <span className="text-xs text-muted-foreground">— you'll continue with the task right after</span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {/* 1. What kind? */}
                {kinds.length > 1 && (
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-muted-foreground">What kind of project?</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {kinds.map((k) => (
                                <button
                                    key={k.id}
                                    type="button"
                                    onClick={() => { setKind(k.id); setError(""); }}
                                    className={cn(
                                        "flex items-center gap-2 px-3 py-2 rounded-lg border-2 text-xs font-semibold transition-colors",
                                        kind === k.id
                                            ? { blue: "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300", orange: "border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300", purple: "border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300", red: "border-red-500 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" }[k.tone]
                                            : "border-border hover:bg-muted"
                                    )}
                                >
                                    <k.icon className="w-4 h-4" /> {k.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* 2. Only the questions this kind needs */}
                {(kind === "live" || kind === "training") && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Field label="Client" required>
                            <select className={field} value={form.clientId} onChange={(e) => set("clientId", e.target.value)} autoFocus={kind === "training"}>
                                <option value="">Select client…</option>
                                {clients.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                            </select>
                        </Field>
                        {kind === "live" && (
                            <Field label="Team">
                                <select className={field} value={form.department} onChange={(e) => set("department", e.target.value)}>
                                    <option value="">Select team…</option>
                                    {teamOptions.map((t) => <option key={t} value={t}>{t}</option>)}
                                </select>
                            </Field>
                        )}
                    </div>
                )}

                {kind === "live" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Field label="Project number" required hint={checking ? "Checking…" : dupes.length ? null : form.projectNumber.trim() ? "Available" : null} hintTone={!checking && !dupes.length && form.projectNumber.trim() ? "ok" : null}>
                            <input className={cn(field, dupes.length && "border-amber-500")} value={form.projectNumber} onChange={(e) => set("projectNumber", e.target.value)} placeholder="e.g. 26-975" autoFocus />
                        </Field>
                        <Field label="Project date">
                            <input type="date" className={field} value={form.projectDate} onChange={(e) => set("projectDate", e.target.value)} />
                        </Field>
                    </div>
                )}

                {kind === "live" && dupes.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3 space-y-2">
                        <p className="text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" /> Project number already exists — use it instead?
                        </p>
                        {dupes.slice(0, 3).map((p) => (
                            <div key={p._id} className="flex items-center justify-between gap-2 text-xs bg-white/70 dark:bg-gray-900/60 rounded-md px-2.5 py-1.5">
                                <span className="truncate"><b>{p.projectNumber}</b> · {p.projectName} · {p.clientName}{p.projectType ? ` · ${p.projectType}` : ""}</span>
                                <Button type="button" size="sm" className="h-7 text-xs" onClick={() => onUseExisting?.({ ...p, isTrainingProject: false, isManagementProject: false, isITProject: false })}>
                                    Use this
                                </Button>
                            </div>
                        ))}
                    </div>
                )}

                <Field label="Project name" required>
                    <input className={field} value={form.projectName} onChange={(e) => set("projectName", e.target.value)} placeholder="e.g. Astria – Polaris Site Finishing Budgeting" autoFocus={kind === "management" || kind === "it" || kind === "dev" || (kind === "live" && !!form.projectNumber)} />
                </Field>

                {kind === "live" && (
                    <Field label="Order type">
                        <select className={field} value={form.orderType} onChange={(e) => set("orderType", e.target.value)}>
                            <option value="">Select order type…</option>
                            {orderTypes.map((o) => <option key={o._id || o.name} value={o.name}>{o.name}</option>)}
                        </select>
                    </Field>
                )}

                {(kind === "management" || kind === "it" || kind === "dev") && (
                    <Field label="Category">
                        <select className={field} value={form.category} onChange={(e) => set("category", e.target.value)}>
                            {kind === "management"
                                ? MGMT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)
                                : IT_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                    </Field>
                )}

                {kind !== "training" && (
                    <Field label="Description">
                        <textarea className={cn(field, "h-16 py-1.5 resize-none")} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Optional" />
                    </Field>
                )}

                {error && <p className="text-xs font-semibold text-red-600 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" />{error}</p>}
            </div>

            <div className="px-5 py-3 border-t bg-muted/10 flex items-center justify-end gap-2">
                <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
                <Button type="submit" disabled={saving || !!missing || (kind === "live" && !!exactDupe)} className="gap-1.5">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Create & use for this task
                </Button>
            </div>
        </form>
    );
}

function Field({ label, required, hint, hintTone, children }) {
    return (
        <label className="block space-y-1">
            <span className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>{label}{required && <span className="text-red-500"> *</span>}</span>
                {hint && <span className={cn("text-[10px] font-semibold", hintTone === "ok" ? "text-emerald-600" : "text-muted-foreground")}>{hint}</span>}
            </span>
            {children}
        </label>
    );
}
