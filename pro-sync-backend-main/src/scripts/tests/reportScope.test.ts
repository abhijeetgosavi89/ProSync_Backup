// Report scope: IT tasks are left out of reports unless includeIT — and nothing else changes.
// Runs the Task schema's real pre-hooks on unexecuted queries (no DB needed).
// Run: npx ts-node --transpile-only src/scripts/tests/reportScope.test.ts
import assert from "assert";
import Task from "../../models/taskModel/task.model";
import { needsFilter, scopePipeline, truthy, withReportScope } from "../../utils/reportScope";

let pass = 0;
const t = (name: string, fn: () => void) => {
    try { fn(); pass++; console.log("ok  ", name); } catch (e: any) { console.error("FAIL", name, "\n   ", e.message); process.exitCode = 1; }
};

const pres = (name: string) => ((Task.schema as any).s.hooks._pres.get(name) || []).map((h: any) => h.fn);
const runFind = (q: any) => { for (const fn of pres("find")) fn.call(q, () => undefined); return q.getFilter(); };
const runAgg = (a: any) => { for (const fn of pres("aggregate")) fn.call(a, () => undefined); return a.pipeline(); };

t("pure: pipeline gets the IT filter first", () => assert.deepStrictEqual(scopePipeline([{ $match: { a: 1 } }])[0], { $match: { domain: { $ne: "it" } } }));
t("pure: pipeline that mentions domain is untouched", () => { const p = [{ $match: { domain: "it" } }]; assert.strictEqual(scopePipeline(p), p); });
t("pure: needsFilter", () => { assert.ok(needsFilter({ a: 1 })); assert.ok(!needsFilter({ domain: "it" })); });
t("pure: truthy", () => { assert.ok(truthy("1") && truthy(true) && truthy("true")); assert.ok(!truthy("0") && !truthy(undefined) && !truthy("")); });

t("outside a report: find is unchanged", () => assert.deepStrictEqual(runFind(Task.find({ draftingStatus: "Completed" })), { draftingStatus: "Completed" }));
t("report, IT excluded: find gets domain ≠ it", () => withReportScope(true, () => assert.deepStrictEqual(runFind(Task.find({ draftingStatus: "Completed" })), { draftingStatus: "Completed", domain: { $ne: "it" } })));
t("report, includeIT: find unchanged", () => withReportScope(false, () => assert.deepStrictEqual(runFind(Task.find({ a: 1 })), { a: 1 })));
t("report asking for IT explicitly keeps its own domain filter", () => withReportScope(true, () => assert.deepStrictEqual(runFind(Task.find({ domain: "it" })), { domain: "it" })));
t("outside a report: aggregate unchanged", () => assert.strictEqual(runAgg(Task.aggregate([{ $match: { a: 1 } }])).length, 1));
t("report, IT excluded: aggregate gets $match first", () => withReportScope(true, () => {
    const p = runAgg(Task.aggregate([{ $match: { a: 1 } }, { $group: { _id: null, n: { $sum: 1 } } }]));
    assert.strictEqual(p.length, 3); assert.deepStrictEqual(p[0], { $match: { domain: { $ne: "it" } } });
}));
t("updates are never scoped", () => assert.strictEqual(pres("updateOne").length + pres("updateMany").length, 0));
t("tasks without a domain still match the filter (existing data unchanged)", () => {
    // $ne matches missing fields — documented MongoDB behaviour; here we assert the exact filter used.
    withReportScope(true, () => assert.deepStrictEqual(runFind(Task.find({}))["domain"], { $ne: "it" }));
});

console.log(`\n${pass} passed${process.exitCode ? ", some FAILED" : ""}`);
