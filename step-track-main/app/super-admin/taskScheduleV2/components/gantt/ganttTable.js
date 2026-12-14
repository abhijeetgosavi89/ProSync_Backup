/**
 * Pure logic for the Task Schedule Gantt timeline (no React) — columns, filters, sorting,
 * lead time, tree rows and per-day hours. Kept separate so it can be unit-tested.
 */
import { addDays, endOfDay, endOfMonth, endOfWeek, format, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { stripCoordinatorEmail } from "@/app/utilities/coordinatorDisplay";

// ─── Field helpers ─────────────────────────────────────────────────────────────
export const toDate = (v) => {
    if (!v) return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
};
export const dayKey = (d) => format(d, "yyyy-MM-dd");

/** Original deadline (as agreed when the task was created). */
export const originalDue = (t) => toDate(t?.dueDateByClient || t?.dueDate);
/** Current deadline: revised when the deadline was moved, else the original. */
export const effectiveDue = (t) => toDate(t?.revisedDueDate || t?.dueDateByClient || t?.dueDate);

export const isTaskTraining = (t) => {
    const pType = (t?.project?.projectType || "").toLowerCase();
    const sType = (t?.scheduleType || "").toLowerCase();
    const num = (t?.project?.projectNumber || "").toUpperCase();
    return pType === "training" || sType === "training" || num.startsWith("TRAIN-");
};
export const isTaskIT = (t) => {
    const pType = (t?.project?.projectType || "").toLowerCase();
    const sType = (t?.scheduleType || "").toLowerCase();
    const num = (t?.project?.projectNumber || "").toUpperCase();
    return t?.domain === "it" || pType === "it" || sType === "it" || num.startsWith("IT-") || t?.isITTask === true || t?.project?.isITProject === true;
};
export const isTaskManagement = (t) => {
    if (isTaskTraining(t)) return false;
    const pType = (t?.project?.projectType || "").toLowerCase();
    const sType = (t?.scheduleType || "").toLowerCase();
    return pType === "management" || pType === "general" || sType === "management";
};
/** Client name shown/grouped in the Gantt (TRAINING / IT / MGMT buckets as before). */
export const clientOf = (t) => {
    if (!t) return "";
    if (isTaskTraining(t)) return "TRAINING";
    if (isTaskIT(t)) return (t?.projectKind || t?.project?.projectKind) === "development" ? "DEVELOPMENT" : "IT SUPPORT";
    if (isTaskManagement(t)) return "MGMT";
    return (t.project?.clientName || t.clientName || t.project?.client?.name || "").trim();
};

export const orderTypesOf = (t) => {
    if (Array.isArray(t?.orderType) && t.orderType.length) return t.orderType.map(String);
    if (t?.project?.orderType) return Array.isArray(t.project.orderType) ? t.project.orderType.map(String) : [String(t.project.orderType)];
    return t?.orderType ? [String(t.orderType)] : ["General"];
};
export const isRevision = (t) => t?.taskType === "Revision" || (Number(t?.revisionNumber) > 0);
export const typeLabel = (t) => (isRevision(t) ? `Rev${t.revisionNumber || 1}` : "New");
export const taskHours = (t) => Math.round(((parseFloat(t?.draftingHours) || 0) + (parseFloat(t?.qcHours) || 0)) * 10) / 10;
const personName = (c) => stripCoordinatorEmail(c?.fullName || [c?.firstName, c?.lastName].filter(Boolean).join(" ") || c?.name || "");

/**
 * Returns { name, missing } for Coordinator 1 (slot 1) or Coordinator 2 (slot 2).
 * - Never returns an email address.
 * - `missing: true` when no ProSync coordinator is linked yet, but QuickBase carries a coordinator name/email
 *   (so the UI shows the clean name and alerts the user to add that coordinator in ProSync).
 */
export const coordinatorSlotInfo = (t, slot = 1) => {
    if (slot === 2) {
        const linked = stripCoordinatorEmail(
            t?.coordinator2Name || (t?.coordinator2Id && typeof t.coordinator2Id === "object" ? personName(t.coordinator2Id) : "")
        );
        if (linked) return { name: linked, missing: false };
        const qbRaw = String(t?.qb?.coordinator2 || "").trim();
        if (qbRaw) {
            const qbName = stripCoordinatorEmail(qbRaw);
            if (qbName) return { name: qbName, missing: true };
        }
        return { name: "", missing: false };
    }
    const linked = stripCoordinatorEmail(
        t?.coordinatorName || (t?.coordinatorId && typeof t.coordinatorId === "object" ? personName(t.coordinatorId) : "")
    );
    if (linked) return { name: linked, missing: false };
    // fallback when only coordinatorsList is populated (e.g. older/cached payloads where coordinatorName was blank)
    const list = Array.isArray(t?.coordinatorsList)
        ? t.coordinatorsList.filter(Boolean).map((x) => stripCoordinatorEmail(x)).filter(Boolean)
        : [];
    if (list.length === 1 && !t?.coordinator2Name && !t?.coordinator2Id) return { name: list[0], missing: false };
    if (list.length >= 2) {
        const c2 = stripCoordinatorEmail(t?.coordinator2Name || "").toLowerCase();
        const first = c2 ? list.find((x) => x.toLowerCase() !== c2) : list[0];
        if (first) return { name: first, missing: false };
    }
    const qbRaw = String(t?.qb?.coordinator || "").trim();
    if (qbRaw) {
        const qbName = stripCoordinatorEmail(qbRaw);
        if (qbName) return { name: qbName, missing: true };
    }
    return { name: "", missing: false };
};

/** Coordinator 1 only (one coordinator per task in the grid). Coordinator 2 has its own optional column. */
export const coordinator1Of = (t) => {
    const info = coordinatorSlotInfo(t, 1);
    return info.name ? [info.name] : [];
};
export const coordinator2Of = (t) => {
    const info = coordinatorSlotInfo(t, 2);
    return info.name ? [info.name] : [];
};
export const coordinatorsOf = (t) => {
    const out = [];
    const seen = new Set();
    const push = (v) => {
        const clean = stripCoordinatorEmail(v);
        if (!clean) return;
        const k = clean.toLowerCase();
        if (seen.has(k)) return;
        seen.add(k);
        out.push(clean);
    };
    const c1 = coordinatorSlotInfo(t, 1);
    const c2 = coordinatorSlotInfo(t, 2);
    if (c1.name) push(c1.name);
    if (c2.name) push(c2.name);
    if (Array.isArray(t?.coordinatorsList)) t.coordinatorsList.forEach(push);
    return out;
};

/** QuickBase task number of a task (taskNo, or the linked QuickBase record), as text; "" when there is none. */
export const qbNoOf = (t) => {
    const n = t?.taskNo ?? t?.qb?.rid;
    return n === undefined || n === null || n === "" ? "" : String(n);
};

/** Unique @material tags attached to a task (from task.materials + comment tags). */
export const materialsOf = (t) => {
    const seen = new Map();
    const add = (v) => {
        const s = String(v || "").trim().replace(/^@material\s+/i, "").trim();
        if (!s) return;
        const k = s.toLowerCase();
        if (!seen.has(k)) seen.set(k, s);
    };
    if (Array.isArray(t?.materials)) t.materials.forEach(add);
    if (Array.isArray(t?.comments)) {
        t.comments.forEach((c) => {
            if (Array.isArray(c?.materials) && c.materials.length) {
                c.materials.forEach(add);
            } else if (typeof c?.text === "string" && c.text) {
                for (const m of c.text.matchAll(/@material\s+([A-Za-z0-9_\-.]+)/gi)) add(m[1]);
            }
        });
    }
    return [...seen.values()];
};
export const isOpenTask = (t) => !["Completed", "Delivered", "Cancelled"].includes(t?.draftingStatus) && t?.isTaskDelivered !== true;

const ROLE_ABBR = {
    "Designer": "D",
    "Record Owner": "RO",
    "Task Leading": "TL",
    "Task Leader": "TL",
    "QC Member": "QC",
    "QC + Task Leading": "QC+TL",
};
export const roleAbbr = (r) => ROLE_ABBR[r] || String(r || "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").toUpperCase();

/**
 * Lead time in working days (Mon–Sat) from Assigned date to the current deadline, inclusive:
 * same day = 1 day, next working day = 2 days, etc. Negative when the deadline is before
 * the assigned date; null when either date is missing.
 */
export const leadTimeDays = (t) => {
    const a = toDate(t?.assignedDate);
    const d = effectiveDue(t);
    if (!a || !d) return null;
    const from = startOfDay(a), to = startOfDay(d);
    if (dayKey(from) === dayKey(to)) return 1;
    const sign = to > from ? 1 : -1;
    let cur = from;
    // Include the starting day when counting forward (same day = 1, next working day = 2, …)
    let n = sign > 0 && from.getDay() !== 0 ? 1 : 0;
    let guard = 0;
    while (dayKey(cur) !== dayKey(to) && guard++ < 3700) {
        cur = addDays(cur, sign);
        if (cur.getDay() !== 0) n += 1;
    }
    return n * sign;
};

// ─── Columns ───────────────────────────────────────────────────────────────────
const PRIORITY_WEIGHT = { urgent: 5, high: 4, medium: 3, moderate: 3, normal: 2, low: 1 };

/**
 * filter: values | date | number | text. multi = the value is a list (match if any item matches).
 * perPerson = the column describes the people on the task (Employee, Task Role).
 */
export const GANTT_COLUMNS = [
    { id: "createdAt", label: "Created Date", width: 100, min: 72, max: 180, filter: "date", align: "center", get: (t) => toDate(t.createdAt) },
    { id: "projectNumber", label: "Project No", width: 124, min: 76, max: 280, filter: "text", get: (t) => t.project?.projectNumber || "" },
    { id: "project", label: "Project", width: 240, min: 110, max: 520, filter: "text", get: (t) => (t.isITTask && t.taskName ? `${t.taskName} · ${t.project?.projectName || ""}` : t.project?.projectName || "") },
    { id: "client", label: "Client", width: 140, min: 76, max: 300, filter: "values", get: (t) => clientOf(t) || "Other Projects", defaultHidden: true },
    { id: "type", label: "Type", width: 64, min: 54, max: 160, filter: "values", align: "center", get: typeLabel },
    { id: "priority", label: "Priority", width: 80, min: 64, max: 160, filter: "values", align: "center", get: (t) => t.priority || "Normal", sortValue: (t) => PRIORITY_WEIGHT[String(t.priority || "normal").toLowerCase()] || 0 },
    { id: "status", label: "Status", width: 100, min: 86, max: 180, filter: "values", align: "center", get: (t) => t.draftingStatus || "In Progress" },
    { id: "orderType", label: "Order Type", width: 120, min: 78, max: 260, filter: "values", multi: true, get: orderTypesOf },
    { id: "assignedDate", label: "Assigned Date", width: 108, min: 74, max: 180, filter: "date", align: "center", get: (t) => toDate(t.assignedDate) },
    // "Due Date" is the date everybody works to: the ProSync Due Date when set, otherwise the Client End Date (Super users only see that column).
    { id: "dueDate", label: "Due Date", width: 100, min: 72, max: 180, filter: "date", align: "center", get: effectiveDue },
    { id: "clientDueDate", label: "Client End Date", width: 116, min: 78, max: 180, filter: "date", align: "center", get: originalDue, defaultHidden: true },
    { id: "leadTime", label: "Lead Time", width: 86, min: 64, max: 140, filter: "number", align: "center", get: leadTimeDays },
    { id: "coordinator", label: "Coordinator 1", width: 140, min: 84, max: 320, filter: "values", multi: true, get: coordinator1Of },
    { id: "coordinator2", label: "Coordinator 2", width: 140, min: 84, max: 320, filter: "values", multi: true, get: coordinator2Of, defaultHidden: true },
    { id: "teamLeader", label: "Team Leader", width: 150, min: 84, max: 320, filter: "values", multi: true, get: (t) => teamLeadersOf(t) },
    { id: "materials", label: "Materials", width: 155, min: 88, max: 320, filter: "values", multi: true, get: materialsOf },
    { id: "hours", label: "Hours", width: 68, min: 58, max: 140, filter: "number", align: "center", get: taskHours },
    { id: "employee", label: "Employee", width: 170, min: 84, max: 360, filter: "values", multi: true, perPerson: true, get: (t) => (t.employee || []).map((e) => e?.name).filter(Boolean) },
    { id: "taskRole", label: "Task Role", width: 100, min: 66, max: 240, filter: "values", multi: true, perPerson: true, get: (t) => (t.employee || []).map((e) => e?.workType).filter(Boolean) },
];
export const COLUMN_BY_ID = Object.fromEntries(GANTT_COLUMNS.map((c) => [c.id, c]));
export const DEFAULT_ORDER = GANTT_COLUMNS.map((c) => c.id);
export const DEFAULT_HIDDEN = GANTT_COLUMNS.filter((c) => c.defaultHidden).map((c) => c.id);
export const DEFAULT_PINNED = 3; // Created Date, Project No, Project stay frozen on the left

export const GANTT_PREF_DEFAULTS = {
    v: 1,
    order: DEFAULT_ORDER,
    hidden: DEFAULT_HIDDEN,
    widths: {},
    pinned: DEFAULT_PINNED,
    density: "compact",
    period: "week",
    weekends: "auto",
    sorts: [],
    filters: {},
    rememberFilters: true,
    expandAll: false,
    toggled: [],
    collapsedClients: [],
    views: [],
    teams: null,            // team ids to show (null = all teams)
    employeePhotos: false,  // Employee column: initials by default, photos when switched on
    wrapHeaders: true,      // Column headers wrap cleanly onto 2 compact lines when shrunk
    legend: true,           // status-bar legend expanded
};

/** Saved order merged with the current column list (unknown ids dropped, new columns appended). */
export const normalizeOrder = (order) => {
    const seen = new Set();
    const out = [];
    (Array.isArray(order) ? order : []).forEach((id) => { if (COLUMN_BY_ID[id] && !seen.has(id)) { seen.add(id); out.push(id); } });
    DEFAULT_ORDER.forEach((id) => { if (!seen.has(id)) out.push(id); });
    return out;
};
export const colWidth = (prefs, id) => {
    const c = COLUMN_BY_ID[id];
    const w = Number(prefs?.widths?.[id]);
    return Number.isFinite(w) && w > 0 ? Math.min(c.max, Math.max(c.min, w)) : c.width;
};
/** Move `id` so it sits before `beforeId` (null = to the end). */
export const moveColumn = (order, id, beforeId) => {
    const rest = order.filter((x) => x !== id);
    const i = beforeId ? rest.indexOf(beforeId) : -1;
    if (i < 0) rest.push(id); else rest.splice(i, 0, id);
    return rest;
};

// ─── Filters ───────────────────────────────────────────────────────────────────
export const BLANK = "(Blank)";
const asList = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === "" ? [] : [v]);

