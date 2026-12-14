/**
 * One-time move: the "App Development" IT project becomes a Development project
 * (itprojects.projectKind = "development"), so it leaves the IT Support list. Its tasks follow the
 * project automatically (they are linked by projectId). Dry run by default — prints what would happen.
 *
 *   npx ts-node --transpile-only src/scripts/move_app_development.ts           (dry run, no writes)
 *   npx ts-node --transpile-only src/scripts/move_app_development.ts --apply   (writes; only after OK)
 */
import "dotenv/config";
import mongoose from "mongoose";
import ITProject from "../models/projectModel/it.project.model";
import ITTask from "../models/taskModel/it.task.model";

const APPLY = process.argv.includes("--apply");

(async () => {
    await mongoose.connect((process.env.DB_URI_PROD || process.env.DB_URI_DEV) as string);
    const projects: any[] = await ITProject.find({ isDeleted: { $ne: true }, projectName: /app\s*development/i }).lean();
    console.log(`${APPLY ? "APPLY" : "DRY RUN"} — matching projects: ${projects.length}`);
    for (const p of projects) {
        const tasks = await ITTask.countDocuments({ projectId: p._id });
        console.log(` - ${p.projectName} (${p._id}) kind=${p.projectKind || "support"} tasks=${tasks}`);
        if (APPLY && p.projectKind !== "development") {
            await ITProject.updateOne({ _id: p._id }, { $set: { projectKind: "development" } });
            console.log("   → moved to Development");
        }
    }
    if (!APPLY) console.log("No changes written. Re-run with --apply after approval.");
    await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
