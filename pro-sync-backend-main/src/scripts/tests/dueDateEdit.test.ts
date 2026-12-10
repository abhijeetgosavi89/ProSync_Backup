/**
 * Due Date vs ProSync End Date: a user edit changes only what was asked; QuickBase only moves the Due Date.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/dueDateEdit.test.ts
 */
import assert from "assert";
import { applyDueDateEdit, qbDueChange, effectiveDue } from "../../services/task/revisedDue";

let passed = 0;
const t = (n: string, f: () => void) => { f(); passed++; console.log("ok -", n); };
const u = { _id: "u1", firstName: "Nitin", lastName: "C" };
const day = (d: any) => new Date(d).toISOString().slice(0, 10);
const hist = (up: any) => up.$push?.dueDateHistory?.$each || [];

t("changing Due Date overwrites it, adds a history entry, and never sets a revised date", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: null };
    const up: any = { dueDateByClient: "2026-12-20" };
    applyDueDateEdit(prev, up, u);
    assert.strictEqual(day(up.dueDateByClient), "2026-12-20");
    assert.ok(!("revisedDueDate" in up));
    assert.strictEqual(hist(up).length, 1);
    assert.strictEqual(hist(up)[0].kind, "edit");
    assert.strictEqual(day(hist(up)[0].from), "2026-12-16");
});
t("an existing revised date is left alone when the Due Date is edited", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: "2026-12-10T00:00:00Z" };
    const up: any = { dueDateByClient: "2026-12-18" };
    applyDueDateEdit(prev, up, u);
    assert.ok(!("revisedDueDate" in up));
    assert.strictEqual(day(effectiveDue({ ...prev, dueDateByClient: up.dueDateByClient })), "2026-12-10");
});
t("a screen echoing the task back changes nothing", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: "2026-12-10T00:00:00Z" };
    const up: any = { dueDateByClient: "2026-12-16T05:30:00Z", revisedDueDate: "2026-12-01", dueDateHistory: [] };
    applyDueDateEdit(prev, up, u);
    assert.ok(!("dueDateByClient" in up));
    assert.ok(!("revisedDueDate" in up));
    assert.ok(!("dueDateHistory" in up));
    assert.ok(!up.$push);
});
t("an empty Due Date never clears the stored one", () => {
    const up: any = { dueDateByClient: null };
    applyDueDateEdit({ dueDateByClient: "2026-12-16T00:00:00Z" }, up, u);
    assert.ok(!("dueDateByClient" in up));
});
t("the first Due Date on a task without one is set silently", () => {
    const up: any = { dueDateByClient: "2026-12-16" };
    applyDueDateEdit({}, up, u);
    assert.strictEqual(day(up.dueDateByClient), "2026-12-16");
    assert.strictEqual(hist(up).length, 0);
});
t("the user sets the Revised Due Date explicitly", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: null };
    const up: any = { revisedDueDateEdit: true, revisedDueDate: "2026-12-12", dueDateRevisionReason: "Client asked" };
    applyDueDateEdit(prev, up, u);
    assert.strictEqual(day(up.revisedDueDate), "2026-12-12");
    assert.strictEqual(hist(up)[0].kind, "revision");
    assert.strictEqual(hist(up)[0].reason, "Client asked");
    assert.ok(!("revisedDueDateEdit" in up));
});
t("the user clears the Revised Due Date explicitly", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: "2026-12-10T00:00:00Z" };
    const up: any = { revisedDueDateEdit: true, revisedDueDate: null };
    applyDueDateEdit(prev, up, u);
    assert.strictEqual(up.revisedDueDate, null);
    assert.strictEqual(hist(up)[0].kind, "reset");
});
t("clearing when there is no revised date does nothing", () => {
    const up: any = { revisedDueDateEdit: true, revisedDueDate: null };
    applyDueDateEdit({ dueDateByClient: "2026-12-16T00:00:00Z" }, up, u);
    assert.ok(!("revisedDueDate" in up));
    assert.strictEqual(hist(up).length, 0);
});
t("editing both in one save records both", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: null };
    const up: any = { dueDateByClient: "2026-12-18", revisedDueDateEdit: true, revisedDueDate: "2026-12-12" };
    applyDueDateEdit(prev, up, u);
    assert.deepStrictEqual(hist(up).map((e: any) => e.kind), ["edit", "revision"]);
});
t("an invalid revised date is ignored", () => {
    const up: any = { revisedDueDateEdit: true, revisedDueDate: "not-a-date" };
    applyDueDateEdit({ dueDateByClient: "2026-12-16T00:00:00Z" }, up, u);
    assert.ok(!("revisedDueDate" in up));
});
t("QuickBase moving the deadline overwrites the Due Date, logs kind qb, and leaves the End Date alone", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: "2026-12-12T00:00:00Z" };
    const c: any = qbDueChange(prev, "2026-12-10T00:00:00Z", { _id: "x", firstName: "QuickBase", lastName: "" });
    assert.strictEqual(day(c.set.dueDateByClient), "2026-12-10");
    assert.ok(!("revisedDueDate" in c.set));
    assert.strictEqual(c.push.dueDateHistory.kind, "qb");
    assert.strictEqual(day(c.push.dueDateHistory.from), "2026-12-16");
    assert.strictEqual(day(effectiveDue({ ...prev, ...c.set })), "2026-12-12");
});
t("QuickBase sending the same day changes nothing; a bad date is ignored", () => {
    assert.strictEqual(qbDueChange({ dueDateByClient: "2026-12-16T00:00:00Z" }, "2026-12-16T05:00:00Z"), null);
    assert.strictEqual(qbDueChange({ dueDateByClient: "2026-12-16T00:00:00Z" }, null), null);
    assert.strictEqual(qbDueChange({}, "nope"), null);
});
t("QuickBase date on a task with no Due Date sets it", () => {
    const c: any = qbDueChange({}, "2026-12-10T00:00:00Z");
    assert.strictEqual(day(c.set.dueDateByClient), "2026-12-10");
});

t("N/A: dueDateClear removes the Due Date and logs it; the End Date is kept", () => {
    const prev = { dueDateByClient: "2026-12-16T00:00:00Z", revisedDueDate: "2026-12-10T00:00:00Z" };
    const up: any = { dueDateByClient: null, dueDateClear: true };
    applyDueDateEdit(prev, up, u);
    assert.strictEqual(up.dueDateByClient, null);
    assert.ok(!("dueDateClear" in up) && !("revisedDueDate" in up));
    assert.strictEqual(hist(up).length, 1);
    assert.strictEqual(hist(up)[0].to, null);
    assert.strictEqual(day(effectiveDue({ ...prev, dueDateByClient: null })), "2026-12-10");
});
t("N/A on a task that has no Due Date changes nothing", () => {
    const up: any = { dueDateByClient: null, dueDateClear: true };
    applyDueDateEdit({}, up, u);
    assert.ok(!("dueDateByClient" in up) && hist(up).length === 0);
});

console.log(`\n${passed} passed`);