export const DATE_PRESETS = [
    { id: "today", label: "Today" },
    { id: "thisWeek", label: "This week" },
    { id: "next7", label: "Next 7 days" },
    { id: "last7", label: "Last 7 days" },
    { id: "thisMonth", label: "This month" },
    { id: "overdue", label: "Before today" },
    { id: "blank", label: "No date" },
];

export const dateRangeFor = (f, now = new Date()) => {
    const today = startOfDay(now);
    switch (f?.preset) {
        case "today": return [today, endOfDay(today)];
        case "thisWeek": return [startOfWeek(today, { weekStartsOn: 1 }), endOfWeek(today, { weekStartsOn: 1 })];
        case "next7": return [today, endOfDay(addDays(today, 6))];
        case "last7": return [startOfDay(addDays(today, -6)), endOfDay(today)];
        case "thisMonth": return [startOfMonth(today), endOfMonth(today)];
        case "overdue": return [null, new Date(today.getTime() - 1)];
        default: {
            const from = f?.from ? startOfDay(new Date(`${f.from}T00:00:00`)) : null;
            const to = f?.to ? endOfDay(new Date(`${f.to}T00:00:00`)) : null;
            return [from, to];
        }
    }
};

export const isFilterActive = (f) => {
    if (!f) return false;
    if (Array.isArray(f.values)) return f.values.length > 0;
    if (f.preset || f.from || f.to) return true;
    if (f.min !== undefined && f.min !== "" && f.min !== null) return true;
    if (f.max !== undefined && f.max !== "" && f.max !== null) return true;
    if (typeof f.q === "string") return f.q.trim().length > 0;
    return false;
};

