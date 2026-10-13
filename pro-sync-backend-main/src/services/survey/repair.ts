import { Survey, SurveyAssignment, SurveyResponse } from "../../models/surveyModel/survey.models";

/**
 * Survey data health.
 *
 * Background: for a while the SurveyAssignment schema lost its `status` field, so
 * pairs created then were saved with no status, and old submitted pairs could get a
 * new `draft` written onto them. This module detects and repairs both, and checks
 * the schema on boot so a missing critical field is never silent again.
 */

export const ASSIGNMENT_STATUSES = ["pending", "in_progress", "submitted", "excused"] as const;

/** Critical schema paths — logged loudly if any is missing. */
export function assertSurveySchema(): string[] {
    const need: [any, string, string[]][] = [
        [SurveyAssignment, "SurveyAssignment", ["surveyId", "raterId", "subjectId", "status", "draft", "progress"]],
        [Survey, "Survey", ["status", "startAt", "endAt", "title"]],
        [SurveyResponse, "SurveyResponse", ["surveyId", "subjectId", "payload", "submittedOn"]],
    ];
    const missing: string[] = [];
    for (const [model, name, paths] of need) for (const p of paths) if (!model.schema.path(p)) missing.push(`${name}.${p}`);
    const enumValues: string[] = (SurveyAssignment.schema.path("status") as any)?.enumValues || [];
    for (const v of ASSIGNMENT_STATUSES) if (!enumValues.includes(v)) missing.push(`SurveyAssignment.status enum "${v}"`);
    if (missing.length) console.error(`[Survey] SCHEMA ERROR — missing: ${missing.join(", ")}. Submits, counts and reminders will break.`);
    return missing;
}

const hasDraft = (a: any) => !!a?.draft && typeof a.draft === "object" && Object.keys(a.draft).length > 0;

/** Pure: what (if anything) to change on one pair. */
export function planRepair(a: any): { set: Record<string, any>; reason: string } | null {
    if (!ASSIGNMENT_STATUSES.includes(a?.status)) {
        // No submit could succeed without a status, so these were never submitted.
        return { set: { status: hasDraft(a) || (a?.progress || 0) > 0 ? "in_progress" : "pending" }, reason: "missing status" };
    }
    if ((a.status === "submitted" || a.status === "excused") && a.draft != null) {
        // Answers must never sit on a submitted/excused pair (anonymity).
        return { set: a.status === "submitted" ? { draft: null, progress: 100 } : { draft: null }, reason: `${a.status} pair had a draft` };
    }
    return null;
}

/** Safe automatic fix (runs once per process): give pairs without a status their correct one. */
export async function restoreMissingStatuses() {
    const bad = { status: { $nin: [...ASSIGNMENT_STATUSES] } };
    const started = await SurveyAssignment.updateMany({ ...bad, $or: [{ progress: { $gt: 0 } }, { draft: { $type: "object", $ne: {} } }] }, { $set: { status: "in_progress" } });
    const fresh = await SurveyAssignment.updateMany(bad, { $set: { status: "pending" } });
    const n = (started.modifiedCount || 0) + (fresh.modifiedCount || 0);
    if (n) console.log(`[Survey] repaired ${n} pair(s) with no status (${started.modifiedCount} in progress, ${fresh.modifiedCount} not started)`);
    return n;
}

let healthy: Promise<void> | null = null;
/** Called before survey work: schema check + one-time status repair. Never throws. */
export function ensureHealthy(): Promise<void> {
    if (!healthy) {
        healthy = (async () => {
            assertSurveySchema();
            await restoreMissingStatuses();
        })().catch((e) => { console.error("[Survey] health check failed", e); healthy = null; });
    }
    return healthy;
}
