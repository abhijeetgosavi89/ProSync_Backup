/**
 * 360° Survey data check & repair.
 *
 *   npx ts-node src/scripts/repair_survey_assignments.ts            # dry run — reports only
 *   npx ts-node src/scripts/repair_survey_assignments.ts --apply    # writes the fixes
 *
 * Fixes pairs damaged while the SurveyAssignment schema was missing `status`:
 *   • no status            → pending / in_progress (never "submitted" — no submit could succeed then)
 *   • submitted + a draft  → draft cleared, progress 100 (answers must not sit on a submitted pair)
 * Also prints every survey with its pairs by status and response count, so older
 * surveys (e.g. September ones that auto-closed) are easy to find.
 */
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Survey, SurveyAssignment, SurveyResponse } from "../models/surveyModel/survey.models";
import { planRepair, assertSurveySchema } from "../services/survey/repair";

dotenv.config();
const APPLY = process.argv.includes("--apply");

async function main() {
    const uri = process.env.DB_URI_PROD || process.env.DB_URI || "";
    if (!uri) throw new Error("DB_URI_PROD is not set");
    await mongoose.connect(uri);
    console.log(`\n360° Survey repair — ${APPLY ? "APPLY (writing changes)" : "DRY RUN (no changes)"}\n`);

    const missing = assertSurveySchema();
    if (missing.length) { console.error("Schema is missing fields — deploy the fixed backend first."); process.exit(1); }

    // 1. Pairs to repair
    const pairs: any[] = await SurveyAssignment.collection.find({}, { projection: { surveyId: 1, status: 1, progress: 1, draft: 1 } }).toArray();
    const fixes = pairs.map((a) => ({ a, plan: planRepair(a) })).filter((x) => x.plan);
    const byReason = new Map<string, number>();
    for (const f of fixes) byReason.set(f.plan!.reason, (byReason.get(f.plan!.reason) || 0) + 1);
    console.log(`Pairs checked: ${pairs.length} · needing repair: ${fixes.length}`);
    for (const [r, n] of byReason) console.log(`  - ${r}: ${n}`);

    if (APPLY && fixes.length) {
        const ops = fixes.map((f) => ({ updateOne: { filter: { _id: f.a._id }, update: { $set: f.plan!.set } } }));
        const res = await SurveyAssignment.collection.bulkWrite(ops as any, { ordered: false });
        console.log(`  ✓ updated ${res.modifiedCount} pair(s)`);
    }

    // 2. Every survey with real numbers (after the fixes, if applied)
    const surveys: any[] = await Survey.find({}).select("title status createdAt launchedAt startAt endAt formMode ratingPeriod").sort({ createdAt: 1 }).lean();
    const agg: any[] = await SurveyAssignment.aggregate([{ $group: { _id: { s: "$surveyId", st: "$status" }, n: { $sum: 1 } } }]);
    const resp: any[] = await SurveyResponse.aggregate([{ $group: { _id: "$surveyId", n: { $sum: 1 } } }]);
    const respBy = new Map(resp.map((r) => [String(r._id), r.n]));
    const statusBy = new Map<string, Record<string, number>>();
    for (const x of agg) { const k = String(x._id.s); const m = statusBy.get(k) || {}; m[String(x._id.st)] = x.n; statusBy.set(k, m); }
    const d = (v: any) => (v ? new Date(v).toISOString().slice(0, 10) : "—");
    console.log(`\nSurveys (${surveys.length}):`);
    console.log("created     launched    status     pairs  done  pend  resp  title");
    for (const s of surveys) {
        const m = statusBy.get(String(s._id)) || {};
        const total = Object.values(m).reduce((a, b) => a + b, 0);
        console.log(`${d(s.createdAt)}  ${d(s.launchedAt)}  ${String(s.status).padEnd(9)}  ${String(total).padStart(5)}  ${String(m.submitted || 0).padStart(4)}  ${String((m.pending || 0) + (m.in_progress || 0)).padStart(4)}  ${String(respBy.get(String(s._id)) || 0).padStart(4)}  ${s.title}  [${s._id}]`);
    }
    console.log(APPLY ? "\nDone." : "\nDry run only — re-run with --apply to write the fixes.");
    await mongoose.disconnect();
}

main().catch(async (e) => { console.error(e); await mongoose.disconnect().catch(() => undefined); process.exit(1); });
