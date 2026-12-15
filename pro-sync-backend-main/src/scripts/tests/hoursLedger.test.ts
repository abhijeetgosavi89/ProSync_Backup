/** Hours ledger — pure rules (counters are recalculated, never patched). */
import { availabilityError, hoursLeft, taskBookings, taskPairs, pairKey } from "../../services/task/hoursLedger";

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.error("FAIL:", m); } };
const D = "2026-12-15T00:00:00.000Z"; // IST 15 Dec
const E1 = "68dc1cbbf7f66a9a9f2d55b2";

ok(hoursLeft(0) === 9 && hoursLeft(5) === 4 && hoursLeft(9) === 0, "hoursLeft basic");
ok(hoursLeft(12) === 0, "over-booking shows 0 left (booked total kept separately)");
ok(hoursLeft(-1) === 9, "never above 9");

const b = taskBookings([{ _id: E1, workLogs: [{ date: D, hours: 1, qcHours: 1 }, { date: D, hours: "0.5" }] }]);
ok(b.get(pairKey(E1, "2026-12-15")) === 2.5, "hours + QC hours summed per IST day");
ok(taskPairs([{ _id: E1, workLogs: [{ date: "2026-12-14T18:30:00.000Z", hours: 2 }] }])[0].day === "2026-12-15", "IST midnight stored as 18:30Z counts as that IST day");

// Shubham's case: 2h elsewhere (5011126), IT task 3h → 7h. Needs 4 more, has 4 free → allowed.
const k = pairKey(E1, "2026-12-15");
const names = new Map([[E1, "Shubham Bhagwat"]]);
ok(availabilityError("update", new Map([[k, 7]]), new Map([[k, 3]]), new Map([[k, 2]]), names) === null, "7h fits when 2h are booked elsewhere");
const msg = availabilityError("update", new Map([[k, 8]]), new Map([[k, 3]]), new Map([[k, 2]]), names);
ok(msg === "Employee Shubham Bhagwat only has 4.00 hours available on 2026-12-15 but needs 5.00 more hours", `8h too much: ${msg}`);
ok(availabilityError("update", new Map([[k, 1]]), new Map([[k, 3]]), new Map([[k, 9]]), names) === null, "lowering hours is always allowed, even when over-booked");
ok(availabilityError("create", new Map([[k, 9]]), new Map(), new Map(), names) === null, "full free day accepts 9h");
ok(/needs 9.00 hours/.test(availabilityError("create", new Map([[k, 9]]), new Map(), new Map([[k, 1]]), names) || ""), "create message");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
