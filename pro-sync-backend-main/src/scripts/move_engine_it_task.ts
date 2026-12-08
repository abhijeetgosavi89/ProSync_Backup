/**
 * One-time move: IT tasks created on the Design engine (tasks.domain = "it", e.g. "TS- LISP Configuration")
 * back into the System Admin / IT collection (ittasks). Dry run by default — prints what would happen.
 *
 *   npx ts-node --transpile-only src/scripts/move_engine_it_task.ts           (dry run, no writes)
 *   npx ts-node --transpile-only src/scripts/move_engine_it_task.ts --apply   (writes; only after OK)
 *
 * The employees' booked-hours totals are not touched: the hours move with the task as they are.
 * The engine copy is deleted only after the ittasks copy is saved.
 */
import "dotenv/config";
import mongoose from "mongoose";
import Task from "../models/taskModel/task.model";
import ITTask from "../models/taskModel/it.task.model";
import ITProject from "../models/projectModel/it.project.model";

const APPLY = process.argv.includes("--apply");

const statusFor = (s: string) => (/complete|deliver/i.test(s) ? "Completed" : /progress/i.test(s) ? "In Progress" : /hold/i.test(s) ? "On Hold" : "Not Started");

function toItTask(t: any, project: any) {
    const name = (e: any) => e.name || `${e.firstName || ""} ${e.lastName || ""}`.trim();
    return {
        projectId: project._id,
        projectName: project.projectName,
        taskName: String(t.title || t.project?.projectName || "IT task").slice(0, 300),
        assignedDate: t.assignedDate || t.createdAt || new Date(),
        taskStatus: statusFor(String(t.draftingStatus || "")),
        employee: (t.employee || []).map((e: any) => ({
            _id: e._id,
            name: name(e),
            firstName: e.firstName || "",
            lastName: e.lastName || "",
            initial: e.initial || (((e.firstName || "")[0] || "") + ((e.lastName || "")[0] || "")).toUpperCase() || "E",
            color: e.color || "#6B7280",
            workType: e.workType || "Developer",
            workLogs: (e.workLogs || []).filter((l: any) => l?.date).map((l: any) => ({ date: l.date, hours: Number(l.hours) || 0 })),
        })),
        draftingHours: Number(t.draftingHours) || 0,
        recordOwnerId: t.createdBy || t.employee?.[0]?._id,
        recordOwnerName: t.createdByName || "ProSync",
        createdAt: t.createdAt || new Date(),
        modifiedAt: new Date(),
        modifiedBy: "move_engine_it_task",
        category: t.itCategory || t.project?.clientDepartment || "",
        subCategory: t.itSubCategory || "",
        subTasks: (t.subTasks || []).map((s: any) => ({ ...s })),
        linkedTo: { kind: "office", clientId: null, clientName: "" },
        priority: ["Low", "Normal", "High", "Urgent"].includes(t.priority) ? t.priority : "Normal",
        dueDate: t.revisedDueDate || t.dueDateByClient || null,
        description: (t.comments || []).map((c: any) => c.text).filter(Boolean).join("\n\n").slice(0, 5000) || undefined,
        completedAt: t.completedAt || null,
    };
}

async function main() {
    const uri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    if (!uri) throw new Error("No database URI in .env");
    await mongoose.connect(uri, { autoIndex: false });
    console.log(`Mode: ${APPLY ? "APPLY (writes)" : "DRY RUN (no writes)"}`);

    const tasks: any[] = await Task.find({ domain: "it" }).lean();
    console.log(`Engine IT tasks found: ${tasks.length}`);
    let moved = 0;
    for (const t of tasks) {
        const project: any = t.project?._id ? await ITProject.findById(t.project._id).lean() : null;
        const label = `${t._id} · "${t.title || t.project?.projectName}" · ${t.draftingStatus} · project "${t.project?.projectName}"`;
        if (!project) {
            console.log(`  SKIP ${label} — its IT project (${t.project?._id}) is not in itprojects`);
            continue;
        }
        const doc = toItTask(t, project);
        if (!doc.recordOwnerId) {
            console.log(`  SKIP ${label} — no owner on the task`);
            continue;
        }
        console.log(`  MOVE ${label}\n       → ittasks: "${doc.taskName}" · ${doc.taskStatus} · ${doc.employee.length} people · category "${doc.category}"`);
        if (APPLY) {
            const created = await ITTask.create(doc);
            await Task.deleteOne({ _id: t._id, domain: "it" });
            console.log(`       done: ittasks ${created._id}, engine copy deleted`);
            moved++;
        }
    }
    console.log(APPLY ? `Moved: ${moved}` : "Dry run only — nothing was changed. Re-run with --apply after approval.");
    await mongoose.disconnect();
}

main().catch(async (e) => {
    console.error("Move failed:", e?.message || e);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
});
