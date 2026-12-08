/**
 * QuickBase reports — calculations.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/qbReports.test.ts
 */
import assert from "assert";
import {
    istDay, istWeek, taskActualHours, scopeKeyword, estimateRow, groupVariance, groupByEmployee, estimateSummary,
    slaRow, slaSummary, percentile, worstLate, slaWeekly,
} from "../../services/reports/qbReportsCore";
import { parseRange } from "../../services/reports/qbReports";

let passed = 0;
const t = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log("ok -", name);
};

const emp = (id: string, name: string, logs: [number, number][]) => ({ _id: id, name, workLogs: logs.map(([hours, qcHours]) => ({ hours, qcHours })) });
const task = (o: any = {}) => ({
    _id: o._id || "t1",
    project: { projectNumber: "P-1", projectName: "Job" },
    orderType: ["TakeOff"],
    draftingStatus: "Completed",
    employee: [],
    ...o,
    qb: { rid: 100, cycle: 0, taskType: "Takeoff", scope: "Drywall takeoff", coordinator: "Ann", branch: "B1", estHours: 10, ...(o.qb || {}) },
});

t("IST day and week", () => {
    assert.strictEqual(istDay("2026-12-03T20:00:00Z"), "2026-12-04"); // 01:30 IST next day
    assert.strictEqual(istWeek("2026-12-04T06:00:00Z"), "2026-11-30"); // Friday -> Monday
    assert.strictEqual(istDay(null), null);
});

t("actual hours: logs (drafting + QC), else task totals", () => {
    assert.strictEqual(taskActualHours({ employee: [emp("a", "A", [[3, 1], [2, 0]])] }), 6);
    assert.strictEqual(taskActualHours({ employee: [], draftingHours: 4, qcHours: 0.5 }), 4.5);
});

t("scope keywords", () => {
    assert.strictEqual(scopeKeyword("GWB Takeoff"), "Drywall");
    assert.strictEqual(scopeKeyword("Roofing take-off"), "Roofing");
    assert.strictEqual(scopeKeyword("Shop drawings rev"), "Shop drawings");
    assert.strictEqual(scopeKeyword("Wall panel layout"), "Layout");
    assert.strictEqual(scopeKeyword("Something"), "Other");
    assert.strictEqual(scopeKeyword(""), "Not set");
});

t("estimate row: variance h and %, over 25% flag", () => {
    const r = estimateRow(task({ employee: [emp("a", "A", [[13, 0]])] }));
    assert.strictEqual(r.actual, 13);
    assert.strictEqual(r.varianceH, 3);
    assert.strictEqual(r.variancePct, 30);
    assert.strictEqual(r.over25, true);
    assert.strictEqual(r.scopeKey, "Drywall");
});

t("no QuickBase estimate: no variance, not flagged", () => {
    const r = estimateRow(task({ qb: { estHours: null }, employee: [emp("a", "A", [[5, 0]])] }));
    assert.strictEqual(r.varianceH, null);
    assert.strictEqual(r.variancePct, null);
    assert.strictEqual(r.over25, false);
});

t("groups compare like with like (estimate totals only from tasks with an estimate)", () => {
    const rows = [
        estimateRow(task({ _id: "1", employee: [emp("a", "A", [[12, 0]])] })),
        estimateRow(task({ _id: "2", qb: { estHours: 0 }, employee: [emp("a", "A", [[50, 0]])] })),
    ];
    const [g] = groupVariance(rows, (r) => r.taskType);
    assert.strictEqual(g.tasks, 2);
    assert.strictEqual(g.withEstimate, 1);
    assert.strictEqual(g.est, 10);
    assert.strictEqual(g.actual, 12);
    assert.strictEqual(g.variancePct, 20);
    const s = estimateSummary(rows);
    assert.strictEqual(s.withEstimate, 1);
    assert.strictEqual(s.varianceH, 2);
});

t("per employee: estimate shared by hours booked", () => {
    const rows = [estimateRow(task({ employee: [emp("a", "A", [[6, 0]]), emp("b", "B", [[2, 0]])] }))];
    const g = groupByEmployee(rows);
    const a = g.find((x) => x.key === "A")!;
    const b = g.find((x) => x.key === "B")!;
    assert.strictEqual(a.est, 7.5);
    assert.strictEqual(b.est, 2.5);
    assert.strictEqual(a.actual + b.actual, 8);
});

t("SLA row: on time vs original and revised due; turnaround from QuickBase created", () => {
    const r = slaRow(
        task({ completedAt: "2026-12-05T10:00:00Z", dueDateByClient: "2026-12-04T10:00:00Z", revisedDueDate: "2026-12-06T10:00:00Z", assignedDate: "2026-12-01T05:00:00Z" }),
        "2026-11-30T05:00:00Z"
    );
    assert.strictEqual(r.onTimeOriginal, false);
    assert.strictEqual(r.onTimeRevised, true);
    assert.strictEqual(r.lateDays, 0);
    assert.strictEqual(r.turnaroundDays, 5);
});

t("SLA row: same IST day counts as on time; no due date -> unknown", () => {
    const r = slaRow(task({ completedAt: "2026-12-04T17:00:00Z", dueDateByClient: "2026-12-04T05:00:00Z" })); // 22:30 IST same day
    assert.strictEqual(r.onTimeOriginal, true);
    const u = slaRow(task({ completedAt: "2026-12-04T05:00:00Z", qb: { due: null } }));
    assert.strictEqual(u.onTimeOriginal, null);
});

t("percentile (nearest rank)", () => {
    assert.strictEqual(percentile([5, 1, 3], 50), 3);
    assert.strictEqual(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90), 9);
    assert.strictEqual(percentile([], 50), null);
});

t("SLA summary: on-time %, corrections rate, first-time-right", () => {
    const rows = [
        slaRow(task({ _id: "a", qb: { rid: 1 }, completedAt: "2026-12-02T05:00:00Z", dueDateByClient: "2026-12-03T05:00:00Z" })),
        slaRow(task({ _id: "b", qb: { rid: 2 }, completedAt: "2026-12-05T05:00:00Z", dueDateByClient: "2026-12-03T05:00:00Z" })),
        slaRow(task({ _id: "c", qb: { rid: 2, cycle: 1 }, taskType: "Revision", completedAt: "2026-12-06T05:00:00Z", dueDateByClient: "2026-12-07T05:00:00Z" })),
    ];
    const all = [{ rid: 1, cycle: 0, isRevision: false }, { rid: 2, cycle: 0, isRevision: false }, { rid: 2, cycle: 1, isRevision: true }];
    const s = slaSummary(rows, all);
    assert.strictEqual(s.completed, 3);
    assert.strictEqual(s.originals, 2);
    assert.strictEqual(s.revisions, 1);
    assert.strictEqual(s.onTimePct, 66.7);
    assert.strictEqual(s.correctionsRate, 0.5);
    assert.strictEqual(s.firstTimeRightPct, 50);
    assert.strictEqual(worstLate(rows)[0].taskId, "b");
    assert.strictEqual(slaWeekly(rows, all).length, 1);
});

t("date range: defaults to the last 90 days, swaps a reversed range", () => {
    const r = parseRange("2026-11-01", "2026-11-30");
    assert.strictEqual(r.start.toISOString(), "2026-10-31T18:30:00.000Z");
    assert.strictEqual(parseRange("2026-12-01", "2026-11-01").from, "2026-11-01");
    const d = parseRange(undefined, "2026-12-04");
    assert.strictEqual(d.from, "2026-09-06");
});

console.log(`${passed} passed`);