export const matchesFilter = (task, col, f, now = new Date()) => {
    if (!isFilterActive(f)) return true;
    const raw = col.get(task);
    switch (col.filter) {
        case "values": {
            const vals = asList(raw).map(String);
            const want = new Set(f.values.map(String));
            if (vals.length === 0) return want.has(BLANK);
            return vals.some((v) => want.has(v));
        }
        case "date": {
            if (f.preset === "blank") return !raw;
            if (!raw) return false;
            const [from, to] = dateRangeFor(f, now);
            if (from && raw < from) return false;
            if (to && raw > to) return false;
            return true;
        }
        case "number": {
            if (raw === null || raw === undefined) return false;
            const min = f.min === "" || f.min === undefined || f.min === null ? null : Number(f.min);
            const max = f.max === "" || f.max === undefined || f.max === null ? null : Number(f.max);
            if (min !== null && raw < min) return false;
            if (max !== null && raw > max) return false;
            return true;
        }
        case "text":
        default:
            return String(asList(raw).join(" ")).toLowerCase().includes(String(f.q || "").trim().toLowerCase());
    }
};

/** AND across columns; within a values filter, OR. */
export const applyFilters = (tasks, filters, now = new Date()) => {
    const active = Object.entries(filters || {}).filter(([id, f]) => COLUMN_BY_ID[id] && isFilterActive(f));
    if (!active.length) return tasks;
    return tasks.filter((t) => active.every(([id, f]) => matchesFilter(t, COLUMN_BY_ID[id], f, now)));
};

