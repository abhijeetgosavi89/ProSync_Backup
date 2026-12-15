"use client";
import React, { useState, useMemo, useEffect } from "react";
import { useSelector } from "react-redux";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Clock,
    User2,
    Search,
    X,
    Calendar as CalendarIcon,
    ChevronDown,
    Palmtree,
    SunDim,
    Briefcase,
    Users,
    ChevronRight,
    Star,
    ArrowUpDown,
} from "lucide-react";
import { useTeams } from "@/hooks/useTeams";
import { useEmployees } from "@/app/hooks/useEmployees";
import { AVAIL, AVAIL_ORDER, SORTS, availabilityOf, buildTeamSections, comparator, countByAvailability, idOf } from "./employeeAvailability";
import {
    format,
    startOfDay,
    isToday,
    subDays,
    differenceInCalendarDays,
} from "date-fns";
import { istDateKey } from "@/app/utilities/globalFunctions";
import { PostCall } from "@/app/assets/apicall";

/**
 * EmployeeTaskView — Alphabetical employee list with task assignments, hours, & official leave status.
 *
 * Key Highlights:
 *   - Accurate task & QC hours calculation for ANY selected date (today or past dates)
 *   - Official Approved Leave integration (pulls from Leave Management / leaves-by-type)
 *   - Clear distinction between Full Day Leave, Half Day Leave, and Short Leave
 *   - Dynamic capacity bar with leave deduction and workload tracking
 *   - Real-time search by employee name, project number/name, client, or leave status
 */
