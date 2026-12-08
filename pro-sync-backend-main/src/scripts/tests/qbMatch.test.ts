// Unit tests for services/quickbase/match.ts — pure functions only, no DB.
// Run: npx ts-node --transpile-only src/scripts/tests/qbMatch.test.ts
import assert from "assert";
import { normNo, normName, numKeys, pickProject, ProjectLite } from "../../services/quickbase/match";

let pass = 0;
const t = (name: string, fn: () => void) => {
    try { fn(); pass++; console.log("ok  ", name); } catch (e: any) { console.error("FAIL", name, "\n   ", e.message); process.exitCode = 1; }
};

t("normNo strips spaces and dashes", () => assert.strictEqual(normNo("C27 - 00698"), "C2700698"));
t("normName folds & and punctuation", () => assert.strictEqual(normName("CF Market-Mall & Co."), "cf market mall and co"));
t("numKeys: Project Opportunity #", () => assert.ok(numKeys("Project Opportunity #51883").includes("51883")));
t("numKeys: leading number", () => assert.ok(numKeys("2516027 CF Market Mall").includes("2516027")));
t("numKeys: drops short keys", () => assert.deepStrictEqual(numKeys("12"), []));
t("numKeys: empty", () => assert.deepStrictEqual(numKeys(undefined), []));

const P = (o: Partial<ProjectLite>): ProjectLite => ({ _id: Math.random(), createdAt: "2026-03-01", ...o });
const projects = [
    P({ projectNumber: "C27-00698", projectName: "Tower A" }),
    P({ projectNumber: "51883", projectName: "Opportunity job" }),
    P({ projectNumber: "2516027", projectName: "CF Market Mall" }),
    P({ projectNumber: "2504827", projectName: "Delton K-6 & Spruce Avenue", qbKeys: ["March 09, 2026"] }),
    P({ projectNumber: "TBD", projectName: "WLAC Helman Centre", qbKeys: ["9990356"] }),
    P({ projectNumber: "2601111", projectName: "No Frills 8131 Redstone" }),
    P({ projectNumber: "2601111", projectName: "No Frills 8131 Redstone (new)", createdAt: "2026-11-01" }),
];

t("number with spaces/dashes", () => assert.strictEqual(pickProject({ billingNumber: "C27 - 00698" }, projects)?.project.projectName, "Tower A"));
t("Project Opportunity #", () => assert.strictEqual(pickProject({ billingNumber: "Project Opportunity #51883" }, projects)?.how, "number"));
t("leading number", () => assert.strictEqual(pickProject({ billingNumber: "2516027 CF Market Mall" }, projects)?.project.projectNumber, "2516027"));
t("qbKeys: date in billing field", () => {
    const m = pickProject({ billingNumber: "March 09, 2026", jobName: "Delton School" }, projects);
    assert.strictEqual(m?.how, "qbKey"); assert.strictEqual(m?.project.projectNumber, "2504827");
});
t("qbKeys: TBD project", () => assert.strictEqual(pickProject({ billingNumber: "9990356", jobName: "WLAC Heldman" }, projects)?.project.projectName, "WLAC Helman Centre"));
t("name fallback", () => assert.strictEqual(pickProject({ billingNumber: "", jobName: "CF Market Mall" }, projects)?.how, "name"));
t("partial name fallback", () => assert.strictEqual(pickProject({ jobName: "Tower A" }, projects)?.how, "name"));
t("partial name ≥ 8 chars", () => assert.strictEqual(pickProject({ jobName: "CF Market Mall Phase 2" }, projects)?.how, "name (partial)"));
t("newest project wins on ties", () => assert.strictEqual(pickProject({ billingNumber: "2601111" }, projects)?.project.projectName, "No Frills 8131 Redstone (new)"));
t("no match → null", () => assert.strictEqual(pickProject({ billingNumber: "9999999", jobName: "Unknown" }, projects), null));
t("short name never partial-matches", () => assert.strictEqual(pickProject({ jobName: "Mall" }, projects), null));

console.log(`\n${pass} passed${process.exitCode ? ", some FAILED" : ""}`);
