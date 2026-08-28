"use client";
import React, { useEffect, useState, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import { format, addDays, isValid } from "date-fns";
import { GetCall } from "@/app/assets/apicall";
import { Loader2, Search, Check, X, Copy, Calendar, Clock } from "lucide-react";
import { toast } from "sonner";

// Shadcn UI Components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export default function AddEmpModel({
  isOpen,
  onClose,
  setAddSelectedEmployee,
  addSelectedEmployee,
  from,
  selectedDate,
  tableHeaderDates,
}) {
  const user = useSelector((state) => state.user.user);
  const [employee, setEmployee] = useState([]);
  const [filteredEmployee, setFilteredEmployee] = useState([]);
  const [loading, setLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set([]));
  const [searchEmployee, setSearchEmployee] = useState("");
  const [dateMode, setDateMode] = useState("start"); // "start" (default) | "current"

  // In-memory cache for stats to enable instantaneous switching
  const statsCacheRef = useRef({});

  const arrayValues = Array.from(selectedIds);

  // Derive stable Date objects for Start Date and Today
  const startDateObj = useMemo(() => {
    const raw = selectedDate || (tableHeaderDates && tableHeaderDates[0]);
    if (raw) {
      const d = new Date(raw);
      if (isValid(d)) return d;
    }
    return new Date();
  }, [selectedDate, tableHeaderDates]);

  const startDateLabel = useMemo(() => {
    try {
      return format(startDateObj, "MMM d");
    } catch {
      return "";
    }
  }, [startDateObj]);

  const todayLabel = useMemo(() => {
    try {
      return format(new Date(), "MMM d");
    } catch {
      return "";
    }
  }, []);

  const getTargetDateStr = (mode = dateMode) => {
    if (mode === "current") {
      return format(new Date(), "yyyy-MM-dd");
    }
    return format(startDateObj, "yyyy-MM-dd");
  };

  useEffect(() => {
    if (isOpen) {
      setDateMode("start");
      statsCacheRef.current = {};
      getEmployee();
      setSearchEmployee("");
    }

    // Reset selection when modal opens
    if (isOpen && addSelectedEmployee?.length > 0) {
      const ids = addSelectedEmployee.map((item) => item._id);
      setSelectedIds(new Set(ids));
    } else if (isOpen) {
      setSelectedIds(new Set([]));
    }
  }, [isOpen, addSelectedEmployee, selectedDate]);

  useEffect(() => {
    if (employee.length > 0) {
      const filtered = employee.filter((emp) =>
        (emp.firstName + " " + (emp.lastName || "")).toLowerCase().includes(searchEmployee.toLowerCase()) ||
        emp.email?.toLowerCase().includes(searchEmployee.toLowerCase())
      );
      // Sort alphabetically by firstName, then lastName
      filtered.sort((a, b) => {
        const nameA = `${a.firstName} ${a.lastName || ""}`.toLowerCase();
        const nameB = `${b.firstName} ${b.lastName || ""}`.toLowerCase();
        return nameA.localeCompare(nameB);
      });
      setFilteredEmployee(filtered);
    }
  }, [searchEmployee, employee]);

  const getEmployee = async () => {
    setLoading(true);
    try {
      const res = await GetCall("user/all/0", "", user.token);
      if (res.status === 200 || res.status === 304) {
        const users = res.data.data.users || [];
        setEmployee(users);
        setFilteredEmployee(users);
        await getEmployeeStats(users, "start");
      } else {
        setEmployee([]);
        setFilteredEmployee([]);
      }
    } catch (error) {
      console.error("Error fetching employees:", error);
      setEmployee([]);
      setFilteredEmployee([]);
    } finally {
      setLoading(false);
    }
  };

  const getEmployeeStats = async (usersList, mode = dateMode) => {
    const targetDate = getTargetDateStr(mode);

    // Check cache first for immediate responsiveness
    if (statsCacheRef.current[targetDate]) {
      const cachedStatsMap = statsCacheRef.current[targetDate];
      setEmployee((prev) =>
        prev.map((u) => ({
          ...u,
          stats: cachedStatsMap[u._id] || null,
        }))
      );
      setFilteredEmployee((prev) =>
        prev.map((u) => ({
          ...u,
          stats: cachedStatsMap[u._id] || null,
        }))
      );
      return;
    }

    try {
      setStatsLoading(true);
      const res = await GetCall(
        "user/stats/availability",
        { date: targetDate, days: 3 },
        user.token
      );

      if (res.status === 200 && Array.isArray(res.data)) {
        const statsMap = {};
        res.data.forEach((stat) => {
          statsMap[stat.userId] = stat;
        });

        // Store in cache
        statsCacheRef.current[targetDate] = statsMap;

        setEmployee((prev) =>
          prev.map((u) => ({
            ...u,
            stats: statsMap[u._id] || null,
          }))
        );
        setFilteredEmployee((prev) =>
          prev.map((u) => ({
            ...u,
            stats: statsMap[u._id] || null,
          }))
        );
      }
    } catch (error) {
      console.error("Error fetching employee stats:", error);
    } finally {
      setStatsLoading(false);
    }
  };

  const handleDateModeChange = (newMode) => {
    if (newMode === dateMode) return;
    setDateMode(newMode);
    getEmployeeStats(employee, newMode);
  };

  const handleToggleSelection = (empId) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(empId)) {
      newSet.delete(empId);
    } else {
      newSet.add(empId);
    }
    setSelectedIds(newSet);
  };

  // Copy project number to clipboard
  const handleCopyProjectNumber = (e, projectNumber) => {
    e.stopPropagation(); // Prevent row selection
    if (projectNumber) {
      navigator.clipboard.writeText(projectNumber).then(() => {
        toast.success(`Copied: ${projectNumber}`);
      }).catch(() => {
        toast.error("Failed to copy");
      });
    }
  };

  // Helper to get pill style based on task type
  const getTaskPillStyle = (type) => {
    switch (type) {
      case "training":
        return "bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200";
      case "management":
        return "bg-teal-100 text-teal-700 border-teal-200 hover:bg-teal-200";
      case "it":
        return "bg-indigo-100 text-indigo-700 border-indigo-200 hover:bg-indigo-200";
      default: // project
        return "bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200";
    }
  };

  // Helper for 0-hour tasks (assigned but no hours)
  const getTaskPillClasses = (task) => {
    const baseStyle = getTaskPillStyle(task.type);
    if (task.hours === 0) {
      return cn(baseStyle, "bg-opacity-50 border-dashed opacity-80");
    }
    return baseStyle;
  };

  // Get display label for task
  const getTaskLabel = (task) => {
    if (task.type === "training") return "Training";
    if (task.type === "management") return "Management";
    if (task.type === "it") return task.projectNumber || "IT";
    return task.projectNumber || "Project";
  };

  // Helper for primary availability badge
  const renderAvailabilityBadge = (stats) => {
    if (!stats) return null;

    const isFullLeave =
      stats.leaveDeduction >= 9 ||
      (stats.status && stats.status.includes("Leave") && !stats.status.includes("Short"));
    const isHalfDay = stats.status && stats.status.includes("Half");
    const isShortLeave = stats.status && stats.status.includes("Short");
    const hasLeave = stats.leaveDeduction > 0;

    let badgeClass = "";
    let badgeText = "";

    if (isFullLeave) {
      badgeClass = "text-amber-700 bg-amber-50 border-amber-200";
      badgeText = stats.status?.includes("Holiday") ? stats.status : "Leave";
    } else if (isHalfDay) {
      badgeClass = "text-blue-700 bg-blue-50 border-blue-200";
      if (stats.remaining < 0) {
        badgeText = `Half Day • Over: ${Math.abs(stats.remaining)}h`;
      } else {
        badgeText = `Half Day (4.5h) • Free: ${stats.remaining}h`;
      }
    } else if (isShortLeave || (hasLeave && stats.leaveDeduction < 4.5)) {
      badgeClass = "text-purple-700 bg-purple-50 border-purple-200";
      const leaveHrs = stats.leaveDeduction || 2;
      if (stats.remaining < 0) {
        badgeText = `Short Leave (${leaveHrs}h) • Over: ${Math.abs(stats.remaining)}h`;
      } else {
        badgeText = `Short Leave (${leaveHrs}h) • Free: ${stats.remaining}h`;
      }
    } else if (stats.remaining < 0) {
      badgeClass = "text-red-600 bg-red-50 border-red-200";
      badgeText = `Over: ${Math.abs(stats.remaining)}h`;
    } else if (stats.remaining === 0) {
      badgeClass = "text-yellow-600 bg-yellow-50 border-yellow-200";
      badgeText = "Free: 0h";
    } else {
      badgeClass = "text-green-600 bg-green-50 border-green-200";
      badgeText = `Free: ${stats.remaining}h`;
    }

    return (
      <Badge
        variant="outline"
        className={cn("h-5 text-[10px] px-1.5 font-normal whitespace-nowrap", badgeClass)}
      >
        {badgeText}
      </Badge>
    );
  };

  const handelAddEmployes = async () => {
    if (from === "Edit") {
      // Get existing employee IDs to prevent duplicates
      const existingEmployeeIds = addSelectedEmployee.map((emp) => emp._id);

      // Filter out employees that are already in the list
      const newEmployeeIds = arrayValues.filter(
        (id) => !existingEmployeeIds.includes(id)
      );

      if (newEmployeeIds.length === 0) {
        onClose();
        return;
      }

      // Generate default workLogs for the selected dates based on existing data
      const existingDates =
        addSelectedEmployee.length > 0 &&
        addSelectedEmployee[0].workLogs &&
        addSelectedEmployee[0].workLogs.length > 0
          ? addSelectedEmployee[0].workLogs.map((log) => log.date)
          : [...Array(14)].map((_, i) =>
              format(addDays(new Date(), i), "yyyy-MM-dd")
            );

      // Create new employee entries with proper workLogs structure
      const newEmployees = newEmployeeIds
        .map((id) => {
          const emp = employee.find((user) => `${user._id}` === `${id}`);
          if (!emp) return null;

          return {
            _id: emp._id,
            initial:
              emp.initials ||
              emp.firstName.charAt(0) +
                (emp.lastName ? emp.lastName.charAt(0) : ""),
            color: emp.color,
            firstName: emp.firstName,
            lastName: emp.lastName,
            username: emp.username,
            leadingBy: "Designer",
            name: `${emp.firstName} ${emp.lastName || ""}`.trim(),
            workLogs: existingDates.map((date) => ({
              date,
              hours: 0,
              qcHours: 0,
            })),
          };
        })
        .filter(Boolean);

      setAddSelectedEmployee((prev) => [...prev, ...newEmployees]);
    } else {
      // For non-Edit mode (e.g., initial creation)
      const temp = arrayValues.map((value) => {
        const emp = employee.find((user) => `${user._id}` === `${value}`);
        return {
          ...emp,
          taskHours: 0,
          qcHours: 0,
          leadingBy: "Designer",
          errorList: [],
          workLogs: {},
        };
      });

      if (typeof setAddSelectedEmployee === "function") {
        setAddSelectedEmployee((prev) => {
          if (Array.isArray(prev)) return temp;
          return { ...prev, employee: temp };
        });
      }
    }

    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[780px] h-[80vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 py-3 border-b shrink-0 flex flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <DialogTitle className="text-lg font-semibold">Add Employees</DialogTitle>

            {/* Toggle Group: Start Date (Default) vs Current Date */}
            <div className="inline-flex items-center p-0.5 bg-muted rounded-lg border text-xs">
              <button
                type="button"
                onClick={() => handleDateModeChange("start")}
                className={cn(
                  "px-2.5 py-1 rounded-md font-medium transition-all flex items-center gap-1.5 cursor-pointer",
                  dateMode === "start"
                    ? "bg-background text-primary shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title={`Show schedule starting from task start date: ${startDateLabel}`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Start Date</span>
                {startDateLabel && (
                  <span
                    className={cn(
                      "text-[10px] px-1.5 py-0.2 rounded font-normal",
                      dateMode === "start"
                        ? "bg-primary/10 text-primary"
                        : "bg-muted-foreground/15 text-muted-foreground"
                    )}
                  >
                    {startDateLabel}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDateModeChange("current")}
                className={cn(
                  "px-2.5 py-1 rounded-md font-medium transition-all flex items-center gap-1.5 cursor-pointer",
                  dateMode === "current"
                    ? "bg-background text-primary shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title={`Show schedule starting from today: ${todayLabel}`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Current Date</span>
                {todayLabel && (
                  <span
                    className={cn(
                      "text-[10px] px-1.5 py-0.2 rounded font-normal",
                      dateMode === "current"
                        ? "bg-primary/10 text-primary"
                        : "bg-muted-foreground/15 text-muted-foreground"
                    )}
                  >
                    {todayLabel}
                  </span>
                )}
              </button>
            </div>

            {statsLoading && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Bar: Search & Selected Chips */}
          <div className="p-4 space-y-4 border-b bg-muted/30">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search employee by name or email..."
                className="pl-9 bg-background"
                value={searchEmployee}
                onChange={(e) => setSearchEmployee(e.target.value)}
              />
            </div>

            {arrayValues.length > 0 && (
              <div className="flex flex-wrap gap-2 max-h-[60px] overflow-y-auto">
                {arrayValues.map((id) => {
                  const user = employee.find((u) => u._id === id);
                  if (!user) return null;
                  return (
                    <Badge
                      key={id}
                      variant="secondary"
                      className="pl-1 pr-2 py-0.5 h-7 flex items-center gap-1.5 bg-background border"
                    >
                      <div
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: user.color }}
                      />
                      {user.firstName}
                      <button
                        onClick={() => handleToggleSelection(id)}
                        className="ml-1 hover:text-destructive cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>

          {/* Employee List */}
          <ScrollArea className="flex-1 p-2">
            {loading ? (
              <div className="flex justify-center items-center h-40">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="space-y-1">
                {filteredEmployee.map((item) => {
                  const isSelected = selectedIds.has(item._id);
                  return (
                    <div
                      key={item._id}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors border border-transparent",
                        isSelected ? "bg-primary/5 border-primary/20" : "hover:bg-muted"
                      )}
                      onClick={() => handleToggleSelection(item._id)}
                    >
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => handleToggleSelection(item._id)}
                      />
                      <Avatar className="h-9 w-9 border">
                        <AvatarImage src={item.avatar} alt={item.firstName} />
                        <AvatarFallback
                          style={{ backgroundColor: item.color }}
                          className="text-white text-xs"
                        >
                          {item.firstName?.[0]}
                          {item.lastName?.[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium leading-none whitespace-nowrap">
                            {item.firstName} {item.lastName}
                          </span>
                          {item.stats && (
                            <div className="flex items-center gap-2 flex-wrap">
                              {/* Availability Badge */}
                              {renderAvailabilityBadge(item.stats)}

                              {/* 3-Day Lookahead Circles */}
                              {item.stats.lookahead && item.stats.lookahead.length > 0 && (
                                <div
                                  className="flex gap-1 ml-1 items-center"
                                  title="3-Day Availability Schedule"
                                >
                                  {item.stats.lookahead.map((dayStat, idx) => {
                                    let dayDate;
                                    try {
                                      dayDate = new Date(dayStat.date);
                                    } catch {
                                      dayDate = new Date();
                                    }
                                    const dayDateStr = isValid(dayDate)
                                      ? format(dayDate, "MMM dd")
                                      : dayStat.date;
                                    const dayNum = isValid(dayDate)
                                      ? format(dayDate, "d")
                                      : idx + 1;

                                    const isDayFullLeave =
                                      dayStat.leaveDeduction >= 9 ||
                                      (dayStat.status &&
                                        dayStat.status.includes("Leave") &&
                                        !dayStat.status.includes("Short"));
                                    const isDayHalf =
                                      dayStat.status && dayStat.status.includes("Half");
                                    const isDayShort =
                                      dayStat.status && dayStat.status.includes("Short");

                                    let circleStyle = "";
                                    let tooltipText = "";

                                    if (isDayFullLeave) {
                                      circleStyle = "bg-amber-100 text-amber-700 border-amber-300";
                                      tooltipText = `${dayDateStr}: On Leave`;
                                    } else if (isDayHalf) {
                                      circleStyle = "bg-blue-100 text-blue-700 border-blue-200";
                                      tooltipText = `${dayDateStr}: Half Day (4.5h) • ${dayStat.remaining}h Free`;
                                    } else if (isDayShort) {
                                      circleStyle = "bg-purple-100 text-purple-700 border-purple-200";
                                      tooltipText = `${dayDateStr}: Short Leave (${dayStat.leaveDeduction}h) • ${dayStat.remaining}h Free`;
                                    } else if (dayStat.remaining < 0) {
                                      circleStyle = "bg-red-100 text-red-700 border-red-200";
                                      tooltipText = `${dayDateStr}: Overloaded (${Math.abs(dayStat.remaining)}h over, ${dayStat.assigned}h booked)`;
                                    } else if (dayStat.remaining === 0) {
                                      circleStyle = "bg-yellow-100 text-yellow-700 border-yellow-200";
                                      tooltipText = `${dayDateStr}: Fully Booked (0h Free, ${dayStat.assigned}h booked)`;
                                    } else {
                                      circleStyle = "bg-green-100 text-green-700 border-green-200";
                                      tooltipText = `${dayDateStr}: ${dayStat.remaining}h Free (${dayStat.assigned}h booked)`;
                                    }

                                    return (
                                      <div
                                        key={idx}
                                        className={cn(
                                          "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border transition-transform hover:scale-110 cursor-default select-none",
                                          circleStyle
                                        )}
                                        title={tooltipText}
                                      >
                                        {dayNum}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Task Insight Pills - Selected Day Assignments */}
                              {item.stats.currentDayTasks && item.stats.currentDayTasks.length > 0 && (
                                <TooltipProvider>
                                  <div className="flex flex-wrap gap-1.5 ml-2 pl-2 border-l border-muted-foreground/20 max-w-[450px]">
                                    {item.stats.currentDayTasks.map((task, idx) => (
                                      <Tooltip key={idx}>
                                        <TooltipTrigger asChild>
                                          <button
                                            type="button"
                                            onClick={(e) =>
                                              (task.type === "project" || task.type === "it") &&
                                              handleCopyProjectNumber(e, task.projectNumber)
                                            }
                                            className={cn(
                                              "h-5 px-1.5 text-[10px] font-medium rounded border flex items-center gap-1 transition-colors whitespace-nowrap",
                                              getTaskPillClasses(task),
                                              (task.type === "project" || task.type === "it") &&
                                                "cursor-pointer"
                                            )}
                                          >
                                            {(task.type === "project" || task.type === "it") && (
                                              <Copy className="w-2.5 h-2.5 opacity-50" />
                                            )}
                                            <span>{getTaskLabel(task)}</span>
                                            <span className="opacity-70">({task.hours})</span>
                                          </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="bottom" className="text-xs">
                                          <div className="flex flex-col gap-0.5">
                                            <span className="font-medium">
                                              {task.type === "project" || task.type === "it"
                                                ? task.projectNumber
                                                : task.type === "training"
                                                ? "Training"
                                                : "Management"}
                                            </span>
                                            {task.projectName && (
                                              <span className="text-muted-foreground">
                                                {task.projectName}
                                              </span>
                                            )}
                                            <span>{task.hours}h assigned</span>
                                            {(task.type === "project" || task.type === "it") && (
                                              <span className="text-primary text-[10px]">
                                                Click to copy
                                              </span>
                                            )}
                                          </div>
                                        </TooltipContent>
                                      </Tooltip>
                                    ))}
                                  </div>
                                </TooltipProvider>
                              )}
                            </div>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground mt-1 truncate">
                          {item.email}
                        </span>
                      </div>
                      {isSelected && <Check className="h-4 w-4 text-primary shrink-0" />}
                    </div>
                  );
                })}
                {filteredEmployee.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    No employees found matching "{searchEmployee}"
                  </div>
                )}
              </div>
            )}
          </ScrollArea>
        </div>

        <DialogFooter className="px-6 py-4 border-t bg-muted/10 shrink-0">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handelAddEmployes} disabled={loading}>
            Add Selected ({arrayValues.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
