/**
 * Disabled errors: an edit may keep old ones, but only newly added codes are checked against the catalog.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/errorSelection.test.ts
 */
import assert from "assert";
import { newErrorCodes } from "../../services/quality/errorSelection";

let passed = 0;
const t = (n: string, f: () => void) => { f(); passed++; console.log("ok -", n); };
const emp = (id: string, ...errs: any[]) => ({ _id: id, employeeErrors: errs });

t("an unchanged task adds nothing, even if it holds old disabled errors", () => {
    const prev = [emp("e1", { _id: "x1", errorTypeId: "N1" }, { _id: "x2", errorTypeId: "OLD9" })];
    assert.deepStrictEqual(newErrorCodes(prev, JSON.parse(JSON.stringify(prev))), []);
});
t("a new error code is reported", () => {
    const prev = [emp("e1", { _id: "x1", errorTypeId: "N1" })];
    const next = [emp("e1", { _id: "x1", errorTypeId: "N1" }, { errorTypeId: "E2" })];
    assert.deepStrictEqual(newErrorCodes(prev, next), ["E2"]);
});
t("the same code added again to the same employee counts as new", () => {
    const prev = [emp("e1", { _id: "x1", errorTypeId: "N1" })];
    const next = [emp("e1", { _id: "x1", errorTypeId: "N1" }, { errorTypeId: "N1" })];
    assert.deepStrictEqual(newErrorCodes(prev, next), ["N1"]);
});
t("an existing error (same _id) arriving on another employee row is not new", () => {
    const prev = [emp("e1", { _id: "x1", errorTypeId: "OLD9" }), emp("e2")];
    const next = [emp("e1"), emp("e2", { _id: "x1", errorTypeId: "OLD9" })];
    assert.deepStrictEqual(newErrorCodes(prev, next), []);
});
t("removing errors or a missing employee list adds nothing", () => {
    const prev = [emp("e1", { _id: "x1", errorTypeId: "N1" })];
    assert.deepStrictEqual(newErrorCodes(prev, [emp("e1")]), []);
    assert.deepStrictEqual(newErrorCodes(prev, undefined), []);
    assert.deepStrictEqual(newErrorCodes(undefined, undefined), []);
});
t("case and spacing do not hide a new code", () => {
    assert.deepStrictEqual(newErrorCodes([emp("e1")], [emp("e1", { errorTypeId: " n1 " })]), ["N1"]);
});
t("a new employee row with errors reports them", () => {
    assert.deepStrictEqual(newErrorCodes([emp("e1")], [emp("e1"), emp("e9", { errorTypeId: "L3" })]), ["L3"]);
});

console.log(`\n${passed} passed`);
