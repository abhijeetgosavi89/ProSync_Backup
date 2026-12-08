// Unit tests for services/quickbase/link.ts — pure, no DB.
// Run: npx ts-node --transpile-only src/scripts/tests/qbLink.test.ts
import assert from "assert";
import { buildQbLink, pairTasks, PsCandidate, QbCandidate } from "../../services/quickbase/link";

let pass = 0;
const t = (name: string, fn: () => void) => {
    try { fn(); pass++; console.log("ok  ", name); } catch (e: any) { console.error("FAIL", name, "\n   ", e.message); process.exitCode = 1; }
};
const Q = (rid: number, created: string, projectId = "P1", fam: string[] = ["TakeOff", "Drywall Takeoff"]): QbCandidate => ({ rid, dateCreated: created, task: {}, projectId, orderFamily: fam });
const T = (id: string, created: string, o: Partial<PsCandidate> = {}): PsCandidate => ({ _id: id, createdAt: created, projectId: "P1", orderType: ["Drywall Takeoff"], taskType: "New", ...o });

t("simple next-day pair", () => {
    const r = pairTasks([Q(1, "2026-05-20")], [T("a", "2026-05-21")]);
    assert.deepStrictEqual(r.pairs.map((p) => [p.rid, p.taskId]), [[1, "a"]]);
});
t("outside the -3/+10 day window → not linked", () => {
    const r = pairTasks([Q(1, "2026-05-01")], [T("a", "2026-05-20")]);
    assert.strictEqual(r.pairs.length, 0); assert.deepStrictEqual(r.unmatched, [1]);
});
t("different project → not linked", () => assert.strictEqual(pairTasks([Q(1, "2026-05-20", "P2")], [T("a", "2026-05-21")]).pairs.length, 0));
t("order type outside the family → not linked", () =>
    assert.strictEqual(pairTasks([Q(1, "2026-05-20", "P1", ["Shop Drawing"])], [T("a", "2026-05-21")]).pairs.length, 0));
t("revision tasks are never backfilled", () => assert.strictEqual(pairTasks([Q(1, "2026-05-20")], [T("a", "2026-05-21", { taskType: "Revision" })]).pairs.length, 0));
t("already linked tasks are skipped", () => assert.strictEqual(pairTasks([Q(1, "2026-05-20")], [T("a", "2026-05-21", { linkedRid: 99 })]).pairs.length, 0));
t("two QB tasks, two ProSync tasks → closest pairs", () => {
    const r = pairTasks([Q(1, "2026-05-01"), Q(2, "2026-05-06")], [T("a", "2026-05-02"), T("b", "2026-05-07")]);
    assert.deepStrictEqual(r.pairs.map((p) => `${p.rid}${p.taskId}`).sort(), ["1a", "2b"]);
});
t("one ProSync task, two QB tasks → closest wins, other ambiguous", () => {
    const r = pairTasks([Q(1, "2026-05-01"), Q(2, "2026-05-03")], [T("a", "2026-05-03T12:00:00Z")]);
    assert.deepStrictEqual(r.pairs.map((p) => p.rid), [2]); assert.deepStrictEqual(r.ambiguous.map((a) => a.rid), [1]);
});
t("exact tie → nothing guessed", () => {
    const r = pairTasks([Q(1, "2026-05-01"), Q(2, "2026-05-01")], [T("a", "2026-05-02")]);
    assert.strictEqual(r.pairs.length, 0); assert.strictEqual(r.ambiguous.length, 2);
});
t("buildQbLink: backfill links are not 'new'", () => {
    const l = buildQbLink(16607, { jobName: "No Frills", dueDate: "2026-12-07", estimatedTotalHours: "6.5", coordinatorDepartment: 25 }, "backfill");
    assert.ok(l.seenAt instanceof Date); assert.strictEqual(l.estHours, 6.5); assert.strictEqual(l.branch, "25"); assert.ok(l.due instanceof Date);
});
t("buildQbLink: auto links start unseen", () => assert.strictEqual(buildQbLink(1, {}, "auto").seenAt, null));
t("buildQbLink: bad values become null", () => {
    const l = buildQbLink(1, { dueDate: "not a date", estimatedTotalHours: "n/a" }, "auto");
    assert.strictEqual(l.due, null); assert.strictEqual(l.estHours, null);
});

console.log(`\n${pass} passed${process.exitCode ? ", some FAILED" : ""}`);