export default function EmployeeTaskView({
    tasks = [],
    loading: parentLoading = false,
    onEdit,
    currentUser: propUser,
}) {
    const reduxUser = useSelector((state) => state.user.user);
    const currentUser = propUser || reduxUser;
    const token = currentUser?.token;

    // Search query state
    const [searchQuery, setSearchQuery] = useState("");

    // Availability controls (remembered per browser): sort, group by team, team / work type / availability filters
    const PREF_KEY = "prosync_employee_view_v1";
    const [view, setView] = useState(() => {
        const d = { sort: "free", groupByTeam: true, teams: null, workType: "all", avail: null, collapsed: [] };
        if (typeof window === "undefined") return d;
        try { return { ...d, ...(JSON.parse(window.localStorage.getItem(PREF_KEY) || "{}")) }; } catch { return d; }
    });
    const setV = (patch) => setView((v) => {
        const next = { ...v, ...patch };
        try { window.localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
    });
    const { allTeams = [] } = useTeams();
    const { data: roster = [] } = useEmployees({ includeArchived: false });

    // Date selection state
    const [dateMode, setDateMode] = useState("single"); // "single" | "range"
    const [singleDate, setSingleDate] = useState(() => startOfDay(new Date()));
    const [dateRange, setDateRange] = useState(() => ({
        from: startOfDay(new Date()),
        to: startOfDay(new Date()),
    }));
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);

    // Official Approved Leaves state
    const [approvedLeaves, setApprovedLeaves] = useState([]);
    const [leavesLoading, setLeavesLoading] = useState(false);

    // Calculate active date strings for IST comparison (YYYY-MM-DD)
    const isRange = dateMode === "range";
    const startStr = useMemo(() => {
        const d = isRange ? (dateRange?.from || new Date()) : singleDate;
        return istDateKey(d) || format(d, "yyyy-MM-dd");
    }, [isRange, dateRange?.from, singleDate]);

    const endStr = useMemo(() => {
        const d = isRange ? (dateRange?.to || dateRange?.from || new Date()) : singleDate;
        return istDateKey(d) || format(d, "yyyy-MM-dd");
    }, [isRange, dateRange?.to, dateRange?.from, singleDate]);

    const isSingleDay = startStr === endStr;
    const isSelectedToday = isSingleDay && isToday(isRange ? (dateRange?.from || new Date()) : singleDate);
    const isSelectedYesterday = isSingleDay && format(subDays(new Date(), 1), "yyyy-MM-dd") === startStr;

    // Number of days in selected period for capacity calculations
    const numDays = useMemo(() => {
        if (!isRange) return 1;
        const from = dateRange?.from || new Date();
        const to = dateRange?.to || dateRange?.from || new Date();
        return Math.max(1, differenceInCalendarDays(to, from) + 1);
    }, [isRange, dateRange?.from, dateRange?.to]);

    const CAPACITY = 9 * numDays; // Standard 9h workday per day

    // Formatted label for date button
    const dateDisplayLabel = useMemo(() => {
        if (isSingleDay) {
            const d = isRange ? (dateRange?.from || new Date()) : singleDate;
            if (isSelectedToday) return `${format(d, "MMM dd, yyyy")} (Today)`;
            if (isSelectedYesterday) return `${format(d, "MMM dd, yyyy")} (Yesterday)`;
            return format(d, "MMM dd, yyyy");
        }
        const from = dateRange?.from || new Date();
        const to = dateRange?.to || dateRange?.from || new Date();
        return `${format(from, "MMM dd")} - ${format(to, "MMM dd, yyyy")}`;
    }, [isSingleDay, isRange, dateRange?.from, dateRange?.to, singleDate, isSelectedToday, isSelectedYesterday]);

    // Fetch official approved leaves from Leave History API
    useEffect(() => {
        if (!token) return;
        let cancelled = false;
        setLeavesLoading(true);

        const fetchApprovedLeaves = async () => {
            try {
                const res = await PostCall("leaves-by-type", { filter: "history" }, token, { silent: true });
                if (cancelled) return;
                if (res?.status === 200 && res?.data?.leaves) {
                    const approvedOnly = res.data.leaves.filter(l => l.status === "Approved");
                    setApprovedLeaves(approvedOnly);
                } else {
                    setApprovedLeaves([]);
                }
            } catch (err) {
                if (!cancelled) setApprovedLeaves([]);
            } finally {
                if (!cancelled) setLeavesLoading(false);
            }
        };

        fetchApprovedLeaves();

        return () => {
            cancelled = true;
        };
    }, [token]);

    // Helper: normalize name for loose matching
    const normalizeName = (name) => (name || "").toLowerCase().replace(/\s+/g, " ").trim();

    // Helper: normalize any date format to YYYY-MM-DD
    const normalizeToYmd = (dateInput) => {
        if (!dateInput) return null;
        if (typeof dateInput === "string") {
            const trimmed = dateInput.trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
            const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
            if (dmyMatch) {
                const [, day, month, year] = dmyMatch;
                return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
            }
        }
        const ist = istDateKey(dateInput);
        if (ist) return ist;
        try {
            const d = new Date(dateInput);
            if (!isNaN(d.getTime())) return format(d, "yyyy-MM-dd");
        } catch {
            return null;
        }
        return null;
    };

    // Helper to check if a task is a Leave task
    const isLeaveTask = (task) => {
        if (!task) return false;
        const clientName = (task.project?.clientName || task.clientName || "").toLowerCase();
        const taskType = (task.taskType || "").toLowerCase();
        const orderTypes = Array.isArray(task.orderType) ? task.orderType : [task.orderType];
        return clientName === "leave" || taskType.includes("leave") || orderTypes.some(t => (t || "").toLowerCase().includes("leave"));
    };

    // Group tasks by employee and correlate with approved leaves
    const employeeData = useMemo(() => {
        const empMap = new Map();

        // 1. Flatten all tasks
        const flatTasks = tasks.length > 0 && tasks[0]?.tasks
            ? tasks.flatMap(dept => dept.tasks || [])
            : tasks;

        // Populate employees from tasks
        flatTasks.forEach(task => {
            const isLeave = isLeaveTask(task);
            const employees = task.employee || [];

            employees.forEach(emp => {
                const empName = emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim();
                if (!empName || empName === "Unknown Employee") return;
                const empKey = normalizeName(empName);

                if (!empMap.has(empKey)) {
                    empMap.set(empKey, {
                        id: emp._id,
                        name: empName,
                        department: task.departmentName || task.department || emp.department || "",
                        color: emp.color || "#3B82F6",
                        initial: emp.initial || empName.charAt(0).toUpperCase(),
                        tasks: [],
                        totalHoursInPeriod: 0,
                        taskHoursInPeriod: 0,
                        qcHoursInPeriod: 0,
                        leaveHoursInPeriod: 0,
                        leaveStatus: null, // "Leave" | "Half Day" | "Short Leave"
                        leaveType: "",
                        leaveReason: "",
                        isFullLeave: false,
                        isHalfDay: false,
                        isShortLeave: false,
                    });
                }

                const entry = empMap.get(empKey);
                if (emp.color) entry.color = emp.color;
                if (emp.initial) entry.initial = emp.initial;
                if (!entry.department && (task.departmentName || task.department)) {
                    entry.department = task.departmentName || task.department;
                }

                // Calculate hours logged in the selected date(s) using robust YMD normalization
                let taskH = 0;
                let qcH = 0;
                let hasLogOnDate = false;

                const logs = emp.workLogs || [];
                logs.forEach(log => {
                    if (!log.date) return;
                    const logDate = normalizeToYmd(log.date);
                    if (logDate && logDate >= startStr && logDate <= endStr) {
                        const h = parseFloat(log.hours) || 0;
                        const q = parseFloat(log.qcHours) || 0;
                        taskH += h;
                        qcH += q;
                        if (h > 0 || q > 0) {
                            hasLogOnDate = true;
                        }
                    }
                });

                // Check task dates
                const taskAssignedDate = task.assignedDate ? normalizeToYmd(task.assignedDate) : null;
                const taskDeliveryDate = (task.taskDeliveryDate || task.completedAt) ? normalizeToYmd(task.taskDeliveryDate || task.completedAt) : null;
                const isAssignedInPeriod = taskAssignedDate && taskAssignedDate >= startStr && taskAssignedDate <= endStr;
                const isDeliveredInPeriod = taskDeliveryDate && taskDeliveryDate >= startStr && taskDeliveryDate <= endStr;

                const shouldInclude = isLeave
                    || hasLogOnDate
                    || isAssignedInPeriod
                    || isDeliveredInPeriod
                    || (isSelectedToday && !task.isTaskDelivered && task.draftingStatus !== "Completed");

                if (isLeave) {
                    entry.isFullLeave = true;
                    entry.leaveStatus = "Leave";
                    entry.leaveHoursInPeriod += (taskH + qcH) || 9;
                } else if (shouldInclude) {
                    const existingTask = entry.tasks.find(t => t._id === task._id);
                    if (existingTask) {
                        existingTask.taskHoursInPeriod += taskH;
                        existingTask.qcHoursInPeriod += qcH;
                    } else {
                        entry.tasks.push({
                            _id: task._id,
                            projectName: task.project?.projectName || task.projectName || "Unknown",
                            projectNumber: task.project?.projectNumber || task.projectNumber || "",
                            clientName: task.project?.clientName || task.clientName || "",
                            status: task.draftingStatus || "Pending",
                            priority: task.priority || "Normal",
                            taskHoursInPeriod: taskH,
                            qcHoursInPeriod: qcH,
                            totalTaskHours: (task.draftingHours || 0) + (task.qcHours || 0),
                            workType: emp.workType || "",
                            teamIds: (Array.isArray(task.teams) ? task.teams : []).map(idOf).filter(Boolean),
                            _original: task,
                        });
                    }

                    entry.taskHoursInPeriod += taskH;
                    entry.qcHoursInPeriod += qcH;
                    entry.totalHoursInPeriod += taskH + qcH;
                }
            });
        });

        // 1b. People in a team who have no task in the period still belong here: they are the free ones.
        const teamMemberIds = new Set();
        (allTeams || []).forEach((t) => (t.members || []).forEach((m) => teamMemberIds.add(idOf(m))));
        const haveIds = new Set(Array.from(empMap.values()).map((e) => String(e.id)));
        (roster || []).forEach((u) => {
            const id = String(u._id || "");
            if (!id || haveIds.has(id) || !teamMemberIds.has(id)) return;
            const name = `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.name || "";
            if (!name) return;
            const key = normalizeName(name);
            if (empMap.has(key)) return;
            empMap.set(key, {
                id,
                name,
                department: u.department?.name || u.department || "",
                color: u.color || "#3B82F6",
                initial: u.initial || name.charAt(0).toUpperCase(),
                tasks: [],
                totalHoursInPeriod: 0,
                taskHoursInPeriod: 0,
                qcHoursInPeriod: 0,
                leaveHoursInPeriod: 0,
                leaveStatus: null,
                leaveType: "",
                leaveReason: "",
                isFullLeave: false,
                isHalfDay: false,
                isShortLeave: false,
            });
        });

        // 2. Correlate with Approved Leaves from Leave Management system
        (approvedLeaves || []).forEach(leave => {
            if (leave.status !== "Approved") return;

            const leaveFrom = normalizeToYmd(leave.from);
            const leaveTo = normalizeToYmd(leave.to);
            if (!leaveFrom || !leaveTo) return;

            // Check date overlap: leave interval intersects [startStr, endStr]
            const overlaps = leaveFrom <= endStr && leaveTo >= startStr;
            if (!overlaps) return;

            const leaveEmpName = leave.employeeName || "";
            const empKey = normalizeName(leaveEmpName);
            if (!empKey) return;

            // If employee exists or create new entry for on-leave staff with no tasks
            if (!empMap.has(empKey)) {
                empMap.set(empKey, {
                    id: leave.employeeId || leave._id,
                    name: leaveEmpName,
                    department: leave.department || "",
                    color: "#A855F7",
                    initial: leaveEmpName.charAt(0).toUpperCase(),
                    tasks: [],
                    totalHoursInPeriod: 0,
                    taskHoursInPeriod: 0,
                    qcHoursInPeriod: 0,
                    leaveHoursInPeriod: 0,
                    leaveStatus: null,
                    leaveType: "",
                    leaveReason: "",
                    isFullLeave: false,
                    isHalfDay: false,
                    isShortLeave: false,
                });
            }

            const entry = empMap.get(empKey);
            const type = (leave.type || "").trim();

            if (type === "Half Day") {
                entry.isHalfDay = true;
                entry.leaveStatus = "Half Day";
                entry.leaveHoursInPeriod = Math.max(entry.leaveHoursInPeriod, 4.5);
                entry.leaveType = "Half Day";
            } else if (type === "Short Leave" || type.includes("Short Leave")) {
                entry.isShortLeave = true;
                entry.leaveStatus = "Short Leave";
                entry.leaveHoursInPeriod = Math.max(entry.leaveHoursInPeriod, 2.0);
                entry.leaveType = type;
            } else {
                // Full Day Leave (Personal, Sick, Emergency, etc.)
                entry.isFullLeave = true;
                entry.leaveStatus = "Leave";
                entry.leaveHoursInPeriod = Math.max(entry.leaveHoursInPeriod, 9.0 * numDays);
                entry.leaveType = type || "Leave";
            }

            if (leave.description) {
                entry.leaveReason = leave.description;
            }
        });

        // 3. Sort alphabetically by employee name
        return Array.from(empMap.values()).sort((a, b) =>
            a.name.localeCompare(b.name)
        );
    }, [tasks, approvedLeaves, startStr, endStr, numDays, isSingleDay, allTeams, roster]);

    // Search filter across employee name, department, project names/numbers, and leave status
    const searched = useMemo(() => {
        if (!searchQuery.trim()) return employeeData;
        const q = searchQuery.toLowerCase().trim();
        return employeeData.filter(emp =>
            emp.name.toLowerCase().includes(q) ||
            emp.department?.toLowerCase().includes(q) ||
            (emp.leaveStatus && emp.leaveStatus.toLowerCase().includes(q)) ||
            (emp.leaveType && emp.leaveType.toLowerCase().includes(q)) ||
            (emp.leaveReason && emp.leaveReason.toLowerCase().includes(q)) ||
            emp.tasks.some(t =>
                (t.projectName && t.projectName.toLowerCase().includes(q)) ||
                (t.projectNumber && t.projectNumber.toLowerCase().includes(q)) ||
                (t.clientName && t.clientName.toLowerCase().includes(q))
            )
        );
    }, [employeeData, searchQuery]);

    const workTypes = useMemo(() => {
        const set = new Set();
        employeeData.forEach((e) => e.tasks.forEach((t) => t.workType && set.add(t.workType)));
        return [...set].sort();
    }, [employeeData]);

    const teamNameById = useMemo(() => new Map((allTeams || []).map((t) => [idOf(t), t.name || "Team"])), [allTeams]);
    const homeIdsOf = useMemo(() => {
        const m = new Map();
        (allTeams || []).forEach((t) => (t.members || []).forEach((x) => {
            const id = idOf(x);
            if (!m.has(id)) m.set(id, []);
            m.get(id).push(idOf(t));
        }));
        return (id) => m.get(String(id)) || [];
    }, [allTeams]);

    // work-type filter, then availability of everyone (used by sorting, counts and the filter chips)
    const afterWork = useMemo(
        () => (view.workType === "all" ? searched : searched.filter((e) => e.tasks.some((t) => t.workType === view.workType))),
        [searched, view.workType]
    );
    const avail = useMemo(() => new Map(employeeData.map((e) => [e.name, availabilityOf(e, CAPACITY)])), [employeeData, CAPACITY]);

    // team sections (a person appears under each of their teams and under teams they are lent to)
    const sections = useMemo(() => {
        const secs = buildTeamSections(afterWork, allTeams, { teamFilter: Array.isArray(view.teams) ? view.teams : null });
        const cmp = comparator(view.sort, avail);
        return secs.map((sec) => ({
            ...sec,
            entries: sec.entries.filter((en) => !view.avail || (avail.get(en.emp.name) || {}).key === view.avail).sort((x, y) => cmp(x.emp, y.emp)),
        })).filter((sec) => sec.entries.length > 0);
    }, [afterWork, allTeams, view.teams, view.sort, view.avail, avail]);

    // unique people after team filter (before the availability chip) → chip counts
    const teamScoped = useMemo(() => {
        const secs = buildTeamSections(afterWork, allTeams, { teamFilter: Array.isArray(view.teams) ? view.teams : null });
        const seen = new Map();
        secs.forEach((sec) => sec.entries.forEach((en) => seen.set(en.emp.name, en.emp)));
        return [...seen.values()];
    }, [afterWork, allTeams, view.teams]);
    const availCounts = useMemo(() => countByAvailability(teamScoped, avail), [teamScoped, avail]);

    // flat list (group-by-team off): each person once
    const flatEntries = useMemo(() => {
        const seen = new Map();
        sections.forEach((sec) => sec.entries.forEach((en) => { if (!seen.has(en.emp.name)) seen.set(en.emp.name, { emp: en.emp, notes: [] }); }));
        return [...seen.values()].sort((x, y) => comparator(view.sort, avail)(x.emp, y.emp));
    }, [sections, view.sort, avail]);

    const filteredEmployeeData = useMemo(() => flatEntries.map((e) => e.emp), [flatEntries]);

    if (parentLoading && employeeData.length === 0) {
        return (
            <div className="p-6 space-y-3">
                {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-16 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
                ))}
            </div>
        );
    }

    if (employeeData.length === 0 && !leavesLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <User2 className="w-10 h-10 mb-3 opacity-40" />
                <p className="text-sm font-medium">No employee data available</p>
                <p className="text-xs">Tasks may not have assigned employees</p>
            </div>
        );
    }

    // Status color mapping for tasks
    const statusColors = {
        "In Progress": "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
        "Pending": "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
        "Not Started": "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
        "Completed": "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
        "Delivered": "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
        "On Hold": "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300",
    };

    const renderCard = (emp, ctx = {}) => {
                const totalWorkingCapacity = emp.isFullLeave
                    ? 0
                    : emp.isHalfDay
                        ? Math.max(CAPACITY - (emp.leaveHoursInPeriod || 4.5), 0)
                        : CAPACITY;

                const usedPct = totalWorkingCapacity > 0
                    ? Math.min((emp.totalHoursInPeriod / totalWorkingCapacity) * 100, 100)
                    : 0;

                const remaining = Math.max(totalWorkingCapacity - emp.totalHoursInPeriod, 0);
                const isOverloaded = totalWorkingCapacity > 0 && emp.totalHoursInPeriod > totalWorkingCapacity;

                return (
                    <div
                        key={ctx.key || emp.name}
                        className={cn(
                            "rounded-xl border bg-white dark:bg-gray-900/60 overflow-hidden transition-all hover:shadow-md",
                            emp.isFullLeave
                                ? "border-rose-200 dark:border-rose-900/50 bg-rose-50/20 dark:bg-rose-950/10"
                                : emp.isHalfDay
                                    ? "border-amber-200 dark:border-amber-900/50"
                                    : "border-gray-200 dark:border-gray-700"
                        )}
                    >
                        {/* Employee header */}
                        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                            {/* Avatar */}
                            <div
                                className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm"
                                style={{ backgroundColor: emp.color }}
                            >
                                {emp.initial}
                            </div>

                            {/* Name & Department & Leave Tag */}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-sm font-semibold text-foreground truncate">{emp.name}</h3>
                                    {(() => {
                                        const a = avail.get(emp.name);
                                        if (!a) return null;
                                        const tone = { free: "bg-emerald-100 text-emerald-700 border-emerald-200", partly: "bg-sky-100 text-sky-700 border-sky-200", booked: "bg-amber-100 text-amber-800 border-amber-200", over: "bg-red-100 text-red-700 border-red-200", leave: "bg-rose-100 text-rose-700 border-rose-200" }[a.key];
                                        return <span className={cn("rounded-full border px-2 py-0 text-[10px] font-bold", tone)}>{AVAIL[a.key].label}{a.key === "partly" || a.key === "free" ? ` · ${a.free}h free` : ""}</span>;
                                    })()}

                                    {/* Approved Leave Badges */}
                                    {emp.isFullLeave && (
                                        <Badge className="bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-bold gap-1 px-1.5 py-0">
                                            <Palmtree className="w-3 h-3 text-rose-500" />
                                            On Leave {emp.leaveType && `(${emp.leaveType})`}
                                        </Badge>
                                    )}
                                    {emp.isHalfDay && (
                                        <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-bold gap-1 px-1.5 py-0">
                                            <SunDim className="w-3 h-3 text-amber-500" />
                                            Half Day Leave (4.5h)
                                        </Badge>
                                    )}
                                    {emp.isShortLeave && (
                                        <Badge className="bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[10px] font-bold gap-1 px-1.5 py-0">
                                            <Clock className="w-3 h-3 text-purple-500" />
                                            Short Leave ({emp.leaveHoursInPeriod || 2}h)
                                        </Badge>
                                    )}
                                </div>
                                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                                    {emp.department && <span>{emp.department} · </span>}
                                    <span>{emp.tasks.length} task{emp.tasks.length !== 1 ? "s" : ""} assigned</span>
                                    {emp.leaveReason && <span className="text-amber-600 dark:text-amber-400">· {emp.leaveReason}</span>}
                                </p>
                                {(ctx.notes || []).map((n, i) => (
                                    <p key={i} className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                                        <Users className="h-3 w-3 shrink-0" />{n}
                                    </p>
                                ))}
                            </div>

                            {/* Hours summary */}
                            <div className="flex items-center gap-3">
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <div className="flex items-center gap-1.5 text-xs">
                                                <Clock className="w-3.5 h-3.5 text-blue-500" />
                                                <span className="font-bold text-blue-600 dark:text-blue-400">
                                                    {emp.taskHoursInPeriod.toFixed(1)}h
                                                </span>
                                                <span className="text-muted-foreground">task</span>
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent>Task hours logged on selected date(s)</TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>

                                {emp.qcHoursInPeriod > 0 && (
                                    <TooltipProvider>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className="flex items-center gap-1 text-xs">
                                                    <span className="font-bold text-purple-600 dark:text-purple-400">
                                                        {emp.qcHoursInPeriod.toFixed(1)}h
                                                    </span>
                                                    <span className="text-muted-foreground">QC</span>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent>QC hours logged on selected date(s)</TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                )}

                                {emp.leaveHoursInPeriod > 0 && (
                                    <TooltipProvider>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className="flex items-center gap-1 text-xs">
                                                    <span className="font-bold text-rose-600 dark:text-rose-400">
                                                        {emp.leaveHoursInPeriod.toFixed(1)}h
                                                    </span>
                                                    <span className="text-muted-foreground">Leave</span>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent>{emp.leaveType || "Approved Leave"} hours</TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                )}

                                <div className="w-px h-5 bg-gray-200 dark:bg-gray-700" />

                                {/* Capacity indicator */}
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <div className="flex items-center gap-2">
                                                <div className="w-20 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                                                    <div
                                                        className={cn(
                                                            "h-full rounded-full transition-all",
                                                            emp.isFullLeave
                                                                ? "bg-rose-400"
                                                                : isOverloaded
                                                                    ? "bg-red-500"
                                                                    : usedPct > 80
                                                                        ? "bg-amber-500"
                                                                        : "bg-green-500"
                                                        )}
                                                        style={{ width: `${emp.isFullLeave ? 100 : Math.min(usedPct, 100)}%` }}
                                                    />
                                                </div>
                                                <span className={cn(
                                                    "text-[11px] font-bold",
                                                    emp.isFullLeave
                                                        ? "text-rose-600 dark:text-rose-400"
                                                        : isOverloaded
                                                            ? "text-red-600"
                                                            : remaining < 2
                                                                ? "text-amber-600"
                                                                : "text-green-600"
                                                )}>
                                                    {emp.isFullLeave
                                                        ? "On Leave"
                                                        : `${remaining.toFixed(1)}h left`}
                                                </span>
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            {emp.isFullLeave ? (
                                                `Approved Full Day Leave (${emp.leaveType || "Leave"})`
                                            ) : (
                                                `${emp.totalHoursInPeriod.toFixed(1)}h logged / ${totalWorkingCapacity.toFixed(1)}h capacity (${numDays} ${numDays === 1 ? "day" : "days"})${isOverloaded ? " — Overloaded!" : ""}`
                                            )}
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                        </div>

                        {/* Task pills / Leave info row */}
                        <div className="px-4 py-2.5 flex flex-wrap items-center gap-1.5">
                            {/* If on Leave with 0 tasks assigned */}
                            {emp.tasks.length === 0 && emp.isFullLeave && (
                                <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 py-0.5">
                                    <Palmtree className="w-3.5 h-3.5 text-rose-500" />
                                    <span className="font-medium">
                                        Approved Leave for selected date {emp.leaveType ? `(${emp.leaveType})` : ""}
                                    </span>
                                </div>
                            )}

                            {/* If no tasks and not on leave */}
                            {emp.tasks.length === 0 && !emp.isFullLeave && (
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground py-0.5">
                                    <Briefcase className="w-3.5 h-3.5 opacity-50" />
                                    <span>No tasks assigned on this date</span>
                                </div>
                            )}

                            {/* Task Pills */}
                            {emp.tasks.map(task => (
                                <TooltipProvider key={task._id + emp.name}>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <div
                                                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 cursor-pointer hover:border-blue-300 dark:hover:border-blue-600 hover:bg-blue-50/50 dark:hover:bg-blue-900/20 transition-all text-xs"
                                                onClick={() => onEdit?.(task._original)}
                                            >
                                                <span className="font-semibold text-blue-600 dark:text-blue-400">
                                                    {task.projectNumber || task.projectName}
                                                </span>
                                                <span className="text-gray-300 dark:text-gray-600">·</span>
                                                <span className={cn(
                                                    "px-1.5 py-0.5 rounded text-[10px] font-medium",
                                                    statusColors[task.status] || "bg-gray-100 text-gray-600"
                                                )}>
                                                    {task.status}
                                                </span>
                                                {(task.taskHoursInPeriod > 0 || task.qcHoursInPeriod > 0) && (
                                                    <>
                                                        <span className="text-gray-300 dark:text-gray-600">·</span>
                                                        <span className="font-medium text-gray-700 dark:text-gray-300">
                                                            {task.taskHoursInPeriod > 0 && task.qcHoursInPeriod > 0
                                                                ? `${task.taskHoursInPeriod.toFixed(1)}h + ${task.qcHoursInPeriod.toFixed(1)}h QC`
                                                                : task.taskHoursInPeriod > 0
                                                                    ? `${task.taskHoursInPeriod.toFixed(1)}h`
                                                                    : `${task.qcHoursInPeriod.toFixed(1)}h QC`}
                                                        </span>
                                                    </>
                                                )}
                                                {task.workType && (
                                                    <>
                                                        <span className="text-gray-300 dark:text-gray-600">·</span>
                                                        <span className="text-[10px] text-muted-foreground">{task.workType}</span>
                                                    </>
                                                )}
                                                {(() => {
                                                    const ids = task.teamIds || [];
                                                    if (!ids.length) return null;
                                                    const home = homeIdsOf(emp.id);
                                                    const lent = !ids.some((x) => home.includes(x));
                                                    const names = ids.map((x) => teamNameById.get(x)).filter(Boolean).join(", ");
                                                    const homeNames = home.map((x) => teamNameById.get(x)).filter(Boolean).join(", ");
                                                    return (
                                                        <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-semibold", lent ? "bg-amber-100 text-amber-800" : "bg-indigo-50 text-indigo-700")}
                                                            title={lent ? `Lent from ${homeNames || "no team"} to ${names}` : `Team: ${names}`}>
                                                            {lent ? `${names} · from ${homeNames || "no team"}` : names}
                                                        </span>
                                                    );
                                                })()}
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent side="top" className="max-w-[280px] p-3">
                                            <div className="space-y-1.5">
                                                <div className="font-semibold text-sm">{task.projectName}</div>
                                                <div className="text-[11px] text-muted-foreground">{task.clientName}</div>
                                                <div className="flex gap-3 text-[11px] pt-1 border-t border-border">
                                                    <span>Task: <strong>{task.taskHoursInPeriod.toFixed(1)}h</strong></span>
                                                    <span>QC: <strong>{task.qcHoursInPeriod.toFixed(1)}h</strong></span>
                                                    <span>Total (all): <strong>{task.totalTaskHours}h</strong></span>
                                                </div>
                                            </div>
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            ))}
                        </div>
                    </div>
                );
    };

    return (
        <div className="flex flex-col h-full min-h-0 overflow-hidden p-4">
            {/* Summary & Controls bar (Sticky at top) */}
            <div className="flex-shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 mb-3">
                {/* Left: Title & Count */}
                <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-gray-500 uppercase tracking-widest">
                        <User2 className="w-3.5 h-3.5" />
                        Employee Overview
                    </div>
                    <Badge variant="secondary" className="text-xs font-semibold">
                        {filteredEmployeeData.length} {filteredEmployeeData.length === 1 ? "Employee" : "Employees"}
                        {searchQuery && ` (filtered from ${employeeData.length})`}
                    </Badge>
                </div>

                {/* Center / Right: Search & Date Selector */}
                <div className="flex items-center gap-2.5">
                    {/* Employee Search Input */}
                    <div className="relative w-48 sm:w-60">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                            placeholder="Search employee, task, leave..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 rounded-lg shadow-sm focus-visible:ring-1"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery("")}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs p-0.5"
                                title="Clear search"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        )}
                    </div>

                    {/* Interactive Date & Range Picker */}
                    <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-2 bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-xs font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 shadow-sm"
                            >
                                <CalendarIcon className="w-3.5 h-3.5 text-blue-500" />
                                <span className="font-medium text-foreground">{dateDisplayLabel}</span>
                                <ChevronDown className="w-3 h-3 text-muted-foreground opacity-60 ml-0.5" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl rounded-2xl overflow-hidden" align="end">
                            {/* Mode toggle and Quick presets */}
                            <div className="p-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex items-center justify-between gap-3">
                                <div className="flex gap-1 p-1 bg-gray-200/70 dark:bg-gray-700/60 rounded-lg">
                                    <button
                                        type="button"
                                        onClick={() => setDateMode("single")}
                                        className={cn(
                                            "px-2.5 py-1 text-xs font-semibold rounded-md transition-all",
                                            dateMode === "single"
                                                ? "bg-white dark:bg-gray-900 text-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        Single Day
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDateMode("range")}
                                        className={cn(
                                            "px-2.5 py-1 text-xs font-semibold rounded-md transition-all",
                                            dateMode === "range"
                                                ? "bg-white dark:bg-gray-900 text-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        Date Range
                                    </button>
                                </div>

                                {/* Quick Presets */}
                                <div className="flex items-center gap-1">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-[11px] font-medium"
                                        onClick={() => {
                                            setDateMode("single");
                                            setSingleDate(startOfDay(new Date()));
                                            setIsCalendarOpen(false);
                                        }}
                                    >
                                        Today
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-[11px] font-medium"
                                        onClick={() => {
                                            setDateMode("single");
                                            setSingleDate(startOfDay(subDays(new Date(), 1)));
                                            setIsCalendarOpen(false);
                                        }}
                                    >
                                        Yesterday
                                    </Button>
                                </div>
                            </div>

                            {/* Calendar Component */}
                            <div className="p-2">
                                {dateMode === "single" ? (
                                    <Calendar
                                        mode="single"
                                        selected={singleDate}
                                        onSelect={(date) => {
                                            if (date) {
                                                setSingleDate(startOfDay(date));
                                                setIsCalendarOpen(false);
                                            }
                                        }}
                                        initialFocus
                                    />
                                ) : (
                                    <Calendar
                                        mode="range"
                                        selected={dateRange}
                                        onSelect={(range) => {
                                            if (range) {
                                                setDateRange(range);
                                            }
                                        }}
                                        numberOfMonths={2}
                                        initialFocus
                                    />
                                )}
                            </div>

                            {dateMode === "range" && (
                                <div className="p-2.5 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30 flex items-center justify-between">
                                    <span className="text-xs text-muted-foreground">
                                        {dateRange?.from ? format(dateRange.from, "MMM dd") : ""}
                                        {dateRange?.to ? ` - ${format(dateRange.to, "MMM dd, yyyy")}` : ""}
                                    </span>
                                    <Button
                                        size="sm"
                                        className="h-7 px-3 text-xs"
                                        onClick={() => setIsCalendarOpen(false)}
                                    >
                                        Apply Range
                                    </Button>
                                </div>
                            )}
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            {/* Availability controls: counts (click to filter), sort, group, team and work type */}
            <div className="flex-shrink-0 mb-3 flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                    {AVAIL_ORDER.map((k) => (
                        <button
                            key={k}
                            type="button"
                            onClick={() => setV({ avail: view.avail === k ? null : k })}
                            className={cn(
                                "rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all",
                                { free: "border-emerald-200 bg-emerald-50 text-emerald-700", partly: "border-sky-200 bg-sky-50 text-sky-700", booked: "border-amber-200 bg-amber-50 text-amber-800", over: "border-red-200 bg-red-50 text-red-700", leave: "border-rose-200 bg-rose-50 text-rose-700" }[k],
                                view.avail === k ? "ring-2 ring-offset-1 ring-current" : "opacity-90 hover:opacity-100"
                            )}
                            title={k === "free" ? "No booked hours in the selected period" : `Show only: ${AVAIL[k].label}`}
                        >
                            {availCounts[k] || 0} {AVAIL[k].label}
                        </button>
                    ))}
                    {view.avail && <button type="button" className="text-[11px] font-semibold text-blue-600 hover:underline" onClick={() => setV({ avail: null })}>Show all</button>}
                </div>

                <div className="ml-auto flex flex-wrap items-center gap-2">
                    {/* Team filter */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" className={cn("h-8 gap-1.5 text-xs font-semibold", Array.isArray(view.teams) && "border-blue-400 text-blue-700")}>
                                <Users className="h-3.5 w-3.5" />
                                {!Array.isArray(view.teams) ? "All teams" : view.teams.length === 0 ? "No teams" : `${view.teams.length} team${view.teams.length > 1 ? "s" : ""}`}
                                <ChevronDown className="h-3 w-3 opacity-60" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-64 p-2">
                            <div className="mb-1 flex items-center justify-between px-1 text-[11px] font-semibold">
                                <button type="button" className="text-blue-600 hover:underline" onClick={() => setV({ teams: null })}>All teams</button>
                                <button type="button" className="text-muted-foreground hover:underline" onClick={() => setV({ teams: [] })}>Clear</button>
                            </div>
                            <div className="max-h-64 overflow-y-auto">
                                {[...(allTeams || []).filter((t) => t.isActive !== false).map((t) => ({ id: idOf(t), name: t.name })).sort((a, b) => a.name.localeCompare(b.name)), { id: "__none__", name: "No team" }].map((t) => {
                                    const on = !Array.isArray(view.teams) || view.teams.includes(t.id);
                                    return (
                                        <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-muted">
                                            <input
                                                type="checkbox"
                                                className="h-4 w-4 accent-blue-600"
                                                checked={on}
                                                onChange={() => {
                                                    const all = [...(allTeams || []).filter((x) => x.isActive !== false).map(idOf), "__none__"];
                                                    const cur = Array.isArray(view.teams) ? view.teams : all;
                                                    const next = cur.includes(t.id) ? cur.filter((x) => x !== t.id) : [...cur, t.id];
                                                    setV({ teams: next.length === all.length ? null : next });
                                                }}
                                            />
                                            {t.name}
                                        </label>
                                    );
                                })}
                            </div>
                        </PopoverContent>
                    </Popover>

                    {/* Work type */}
                    <select
                        value={view.workType}
                        onChange={(e) => setV({ workType: e.target.value })}
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium"
                        title="Work type on the tasks (people with no task in the period are hidden while a work type is chosen)"
                    >
                        <option value="all">All work types</option>
                        {workTypes.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>

                    {/* Sort */}
                    <div className="flex items-center gap-1">
                        <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                        <select value={view.sort} onChange={(e) => setV({ sort: e.target.value })} className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium">
                            {SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                        </select>
                    </div>

                    {/* Group by team */}
                    <button
                        type="button"
                        onClick={() => setV({ groupByTeam: !view.groupByTeam })}
                        className={cn("h-8 rounded-md border px-2.5 text-xs font-semibold", view.groupByTeam ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-input bg-background text-muted-foreground")}
                    >
                        Group by team
                    </button>
                </div>
            </div>

            {/* Scrollable employee list container */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1.5 scrollbar-thin">
                {/* Empty search results message */}
            {filteredEmployeeData.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground bg-white dark:bg-gray-900/40 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                    <User2 className="w-8 h-8 mb-2 opacity-40" />
                    <p className="text-sm font-medium">{searchQuery ? <>No employees found matching &quot;{searchQuery}&quot;</> : "No employees match these filters"}</p>
                    <Button
                        variant="link"
                        size="sm"
                        onClick={() => { setSearchQuery(""); setV({ avail: null, workType: "all", teams: null }); }}
                        className="text-xs text-blue-600 dark:text-blue-400 mt-1"
                    >
                        Clear search &amp; filters
                    </Button>
                </div>
            )}

            {/* Team sections (or one flat list) */}
            {view.groupByTeam ? sections.map((sec) => {
                const tid = idOf(sec.team);
                const isCollapsed = (view.collapsed || []).includes(tid);
                const counts = countByAvailability(sec.entries.map((e) => e.emp), avail);
                const leaders = (sec.team.leaders || []).map((l) => [l?.firstName, l?.lastName].filter(Boolean).join(" ") || l?.name).filter(Boolean);
                return (
                    <section key={tid} className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800/30">
                        <button
                            type="button"
                            onClick={() => setV({ collapsed: isCollapsed ? view.collapsed.filter((x) => x !== tid) : [...(view.collapsed || []), tid] })}
                            className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left"
                        >
                            <ChevronRight className={cn("h-4 w-4 shrink-0 transition-transform", !isCollapsed && "rotate-90")} />
                            <Users className="h-4 w-4 text-indigo-500" />
                            <span className="text-sm font-extrabold uppercase tracking-wide">{sec.team.name}</span>
                            <span className="text-xs text-muted-foreground">{sec.entries.length} {sec.entries.length === 1 ? "person" : "people"}</span>
                            {leaders.length > 0 && <span className="flex items-center gap-1 text-[11px] text-amber-700"><Star className="h-3 w-3 fill-amber-500 text-amber-500" />{leaders.join(", ")}</span>}
                            <span className="ml-auto flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                                {AVAIL_ORDER.filter((k) => counts[k] > 0).map((k) => (
                                    <span key={k} className={cn("rounded-full px-2 py-0.5", { free: "bg-emerald-100 text-emerald-700", partly: "bg-sky-100 text-sky-700", booked: "bg-amber-100 text-amber-800", over: "bg-red-100 text-red-700", leave: "bg-rose-100 text-rose-700" }[k])}>{counts[k]} {AVAIL[k].label.toLowerCase()}</span>
                                ))}
                            </span>
                        </button>
                        {!isCollapsed && (
                            <div className="space-y-2 px-3 pb-3">
                                {sec.entries.map((en) => renderCard(en.emp, { notes: en.notes, key: `${tid}:${en.emp.name}` }))}
                            </div>
                        )}
                    </section>
                );
            }) : flatEntries
                .filter((en) => !view.avail || (avail.get(en.emp.name) || {}).key === view.avail)
                .map((en) => renderCard(en.emp, { key: en.emp.name }))}
            </div>
        </div>
    );
}
