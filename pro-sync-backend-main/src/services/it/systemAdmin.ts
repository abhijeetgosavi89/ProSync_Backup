/**
 * System Admin (IT) work — pure rules, unit tested in scripts/tests/systemAdmin.test.ts.
 * IT tasks live in the `ittasks` collection (it.task.model.ts) and IT projects in `itprojects`.
 *  - sanitizeITExtras: the optional System Admin fields a create / update may carry;
 *  - nextVersion / versionLabel: v1, v2… of a project tracked from a Feedback post;
 *  - postStatusFromVersions: what the Feedback post's status should be, given its versions.
 */

export const SYSTEM_ADMIN_LABEL = "System Admin";
export const IT_PRIORITIES = ["Low", "Normal", "High", "Urgent"] as const;
export const SUBTASK_STATUSES = ["Open", "In Progress", "Done"] as const;
/** Body keys handled by sanitizeITExtras (anything else is left to the existing IT task code). */
export const IT_EXTRA_KEYS = ["category", "subCategory", "subTasks", "linkedTo", "priority", "dueDate", "description", "version", "sourcePostId"] as const;

const isId = (v: unknown) => /^[a-f0-9]{24}$/i.test(String(v ?? ""));
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const date = (v: unknown): Date | null => {
    if (v === null || v === undefined || v === "") return null;
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? null : d;
};

export class ITValidationError extends Error {}

/**
 * Cleans the System Admin fields of a create / update body. Only keys present in the body are returned,
 * so an update that doesn't mention a field leaves it untouched. Throws ITValidationError on bad input.
 */
export function sanitizeITExtras(body: any): Record<string, any> {
    const out: Record<string, any> = {};
    if (!body || typeof body !== "object") return out;
    const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);

    if (has("category")) out.category = str(body.category, 80);
    if (has("subCategory")) out.subCategory = str(body.subCategory, 80);
    if (has("description")) out.description = str(body.description, 5000);
    if (has("priority")) out.priority = (IT_PRIORITIES as readonly string[]).includes(body.priority) ? body.priority : "Normal";
    if (has("dueDate")) out.dueDate = date(body.dueDate);

    if (has("linkedTo")) {
        const l = body.linkedTo || {};
        if (l.kind === "client") {
            const clientName = str(l.clientName, 200);
            if (!clientName) throw new ITValidationError("Choose the client this work is for, or pick Office");
            out.linkedTo = { kind: "client", clientId: isId(l.clientId) ? String(l.clientId) : null, clientName };
        } else {
            out.linkedTo = { kind: "office", clientId: null, clientName: "" };
        }
    }

    if (has("subTasks")) {
        const list = Array.isArray(body.subTasks) ? body.subTasks : [];
        if (list.length > 50) throw new ITValidationError("A task can have at most 50 sub-tasks");
        out.subTasks = list
            .map((s: any) => {
                const title = str(s?.title, 300);
                if (!title) return null;
                const status = (SUBTASK_STATUSES as readonly string[]).includes(s?.status) ? s.status : "Open";
                const hours = Number(s?.hours);
                return {
                    ...(isId(s?._id) ? { _id: String(s._id) } : {}),
                    title,
                    category: str(s?.category, 80),
                    subCategory: str(s?.subCategory, 80),
                    assigneeId: isId(s?.assigneeId) ? String(s.assigneeId) : null,
                    assigneeName: str(s?.assigneeName, 120),
                    status,
                    due: date(s?.due),
                    hours: Number.isFinite(hours) && hours > 0 ? Math.round(hours * 100) / 100 : 0,
                    doneAt: status === "Done" ? date(s?.doneAt) || new Date() : null,
                };
            })
            .filter(Boolean);
    }

    if (has("version")) {
        const v = Number(body.version);
        out.version = Number.isInteger(v) && v > 0 && v < 1000 ? v : null;
    }
    if (has("sourcePostId")) out.sourcePostId = isId(body.sourcePostId) ? String(body.sourcePostId) : null;
    return out;
}

/** Replaces the System Admin keys of a request body with their cleaned values (in place). */
export function applyITExtras(body: any) {
    const clean = sanitizeITExtras(body);
    for (const k of IT_EXTRA_KEYS) delete body[k];
    Object.assign(body, clean);
    return body;
}

export const nextVersion = (versions: (number | null | undefined)[]) =>
    Math.max(0, ...versions.map((v) => Number(v) || 0)) + 1;

export const versionLabel = (v: number | null | undefined, title: string) => `v${Number(v) || 1} – ${String(title || "").trim()}`.slice(0, 200);

const DONE = /^(completed|done|delivered)$/i;
const STARTED = /progress|review|qc|testing|hold/i;

/**
 * Status a tracked Feedback post should have, given its versions (IT tasks):
 *  - no versions → null (leave the post alone);
 *  - every version done → "Done";
 *  - any version started / done (but not all done) → "In progress";
 *  - otherwise (all Not Started) → "Planned".
 */
export function postStatusFromVersions(versions: { taskStatus?: string }[]): "Planned" | "In progress" | "Done" | null {
    if (!versions?.length) return null;
    const done = versions.filter((v) => DONE.test(String(v.taskStatus || ""))).length;
    if (done === versions.length) return "Done";
    if (done > 0 || versions.some((v) => STARTED.test(String(v.taskStatus || "")))) return "In progress";
    return "Planned";
}

/** Old IT project categories / Feedback topics → System Admin categories (used for new projects). */
export function itCategoryFor(old: unknown, name?: unknown): string {
    if (/prosync|develop|\bapps?\b|tool|generator|report/i.test(String(name ?? ""))) return "ProSync development";
    const s = String(old ?? "").toLowerCase();
    if (/hard|network|server|printer|device|office|facilit/.test(s)) return "Hardware / Network";
    if (/soft|licen|install|purchase|tool/.test(s)) return "Software & Licences";
    if (/access|account|email|vpn|password/.test(s)) return "Access & Accounts";
    if (/prosync|develop|app|bug|feature/.test(s)) return "ProSync development";
    return "Other";
}

/**
 * Release log numbers: a "release" is a finished version (IT task with a version number).
 * `revisions` = releases beyond v1 of the same project (how often something was reworked).
 */
export interface ReleaseRow { projectId: string; version: number; completedAt?: Date | string | null; createdAt?: Date | string | null; hours: number }
export function releaseStats(rows: ReleaseRow[], now = new Date()) {
    const done = rows.filter((r) => r.completedAt);
    const monthKey = (d: any) => new Date(d).toISOString().slice(0, 7);
    const thisMonth = monthKey(now);
    const revisions = done.filter((r) => (Number(r.version) || 1) > 1).length;
    const days = done
        .filter((r) => r.createdAt)
        .map((r) => (new Date(r.completedAt as any).getTime() - new Date(r.createdAt as any).getTime()) / 86400000)
        .filter((d) => d >= 0);
    const avg = (a: number[]) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
    return {
        releases: done.length,
        releasesThisMonth: done.filter((r) => monthKey(r.completedAt) === thisMonth).length,
        revisions,
        projects: new Set(rows.map((r) => r.projectId)).size,
        totalHours: Math.round(done.reduce((s, r) => s + (Number(r.hours) || 0), 0) * 10) / 10,
        avgBuildHours: avg(done.map((r) => Number(r.hours) || 0)),
        avgDaysToRelease: avg(days),
    };
}
