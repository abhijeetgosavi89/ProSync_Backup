/**
 * Team payload rules: several leaders, clients, employees reusable across teams, disabled teams hidden from pickers.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/teamPayload.test.ts
 */
import assert from "assert";
import { cleanIds, teamFields, isSelectable } from "../../services/team/teamPayload";

let passed = 0;
const t = (n: string, f: () => void) => { f(); passed++; console.log("ok -", n); };
const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), D = "d".repeat(24);

t("cleanIds drops junk and duplicates, accepts populated objects", () => {
    assert.deepStrictEqual(cleanIds([A, A, "nope", null, { _id: B }, 5]), [A, B]);
    assert.deepStrictEqual(cleanIds(undefined), []);
});
t("several leaders are allowed", () => {
    const f = teamFields({ name: " X ", members: [A, B, C], leaders: [A, C] });
    assert.deepStrictEqual(f.leaders, [A, C]);
    assert.strictEqual(f.name, "X");
});
t("a leader is always a member", () => {
    const f = teamFields({ members: [A], leaders: [A, B] });
    assert.deepStrictEqual(f.members, [A, B]);
    assert.deepStrictEqual(f.leaders, [A, B]);
});
t("removing a member also removes them as leader", () => {
    const f = teamFields({ members: [A] }, { members: [A, B], leaders: [A, B] });
    assert.deepStrictEqual(f.members, [A]);
    assert.deepStrictEqual(f.leaders, [A]);
});
t("an update that does not mention clients or people leaves them alone", () => {
    const f = teamFields({ name: "Y" }, { members: [A], leaders: [A] });
    assert.deepStrictEqual(Object.keys(f), ["name"]);
});
t("clients can be cleared and are de-duplicated", () => {
    assert.deepStrictEqual(teamFields({ clients: [] }).clients, []);
    assert.deepStrictEqual(teamFields({ clients: [D, D] }).clients, [D]);
});
t("unknown fields (isActive, createdBy) are never taken from the body", () => {
    const f: any = teamFields({ name: "Z", isActive: false, createdBy: A } as any);
    assert.strictEqual(f.isActive, undefined);
    assert.strictEqual(f.createdBy, undefined);
});
t("disabled teams are not selectable; missing flag counts as active", () => {
    assert.strictEqual(isSelectable({ isActive: false }), false);
    assert.strictEqual(isSelectable({ isActive: true }), true);
    assert.strictEqual(isSelectable({}), true);
});

console.log(`\n${passed} passed`);
