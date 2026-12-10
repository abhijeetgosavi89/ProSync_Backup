"use client";

import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { PostCall, GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import {
  Spinner,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Select,
  SelectItem,
  Input,
} from "@heroui/react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
  User,
  X,
  CalendarDays,
  AlertCircle,
  CheckCircle2,
  Sun,
} from "lucide-react";
import moment from "moment";
import { formatDateForCSV, istDateKey } from "@/app/utilities/dateUtils";
import {
  LEAVE_CATEGORY_META,
  leaveCategoryOf,
  fmtHours,
  expandEventPerDay,
} from "./leaveDisplay";

const FullCalendarWrapper = dynamic(() => import("./FullCalendarWrapper"), {
  ssr: false,
  loading: () => (
    <div className="h-[620px] flex items-center justify-center">
      <Spinner size="lg" label="Loading Calendar..." />
    </div>
  ),
});

const initialsOf = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "?";

const formatShortRange = (fromKey, toKey) => {
  if (!fromKey) return "—";
  const a = moment(fromKey, "YYYY-MM-DD");
  const b = toKey ? moment(toKey, "YYYY-MM-DD") : a;
  if (!a.isValid()) return fromKey;
  if (!b.isValid() || a.isSame(b, "day")) return a.format("MMM D, YYYY");
  if (a.year() === b.year() && a.month() === b.month()) {
    return `${a.format("MMM D")} – ${b.format("D, YYYY")}`;
  }
  if (a.year() === b.year()) {
    return `${a.format("MMM D")} – ${b.format("MMM D, YYYY")}`;
  }
  return `${a.format("MMM D, YYYY")} – ${b.format("MMM D, YYYY")}`;
};

const daySpanCount = (fromKey, toKey) => {
  if (!fromKey || !toKey) return 1;
  const diff = moment(toKey, "YYYY-MM-DD").diff(moment(fromKey, "YYYY-MM-DD"), "days");
  return Number.isFinite(diff) && diff >= 0 ? diff + 1 : 1;
};