/** Does this person match the Employee / Task Role filters (used to highlight people when expanded)? */
export const personMatches = (emp, filters) => {
    const e = filters?.employee, r = filters?.taskRole;
    if (isFilterActive(e) && !e.values.includes(emp?.name || BLANK)) return false;
    if (isFilterActive(r) && !r.values.includes(emp?.workType || BLANK)) return false;
    return true;
};
export const hasPersonFilter = (filters) => isFilterActive(filters?.employee) || isFilterActive(filters?.taskRole);

/** Distinct values (with task counts) for a values-filter list. */
export const valueOptions = (tasks, col) => {
    const counts = new Map();
    tasks.forEach((t) => {
        const vals = asList(col.get(t)).map(String);
        const uniq = vals.length ? new Set(vals) : new Set([BLANK]);
        uniq.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
    });
    return [...counts.entries()]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => (a.value === BLANK) - (b.value === BLANK) || a.value.localeCompare(b.value, undefined, { numeric: true, sensitivity: "base" }));
};

/** Text for a filter chip, e.g. "Status: In Progress, On Hold". */
export const describeFilter = (col, f) => {
    if (!isFilterActive(f)) return "";
    switch (col.filter) {
        case "values": return f.values.length <= 2 ? f.values.join(", ") : `${f.values.slice(0, 2).join(", ")} +${f.values.length - 2}`;
        case "date": {
            const p = DATE_PRESETS.find((x) => x.id === f.preset);
            if (p) return p.label;
            return [f.from && `from ${f.from}`, f.to && `to ${f.to}`].filter(Boolean).join(" ");
        }
        case "number": return [f.min !== "" && f.min != null && `≥ ${f.min}`, f.max !== "" && f.max != null && `≤ ${f.max}`].filter(Boolean).join(" ");
        default: return `“${f.q}”`;
    }
};

