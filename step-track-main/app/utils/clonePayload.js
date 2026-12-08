/**
 * "Quick Clone" payload: the original task's project, setup and people, with fresh dates, hours and status.
 *
 * Used by QuickCloneDialog. The backend QuickBase automation builds revision tasks with an exact twin of
 * this function (pro-sync-backend-main/src/services/task/clonePayload.ts); the test
 * src/scripts/tests/clonePayload.test.ts runs both on the same tasks and fails if they ever drift apart.
 * Keep this file free of imports so that test can load it.
 *
 * @param {object} originalTask  the task being cloned (as loaded in the task list / editor)
 * @param {{assignedDate: string, dueDateByClient: string, createdBy: string}} opts  dates as "yyyy-MM-dd"
 */
export function buildClonePayload(originalTask, { assignedDate, dueDateByClient, createdBy }) {
    return {
        // Copy from original task
        project: {
            _id: originalTask.project?._id,
            projectDate: originalTask.project?.projectDate,
            projectName: originalTask.project?.projectName,
            projectNumber: originalTask.project?.projectNumber,
            clientName: originalTask.project?.clientName,
            clientDepartment: originalTask.project?.clientDepartment,
            clientId: originalTask.project?.clientId,
            projectType: originalTask.project?.projectType,
            taskOwnerId: originalTask.project?.taskOwnerId,
            taskOwnerName: originalTask.project?.taskOwnerName,
        },
        coordinatorId: originalTask.coordinatorId || null,
        coordinator2Id: originalTask.coordinator2Id || null,
        teams: originalTask.teams || [],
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
        employee: (originalTask.employee || []).map((emp) => ({
            _id: emp._id,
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
        clonedFrom: originalTask._id,
        clonedFromProject: originalTask.project?.projectName,
    };
}
