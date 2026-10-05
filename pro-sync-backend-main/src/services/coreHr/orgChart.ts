import mongoose from "mongoose";
import Employee from "../../models/employeeModel/employee.model";
import { HrError } from "../hrService";

/**
 * Org chart from employee.reportingTo. The read is open to every signed-in
 * employee but returns only public fields (name, role, department, avatar).
 */

const PUBLIC = "firstName lastName designation department color initials reportingTo userRole";

export async function getOrgChart() {
    const people = await Employee.find({ isDeleted: { $ne: true } }).select(PUBLIC).sort({ firstName: 1 }).lean();
    const ids = new Set((people as any[]).map((p) => String(p._id)));
    // A manager who left (or a bad id) makes the person a root, not an orphan.
    return (people as any[]).map((p) => ({
        _id: p._id,
        name: `${p.firstName || ""} ${p.lastName || ""}`.trim(),
        designation: p.designation,
        department: p.department,
        color: p.color,
        initials: p.initials,
        managerId: p.reportingTo && ids.has(String(p.reportingTo)) ? String(p.reportingTo) : null,
    }));
}

/** Would making `managerId` the manager of `employeeId` create a loop? */
async function createsLoop(employeeId: string, managerId: string): Promise<boolean> {
    let current: string | null = managerId;
    const seen = new Set<string>();
    while (current) {
        if (current === employeeId) return true;
        if (seen.has(current)) return true; // existing loop in data — refuse
        seen.add(current);
        const m: any = await Employee.findById(current).select("reportingTo").lean();
        current = m?.reportingTo ? String(m.reportingTo) : null;
    }
    return false;
}

export async function setManager(employeeId: string, managerId: string | null) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee.");
    if (managerId) {
        if (!mongoose.isValidObjectId(managerId)) throw new HrError("Invalid manager.");
        if (managerId === employeeId) throw new HrError("Someone can't report to themselves.");
        const mgr = await Employee.exists({ _id: managerId, isDeleted: { $ne: true } });
        if (!mgr) throw new HrError("That manager isn't an active employee.");
        if (await createsLoop(employeeId, managerId)) throw new HrError("That would create a reporting loop.");
    }
    const res = await Employee.updateOne({ _id: employeeId }, { $set: { reportingTo: managerId || null } });
    if (!res.matchedCount) throw new HrError("Employee not found.", 404);
    return { employeeId, managerId };
}

export async function bulkSetManager(employeeIds: string[], managerId: string | null) {
    const results = { updated: 0, skipped: [] as { employeeId: string; reason: string }[] };
    for (const id of employeeIds || []) {
        try {
            await setManager(id, managerId);
            results.updated++;
        } catch (err: any) {
            results.skipped.push({ employeeId: id, reason: err.message });
        }
    }
    return results;
}
