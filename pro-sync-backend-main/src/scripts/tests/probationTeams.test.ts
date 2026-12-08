/**
 * Probation rules, HR decisions, Teams cards and today's celebrations.
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/probationTeams.test.ts
 */
import assert from "assert";
import { probationState, probationEnd, joinedRecently, planDecision } from "../../services/coreHr/probationRules";
import { buildTeamsMessage, isTeamsWebhookUrl, appUrl } from "../../services/alerts/teamsCard";
import { digestCard } from "../../services/alerts/hrAlerts";
import { todaySections, ordinal } from "../../services/alerts/celebrationsTeams";

let passed = 0;
const t = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log("ok -", name);
};
const NOW = new Date("2026-12-07T06:00:00Z"); // 11:30 IST
const ymd = (d: Date | null) => (d ? new Date(d.getTime() + 5.5 * 3600000).toISOString().slice(0, 10) : null);

// ─── probation state ─────────────────────────────────────────────────
t("new joiner: 6 months from joining, on probation", () => {
    const s = probationState({ dateOfJoining: new Date("2026-10-05T00:00:00+05:30") }, 6, NOW);
    assert.strictEqual(s.phase, "on_probation");
    assert.strictEqual(ymd(s.end), "2027-04-05");
});

t("placeholder confirmation date (= joining date) is ignored", () => {
    const s = probationState({ dateOfJoining: new Date("2026-06-08T00:00:00+05:30"), dateOfConfirmation: new Date("2026-06-08T00:00:00+05:30") }, 6, NOW);
    assert.strictEqual(s.phase, "due_soon");
    assert.strictEqual(ymd(s.end), "2026-12-08");
    assert.strictEqual(s.daysLeft, 1);
});

t("ended a few days ago without a decision → overdue", () => {
    const s = probationState({ dateOfJoining: new Date("2026-06-03T00:00:00+05:30") }, 6, NOW);
    assert.strictEqual(s.phase, "overdue");
    assert.strictEqual(s.daysLeft, -4);
});

t("older record, ended > 60 days ago, joined < 18 months ago → needs status", () => {
    const s = probationState({ dateOfJoining: new Date("2025-11-04T00:00:00+05:30") }, 6, NOW);
    assert.strictEqual(s.phase, "needs_status");
});

t("joined years ago with no status → treated as confirmed (never chased)", () => {
    assert.strictEqual(probationState({ dateOfJoining: new Date("2019-03-01") }, 6, NOW).phase, "confirmed");
    assert.strictEqual(probationEnd({ dateOfJoining: new Date("2019-03-01") }, 6, NOW), null);
});

t("a real confirmation date (well after joining) in the past → confirmed", () => {
    const s = probationState({ dateOfJoining: new Date("2026-01-05"), dateOfConfirmation: new Date("2026-07-05") }, 6, NOW);
    assert.strictEqual(s.phase, "confirmed");
});

t("explicit status wins: confirmed / not applicable / extended end date", () => {
    assert.strictEqual(probationState({ confirmationStatus: "confirmed", dateOfJoining: new Date("2026-10-01") }, 6, NOW).phase, "confirmed");
    assert.strictEqual(probationState({ confirmationStatus: "not_applicable", dateOfJoining: new Date("2026-10-01") }, 6, NOW).phase, "not_applicable");
    const ext = probationState({ confirmationStatus: "extended", dateOfJoining: new Date("2026-03-01"), probationEndDate: new Date("2027-01-01T00:00:00+05:30") }, 6, NOW);
    assert.strictEqual(ext.phase, "due_soon");
    assert.strictEqual(ext.extended, true);
    assert.strictEqual(ymd(ext.end), "2027-01-01");
});

t("on_probation status with a long-past end stays overdue (not 'needs status')", () => {
    assert.strictEqual(probationState({ confirmationStatus: "on_probation", dateOfJoining: new Date("2025-11-04") }, 6, NOW).phase, "overdue");
});

t("joined recently (14 days), not in the future", () => {
    assert.strictEqual(joinedRecently({ dateOfJoining: new Date("2026-12-01") }, 14, NOW), true);
    assert.strictEqual(joinedRecently({ dateOfJoining: new Date("2026-11-01") }, 14, NOW), false);
    assert.strictEqual(joinedRecently({ dateOfJoining: new Date("2026-12-20") }, 14, NOW), false);
});

