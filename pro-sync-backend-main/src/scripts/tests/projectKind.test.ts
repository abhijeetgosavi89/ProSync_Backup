/**
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/projectKind.test.ts
 */
import assert from "assert";
import { kindFilter, normalizeKind } from "../../services/it/projectKind";

let passed = 0;
const t = (n: string, f: () => void) => { f(); passed++; console.log("ok -", n); };

t("development matches only development projects", () => assert.deepStrictEqual(kindFilter("development"), { projectKind: "development" }));
t("support also matches projects that have no kind yet", () => assert.deepStrictEqual(kindFilter("support"), { projectKind: { $ne: "development" } }));
t("no or unknown kind means every project", () => { assert.deepStrictEqual(kindFilter(undefined), {}); assert.deepStrictEqual(kindFilter("x"), {}); });
t("normalizeKind defaults to support and is case-insensitive", () => {
    assert.strictEqual(normalizeKind("Development"), "development");
    assert.strictEqual(normalizeKind(undefined), "support");
    assert.strictEqual(normalizeKind("anything"), "support");
});
console.log(`\n${passed} passed`);