// ─── Sorting ───────────────────────────────────────────────────────────────────
const sortValue = (col, t) => {
    if (col.sortValue) return col.sortValue(t);
    const v = col.get(t);
    if (v instanceof Date) return v.getTime();
    if (Array.isArray(v)) return v.join(", ").toLowerCase() || null;
    if (typeof v === "string") return v.toLowerCase() || null;
    return v;
};

/** Multi-key comparator; empty values always sort last. */
export const compareTasks = (sorts) => (a, b) => {
    for (const s of sorts || []) {
        const col = COLUMN_BY_ID[s.id];
        if (!col) continue;
        const va = sortValue(col, a), vb = sortValue(col, b);
        const ea = va === null || va === undefined, eb = vb === null || vb === undefined;
        if (ea && eb) continue;
        if (ea) return 1;
        if (eb) return -1;
        let c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), undefined, { numeric: true });
        if (c !== 0) return s.dir === "desc" ? -c : c;
    }
    return 0;
};

/** Click: asc → desc → off. Shift-click adds / cycles a secondary key. */
export const nextSorts = (sorts, id, additive) => {
    const cur = (sorts || []).find((s) => s.id === id);
    const nextDir = !cur ? "asc" : cur.dir === "asc" ? "desc" : null;
    if (!additive) return nextDir ? [{ id, dir: nextDir }] : [];
    const others = (sorts || []).filter((s) => s.id !== id);
    return nextDir ? (cur ? (sorts || []).map((s) => (s.id === id ? { id, dir: nextDir } : s)) : [...others, { id, dir: nextDir }]) : others;
};

