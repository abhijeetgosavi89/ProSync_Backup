/**
 * System Admin (IT) tasks live in the old IT tasks collection (it-task endpoints).
 * Settings → System Admin Categories holds the real category list; this is the fallback while it loads.
 */
/** Fallback categories while the list is loading (Settings → IT Categories holds the real list). */
export const DEFAULT_IT_CATEGORIES = [
    { name: "Hardware / Network", color: "#0EA5E9", subCategories: ["Repair", "New device", "Setup", "Network / Wi-Fi", "Server", "Printer"] },
    { name: "Software & Licences", color: "#8B5CF6", subCategories: ["Install", "Update", "Licence", "Office 365", "CAD apps"] },
    { name: "Access & Accounts", color: "#F59E0B", subCategories: ["New joiner", "Leaver", "Email", "VPN", "Permissions", "Password"] },
    { name: "ProSync development", color: "#10B981", subCategories: ["Feature", "Bug", "Improvement", "Report", "Data fix"] },
    { name: "Other", color: "#64748B", subCategories: [] },
];
