/**
 * Biometric / attendance index migration.
 *
 *   npx ts-node src/scripts/migrate_biometric_indexes.ts            # dry run (default): shows what would change
 *   npx ts-node src/scripts/migrate_biometric_indexes.ts --apply    # drops redundant indexes, builds new ones
 *   npx ts-node src/scripts/migrate_biometric_indexes.ts --explain  # also times the hot queries
 *
 * Connects to MIGRATE_DB_URI if set, otherwise DB_URI_PROD. Run --apply off-hours:
 * index builds on a large biometric collection take a while.
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import BiometricLog from "../models/biometricLogModel/biometricLog.model";
import RawBiometricLog from "../models/biometricLogModel/rawBiometricLog.model";
import AttendanceRecord from "../models/attendanceModel/attendanceRecord.model";
import Employee from "../models/employeeModel/employee.model";

dotenv.config({ path: path.join(__dirname, "../../.env") });

const APPLY = process.argv.includes("--apply");
const EXPLAIN = process.argv.includes("--explain");
const MODELS: [string, mongoose.Model<any>][] = [
    ["biometricLogs", BiometricLog as any],
    ["rawBiometricLogs", RawBiometricLog as any],
    ["attendanceRecords", AttendanceRecord as any],
    ["employees", Employee as any],
];

const keyOf = (spec: any) => JSON.stringify(spec);

async function diff(name: string, model: mongoose.Model<any>) {
    const existing = await model.collection.indexes().catch(() => [] as any[]);
    const wanted = model.schema.indexes().map(([spec, opts]) => ({ spec, opts }));
    const wantedKeys = new Set(wanted.map((w) => keyOf(w.spec)));
    const existingKeys = new Set(existing.map((e: any) => keyOf(e.key)));

    const toDrop = existing.filter((e: any) => e.name !== "_id_" && !wantedKeys.has(keyOf(e.key)));
    const toCreate = wanted.filter((w) => !existingKeys.has(keyOf(w.spec)));
    const stats: any = await mongoose.connection.db!.command({ collStats: model.collection.collectionName }).catch(() => ({}));

    console.log(`\n━━ ${name} — ${stats.count ?? "?"} docs, ${(stats.totalIndexSize / 1048576 || 0).toFixed(1)} MB of indexes`);
    existing.forEach((e: any) => console.log(`   ${toDrop.includes(e) ? "− drop " : "  keep "} ${e.name} ${keyOf(e.key)}${e.expireAfterSeconds ? ` ttl=${e.expireAfterSeconds}s` : ""}`));
    toCreate.forEach((w) => console.log(`   + create ${keyOf(w.spec)} ${Object.keys(w.opts || {}).length ? keyOf(w.opts) : ""}`));
    return toDrop.length + toCreate.length;
}

async function explainHotQueries() {
    const emp: any = await Employee.findOne({ isDeleted: false, biometricId: { $nin: [null, ""] } }).select("_id").lean();
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart.getTime() + 36 * 3600_000);
    const run = async (label: string, q: any) => {
        const r: any = await q.explain("executionStats");
        const s = r.executionStats || r[0]?.executionStats || {};
        const plan = JSON.stringify(r.queryPlanner?.winningPlan || {}).match(/"indexName":"([^"]+)"/)?.[1] || "COLLSCAN";
        console.log(`   ${label.padEnd(34)} ${String(s.executionTimeMillis).padStart(5)} ms · examined ${s.totalDocsExamined} docs · index ${plan}`);
    };
    console.log("\n━━ Hot queries");
    if (emp) await run("employee day window", BiometricLog.find({ employeeId: emp._id, punchTime: { $gte: dayStart, $lte: dayEnd } }).sort({ punchTime: 1 }));
    await run("all punches for a day (prefetch)", BiometricLog.find({ punchTime: { $gte: dayStart, $lte: dayEnd } }).sort({ punchTime: 1 }));
    await run("unmapped logs", BiometricLog.find({ isMapped: { $in: [false, null] } }).select("deviceUserId"));
    await run("attendance for a date", AttendanceRecord.find({ date: dayStart }));
}

(async () => {
    const uri = process.env.MIGRATE_DB_URI || process.env.DB_URI_PROD;
    if (!uri) {
        console.error("❌ Set MIGRATE_DB_URI or DB_URI_PROD");
        process.exit(1);
    }
    await mongoose.connect(uri);
    console.log(`✅ Connected to ${mongoose.connection.host}/${mongoose.connection.name} — ${APPLY ? "APPLY" : "DRY RUN"}`);

    if (EXPLAIN) await explainHotQueries();

    let changes = 0;
    for (const [name, model] of MODELS) changes += await diff(name, model);

    if (!changes) console.log("\nNothing to change.");
    else if (!APPLY) console.log(`\n${changes} change(s). Re-run with --apply to perform them.`);
    else {
        for (const [name, model] of MODELS) {
            console.log(`\n⏳ Syncing ${name}…`);
            const dropped = await model.syncIndexes();
            console.log(`   done${dropped?.length ? ` — dropped ${dropped.join(", ")}` : ""}`);
        }
        if (EXPLAIN) await explainHotQueries();
    }
    await mongoose.disconnect();
})().catch(async (err) => {
    console.error("❌ Migration failed:", err);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
});
