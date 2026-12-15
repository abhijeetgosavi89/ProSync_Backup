/**
 * Recalculates employees' "hours left" counters (employees.workLog[].totalHours) from what is really booked on
 * tasks, IT, training and development tasks, using the same rules as the live code (services/task/hoursLedger.ts).
 * Dry run by default — prints before → after, writes nothing.
 *
 *   npx ts-node --transpile-only src/scripts/reconcile_employee_hours.ts [--from=YYYY-MM-DD] [--days=10] [--name=shubham]
 *   ... --apply     (writes; only after OK)
 *
 * Only counters are touched (and their bookedHours); booked hours on tasks are never changed.
 */
import "dotenv/config";
import mongoose from "mongoose";
import { istDay, reconcileAllCounters } from "../services/task/hoursLedger";

const APPLY = process.argv.includes("--apply");
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const FROM = arg("from") || istDay(new Date());
const DAYS = Math.max(1, Math.min(60, Number(arg("days")) || 10));
const NAME = (arg("name") || "").toLowerCase();

(async () => {
    await mongoose.connect((process.env.DB_URI_PROD || process.env.DB_URI_DEV) as string);
    // dry run first (always), then apply only the filtered people when --apply
    const all = await reconcileAllCounters(FROM, DAYS, false);
    const rows = all.filter((c) => !NAME || c.name.toLowerCase().includes(NAME));
    rows.sort((a, b) => a.name.localeCompare(b.name) || a.day.localeCompare(b.day));
    for (const c of rows) console.log(`${c.name.padEnd(24)} ${c.day}  left ${String(c.before).padStart(4)} → ${String(c.after).padStart(4)}   (booked ${c.booked}h)`);
    if (APPLY && rows.length) {
        const { writeCounter, bookedHours, pairKey } = await import("../services/task/hoursLedger");
        const booked = await bookedHours(rows.map((r) => r.empId), rows.map((r) => r.day));
        for (const r of rows) await writeCounter(r.empId, r.day, booked.get(pairKey(r.empId, r.day)) || 0);
    }
    console.log(`\n${APPLY ? "APPLIED" : "DRY RUN"} ${FROM} + ${DAYS} days: ${rows.length} counter(s) ${APPLY ? "corrected" : "differ — nothing written"}.`);
    await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
