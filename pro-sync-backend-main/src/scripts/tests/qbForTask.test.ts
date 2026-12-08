/**
 * QuickBase panel in a task — candidate ranking and history timeline.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/qbForTask.test.ts
 */
import assert from "assert";
import { extraFamily, historyEntries, rankTaskCandidates } from "../../services/quickbase/forTask";

let passed = 0;
const t = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log("ok -", name);
};

const ps = { createdAt: "2026-12-05T06:00:00Z", orderType: ["Drywall Takeoff"], taskType: "New" };
const qb = (rid: number, created: string, family: string[] = ["Drywall Takeoff"], linkedTo: string | null = null) => ({
    rid,
    dateCreated: created,
    task: { jobName: `Job ${rid}`, taskType: "Takeoff", status: "In Progress", dueDate: "2026-12-09" },
    family,
    linkedTo,
});

t("one QB task in the window, same order type -> high", () => {
    const r = rankTaskCandidates(ps, [qb(1, "2026-12-04T10:00:00Z"), qb(2, "2026-10-20T10:00:00Z")]);
    assert.strictEqual(r[0].rid, 1);
    assert.strictEqual(r[0].confidence, "high");
    assert.strictEqual(r[1].confidence, "low");
});

t("two in the window -> medium, closest first", () => {
    const r = rankTaskCandidates(ps, [qb(1, "2026-12-01T06:00:00Z"), qb(2, "2026-12-04T06:00:00Z")]);
    assert.deepStrictEqual(r.map((x) => [x.rid, x.confidence]), [[2, "medium"], [1, "medium"]]);
});

t("order-type mismatch is dropped; unknown family is kept as medium", () => {
    const r = rankTaskCandidates(ps, [qb(1, "2026-12-04T06:00:00Z", ["Shop Drawing"]), qb(2, "2026-12-04T06:00:00Z", [])]);
    assert.strictEqual(r.length, 1);
    assert.strictEqual(r[0].rid, 2);
    assert.strictEqual(r[0].confidence, "medium");
});

t("already linked elsewhere: low for a new task, medium for a revision", () => {
    const linked = [qb(1, "2026-12-04T06:00:00Z", ["Drywall Takeoff"], "abc")];
    assert.strictEqual(rankTaskCandidates(ps, linked)[0].confidence, "low");
    const rev = rankTaskCandidates({ ...ps, taskType: "Revision" }, linked)[0];
    assert.strictEqual(rev.confidence, "medium");
    assert.match(rev.reason, /corrections/);
});

t("window is -3/+10 days from QuickBase created", () => {
    const r = rankTaskCandidates(ps, [qb(1, "2026-11-24T06:00:00Z"), qb(2, "2026-12-09T06:00:00Z")]);
    assert.ok(r.every((x) => x.confidence === "low")); // 11 days before, 4 days after
});

t("extra families for takeoff / shop drawings", () => {
    assert.ok(extraFamily("Takeoff").includes("Takeoff"));
    assert.ok(extraFamily("Shop Drawings").includes("TakeOff"));
    assert.deepStrictEqual(extraFamily("Other"), []);
});

t("history: created, status, due, noise and comment logs", () => {
    const h = historyEntries([
        { kind: "updated", detectedAt: "2026-12-06", changes: [{ label: "Status", from: "In Progress", to: "Corrections Required" }, { label: "Date Modified", from: 1, to: 2 }] },
        { kind: "updated", detectedAt: "2026-12-05", changes: [{ label: "Task Due Date", from: "2026-12-08", to: "2026-12-10" }] },
        { kind: "updated", detectedAt: "2026-12-04", changes: [{ label: "History/Checks", from: "a", to: "ab" }], newComments: 2 },
        { kind: "updated", detectedAt: "2026-12-03", changes: [{ label: "Last Modified By", from: "x", to: "y" }] },
        { kind: "created", detectedAt: "2026-12-01", changes: [] },
    ]);
    assert.deepStrictEqual(h.map((x) => x.kind), ["status", "due", "comments", "created"]);
    assert.strictEqual(h[0].title, "Status: Corrections Required");
    assert.strictEqual(h[0].items.length, 1);
    assert.strictEqual(h[2].title, "2 new comments");
});

t("history: user objects and long text are made readable", () => {
    const [e] = historyEntries([{ kind: "updated", detectedAt: "2026-12-06", changes: [{ label: "Coordinator", from: { name: "Ann" }, to: { name: "Bob" } }, { label: "Scope", from: "", to: "x".repeat(300) }] }]);
    assert.strictEqual(e.items[0].to, "Bob");
    assert.ok(e.items[1].to.length <= 160);
    assert.strictEqual(e.kind, "update");
});

console.log(`${passed} passed`);
