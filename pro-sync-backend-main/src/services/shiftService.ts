import mongoose from "mongoose";
import moment from "moment-timezone";
import Shift, { IShift } from "../models/hrModel/shift.model";
import ShiftAssignment from "../models/hrModel/shiftAssignment.model";
import AttendanceSettings from "../models/attendanceSettingsModel/attendanceSettings.model";
import Employee from "../models/employeeModel/employee.model";

/**
 * Shifts & effective-dated assignments.
 *
 * Attendance recalculation asks "which shift applied to employee X on day D?"
 * thousands of times per run, so shifts and assignments (both small
 * collections) are held in a 60s in-memory snapshot and resolved without
 * touching the database per employee.
 */

export class ShiftError extends Error {
    status: number;
    constructor(message: string, status = 400) {
        super(message);
        this.status = status;
    }
}

const TZ = "Asia/Kolkata";
const TTL_MS = 60_000;

type Snapshot = {
    at: number;
    shifts: Map<string, any>;
    defaultShift: any | null;
    /** employeeId → assignments sorted by effectiveFrom DESC */
    assignments: Map<string, { shiftId: string; effectiveFrom: number }[]>;
};
let snapshot: Snapshot | null = null;

export function clearShiftCache(): void {
    snapshot = null;
}

let seeding: Promise<void> | null = null;

/** Create the default shift from the existing global AttendanceSettings once. */
export function ensureDefaultShift(): Promise<void> {
    if (!seeding) {
        seeding = (async () => {
            const exists = await Shift.exists({ isDefault: true, isDeleted: false });
            if (exists) return;
            const settings: any = await AttendanceSettings.getSettings();
            const s = settings?.shift || {};
            const workingDays: string[] = settings?.rules?.workingDays || ["monday", "tuesday", "wednesday", "thursday", "friday"];
            const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
            await Shift.create({
                name: "General Shift",
                code: "GEN",
                color: "#3b82f6",
                startTime: s.startTime || "08:45",
                endTime: s.endTime || "18:15",
                dayStartTime: s.dayStartTime || "06:00",
                graceMinutes: s.graceMinutes || 0,
                halfDayThresholdMinutes: s.halfDayThresholdMinutes || 285,
                fullDayThresholdMinutes: s.fullDayThresholdMinutes || 480,
                breakMinutes: settings?.rules?.lunchDeductionMinutes || 0,
                lateThresholdTime: settings?.rules?.lateComingPolicy?.thresholdTime,
                weeklyOffs: days.map((d, i) => (workingDays.includes(d) ? -1 : i)).filter((i) => i >= 0),
                isDefault: true,
            });
            clearShiftCache();
            console.log("🕘 [Shifts] Seeded default shift from attendance settings");
        })().catch((err) => {
            seeding = null;
            throw err;
        });
    }
    return seeding;
}

async function loadSnapshot(): Promise<Snapshot> {
    if (snapshot && Date.now() - snapshot.at < TTL_MS) return snapshot;
    await ensureDefaultShift();
    const [shifts, assignments] = await Promise.all([
        Shift.find({ isDeleted: false }).lean(),
        ShiftAssignment.find({}).select("employeeId shiftId effectiveFrom").sort({ effectiveFrom: -1 }).lean(),
    ]);
    const shiftMap = new Map((shifts as any[]).map((s) => [String(s._id), s]));
    const byEmp = new Map<string, { shiftId: string; effectiveFrom: number }[]>();
    for (const a of assignments as any[]) {
        const key = String(a.employeeId);
        if (!byEmp.has(key)) byEmp.set(key, []);
        byEmp.get(key)!.push({ shiftId: String(a.shiftId), effectiveFrom: new Date(a.effectiveFrom).getTime() });
    }
    snapshot = {
        at: Date.now(),
        shifts: shiftMap,
        defaultShift: (shifts as any[]).find((s) => s.isDefault) || null,
        assignments: byEmp,
    };
    return snapshot;
}

/**
 * The shift in force for an employee on a date, and whether it came from an
 * explicit assignment (explicit shifts also decide weekly offs).
 */
export async function resolveShiftFor(employeeId: string, date: Date): Promise<{ shift: any | null; explicit: boolean }> {
    const snap = await loadSnapshot();
    const day = moment.tz(date, TZ).endOf("day").valueOf();
    const list = snap.assignments.get(String(employeeId)) || [];
    for (const a of list) {
        if (a.effectiveFrom <= day) {
            const shift = snap.shifts.get(a.shiftId);
            if (shift) return { shift, explicit: !shift.isDefault };
            break; // assigned shift was deleted → default
        }
    }
    return { shift: snap.defaultShift, explicit: false };
}

// ─── CRUD ────────────────────────────────────────────────────────────

const EDITABLE = [
    "name", "code", "color", "startTime", "endTime", "dayStartTime", "graceMinutes",
    "halfDayThresholdMinutes", "fullDayThresholdMinutes", "breakMinutes", "lateThresholdTime",
    "weeklyOffs", "isNightShift",
];

function pick(data: any) {
    const out: any = {};
    for (const k of EDITABLE) if (data?.[k] !== undefined) out[k] = data[k];
    if (out.lateThresholdTime === "") out.lateThresholdTime = undefined;
    if (Array.isArray(out.weeklyOffs)) out.weeklyOffs = [...new Set(out.weeklyOffs.map(Number).filter((n: number) => n >= 0 && n <= 6))];
    return out;
}

