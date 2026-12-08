/**
 * System Admin (IT) — field cleaning, versions, post status from versions.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/systemAdmin.test.ts
 */
import assert from "assert";
import { releaseStats,
    sanitizeITExtras, applyITExtras, nextVersion, versionLabel, postStatusFromVersions, itCategoryFor, ITValidationError,
} from "../../services/it/systemAdmin";

let passed = 0;
const t = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log("ok -", name);
};

t("only keys present in the body are returned (an update leaves the rest alone)", () => {
    assert.deepStrictEqual(sanitizeITExtras({ taskName: "x" }), {});
    assert.deepStrictEqual(Object.keys(sanitizeITExtras({ category: " Hardware ", priority: "High" })), ["category", "priority"]);
});

t("linked to: office by default, client needs a name", () => {
    assert.deepStrictEqual(sanitizeITExtras({ linkedTo: {} }).linkedTo, { kind: "office", clientId: null, clientName: "" });
    const c = sanitizeITExtras({ linkedTo: { kind: "client", clientId: "507f1f77bcf86cd799439011", clientName: "Thermal System" } }).linkedTo;
    assert.strictEqual(c.kind, "client");
    assert.strictEqual(c.clientName, "Thermal System");
    assert.throws(() => sanitizeITExtras({ linkedTo: { kind: "client" } }), ITValidationError);
});

t("sub-tasks: blank titles dropped, bad status -> Open, Done gets doneAt, cap 50", () => {
    const s = sanitizeITExtras({ subTasks: [{ title: "  " }, { title: "Install", status: "Weird" }, { title: "Test", status: "Done", hours: "1.5" }] }).subTasks;
    assert.strictEqual(s.length, 2);
    assert.strictEqual(s[0].status, "Open");
    assert.ok(s[1].doneAt instanceof Date);
    assert.strictEqual(s[1].hours, 1.5);
    assert.throws(() => sanitizeITExtras({ subTasks: Array.from({ length: 51 }, (_, i) => ({ title: `t${i}` })) }), ITValidationError);
});

t("priority, due date, version and post id are validated", () => {
    const x = sanitizeITExtras({ priority: "Ultra", dueDate: "nope", version: 2.5, sourcePostId: "bad" });
    assert.strictEqual(x.priority, "Normal");
    assert.strictEqual(x.dueDate, null);
    assert.strictEqual(x.version, null);
    assert.strictEqual(x.sourcePostId, null);
    assert.strictEqual(sanitizeITExtras({ version: 3 }).version, 3);
});

t("applyITExtras replaces raw keys in place and keeps the rest", () => {
    const body: any = { taskName: "A", priority: "x", junk: 1 };
    applyITExtras(body);
    assert.strictEqual(body.taskName, "A");
    assert.strictEqual(body.priority, "Normal");
    assert.strictEqual(body.junk, 1);
});

t("versions: next number and label", () => {
    assert.strictEqual(nextVersion([]), 1);
    assert.strictEqual(nextVersion([1, null, 3]), 4);
    assert.strictEqual(versionLabel(2, " Dark mode "), "v2 – Dark mode");
});

t("post status from versions", () => {
    assert.strictEqual(postStatusFromVersions([]), null);
    assert.strictEqual(postStatusFromVersions([{ taskStatus: "Not Started" }]), "Planned");
    assert.strictEqual(postStatusFromVersions([{ taskStatus: "Completed" }, { taskStatus: "Not Started" }]), "In progress");
    assert.strictEqual(postStatusFromVersions([{ taskStatus: "In Progress" }]), "In progress");
    assert.strictEqual(postStatusFromVersions([{ taskStatus: "Completed" }, { taskStatus: "Completed" }]), "Done");
});

t("categories for new projects", () => {
    assert.strictEqual(itCategoryFor("Other", "ProSync report export"), "ProSync development");
    assert.strictEqual(itCategoryFor("Office & Facilities", "New chairs"), "Hardware / Network");
    assert.strictEqual(itCategoryFor("Tool / Purchase request", "Bluebeam"), "Software & Licences");
    assert.strictEqual(itCategoryFor("", "Coffee"), "Other");
});

t("release stats: releases, revisions (v2+), hours and days to release", () => {
    const r = releaseStats([
        { projectId: "a", version: 1, createdAt: "2026-11-01", completedAt: "2026-11-05", hours: 10 },
        { projectId: "a", version: 2, createdAt: "2026-11-10", completedAt: "2026-11-12", hours: 4 },
        { projectId: "b", version: 1, createdAt: "2026-11-20", completedAt: null, hours: 2 },
    ], new Date("2026-11-30"));
    assert.deepStrictEqual([r.releases, r.releasesThisMonth, r.revisions, r.projects, r.totalHours, r.avgBuildHours, r.avgDaysToRelease], [2, 2, 1, 2, 14, 7, 3]);
    assert.strictEqual(releaseStats([]).avgBuildHours, null);
});

console.log(`${passed} passed`);
