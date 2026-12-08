/**
 * Disabled errors: an error (or its category) switched off in Error Management is no longer offered when adding errors
 * to a task. Errors already on a task, and every report or statistic, still resolve it by id or code.
 * Missing flag = active (older records).
 */
export const isErrorSelectable = (err) => !!err && !err.isDeleted && err.isActive !== false && err.category?.isActive !== false;

/** True when this error is switched off (for the "disabled" tag shown next to errors a task already has). */
export const isErrorDisabled = (err) => !!err && (err.isActive === false || err.category?.isActive === false);
