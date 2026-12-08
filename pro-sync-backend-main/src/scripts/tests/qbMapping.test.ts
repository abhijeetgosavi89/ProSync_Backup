// Unit tests for services/quickbase/mapping.ts mapQbTask — pure, no DB.
// Run: npx ts-node --transpile-only src/scripts/tests/qbMapping.test.ts
import assert from "assert";
import { mapQbTask, safeRx } from "../../services/quickbase/mapping";
import { DEFAULT_MAPPING } from "../../models/quickbaseModel/qbAutomation.model";

let pass = 0;
const t = (name: string, fn: () => void) => {
    try { fn(); pass++; console.log("ok  ", name); } catch (e: any) { console.error("FAIL", name, "\n   ", e.message); process.exitCode = 1; }
};
const ot = (taskType: string, scope = "", jobName = "") => mapQbTask({ taskType, scope, jobName }, DEFAULT_MAPPING)?.orderType;

t("Takeoff + drywall → Drywall Takeoff", () => assert.strictEqual(ot("Takeoff", "Drywall & GWB takeoff"), "Drywall Takeoff"));
t("Take Off + GWB → Drywall Takeoff", () => assert.strictEqual(ot("Take Off", "GWB walls"), "Drywall Takeoff"));
t("Takeoff + roofing → Roofing Takeoff", () => assert.strictEqual(ot("Takeoff", "Roofing membrane"), "Roofing Takeoff"));
t("Takeoff + panel count", () => assert.strictEqual(ot("Takeoff", "Panel count only"), "Panel Count"));
t("Takeoff + anything else → TakeOff", () => assert.strictEqual(ot("Takeoff", "Studs and track"), "TakeOff"));
t("Shop Drawings → Shop Drawing", () => {
    const r = mapQbTask({ taskType: "Shop Drawings" }, DEFAULT_MAPPING);
    assert.strictEqual(r?.orderType, "Shop Drawing"); assert.strictEqual(r?.department, "D02 Shop Drawing");
});
t("3D layout → 3D layout", () => assert.strictEqual(ot("3D Layout"), "3D layout"));
t("Layout → Layout", () => assert.strictEqual(ot("Layout"), "Layout"));
t("Cards → Cards", () => assert.strictEqual(ot("Cards"), "Cards"));
t("scope matched against job name too", () => assert.strictEqual(ot("Takeoff", "", "Roof replacement - school"), "Roofing Takeoff"));
t("unknown type → null", () => assert.strictEqual(ot("Estimating Support"), undefined));
t("empty type → null", () => assert.strictEqual(ot(""), undefined));
t("bad regex is treated as text", () => assert.ok(safeRx("(unclosed")!.test("an (unclosed bracket")));
t("rule without order type is skipped", () =>
    assert.strictEqual(mapQbTask({ taskType: "Takeoff" }, [{ taskType: "take", scope: "", department: "X", orderType: "", projectType: "", teamId: "" }, ...DEFAULT_MAPPING])?.orderType, "TakeOff"));

console.log(`\n${pass} passed${process.exitCode ? ", some FAILED" : ""}`);
