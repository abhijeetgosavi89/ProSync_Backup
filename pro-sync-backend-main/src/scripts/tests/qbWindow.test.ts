/**
 * QuickBase sync working hours.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/qbWindow.test.ts
 */
import assert from "assert";
import { inSyncWindow, resolveWindow, validateWindowPatch, nextWindowOpen, minutesIntoWindow, windowSummary, DEFAULT_SYNC_WINDOW } from "../../services/quickbase/window";

let passed = 0;
const t = (n: string, f: () => void) => { f(); passed++; console.log("ok -", n); };
const ist = (s: string) => new Date(`${s}+05:30`);

t("default 06:00–18:00 IST: inside, edges, outside", () => {
    const w = DEFAULT_SYNC_WINDOW;
    assert.strictEqual(inSyncWindow(w, ist("2026-12-08T05:59:00")), false);
    assert.strictEqual(inSyncWindow(w, ist("2026-12-08T06:00:00")), true);
    assert.strictEqual(inSyncWindow(w, ist("2026-12-08T17:55:00")), true);
    assert.strictEqual(inSyncWindow(w, ist("2026-12-08T18:00:00")), false);
    assert.strictEqual(inSyncWindow(w, ist("2026-12-08T23:30:00")), false);
});
t("disabled window = always on", () => assert.strictEqual(inSyncWindow({ ...DEFAULT_SYNC_WINDOW, enabled: false }, ist("2026-12-08T03:00:00")), true));
t("uses the window's own time zone, not the server's", () => {
    const w = { enabled: true, start: "06:00", end: "18:00", timezone: "America/Edmonton" };
    assert.strictEqual(inSyncWindow(w, new Date("2026-12-08T13:00:00Z")), true);  // 06:00 Edmonton
    assert.strictEqual(inSyncWindow(w, new Date("2026-12-08T12:59:00Z")), false);
});
t("window that wraps midnight", () => {
    const w = { enabled: true, start: "22:00", end: "06:00", timezone: "Asia/Kolkata" };
    assert.strictEqual(inSyncWindow(w, ist("2026-12-08T23:00:00")), true);
    assert.strictEqual(inSyncWindow(w, ist("2026-12-09T05:59:00")), true);
    assert.strictEqual(inSyncWindow(w, ist("2026-12-09T12:00:00")), false);
});
t("bad values fall back to the defaults", () => {
    assert.deepStrictEqual(resolveWindow({ start: "25:00", end: "x" }), DEFAULT_SYNC_WINDOW);
    assert.deepStrictEqual(resolveWindow({ start: "08:00", end: "08:00" }), DEFAULT_SYNC_WINDOW);
    assert.strictEqual(resolveWindow({ timezone: "Mars/Base" }).timezone, "Asia/Kolkata");
    assert.deepStrictEqual(resolveWindow(null), DEFAULT_SYNC_WINDOW);
});
t("settings update is validated", () => {
    assert.deepStrictEqual(validateWindowPatch({ start: "7:30", end: "19:00" }, DEFAULT_SYNC_WINDOW), { enabled: true, start: "07:30", end: "19:00", timezone: "Asia/Kolkata" });
    assert.throws(() => validateWindowPatch({ start: "nine" }, DEFAULT_SYNC_WINDOW), /Start time/);
    assert.throws(() => validateWindowPatch({ end: "06:00" }, DEFAULT_SYNC_WINDOW), /can't be the same/);
    assert.throws(() => validateWindowPatch({ timezone: "Nowhere/Land" }, DEFAULT_SYNC_WINDOW), /time zone/);
});
t("next open + minutes into the window + summary", () => {
    assert.strictEqual(nextWindowOpen(DEFAULT_SYNC_WINDOW, ist("2026-12-08T19:00:00"))!.toISOString(), ist("2026-12-09T06:00:00").toISOString());
    assert.strictEqual(nextWindowOpen(DEFAULT_SYNC_WINDOW, ist("2026-12-08T03:00:00"))!.toISOString(), ist("2026-12-08T06:00:00").toISOString());
    assert.strictEqual(nextWindowOpen(DEFAULT_SYNC_WINDOW, ist("2026-12-08T10:00:00")), null);
    assert.strictEqual(minutesIntoWindow(DEFAULT_SYNC_WINDOW, ist("2026-12-08T06:45:00")), 45);
    assert.strictEqual(minutesIntoWindow(DEFAULT_SYNC_WINDOW, ist("2026-12-08T20:00:00")), null);
    assert.match(windowSummary(DEFAULT_SYNC_WINDOW, ist("2026-12-08T19:00:00")), /paused now, resumes 06:00 tomorrow/);
    assert.match(windowSummary(DEFAULT_SYNC_WINDOW, ist("2026-12-08T03:00:00")), /resumes 06:00 today/);
    assert.match(windowSummary(DEFAULT_SYNC_WINDOW, ist("2026-12-08T10:00:00")), /running now/);
});

console.log(`\n${passed} passed`);