// ─── Hours per day ─────────────────────────────────────────────────────────────
export const empKeyOf = (emp, idx) => String(emp?._id || `idx${idx}`);

/**
 * taskId → { byEmp: Map(empKey → Map(day → {h, qc})), total: Map(day → {h, qc}) }.
 * Same rules as before: an employee's workLogs plus actualHourLogs booked by that employee;
 * an unassigned task uses all its actualHourLogs.
 */
export const buildHoursIndex = (tasks) => {
    const index = new Map();
    const add = (m, k, h, qc) => { const c = m.get(k) || { h: 0, qc: 0 }; c.h += h; c.qc += qc; m.set(k, c); };
    tasks.forEach((task) => {
        const byEmp = new Map(), total = new Map();
        const emps = task.employee || [];
        const actual = Array.isArray(task.actualHourLogs) ? task.actualHourLogs : [];
        emps.forEach((emp, idx) => {
            const m = new Map();
            (Array.isArray(emp?.workLogs) ? emp.workLogs : []).forEach((log) => {
                const d = toDate(log?.date);
                if (!d) return;
                const h = parseFloat(log.hours) || 0, qc = parseFloat(log.qcHours) || 0;
                if (!h && !qc) return;
                add(m, dayKey(d), h, qc); add(total, dayKey(d), h, qc);
            });
            actual.forEach((log) => {
                const d = toDate(log?.date);
                if (!d) return;
                const mine = String(log.loggedBy) === String(emp?._id) || (log.loggedByName && log.loggedByName === emp?.name);
                const h = parseFloat(log.hours) || 0;
                if (!mine || !h) return;
                add(m, dayKey(d), h, 0); add(total, dayKey(d), h, 0);
            });
            byEmp.set(empKeyOf(emp, idx), m);
        });
        if (!emps.length) {
            actual.forEach((log) => {
                const d = toDate(log?.date);
                const h = parseFloat(log?.hours) || 0;
                if (d && h) add(total, dayKey(d), h, 0);
            });
        }
        index.set(String(task._id), { byEmp, total });
    });
    return index;
};
export const round1 = (n) => Math.round((n || 0) * 10) / 10;

// ─── Rows (tree) ───────────────────────────────────────────────────────────────
export const isExpanded = (prefs, taskId) => {
    const toggled = new Set(prefs?.toggled || []);
    return Boolean(prefs?.expandAll) !== toggled.has(String(taskId));
};

/**
 * Sections (one per client when grouped) with flat rows: a task line, then — when expanded —
 * one line per person. Totals don't depend on what's expanded.
 */
