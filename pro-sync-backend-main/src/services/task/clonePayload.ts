/**
 * Server twin of the "Quick Clone" payload (step-track-main/app/utils/clonePayload.js).
 * The QuickBase automation builds revision tasks with it so they look exactly like a clone made by hand.
 * src/scripts/tests/clonePayload.test.ts runs both versions on the same tasks — keep them identical.
 *
 * The only difference: ids are turned into strings here, because the browser sends JSON (strings) and
 * suggestRevisionNumber() compares team ids as strings. With ObjectIds the revision number would
 * always restart at 1.
 */

const idStr = (v: any): any => {
    if (v === null || v === undefined) return v;
    if (typeof v === "object" && typeof v.toHexString === "function") return v.toHexString(); // ObjectId (its _id is itself)
    if (typeof v === "object" && v._id !== undefined && v._id !== v) return idStr(v._id); // populated reference
    return typeof v === "object" && typeof v.toString === "function" ? v.toString() : v;
};

export function buildClonePayload(originalTask: any, { assignedDate, dueDateByClient, createdBy }: { assignedDate: string; dueDateByClient: string | null; createdBy: string }) {
    return {
        // Copy from original task
        project: {
            _id: idStr(originalTask.project?._id),
            projectDate: originalTask.project?.projectDate,
            projectName: originalTask.project?.projectName,
            projectNumber: originalTask.project?.projectNumber,
            clientName: originalTask.project?.clientName,
            clientDepartment: originalTask.project?.clientDepartment,
            clientId: idStr(originalTask.project?.clientId),
            projectType: originalTask.project?.projectType,
            taskOwnerId: idStr(originalTask.project?.taskOwnerId),
            taskOwnerName: originalTask.project?.taskOwnerName,
        },
        coordinatorId: idStr(originalTask.coordinatorId) || null,
        coordinator2Id: idStr(originalTask.coordinator2Id) || null,
        teams: (originalTask.teams || []).map(idStr),
        orderType: originalTask.orderType || ["Takeoff"],
        priority: originalTask.priority || "Medium",
        difficultyLevel: originalTask.difficultyLevel || "Moderate",
        taskType: originalTask.taskType || "General",

        // NEW dates
        assignedDate,
        dueDateByClient,
        taskDeliveryDate: null,

        // Reset status
        draftingStatus: "In Progress",
        qCStatus: "Not Started",

        // Copy employees WITHOUT work logs
        employee: (originalTask.employee || []).map((emp: any) => ({
            _id: idStr(emp._id),
            firstName: emp.firstName,
            lastName: emp.lastName,
            name: emp.name,
            initial: emp.initial,
            color: emp.color,
            workType: emp.workType || "Designer",
            workLogs: [],
            employeeErrors: [],
        })),

        // Reset hours
        draftingHours: 0,
        qcHours: 0,
        totalErrorCount: 0,

        // Reset flags
        queryRfi: false,
        projectLogSheet: false,
        errorConfirmed: false,
        isTaskDelivered: false,

        // Empty data
        networkSharePath: "",
        logSheetLink: "",
        orderTypeBreakdown: {},
        extraHoursData: {},

        // Metadata
        createdBy,
        taskFor: "live",
        scheduleType: "live",

        // Audit tracking
        clonedFrom: idStr(originalTask._id),
        clonedFromProject: originalTask.project?.projectName,
    };
}

/**
 * A revision of `previous` exactly as the Clone flow makes it with Task Type = Revision:
 * the clone payload, taskType "Revision" and NO revisionNumber, so createTask() picks the next number
 * with suggestRevisionNumber() (same project + teams + order types) — the same call the editor makes.
 */
export function buildRevisionPayload(previous: any, opts: { assignedDate: string; dueDateByClient: string | null; createdBy: string }) {
    const p: any = buildClonePayload(previous, opts);
    p.taskType = "Revision";
    p.draftingStatus = "Not Started";
    delete p.revisionNumber;
    return p;
}
