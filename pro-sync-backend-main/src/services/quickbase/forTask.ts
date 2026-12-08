/**
 * QuickBase panel inside a ProSync task — pure rules (no DB), unit tested in scripts/tests/qbForTask.test.ts.
 *  - rankTaskCandidates: which QuickBase task most likely belongs to this ProSync task (before it is linked);
 *  - historyEntries: the "History" tab timeline built from qb_changes.
 * The DB side is ./forTaskService.ts.
 */
import { normName } from "./match";

const DAY = 86_400_000;

/** Extra order types a QuickBase task type can mean (kept in step with the backfill script). */
export const extraFamily = (taskType?: string): string[] =>
    /take ?off/i.test(taskType || "")
        ? ["Cladding Cards", "Takeoff"]
        : /shop/i.test(taskType || "")
          ? ["LTR tracker", "TakeOff"]
          : /layout|card|3d/i.test(taskType || "")
            ? ["3D As Built", "Cladding Cards", "Shop Drawing"]
            : [];

export interface ForTaskQb {
    rid: number;
    dateCreated: Date | string | null;
    task: Record<string, any>;
    family: string[]; // order types the QB task type can mean ([] = unknown)
    linkedTo?: string | null; // another ProSync task already linked to it
}

export interface ForTaskPs {
    createdAt: Date | string;
    orderType?: string[];
    taskType?: string;
}

export interface RankedCandidate {
    rid: number;
    confidence: "high" | "medium" | "low";
    reason: string;
    days: number | null; // ProSync created minus QuickBase created, in days (+ = ProSync later)
    linkedTo: string | null;
    jobName: string;
    taskType: string;
    status: string;
    due: any;
    dateCreated: any;
}

/**
 * Ranks the QuickBase tasks of the same project (already filtered by the caller) for one ProSync task.
 *  - high:   created −3/+10 days around it, same order-type family, not linked elsewhere, and the only such one;
 *  - medium: in the window but there are several, or the order type is unknown;
 *  - low:    same project, outside the window (or already linked to another ProSync task — revisions share a QB task).
 * Order-type mismatches (both sides known) are dropped. Max 5, best first.
 */
export function rankTaskCandidates(ps: ForTaskPs, qb: ForTaskQb[], max = 5): RankedCandidate[] {
    const tc = new Date(ps.createdAt).getTime();
    const mine = (ps.orderType || []).map(normName).filter(Boolean);
    const isRevision = /revision/i.test(ps.taskType || "");
    const rows = qb
        .map((q) => {
            const qc = q.dateCreated ? new Date(q.dateCreated).getTime() : NaN;
            const fam = (q.family || []).map(normName).filter(Boolean);
            const familyKnown = fam.length > 0 && mine.length > 0;
            const familyOk = !familyKnown || mine.some((o) => fam.includes(o));
            const days = Number.isFinite(qc) && Number.isFinite(tc) ? Math.round(((tc - qc) / DAY) * 10) / 10 : null;
            const inWindow = days !== null && days >= -3 && days <= 10;
            return { q, days, inWindow, familyOk, familyKnown };
        })
        .filter((r) => r.familyOk);

    const free = rows.filter((r) => r.inWindow && !r.q.linkedTo);
    const out: RankedCandidate[] = rows.map((r) => {
        let confidence: RankedCandidate["confidence"] = "low";
        let reason = "Same project, created outside the usual window";
        if (r.inWindow && !r.q.linkedTo) {
            confidence = free.length === 1 && r.familyKnown ? "high" : "medium";
            reason = r.familyKnown ? "Same project and order type, created around the same time" : "Same project, created around the same time";
        } else if (r.q.linkedTo) {
            reason = isRevision ? "Same project — the original task is linked to this QuickBase task (corrections round)" : "Already linked to another ProSync task";
            if (isRevision) confidence = "medium";
        }
        return {
            rid: r.q.rid,
            confidence,
            reason,
            days: r.days,
            linkedTo: r.q.linkedTo || null,
            jobName: String(r.q.task?.jobName || ""),
            taskType: String(r.q.task?.taskType || ""),
            status: String(r.q.task?.status || ""),
            due: r.q.task?.dueDate ?? null,
            dateCreated: r.q.dateCreated,
        };
    });
    const rank = { high: 0, medium: 1, low: 2 } as const;
    return out
        .sort((a, b) => rank[a.confidence] - rank[b.confidence] || Math.abs(a.days ?? 1e9) - Math.abs(b.days ?? 1e9) || b.rid - a.rid)
        .slice(0, max);
}

/** Fields that change on every edit and say nothing to the user. */
const NOISE = /^(date modified|last modified by|record id#?|record owner|days overdue|total task duration|estimated percentage complete)/i;
/** Comment logs (append-only) are shown on the Comments tab, not as field changes. */
const LOG_FIELD = /history|checks|internal communication|clarification|notes?$|comments?$/i;

const plain = (v: any): string => {
    if (v === null || v === undefined || v === "") return "";
    if (Array.isArray(v)) return v.map(plain).filter(Boolean).join(", ");
    if (typeof v === "object") return String(v.name ?? v.user ?? v.email ?? JSON.stringify(v));
    const s = String(v);
    // ISO date / datetime → keep as is (the UI formats it); trim long text
    return s.length > 160 ? `${s.slice(0, 157)}…` : s;
};

export type HistoryKind = "created" | "deleted" | "status" | "due" | "comments" | "update";

export interface HistoryEntry {
    at: Date | string;
    kind: HistoryKind;
    title: string;
    items: { label: string; from: string; to: string }[];
    newComments: number;
}

/** qb_changes rows (newest first) → timeline entries. Entries with nothing to show are dropped. */
export function historyEntries(changes: any[]): HistoryEntry[] {
    const out: HistoryEntry[] = [];
    for (const c of changes || []) {
        const at = c.dateModified || c.detectedAt;
        if (c.kind === "created") {
            out.push({ at, kind: "created", title: "Created in QuickBase", items: [], newComments: Number(c.newComments) || 0 });
            continue;
        }
        if (c.kind === "deleted") {
            out.push({ at, kind: "deleted", title: "Deleted in QuickBase", items: [], newComments: 0 });
            continue;
        }
        const items = (c.changes || [])
            .filter((x: any) => x?.label && !NOISE.test(x.label) && !LOG_FIELD.test(x.label))
            .map((x: any) => ({ label: String(x.label), from: plain(x.from), to: plain(x.to) }))
            .filter((x: any) => x.from !== x.to);
        const newComments = Number(c.newComments) || 0;
        if (!items.length && !newComments) continue;
        const status = items.find((i: any) => /^status$/i.test(i.label));
        const due = items.find((i: any) => /due date/i.test(i.label));
        const kind: HistoryKind = status ? "status" : due ? "due" : items.length ? "update" : "comments";
        const title = status
            ? `Status: ${status.to || "—"}`
            : due
              ? "Due date changed"
              : items.length
                ? `${items.length} field${items.length > 1 ? "s" : ""} changed`
                : `${newComments} new comment${newComments > 1 ? "s" : ""}`;
        out.push({ at, kind, title, items, newComments });
    }
    return out;
}