export const buildSections = (tasks, { groupByClient, prefs, now = new Date() }) => {
    const collapsed = new Set(prefs?.collapsedClients || []);
    const groups = new Map();
    tasks.forEach((t) => {
        const name = groupByClient ? clientOf(t) || "Other Projects" : "";
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(t);
    });
    const names = [...groups.keys()];
    if (groupByClient) names.sort((a, b) => a.localeCompare(b));
    return names.map((name) => {
        const list = groups.get(name);
        const rows = [];
        const isCollapsed = groupByClient && collapsed.has(name);
        if (!isCollapsed) {
            list.forEach((task) => {
                const id = String(task._id);
                const emps = task.employee || [];
                const open = emps.length > 0 && isExpanded(prefs, id);
                rows.push({ kind: "task", key: `t_${id}`, task, expanded: open });
                if (open) emps.forEach((emp, idx) => rows.push({ kind: "person", key: `p_${id}_${empKeyOf(emp, idx)}`, task, emp, empKey: empKeyOf(emp, idx), last: idx === emps.length - 1 }));
            });
        }
        const today = startOfDay(now);
        return {
            clientName: groupByClient ? name : null,
            collapsed: isCollapsed,
            taskCount: list.length,
            hours: round1(list.reduce((s, t) => s + taskHours(t), 0)),
            overdue: list.filter((t) => isOpenTask(t) && effectiveDue(t) && startOfDay(effectiveDue(t)) < today).length,
            tasks: list,
            rows,
        };
    });
};

