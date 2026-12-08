/**
 * Quickbase connection settings, read from the backend .env.
 *
 * There is no user token for this account, so the sync signs in with a username
 * and password through Quickbase's XML API (API_Authenticate) and uses the
 * returned ticket for every call. The password is never logged or returned by
 * any endpoint, and the ticket only lives in this process's memory.
 *
 *   QB_REALM=smarthub.quickbase.com
 *   QB_APP_ID=bhu4x55f5
 *   QB_USERNAME=qbuser@stepron.com
 *   QB_PASSWORD=...
 *   (QB_User / QB_Pass are accepted as aliases for QB_USERNAME / QB_PASSWORD)
 *   QB_APP_TOKEN=            (only if the app is set to require application tokens)
 *   QB_TIMEZONE=America/Edmonton   (zone the "-- [NOV-21-26 6:44 AM name] --" comment stamps are written in)
 *   QB_TICKET_HOURS=168
 *   QB_SYNC_TABLES=          (comma-separated table keys, e.g. "tasks,issues"; empty = every table)
 *   QB_HISTORY_DAYS=400      (large "history" tables — time cards, task documents, document revisions — copy only rows created
 *                             in the last N days; 0 = everything)
 */
export interface QuickbaseConfig {
    realm: string;
    appId: string;
    username: string;
    password: string;
    appToken?: string;
    timezone: string;
    ticketHours: number;
    tables: string[] | null;
    historyDays: number;
}

export function readQuickbaseConfig(): QuickbaseConfig {
    const env = process.env;
    const tables = (env.QB_SYNC_TABLES || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    return {
        realm: (env.QB_REALM || "smarthub.quickbase.com").trim(),
        appId: (env.QB_APP_ID || "bhu4x55f5").trim(),
        username: (env.QB_USERNAME || env.QB_User || env.QB_USER || "").trim(),
        password: env.QB_PASSWORD || env.QB_Pass || env.QB_PASS || "",
        appToken: env.QB_APP_TOKEN?.trim() || undefined,
        timezone: (env.QB_TIMEZONE || "America/Edmonton").trim(),
        ticketHours: Math.min(4380, Math.max(1, Number(env.QB_TICKET_HOURS) || 168)),
        tables: tables.length ? tables : null,
        historyDays: env.QB_HISTORY_DAYS !== undefined && env.QB_HISTORY_DAYS !== "" ? Math.min(3650, Math.max(0, Number(env.QB_HISTORY_DAYS) || 0)) : 400,
    };
}

/** Returns a reason the sync can't run, or null when the settings are usable. */
export function quickbaseConfigProblem(cfg: QuickbaseConfig): string | null {
    if (!cfg.username || !cfg.password) return "QB_USERNAME and QB_PASSWORD (or QB_User / QB_Pass) must be set in the backend .env";
    if (!/^[a-z0-9.-]+\.quickbase\.com$/i.test(cfg.realm)) return "QB_REALM must look like <name>.quickbase.com";
    if (!/^[a-z0-9]+$/i.test(cfg.appId)) return "QB_APP_ID is not a valid Quickbase app id";
    return null;
}

/** Field IDs every Quickbase table has. */
export const QB_FID = { dateCreated: 1, dateModified: 2, recordId: 3, recordOwner: 4, lastModifiedBy: 5 } as const;

/** Task fields given friendly names (matched by label, so a renumbered field still resolves). */
export const TASK_FIELD_LABELS: Record<string, string> = {
    jobName: "Job Name",
    billingNumber: "Customer Billing Number",
    projectNumber: "Project Number",
    relatedJob: "Related Job",
    scope: "Scope",
    taskType: "Task Type",
    status: "Status",
    priority: "Task Priority",
    newRevised: "New / Revised",
    coordinator: "Coordinator",
    coordinator2: "Coordinator 2",
    coordinatorDepartment: "Coordinator - Department",
    assignedResource: "Assigned BIM Resource",
    taskTeamLead: "Task Team Lead - Full Name",
    resourceTeamLead: "Related BIM User2 - Team Leader",
    startDate: "Start Date",
    dueDate: "Task Due Date",
    estimatedCompletionDate: "Estimated Completion Date",
    initialFinishDate: "Initial Finish Date",
    actualFinishDate: "Actual Finish Date",
    totalHours: "Total Task Duration - Hours",
    estimatedTotalHours: "New Total Estimated Time",
    percentComplete: "Estimated Percentage Complete",
    daysOverdue: "Days Overdue",
    clarification: "Clarification",
    declineReason: "Decline Reason",
};

/** Task statuses that mean the task is finished; everything else is "open". */
export const TASK_CLOSED_STATUSES = ["Completed", "Declined", "Closed For Cleanup", "Cancelled"];

/** Rows per request. Tables with long comment logs use smaller pages; any page that is still too large is halved automatically. */
export const PAGE_SIZE: Record<string, number> = { tasks: 200, issues: 500 };
export const DEFAULT_PAGE_SIZE = 1000;

/** Big tables that are only needed for recent work: task documents and their file versions. (Time cards are copied in full.) */
export const HISTORY_TABLES = ["task_documents", "document_revisions"];

/**
 * Document tables copy only what the Files tab shows: titles, who/when, size and the download links (plus the link to the
 * parent task / document). Every other field is skipped, which keeps these two large tables small. Field ids < 6 are the
 * system fields (created, modified, record id, owner) and are always kept.
 */
export const LINK_ONLY_FIELDS: Record<string, number[]> = {
    task_documents: [6, 7, 9, 29, 47, 118],
    document_revisions: [6, 7, 8, 9, 10, 12, 16, 18, 19],
};

/** The fields of a table that are copied (everything, except for the link-only document tables). */
export function keepFields<T extends { fid: number }>(table: string, fields: T[]): T[] {
    const only = LINK_ONLY_FIELDS[table];
    return only ? fields.filter((f) => f.fid < 6 || only.includes(f.fid)) : fields;
}

/** Rows of a history table created before this date are not copied (null = copy everything). */
export function historyCutoff(table: string, cfg: { historyDays: number }, now = Date.now()): Date | null {
    if (!HISTORY_TABLES.includes(table) || !cfg.historyDays) return null;
    const d = new Date(now - cfg.historyDays * 86_400_000);
    d.setUTCHours(0, 0, 0, 0);
    return d;
}
