/**
 * QuickBase task number search.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/taskSearch.test.ts
 */
import assert from "assert";
import { qbNumberFromSearch, qbSearchConditions } from "../../services/task/taskSearch";

let passed = 0;
const t = (n: string, f: () => void) => { f(); passed++; console.log("ok -", n); };

t("plain, #, QB and Task No forms all give the number", () => {
    for (const s of ["16353", " 16353 ", "#16353", "# 16353", "QB 16353", "qb#16353", "Task No 16353", "task no. 16353"]) assert.strictEqual(qbNumberFromSearch(s), 16353, s);
});
t("project numbers, names and short digits are not treated as a QuickBase number", () => {
    for (const s of ["", "16", "C27 - 00698", "2510427 Rev", "Calgary", "16353a", "12345678901"]) assert.strictEqual(qbNumberFromSearch(s), null, s);
});
t("conditions match the task number and the linked record", () => {
    assert.deepStrictEqual(qbSearchConditions("#16353"), [{ taskNo: 16353 }, { "qb.rid": 16353 }]);
    assert.deepStrictEqual(qbSearchConditions("Calgary"), []);
});
console.log(`\n${passed} passed`);
