"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Plus, Pencil, Trash2, Star, ChevronLeft, ChevronRight, Moon, Users, CalendarRange } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, PutCall, DeleteCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, TextInput, Grid } from "@/app/onboarding/components/ui";
import HrShell, { useAccentColors } from "../components/HrShell";
import { WEEKDAYS } from "../components/hrUtils";

const COLORS = ["#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#f59e0b", "#10b981", "#14b8a6", "#0ea5e9", "#64748b"];
const toMin = (t) => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + m; };
const duration = (s) => { let d = toMin(s.endTime) - toMin(s.startTime); if (d <= 0) d += 1440; return `${Math.floor(d / 60)}h${d % 60 ? ` ${d % 60}m` : ""}`; };
const isoDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const mondayOf = (d) => { const x = isoDay(d); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return x; };
const fmtYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function ShiftsPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccentColors();
    const [shifts, setShifts] = useState(null);
    const [roster, setRoster] = useState(null);
    const [week, setWeek] = useState(() => mondayOf(new Date()));
    const [editing, setEditing] = useState(null); // {} = new
    const [selected, setSelected] = useState(new Set());
    const [assignOpen, setAssignOpen] = useState(false);
    const [q, setQ] = useState("");

    const loadShifts = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/shifts", null, user.token, { suppressErrorToast: true });
            setShifts(r?.data?.shifts || []);
        } catch (err) { toastApiError(err, "Couldn't load shifts"); setShifts([]); }
    }, [user?.token]);

    const loadRoster = useCallback(async () => {
        if (!user?.token) return;
        setRoster(null);
        try {
            const r = await GetCall("hr/shifts/roster", { from: fmtYmd(week) }, user.token, { suppressErrorToast: true });
            setRoster(r?.data || { days: [], rows: [], shifts: [] });
        } catch (err) { toastApiError(err, "Couldn't load roster"); setRoster({ days: [], rows: [], shifts: [] }); }
    }, [user?.token, week]);

    useEffect(() => { loadShifts(); }, [loadShifts]);
    useEffect(() => { loadRoster(); }, [loadRoster]);

    const reload = () => { loadShifts(); loadRoster(); };
    const shiftById = useMemo(() => new Map((roster?.shifts || shifts || []).map((s) => [String(s._id), s])), [roster, shifts]);
    const rows = (roster?.rows || []).filter((r) => !q || `${r.employee.firstName} ${r.employee.lastName} ${r.employee.department || ""}`.toLowerCase().includes(q.toLowerCase()));
    const allOn = rows.length > 0 && rows.every((r) => selected.has(r.employee._id));

    const act = async (fn, ok) => {
        try { const res = await fn(); addToast({ title: res?.data?.message || ok, color: "success" }); reload(); }
        catch (err) { toastApiError(err, "Action failed"); }
    };

    return (
        <HrShell
            title="Shifts & roster"
            subtitle="Define shifts and who works which one. Attendance is calculated against each person's shift."
            actions={<Button size="sm" onClick={() => setEditing({})} style={{ background: accent }} className="text-white"><Plus className="h-4 w-4 mr-1.5" /> New shift</Button>}
        >
            {/* Shift cards */}
            {shifts === null ? (
                <div className="grid gap-3 md:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}</div>
            ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {shifts.map((s) => (
                        <div key={s._id} className="rounded-2xl border border-border bg-card p-4 space-y-3 group">
                            <div className="flex items-start gap-3">
                                <span className="h-11 w-11 rounded-xl flex items-center justify-center text-xs font-bold text-white shrink-0" style={{ background: s.color }}>{s.code}</span>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-foreground flex items-center gap-1.5 truncate">
                                        {s.name}
                                        {s.isDefault && <span className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: soft, color: accent }}>Default</span>}
                                        {s.isNightShift && <Moon className="h-3.5 w-3.5 text-indigo-500" />}
                                    </p>
                                    <p className="text-sm text-muted-foreground">{s.startTime} – {s.endTime} · {duration(s)}{s.graceMinutes ? ` · ${s.graceMinutes}m grace` : ""}</p>
                                </div>
                                <div className="flex opacity-60 group-hover:opacity-100">
                                    {!s.isDefault && <Button size="icon" variant="ghost" className="h-8 w-8" title="Make default" onClick={() => act(() => PostCall(`hr/shifts/${s._id}/default`, {}, user.token, { suppressErrorToast: true }), "Default updated")}><Star className="h-4 w-4" /></Button>}
                                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(s)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
                                    {!s.isDefault && <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-red-600" aria-label="Delete" onClick={() => window.confirm(`Delete ${s.name}? Its employees move to the default shift.`) && act(() => DeleteCall(`hr/shifts/${s._id}`, {}, user.token, { suppressErrorToast: true }), "Shift deleted")}><Trash2 className="h-4 w-4" /></Button>}
                                </div>
                            </div>
                            <Timeline shift={s} />
                            <div className="flex items-center justify-between">
                                <div className="flex gap-1">
                                    {WEEKDAYS.map((d, i) => {
                                        const off = (s.weeklyOffs || []).includes(i);
                                        return <span key={d} className={`w-7 text-center rounded py-0.5 text-[10px] font-medium ${off ? "bg-muted text-muted-foreground line-through" : "text-white"}`} style={off ? undefined : { background: s.color }}>{d[0]}</span>;
                                    })}
                                </div>
                                <span className="text-xs text-muted-foreground flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {s.employeeCount}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Roster */}
            <section className="rounded-2xl border border-border bg-card">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 border-b border-border">
                    <div className="flex items-center gap-2">
                        <CalendarRange className="h-4 w-4 text-muted-foreground" />
                        <p className="text-sm font-semibold text-foreground">Weekly roster</p>
                        <div className="flex items-center ml-2">
                            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setWeek((w) => new Date(w.getTime() - 7 * 864e5))} aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></Button>
                            <span className="text-sm text-foreground min-w-[150px] text-center">
                                {week.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – {new Date(week.getTime() + 6 * 864e5).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                            </span>
                            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setWeek((w) => new Date(w.getTime() + 7 * 864e5))} aria-label="Next week"><ChevronRight className="h-4 w-4" /></Button>
                            <Button size="sm" variant="ghost" onClick={() => setWeek(mondayOf(new Date()))}>This week</Button>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter people…" className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none" />
                        <Button size="sm" disabled={!selected.size} onClick={() => setAssignOpen(true)} style={selected.size ? { background: accent } : undefined} className={selected.size ? "text-white" : ""}>
                            Assign shift{selected.size ? ` (${selected.size})` : ""}
                        </Button>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="text-xs text-muted-foreground bg-muted/40">
                            <tr>
                                <th className="w-10 px-4 py-2.5"><Checkbox checked={allOn} onCheckedChange={() => setSelected(allOn ? new Set() : new Set(rows.map((r) => r.employee._id)))} aria-label="Select all" /></th>
                                <th className="text-left font-medium px-2 py-2.5 min-w-[180px]">Employee</th>
                                {(roster?.days || []).map((d) => {
                                    const dt = new Date(d);
                                    const today = fmtYmd(new Date()) === d;
                                    return (
                                        <th key={d} className="font-medium px-1 py-2.5 text-center min-w-[88px]" style={today ? { color: accent } : undefined}>
                                            {WEEKDAYS[dt.getDay()]}<span className="block text-[11px] font-normal">{dt.getDate()}</span>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {roster === null ? (
                                [...Array(5)].map((_, i) => <tr key={i}><td colSpan={9} className="px-4 py-2"><Skeleton className="h-8 w-full" /></td></tr>)
                            ) : !rows.length ? (
                                <tr><td colSpan={9} className="py-10 text-center text-muted-foreground">No employees.</td></tr>
                            ) : rows.map((r) => (
                                <tr key={r.employee._id} className={selected.has(r.employee._id) ? "bg-muted/40" : ""}>
                                    <td className="px-4 py-2"><Checkbox checked={selected.has(r.employee._id)} onCheckedChange={() => setSelected((s) => { const n = new Set(s); n.has(r.employee._id) ? n.delete(r.employee._id) : n.add(r.employee._id); return n; })} aria-label="Select" /></td>
                                    <td className="px-2 py-2">
                                        <p className="font-medium text-foreground truncate">{r.employee.firstName} {r.employee.lastName}</p>
                                        <p className="text-[11px] text-muted-foreground truncate">{r.employee.department || r.employee.designation || ""}</p>
                                    </td>
                                    {r.cells.map((c) => {
                                        const s = shiftById.get(c.shiftId);
                                        return (
                                            <td key={c.date} className="px-1 py-1.5 text-center">
                                                {c.weeklyOff ? (
                                                    <span className="inline-block w-full rounded-lg py-1.5 text-[11px] text-muted-foreground bg-muted">Off</span>
                                                ) : s ? (
                                                    <span className="inline-block w-full rounded-lg py-1.5 text-[11px] font-medium" style={{ background: `${s.color}22`, color: s.color, border: c.explicit ? `1px solid ${s.color}` : "1px dashed transparent" }} title={`${s.name} ${s.startTime}–${s.endTime}${c.explicit ? "" : " (default)"}`}>
                                                        {s.code} · {s.startTime}
                                                    </span>
                                                ) : "—"}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="px-4 py-2.5 text-[11px] text-muted-foreground border-t border-border">Solid border = assigned shift · no border = default shift.</p>
            </section>

            {editing && <ShiftDialog shift={editing} token={user.token} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
            {assignOpen && (
                <AssignDialog
                    shifts={shifts || []}
                    count={selected.size}
                    onClose={() => setAssignOpen(false)}
                    onAssign={async (shiftId, effectiveFrom) => {
                        await act(() => PostCall("hr/shifts/assign", { employeeIds: [...selected], shiftId, effectiveFrom }, user.token, { suppressErrorToast: true }), "Shift assigned");
                        setAssignOpen(false);
                        setSelected(new Set());
                    }}
                />
            )}
        </HrShell>
    );
}

function Timeline({ shift }) {
    const s = toMin(shift.startTime), e = toMin(shift.endTime);
    const segs = e > s ? [[s, e]] : [[s, 1440], [0, e]];
    return (
        <div>
            <div className="relative h-2.5 rounded-full bg-muted overflow-hidden">
                {segs.map(([a, b], i) => <div key={i} className="absolute h-full rounded-full" style={{ left: `${(a / 1440) * 100}%`, width: `${((b - a) / 1440) * 100}%`, background: shift.color }} />)}
            </div>
            <div className="flex justify-between text-[9px] text-muted-foreground mt-0.5"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
        </div>
    );
}

function ShiftDialog({ shift, token, onClose, onSaved }) {
    const isEdit = Boolean(shift._id);
    const [f, setF] = useState({
        name: "", code: "", color: "#3b82f6", startTime: "09:00", endTime: "18:00", dayStartTime: "06:00", graceMinutes: 10,
        halfDayThresholdMinutes: 270, fullDayThresholdMinutes: 480, breakMinutes: 60, lateThresholdTime: "", weeklyOffs: [0], isNightShift: false,
        ...shift,
    });
    const [saving, setSaving] = useState(false);
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
    const save = async () => {
        setSaving(true);
        try {
            const payload = { ...f, graceMinutes: Number(f.graceMinutes) || 0, halfDayThresholdMinutes: Number(f.halfDayThresholdMinutes) || 0, fullDayThresholdMinutes: Number(f.fullDayThresholdMinutes) || 0, breakMinutes: Number(f.breakMinutes) || 0 };
            if (isEdit) await PutCall(`hr/shifts/${shift._id}`, payload, token, { suppressErrorToast: true });
            else await PostCall("hr/shifts", payload, token, { suppressErrorToast: true });
            addToast({ title: isEdit ? "Shift updated" : "Shift created", color: "success" });
            onSaved();
        } catch (err) { toastApiError(err, "Couldn't save shift"); } finally { setSaving(false); }
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{isEdit ? `Edit ${shift.name}` : "New shift"}</DialogTitle>
                    <DialogDescription>Times are 24-hour. A shift ending before it starts is treated as a night shift.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <Grid>
                        <Field label="Name" required><TextInput value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Morning shift" autoFocus /></Field>
                        <Field label="Short code" hint="Shown on the roster, e.g. MOR"><TextInput value={f.code} maxLength={8} onChange={(e) => set("code", e.target.value.toUpperCase())} /></Field>
                        <Field label="Starts"><TextInput type="time" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} /></Field>
                        <Field label="Ends"><TextInput type="time" value={f.endTime} onChange={(e) => set("endTime", e.target.value)} /></Field>
                        <Field label="Grace (minutes)"><TextInput type="number" min={0} value={f.graceMinutes} onChange={(e) => set("graceMinutes", e.target.value)} /></Field>
                        <Field label="Late after" hint="Blank = use attendance setting"><TextInput type="time" value={f.lateThresholdTime || ""} onChange={(e) => set("lateThresholdTime", e.target.value)} /></Field>
                        <Field label="Half day below (minutes)"><TextInput type="number" min={0} value={f.halfDayThresholdMinutes} onChange={(e) => set("halfDayThresholdMinutes", e.target.value)} /></Field>
                        <Field label="Full day from (minutes)"><TextInput type="number" min={0} value={f.fullDayThresholdMinutes} onChange={(e) => set("fullDayThresholdMinutes", e.target.value)} /></Field>
                    </Grid>
                    <Field label="Weekly offs">
                        <div className="flex gap-1.5">
                            {WEEKDAYS.map((d, i) => {
                                const off = f.weeklyOffs.includes(i);
                                return (
                                    <button key={d} type="button" onClick={() => set("weeklyOffs", off ? f.weeklyOffs.filter((x) => x !== i) : [...f.weeklyOffs, i])}
                                        className={`flex-1 rounded-lg py-2 text-xs font-medium border ${off ? "border-transparent text-white" : "border-border text-muted-foreground"}`}
                                        style={off ? { background: f.color } : undefined}>{d}</button>
                                );
                            })}
                        </div>
                    </Field>
                    <Field label="Colour">
                        <div className="flex flex-wrap gap-2">
                            {COLORS.map((c) => <button key={c} type="button" onClick={() => set("color", c)} className="h-7 w-7 rounded-full" style={{ background: c, boxShadow: f.color === c ? `0 0 0 2px hsl(var(--background)), 0 0 0 4px ${c}` : undefined }} aria-label={c} />)}
                        </div>
                    </Field>
                    <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={f.isNightShift} onChange={(e) => set("isNightShift", e.target.checked)} /> Night shift</label>
                    <Timeline shift={f} />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={save} disabled={saving || !f.name.trim()}>{saving ? "Saving…" : "Save shift"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function AssignDialog({ shifts, count, onClose, onAssign }) {
    const [shiftId, setShiftId] = useState(shifts[0]?._id || "");
    const [from, setFrom] = useState(fmtYmd(new Date()));
    const [busy, setBusy] = useState(false);
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Assign shift to {count} employee(s)</DialogTitle>
                    <DialogDescription>Applies from the chosen date. Earlier days keep their previous shift.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    <div className="grid gap-2">
                        {shifts.map((s) => (
                            <label key={s._id} className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer ${String(shiftId) === String(s._id) ? "border-foreground/40 bg-muted/50" : "border-border"}`}>
                                <input type="radio" name="shift" checked={String(shiftId) === String(s._id)} onChange={() => setShiftId(s._id)} />
                                <span className="h-3 w-3 rounded" style={{ background: s.color }} />
                                <span className="flex-1 text-sm text-foreground">{s.name}</span>
                                <span className="text-xs text-muted-foreground">{s.startTime}–{s.endTime}</span>
                            </label>
                        ))}
                    </div>
                    <Field label="Effective from"><TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button disabled={busy || !shiftId} onClick={async () => { setBusy(true); await onAssign(shiftId, from); setBusy(false); }}>{busy ? "Assigning…" : "Assign"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
