// Unit tests for services/quickbase/plan.ts — pure, no DB.
// Run: npx ts-node --transpile-only src/scripts/tests/qbPlan.test.ts
import assert from "assert";
import { buildAutoTaskData, coordinatorDisplayName, isOpenQbStatus, matchCoordinator, newProjectNumber, qbPriority, resolveCoordinator } from "../../services/quickbase/plan";
import { DEFAULT_MAPPING } from "../../models/quickbaseModel/qbAutomation.model";
import Task from "../../models/taskModel/task.model";

let pass = 0;
const t = (name: string, fn: () => void) => {
    try { fn(); pass++; console.log("ok  ", name); } catch (e: any) { console.error("FAIL", name, "\n   ", e.message); process.exitCode = 1; }
};

t("open statuses", () => ["In Process", "Not Started", "Corrections Required", "Clarification", ""].forEach((s) => assert.ok(isOpenQbStatus(s), s)));
t("closed / delivered statuses", () => ["Completed", "Declined", "Cancelled", "Closed For Cleanup", "Pending Completion"].forEach((s) => assert.ok(!isOpenQbStatus(s), s)));
t("priority", () => { assert.strictEqual(qbPriority("High"), "High"); assert.strictEqual(qbPriority("Rush"), "High"); assert.strictEqual(qbPriority("Normal"), "Normal"); assert.strictEqual(qbPriority(null), "Normal"); });

const coords = [{ _id: "c1", fullName: "Nitin Sood" }, { _id: "c2", fullName: "Jane Smith" }, { _id: "c3", fullName: "John Smith" }];
t("coordinator by email initial+last", () => assert.strictEqual(matchCoordinator("nsood@thermalsystems.ca", coords), "c1"));
t("coordinator by email first.last", () => assert.strictEqual(matchCoordinator("jane.smith@x.ca", coords), "c2"));
t("coordinator ambiguous → null", () => assert.strictEqual(matchCoordinator("jsmith@x.ca", coords), null));
t("coordinator by name", () => assert.strictEqual(matchCoordinator("Nitin  Sood", coords), "c1"));
t("coordinator unknown → null", () => assert.strictEqual(matchCoordinator("zz@x.ca", coords), null));
t("coordinatorDisplayName strips email domains and keeps clean names", () => {
    assert.strictEqual(coordinatorDisplayName("kate.pagala@thermalsystems.ca"), "Kate Pagala");
    assert.strictEqual(coordinatorDisplayName("Kate Pagala <kpagala@thermalsystems.ca>"), "Kate Pagala");
    assert.strictEqual(coordinatorDisplayName("nsood@thermalsystems.ca"), "Nsood");
    assert.strictEqual(coordinatorDisplayName("James Bell"), "James Bell");
    assert.ok(!coordinatorDisplayName("kate.pagala@thermalsystems.ca").includes("@"));
});
t("resolveCoordinator resolves ProSync match or flags missing without email", () => {
    assert.deepStrictEqual(resolveCoordinator("nsood@thermalsystems.ca", coords), { name: "Nitin Sood", inProsync: true, coordinatorId: "c1" });
    assert.deepStrictEqual(resolveCoordinator("kate.pagala@thermalsystems.ca", coords), { name: "Kate Pagala", inProsync: false, coordinatorId: null });
});

t("project number: billing number", () => assert.strictEqual(newProjectNumber(5, { billingNumber: "c27-00698" }), "C27-00698"));
t("project number: blank → QB-rid", () => assert.strictEqual(newProjectNumber(16607, { billingNumber: "" }), "QB-16607"));
t("project number: a date is not a number", () => assert.strictEqual(newProjectNumber(9, { billingNumber: "March 09, 2026" }), "QB-9"));

const actor = "64b7f0f0f0f0f0f0f0f0f0f0";
const data = buildAutoTaskData({
    rid: 16607,
    task: { jobName: "No Frills 8131 Redstone", taskType: "Takeoff", scope: "Drywall", priority: "High", dueDate: "2026-12-07T00:00:00Z", startDate: "2026-12-04T00:00:00Z", estimatedTotalHours: "6", coordinator: "nsood@thermalsystems.ca" },
    project: { _id: "64b7f0f0f0f0f0f0f0f0f0f1", projectName: "No Frills 8131 Redstone", projectNumber: "2601111", clientName: "Thermal System", clientId: "68dc8fb83cb0ade4f0a10e00", projectType: "Drywall Takeoff", clientDepartment: "D01 Estimation" },
    rule: DEFAULT_MAPPING[0],
    teamId: "6943b408e153470c5eb3ac9c",
    coordinatorId: "64b7f0f0f0f0f0f0f0f0f0f2",
    actorId: actor,
});
t("task payload: status, people, link", () => {
    assert.strictEqual(data.draftingStatus, "Not Started"); assert.strictEqual(data.taskType, "New");
    assert.deepStrictEqual(data.employee, []); assert.strictEqual(data.qb.rid, 16607); assert.strictEqual(data.qb.seenAt, null);
    assert.deepStrictEqual(data.orderType, ["Drywall Takeoff"]); assert.strictEqual(data.priority, "High"); assert.strictEqual(data.estimatedTotalHours, 6);
    assert.strictEqual((data.dueDateByClient as Date).toISOString().slice(0, 10), "2026-12-07");
});
t("task payload passes the Task schema validation", () => {
    const err = new Task(data).validateSync();
    assert.ok(!err, err ? Object.keys(err.errors).join(", ") + ": " + err.message : "");
});
t("task payload: no coordinator → field omitted", () => {
    const d = buildAutoTaskData({ rid: 1, task: {}, project: { _id: "64b7f0f0f0f0f0f0f0f0f0f1", projectName: "X", projectNumber: "QB-1", clientName: "Thermal System" }, rule: DEFAULT_MAPPING[5], teamId: null, coordinatorId: null, actorId: actor });
    assert.ok(!("coordinatorId" in d)); assert.deepStrictEqual(d.teams, []); assert.strictEqual(d.dueDateByClient, null);
    assert.ok(!new Task(d).validateSync());
});

