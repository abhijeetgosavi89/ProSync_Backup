"use client";

import React from "react";
import { Calendar, Briefcase, Building2, Clock, Shield, UserRound, Fingerprint } from "lucide-react";
import { ReportsToButton, ProbationCard } from "../CoreHrTabs";
import { fmt, nameOf, tenure, Card, Row, Empty, DAYS } from "../ui";

export function ShiftBar({ shift }) {
    const toMin = (t) => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + m; };
    const s = toMin(shift.startTime), e = toMin(shift.endTime);
    const segs = e > s ? [[s, e]] : [[s, 1440], [0, e]];
    return (
        <div>
            <div className="relative h-3 rounded-full bg-muted overflow-hidden">
                {segs.map(([a, b], i) => <div key={i} className="absolute h-full rounded-full" style={{ left: `${(a / 1440) * 100}%`, width: `${((b - a) / 1440) * 100}%`, background: shift.color }} />)}
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground mt-1"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
        </div>
    );
}

export function JobTab({ emp, shift, accent, employeeId, showProbation, canEditManager, onChanged }) {
    const s = shift?.shift;
    const confirmIn = emp.dateOfConfirmation ? Math.round((new Date(emp.dateOfConfirmation) - Date.now()) / 864e5) : null;
    return (
        <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Employment" icon={Briefcase} className="lg:col-span-2">
                <div className="grid sm:grid-cols-2 gap-x-6">
                    <Row icon={Calendar} label="Date of joining" value={fmt(emp.dateOfJoining)} />
                    <Row icon={Calendar} label="Confirmation" value={emp.dateOfConfirmation ? `${fmt(emp.dateOfConfirmation)}${confirmIn > 0 ? ` (probation · ${confirmIn} days left)` : " · confirmed"}` : "—"} />
                    <Row icon={Building2} label="Department" value={emp.department} />
                    <Row icon={Briefcase} label="Designation" value={emp.designation} />
                    <Row icon={Shield} label="Role" value={emp.userRole} />
                    <Row
                        icon={UserRound}
                        label="Reports to"
                        value={
                            <span className="inline-flex items-center gap-2">
                                {emp.reportingToInfo ? nameOf(emp.reportingToInfo) : emp.reportingTo && typeof emp.reportingTo === "object" ? nameOf(emp.reportingTo) : "—"}
                                {canEditManager && <ReportsToButton employeeId={employeeId} currentId={emp.reportingToInfo?._id || (typeof emp.reportingTo === "string" ? emp.reportingTo : emp.reportingTo?._id)} name={nameOf(emp)} accent={accent} onChanged={onChanged} />}
                            </span>
                        }
                    />
                    <Row icon={Fingerprint} label="Biometric ID" value={emp.biometricId} mono />
                    <Row icon={Clock} label="Tenure" value={tenure(emp.dateOfJoining)} />
                </div>
            </Card>
            <Card title="Shift" icon={Clock}>
                {!s ? <Empty>No shift information.</Empty> : (
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <span className="h-10 w-10 rounded-xl flex items-center justify-center text-xs font-bold text-white" style={{ background: s.color }}>{s.code}</span>
                            <div>
                                <p className="font-semibold text-foreground">{s.name}{s.isDefault && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(default)</span>}</p>
                                <p className="text-sm text-muted-foreground">{s.startTime} – {s.endTime}{s.graceMinutes ? ` · ${s.graceMinutes} min grace` : ""}</p>
                            </div>
                        </div>
                        <ShiftBar shift={s} />
                        <div className="flex gap-1">
                            {DAYS.map((d, i) => {
                                const off = (s.weeklyOffs || []).includes(i);
                                return <span key={d} className={`flex-1 text-center rounded-md py-1 text-[11px] font-medium ${off ? "bg-muted text-muted-foreground line-through" : "text-white"}`} style={off ? undefined : { background: accent }}>{d}</span>;
                            })}
                        </div>
                        {shift?.history?.length > 0 && (
                            <div className="border-t border-border pt-3 space-y-1.5">
                                <p className="text-xs font-medium text-muted-foreground">History</p>
                                {shift.history.slice(0, 5).map((h) => (
                                    <p key={h._id} className="text-xs text-foreground flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full" style={{ background: h.shiftId?.color }} /> {h.shiftId?.name || "Deleted shift"} · from {fmt(h.effectiveFrom)}
                                    </p>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </Card>
            {showProbation && <ProbationCard employeeId={employeeId} emp={emp} accent={accent} />}
        </div>
    );
}
