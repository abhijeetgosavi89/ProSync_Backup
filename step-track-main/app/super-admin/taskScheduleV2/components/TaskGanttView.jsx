"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { canSeeClientEnd, filterDueHistory } from "@/app/utilities/dueDates";
import {
    addDays, addMonths, addWeeks, eachDayOfInterval, endOfDay, endOfMonth, endOfWeek, format,
    isToday, startOfDay, startOfMonth, startOfWeek, subDays, subMonths, subWeeks,
} from "date-fns";
import { toast } from "sonner";
import { useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import { GetCall } from "@/app/assets/apicall";
import { useEmployees } from "@/app/hooks/useEmployees";
import { useCompletedTasksForPeriod } from "@/app/hooks/useTaskData";
import { useTeams } from "@/hooks/useTeams";
import { defaultScheduleDepartments } from "@/app/utils/departmentSchedule";
import PersonAvatar, { PersonChip } from "@/app/components/people/PersonAvatar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { getISTStartOfToday } from "@/app/utilities/globalFunctions";
import useUiPrefs from "@/app/hooks/useUiPrefs";
import ColumnMenu from "./gantt/ColumnMenu";
import {
    COLUMN_BY_ID, DEFAULT_HIDDEN, DEFAULT_PINNED, GANTT_PREF_DEFAULTS,
    applyFilters, buildHoursIndex, buildSections, clientOf, colWidth, compareTasks,
    coordinator1Of, coordinator2Of, coordinatorSlotInfo, coordinatorsOf, dayCellPaint, dayKey, describeFilter, effectiveDue, empColor, empKeyOf, ganttToneKey, hasPersonFilter,
    isFilterActive, isOpenTask, isTaskIT, isTaskManagement, isTaskTraining, isWeekend, leadTimeDays, matchesTeams, materialsOf, mergeTasksById,
    moveColumn, nextSorts, setTeamLeaderIndex, teamLeadersOf, normalizeOrder, NO_TEAM, orderTypesOf, originalDue, personMatches, qbNoOf, roleAbbr, round1,
    taskHours, teamIdsOf, toDate, typeLabel, visibleDayIndexes,
    isQbNew, isQbRevNew, isQbHighlight,
} from "./gantt/ganttTable";
import {
    AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Bookmark, Building2, Calendar, Check, CalendarDays, CalendarRange, ChevronDown,
    ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, Clock, Download, Eye, EyeOff, GripVertical, Keyboard,
    Loader2, Maximize2, Minimize2, Pencil, Pin, RotateCcw, Search, SlidersHorizontal, Tag, Trash2, Users, X, MoreVertical, History, Copy, PanelRightOpen,
} from "lucide-react";

// ─── Layout constants ──────────────────────────────────────────────────────────
const TREE_W = 84;                                   // fixed first column: expand + edit + more actions
const DAY_W = { month: 46, week: 100, day: 140 };     // unchanged from the previous Gantt
const ROW_H = { compact: 36, comfortable: 42 };
const CLIENT_ROW_H = 34;
const CLIENT_GAP_H = 10;   // blank row between clients
const MAX_TOGGLED = 400;
// Report-style grid (same look as the Daily Scheduling Report).
const HEAD = "bg-slate-800 text-white border-slate-700";
const GRID = "border-slate-200 dark:border-gray-700";
const WEEKEND_STRIPES = "bg-[repeating-linear-gradient(135deg,rgba(100,116,139,0.10)_0_4px,transparent_4px_9px)]";
const LEFT_COLS = new Set(["project", "client"]);
const NO_DEPT = "No department";   // unassigned tasks / people without a department
const lc = (v) => String(v || "").trim().toLowerCase();

// Row colours (professional, low-saturation). Same rules everywhere in the Gantt (see ganttToneKey):
//   orange — On Hold (wins: a paused task isn't "overdue")
//   red    — open task with High / Urgent priority, or overdue
//   yellow — due today
//   white  — everything else (Not Started, In Progress, …)
// Frozen cells must be OPAQUE so the timeline doesn't show through while scrolling.
export const GANTT_TONES = {
    red: { label: "High priority / Overdue", tip: "Open task that is High/Urgent priority or past its due date", cell: "bg-[#FEF2F2] dark:bg-[#3a1f22]", text: "text-red-700 dark:text-red-300", edge: "shadow-[inset_4px_0_0_#DC2626]", dot: "bg-[#DC2626]" },
    orange: { label: "On hold", tip: "Task is On Hold (takes priority over the other colours)", cell: "bg-[#FFEDD5] dark:bg-[#3d2612]", text: "text-orange-900 dark:text-orange-200", edge: "shadow-[inset_4px_0_0_#EA580C]", dot: "bg-[#EA580C]" },
    yellow: { label: "Due today", tip: "Open task due today", cell: "bg-[#FEF9C3] dark:bg-[#36321a]", text: "text-gray-900 dark:text-gray-100", edge: "shadow-[inset_4px_0_0_#CA8A04]", dot: "bg-[#CA8A04]" },
    white: { label: "Not started / In progress", tip: "Everything else", cell: "bg-white dark:bg-gray-900", text: "text-gray-900 dark:text-gray-100", edge: "", dot: "bg-white border border-gray-400" },
};
export const ganttTone = ganttToneKey;

const TEXT = "text-gray-900 dark:text-gray-100";
// The Client End Date is for Super users only; rows read this to decide whether to mention it.
const ClientEndCtx = createContext(false);
const fmtDay = (d) => (d ? format(d, "MM/dd/yyyy") : "");
const fmtFull = (d) => (d ? format(d, "MM/dd/yyyy") : "");

const TaskGanttView = ({
    tasks = [],
    onEdit,
    onRowClick,
    clientFilter = "all",
    groupByClient = true,
    onGroupByClientChange,
    completedMode = false,   // false = live only, true = completed, "both"
    // Row actions — same access rules as the list view (TaskDataTable)
    onDelete,
    onQuickClone,
    onViewHistory,
    permissions,
    canEditCompleted = false,
}) => {
    // Handlers read from a ref so the rows (React.memo) don't all re-render when a parent passes new arrow functions.
    const handlersRef = useRef({});
    handlersRef.current = { onEdit, onDelete, onQuickClone, onViewHistory, onOpen: onRowClick };
    const canEditAll = permissions ? !!permissions.canEdit : true;
    const canDeleteAll = !!permissions?.canDelete;
    const rowActions = useMemo(() => ({
        onDelete: onDelete ? (t) => handlersRef.current.onDelete?.(t) : null,
        onQuickClone: onQuickClone ? (t) => handlersRef.current.onQuickClone?.(t) : null,
        onViewHistory: onViewHistory ? (t) => handlersRef.current.onViewHistory?.(t) : null,
        onOpen: onRowClick ? (t) => handlersRef.current.onOpen?.(t) : null,
        canEdit: canEditAll,
        canDelete: canDeleteAll,
        canEditCompleted,
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [!!onDelete, !!onQuickClone, !!onViewHistory, !!onRowClick, canEditAll, canDeleteAll, canEditCompleted]);
    // ─── Per-user layout (saved on the account) ────────────────────────────────
    const [prefs, setPrefs, { reset: resetPrefs, setAll: setAllPrefs, loaded: loadedPrefs }] = useUiPrefs("taskGantt", GANTT_PREF_DEFAULTS);
    const period = ["day", "week", "month"].includes(prefs.period) ? prefs.period : "week";
    const density = prefs.density === "comfortable" ? "comfortable" : "compact";
    const rowH = ROW_H[density];
    const dayW = DAY_W[period];
    const weekendMode = ["auto", "show", "hide"].includes(prefs.weekends) ? prefs.weekends : "auto";

    // Dates depend on the browser's clock/time zone, so the grid only renders after mount
    // (avoids a server/client hydration mismatch).
    const [mounted, setMounted] = useState(() => Boolean(globalThis.__GANTT_FORCE_MOUNT__));
    useEffect(() => { setMounted(true); }, []);

    // One-time migration of the old browser-only column settings.
    useEffect(() => {
        try {
            const old = localStorage.getItem("prosync_gantt_columns_v1");
            if (!old) return;
            const v = JSON.parse(old) || {};
            const hidden = new Set(DEFAULT_HIDDEN);
            if (v.coordinators === false) hidden.add("coordinator");
            if (v.timeline === false) { hidden.add("assignedDate"); hidden.add("dueDate"); }
            ["type", "priority", "status", "orderType", "hours", "employee"].forEach((k) => { if (v[k] === false) hidden.add(k); });
            if (v.project === false) hidden.add("project");
            if (hidden.size > DEFAULT_HIDDEN.length) setPrefs({ hidden: [...hidden] });
            localStorage.removeItem("prosync_gantt_columns_v1");
        } catch { /* ignore */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const isSuperUser = canSeeClientEnd(useSelector((st) => st?.user?.user));
    const order = useMemo(() => normalizeOrder(prefs.order).filter((id) => id !== "clientDueDate" || isSuperUser), [prefs.order, isSuperUser]);
    const hidden = useMemo(() => new Set(prefs.hidden || []), [prefs.hidden]);
    // New optional columns are hidden once for users with a saved layout (they can switch them on in Columns)
    useEffect(() => {
        if (!loadedPrefs) return;
        const seen = prefs.seenCols || [];
        const fresh = ["coordinator2", "clientDueDate"].filter((id) => !seen.includes(id));
        if (!fresh.length) return;
        setPrefs((p) => ({ ...p, hidden: [...new Set([...(p.hidden || []), ...fresh])], seenCols: [...new Set([...(p.seenCols || []), ...fresh])] }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadedPrefs, prefs.seenCols]);
    const visibleIds = useMemo(() => order.filter((id) => !hidden.has(id)), [order, hidden]);
    const pinnedCount = Math.max(0, Math.min(Number.isFinite(prefs.pinned) ? prefs.pinned : DEFAULT_PINNED, visibleIds.length));

    // Live width while dragging a resize handle (committed to prefs on release).
    const [liveWidth, setLiveWidth] = useState(null);
    const widthOf = useCallback((id) => (liveWidth?.id === id ? liveWidth.w : colWidth(prefs, id)), [liveWidth, prefs]);

    const layout = useMemo(() => {
        let left = TREE_W;
        const cols = visibleIds.map((id, i) => {
            const w = widthOf(id);
            const pinned = i < pinnedCount;
            const c = { col: COLUMN_BY_ID[id], id, w, pinned, left: pinned ? left : undefined, lastPinned: pinned && i === pinnedCount - 1 };
            if (pinned) left += w;
            return c;
        });
        return { cols, frozenWidth: left, colsWidth: cols.reduce((s, c) => s + c.w, 0) };
    }, [visibleIds, pinnedCount, widthOf]);

    // ─── Filters / sorts (sorts always saved; filters saved unless switched off) ──
    const [sessionFilters, setSessionFilters] = useState({});
    const rememberFilters = prefs.rememberFilters !== false;
    const wrapHeaders = prefs.wrapHeaders !== false;
    const filters = rememberFilters ? prefs.filters || {} : sessionFilters;
    const sorts = Array.isArray(prefs.sorts) ? prefs.sorts.filter((s) => COLUMN_BY_ID[s.id]) : [];
    const setFilter = useCallback((id, f) => {
        const apply = (prev) => { const next = { ...(prev || {}) }; if (f && isFilterActive(f)) next[id] = f; else delete next[id]; return next; };
        if (rememberFilters) setPrefs((p) => ({ ...p, filters: apply(p.filters) }));
        else setSessionFilters(apply);
    }, [rememberFilters, setPrefs]);
    const clearFilters = () => { if (rememberFilters) setPrefs({ filters: {} }); else setSessionFilters({}); };

    // ─── Period navigation ─────────────────────────────────────────────────────
    const [currentDate, setCurrentDate] = useState(new Date());
    const dateRange = useMemo(() => {
        if (period === "day") { const s = startOfDay(currentDate); return { start: s, end: endOfDay(currentDate), days: [s] }; }
        if (period === "week") { const s = startOfWeek(currentDate, { weekStartsOn: 1 }); const e = endOfWeek(currentDate, { weekStartsOn: 1 }); return { start: s, end: e, days: eachDayOfInterval({ start: s, end: e }) }; }
        const s = startOfMonth(currentDate); const e = endOfMonth(currentDate);
        return { start: s, end: e, days: eachDayOfInterval({ start: s, end: e }) };
    }, [currentDate, period]);
    const navigate = (dir) => setCurrentDate((d) => (period === "day" ? (dir > 0 ? addDays(d, 1) : subDays(d, 1)) : period === "week" ? (dir > 0 ? addWeeks(d, 1) : subWeeks(d, 1)) : (dir > 0 ? addMonths(d, 1) : subMonths(d, 1))));
    const periodTitle = period === "day" ? format(currentDate, "EEE MM/dd/yyyy") : period === "week" ? `${format(dateRange.start, "MM/dd/yyyy")} – ${format(dateRange.end, "MM/dd/yyyy")}` : format(currentDate, "MMMM yyyy");

    // ─── Data ──────────────────────────────────────────────────────────────────
    const [searchQuery, setSearchQuery] = useState("");
    const searchRef = useRef(null);
    const todayIST = useMemo(() => getISTStartOfToday(), []);
    const now = useMemo(() => new Date(), []);

    // Completed / Both: the page of completed tasks the table holds only reaches back a few days,
    // so the Gantt loads every completed task worked on in its own period (indexed, cached per period).
    const periodKeys = useMemo(() => {
        const span = (s, e) => [dayKey(s), dayKey(e)];
        const shift = (dir) => {
            const d = period === "day" ? (dir > 0 ? addDays(currentDate, 1) : subDays(currentDate, 1)) : period === "week" ? (dir > 0 ? addWeeks(currentDate, 1) : subWeeks(currentDate, 1)) : (dir > 0 ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
            if (period === "day") return span(startOfDay(d), d);
            if (period === "week") return span(startOfWeek(d, { weekStartsOn: 1 }), endOfWeek(d, { weekStartsOn: 1 }));
            return span(startOfMonth(d), endOfMonth(d));
        };
        return { from: dayKey(dateRange.start), to: dayKey(dateRange.end), neighbours: [shift(-1), shift(1)] };
    }, [dateRange.start, dateRange.end, period, currentDate]);
    const periodQ = useCompletedTasksForPeriod({ from: periodKeys.from, to: periodKeys.to, neighbours: periodKeys.neighbours, enabled: !!completedMode && mounted });
    const periodCompleted = completedMode ? periodQ.data : null;

    const flatTasks = useMemo(() => {
        const given = Array.isArray(tasks) ? tasks.flatMap((t) => (t?.tasks ? t.tasks : t)).filter(Boolean) : [];
        return periodCompleted?.length ? mergeTasksById(given, periodCompleted) : given;
    }, [tasks, periodCompleted]);

    // ─── Team filter (saved per user; null = all teams) ────────────────────────
    const { allTeams = [] } = useTeams(); // disabled teams included: old tasks keep their team
    setTeamLeaderIndex(allTeams); // lets the Team Leader column look leaders up by the task's teams
    const teamChoice = Array.isArray(prefs.teams) ? prefs.teams : null;
    const [qbNewOnly, setQbNewOnly] = useState(false);
    const teamOptions = useMemo(() => {
        const counts = new Map();
        const names = new Map((Array.isArray(allTeams) ? allTeams : []).map((t) => [String(t._id), (t.name || "Team") + (t.isActive === false ? " (disabled)" : "")]));
        flatTasks.forEach((t) => {
            const ids = teamIdsOf(t);
            (ids.length ? ids : [NO_TEAM]).forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
            (Array.isArray(t.teams) ? t.teams : []).forEach((x) => { if (x && typeof x === "object" && x._id && !names.has(String(x._id))) names.set(String(x._id), x.name || "Team"); });
        });
        counts.forEach((_, id) => { if (id !== NO_TEAM && !names.has(id)) names.set(id, "Other team"); });
        const list = [...names].map(([id, name]) => ({ id, name, count: counts.get(id) || 0 })).sort((a, b) => a.name.localeCompare(b.name));
        return [...list, { id: NO_TEAM, name: "No team", count: counts.get(NO_TEAM) || 0 }];
    }, [allTeams, flatTasks]);

    // ─── Department filter ─────────────────────────────────────────────────────
    // A task belongs to the departments of the people assigned to it. Default = the departments
    // switched on in Settings → Departments (Design Team unless changed); each user can change it.
    const token = useSelector((st) => st?.user?.user?.token);
    const { data: directory = [], isFetched: dirFetched } = useEmployees({ includeArchived: true });
    const { data: departments = [], isFetched: deptFetched } = useQuery({
        queryKey: ["departments", "active"],
        queryFn: async () => {
            const r = await GetCall("department", "", token);
            return Array.isArray(r?.data?.departments) ? r.data.departments : [];
        },
        enabled: !!token,
        staleTime: 10 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
    });
    const deptReady = !token || (dirFetched && deptFetched);
    const empDept = useMemo(() => {
        const m = new Map();
        (Array.isArray(directory) ? directory : []).forEach((u) => {
            const d = String(u?.department || "").trim();
            if (!d) return;
            if (u._id) m.set(String(u._id), d);
            const nm = lc(u.name || `${u.firstName || ""} ${u.lastName || ""}`);
            if (nm) m.set(`n:${nm}`, d);
        });
        return m;
    }, [directory]);
    const deptsOfTask = useCallback((t) => {
        const set = new Set();
        (t?.employee || []).forEach((e) => set.add(empDept.get(String(e?._id)) || empDept.get(`n:${lc(e?.name)}`) || NO_DEPT));
        if (!set.size) set.add(NO_DEPT);
        return set;
    }, [empDept]);
    const deptDefault = useMemo(() => [...defaultScheduleDepartments(departments), NO_DEPT], [departments]);
    const deptChoice = Array.isArray(prefs.departments) ? prefs.departments : null;
    const selectedDepts = deptChoice || deptDefault;
    const deptFilterOn = deptReady && departments.length > 0;
    const deptOptions = useMemo(() => {
        const counts = new Map();
        flatTasks.forEach((t) => deptsOfTask(t).forEach((d) => counts.set(lc(d), (counts.get(lc(d)) || 0) + 1)));
        const names = [...departments.map((d) => d.name)];
        empDept.forEach((d) => { if (!names.some((n) => lc(n) === lc(d))) names.push(d); });
        const uniq = [...new Map(names.map((n) => [lc(n), n])).values()].sort((a, b) => a.localeCompare(b));
        return [...uniq, NO_DEPT].map((name) => ({ name, count: counts.get(lc(name)) || 0 }));
    }, [departments, empDept, flatTasks, deptsOfTask]);

    // Client dropdown (parent) + quick search — the same rules as before.
    const baseTasks = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const sel = new Set(selectedDepts.map(lc));
        return flatTasks.filter((task) => {
            if (deptFilterOn && ![...deptsOfTask(task)].some((d) => sel.has(lc(d)))) return false;
            if (teamChoice && !matchesTeams(task, teamChoice)) return false;
            if (qbNewOnly && !isQbHighlight(task)) return false;
            if (clientFilter && clientFilter !== "all") {
                const train = isTaskTraining(task), mgmt = isTaskManagement(task), it = isTaskIT(task);
                if (clientFilter === "TRAINING") { if (!train) return false; }
                else if (clientFilter === "MGMT") { if (!mgmt) return false; }
                else if (clientFilter === "IT") { if (!it) return false; }
                else {
                    if (train || mgmt || it) return false;
                    if (clientOf(task).toLowerCase() !== String(clientFilter).trim().toLowerCase()) return false;
                }
            }
            if (q) {
                const cleanQ = q.replace(/^@material\s*/i, "").trim() || q;
                const mats = materialsOf(task);
                const hay = [task.project?.projectName, task.taskName, task.category, task.itFor, task.project?.projectNumber, qbNoOf(task), clientOf(task), orderTypesOf(task).join(" "),
                    (task.employee || []).map((e) => e?.name).join(" "), coordinatorsOf(task).join(" "), mats.join(" "), mats.map((m) => `@material ${m}`).join(" ")].join(" ").toLowerCase();
                if (!hay.includes(q) && !hay.includes(cleanQ)) return false;
            }
            return true;
        });
    }, [flatTasks, clientFilter, searchQuery, selectedDepts, deptFilterOn, deptsOfTask, teamChoice, qbNewOnly]);
    const qbNewCount = useMemo(() => flatTasks.reduce((n, t) => n + (isQbHighlight(t) ? 1 : 0), 0), [flatTasks]);
    useEffect(() => { if (qbNewOnly && !qbNewCount) setQbNewOnly(false); }, [qbNewOnly, qbNewCount]);

    const filteredTasks = useMemo(() => {
        const list = applyFilters(baseTasks, filters, now);
        return sorts.length ? [...list].sort(compareTasks(sorts)) : list;
    }, [baseTasks, filters, sorts, now]);

    const optionTasksFor = useCallback((colId) => {
        const others = { ...filters };
        delete others[colId];
        return applyFilters(baseTasks, others, now);
    }, [baseTasks, filters, now]);

    const hoursIndex = useMemo(() => buildHoursIndex(flatTasks), [flatTasks]);
    const sections = useMemo(() => buildSections(filteredTasks, { groupByClient, prefs, now: todayIST }), [filteredTasks, groupByClient, prefs, todayIST]);
    const personFilterOn = hasPersonFilter(filters);

    const allDayKeys = useMemo(() => dateRange.days.map(dayKey), [dateRange.days]);
    const allTotals = useMemo(() => allDayKeys.map((k) => round1(filteredTasks.reduce((s, t) => {
        const c = hoursIndex.get(String(t._id))?.total.get(k);
        return s + (c ? c.h + c.qc : 0);
    }, 0))), [allDayKeys, filteredTasks, hoursIndex]);
    // Sat/Sun are skipped unless someone booked hours on them (or the user chose Show/Hide).
    const visIdx = useMemo(() => visibleDayIndexes(dateRange.days, allTotals, period === "day" ? "show" : weekendMode), [dateRange.days, allTotals, period, weekendMode]);
    const days = useMemo(() => visIdx.map((i) => dateRange.days[i]), [visIdx, dateRange.days]);
    const dayKeys = useMemo(() => visIdx.map((i) => allDayKeys[i]), [visIdx, allDayKeys]);
    const dailyTotals = useMemo(() => visIdx.map((i) => allTotals[i]), [visIdx, allTotals]);
    const hiddenWeekends = dateRange.days.length - days.length;
    const totalInView = round1(dailyTotals.reduce((a, b) => a + b, 0));
    const maxDaily = Math.max(1, ...dailyTotals);
    const bookedCount = useMemo(() => filteredTasks.filter((t) => {
        const tot = hoursIndex.get(String(t._id))?.total;
        return tot && dayKeys.some((k) => tot.has(k));
    }).length, [filteredTasks, hoursIndex, dayKeys]);
    const assignmentCount = useMemo(() => filteredTasks.reduce((s, t) => s + Math.max(1, (t.employee || []).length), 0), [filteredTasks]);

    // ─── Expand / collapse ─────────────────────────────────────────────────────
    const toggleTask = useCallback((taskId) => {
        setPrefs((p) => {
            const set = new Set(p.toggled || []);
            const id = String(taskId);
            if (set.has(id)) set.delete(id); else set.add(id);
            return { ...p, toggled: [...set].slice(-MAX_TOGGLED) };
        });
    }, [setPrefs]);
    const setAllExpanded = (expandAll) => setPrefs({ expandAll, toggled: [] });
    const toggleClient = (name) => setPrefs((p) => {
        const set = new Set(p.collapsedClients || []);
        if (set.has(name)) set.delete(name); else set.add(name);
        return { ...p, collapsedClients: [...set] };
    });

    // ─── Live update flash ─────────────────────────────────────────────────────
    const [flashId, setFlashId] = useState(null);
    useEffect(() => {
        let timer;
        const onLive = (e) => {
            const id = e.detail?.data?._id;
            if (id && e.detail?.eventType !== "task_deleted") {
                setFlashId(String(id));
                clearTimeout(timer);
                timer = setTimeout(() => setFlashId(null), 2200);
            }
        };
        window.addEventListener("task-live-update", onLive);
        return () => { window.removeEventListener("task-live-update", onLive); clearTimeout(timer); };
    }, []);

    // ─── Column drag-and-drop reorder ──────────────────────────────────────────
    const [dragId, setDragId] = useState(null);
    const [dropHint, setDropHint] = useState(null); // { id, side: 'before'|'after' }
    const justDragged = useRef(false);
    const commitMove = useCallback((id, beforeId) => {
        if (!id || id === beforeId) return;
        setPrefs((p) => ({ ...p, order: moveColumn(normalizeOrder(p.order), id, beforeId) }));
    }, [setPrefs]);
    const dropOn = (targetId, side) => {
        if (!dragId || dragId === targetId) return;
        const vis = visibleIds;
        const beforeId = side === "before" ? targetId : vis[vis.indexOf(targetId) + 1] || null;
        // Map "before a visible column" onto the full order (hidden columns keep their slots).
        commitMove(dragId, beforeId);
    };
    const moveByKeyboard = (id, dir) => {
        const i = visibleIds.indexOf(id);
        const j = i + dir;
        if (j < 0 || j >= visibleIds.length) return;
        commitMove(id, dir < 0 ? visibleIds[j] : visibleIds[j + 1] || null);
    };

    // ─── Column resize ─────────────────────────────────────────────────────────
    const startResize = (e, id) => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX, startW = widthOf(id);
        const c = COLUMN_BY_ID[id];
        let w = startW;
        const move = (ev) => { w = Math.min(c.max, Math.max(c.min, startW + ev.clientX - startX)); setLiveWidth({ id, w }); };
        const up = () => {
            window.removeEventListener("mousemove", move);
            window.removeEventListener("mouseup", up);
            document.body.style.cursor = "";
            setLiveWidth(null);
            setPrefs((p) => ({ ...p, widths: { ...(p.widths || {}), [id]: Math.round(w) } }));
            justDragged.current = true;
            setTimeout(() => { justDragged.current = false; }, 50);
        };
        document.body.style.cursor = "col-resize";
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
    };
    const resetWidth = (id) => setPrefs((p) => { const w = { ...(p.widths || {}) }; delete w[id]; return { ...p, widths: w }; });

    // ─── Layout actions ────────────────────────────────────────────────────────
    const resetLayout = () => {
        const before = { ...prefs };
        resetPrefs({ period: prefs.period, density: prefs.density, views: prefs.views || [] });
        setSessionFilters({});
        toast.success("Gantt layout reset to default", { action: { label: "Undo", onClick: () => setAllPrefs(before) }, duration: 5000 });
    };
    const hideColumn = (id) => setPrefs((p) => ({ ...p, hidden: [...new Set([...(p.hidden || []), id])] }));
    const toggleHidden = (id) => setPrefs((p) => {
        const set = new Set(p.hidden || []);
        if (set.has(id)) set.delete(id); else set.add(id);
        return { ...p, hidden: [...set] };
    });
    const pinUpTo = (id) => {
        const i = visibleIds.indexOf(id);
        setPrefs({ pinned: i + 1 === pinnedCount ? i : i + 1 });
    };
    const setSortFor = (id, dir) => setPrefs({ sorts: dir ? [{ id, dir }] : sorts.filter((s) => s.id !== id) });

    // ─── Keyboard navigation ───────────────────────────────────────────────────
    const [selectedKey, setSelectedKey] = useState(null);
    const flatRows = useMemo(() => sections.flatMap((s) => s.rows), [sections]);
    const onGridKeyDown = (e) => {
        if (e.target !== e.currentTarget && !e.target.closest?.("[data-rowkey]")) return;
        const i = flatRows.findIndex((r) => r.key === selectedKey);
        const row = flatRows[i];
        const select = (r) => {
            if (!r) return;
            setSelectedKey(r.key);
            requestAnimationFrame(() => document.querySelector(`[data-rowkey="${r.key}"]`)?.scrollIntoView({ block: "nearest" }));
        };
        if (e.key === "ArrowDown") { e.preventDefault(); select(flatRows[Math.min(flatRows.length - 1, i + 1)] || flatRows[0]); }
        else if (e.key === "ArrowUp") { e.preventDefault(); select(flatRows[Math.max(0, i - 1)] || flatRows[0]); }
        else if (row && e.key === "ArrowRight" && row.kind === "task" && !row.expanded && (row.task.employee || []).length) { e.preventDefault(); toggleTask(row.task._id); }
        else if (row && e.key === "ArrowLeft") {
            e.preventDefault();
            if (row.kind === "task" && row.expanded) toggleTask(row.task._id);
            else if (row.kind === "person") select(flatRows.find((r) => r.kind === "task" && r.task._id === row.task._id));
        }
        else if (row && e.key === "Enter") { e.preventDefault(); onRowClick?.(row.task); }
        else if (row && (e.key === "e" || e.key === "E") && !e.ctrlKey && !e.metaKey) { e.preventDefault(); onEdit?.(row.task); }
    };

    // Ctrl/⌘+K focuses the search box.
    useEffect(() => {
        const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); searchRef.current?.focus(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    // Frozen-column shadow only while scrolled sideways; sticky client bar sits under the header.
    const scrollRef = useRef(null);
    const [scrolledX, setScrolledX] = useState(false);
    const theadRef = useRef(null);
    const [theadH, setTheadH] = useState(44);
    useEffect(() => {
        if (!theadRef.current) return;
        const ro = new ResizeObserver(() => { const h = theadRef.current?.getBoundingClientRect().height; if (h) setTheadH(Math.round(h)); });
        ro.observe(theadRef.current);
        return () => ro.disconnect();
    }, []);

    // ─── Saved views ───────────────────────────────────────────────────────────
    const views = Array.isArray(prefs.views) ? prefs.views : [];
    const saveView = (name) => {
        const n = name.trim();
        if (!n) return;
        const v = { name: n.slice(0, 40), filters, sorts, period, groupByClient, departments: deptChoice, teams: teamChoice };
        setPrefs((p) => ({ ...p, views: [...(p.views || []).filter((x) => x.name !== v.name), v].slice(-12) }));
        toast.success(`View “${v.name}” saved`);
    };
    const applyView = (v) => {
        setPrefs((p) => ({ ...p, sorts: v.sorts || [], period: v.period || p.period, ...("departments" in v ? { departments: v.departments } : {}), ...("teams" in v ? { teams: v.teams } : {}), ...(rememberFilters ? { filters: v.filters || {} } : {}) }));
        if (!rememberFilters) setSessionFilters(v.filters || {});
        if (typeof v.groupByClient === "boolean" && v.groupByClient !== groupByClient) onGroupByClientChange?.(v.groupByClient);
    };
    const deleteView = (name) => setPrefs((p) => ({ ...p, views: (p.views || []).filter((x) => x.name !== name) }));

    // ─── Excel export (current columns, filters and sort) ─────────────────────
    const exportExcel = async () => {
        try {
            const [{ default: ExcelJS }, { saveAs }] = await Promise.all([import("exceljs"), import("file-saver")]);
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet("Task Schedule");
            const cols = layout.cols.map((c) => c.col);
            ws.columns = [...(groupByClient ? [{ header: "Client", key: "_client", width: 18 }] : []), ...cols.map((c) => ({ header: c.label, key: c.id, width: Math.max(10, Math.round(c.width / 7)) }))];
            filteredTasks.forEach((t) => {
                const row = groupByClient ? { _client: clientOf(t) || "Other Projects" } : {};
                cols.forEach((c) => { row[c.id] = exportValue(c, t); });
                ws.addRow(row);
            });
            ws.getRow(1).font = { bold: true };
            ws.views = [{ state: "frozen", ySplit: 1 }];
            const people = wb.addWorksheet("People");
            people.columns = [
                { header: "Project No", key: "no", width: 16 }, { header: "Project", key: "name", width: 34 }, { header: "Client", key: "client", width: 18 },
                { header: "Employee", key: "emp", width: 24 }, { header: "Task Role", key: "role", width: 18 },
                ...days.map((d) => ({ header: format(d, "EEE dd MMM"), key: dayKey(d), width: 11 })),
            ];
            filteredTasks.forEach((t) => (t.employee || []).forEach((emp, idx) => {
                const m = hoursIndex.get(String(t._id))?.byEmp.get(emp?._id ? String(emp._id) : `idx${idx}`);
                const r = { no: t.project?.projectNumber, name: t.project?.projectName, client: clientOf(t), emp: emp?.name, role: emp?.workType };
                days.forEach((d) => { const c = m?.get(dayKey(d)); if (c) r[dayKey(d)] = round1(c.h + c.qc); });
                people.addRow(r);
            }));
            people.getRow(1).font = { bold: true };
            const buf = await wb.xlsx.writeBuffer();
            saveAs(new Blob([buf]), `Task_Schedule_${format(dateRange.start, "yyyy-MM-dd")}_to_${format(dateRange.end, "yyyy-MM-dd")}.xlsx`);
        } catch (err) {
            console.error(err);
            toast.error("Could not export the schedule");
        }
    };

    // ─── Render helpers ────────────────────────────────────────────────────────
    const frozenEdge = (c) => c.lastPinned && scrolledX && "shadow-[6px_0_10px_-4px_rgba(0,0,0,0.18)]";
    const activeFilterIds = Object.keys(filters).filter((id) => COLUMN_BY_ID[id] && isFilterActive(filters[id]));
    const totalCols = 1 + layout.cols.length + days.length;
    const tableWidth = TREE_W + layout.colsWidth + dayW * days.length;

    if (!mounted || !deptReady) {
        return (
            <div className="w-full flex flex-col gap-1.5 flex-1 min-h-0 h-full overflow-hidden" aria-busy="true">
                <div className="h-11 rounded-xl bg-white dark:bg-gray-900 border border-border" />
                <div className="flex-1 min-h-[240px] rounded-xl border border-border overflow-hidden bg-white dark:bg-gray-900">
                    <div className="h-10 bg-slate-800" />
                    {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-9 border-b border-slate-100 dark:border-gray-800 animate-pulse bg-slate-50/60 dark:bg-gray-800/40" />)}
                </div>
            </div>
        );
    }

    return (
        <div className="w-full flex flex-col gap-1.5 flex-1 min-h-0 h-full overflow-hidden">
            {/* ═══ Toolbar ═══ */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl bg-white/85 dark:bg-gray-900/85 backdrop-blur-md border border-border/70 shadow-sm flex-shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center rounded-lg bg-muted/70 dark:bg-gray-800 p-0.5 border border-border/50">
                        <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="h-7 w-7" title="Previous">
                            <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <span className="text-xs font-bold px-2 min-w-[150px] text-center select-none tabular-nums">{periodTitle}</span>
                        <Button variant="ghost" size="icon" onClick={() => navigate(1)} className="h-7 w-7" title="Next">
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())} className="h-8 text-xs font-semibold px-3">Today</Button>
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700" title="Tasks with hours booked in this period">
                        <span className="w-1.5 h-1.5 rounded-full bg-gray-500" />
                        <span className={cn("text-[11px] tabular-nums", TEXT)}>{bookedCount} of {filteredTasks.length} booked</span>
                    </div>
                    {deptFilterOn && (
                        <DepartmentMenu
                            options={deptOptions}
                            selected={selectedDepts}
                            isDefault={!deptChoice}
                            defaults={deptDefault}
                            onChange={(list) => setPrefs({ departments: list })}
                            onReset={() => setPrefs({ departments: null })}
                        />
                    )}
                    <TeamMenu options={teamOptions} selected={teamChoice} onChange={(ids) => setPrefs({ teams: ids })} />
                    {qbNewCount > 0 && (
                        <button
                            type="button"
                            onClick={() => setQbNewOnly((v) => !v)}
                            aria-pressed={qbNewOnly}
                            title={qbNewOnly ? "Show all tasks" : "Show only new tasks and revisions added from QuickBase that nobody has opened yet"}
                            className={cn(
                                "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border text-[11px] font-bold transition-colors",
                                qbNewOnly ? "bg-blue-600 border-blue-600 text-white" : "bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:border-blue-800 dark:text-blue-300"
                            )}
                        >
                            <span className="relative flex h-2 w-2"><span className={cn("absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping", qbNewOnly ? "bg-white" : "bg-blue-500")} /><span className={cn("relative inline-flex h-2 w-2 rounded-full", qbNewOnly ? "bg-white" : "bg-blue-600")} /></span>
                            {qbNewCount} new from QuickBase
                            {qbNewOnly && <X className="w-3 h-3" />}
                        </button>
                    )}
                    {completedMode && periodQ.isFetching && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold text-blue-700 dark:text-blue-300" role="status">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading completed tasks for {period === "month" ? format(dateRange.start, "MMM yyyy") : periodTitle}…
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <input
                            ref={searchRef}
                            placeholder="Search project, employee, QB task no…"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 pl-8 pr-12 text-xs w-[210px] rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                        {searchQuery ? (
                            <button type="button" onClick={() => setSearchQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
                        ) : (
                            <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-semibold text-muted-foreground border border-border rounded px-1">Ctrl K</kbd>
                        )}
                    </div>

                    <div className="flex items-center gap-0.5 bg-muted/70 dark:bg-gray-800 p-0.5 rounded-lg border border-border/50">
                        {[["day", "Day", Clock], ["week", "Week", CalendarDays], ["month", "Month", Calendar]].map(([id, label, Icon]) => (
                            <button
                                key={id}
                                type="button"
                                onClick={() => setPrefs({ period: id })}
                                className={cn("h-7 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors",
                                    period === id ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm" : "text-muted-foreground hover:text-foreground")}
                            >
                                <Icon className="w-3.5 h-3.5" />{label}
                            </button>
                        ))}
                    </div>

                    {period !== "day" && (
                        <div className="flex items-center gap-0.5 bg-muted/70 dark:bg-gray-800 p-0.5 rounded-lg border border-border/50" role="group" aria-label="Weekends">
                            <span className="text-[11px] font-semibold text-muted-foreground px-1.5" title="Auto: Sat/Sun are hidden unless someone has hours booked on them">Sat/Sun</span>
                            {[["auto", "Auto", "Hide weekends unless hours are booked on them"], ["show", "Show", "Always show Saturday and Sunday"], ["hide", "Hide", "Never show Saturday and Sunday"]].map(([id, label, tip]) => (
                                <button
                                    key={id}
                                    type="button"
                                    title={tip}
                                    onClick={() => setPrefs({ weekends: id })}
                                    className={cn("h-7 px-2 rounded-md text-xs font-semibold transition-colors",
                                        weekendMode === id ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm" : "text-muted-foreground hover:text-foreground")}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}

                    <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs gap-1.5" onClick={() => setAllExpanded(!prefs.expandAll)} title={prefs.expandAll ? "Collapse all tasks to one line" : "Show every person on their own line"}>
                        {prefs.expandAll ? <ChevronsDownUp className="w-3.5 h-3.5" /> : <ChevronsUpDown className="w-3.5 h-3.5" />}
                        {prefs.expandAll ? "Collapse all" : "Expand all"}
                    </Button>

                    <ViewsMenu views={views} onSave={saveView} onApply={applyView} onDelete={deleteView} />

                    <ColumnsMenu
                        order={order}
                        hidden={hidden}
                        pinnedCount={pinnedCount}
                        visibleIds={visibleIds}
                        rememberFilters={rememberFilters}
                        onToggle={toggleHidden}
                        onMove={commitMove}
                        onShowAll={() => setPrefs({ hidden: [] })}
                        onReset={resetLayout}
                        onPinned={(n) => setPrefs({ pinned: n })}
                        onRememberFilters={(v) => { if (!v) setSessionFilters(prefs.filters || {}); setPrefs({ rememberFilters: v, ...(v ? { filters: sessionFilters } : {}) }); }}
                        photos={!!prefs.employeePhotos}
                        onPhotos={(v) => setPrefs({ employeePhotos: v })}
                        wrapHeaders={wrapHeaders}
                        onWrapHeaders={(v) => setPrefs({ wrapHeaders: v })}
                    />

                    <Button variant="ghost" size="icon" onClick={exportExcel} className="h-8 w-8" title="Export this view to Excel">
                        <Download className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setPrefs({ density: density === "compact" ? "comfortable" : "compact" })} className="h-8 w-8" title={density === "compact" ? "Comfortable rows" : "Compact rows"}>
                        {density === "compact" ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                    </Button>
                </div>
            </div>

            {/* ═══ Active sorts & filters ═══ */}
            {(activeFilterIds.length > 0 || sorts.length > 0) && (
                <div className="flex items-center gap-1.5 flex-wrap px-1 flex-shrink-0">
                    {sorts.map((s, i) => (
                        <Chip key={`s_${s.id}`} tone="blue" onRemove={() => setPrefs({ sorts: sorts.filter((x) => x.id !== s.id) })}>
                            {s.dir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                            {sorts.length > 1 && <span className="opacity-60">{i + 1}.</span>}
                            {COLUMN_BY_ID[s.id].label}
                        </Chip>
                    ))}
                    {activeFilterIds.map((id) => (
                        <Chip key={`f_${id}`} tone="indigo" onRemove={() => setFilter(id, null)}>
                            <span className="font-bold">{COLUMN_BY_ID[id].label}:</span> {describeFilter(COLUMN_BY_ID[id], filters[id])}
                        </Chip>
                    ))}
                    <button type="button" onClick={() => { clearFilters(); setPrefs({ sorts: [] }); }} className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline px-1">
                        Clear all
                    </button>
                    {sorts.length > 0 && <span className="text-[10px] text-muted-foreground">Tip: Shift-click a header to add a second sort</span>}
                </div>
            )}

            {/* ═══ Grid ═══ */}
            <div className="w-full border rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-border shadow-sm flex-1 min-h-0 flex flex-col">
                <div
                    ref={scrollRef}
                    className="w-full overflow-auto flex-1 min-h-0 relative focus:outline-none"
                    tabIndex={0}
                    onKeyDown={onGridKeyDown}
                    onScroll={(e) => { const x = e.currentTarget.scrollLeft > 0; if (x !== scrolledX) setScrolledX(x); }}
                    aria-label="Task schedule timeline"
                >
                    <ClientEndCtx.Provider value={isSuperUser}>
                    <table className="border-separate border-spacing-0 text-left table-fixed" style={{ width: tableWidth }}>
                        <colgroup>
                            <col style={{ width: TREE_W }} />
                            {layout.cols.map((c) => <col key={c.id} style={{ width: c.w }} />)}
                            {days.map((d) => <col key={dayKey(d)} style={{ width: dayW }} />)}
                        </colgroup>

                        <thead ref={theadRef}>
                            <tr>
                                <th className={cn("sticky top-0 left-0 z-40 h-10 px-1 border-b border-r text-center", HEAD)} style={{ width: TREE_W }}>
                                    <button
                                        type="button"
                                        onClick={() => setAllExpanded(!prefs.expandAll)}
                                        className="inline-flex items-center justify-center w-6 h-6 rounded hover:bg-white/15 text-slate-200"
                                        title={prefs.expandAll ? "Collapse all" : "Expand all"}
                                    >
                                        {prefs.expandAll ? <ChevronsDownUp className="w-3.5 h-3.5" /> : <ChevronsUpDown className="w-3.5 h-3.5" />}
                                    </button>
                                </th>

                                {layout.cols.map((c) => {
                                    const s = sorts.find((x) => x.id === c.id);
                                    const sortIdx = sorts.findIndex((x) => x.id === c.id);
                                    const hint = dropHint?.id === c.id ? dropHint.side : null;
                                    return (
                                        <th
                                            key={c.id}
                                            draggable
                                            tabIndex={0}
                                            aria-sort={s ? (s.dir === "asc" ? "ascending" : "descending") : "none"}
                                            onDragStart={(e) => { setDragId(c.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); }}
                                            onDragEnd={() => { setDragId(null); setDropHint(null); justDragged.current = true; setTimeout(() => { justDragged.current = false; }, 50); }}
                                            onDragOver={(e) => {
                                                if (!dragId || dragId === c.id) return;
                                                e.preventDefault();
                                                const r = e.currentTarget.getBoundingClientRect();
                                                const side = e.clientX < r.left + r.width / 2 ? "before" : "after";
                                                if (dropHint?.id !== c.id || dropHint?.side !== side) setDropHint({ id: c.id, side });
                                            }}
                                            onDragLeave={() => { if (dropHint?.id === c.id) setDropHint(null); }}
                                            onDrop={(e) => { e.preventDefault(); dropOn(c.id, hint || "before"); setDropHint(null); setDragId(null); }}
                                            onClick={(e) => { if (justDragged.current) return; setPrefs({ sorts: nextSorts(sorts, c.id, e.shiftKey) }); }}
                                            onKeyDown={(e) => {
                                                if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); moveByKeyboard(c.id, e.key === "ArrowLeft" ? -1 : 1); }
                                                else if (e.key === "Enter") { e.preventDefault(); setPrefs({ sorts: nextSorts(sorts, c.id, e.shiftKey) }); }
                                            }}
                                            style={{ left: c.left }}
                                            className={cn(
                                                "group/th sticky top-0 h-10 px-1.5 py-0.5 border-b border-r select-none cursor-pointer", HEAD,
                                                "hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400",
                                                c.pinned ? "z-40" : "z-30",
                                                frozenEdge(c),
                                                dragId === c.id && "opacity-40"
                                            )}
                                            title={`${c.col.label} — click to sort, drag to move, Alt+←/→ to move with keys`}
                                        >
                                            {hint && <span className={cn("absolute top-1 bottom-1 w-[3px] rounded-full bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.8)] z-10", hint === "before" ? "-left-[2px]" : "-right-[2px]")} />}
                                            <div className={cn("flex items-center gap-1 min-w-0", !LEFT_COLS.has(c.id) && "justify-center")}>
                                                <span
                                                    className={cn(
                                                        "font-bold",
                                                        wrapHeaders
                                                            ? cn("text-[11px] leading-[1.15] whitespace-normal break-words line-clamp-2", LEFT_COLS.has(c.id) ? "text-left" : "text-center")
                                                            : "text-[11.5px] truncate whitespace-nowrap",
                                                        s ? "text-sky-300" : "text-white"
                                                    )}
                                                >
                                                    {c.col.label}
                                                </span>
                                                {s && (
                                                    <span className="inline-flex items-center text-sky-300 shrink-0">
                                                        {s.dir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                                                        {sorts.length > 1 && <sup className="text-[8px] font-bold">{sortIdx + 1}</sup>}
                                                    </span>
                                                )}
                                                {isFilterActive(filters[c.id]) && <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" title="Filtered" />}
                                            </div>
                                            {/* Menu / sort hint float over the label on hover so the label keeps the full width */}
                                            <div className={cn(
                                                "absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 pl-3 bg-gradient-to-l from-slate-700 via-slate-700 to-transparent",
                                                "opacity-0 group-hover/th:opacity-100 focus-within:opacity-100 transition-opacity",
                                                isFilterActive(filters[c.id]) && "opacity-100 from-slate-800 via-slate-800"
                                            )}>
                                                {!s && <ArrowUpDown className="w-3 h-3 text-slate-400" />}
                                                <ColumnMenu
                                                    col={c.col}
                                                    getTasks={() => optionTasksFor(c.id)}
                                                    filter={filters[c.id]}
                                                    sortDir={sorts.length === 1 && s ? s.dir : null}
                                                    isPinned={c.pinned}
                                                    onSort={(dir) => setSortFor(c.id, dir)}
                                                    onFilter={(f) => setFilter(c.id, f)}
                                                    onPin={() => pinUpTo(c.id)}
                                                    onHide={() => hideColumn(c.id)}
                                                    onResetLayout={resetLayout}
                                                />
                                            </div>
                                            <span
                                                draggable={false}
                                                onMouseDown={(e) => startResize(e, c.id)}
                                                onClick={(e) => e.stopPropagation()}
                                                onDoubleClick={(e) => { e.stopPropagation(); resetWidth(c.id); }}
                                                className={cn(
                                                    "absolute right-0 top-0 h-full w-1.5 cursor-col-resize z-10 transition-colors",
                                                    liveWidth?.id === c.id && liveWidth.w <= c.col.min
                                                        ? "bg-amber-400/90"
                                                        : "hover:bg-sky-400/60 active:bg-sky-500"
                                                )}
                                                title={`Drag to resize (min ${c.col.min}px) · double-click to reset`}
                                            />
                                        </th>
                                    );
                                })}

                                {days.map((day, i) => {
                                    const today = isToday(day);
                                    const weekend = isWeekend(day);
                                    const prev = days[i - 1];
                                    const gap = prev && Math.round((day - prev) / 86400000) > 1; // skipped weekend before this day
                                    return (
                                        <th
                                            key={dayKey(day)}
                                            title={`${format(day, "EEEE, d MMMM yyyy")}${weekend ? " (weekend)" : ""}${gap ? " (weekend skipped before this day)" : ""}`}
                                            className={cn(
                                                "sticky top-0 z-30 h-10 p-0 text-center border-b border-r border-slate-700",
                                                today ? "bg-blue-600 text-white" : weekend ? "bg-slate-600 text-slate-200" : "bg-slate-800 text-white",
                                                gap && "shadow-[inset_2px_0_0_#94A3B8]"
                                            )}
                                        >
                                            <div className="flex flex-col items-center justify-center leading-none gap-[3px]">
                                                <span className="text-[11.5px] font-bold tabular-nums whitespace-nowrap">
                                                    {period === "month" ? format(day, "dd") : format(day, "dd-MMM")}
                                                </span>
                                                <span className={cn("text-[9px] font-medium uppercase tracking-wide", today ? "text-blue-100" : weekend ? "text-slate-300" : "text-slate-400")}>
                                                    {today ? "Today" : format(day, period === "month" ? "EEEEE" : "EEE")}
                                                </span>
                                            </div>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>

                        {filteredTasks.length === 0 ? (
                            <tbody>
                                <tr>
                                    <td colSpan={totalCols} className="py-16">
                                        <div className="sticky left-0 flex flex-col items-center justify-center gap-2 text-muted-foreground" style={{ width: scrollRef.current?.clientWidth || 800 }}>
                                            <CalendarRange className="w-10 h-10 opacity-40" />
                                            <p className="font-semibold text-sm text-foreground">No tasks match</p>
                                            {(activeFilterIds.length > 0 || searchQuery) ? (
                                                <button type="button" onClick={() => { clearFilters(); setSearchQuery(""); }} className="text-xs font-semibold text-blue-600 hover:underline">
                                                    Clear filters and search
                                                </button>
                                            ) : (
                                                <p className="text-xs">Try another period or client</p>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        ) : (
                            sections.map((section, sIdx) => (
                                <tbody key={section.clientName || `all_${sIdx}`}>
                                    {section.clientName && sIdx > 0 && (
                                        <tr aria-hidden="true"><td colSpan={totalCols} className="p-0 bg-white dark:bg-gray-900 border-0" style={{ height: CLIENT_GAP_H }} /></tr>
                                    )}
                                    {section.clientName && (
                                        <ClientBar
                                            section={section}
                                            colSpan={totalCols}
                                            top={theadH}
                                            viewportWidth={scrollRef.current?.clientWidth}
                                            onToggle={() => toggleClient(section.clientName)}
                                        />
                                    )}
                                    {section.rows.map((row) => (
                                        <GanttRow
                                            key={row.key}
                                            row={row}
                                            cols={layout.cols}
                                            days={days}
                                            dayKeys={dayKeys}
                                            rowH={rowH}
                                            todayIST={todayIST}
                                            hours={hoursIndex.get(String(row.task._id))}
                                            selected={selectedKey === row.key}
                                            flashing={flashId === String(row.task._id)}
                                            dimmed={personFilterOn && row.kind === "person" && !personMatches(row.emp, filters)}
                                            scrolledX={scrolledX}
                                            onSelect={() => setSelectedKey(row.key)}
                                            onToggle={() => toggleTask(row.task._id)}
                                            onEdit={onEdit}
                                            onOpen={onRowClick}
                                            actions={rowActions}
                                            photos={!!prefs.employeePhotos}
                                        />
                                    ))}
                                </tbody>
                            ))
                        )}

                        <tfoot>
                            <tr>
                                <td
                                    colSpan={1 + pinnedCount}
                                    className="sticky bottom-0 left-0 z-40 h-10 px-3 bg-slate-50 dark:bg-gray-800 border-t-2 border-t-slate-300 border-b-[3px] border-b-slate-700 border-double border-r border-r-slate-200 shadow-[0_-4px_8px_-4px_rgba(0,0,0,0.10)]"
                                >
                                    <div className="flex items-center justify-between gap-2 whitespace-nowrap overflow-hidden">
                                        <span className="flex items-center gap-1.5 font-extrabold text-[11px] uppercase tracking-wider text-slate-800 dark:text-slate-100">
                                            <Clock className="w-3.5 h-3.5 text-slate-500" /> Daily total (booked)
                                        </span>
                                        <span className={cn("text-[12px] font-bold tabular-nums", TEXT)}>{totalInView}h</span>
                                    </div>
                                </td>
                                {layout.cols.length - pinnedCount > 0 && (
                                    <td colSpan={layout.cols.length - pinnedCount} className="sticky bottom-0 z-30 bg-slate-50 dark:bg-gray-800 border-t-2 border-t-slate-300 border-b-[3px] border-b-slate-700 border-double border-r border-r-slate-200" />
                                )}
                                {days.map((day, i) => {
                                    const v = dailyTotals[i] || 0;
                                    return (
                                        <td key={dayKey(day)} className={cn("sticky bottom-0 z-30 h-10 p-0 text-center border-t-2 border-t-slate-300 border-b-[3px] border-b-slate-700 border-double border-r border-r-slate-200", isToday(day) ? "bg-blue-50 dark:bg-blue-950" : isWeekend(day) ? "bg-slate-100 dark:bg-gray-800" : "bg-slate-50 dark:bg-gray-800")}>
                                            <div className="relative h-full flex items-end justify-center">
                                                {v > 0 && <span className="absolute bottom-0 left-1 right-1 rounded-t bg-slate-300/45 dark:bg-gray-600/40" style={{ height: `${Math.max(8, Math.round((v / maxDaily) * 100))}%` }} />}
                                                <span className={cn("relative z-10 mb-2.5 text-[12px] tabular-nums", v > 0 ? "font-bold text-blue-700 dark:text-blue-300" : "text-gray-400")}>{v > 0 ? v : ""}</span>
                                            </div>
                                        </td>
                                    );
                                })}
                            </tr>
                        </tfoot>
                    </table>
                    </ClientEndCtx.Provider>
                </div>

                {/* Status bar + legend */}
                <GanttStatusBar
                    taskCount={filteredTasks.length}
                    assignmentCount={assignmentCount}
                    totalInView={totalInView}
                    hiddenWeekends={hiddenWeekends}
                    onShowWeekends={() => setPrefs({ weekends: "show" })}
                    open={prefs.legend !== false}
                    onToggle={() => setPrefs({ legend: prefs.legend === false })}
                    showClientEnd={isSuperUser}
                />
            </div>
        </div>
    );
};

export default TaskGanttView;

// ═══════════════════════════════════════════════════════════════════════════════
// Rows
// ═══════════════════════════════════════════════════════════════════════════════

function exportValue(col, t) {
    const v = col.get(t);
    if (v instanceof Date) return v;
    if (Array.isArray(v)) return v.join(", ");
    return v ?? "";
}

/** Client separator: faint grey band, dark bold CAPITAL client name (like the Daily Scheduling Report). */
function ClientBar({ section, colSpan, top, viewportWidth, onToggle }) {
    return (
        <tr>
            <td
                colSpan={colSpan}
                className="sticky z-[25] p-0 cursor-pointer select-none bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800/70 border-y border-slate-200 dark:border-gray-700 shadow-[inset_4px_0_0_#94A3B8] transition-colors"
                style={{ top, height: CLIENT_ROW_H }}
                onClick={onToggle}
                title={section.collapsed ? "Show this client's tasks" : "Hide this client's tasks"}
            >
                <div className="sticky left-0 flex items-center gap-2.5 h-full pl-4 pr-3 text-slate-800 dark:text-slate-100" style={{ width: viewportWidth ? Math.min(viewportWidth, 900) : 700 }}>
                    <ChevronDown className={cn("w-4 h-4 text-slate-500 transition-transform duration-200", section.collapsed && "-rotate-90")} />
                    <span className="text-[13px] font-extrabold uppercase tracking-wide truncate" title={section.clientName}>
                        {section.clientName}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        {section.taskCount} {section.taskCount === 1 ? "task" : "tasks"}
                        {section.hours > 0 && <> · {section.hours}h</>}
                        {section.overdue > 0 && <> · <span className="text-red-600 font-semibold">{section.overdue} overdue</span></>}
                    </span>
                </div>
            </td>
        </tr>
    );
}

const GanttRow = React.memo(function GanttRow({ row, cols, days, dayKeys, rowH, todayIST, hours, selected, flashing, dimmed, scrolledX, onSelect, onToggle, onEdit, onOpen, actions, photos = false }) {
    const { task, kind, emp } = row;
    const showClientEnd = useContext(ClientEndCtx);
    const done = isCompletedTask(task);
    const canEditThis = (actions?.canEdit ?? true) && (!done || actions?.canEditCompleted);
    const isPerson = kind === "person";
    const tone = GANTT_TONES[ganttTone(task, todayIST)];
    // One background per row (opaque, so frozen cells hide the timeline when scrolling sideways).
    const bg = flashing ? "bg-green-50 dark:bg-green-950" : tone.cell;
    const selectLine = selected && "shadow-[inset_0_1px_0_#2563EB,inset_0_-1px_0_#2563EB]";
    const emps = task.employee || [];
    const due = effectiveDue(task);
    const orig = originalDue(task);
    const revised = toDate(task.revisedDueDate);
    const dKey = due ? dayKey(due) : null;
    const oKey = showClientEnd && revised && orig ? dayKey(orig) : null;
    const dayMap = isPerson ? hours?.byEmp.get(row.empKey) : hours?.total;
    const dueLate = !!due && isOpenTask(task) && startOfDay(due) < todayIST;
    const dueTip = due ? `Due Date ${fmtFull(due)}${dueLate ? " — overdue" : ""}` : "";

    return (
        <tr
            data-rowkey={row.key}
            className={cn("group/row transition-opacity", dimmed && "opacity-45")}
            style={{ height: rowH }}
            onClick={onSelect}
            onDoubleClick={() => onOpen?.(task)}
        >
            {/* Tree / edit */}
            <td
                className={cn("sticky left-0 z-20 p-0 border-b border-r group-hover/row:brightness-[0.97]", GRID, bg, selected ? "shadow-[inset_4px_0_0_#2563EB]" : !isPerson && isQbNew(task) ? "shadow-[inset_4px_0_0_#3B82F6]" : !isPerson && isQbRevNew(task) ? "shadow-[inset_4px_0_0_#F59E0B]" : tone.edge)}
                style={{ width: TREE_W, height: rowH }}
            >
                <div className="flex items-center justify-center gap-0.5 h-full">
                    {isPerson ? (
                        <span className="text-gray-400 text-xs font-mono pl-3">{row.last ? "└" : "├"}</span>
                    ) : (
                        <>
                            <button
                                type="button"
                                disabled={!emps.length}
                                onClick={(e) => { e.stopPropagation(); onToggle(); }}
                                className={cn("w-6 h-6 inline-flex items-center justify-center rounded text-gray-600 hover:bg-black/5 dark:hover:bg-white/10", !emps.length && "opacity-20 cursor-default")}
                                title={row.expanded ? "Hide people" : `Show ${emps.length} ${emps.length === 1 ? "person" : "people"}`}
                                aria-expanded={row.expanded}
                            >
                                <ChevronRight className={cn("w-3.5 h-3.5 transition-transform duration-200", row.expanded && "rotate-90")} />
                            </button>
                            {canEditThis ? (
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); onEdit?.(task); }}
                                    className="w-6 h-6 inline-flex items-center justify-center rounded text-gray-600 hover:text-blue-700 hover:bg-black/5 dark:hover:bg-white/10"
                                    title={done ? "Edit completed task (E)" : "Edit task (E)"}
                                >
                                    <Pencil className="w-3.5 h-3.5" />
                                </button>
                            ) : <span className="w-6 h-6" aria-hidden />}
                            <RowActionsMenu task={task} done={done} actions={actions} />
                        </>
                    )}
                </div>
            </td>

            {cols.map((c) => (
                <td
                    key={c.id}
                    style={{ left: c.left, width: c.w, maxWidth: c.w, height: rowH }}
                    className={cn(
                        "px-2 py-0 border-b border-r whitespace-nowrap overflow-hidden text-ellipsis text-[12px] font-normal group-hover/row:brightness-[0.97]",
                        GRID,
                        tone.text,
                        bg,
                        c.pinned && "sticky z-20",
                        c.lastPinned && scrolledX && "shadow-[6px_0_10px_-4px_rgba(0,0,0,0.15)]",
                        selectLine,
                        !LEFT_COLS.has(c.id) && "text-center"
                    )}
                >
                    {isPerson ? <PersonCell id={c.id} emp={emp} hours={hours?.byEmp.get(row.empKey)} width={c.w} photos={photos} /> : <TaskCell id={c.id} task={task} onOpen={onOpen} width={c.w} photos={photos} />}
                </td>
            ))}

            {days.map((day, i) => {
                const k = dayKeys[i];
                const c = dayMap?.get(k);
                const total = c ? round1(c.h + c.qc) : 0;
                const today = isToday(day);
                const weekend = isWeekend(day);
                const isDue = !isPerson && k === dKey;
                const isOrigDue = !isPerson && oKey && k === oKey && oKey !== dKey;
                // One person → whole cell in their colour; several people → neutral box; nothing → blank.
                const parts = [];
                if (total > 0) {
                    if (isPerson) parts.push({ name: emp?.name, color: empColor(emp), value: total });
                    else emps.forEach((e, idx) => {
                        const m = hours?.byEmp.get(empKeyOf(e, idx))?.get(k);
                        const v = m ? round1(m.h + m.qc) : 0;
                        if (v > 0) parts.push({ name: e?.name, color: empColor(e), value: v });
                    });
                }
                // Task lines always show the combined hours in a neutral box (no colour, even with one person);
                // only the expanded person lines are filled with the employee's colour.
                const paint = total > 0
                    ? (isPerson && parts.length ? dayCellPaint(parts) : { kind: "multi", count: parts.length })
                    : { kind: "empty" };
                const filled = paint.kind === "single";
                const over = total > 9 && (isPerson || filled);
                const tip = [
                    total > 0 && `${format(day, "EEE d MMM")} · ${isPerson
                        ? `${emp?.name || "Employee"}: drafting ${round1(c.h)}h${c.qc ? ` · QC ${round1(c.qc)}h` : ""}`
                        : (parts.length ? parts.map((p) => `${p.name} ${p.value}h`).join(" · ") : `${total}h booked`)}${over ? " · over 9h" : ""}`,
                    isDue && dueTip,
                    isOrigDue && `Client End Date ${fmtFull(orig)} (the Due Date is the deadline)`,
                ].filter(Boolean).join("\n") || undefined;
                return (
                    <td
                        key={k}
                        className={cn(
                            // "isolate": the cell's own layers (X, outlines) stay inside it, so they never
                            // float over the frozen columns when the timeline is scrolled sideways
                            "relative isolate p-0 text-center border-b border-r",
                            GRID,
                            !filled && bg,
                            filled ? "hover:brightness-105" : "group-hover/row:brightness-[0.97]",
                            today && !filled && "shadow-[inset_1px_0_0_#93C5FD,inset_-1px_0_0_#93C5FD]",
                            selectLine
                        )}
                        style={filled ? { height: rowH, background: paint.bg, color: paint.color } : { height: rowH }}
                        title={tip}
                    >
                        {weekend && !filled && <span aria-hidden className={cn("absolute inset-0 pointer-events-none bg-slate-100/60 dark:bg-white/5", WEEKEND_STRIPES)} />}
                        {over && <span aria-hidden className="absolute inset-0 pointer-events-none shadow-[inset_0_0_0_2px_#DC2626]" />}
                        {total > 0 && (filled ? (
                            <span className="relative z-10 text-[13px] font-extrabold tabular-nums leading-none">{total}</span>
                        ) : (
                            <span className="relative z-10 inline-flex items-center justify-center gap-0.5 min-w-[34px] h-[22px] px-1.5 rounded-md bg-white dark:bg-gray-900 border border-slate-300 dark:border-gray-600 text-[12.5px] font-extrabold text-slate-900 dark:text-white tabular-nums shadow-sm">
                                {total}
                                {paint.count > 1 && <span className="text-[9px] font-bold text-slate-400 -mr-0.5" aria-label={`${paint.count} people`}>·{paint.count}</span>}
                            </span>
                        ))}
                        {isOrigDue && (
                            <span className={cn("font-bold line-through leading-none", total > 0 ? "absolute top-0.5 left-1 z-[2] text-[10px] opacity-70" : "relative z-[2] text-[12px] text-gray-400")}>x</span>
                        )}
                        {isDue && <DueCross label={dueTip} />}
                    </td>
                );
            })}
        </tr>
    );
});

/** Due date: a thin red X from corner to corner across the whole day cell (hours stay readable on top). */
function DueCross({ label }) {
    return (
        <svg aria-label={label} role="img" className="absolute inset-0 z-[1] w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
            <line x1="0" y1="0" x2="100" y2="100" stroke="#DC2626" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
            <line x1="100" y1="0" x2="0" y2="100" stroke="#DC2626" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        </svg>
    );
}

const isCompletedTask = (t) => t?.isTaskDelivered === true || t?.draftingStatus === "Completed" || t?.draftingStatus === "Delivered";

/** "⋮" next to Edit: the same extra actions (and access rules) as the list view. */
function RowActionsMenu({ task, done, actions }) {
    if (!actions) return null;
    const canActOnThis = !done || actions.canEditCompleted;
    const canClone = actions.canEdit && done && !!actions.onQuickClone;
    const canDelete = actions.canDelete && canActOnThis && !!actions.onDelete;
    const stop = (fn) => (e) => { e.stopPropagation(); fn?.(task); };
    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    className="w-6 h-6 inline-flex items-center justify-center rounded text-gray-600 hover:text-blue-700 hover:bg-black/5 dark:hover:bg-white/10 data-[state=open]:bg-black/10"
                    title="More actions"
                    aria-label="More actions"
                >
                    <MoreVertical className="w-3.5 h-3.5" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48" onClick={(e) => e.stopPropagation()}>
                <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground truncate">
                    {task.project?.projectNumber || task.project?.projectName || "Task"}
                </DropdownMenuLabel>
                {actions.onOpen && (
                    <DropdownMenuItem onClick={stop(actions.onOpen)} className="gap-2 text-xs">
                        <PanelRightOpen className="w-3.5 h-3.5 text-slate-600" /> Open details
                    </DropdownMenuItem>
                )}
                {actions.onViewHistory && (
                    <DropdownMenuItem onClick={stop(actions.onViewHistory)} className="gap-2 text-xs">
                        <History className="w-3.5 h-3.5 text-purple-600" /> View history
                    </DropdownMenuItem>
                )}
                {canClone && (
                    <DropdownMenuItem onClick={stop(actions.onQuickClone)} className="gap-2 text-xs">
                        <Copy className="w-3.5 h-3.5 text-cyan-600" /> Quick clone (revision)
                    </DropdownMenuItem>
                )}
                {canDelete && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={stop(actions.onDelete)} className={cn("gap-2 text-xs", done ? "text-orange-600 focus:text-orange-700" : "text-red-600 focus:text-red-700")}>
                            <Trash2 className="w-3.5 h-3.5" /> {done ? "Delete completed task" : "Delete task"}
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function Dash() {
    return <span className="text-gray-400">–</span>;
}

/** Plain, professional cells: everything normal weight and black — only Project No and Project name are bold. */
function TaskCell({ id, task, onOpen, width = 170, photos = false }) {
    const showClientEnd = useContext(ClientEndCtx);
    switch (id) {
        case "createdAt": {
            const d = toDate(task.createdAt);
            return d ? <span className="tabular-nums" title={format(d, "MM/dd/yyyy, HH:mm")}>{fmtDay(d)}</span> : <Dash />;
        }
        case "projectNumber": {
            const no = task.project?.projectNumber;
            return no ? (
                <button
                    type="button"
                    className="font-bold hover:underline tabular-nums truncate max-w-full"
                    title={`${no} — click to copy`}
                    onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(no).then(() => toast.success(`Copied ${no}`)).catch(() => undefined); }}
                >
                    {no}
                </button>
            ) : <Dash />;
        }
        case "project":
            return (
                <span className="flex items-center gap-1.5 min-w-0 max-w-full">
                    {isQbNew(task) && (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-blue-600 px-1.5 py-px text-[9px] font-black tracking-wide text-white" title={`Added automatically from QuickBase task #${task.qb.rid} — nobody assigned yet`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />NEW · QB
                        </span>
                    )}
                    {isQbRevNew(task) && (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-500 px-1.5 py-px text-[9px] font-black tracking-wide text-white" title={`Revision created automatically: Thermal asked for corrections in QuickBase task #${task.qb.rid}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />REV · QB
                        </span>
                    )}
                    {task.isITTask && (
                        <span className="shrink-0 rounded bg-slate-700 px-1 py-px text-[9px] font-black tracking-wide text-white" title={`${task.projectKind === "development" ? "Development" : "IT Support"}${task.category ? ` · ${task.category}` : ""}${task.subCategory ? ` · ${task.subCategory}` : ""} · for ${task.itFor || "Office"}`}>{task.projectKind === "development" ? "DV" : "SA"}</span>
                    )}
                    <button type="button" className="font-bold hover:underline truncate min-w-0 text-left" title={task.isITTask && task.taskName ? `${task.taskName} — ${task.project?.projectName || ""}` : task.project?.projectName} onClick={(e) => { e.stopPropagation(); onOpen?.(task); }}>
                        {task.isITTask && task.taskName ? task.taskName : (task.project?.projectName || "No project name")}
                    </button>
                </span>
            );
        case "client":
            if (task.isITTask) return <span title={`${task.projectKind === "development" ? "Development" : "IT Support"} · for ${task.itFor || "Office"}`}>{task.itFor || "Office"}</span>;
            return <span title={clientOf(task)}>{clientOf(task) || "—"}</span>;
        case "type":
            return <span title={typeLabel(task) === "New" ? "New task" : task.revisionCategory || "Revision"}>{typeLabel(task)}</span>;
        case "priority":
            return <span>{task.priority || "Normal"}</span>;
        case "status": {
            const st = task.draftingStatus || "In Progress";
            return <span className={cn("inline-flex items-center px-2 py-[1px] rounded-full text-[11px] font-medium ring-1 ring-inset max-w-full truncate", statusPill(st))}>{st}</span>;
        }
        case "orderType": {
            const ot = orderTypesOf(task);
            return <span title={ot.join(", ")}>{ot[0]}{ot.length > 1 && <span className="text-gray-500"> +{ot.length - 1}</span>}</span>;
        }
        case "assignedDate": {
            const d = toDate(task.assignedDate);
            return d ? <span className="tabular-nums" title={fmtFull(d)}>{fmtDay(d)}</span> : <Dash />;
        }
        case "dueDate": {
            const d = effectiveDue(task);
            if (!d) return <span className="text-[11px] text-muted-foreground" title="No due date">N/A</span>;
            const o = originalDue(task);
            const hist = filterDueHistory(task.dueDateHistory, showClientEnd);
            const lines = [`Due Date ${fmtFull(d)}`];
            if (showClientEnd && toDate(task.revisedDueDate) && o) lines.push(`Client End Date ${fmtFull(o)}`);
            hist.slice(-5).forEach((h) => lines.push(`${fmtFull(toDate(h.from)) || "N/A"} → ${fmtFull(toDate(h.to)) || "N/A"} · ${h.byName || ""}${h.at ? ` · ${fmtFull(new Date(h.at))}` : ""}${h.reason ? ` · ${h.reason}` : ""}`));
            return <span className="tabular-nums" title={lines.join("\n")}>{fmtDay(d)}</span>;
        }
        case "clientDueDate": {
            if (!showClientEnd) return null;
            const d = originalDue(task);
            return d ? <span className="tabular-nums" title={`Client End Date ${fmtFull(d)}`}>{fmtDay(d)}</span> : <span className="text-[11px] text-muted-foreground" title="No client end date">N/A</span>;
        }
        case "leadTime": {
            const n = leadTimeDays(task);
            return n === null ? (
                <Dash />
            ) : (
                <span className="tabular-nums" title="Inclusive working days (Mon–Sat) from assigned date to the current due date">
                    {n} {Math.abs(n) === 1 ? "day" : "days"}
                </span>
            );
        }
        case "coordinator":
        case "coordinator2": {
            const info = coordinatorSlotInfo(task, id === "coordinator" ? 1 : 2);
            if (!info.name) return <Dash />;
            if (info.missing) {
                return (
                    <span
                        className="inline-flex items-center gap-1 max-w-full text-amber-700 dark:text-amber-300 font-medium"
                        title={`${info.name} is not added in ProSync yet — please add this coordinator in Client → Coordinator`}
                    >
                        <AlertTriangle className="w-3 h-3 shrink-0 text-amber-500" />
                        <span className="truncate">{info.name}</span>
                    </span>
                );
            }
            return <span title={info.name}>{info.name}</span>;
        }
        case "teamLeader": {
            const leads = teamLeadersOf(task);
            if (!leads.length) return <Dash />;
            return (
                <span className="inline-block max-w-full truncate align-middle font-medium" title={leads.join(", ")}>
                    {leads[0]}{leads.length > 1 ? ` +${leads.length - 1}` : ""}
                </span>
            );
        }
        case "materials": {
            const mats = materialsOf(task);
            if (!mats.length) return <Dash />;
            const shown = mats.slice(0, 2);
            const more = mats.length - shown.length;
            return (
                <span
                    className="inline-flex items-center gap-1 max-w-full overflow-hidden align-middle"
                    title={mats.map((m) => `@material ${m}`).join("\n")}
                >
                    {shown.map((m, idx) => (
                        <span
                            key={idx}
                            className="inline-flex items-center gap-0.5 px-1.5 py-px rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70 truncate max-w-[96px]"
                        >
                            <Tag className="w-2.5 h-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span className="truncate uppercase">{m}</span>
                        </span>
                    ))}
                    {more > 0 && (
                        <span className="shrink-0 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            +{more}
                        </span>
                    )}
                </span>
            );
        }
        case "hours":
            return <span className="tabular-nums font-bold" title={`Drafting ${task.draftingHours || 0}h · QC ${task.qcHours || 0}h`}>{taskHours(task)}h</span>;
        case "employee": {
            const emps = task.employee || [];
            if (!emps.length) return <span className="italic text-gray-500">Unassigned</span>;
            // Everyone as a small coloured circle (overlapping); full names are on the person lines.
            const fit = Math.max(1, Math.floor((width - 16) / 18));
            const shown = emps.length > fit ? emps.slice(0, fit - 1) : emps;
            const more = emps.length - shown.length;
            return (
                <span className="inline-flex items-center pl-1.5 max-w-full align-middle" title={emps.map((e) => `${e.name} (${e.workType || "—"})`).join("\n")}>
                    {shown.map((e, i) => (
                        <PersonAvatar
                            key={i}
                            person={e}
                            size={26}
                            ring
                            photo={photos}
                            className="-ml-2 first:ml-0 hover:z-50 hover:scale-[1.35] transition-transform"
                            style={{ zIndex: shown.length - i }}
                            title={`${e.name}${e.workType ? ` · ${e.workType}` : ""}`}
                        />
                    ))}
                    {more > 0 && (
                        <span className="-ml-2 w-[26px] h-[26px] shrink-0 rounded-full inline-flex items-center justify-center text-[9px] font-bold bg-slate-200 text-slate-700 ring-2 ring-white dark:ring-gray-900" title={emps.slice(shown.length).map((e) => e.name).join("\n")}>
                            +{more}
                        </span>
                    )}
                </span>
            );
        }
        case "taskRole": {
            const roles = (task.employee || []).map((e) => roleAbbr(e.workType)).filter(Boolean);
            return roles.length ? <span title={(task.employee || []).map((e) => `${e.name}: ${e.workType || "—"}`).join("\n")}>{roles.join(" · ")}</span> : <Dash />;
        }
        default:
            return null;
    }
}

function PersonCell({ id, emp, hours, width = 170, photos = false }) {
    switch (id) {
        case "employee":
            return <PersonChip person={emp} size={22} maxWidth={Math.max(80, width - 12)} photo={photos} />;
        case "taskRole":
            return <span>{emp?.workType || "—"}</span>;
        case "hours": {
            let total = 0;
            hours?.forEach((c) => { total += c.h + c.qc; });
            return total > 0 ? <span className="tabular-nums font-bold" title="Hours booked by this person on the task (all days)">{round1(total)}h</span> : <Dash />;
        }
        default:
            return null;
    }
}

/** Toolbar menu: which departments' tasks to show (saved per user; default comes from Settings → Departments). */
function DepartmentMenu({ options, selected, isDefault, defaults, onChange, onReset }) {
    const sel = new Set(selected.map(lc));
    const chosen = options.filter((o) => sel.has(lc(o.name)) && o.name !== NO_DEPT);
    const all = options.every((o) => sel.has(lc(o.name)));
    const label = all ? "All departments" : chosen.length === 0 ? "No department" : chosen.length === 1 ? chosen[0].name : `${chosen.length} departments`;
    const toggle = (name) => {
        const next = new Set(sel);
        if (next.has(lc(name))) next.delete(lc(name)); else next.add(lc(name));
        const list = options.filter((o) => next.has(lc(o.name))).map((o) => o.name);
        onChange(list);
    };
    const only = (name) => onChange([name]);
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-8 px-2.5 text-xs gap-1.5 font-semibold", !isDefault && "border-blue-400 text-blue-700 dark:text-blue-300")} title="Show tasks of these departments">
                    <Building2 className="w-3.5 h-3.5" />
                    <span className="text-muted-foreground font-medium">Dept:</span>
                    <span className="max-w-[140px] truncate">{label}</span>
                    {!isDefault && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                    <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 p-0">
                <div className="px-3 pt-3 pb-2 border-b border-border">
                    <p className="text-xs font-bold text-foreground">Show tasks from</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">A task shows when anyone assigned to it is in a ticked department.</p>
                </div>
                <div className="max-h-72 overflow-y-auto py-1">
                    {options.map((o) => {
                        const on = sel.has(lc(o.name));
                        return (
                            <div key={o.name} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-muted/60">
                                <button type="button" onClick={() => toggle(o.name)} className="flex items-center gap-2 flex-1 min-w-0 text-left" role="checkbox" aria-checked={on}>
                                    <span className={cn("w-4 h-4 rounded border inline-flex items-center justify-center shrink-0", on ? "bg-blue-600 border-blue-600 text-white" : "border-gray-300 dark:border-gray-600")}>
                                        {on && <Check className="w-3 h-3" />}
                                    </span>
                                    <span className={cn("text-xs truncate", o.name === NO_DEPT && "italic text-muted-foreground")}>{o.name === NO_DEPT ? "Unassigned / no department" : o.name}</span>
                                    {defaults.some((d) => lc(d) === lc(o.name)) && o.name !== NO_DEPT && <span className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground border border-border rounded px-1">default</span>}
                                </button>
                                <button type="button" onClick={() => only(o.name)} className="text-[10px] font-semibold text-blue-600 opacity-0 group-hover:opacity-100 hover:underline" title={`Show only ${o.name}`}>only</button>
                                <span className="text-[11px] tabular-nums text-muted-foreground w-6 text-right">{o.count}</span>
                            </div>
                        );
                    })}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border bg-muted/30">
                    <button type="button" onClick={() => onChange(options.map((o) => o.name))} className="text-[11px] font-semibold text-blue-600 hover:underline">Select all</button>
                    <button type="button" onClick={onReset} disabled={isDefault} className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline disabled:opacity-40 disabled:no-underline inline-flex items-center gap-1" title="Use the departments switched on in Settings → Departments">
                        <RotateCcw className="w-3 h-3" /> Default
                    </button>
                </div>
            </PopoverContent>
        </Popover>
    );
}

/** Toolbar menu: which teams' tasks to show (saved per user; null = all teams). */
function TeamMenu({ options, selected, onChange }) {
    const all = !Array.isArray(selected);
    const sel = new Set(all ? options.map((o) => o.id) : selected);
    const chosen = options.filter((o) => sel.has(o.id));
    const label = all ? "All teams" : chosen.length === 0 ? "None" : chosen.length === 1 ? chosen[0].name : `${chosen.length} teams`;
    const commit = (set) => {
        const ids = options.filter((o) => set.has(o.id)).map((o) => o.id);
        onChange(ids.length === options.length ? null : ids);
    };
    const toggle = (id) => { const next = new Set(sel); if (next.has(id)) next.delete(id); else next.add(id); commit(next); };
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-8 px-2.5 text-xs gap-1.5 font-semibold", !all && "border-blue-400 text-blue-700 dark:text-blue-300")} title="Show tasks of these teams">
                    <Users className="w-3.5 h-3.5" />
                    <span className="text-muted-foreground font-medium">Team:</span>
                    <span className="max-w-[140px] truncate">{label}</span>
                    {!all && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                    <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 p-0">
                <div className="px-3 pt-3 pb-2 border-b border-border">
                    <p className="text-xs font-bold text-foreground">Show tasks from teams</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">A task shows when any of its teams is ticked.</p>
                </div>
                <div className="max-h-72 overflow-y-auto py-1">
                    {options.map((o) => {
                        const on = sel.has(o.id);
                        return (
                            <div key={o.id} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-muted/60">
                                <button type="button" onClick={() => toggle(o.id)} className="flex items-center gap-2 flex-1 min-w-0 text-left" role="checkbox" aria-checked={on}>
                                    <span className={cn("w-4 h-4 rounded border inline-flex items-center justify-center shrink-0", on ? "bg-blue-600 border-blue-600 text-white" : "border-gray-300 dark:border-gray-600")}>
                                        {on && <Check className="w-3 h-3" />}
                                    </span>
                                    <span className={cn("text-xs truncate", o.id === NO_TEAM && "italic text-muted-foreground")}>{o.name}</span>
                                </button>
                                <button type="button" onClick={() => onChange([o.id])} className="text-[10px] font-semibold text-blue-600 opacity-0 group-hover:opacity-100 hover:underline" title={`Show only ${o.name}`}>only</button>
                                <span className="text-[11px] tabular-nums text-muted-foreground w-6 text-right">{o.count}</span>
                            </div>
                        );
                    })}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border bg-muted/30">
                    <button type="button" onClick={() => onChange(null)} disabled={all} className="text-[11px] font-semibold text-blue-600 hover:underline disabled:opacity-40 disabled:no-underline">All teams</button>
                    <button type="button" onClick={() => onChange([])} className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline">Clear</button>
                </div>
            </PopoverContent>
        </Popover>
    );
}

/** Bottom bar: plain summary on the left, a compact grouped legend on the right (collapsible, saved per user). */
const LegendItem = ({ tip, children }) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={tip}>{children}</span>;
const LegendGroup = ({ title, children }) => (
    <span className="inline-flex items-center gap-3 flex-wrap">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{title}</span>
        {children}
    </span>
);
const LegendDivider = () => <span className="hidden md:block h-4 w-px bg-slate-300 dark:bg-gray-600" aria-hidden />;

function GanttStatusBar({ taskCount, assignmentCount, totalInView, hiddenWeekends, onShowWeekends, open, onToggle, showClientEnd = false }) {
    return (
        <div className="w-full flex items-center justify-between gap-x-4 gap-y-1.5 py-1.5 px-3 bg-slate-50 dark:bg-gray-800/60 border-t border-border text-[11px] text-slate-600 dark:text-slate-300 flex-wrap flex-shrink-0 select-none">
            <div className="flex items-center gap-1.5 flex-wrap tabular-nums">
                <span><b className="text-slate-900 dark:text-white">{taskCount}</b> tasks</span>
                <span className="text-slate-300">·</span>
                <span><b className="text-slate-900 dark:text-white">{assignmentCount}</b> people assigned</span>
                <span className="text-slate-300">·</span>
                <span><b className="text-slate-900 dark:text-white">{totalInView} h</b> in view</span>
                {hiddenWeekends > 0 && (
                    <>
                        <span className="text-slate-300">·</span>
                        <span title="No hours are booked on these weekend days">
                            {hiddenWeekends} weekend {hiddenWeekends === 1 ? "day" : "days"} hidden{" "}
                            <button type="button" onClick={onShowWeekends} className="font-semibold text-blue-600 hover:underline">Show</button>
                        </span>
                    </>
                )}
            </div>
            <div className="flex items-center gap-x-4 gap-y-1 flex-wrap">
                {open && (
                    <>
                        <LegendGroup title="Row">
                            {["red", "orange", "yellow"].map((k) => (
                                <LegendItem key={k} tip={GANTT_TONES[k].tip}>
                                    <span className={cn("w-4 h-3 rounded-[3px] border border-black/10", GANTT_TONES[k].cell, GANTT_TONES[k].edge)} />
                                    {GANTT_TONES[k].label}
                                </LegendItem>
                            ))}
                        </LegendGroup>
                        <LegendDivider />
                        <LegendGroup title="Day">
                            <LegendItem tip="Hours booked by one person: the cell takes that person's colour">
                                <span className="w-6 h-4 rounded-[3px] bg-[#2563EB] text-white text-[9px] font-extrabold inline-flex items-center justify-center">4</span>One person
                            </LegendItem>
                            <LegendItem tip="Hours booked by several people on the task line: a white box (hover for each person's hours)">
                                <span className="w-6 h-4 rounded-[3px] bg-white border border-slate-300 text-slate-900 text-[9px] font-extrabold inline-flex items-center justify-center">6</span>Several people
                            </LegendItem>
                            <LegendItem tip="More than 9 hours booked by one person on that day">
                                <span className="w-4 h-4 rounded-[3px] bg-white shadow-[inset_0_0_0_2px_#DC2626]" />Over 9h
                            </LegendItem>
                            <LegendItem tip="The task's due date (revised date if it was changed)">
                                <span className="text-[15px] font-black leading-none text-red-600">X</span>Due
                            </LegendItem>
                            {showClientEnd && (
                            <LegendItem tip="The Client End Date, when it differs from the Due Date">
                                    <span className="text-[12px] font-bold leading-none text-gray-400 line-through">x</span>Client end date
                            </LegendItem>
                            )}
                        </LegendGroup>
                        <LegendDivider />
                    </>
                )}
                <span className="inline-flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-help" title={"Keyboard\n↑ ↓  move between rows\n→ ←  show / hide people\nEnter  open task\nE  edit task\nCtrl K  search"}>
                    <Keyboard className="w-4 h-4" />
                </span>
                <button type="button" onClick={onToggle} className="font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white hover:underline" aria-expanded={open}>
                    {open ? "Hide legend" : "Legend"}
                </button>
            </div>
        </div>
    );
}

function statusPill(status) {
    const s = String(status || "").toLowerCase();
    if (s.includes("complete") || s.includes("deliver")) return "bg-green-50 text-green-700 ring-green-200 dark:bg-green-950/40 dark:text-green-300 dark:ring-green-900";
    if (s.includes("hold")) return "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-900";
    if (s.includes("qc") || s.includes("review")) return "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900";
    if (s.includes("not started")) return "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700";
    return "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900";
}

function Chip({ children, tone, onRemove }) {
    return (
        <span className={cn(
            "inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full text-[11px] font-medium border",
            tone === "blue" ? "bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800" : "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-700"
        )}>
            {children}
            <button type="button" onClick={onRemove} className="ml-0.5 w-4 h-4 inline-flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10" aria-label="Remove">
                <X className="w-3 h-3" />
            </button>
        </span>
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
// Toolbar menus
// ═══════════════════════════════════════════════════════════════════════════════

/** Show/hide, drag-to-reorder, freeze and reset — saved per user. */
function ColumnsMenu({ order, hidden, pinnedCount, visibleIds, rememberFilters, onToggle, onMove, onShowAll, onReset, onPinned, onRememberFilters, photos, onPhotos, wrapHeaders, onWrapHeaders }) {
    const [dragId, setDragId] = useState(null);
    const [overId, setOverId] = useState(null);
    const lastPinnedId = visibleIds[pinnedCount - 1];
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 text-xs font-semibold gap-1.5 px-2.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-gray-500" />
                    Columns
                    <span className="h-4 min-w-4 px-1 rounded bg-muted text-[10px] font-bold inline-flex items-center justify-center">{visibleIds.length}</span>
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-0" align="end">
                <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                    <span className="text-xs font-black">Columns</span>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={onShowAll} className="text-[11px] font-bold text-indigo-600 hover:underline">Show all</button>
                        <button type="button" onClick={onReset} className="text-[11px] font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-1" title="Default order, columns and widths">
                            <RotateCcw className="w-3 h-3" /> Reset
                        </button>
                    </div>
                </div>
                <p className="px-3 pt-2 text-[10px] text-muted-foreground">Drag to reorder (or drag the table headers). Saved to your account.</p>
                <div className="p-1.5 max-h-[340px] overflow-y-auto">
                    {order.map((id) => {
                        const c = COLUMN_BY_ID[id];
                        const isHidden = hidden.has(id);
                        return (
                            <React.Fragment key={id}>
                                <div
                                    draggable
                                    onDragStart={(e) => { setDragId(id); e.dataTransfer.effectAllowed = "move"; }}
                                    onDragOver={(e) => { e.preventDefault(); if (overId !== id) setOverId(id); }}
                                    onDrop={(e) => { e.preventDefault(); if (dragId && dragId !== id) onMove(dragId, id); setDragId(null); setOverId(null); }}
                                    onDragEnd={() => { setDragId(null); setOverId(null); }}
                                    className={cn(
                                        "flex items-center gap-2 px-1.5 py-1 rounded-md text-xs select-none",
                                        overId === id && dragId && dragId !== id ? "border-t-2 border-blue-500" : "border-t-2 border-transparent",
                                        dragId === id && "opacity-40",
                                        "hover:bg-muted/60"
                                    )}
                                >
                                    <GripVertical className="w-3.5 h-3.5 text-muted-foreground cursor-grab shrink-0" />
                                    <span className={cn("flex-1 truncate", isHidden ? "text-muted-foreground line-through" : "font-semibold text-foreground")}>{c.label}</span>
                                    {!isHidden && visibleIds.indexOf(id) < pinnedCount && <Pin className="w-3 h-3 text-muted-foreground" title="Frozen" />}
                                    <button type="button" onClick={() => onToggle(id)} className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-muted" title={isHidden ? "Show" : "Hide"}>
                                        {isHidden ? <EyeOff className="w-3.5 h-3.5 text-muted-foreground" /> : <Eye className="w-3.5 h-3.5 text-indigo-600" />}
                                    </button>
                                </div>
                                {id === lastPinnedId && (
                                    <div className="flex items-center gap-2 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-blue-600/80">
                                        <span className="h-px flex-1 bg-blue-300/60" /> frozen above <span className="h-px flex-1 bg-blue-300/60" />
                                    </div>
                                )}
                            </React.Fragment>
                        );
                    })}
                </div>
                <div className="px-3 py-2 border-t border-border space-y-2">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Frozen columns</span>
                        <div className="flex items-center gap-1">
                            <button type="button" className="w-6 h-6 rounded border border-border hover:bg-muted" onClick={() => onPinned(Math.max(0, pinnedCount - 1))}>−</button>
                            <span className="w-6 text-center font-bold tabular-nums">{pinnedCount}</span>
                            <button type="button" className="w-6 h-6 rounded border border-border hover:bg-muted" onClick={() => onPinned(Math.min(visibleIds.length, pinnedCount + 1))}>+</button>
                        </div>
                    </div>
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                        <span className="font-semibold">Remember my filters</span>
                        <Switch checked={rememberFilters} onCheckedChange={onRememberFilters} />
                    </label>
                    <label className="flex items-center justify-between gap-3 text-xs cursor-pointer" title="Wrap column header titles onto a second compact line when columns are narrowed">
                        <span>
                            <span className="font-semibold block">Wrap column headers</span>
                            <span className="text-[10px] text-muted-foreground">Auto 2-line fit when narrow</span>
                        </span>
                        <Switch checked={wrapHeaders} onCheckedChange={onWrapHeaders} />
                    </label>
                    <label className="flex items-center justify-between gap-3 text-xs cursor-pointer" title="Employee column: profile photos instead of coloured initials">
                        <span>
                            <span className="font-semibold block">Show profile photos</span>
                            <span className="text-[10px] text-muted-foreground">Off = coloured initials</span>
                        </span>
                        <Switch checked={photos} onCheckedChange={onPhotos} />
                    </label>
                </div>
            </PopoverContent>
        </Popover>
    );
}

function ViewsMenu({ views, onSave, onApply, onDelete }) {
    const [name, setName] = useState("");
    const [open, setOpen] = useState(false);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 text-xs font-semibold gap-1.5 px-2.5" title="Saved views">
                    <Bookmark className="w-3.5 h-3.5 text-gray-500" />
                    Views
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-0" align="end">
                <div className="px-3 py-2 border-b border-border text-xs font-black">Saved views</div>
                <div className="p-1.5 max-h-56 overflow-y-auto">
                    {views.length === 0 && <p className="px-2 py-2 text-[11px] text-muted-foreground">Save the current filters, sort and period to reuse them in one click.</p>}
                    {views.map((v) => (
                        <div key={v.name} className="flex items-center gap-1 rounded-md hover:bg-muted/60">
                            <button type="button" className="flex-1 text-left px-2 py-1.5 text-xs font-semibold truncate" onClick={() => { onApply(v); setOpen(false); }}>{v.name}</button>
                            <button type="button" className="w-6 h-6 inline-flex items-center justify-center rounded text-muted-foreground hover:text-red-600" onClick={() => onDelete(v.name)} title="Delete view">
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
                <form className="flex items-center gap-1.5 p-2 border-t border-border" onSubmit={(e) => { e.preventDefault(); onSave(name); setName(""); }}>
                    <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name this view…" className="flex-1 h-7 px-2 rounded-md border border-input bg-background text-xs" />
                    <Button type="submit" size="sm" className="h-7 px-2.5 text-xs" disabled={!name.trim()}>Save</Button>
                </form>
            </PopoverContent>
        </Popover>
    );
}