// ─── decisions ───────────────────────────────────────────────────────
const ctx = { end: new Date("2026-12-08T00:00:00+05:30"), dateOfJoining: new Date("2026-06-08T00:00:00+05:30"), now: NOW };
t("confirm: defaults to the probation end date, or the date HR picks", () => {
    const a: any = planDecision({ decision: "confirm" }, ctx);
    assert.ok(a.ok); assert.strictEqual(ymd(a.confirmedOn), "2026-12-08");
    const b: any = planDecision({ decision: "confirm", confirmationDate: "2026-12-07" }, ctx);
    assert.strictEqual(ymd(b.confirmedOn), "2026-12-07");
});
t("confirm: rejects bad dates", () => {
    assert.strictEqual((planDecision({ decision: "confirm", confirmationDate: "2026-05-01" }, ctx) as any).field, "confirmationDate");
    assert.strictEqual(planDecision({ decision: "confirm", confirmationDate: "07/12/2026" }, ctx).ok, false);
    assert.strictEqual(planDecision({ decision: "confirm", confirmationDate: "2028-12-01" }, ctx).ok, false);
});
t("extend: by months or to a new end date", () => {
    const a: any = planDecision({ decision: "extend", extendMonths: 3 }, ctx);
    assert.strictEqual(ymd(a.newEnd), "2027-03-08"); assert.strictEqual(a.months, 3);
    const b: any = planDecision({ decision: "extend", newEndDate: "2027-02-08" }, ctx);
    assert.strictEqual(ymd(b.newEnd), "2027-02-08"); assert.strictEqual(b.months, 2);
});
t("extend: new end must be after the current end, in the future, within 12 months", () => {
    assert.strictEqual(planDecision({ decision: "extend", newEndDate: "2026-12-01" }, ctx).ok, false);
    assert.strictEqual(planDecision({ decision: "extend", extendMonths: 0 }, ctx).ok, false);
    assert.strictEqual(planDecision({ decision: "extend", newEndDate: "2028-01-01" }, ctx).ok, false);
    const past = { ...ctx, end: new Date("2026-06-01T00:00:00+05:30") };
    assert.strictEqual(planDecision({ decision: "extend", newEndDate: "2026-11-01" }, past).ok, false);
});
t("unknown decision is rejected", () => {
    assert.strictEqual(planDecision({ decision: "maybe" }, ctx).ok, false);
});

// ─── Teams ───────────────────────────────────────────────────────────
t("only https Power Automate / Teams webhook URLs are accepted", () => {
    assert.ok(isTeamsWebhookUrl("https://default8360.dd.environment.api.powerplatform.com:443/powerautomate/automations/direct/x"));
    assert.ok(isTeamsWebhookUrl("https://prod-12.westus.logic.azure.com/workflows/abc"));
    assert.ok(!isTeamsWebhookUrl("http://x.powerplatform.com/a"));
    assert.ok(!isTeamsWebhookUrl("https://evil.example.com/powerplatform.com"));
    assert.ok(!isTeamsWebhookUrl(""));
});
t("links: absolute, but never to localhost", () => {
    assert.strictEqual(appUrl("https://prosync.example.com", "/hr/probation"), "https://prosync.example.com/hr/probation");
    assert.strictEqual(appUrl("https://localhost:443", "/hr"), undefined);
    assert.strictEqual(appUrl(undefined, "/hr"), undefined);
});
t("message is a Teams Adaptive Card attachment", () => {
    const m: any = buildTeamsMessage({ title: "Hello", icon: "🎉", facts: [{ title: "A", value: "1" }, { title: "B", value: "" }], url: "https://x.y/z", sections: [{ title: "S", items: [{ title: "one" }] }] });
    assert.strictEqual(m.type, "message");
    const c = m.attachments[0];
    assert.strictEqual(c.contentType, "application/vnd.microsoft.card.adaptive");
    assert.strictEqual(c.content.type, "AdaptiveCard");
    assert.strictEqual(c.content.body[0].text, "🎉 Hello");
    assert.strictEqual(c.content.body.find((b: any) => b.type === "FactSet").facts.length, 1); // empty values dropped
    assert.strictEqual(c.content.actions[0].url, "https://x.y/z");
});
t("long sections are capped with '…and N more'", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ title: `p${i}` }));
    const body: any[] = (buildTeamsMessage({ title: "x", sections: [{ title: "S", items }] }) as any).attachments[0].content.body;
    assert.ok(body.some((b) => /and 5 more/.test(b.text)));
});
t("HR digest groups alerts into sections in a fixed order", () => {
    const card = digestCard([
        { kind: "document_expiring", title: "A", text: "x" },
        { kind: "probation_overdue", title: "B", text: "y" },
        { kind: "probation_started", title: "C", text: "z" },
    ]);
    assert.deepStrictEqual(card.sections!.map((s) => s.title.split(" ")[0]), ["🧑‍💼", "⚠️", "📄"]);
    assert.match(card.subtitle!, /^3 items need HR attention$/);
});

// ─── celebrations ────────────────────────────────────────────────────
t("ordinals", () => {
    assert.deepStrictEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
});
t("today's card: birthdays, anniversaries (years), joiners; skips private, past staff, year-0 anniversary", () => {
    const emp = (id: string, extra: any = {}) => ({ _id: id, firstName: "F" + id, lastName: "L", ...extra });
    const r = todaySections({
        today: new Date(2026, 11, 7),
        activeIds: new Set(["1", "2", "3", "5"]),
        joiners: [emp("9", { designation: "Engineer" })],
        celebrations: [
            { type: "birthday", daysUntilNext: 0, employeeId: emp("1") },
            { type: "work_anniversary", daysUntilNext: 0, date: new Date(2021, 11, 7), employeeId: emp("2") },
            { type: "work_anniversary", daysUntilNext: 0, date: new Date(2026, 11, 7), employeeId: emp("5") },
            { type: "birthday", daysUntilNext: 0, visibility: "private", employeeId: emp("3") },
            { type: "birthday", daysUntilNext: 0, employeeId: emp("4") }, // left the company
            { type: "birthday", daysUntilNext: 3, employeeId: emp("1") },
            { type: "probation_confirmed", daysUntilNext: 0, employeeId: emp("3") },
        ],
    });
    assert.strictEqual(r.count, 3);
    assert.deepStrictEqual(r.sections.map((s) => s.items.length), [1, 1, 1]);
    assert.match(r.sections[1].items[0].text!, /5th work anniversary — 5 years/);
    assert.strictEqual(r.confirmed.length, 1);
});

console.log(`\n${passed} passed`);
