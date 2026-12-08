/**
 * Task No + QuickBase files / time cards shaping + history cutoff.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/qbTaskFiles.test.ts
 */
import assert from "assert";
import { parseTaskNo, hasTaskNoField } from "../../services/quickbase/taskNo";
import { shapeDocuments, shapeTimeCards, safeUrl } from "../../services/quickbase/taskFiles";
import { historyCutoff } from "../../services/quickbase/config";

let passed = 0;
const t = (n: string, f: () => void) => { f(); passed++; console.log("ok -", n); };

t("Task No: digits, #, spaces; empty = none; junk rejected", () => {
    assert.deepStrictEqual(parseTaskNo("16607"), { ok: true, value: 16607 });
    assert.deepStrictEqual(parseTaskNo(" #16607 "), { ok: true, value: 16607 });
    assert.deepStrictEqual(parseTaskNo(16607), { ok: true, value: 16607 });
    for (const v of ["", "  ", null, undefined]) assert.deepStrictEqual(parseTaskNo(v), { ok: true, value: null });
    for (const v of ["16607a", "TS-12", "0", "-5", "1.5", "1234567890", "1 2"]) assert.strictEqual(parseTaskNo(v).ok, false, String(v));
    assert.strictEqual(hasTaskNoField({ taskNo: "" }), true);
    assert.strictEqual(hasTaskNoField({}), false);
});

t("links: https only, relative QuickBase paths get the realm", () => {
    assert.strictEqual(safeUrl("https://x.blob.core.windows.net/a%20b.zip"), "https://x.blob.core.windows.net/a%20b.zip");
    assert.strictEqual(safeUrl("/up/bhu/a/r5/e9/v0", "smarthub.quickbase.com"), "https://smarthub.quickbase.com/up/bhu/a/r5/e9/v0");
    assert.strictEqual(safeUrl("javascript:alert(1)"), null);
    assert.strictEqual(safeUrl("http://insecure.example.com/a"), null);
    assert.strictEqual(safeUrl(""), null);
});

t("documents: revisions newest first with upload date, size, creator; document with only an attachment still has a link", () => {
    const docs: any[] = [
        { rid: 10, dateCreated: new Date("2026-11-01"), f: { "6": "Plans" }, parents: { tasks: 16607 } },
        { rid: 11, dateCreated: new Date("2026-11-20"), f: { "6": "Scope", "9": { name: "scope.pdf", url: "/up/x/a/r11/e9/v0" } }, parents: { tasks: 16607 } },
    ];
    const revs: any[] = [
        { rid: 1, parents: { task_documents: 10 }, f: { "7": 1, "8": new Date("2026-11-02"), "9": "plans_v1.zip", "10": "Dana", "16": "https://tsappstorage.blob.core.windows.net/bimtasks/10/v1.zip", "18": 1000 } },
        { rid: 2, parents: { task_documents: 10 }, f: { "7": 2, "8": new Date("2026-11-05"), "9": "plans_v2.zip", "10": "Dana", "16": "https://tsappstorage.blob.core.windows.net/bimtasks/10/v2.zip", "18": 2000 } },
    ];
    const rows = shapeDocuments(docs, revs);
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].title, "Scope"); // newest activity first (20 Nov)
    assert.strictEqual(rows[0].files[0].url, "https://smarthub.quickbase.com/up/x/a/r11/e9/v0");
    const plans = rows[1];
    assert.deepStrictEqual(plans.files.map((f) => f.revision), [2, 1]);
    assert.strictEqual(plans.files[0].name, "plans_v2.zip");
    assert.strictEqual(plans.files[0].size, 2000);
    assert.strictEqual(plans.files[0].by, "Dana");
    assert.strictEqual(plans.files[0].uploadedAt!.toISOString().slice(0, 10), "2026-11-05");
});

t("time cards: totals, per person, approved hours, newest first", () => {
    const cards: any[] = [
        { rid: 1, dateCreated: new Date("2026-11-03"), f: { "44": 4.5, "169": "Aishwarya P", "123": new Date("2026-11-03"), "163": true } },
        { rid: 2, dateCreated: new Date("2026-11-04"), f: { "44": 3, "169": "Aishwarya P", "123": new Date("2026-11-04") } },
        { rid: 3, dateCreated: new Date("2026-11-04"), f: { "44": 2.25, "165": "Rahul D", "123": new Date("2026-11-04"), "164": true, "104": "fixes" } },
        { rid: 4, dateCreated: new Date("2026-11-05"), f: {} },
    ];
    const r = shapeTimeCards(cards);
    assert.strictEqual(r.total, 9.75);
    assert.strictEqual(r.approvedHours, 6.75);
    assert.deepStrictEqual(r.byPerson.map((p) => [p.person, p.hours, p.cards]), [["Aishwarya P", 7.5, 2], ["Rahul D", 2.25, 1], ["Unknown", 0, 1]]);
    assert.strictEqual(r.rows[0].id, 4);
    assert.strictEqual(r.rows.find((x) => x.id === 3)!.comments, "fixes");
});

t("history tables copy only recent rows; others copy everything", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    assert.strictEqual(historyCutoff("task_documents", { historyDays: 400 }, now)!.toISOString(), "2025-11-03T00:00:00.000Z");
    assert.strictEqual(historyCutoff("time_cards", { historyDays: 400 }, now), null); // time cards are copied in full
    assert.strictEqual(historyCutoff("tasks", { historyDays: 400 }, now), null);
    assert.strictEqual(historyCutoff("document_revisions", { historyDays: 0 }, now), null);
});

console.log(`\n${passed} passed`);
