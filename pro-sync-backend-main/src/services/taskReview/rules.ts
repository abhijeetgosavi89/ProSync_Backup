import { VERIFICATION_POINTS, REWORK_CAUSES } from "./template";

/**
 * Pure rules for the Task Review Form (no DB) — who may fill it and whether a
 * submission is valid. Unit-testable; used by the service and the edit gate.
 */

const SUPER_ADMIN_ROLES = ["super", "super developer", "super admin"];
const ADMIN_ROLES = ["admin"];
const REVIEWER_PARTS = new Set(["qc", "qc member", "task leader", "task leading", "task lead"]);
const WORKER_PARTS = new Set(["designer", "record owner"]);

/** "QC+Record Owner", "QC + Task Leading", "Record Owner+Task Leader" → ["qc", "record owner"] … */
export const workTypeParts = (workType: unknown): string[] =>
    String(workType || "")
        .split("+")
        .map((p) => p.trim().toLowerCase().replace(/\s+/g, " "))
        .filter(Boolean);

export const isReviewerWorkType = (workType: unknown) => workTypeParts(workType).some((p) => REVIEWER_PARTS.has(p));
export const isQcWorkType = (workType: unknown) => workTypeParts(workType).some((p) => p === "qc" || p === "qc member");
export const isWorkerWorkType = (workType: unknown) => workTypeParts(workType).some((p) => WORKER_PARTS.has(p));

const roleOf = (user: any) => String(user?.userRole || user?.role || "").trim().toLowerCase();
export const isSuperAdmin = (user: any) => SUPER_ADMIN_ROLES.includes(roleOf(user));
export const isAdmin = (user: any) => ADMIN_ROLES.includes(roleOf(user));

/**
 * May this user fill the form / mark the task Completed?
 * QC or Task Leader on THIS task (any combination), an Admin, or a Super Admin role.
 * Admin access applies across all client tasks regardless of assignedClients or task workType.
 */
export function reviewerRole(user: any, task: any): { ok: boolean; role: string | null } {
    if (!user) return { ok: false, role: null };
    const uid = String(user._id || user.id || "");
    const entry = (task?.employee || []).find((e: any) => String(e?._id) === uid);
    if (entry && isReviewerWorkType(entry.workType)) return { ok: true, role: String(entry.workType) };
    if (isSuperAdmin(user)) return { ok: true, role: "Super Admin" };
    if (isAdmin(user)) return { ok: true, role: "Admin" };
    return { ok: false, role: null };
}

const personOf = (e: any) => ({ _id: e._id, name: e.name || `${e.firstName || ""} ${e.lastName || ""}`.trim() });

/** Header people from the task: team members (designer/record owner) and QC members other than the filler. */
export function headerFor(task: any, user: any) {
    const uid = String(user?._id || "");
    const emps: any[] = task?.employee || [];
    return {
        teamMembers: emps.filter((e) => isWorkerWorkType(e.workType) && !isReviewerWorkType(e.workType)).map(personOf),
        firstQc: emps.filter((e) => isQcWorkType(e.workType) && String(e._id) !== uid).map(personOf),
        secondQc: { _id: user?._id, name: `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || user?.email || "" },
    };
}

export interface ReviewInput {
    answers?: Record<string, { answer?: string; comment?: string }> | { key: string; answer?: string; comment?: string }[];
    causes?: { key: string; percent?: number | string; remarks?: string; otherText?: string }[];
    noRework?: boolean;
    remarks?: string;
    firstQcIds?: string[];
}

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

/** Validate and normalise. Returns field errors keyed like "answers.q3_mistakes_in_checked", "causes", "remarks". */
export function validateReview(input: ReviewInput | undefined | null) {
    const errors: Record<string, string> = {};
    if (!input || typeof input !== "object") return { ok: false, errors: { form: "The review form is required." }, clean: null };

    // Section A — every point needs Yes / No / N/A; comments are optional.
    const byKey = new Map<string, { answer?: string; comment?: string }>();
    if (Array.isArray(input.answers)) for (const a of input.answers) byKey.set(String(a?.key), a);
    else if (input.answers && typeof input.answers === "object") for (const [k, v] of Object.entries(input.answers)) byKey.set(k, v as any);

    const answers = VERIFICATION_POINTS.map((p) => {
        const a = byKey.get(p.key) || {};
        const answer = String(a.answer || "").toLowerCase();
        const comment = clip(a.comment, 1000);
        if (!["yes", "no", "na"].includes(answer)) errors[`answers.${p.key}`] = "Choose Yes, No or N/A.";
        return { key: p.key, question: p.question, answer, comment };
    });

    // Section B — causes add up to exactly 100 %, unless "No rework".
    const noRework = input.noRework === true;
    const seen = new Set<string>();
    const causes: { key: string; label: string; otherText: string; percent: number; remarks: string }[] = [];
    if (!noRework) {
        for (const c of input.causes || []) {
            const def = REWORK_CAUSES.find((d) => d.key === c?.key);
            if (!def) { errors.causes = "Unknown rework cause."; continue; }
            if (seen.has(def.key)) { errors.causes = `"${def.label}" is listed twice.`; continue; }
            seen.add(def.key);
            const percent = Number(c.percent);
            if (!Number.isFinite(percent) || percent <= 0 || percent > 100) { errors[`causes.${def.key}`] = "Enter a percentage between 1 and 100."; continue; }
            const otherText = clip(c.otherText, 200);
            const remarks = clip(c.remarks, 500);
            // Remarks are optional; "Other" still needs a description (it names the cause).
            if (def.other && !otherText) errors[`causes.${def.key}`] = "Describe the other cause.";
            causes.push({ key: def.key, label: def.label, otherText, percent: Math.round(percent * 100) / 100, remarks });
        }
        if (!causes.length && !errors.causes) errors.causes = "Select at least one rework cause, or tick “No rework”.";
    }
    const totalPercent = Math.round(causes.reduce((s, c) => s + c.percent, 0) * 100) / 100;
    if (!noRework && causes.length && Math.abs(totalPercent - 100) > 0.01) errors.causes = `Rework causes must total 100% (currently ${totalPercent}%).`;

    // Section C
    // Section C — 2nd QC member remarks are optional.
    const remarks = clip(input.remarks, 3000);

    const ok = Object.keys(errors).length === 0;
    return {
        ok,
        errors,
        clean: ok ? { answers, causes, noRework, totalPercent: noRework ? 0 : totalPercent, remarks, firstQcIds: (input.firstQcIds || []).map(String) } : null,
    };
}