export async function listShifts() {
    const snap = await loadSnapshot();
    const today = new Date();
    const counts = new Map<string, number>();
    const employees = await Employee.find({ isDeleted: { $ne: true } }).select("_id").lean();
    for (const e of employees as any[]) {
        const { shift } = await resolveShiftFor(String(e._id), today);
        if (shift) counts.set(String(shift._id), (counts.get(String(shift._id)) || 0) + 1);
    }
    return [...snap.shifts.values()]
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.startTime.localeCompare(b.startTime))
        .map((s) => ({ ...s, employeeCount: counts.get(String(s._id)) || 0 }));
}

export async function createShift(data: any, userId?: string) {
    const payload = pick(data);
    if (!payload.name?.trim()) throw new ShiftError("Shift name is required.");
    if (!payload.code) payload.code = payload.name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "SHF";
    const shift = await Shift.create({ ...payload, createdBy: userId });
    clearShiftCache();
    return shift;
}

export async function updateShift(id: string, data: any, userId?: string) {
    if (!mongoose.isValidObjectId(id)) throw new ShiftError("Invalid shift id.");
    const shift = await Shift.findOne({ _id: id, isDeleted: false });
    if (!shift) return null;
    Object.assign(shift, pick(data), { updatedBy: userId });
    await shift.save();
    clearShiftCache();
    return shift;
}

export async function setDefaultShift(id: string, userId?: string) {
    const shift = await Shift.findOne({ _id: id, isDeleted: false });
    if (!shift) return null;
    await Shift.updateMany({ isDefault: true }, { $set: { isDefault: false } });
    shift.isDefault = true;
    shift.updatedBy = userId as any;
    await shift.save();
    clearShiftCache();
    return shift;
}

export async function deleteShift(id: string, userId?: string) {
    const shift = await Shift.findOne({ _id: id, isDeleted: false });
    if (!shift) return null;
    if (shift.isDefault) throw new ShiftError("The default shift can't be deleted. Make another shift the default first.");
    shift.isDeleted = true;
    shift.updatedBy = userId as any;
    await shift.save();
    clearShiftCache();
    return shift;
}

/** Assign one shift to many employees from a date (replaces a same-day assignment). */
export async function assignShift(input: { employeeIds: string[]; shiftId: string; effectiveFrom?: string; note?: string }, userId?: string) {
    const ids = [...new Set((input.employeeIds || []).filter((i) => mongoose.isValidObjectId(i)))];
    if (!ids.length) throw new ShiftError("Select at least one employee.");
    const shift = await Shift.findOne({ _id: input.shiftId, isDeleted: false });
    if (!shift) throw new ShiftError("Shift not found.");
    const from = moment.tz(input.effectiveFrom || new Date(), TZ).startOf("day").toDate();

    await ShiftAssignment.bulkWrite(
        ids.map((employeeId) => ({
            updateOne: {
                filter: { employeeId: new mongoose.Types.ObjectId(employeeId), effectiveFrom: from },
                update: { $set: { shiftId: shift._id, assignedBy: userId, note: input.note } },
                upsert: true,
            },
        })),
        { ordered: false }
    );
    clearShiftCache();
    return { assigned: ids.length, shift: shift.name, effectiveFrom: from };
}

export async function getAssignmentHistory(employeeId: string) {
    return ShiftAssignment.find({ employeeId })
        .populate("shiftId", "name code color startTime endTime")
        .populate("assignedBy", "firstName lastName")
        .sort({ effectiveFrom: -1 })
        .limit(50)
        .lean();
}

/** Employees × days grid with the shift applying on each day. */
export async function getRoster(fromStr?: string, toStr?: string, departmentId?: string) {
    const from = moment.tz(fromStr || new Date(), TZ).startOf("isoWeek");
    const to = toStr ? moment.tz(toStr, TZ).endOf("day") : from.clone().add(6, "days").endOf("day");
    if (to.diff(from, "days") > 62) throw new ShiftError("Roster range is limited to 62 days.");

    const filter: any = { isDeleted: { $ne: true } };
    if (departmentId && mongoose.isValidObjectId(departmentId)) filter.departmentId = departmentId;
    const employees = await Employee.find(filter).select("firstName lastName email department designation color").sort({ firstName: 1 }).lean();

    const days: string[] = [];
    for (const d = from.clone(); d.isSameOrBefore(to, "day"); d.add(1, "day")) days.push(d.format("YYYY-MM-DD"));

    const rows = [];
    for (const e of employees as any[]) {
        const cells = [];
        for (const day of days) {
            const date = moment.tz(day, TZ).toDate();
            const { shift, explicit } = await resolveShiftFor(String(e._id), date);
            const dow = moment.tz(day, TZ).day();
            cells.push({
                date: day,
                shiftId: shift ? String(shift._id) : null,
                weeklyOff: !!shift && (shift.weeklyOffs || []).includes(dow),
                explicit,
            });
        }
        rows.push({ employee: e, cells });
    }
    const snap = await loadSnapshot();
    return { days, rows, shifts: [...snap.shifts.values()] };
}

export async function getCurrentShiftMap(employeeIds: string[]): Promise<Map<string, IShift | null>> {
    const map = new Map<string, any>();
    const now = new Date();
    for (const id of employeeIds) map.set(String(id), (await resolveShiftFor(String(id), now)).shift);
    return map;
}
