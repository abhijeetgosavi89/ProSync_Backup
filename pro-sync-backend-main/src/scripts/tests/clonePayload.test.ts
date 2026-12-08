// The QuickBase automation's revision payload must equal the Quick Clone dialog's payload.
// Loads the real frontend helper (step-track-main/app/utils/clonePayload.js) and compares it with the backend twin.
// Run: npx ts-node --transpile-only src/scripts/tests/clonePayload.test.ts
import assert from "assert";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { buildClonePayload, buildRevisionPayload } from "../../services/task/clonePayload";

const FRONT = path.resolve(__dirname, "../../../../step-track-main/app/utils/clonePayload.js");
const src = fs.readFileSync(FRONT, "utf8").replace(/^export\s+/m, "");
// eslint-disable-next-line no-new-func
const frontBuild = new Function(`${src}; return buildClonePayload;`)() as (t: any, o: any) => any;

let pass = 0;
const t = (name: string, fn: () => void) => {
    try { fn(); pass++; console.log("ok  ", name); } catch (e: any) { console.error("FAIL", name, "\n   ", e.message); process.exitCode = 1; }
};
const oid = () => new mongoose.Types.ObjectId();
/** a task as the server holds it (ObjectIds) */
const serverTask = () => ({
    _id: oid(),
    project: { _id: oid(), projectDate: new Date("2026-11-01"), projectName: "CF Market Mall", projectNumber: "2516027", clientName: "Thermal System", clientDepartment: "D01 Estimation", clientId: oid(), projectType: "TakeOff", taskOwnerName: "" },
    coordinatorId: oid(),
    teams: [oid()],
    orderType: ["Drywall Takeoff"],
    priority: "High",
    difficultyLevel: "Easy",
    taskType: "New",
    employee: [{ _id: oid(), firstName: "A", lastName: "B", name: "A B", initial: "AB", color: "#10B981", workType: "Designer", workLogs: [{ date: new Date(), hours: 3, qcHours: 0 }], employeeErrors: [{ x: 1 }] }],
    draftingHours: 7,
});
/** the same task as the browser receives it (JSON) */
const asBrowser = (x: any) => JSON.parse(JSON.stringify(x));
const opts = { assignedDate: "2026-12-04", dueDateByClient: "2026-12-07", createdBy: "64b7f0f0f0f0f0f0f0f0f0f0" };

t("backend payload (from DB task) === frontend payload (from JSON task)", () => {
    const task = serverTask();
    assert.deepStrictEqual(asBrowser(buildClonePayload(task, opts)), asBrowser(frontBuild(asBrowser(task), opts)));
});
t("same with a populated coordinator", () => {
    const task: any = serverTask();
    const populated = { ...task, coordinatorId: { _id: task.coordinatorId, fullName: "X" } };
    // the browser gets the populated object; mongoose casts it back to the id on save, so compare ids
    const b = asBrowser(buildClonePayload(populated, opts));
    const f = asBrowser(frontBuild(asBrowser(populated), opts));
    assert.strictEqual(b.coordinatorId, String(task.coordinatorId));
    assert.strictEqual(f.coordinatorId._id, String(task.coordinatorId));
});
t("teams are strings (suggestRevisionNumber compares strings)", () => {
    const p: any = buildClonePayload(serverTask(), opts);
    assert.ok(p.teams.every((x: any) => typeof x === "string"));
});
t("work logs and errors are never copied", () => {
    const p: any = buildClonePayload(serverTask(), opts);
    assert.deepStrictEqual(p.employee[0].workLogs, []); assert.deepStrictEqual(p.employee[0].employeeErrors, []);
    assert.strictEqual(p.draftingHours, 0);
});
t("revision payload: Revision, no number, Not Started, same project/teams/order types", () => {
    const task = serverTask();
    const r: any = buildRevisionPayload(task, opts);
    assert.strictEqual(r.taskType, "Revision"); assert.ok(!("revisionNumber" in r)); assert.strictEqual(r.draftingStatus, "Not Started");
    const f = frontBuild(asBrowser(task), opts);
    assert.deepStrictEqual(asBrowser(r.teams), f.teams); assert.deepStrictEqual(r.orderType, f.orderType); assert.strictEqual(r.project._id, f.project._id);
    assert.strictEqual(r.clonedFrom, String(task._id));
});
t("defaults match for a sparse task", () => {
    const sparse = { _id: "a", project: { _id: "p" } };
    assert.deepStrictEqual(asBrowser(buildClonePayload(sparse, opts)), asBrowser(frontBuild(sparse, opts)));
});

console.log(`\n${pass} passed${process.exitCode ? ", some FAILED" : ""}`);
