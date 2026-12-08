/**
 * Which departments' tasks the Task Schedule shows by default.
 * Admins set it per department (Settings → Departments → "Task Schedule").
 * When never set, only the Design department is shown (IT, Test and others are hidden).
 */
export const DEFAULT_SCHEDULE_DEPT = /design/i;

export const showsInTaskSchedule = (dept) =>
    typeof dept?.showInTaskSchedule === "boolean" ? dept.showInTaskSchedule : DEFAULT_SCHEDULE_DEPT.test(String(dept?.name || ""));

/** Names of the departments shown by default. */
export const defaultScheduleDepartments = (departments = []) =>
    departments.filter((d) => d?.isActive !== false && showsInTaskSchedule(d)).map((d) => d.name);
