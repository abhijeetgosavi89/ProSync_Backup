export const COMPLETED_TASK_EMAIL_WHITELIST: readonly string[] = [
  'nitin.chalke@stepron.com',
  'it@stepron.com',
];

/**
 * Only nitin.chalke@stepron.com and it@stepron.com may edit or delete completed tasks.
 * Applies to all task categories (live, IT, training, etc.).
 */
export function canManageCompletedTasks(user?: {
  email?: string;
} | null): boolean {
  if (!user) return false;
  return COMPLETED_TASK_EMAIL_WHITELIST.includes((user.email || '').toLowerCase().trim());
}