function CalendarPage() {
  const user = useSelector((state) => state.user.user);
  const darkMode = useSelector((state) => state.user.darkMode);

  const calendarRef = useRef(null);
  const [leaveData, setLeaveData] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(false);

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [filter, setFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState("dayGridMonth"); // "dayGridMonth" | "dayGridWeek" | "day"
  const [activeDate, setActiveDate] = useState(() => moment().format("YYYY-MM-DD"));
  const [calendarTitle, setCalendarTitle] = useState(() => moment().format("MMMM YYYY"));

  const isPrivileged = useMemo(() => {
    const role = String(user?.userRole || "").trim().toLowerCase();
    return ["super", "admin", "super developer", "super admin"].includes(role);
  }, [user?.userRole]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [calRes, holRes] = await Promise.allSettled([
        PostCall("calendar-data", {}, user.token),
        GetCall("/special-holidays/v2/list", "", user.token),
      ]);

      if (calRes.status === "fulfilled" && calRes.value?.status === 200) {
        const data = calRes.value?.data?.calendarData ?? [];
        const enhancedData = data.map((d, idx) => {
          const ext = d.extendedProps || {};
          const employeeName = ext.employeeName || d.title?.split(" - ")[0] || "Unknown";
          const rawReason = ext.leaveType || d.title?.split(" - ")[1]?.replace(/\s*\([^)]*\)\s*$/, "") || "Approved";
          const durationType =
            ext.durationType ||
            (/half day/i.test(d.title || "")
              ? "Half Day"
              : /short leave/i.test(d.title || "")
                ? "Short Leave"
                : "Full Day");
          const isTimeBased =
            ext.isTimeBased ?? (durationType === "Half Day" || durationType === "Short Leave");
          const hours =
            Number(ext.hours) > 0
              ? Number(ext.hours)
              : durationType === "Half Day"
                ? 4.5
                : durationType === "Short Leave"
                  ? 2
                  : 9;

          const category = leaveCategoryOf({
            leaveType: rawReason,
            durationType,
            title: d.title,
          });
          const palette = LEAVE_CATEGORY_META[category] || LEAVE_CATEGORY_META.approved;

          const startDateKey = ext.localFromDate || istDateKey(d.start);
          const endDateKey = ext.localToDate || istDateKey(d.end) || startDateKey;
          // FullCalendar treats `end` as exclusive for all-day events: always add 1 day for multi-day spans
          const calendarEnd =
            !isTimeBased && endDateKey && endDateKey >= startDateKey
              ? moment(endDateKey, "YYYY-MM-DD").add(1, "day").format("YYYY-MM-DD")
              : endDateKey;

          const durationLabel =
            durationType === "Half Day"
              ? `Half Day (${fmtHours(hours)})`
              : durationType === "Short Leave"
                ? `Short Leave (${fmtHours(hours)})`
                : `Full Day (${fmtHours(hours)})`;

          return {
            id: d.id || `leave-${idx}-${startDateKey}`,
            title: `${employeeName} · ${palette.label}`,
            start: startDateKey,
            end: calendarEnd,
            backgroundColor: "transparent",
            borderColor: "transparent",
            textColor: darkMode ? palette.darkText : palette.text,
            allDay: true,
            extendedProps: {
              type: "leave",
              category,
              palette,
              employeeId: ext.employeeId || null,
              employeeName,
              leaveType: rawReason,
              categoryLabel: palette.label,
              durationType,
              hours,
              duration: durationLabel,
              description: ext.description || d.description || "",
              status: ext.status || "Approved",
              isTimeBased,
              localFromDate: startDateKey,
              localToDate: endDateKey,
              originalData: d,
            },
          };
        });
        setLeaveData(enhancedData);
      } else {
        setLeaveData([]);
      }

      if (holRes.status === "fulfilled" && holRes.value?.status === 200) {
        setHolidays(holRes.value?.data?.holidays || []);
      }
    } catch (error) {
      console.error("[Calendar] Load error:", error);
    } finally {
      setLoading(false);
    }
  }, [user?.token, darkMode]);

  useEffect(() => {
    if (user?.token) fetchAll();
  }, [fetchAll, user?.token]);

  // Expand holidays across previous, current, and next year for recurring holidays
  const holidayEvents = useMemo(() => {
    const nowYear = moment().year();
    const palette = LEAVE_CATEGORY_META.holiday;
    const expanded = holidays.flatMap((h) =>
      h.isRecurring
        ? [nowYear - 1, nowYear, nowYear + 1].map((y) => ({
            ...h,
            date: moment(h.date).year(y).toISOString(),
            _occ: y,
          }))
        : [h]
    );
    return expanded.map((h) => {
      const dateKey = formatDateForCSV(h.date);
      return {
        id: `holiday-${h._id}${h._occ ? `-${h._occ}` : ""}`,
        title: h.name,
        start: dateKey,
        end: dateKey,
        backgroundColor: "transparent",
        borderColor: "transparent",
        textColor: darkMode ? palette.darkText : palette.text,
        allDay: true,
        extendedProps: {
          type: "holiday",
          category: "holiday",
          palette,
          holidayName: h.name,
          description: h.description || "",
          isRecurring: !!h.isRecurring,
          blocksLeave: !!h.blocksLeave,
          localFromDate: dateKey,
          localToDate: dateKey,
        },
      };
    });
  }, [holidays, darkMode]);

  // Visibility-scoped leaves (Super / Admin see all; employees see own leaves)
  const visibleLeaves = useMemo(() => {
    if (isPrivileged) return leaveData;
    const myId = String(user?._id || "");
    const myName = (user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`).trim().toLowerCase();
    return leaveData.filter((ev) => {
      if (myId && ev.extendedProps?.employeeId && String(ev.extendedProps.employeeId) === myId) return true;
      return String(ev.extendedProps?.employeeName || "").trim().toLowerCase() === myName;
    });
  }, [leaveData, isPrivileged, user]);

  // KPI counters based on visible leaves
  const stats = useMemo(() => {
    let approved = 0;
    let shortLeave = 0;
    let emergency = 0;
    for (const ev of visibleLeaves) {
      const cat = ev.extendedProps?.category;
      if (cat === "short") shortLeave++;
      else if (cat === "emergency") emergency++;
      else approved++;
    }
    return {
      total: visibleLeaves.length,
      approved,
      shortLeave,
      emergency,
      holidays: holidays.length,
    };
  }, [visibleLeaves, holidays.length]);

  // Apply category filter + employee search
  const filteredLeaveEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return visibleLeaves.filter((ev) => {
      const ext = ev.extendedProps || {};
      const matchesFilter =
        filter === "all" ||
        (filter === "approved" && ext.category === "approved") ||
        (filter === "short" && ext.category === "short") ||
        (filter === "emergency" && ext.category === "emergency") ||
        (filter === "halfDay" && ext.durationType === "Half Day");
      if (!matchesFilter) return false;
      if (!q) return true;
      return (
        String(ext.employeeName || "").toLowerCase().includes(q) ||
        String(ext.leaveType || "").toLowerCase().includes(q) ||
        String(ext.description || "").toLowerCase().includes(q)
      );
    });
  }, [visibleLeaves, filter, searchTerm]);

  const allEvents = useMemo(() => {
    if (filter === "holidays") return holidayEvents;
    if (filter === "all") return [...filteredLeaveEvents, ...holidayEvents];
    return filteredLeaveEvents;
  }, [filteredLeaveEvents, holidayEvents, filter]);

  // Expand multi-day leaves into per-day entries for the calendar grid so employee names show on every day
  const calendarGridEvents = useMemo(
    () => allEvents.flatMap((ev) => (ev.extendedProps?.type === "holiday" ? [ev] : expandEventPerDay(ev))),
    [allEvents]
  );

  // Sync FullCalendar view & activeDate when viewMode changes between Month and Week
  useEffect(() => {
    if (viewMode === "day") return;
    const api = calendarRef.current?.getApi?.();
    if (!api) return;
    if (api.view.type !== viewMode) api.changeView(viewMode, activeDate);
    setCalendarTitle(api.view.title);
  }, [viewMode, activeDate]);

  // Title helper for Day view
  const displayTitle = useMemo(() => {
    if (viewMode === "day") {
      return moment(activeDate, "YYYY-MM-DD").format("dddd, MMMM D, YYYY");
    }
    return calendarTitle;
  }, [viewMode, activeDate, calendarTitle]);

  // Navigation controls
  const navigate = (dir) => {
    if (viewMode === "day") {
      const next =
        dir === "today"
          ? moment().format("YYYY-MM-DD")
          : moment(activeDate, "YYYY-MM-DD")
              .add(dir === "next" ? 1 : -1, "day")
              .format("YYYY-MM-DD");
      setActiveDate(next);
      return;
    }
    const api = calendarRef.current?.getApi?.();
    if (!api) return;
    if (dir === "prev") api.prev();
    else if (dir === "next") api.next();
    else api.today();
    setActiveDate(moment(api.getDate()).format("YYYY-MM-DD"));
    setCalendarTitle(api.view.title);
  };

  const switchView = (nextView) => {
    setViewMode(nextView);
    if (nextView !== "day") {
      setTimeout(() => {
        const api = calendarRef.current?.getApi?.();
        if (api) {
          api.changeView(nextView, activeDate);
          setCalendarTitle(api.view.title);
        }
      }, 0);
    }
  };

  const openDayViewFor = (dateStr) => {
    if (!dateStr) return;
    setActiveDate(dateStr.slice(0, 10));
    setViewMode("day");
  };

  const handleEventClick = (clickInfo) => {
    const ev = clickInfo.event;
    setSelectedEvent({
      title: ev.title,
      startStr: ev.startStr,
      backgroundColor: ev.backgroundColor,
      borderColor: ev.borderColor,
      extendedProps: ev.extendedProps,
    });
    setIsModalOpen(true);
  };

  const openEventModal = (eventObj) => {
    setSelectedEvent(eventObj);
    setIsModalOpen(true);
  };

  // Leaves & holidays active on a specific YYYY-MM-DD date (for Per-Day view & week strip)
  const eventsOnDate = useCallback(
    (dateKey) => {
      const leaves = [];
      const dayHolidays = [];
      for (const ev of allEvents) {
        const ext = ev.extendedProps || {};
        const from = ext.localFromDate || ev.start;
        const to = ext.localToDate || from;
        if (dateKey >= from && dateKey <= to) {
          if (ext.type === "holiday") dayHolidays.push(ev);
          else leaves.push(ev);
        }
      }
      return { leaves, holidays: dayHolidays };
    },
    [allEvents]
  );

  // Per-Day view computed data
  const dayViewData = useMemo(() => {
    if (viewMode !== "day") return null;
    const { leaves, holidays: dayHolidays } = eventsOnDate(activeDate);
    const grouped = {
      short: leaves.filter((l) => l.extendedProps.category === "short"),
      emergency: leaves.filter((l) => l.extendedProps.category === "emergency"),
      approved: leaves.filter((l) => l.extendedProps.category === "approved"),
    };
    const m = moment(activeDate, "YYYY-MM-DD");
    const weekStart = m.clone().startOf("week");
    const weekStrip = Array.from({ length: 7 }, (_, i) => {
      const d = weekStart.clone().add(i, "days");
      const key = d.format("YYYY-MM-DD");
      const info = eventsOnDate(key);
      return {
        key,
        dow: d.format("ddd"),
        num: d.format("D"),
        isToday: key === moment().format("YYYY-MM-DD"),
        isSelected: key === activeDate,
        isWeekend: d.day() === 0 || d.day() === 6,
        count: info.leaves.length,
        hasHoliday: info.holidays.length > 0,
        categories: [...new Set(info.leaves.map((x) => x.extendedProps.category))],
      };
    });
    return {
      dateMoment: m,
      isWeekend: m.day() === 0 || m.day() === 6,
      isToday: activeDate === moment().format("YYYY-MM-DD"),
      total: leaves.length,
      holidays: dayHolidays,
      grouped,
      weekStrip,
    };
  }, [viewMode, activeDate, eventsOnDate]);

  // Custom FullCalendar event pill: light pastel surface, soft outer hairline border, 3px left accent bar, crisp text
  const renderEventContent = (eventInfo) => {
    const ext = eventInfo.event.extendedProps || {};
    const palette = ext.palette || LEAVE_CATEGORY_META.approved;
    const isHoliday = ext.type === "holiday";
    const bg = darkMode ? palette.darkBg : palette.bg;
    const fg = darkMode ? palette.darkText : palette.text;
    const bd = darkMode ? palette.darkBorder : palette.border;
    const dayBadge = !isHoliday && ext.totalDays > 1 ? `Day ${ext.dayIndex}/${ext.totalDays}` : "";

    return (
      <div
        className="w-full flex items-center gap-1.5 px-2 py-[2.5px] rounded-[5px] overflow-hidden text-[11.5px] leading-snug font-medium transition-all"
        style={{
          backgroundColor: bg,
          color: fg,
          border: `1px solid ${bd}`,
          borderLeft: `3px solid ${palette.accent}`,
        }}
        title={
          isHoliday
            ? `Holiday: ${ext.holidayName}${ext.description ? ` — ${ext.description}` : ""}`
            : `${ext.employeeName} · ${ext.leaveType} (${ext.duration})${dayBadge ? ` · ${dayBadge}` : ""}${ext.description ? `\n${ext.description}` : ""}`
        }
      >
        {isHoliday ? (
          <Sparkles className="w-3 h-3 shrink-0 opacity-85" />
        ) : ext.isTimeBased ? (
          <Clock className="w-3 h-3 shrink-0 opacity-75" />
        ) : null}
        <span className="truncate font-semibold">
          {isHoliday ? ext.holidayName : ext.employeeName}
        </span>
        {!isHoliday && ext.isTimeBased && (
          <span className="ml-auto shrink-0 text-[10px] font-bold opacity-80 tabular-nums">
            {fmtHours(ext.hours)}
          </span>
        )}
      </div>
    );
  };

  const statPills = [
    {
      key: "all",
      label: "All Leaves",
      count: stats.total,
      dot: "#3B82F6",
      activeCls: "ring-2 ring-blue-500/40 border-blue-400 bg-blue-50/70 dark:bg-blue-950/40",
    },
    {
      key: "approved",
      label: "Approved",
      count: stats.approved,
      dot: LEAVE_CATEGORY_META.approved.accent,
      activeCls: "ring-2 ring-emerald-500/40 border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40",
    },
    {
      key: "short",
      label: "Short Leave",
      count: stats.shortLeave,
      dot: LEAVE_CATEGORY_META.short.accent,
      activeCls: "ring-2 ring-yellow-500/40 border-yellow-400 bg-yellow-50/70 dark:bg-yellow-950/40",
    },
    {
      key: "emergency",
      label: "Emergency",
      count: stats.emergency,
      dot: LEAVE_CATEGORY_META.emergency.accent,
      activeCls: "ring-2 ring-orange-500/40 border-orange-400 bg-orange-50/70 dark:bg-orange-950/40",
    },
    {
      key: "holidays",
      label: "Holidays",
      count: stats.holidays,
      dot: LEAVE_CATEGORY_META.holiday.accent,
      activeCls: "ring-2 ring-rose-500/40 border-rose-400 bg-rose-50/70 dark:bg-rose-950/40",
    },
  ];

  const selExt = selectedEvent?.extendedProps || {};
  const selPalette = selExt.palette || LEAVE_CATEGORY_META.approved;

  return (
    <div className="p-3 md:p-5 space-y-4 max-w-[1600px] mx-auto">
      {/* ── Top Header + Interactive KPI Pills ── */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Leave Calendar
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track approved leaves, short leaves, emergencies, and company holidays
              </p>
            </div>
          </div>

          {/* Color Legend (matches Yellow / Orange / Green palette) */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              LEAVE_CATEGORY_META.short,
              LEAVE_CATEGORY_META.emergency,
              LEAVE_CATEGORY_META.approved,
              LEAVE_CATEGORY_META.holiday,
            ].map((m) => (
              <span
                key={m.key}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: darkMode ? m.darkBg : m.bg,
                  color: darkMode ? m.darkText : m.text,
                  border: `1px solid ${darkMode ? m.darkBorder : m.border}`,
                  borderLeft: `3px solid ${m.accent}`,
                }}
              >
                {m.label}
              </span>
            ))}
          </div>
        </div>

        {/* Clickable KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {statPills.map((s) => {
            const active = filter === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setFilter(active && s.key !== "all" ? "all" : s.key)}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? s.activeCls
                    : "border-slate-200/80 dark:border-gray-800 bg-slate-50/50 dark:bg-gray-800/40 hover:bg-slate-100/70 dark:hover:bg-gray-800"
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: s.dot }} />
                  {s.label}
                </span>
                <span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {s.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Main Calendar Card with Unified Toolbar ── */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm overflow-hidden">
        {/* Unified Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200/80 dark:border-gray-800 bg-slate-50/60 dark:bg-gray-900/80">
          {/* Left: Navigation + Active Period Title */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => navigate("prev")}
                aria-label="Previous"
                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate("today")}
                className="h-7 px-2.5 rounded-md text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => navigate("next")}
                aria-label="Next"
                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight ml-1">
              {displayTitle}
            </h3>
          </div>

          {/* Right: Search + Category Filter + View Switcher + Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48 sm:w-56">
              <Input
                size="sm"
                placeholder="Search employee or note..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                startContent={<Search className="w-3.5 h-3.5 text-slate-400" />}
                endContent={
                  searchTerm ? (
                    <button
                      type="button"
                      onClick={() => setSearchTerm("")}
                      className="text-slate-400 hover:text-slate-600"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : null
                }
                classNames={{
                  inputWrapper: "h-8 min-h-8 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 shadow-none",
                }}
              />
            </div>

            <Select
              aria-label="Filter leaves"
              size="sm"
              className="w-36"
              selectedKeys={[filter]}
              onSelectionChange={(keys) => {
                const k = Array.from(keys)[0];
                if (k) setFilter(k);
              }}
              classNames={{
                trigger: "h-8 min-h-8 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 shadow-none",
              }}
            >
              <SelectItem key="all">All Leaves</SelectItem>
              <SelectItem key="approved">Approved</SelectItem>
              <SelectItem key="short">Short Leave</SelectItem>
              <SelectItem key="emergency">Emergency</SelectItem>
              <SelectItem key="halfDay">Half Day</SelectItem>
              <SelectItem key="holidays">Holidays Only</SelectItem>
            </Select>

            {/* Segmented Month / Week / Day View Switcher */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-0.5 shadow-2xs"
              role="tablist"
              aria-label="Calendar view"
            >
              {[
                { key: "dayGridMonth", label: "Month" },
                { key: "dayGridWeek", label: "Week" },
                { key: "day", label: "Day" },
              ].map((v) => {
                const active = viewMode === v.key;
                return (
                  <button
                    key={v.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchView(v.key)}
                    className={`h-7 px-3 rounded-md text-xs font-semibold transition-all ${
                      active
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={fetchAll}
              disabled={loading}
              title="Refresh calendar"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Calendar Body */}
        {loading ? (
          <div className="flex justify-center items-center h-[600px]">
            <Spinner classNames={{ label: "text-foreground mt-3" }} label="Loading leave schedule..." size="lg" />
          </div>
        ) : viewMode === "day" && dayViewData ? (
          /* ── Dedicated Per-Day View ── */
          <div className="p-4 md:p-6 space-y-5 min-h-[580px]">
            {/* 7-day quick selector strip */}
            <div className="grid grid-cols-7 gap-2">
              {dayViewData.weekStrip.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setActiveDate(d.key)}
                  className={`flex flex-col items-center justify-center rounded-xl border py-2 px-1 transition-all ${
                    d.isSelected
                      ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900 shadow-sm"
                      : d.isToday
                        ? "border-blue-300 bg-blue-50/70 text-blue-900 dark:border-blue-700 dark:bg-blue-950/30 dark:text-blue-200"
                        : d.isWeekend
                          ? "border-slate-200/70 bg-slate-50/80 text-slate-400 dark:border-gray-800 dark:bg-gray-800/30 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800"
                          : "border-slate-200/80 bg-white dark:border-gray-800 dark:bg-gray-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-gray-800"
                  }`}
                >
                  <span className="text-[10px] uppercase tracking-wider font-semibold opacity-75">{d.dow}</span>
                  <span className="text-base font-bold tabular-nums leading-snug">{d.num}</span>
                  <div className="mt-1 flex items-center gap-1 h-2">
                    {d.hasHoliday && (
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: LEAVE_CATEGORY_META.holiday.accent }} />
                    )}
                    {d.categories.map((cat) => (
                      <span
                        key={cat}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: (LEAVE_CATEGORY_META[cat] || LEAVE_CATEGORY_META.approved).accent }}
                      />
                    ))}
                    {!d.hasHoliday && d.categories.length === 0 && <span className="text-[9px] opacity-40">·</span>}
                  </div>
                </button>
              ))}
            </div>

            {/* Day Overview Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-gray-800 bg-slate-50/70 dark:bg-gray-800/40 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {dayViewData.dateMoment.format("dddd, D MMM YYYY")}
                </span>
                {dayViewData.isToday && (
                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">Today</span>
                )}
                {dayViewData.isWeekend && (
                  <span className="rounded-full bg-slate-200 dark:bg-gray-700 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    Weekend
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {dayViewData.total} {dayViewData.total === 1 ? "person" : "people"} on leave
                </span>
                {dayViewData.grouped.short.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: LEAVE_CATEGORY_META.short.accent }} />
                    {dayViewData.grouped.short.length} Short
                  </span>
                )}
                {dayViewData.grouped.emergency.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: LEAVE_CATEGORY_META.emergency.accent }} />
                    {dayViewData.grouped.emergency.length} Emergency
                  </span>
                )}
                {dayViewData.grouped.approved.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: LEAVE_CATEGORY_META.approved.accent }} />
                    {dayViewData.grouped.approved.length} Approved
                  </span>
                )}
              </div>
            </div>

            {/* Special Holiday Banners */}
            {dayViewData.holidays.length > 0 && (
              <div className="space-y-2">
                {dayViewData.holidays.map((h) => {
                  const p = LEAVE_CATEGORY_META.holiday;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => openEventModal(h)}
                      className="w-full text-left flex items-center gap-3 rounded-xl px-4 py-3 transition-all hover:brightness-95"
                      style={{
                        backgroundColor: darkMode ? p.darkBg : p.bg,
                        color: darkMode ? p.darkText : p.text,
                        borderLeft: `4px solid ${p.accent}`,
                      }}
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold">{h.extendedProps.holidayName}</p>
                        {h.extendedProps.description && (
                          <p className="text-xs opacity-80 truncate">{h.extendedProps.description}</p>
                        )}
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/60 dark:bg-black/20">
                        Special Holiday
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Empty State or Categorized Leave Cards */}
            {dayViewData.total === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-dashed border-slate-200 dark:border-gray-800 bg-slate-50/40 dark:bg-gray-800/20">
                <div className="h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
                  <Sun className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No leaves scheduled for this day
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                  {searchTerm || filter !== "all"
                    ? "Try clearing your search or category filter to see all scheduled leaves."
                    : "Full attendance expected — use the strip above to inspect another day."}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {[
                  { key: "short", items: dayViewData.grouped.short, meta: LEAVE_CATEGORY_META.short, Icon: Clock },
                  { key: "emergency", items: dayViewData.grouped.emergency, meta: LEAVE_CATEGORY_META.emergency, Icon: AlertCircle },
                  { key: "approved", items: dayViewData.grouped.approved, meta: LEAVE_CATEGORY_META.approved, Icon: CheckCircle2 },
                ]
                  .filter((sec) => sec.items.length > 0)
                  .map(({ key, items, meta, Icon }) => (
                    <section key={key} className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.accent }} />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          {meta.label}
                        </h4>
                        <span className="text-[11px] font-semibold text-slate-400">({items.length})</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {items.map((ev) => {
                          const ext = ev.extendedProps;
                          const days = daySpanCount(ext.localFromDate, ext.localToDate);
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => openEventModal(ev)}
                              className="group text-left rounded-xl border border-slate-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 transition-all hover:shadow-md hover:-translate-y-0.5 flex items-start gap-3"
                              style={{ borderLeft: `4px solid ${meta.accent}` }}
                            >
                              <div
                                className="h-9 w-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold"
                                style={{
                                  backgroundColor: darkMode ? meta.darkBg : meta.bg,
                                  color: darkMode ? meta.darkText : meta.text,
                                }}
                              >
                                {initialsOf(ext.employeeName)}
                              </div>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                    {ext.employeeName}
                                  </p>
                                  <span
                                    className="shrink-0 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                                    style={{
                                      backgroundColor: darkMode ? meta.darkBg : meta.bg,
                                      color: darkMode ? meta.darkText : meta.text,
                                    }}
                                  >
                                    <Icon className="w-2.5 h-2.5" />
                                    {ext.isTimeBased ? fmtHours(ext.hours) : `${days}d`}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-medium text-slate-700 dark:text-slate-300">{ext.leaveType}</span>
                                  <span>·</span>
                                  <span>{ext.duration}</span>
                                  {days > 1 && (
                                    <>
                                      <span>·</span>
                                      <span>{formatShortRange(ext.localFromDate, ext.localToDate)}</span>
                                    </>
                                  )}
                                </div>

                                {ext.description && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 pt-0.5">
                                    {ext.description}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
              </div>
            )}
          </div>
        ) : (
          /* ── Month & Week Grid Views ── */
          <div className="p-2 sm:p-3">
            <FullCalendarWrapper
              ref={calendarRef}
              initialView={viewMode}
              initialDate={activeDate}
              events={calendarGridEvents}
              height={680}
              headerToolbar={false}
              datesSet={(arg) => {
                setCalendarTitle(arg.view.title);
                const mid = moment(arg.view.currentStart).format("YYYY-MM-DD");
                if (viewMode !== "day") {
                  // keep activeDate synced when navigating months/weeks
                  setActiveDate((prev) =>
                    moment(prev, "YYYY-MM-DD").isBetween(arg.start, arg.end, "day", "[)") ? prev : mid
                  );
                }
              }}
              eventClick={handleEventClick}
              dateClick={(info) => openDayViewFor(info.dateStr)}
              navLinks={true}
              navLinkDayClick={(date) => openDayViewFor(moment(date).format("YYYY-MM-DD"))}
              eventContent={renderEventContent}
              dayMaxEvents={4}
              moreLinkClick={(info) => {
                openDayViewFor(moment(info.date).format("YYYY-MM-DD"));
                return "none";
              }}
              selectable={false}
              eventDisplay="block"
              timeZone="Asia/Kolkata"
              firstDay={0}
              fixedWeekCount={false}
              className={`prosync-leave-calendar ${darkMode ? "dark-theme" : "light-theme"}`}
            />
          </div>
        )}
      </div>

      {/* ── Event Detail Modal ── */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} size="md" backdrop="blur">
        <ModalContent>
          <ModalHeader className="border-b border-slate-100 dark:border-gray-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div
                className="h-8 w-8 rounded-lg flex items-center justify-center"
                style={{
                  backgroundColor: darkMode ? selPalette.darkBg : selPalette.bg,
                  color: darkMode ? selPalette.darkText : selPalette.text,
                }}
              >
                {selExt.type === "holiday" ? <Sparkles className="w-4 h-4" /> : <User className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="text-base font-bold leading-tight">
                  {selExt.type === "holiday" ? "Company Holiday" : "Leave Details"}
                </h3>
                <p className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  {selPalette.label}
                </p>
              </div>
            </div>
          </ModalHeader>

          <ModalBody className="py-4">
            {selectedEvent && (
              <div className="space-y-4">
                {/* Summary Banner */}
                <div
                  className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                  style={{
                    backgroundColor: darkMode ? selPalette.darkBg : selPalette.bg,
                    color: darkMode ? selPalette.darkText : selPalette.text,
                    borderLeft: `4px solid ${selPalette.accent}`,
                  }}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-base truncate">
                      {selExt.type === "holiday" ? selExt.holidayName : selExt.employeeName}
                    </p>
                    <p className="text-xs opacity-85">
                      {selExt.type === "holiday"
                        ? selExt.isRecurring
                          ? "Annual recurring holiday"
                          : "Special holiday"
                        : `${selExt.leaveType} · ${selExt.status || "Approved"}`}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-white/70 dark:bg-black/25 px-2.5 py-1 text-[11px] font-bold">
                    {selPalette.label}
                  </span>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200/80 dark:border-gray-800 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Date</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{formatShortRange(selExt.localFromDate, selExt.localToDate)}</span>
                    </p>
                  </div>

                  {selExt.type !== "holiday" ? (
                    <div className="rounded-xl border border-slate-200/80 dark:border-gray-800 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Duration</p>
                      <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{selExt.duration}</span>
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200/80 dark:border-gray-800 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Leave Policy</p>
                      <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {selExt.blocksLeave ? "Leave blocked" : "Observance"}
                      </p>
                    </div>
                  )}
                </div>

                {selExt.description && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-gray-800 bg-slate-50/60 dark:bg-gray-800/40 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Notes</p>
                    <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {selExt.description}
                    </p>
                  </div>
                )}
              </div>
            )}
          </ModalBody>

          <ModalFooter className="border-t border-slate-100 dark:border-gray-800 pt-3">
            {selExt.localFromDate && viewMode !== "day" && (
              <Button
                size="sm"
                variant="flat"
                onPress={() => {
                  setIsModalOpen(false);
                  openDayViewFor(selExt.localFromDate);
                }}
              >
                Open Day View
              </Button>
            )}
            <Button size="sm" color="primary" onPress={() => setIsModalOpen(false)}>
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ── Refined FullCalendar Theme Styling ── */}
      <style jsx global>{`
        .prosync-leave-calendar.fc {
          font-family: inherit;
          --fc-border-color: #e2e8f0;
          --fc-today-bg-color: rgba(59, 130, 246, 0.06);
          --fc-neutral-bg-color: #f8fafc;
          --fc-page-bg-color: transparent;
        }
        .dark .prosync-leave-calendar.fc,
        .prosync-leave-calendar.dark-theme.fc {
          --fc-border-color: #1f2937;
          --fc-today-bg-color: rgba(59, 130, 246, 0.12);
          --fc-neutral-bg-color: #111827;
        }
        .prosync-leave-calendar .fc-scrollgrid {
          border-radius: 12px !important;
          overflow: hidden;
          border-color: var(--fc-border-color) !important;
        }
        .prosync-leave-calendar .fc-col-header-cell {
          padding: 10px 0 !important;
          background: #f8fafc;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #64748b;
        }
        .dark .prosync-leave-calendar .fc-col-header-cell,
        .prosync-leave-calendar.dark-theme .fc-col-header-cell {
          background: #111827;
          color: #94a3b8;
        }
        .prosync-leave-calendar .fc-daygrid-day-top {
          padding: 4px 6px 2px;
        }
        .prosync-leave-calendar .fc-daygrid-day-number {
          font-size: 12px;
          font-weight: 600;
          color: #475569;
          width: 26px;
          height: 26px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 9999px;
          transition: background-color 0.15s ease;
        }
        .prosync-leave-calendar .fc-daygrid-day-number:hover {
          background-color: rgba(148, 163, 184, 0.18);
          text-decoration: none;
        }
        .dark .prosync-leave-calendar .fc-daygrid-day-number,
        .prosync-leave-calendar.dark-theme .fc-daygrid-day-number {
          color: #cbd5e1;
        }
        .prosync-leave-calendar .fc-day-today {
          background-color: rgba(59, 130, 246, 0.05) !important;
        }
        .dark .prosync-leave-calendar .fc-day-today,
        .prosync-leave-calendar.dark-theme .fc-day-today {
          background-color: rgba(59, 130, 246, 0.11) !important;
        }
        .prosync-leave-calendar .fc-day-today .fc-daygrid-day-number {
          background-color: #2563eb !important;
          color: #ffffff !important;
          font-weight: 700;
        }
        .prosync-leave-calendar .fc-day-sat,
        .prosync-leave-calendar .fc-day-sun {
          background-color: rgba(148, 163, 184, 0.06);
        }
        .prosync-leave-calendar .fc-daygrid-day-frame {
          cursor: pointer;
          min-height: 98px;
          padding-bottom: 4px;
        }
        .prosync-leave-calendar .fc-daygrid-event-harness {
          margin: 2px 3px !important;
        }
        .prosync-leave-calendar .fc-event,
        .prosync-leave-calendar .fc-daygrid-event {
          background: transparent !important;
          border: none !important;
          padding: 0 !important;
          margin: 0 !important;
          box-shadow: none !important;
          cursor: pointer;
        }
        .prosync-leave-calendar .fc-event:hover > div {
          filter: brightness(0.95);
          transform: translateY(-0.5px);
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
        }
        .prosync-leave-calendar .fc-daygrid-more-link {
          font-size: 11px !important;
          font-weight: 700 !important;
          color: #2563eb !important;
          padding: 2px 6px !important;
          border-radius: 6px;
        }
        .prosync-leave-calendar .fc-daygrid-more-link:hover {
          background: rgba(37, 99, 235, 0.1) !important;
          text-decoration: none !important;
        }
      `}</style>
    </div>
  );
}

export default CalendarPage;
