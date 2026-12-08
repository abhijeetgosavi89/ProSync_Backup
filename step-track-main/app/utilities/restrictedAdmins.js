/**
 * Remove / change a QuickBase link, disable a team and disable an error are limited to Nitin Chalke and Abhijeet Gosavi.
 * The server enforces this too (pro-sync-backend-main/src/utils/restrictedAdmins.ts); keep the two lists the same.
 */
const EMAILS = ["nitin.chalke@stepron.com", "it@stepron.com"];

export const canManageRestricted = (user) => !!user?.email && EMAILS.includes(String(user.email).trim().toLowerCase());