/** Stable accent colour per client name. */
const ACCENTS = ["#6366F1", "#0EA5E9", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#14B8A6", "#EC4899", "#84CC16", "#F97316"];
export const clientAccent = (name) => {
    let h = 0;
    for (const ch of String(name || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return ACCENTS[h % ACCENTS.length];
};

// ─── Weekends ──────────────────────────────────────────────────────────────────
export const isWeekend = (d) => { const x = toDate(d); return !!x && (x.getDay() === 0 || x.getDay() === 6); };
/**
 * Which days to draw. mode "auto" (default) hides Sat/Sun unless someone booked hours that day;
 * "show" keeps them; "hide" always drops them. `totals` is aligned with `days`.
 * Returns indexes into `days` so callers can keep their totals aligned.
 */
export const visibleDayIndexes = (days, totals, mode = "auto") => days.reduce((out, d, i) => {
    if (!isWeekend(d) || mode === "show" || (mode !== "hide" && (totals?.[i] || 0) > 0)) out.push(i);
    return out;
}, []);

// ─── Employee colours ──────────────────────────────────────────────────────────
const EMP_PALETTE = ["#2563EB", "#059669", "#D97706", "#DC2626", "#7C3AED", "#0891B2", "#DB2777", "#65A30D", "#EA580C", "#4F46E5"];
const parseHex = (hex) => {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return null;
    let h = m[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
/** The employee's own colour, or a stable fallback from their id/name. */
export const empColor = (emp) => {
    if (parseHex(emp?.color)) return emp.color.trim().startsWith("#") ? emp.color.trim() : `#${emp.color.trim()}`;
    let h = 0;
    for (const ch of String(emp?._id || emp?.name || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return EMP_PALETTE[h % EMP_PALETTE.length];
};
/** Black or white text, whichever reads better on `hex` (WCAG relative luminance). */
export const textOn = (hex) => {
    const rgb = parseHex(hex);
    if (!rgb) return "#111827";
    const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return L > 0.179 ? "#111827" : "#FFFFFF";
};
/** Soft tint of a colour (alpha 0–1) as rgba(). */
export const softBg = (hex, alpha = 0.18) => {
    const rgb = parseHex(hex);
    return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})` : "transparent";
};
/** Hard-stop gradient so each person's share of a day's hours shows in their colour. */
export const splitGradient = (parts) => {
    const total = parts.reduce((s, p) => s + p.value, 0);
    if (!total) return undefined;
    if (parts.length === 1) return parts[0].color;
    let at = 0;
    const stops = parts.map((p) => {
        const from = at; at += (p.value / total) * 100;
        return `${p.color} ${from.toFixed(1)}% ${at.toFixed(1)}%`;
    });
    return `linear-gradient(90deg, ${stops.join(", ")})`;
};

// ─── Row tone ──────────────────────────────────────────────────────────────────
const HIGH_PRIORITIES = new Set(["high", "urgent", "critical"]);
/**
 * Row colour key. On Hold wins (a paused task isn't "overdue"), then red for an open task that is
 * high priority or past its due date, then yellow when it's due today, else white.
 */
export const ganttToneKey = (task, todayStart) => {
    if (!task) return "white";
    if (String(task.draftingStatus || "").toLowerCase() === "on hold") return "orange";
    const open = isOpenTask(task);
    const due = effectiveDue(task);
    const dueDay = due ? startOfDay(due).getTime() : null;
    const today = startOfDay(todayStart).getTime();
    if (open && (HIGH_PRIORITIES.has(String(task.priority || "").toLowerCase()) || (dueDay !== null && dueDay < today))) return "red";
    if (open && dueDay === today) return "yellow";
    return "white";
};

// ─── QuickBase ─────────────────────────────────────────────────────────────────
/**
 * Auto-added from QuickBase and not yet looked at: no Super user has opened it and nobody is assigned.
 * (`task.qb` is set by the backend QuickBase automation; absent on every other task.)
 */
export const isQbNew = (t) => !!t?.qb && t.qb.source === "auto" && !t.qb.seenAt && !(t.qb.cycle > 0) && !(t.employee || []).length;
/** Revision created automatically after "Corrections Required" in QuickBase, not yet opened by a Super user. */
export const isQbRevNew = (t) => !!t?.qb && t.qb.source === "auto" && !t.qb.seenAt && t.qb.cycle > 0;
/** Either kind of QuickBase highlight. */
export const isQbHighlight = (t) => isQbNew(t) || isQbRevNew(t);

// ─── Teams ─────────────────────────────────────────────────────────────────────
/** Team ids on a task (`teams` holds ids or populated objects). */
export const teamIdsOf = (t) => (Array.isArray(t?.teams) ? t.teams : [])
    .map((x) => String((x && typeof x === "object" ? x._id : x) || ""))
    .filter(Boolean);
export const NO_TEAM = "__none__";

// Team → leader names, filled from the teams list (the Teams page) so the "Team Leader" column follows the task's teams.
let TEAM_LEADERS = new Map();
const personLabel = (l) => (l && typeof l === "object" ? [l.firstName, l.lastName].filter(Boolean).join(" ") || l.name || "" : "");
export const setTeamLeaderIndex = (teams) => {
    TEAM_LEADERS = new Map((Array.isArray(teams) ? teams : []).map((t) => [String(t._id), (t.leaders || []).map(personLabel).filter(Boolean)]));
};
/** Leader names of every team on the task (unique, in team order). A populated task team carries its own leaders. */
export const teamLeadersOf = (t) => {
    const out = [];
    const add = (n) => { if (n && !out.includes(n)) out.push(n); };
    (Array.isArray(t?.teams) ? t.teams : []).forEach((x) => {
        const id = String((x && typeof x === "object" ? x._id : x) || "");
        const names = TEAM_LEADERS.get(id) || (x && typeof x === "object" && Array.isArray(x.leaders) ? x.leaders.map(personLabel).filter(Boolean) : []);
        names.forEach(add);
    });
    return out;
};
/** `selected` = team ids (NO_TEAM for tasks without a team); null/undefined = no filter. */
export const matchesTeams = (t, selected) => {
    if (!Array.isArray(selected)) return true;
    const ids = teamIdsOf(t);
    if (!ids.length) return selected.includes(NO_TEAM);
    return ids.some((id) => selected.includes(id));
};

// ─── Day cells ─────────────────────────────────────────────────────────────────
/**
 * How a day cell is painted: one person → the whole cell in their colour (contrast text);
 * several people → neutral (no colours); nothing booked → blank.
 */
export const dayCellPaint = (parts) => {
    const list = (parts || []).filter((p) => p && p.value > 0);
    if (!list.length) return { kind: "empty" };
    if (list.length === 1) return { kind: "single", bg: list[0].color, color: textOn(list[0].color) };
    return { kind: "multi", count: list.length };
};

/** Concatenates task lists, keeping the first copy of each _id (live data wins over fetched history). */
export const mergeTasksById = (...lists) => {
    const seen = new Set();
    const out = [];
    lists.forEach((list) => (list || []).forEach((t) => {
        const id = t?._id ? String(t._id) : null;
        if (id && seen.has(id)) return;
        if (id) seen.add(id);
        out.push(t);
    }));
    return out;
};
