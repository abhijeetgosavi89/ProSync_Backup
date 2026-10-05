import { Request, Response, NextFunction, RequestHandler } from "express";
import mongoose from "mongoose";
import HrAccess from "../models/hrModel/hrAccess.model";
import Employee from "../models/employeeModel/employee.model";
import { hasExactRole } from "./requireExactRoles";
import logger from "../utils/logger";

/**
 * HR Access = Super Developer + the members of the HrAccess list.
 *
 * Membership is cached in memory for 60s (and cleared whenever the list
 * changes) because it is checked on every HR / attendance-admin request.
 */

/** People added automatically the first time the list is read (by name). */
const DEFAULT_MEMBERS = [
    { firstName: "Sandeep", lastName: "Bhuse" },
    { firstName: "Amol", lastName: "Patil" },
];

let cache: { ids: Set<string>; at: number } | null = null;
const TTL_MS = 60_000;

export function clearHrAccessCache(): void {
    cache = null;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Load (and, on first ever read, seed) the singleton list. */
export async function getHrAccessDoc() {
    let doc = await HrAccess.findOne({ key: "hr-access" });
    if (!doc) doc = await HrAccess.create({ key: "hr-access", members: [] });

    if (!doc.seededAt) {
        for (const person of DEFAULT_MEMBERS) {
            const emp: any = await Employee.findOne({
                isDeleted: { $ne: true },
                firstName: { $regex: `^${escapeRegex(person.firstName)}$`, $options: "i" },
                lastName: { $regex: `^${escapeRegex(person.lastName)}$`, $options: "i" },
            })
                .select("_id")
                .lean();
            if (!emp) {
                logger.warn(`[HR Access] Default member ${person.firstName} ${person.lastName} not found — skipped`);
                continue;
            }
            if (!doc.members.some((m) => String(m.employeeId) === String(emp._id))) {
                doc.members.push({ employeeId: emp._id, addedAt: new Date() } as any);
            }
        }
        doc.seededAt = new Date();
        await doc.save();
        clearHrAccessCache();
    }
    return doc;
}

/** Default members who don't exist in ProSync yet (shown as a hint on the HR Access page). */
export async function getMissingDefaultMembers(): Promise<string[]> {
    const missing: string[] = [];
    for (const person of DEFAULT_MEMBERS) {
        const found = await Employee.exists({
            isDeleted: { $ne: true },
            firstName: { $regex: `^${escapeRegex(person.firstName)}$`, $options: "i" },
            lastName: { $regex: `^${escapeRegex(person.lastName)}$`, $options: "i" },
        });
        if (!found) missing.push(`${person.firstName} ${person.lastName}`);
    }
    return missing;
}

async function memberIds(): Promise<Set<string>> {
    if (cache && Date.now() - cache.at < TTL_MS) return cache.ids;
    const doc = await getHrAccessDoc();
    cache = { ids: new Set(doc.members.map((m) => String(m.employeeId))), at: Date.now() };
    return cache.ids;
}

export async function isHrAccessMember(userId?: string | mongoose.Types.ObjectId): Promise<boolean> {
    if (!userId) return false;
    return (await memberIds()).has(String(userId));
}

/** Super Developer or on the list. */
export async function isHrUser(user: any): Promise<boolean> {
    if (!user) return false;
    if (hasExactRole(user.userRole, "super developer")) return true;
    return isHrAccessMember(user._id);
}

/** The employee themselves, Super Developer, or HR Access. */
export async function canViewPrivate(viewer: any, targetEmployeeId: string): Promise<boolean> {
    if (!viewer) return false;
    if (String(viewer._id) === String(targetEmployeeId)) return true;
    return isHrUser(viewer);
}

export const requireHrAccess: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const user = (req as any).user;
        if (!user) {
            res.status(401).json({ success: false, message: "Authentication required." });
            return;
        }
        if (await isHrUser(user)) return next();
        logger.warn(`[requireHrAccess] Denied ${req.method} ${req.originalUrl} for ${user.email || user._id}`);
        res.status(403).json({ success: false, message: "HR access is required for this area.", code: "HR_FORBIDDEN" });
    } catch (err) {
        next(err);
    }
};

/**
 * Like authorizeRoles(...roles) — but HR Access members also pass.
 * Used on attendance admin routes (team view, export, log sheet, regularisations).
 */
export const rolesOrHr = (...roles: string[]): RequestHandler => {
    const allowed = roles.map((r) => r.toLowerCase());
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            const user = (req as any).user;
            const role = String(user?.userRole || "").toLowerCase();
            if (user && (allowed.includes(role) || role === "super" || role === "super developer" || (await isHrAccessMember(user._id)))) {
                return next();
            }
            res.status(403).json({ success: false, message: "You don't have access to this attendance area." });
        } catch (err) {
            next(err);
        }
    };
};

/**
 * For routes with :employeeId — the employee themselves, admins/super roles,
 * HR Access, or an attendance approver (they review punches for regularisation).
 */
export const selfOrAttendanceViewer: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const user = (req as any).user;
        const target = String(req.params.employeeId || "");
        const role = String(user?.userRole || "").toLowerCase();
        if (user && (String(user._id) === target || ["admin", "super", "super developer"].includes(role))) return next();
        if (user && (await isHrAccessMember(user._id))) return next();
        const { isUserApprover } = await import("../services/regularisationService");
        if (user && (await isUserApprover(String(user._id)))) return next();
        res.status(403).json({ success: false, message: "You can only view your own attendance." });
    } catch (err) {
        next(err);
    }
};