console.log(`\n${pass} passed${process.exitCode ? ", some FAILED" : ""}`);

// ─── Phase 2 decisions ───
import { dueDecision, revisionDecision } from "../../services/quickbase/plan";
const done = (id: string, completedAt: string, cycleKey = "") => ({ _id: id, draftingStatus: "Completed", completedAt, qb: { cycleKey } });
t("revision: corrections after delivery → create", () => {
    const d = revisionDecision([done("a", "2026-12-01T10:00:00Z")], { detectedAt: "2026-12-03T08:00:00Z" });
    assert.ok(d.create); assert.strictEqual(d.key, "corr:2026-12-03T08:00:00.000Z");
});
t("revision: status not seen changing → no", () => assert.ok(!revisionDecision([done("a", "2026-12-01")], null).create));
t("revision: open task exists → no", () => assert.ok(!revisionDecision([{ _id: "b", draftingStatus: "In Progress" }, done("a", "2026-12-01")], { detectedAt: "2026-12-03" }).create));
t("revision: change before the latest finish → no", () => assert.ok(!revisionDecision([done("a", "2026-12-04T00:00:00Z")], { detectedAt: "2026-12-03T00:00:00Z" }).create));
t("revision: already created for this change → no (idempotent)", () => {
    const key = "corr:2026-12-03T08:00:00.000Z";
    assert.ok(!revisionDecision([done("r1", "2026-12-04T00:00:00Z", key), done("a", "2026-12-01")], { detectedAt: "2026-12-03T08:00:00Z" }).create);
});
t("revision: a later second corrections round → create again", () => {
    const d = revisionDecision([done("r1", "2026-12-05T00:00:00Z", "corr:2026-12-03T08:00:00.000Z")], { detectedAt: "2026-12-06T09:00:00Z" });
    assert.ok(d.create); assert.notStrictEqual(d.key, "corr:2026-12-03T08:00:00.000Z");
});
t("revision: not linked → no", () => assert.ok(!revisionDecision([], { detectedAt: "2026-12-03" }).create));

t("due: QB date already applied → none", () => assert.strictEqual(dueDecision({ dueDateByClient: "2026-12-07", qb: { due: "2026-12-07T00:00:00Z" } }, "2026-12-07T00:00:00Z"), "none"));
t("due: no QB date → none", () => assert.strictEqual(dueDecision({ dueDateByClient: "2026-12-07" }, null), "none"));
t("due: QB moved → revise", () => assert.strictEqual(dueDecision({ dueDateByClient: "2026-12-07T00:00:00Z", qb: { due: "2026-12-07T00:00:00Z" } }, "2026-12-10T00:00:00Z"), "revise"));
t("due: QB moves while a ProSync End Date exists → still revise the Due Date", () => assert.strictEqual(dueDecision({ dueDateByClient: "2026-12-07T00:00:00Z", revisedDueDate: "2026-12-10T00:00:00Z", qb: { due: "2026-12-07T00:00:00Z" } }, "2026-12-10T00:00:00Z"), "revise"));
t("due: QB date equals the stored Due Date → record", () => assert.strictEqual(dueDecision({ dueDateByClient: "2026-12-10T00:00:00Z", revisedDueDate: "2026-12-12T00:00:00Z", qb: { due: "2026-12-07T00:00:00Z" } }, "2026-12-10T00:00:00Z"), "record"));
t("due: internal ProSync deadline differs but QB unchanged → none", () => assert.strictEqual(dueDecision({ dueDateByClient: "2026-12-05T00:00:00Z", qb: { due: "2026-12-07T00:00:00Z" } }, "2026-12-07T00:00:00Z"), "none"));
console.log(`\n${pass} passed (incl. phase 2)${process.exitCode ? ", some FAILED" : ""}`);
