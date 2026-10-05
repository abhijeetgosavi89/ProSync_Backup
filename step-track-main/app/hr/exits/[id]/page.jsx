"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSelector } from "react-redux";
import {
    ChevronLeft, CheckCircle2, Circle, MinusCircle, Sparkles, Package, KeyRound, Fingerprint, Undo2, FileSignature, Save,
    MessageSquareQuote, Wallet, CircleCheckBig, Ban, Star, ExternalLink,
} from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, PatchCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import HrShell, { useAccentColors } from "../../components/HrShell";
import IssueLetterDialog from "../../components/IssueLetterDialog";
import { EXIT_TYPES, OWNER_LABEL, fmtDate, personName, daysUntil, Avatar, Ring } from "../../components/hrUtils";

const OWNER_ORDER = ["hr", "manager", "it", "admin", "finance", "employee"];

/** One exit case: grouped checklist, live asset/license panels, F&F, exit interview, letters. */
export default function ExitCasePage() {
    const { id } = useParams();
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [data, setData] = useState(null);
    const [fnf, setFnf] = useState({});
    const [busy, setBusy] = useState(null);
    const [letterKey, setLetterKey] = useState(null);
    const [confirm, setConfirm] = useState(null); // "complete" | "cancel" | "biometric"

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall(`hr/exits/${id}`, null, user.token, { suppressErrorToast: true });
            setData(r?.data);
            const f = r?.data?.exit?.fnf || {};
            setFnf({ ...f, settledOn: f.settledOn ? String(f.settledOn).slice(0, 10) : "" });
        } catch (err) { toastApiError(err, "Couldn't load the exit"); }
    }, [user?.token, id]);
    useEffect(() => { load(); }, [load]);

    const exit = data?.exit;
    const closed = exit && exit.status !== "in_progress";
    const grouped = useMemo(() => {
        const g = new Map();
        for (const t of exit?.tasks || []) { if (!g.has(t.owner)) g.set(t.owner, []); g.get(t.owner).push(t); }
        return OWNER_ORDER.filter((o) => g.has(o)).map((o) => ({ owner: o, tasks: g.get(o) }));
    }, [exit]);
    const progress = useMemo(() => {
        const a = (exit?.tasks || []).filter((t) => t.status !== "na");
        return a.length ? Math.round((a.filter((t) => t.status === "done").length / a.length) * 100) : 100;
    }, [exit]);

    const run = async (key, fn, ok) => {
        setBusy(key);
        try {
            const r = await fn();
            if (ok !== false) addToast({ title: r?.data?.message || ok || "Saved", color: "success" });
            await load();
            return r;
        } catch (err) { toastApiError(err, "Couldn't update"); }
        finally { setBusy(null); }
    };

    const setTask = (t, status) => run(`task-${t.key}`, () => PatchCall(`hr/exits/${id}/tasks/${t.key}`, { status }, user.token, { suppressErrorToast: true }), false);
    const saveFnf = () => run("fnf", () => PatchCall(`hr/exits/${id}`, { fnf }, user.token, { suppressErrorToast: true }), "Full & final saved");
    const reclaim = () => run("reclaim", () => PostCall(`hr/exits/${id}/reclaim`, {}, user.token, { suppressErrorToast: true }));
    const doConfirm = async (force = false) => {
        const kind = confirm;
        setConfirm(null);
        if (kind === "biometric") return run("biometric", () => PostCall(`hr/exits/${id}/biometric`, {}, user.token, { suppressErrorToast: true }));
        if (kind === "cancel") return run("cancel", () => PostCall(`hr/exits/${id}/cancel`, {}, user.token, { suppressErrorToast: true }));
        return run("complete", () => PostCall(`hr/exits/${id}/complete`, { force }, user.token, { suppressErrorToast: true }));
    };

    if (!data) return <HrShell title="Exit"><Skeleton className="h-[70vh] rounded-2xl" /></HrShell>;

    const emp = exit.employeeId || {};
    const d = daysUntil(exit.lastWorkingDay);
    const pending = exit.tasks.filter((t) => t.status === "pending");

    return (
        <HrShell title={`Exit — ${personName(emp)}`} subtitle={<Link href="/hr/exits" className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="h-4 w-4" /> All exits</Link>}
            actions={!closed && (
                <>
                    <Button variant="outline" onClick={() => setConfirm("cancel")} disabled={!!busy}><Ban className="h-4 w-4 mr-1.5" /> Cancel exit</Button>
                    <Button onClick={() => setConfirm("complete")} disabled={!!busy} className="text-white" style={{ background: accent }}><CircleCheckBig className="h-4 w-4 mr-1.5" /> Complete exit</Button>
                </>
            )}>

            {/* Summary */}
            <section className="rounded-2xl border border-border bg-card p-5 flex flex-wrap items-center gap-5">
                <Avatar person={emp} size={14} />
                <div className="flex-1 min-w-[220px]">
                    <p className="text-lg font-bold text-foreground">{personName(emp)}</p>
                    <p className="text-sm text-muted-foreground">{emp.designation || "—"}{emp.department ? ` · ${emp.department}` : ""} · joined {fmtDate(emp.dateOfJoining)}</p>
                    <p className="text-xs text-muted-foreground mt-1">{EXIT_TYPES.find((t) => t.value === exit.type)?.label} · notice {fmtDate(exit.resignationDate)}{exit.noticeDays ? ` · ${exit.noticeDays} days` : ""} · started by {personName(exit.initiatedBy)}</p>
                    {exit.reason && <p className="text-xs text-muted-foreground mt-1 italic">“{exit.reason}”</p>}
                </div>
                <div className="text-center">
                    <p className="text-xs text-muted-foreground">Last working day</p>
                    <p className="text-lg font-semibold text-foreground">{fmtDate(exit.lastWorkingDay)}</p>
                    {!closed && d !== null && <p className={`text-xs font-medium ${d <= 3 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>{d < 0 ? `${-d} days ago` : d === 0 ? "Today" : `in ${d} days`}</p>}
                    {closed && <p className="text-xs font-medium capitalize text-muted-foreground">{exit.status}{exit.completedAt ? ` · ${fmtDate(exit.completedAt)}` : ""}</p>}
                </div>
                <Ring percent={progress} accent={exit.status === "completed" ? "#10b981" : accent} size={64} />
            </section>

            <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
                {/* Checklist */}
                <section className="rounded-2xl border border-border bg-card p-5 space-y-5">
                    <h2 className="text-base font-semibold text-foreground">Checklist</h2>
                    {grouped.map((g) => (
                        <div key={g.owner} className="space-y-2">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{OWNER_LABEL[g.owner] || g.owner}</p>
                            {g.tasks.map((t) => (
                                <div key={t.key} className="flex flex-wrap items-center gap-3 rounded-xl border border-border px-3 py-2.5">
                                    {t.status === "done" ? <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" /> : t.status === "na" ? <MinusCircle className="h-5 w-5 text-muted-foreground shrink-0" /> : <Circle className="h-5 w-5 text-muted-foreground shrink-0" />}
                                    <div className="flex-1 min-w-[180px]">
                                        <p className={`text-sm font-medium ${t.status === "na" ? "text-muted-foreground line-through" : "text-foreground"}`}>
                                            {t.title}
                                            {t.auto && <span className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground align-middle"><Sparkles className="h-2.5 w-2.5" /> auto</span>}
                                        </p>
                                        {t.status === "done" && <p className="text-[11px] text-muted-foreground">Done {fmtDate(t.doneAt)}{t.doneBy ? ` by ${personName(t.doneBy)}` : ""}</p>}
                                        {t.auto && t.status === "pending" && <p className="text-[11px] text-muted-foreground">Ticks itself once cleared{t.key === "assets" || t.key === "licenses" ? " in Inventory" : ""}.</p>}
                                    </div>
                                    {!closed && (
                                        <div className="flex gap-1">
                                            {!t.auto && t.status !== "done" && <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy === `task-${t.key}`} onClick={() => setTask(t, "done")}>Mark done</Button>}
                                            {t.status !== "na" && t.status !== "done" && <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy === `task-${t.key}`} onClick={() => setTask(t, "na")}>N/A</Button>}
                                            {(t.status === "na" || (t.status === "done" && !t.auto)) && <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy === `task-${t.key}`} onClick={() => setTask(t, "pending")}><Undo2 className="h-3 w-3 mr-1" /> Reopen</Button>}
                                            {t.key === "letters" && t.status !== "na" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setLetterKey("experience")}><FileSignature className="h-3 w-3 mr-1" /> Generate</Button>}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ))}
                </section>

                {/* Side panels */}
                <div className="space-y-5">
                    <Panel icon={Package} title={`Assets held · ${data.holdings.assets.length}`}
                        action={!closed && data.holdings.assets.some((a) => a.status === "active") && <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy === "reclaim"} onClick={reclaim}>Flag all for return</Button>}>
                        {!data.holdings.assets.length ? <Empty>Nothing to return.</Empty> : (
                            <ul className="space-y-1.5">
                                {data.holdings.assets.map((a) => (
                                    <li key={a._id} className="flex items-center justify-between gap-2 text-sm">
                                        <span className="truncate text-foreground">{a.assetId?.name || "Asset"} <span className="text-xs text-muted-foreground">{a.assetId?.assetTag}</span></span>
                                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${a.status === "pending_return" ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" : "bg-muted text-muted-foreground"}`}>{a.status === "pending_return" ? "Return pending" : "In use"}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {data.holdings.assets.length > 0 && <Link href="/super-admin/inventory/pending" className="mt-2 inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: accent }}>Process returns in Inventory <ExternalLink className="h-3 w-3" /></Link>}
                    </Panel>

                    <Panel icon={KeyRound} title={`License seats · ${data.holdings.licenses.length}`}>
                        {!data.holdings.licenses.length ? <Empty>No seats assigned.</Empty> : (
                            <ul className="space-y-1.5">
                                {data.holdings.licenses.map((l) => (
                                    <li key={l._id} className="flex items-center justify-between gap-2 text-sm">
                                        <span className="truncate text-foreground">{l.subscriptionId?.name || "Subscription"}</span>
                                        <span className="shrink-0 text-[10px] text-muted-foreground">{l.status === "pending_revoke" ? "Revoke pending" : "Active"}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {data.holdings.licenses.length > 0 && <Link href="/super-admin/inventory/licenses" className="mt-2 inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: accent }}>Revoke seats in Inventory <ExternalLink className="h-3 w-3" /></Link>}
                    </Panel>

                    <Panel icon={Fingerprint} title="Biometric access"
                        action={!closed && data.biometricId && <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy === "biometric"} onClick={() => setConfirm("biometric")}>Remove ID</Button>}>
                        <p className="text-sm text-foreground">{data.biometricId ? <>Biometric ID <span className="font-mono">{data.biometricId}</span> is active.</> : "No biometric ID linked."}</p>
                        {data.biometricId && <p className="text-[11px] text-muted-foreground mt-1">Remove on or after the last working day — punches stop mapping to this person. Also delete the user on the device itself.</p>}
                    </Panel>

                    <Panel icon={Wallet} title="Full & final settlement">
                        <div className="grid grid-cols-2 gap-2">
                            <Num label="Pending salary days" value={fnf.pendingSalaryDays} onChange={(v) => setFnf((f) => ({ ...f, pendingSalaryDays: v }))} disabled={closed} />
                            <Num label="Leave encashment days" value={fnf.leaveEncashDays} onChange={(v) => setFnf((f) => ({ ...f, leaveEncashDays: v }))} disabled={closed} />
                            <Num label="Net amount (₹)" value={fnf.amount} onChange={(v) => setFnf((f) => ({ ...f, amount: v }))} disabled={closed} />
                            <label className="space-y-1">
                                <span className="text-[11px] text-muted-foreground">Settled on</span>
                                <Input type="date" className="h-9" value={fnf.settledOn || ""} disabled={closed} onChange={(e) => setFnf((f) => ({ ...f, settledOn: e.target.value }))} />
                            </label>
                        </div>
                        <Textarea rows={2} className="mt-2" placeholder="Recoveries (notice shortfall, advances, damaged assets…)" value={fnf.recoveries || ""} disabled={closed} onChange={(e) => setFnf((f) => ({ ...f, recoveries: e.target.value }))} />
                        <Textarea rows={2} className="mt-2" placeholder="Notes" value={fnf.notes || ""} disabled={closed} onChange={(e) => setFnf((f) => ({ ...f, notes: e.target.value }))} />
                        {!closed && <div className="flex justify-end mt-2"><Button size="sm" onClick={saveFnf} disabled={busy === "fnf"} className="text-white" style={{ background: accent }}><Save className="h-3.5 w-3.5 mr-1" /> Save</Button></div>}
                        <p className="text-[11px] text-muted-foreground mt-1">Setting “Settled on” ticks the F&amp;F task.</p>
                    </Panel>

                    <Panel icon={MessageSquareQuote} title="Exit interview">
                        {!exit.exitInterview?.submittedAt ? (
                            <Empty>Not submitted yet. The employee sees the form on their profile.</Empty>
                        ) : (
                            <div className="space-y-2.5">
                                {exit.exitInterview.rating && (
                                    <p className="flex items-center gap-1 text-sm text-foreground">Overall: {[1, 2, 3, 4, 5].map((n) => <Star key={n} className="h-3.5 w-3.5" style={n <= exit.exitInterview.rating ? { color: accent, fill: accent } : undefined} />)}</p>
                                )}
                                {exit.exitInterview.answers.map((a, i) => (
                                    <div key={i}>
                                        <p className="text-[11px] font-medium text-muted-foreground">{a.question}</p>
                                        <p className="text-sm text-foreground whitespace-pre-wrap">{a.answer || "—"}</p>
                                    </div>
                                ))}
                                <p className="text-[11px] text-muted-foreground">Submitted {fmtDate(exit.exitInterview.submittedAt)}</p>
                            </div>
                        )}
                    </Panel>

                    <Panel icon={FileSignature} title="Letters">
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => setLetterKey("experience")}>Experience letter</Button>
                            <Button size="sm" variant="outline" onClick={() => setLetterKey("relieving")}>Relieving letter</Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-2">Uses the last working day from this case. PDFs are saved to the employee&apos;s documents.</p>
                    </Panel>
                </div>
            </div>

            <IssueLetterDialog open={!!letterKey} onOpenChange={(o) => { if (!o) setLetterKey(null); }} employeeId={emp._id} templateKey={letterKey} />

            <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{confirm === "complete" ? "Complete this exit?" : confirm === "cancel" ? "Cancel this exit?" : "Remove biometric ID?"}</DialogTitle>
                        <DialogDescription>
                            {confirm === "complete" && (pending.length
                                ? `${pending.length} task(s) are still open: ${pending.map((t) => t.title).join(", ")}. You can complete anyway — the account will be deactivated.`
                                : `${personName(emp)}'s ProSync account will be deactivated. Their records, documents and history are kept.`)}
                            {confirm === "cancel" && "The employee goes back to Active and the checklist is closed."}
                            {confirm === "biometric" && "Punches from this ID will no longer be linked to the employee."}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirm(null)}>Back</Button>
                        {confirm === "complete" && pending.length > 0
                            ? <Button variant="destructive" onClick={() => doConfirm(true)}>Complete anyway</Button>
                            : <Button variant={confirm === "cancel" ? "outline" : "destructive"} onClick={() => doConfirm(false)}>{confirm === "complete" ? "Complete & deactivate" : confirm === "cancel" ? "Cancel exit" : "Remove"}</Button>}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </HrShell>
    );
}

const Panel = ({ icon: Icon, title, action, children }) => (
    <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground" /> {title}</h3>
            {action}
        </div>
        {children}
    </section>
);
const Empty = ({ children }) => <p className="text-sm text-muted-foreground">{children}</p>;
const Num = ({ label, value, onChange, disabled }) => (
    <label className="space-y-1">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <Input type="number" min={0} className="h-9" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
    </label>
);
