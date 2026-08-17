"use client";
import React, { useEffect, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { format, addDays } from "date-fns";
import { GetCall } from "@/app/assets/apicall";
import { Loader2, Search, Check, X, Copy } from "lucide-react";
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
  selectedDate
}) {
  const user = useSelector((state) => state.user.user);
  const [employee, setEmployee] = useState([]);
  const [filteredEmployee, setFilteredEmployee] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set([]));
  const [searchEmployee, setSearchEmployee] = useState("");

  const arrayValues = Array.from(selectedIds);

  useEffect(() => {
    if (isOpen) {
      getEmployee();
      setSearchEmployee("");
    }

    // Reset selection when modal opens
    if (isOpen && addSelectedEmployee?.length > 0) {
      // Extract IDs from already selected employees
      // Ensure we map correctly depending on if it's an array of objects or IDs (though usually objects)
      const ids = addSelectedEmployee.map((item) => item._id);
      setSelectedIds(new Set(ids));
    } else if (isOpen) {
      // Clear selection if no employees are already selected
      setSelectedIds(new Set([]));
    }
  }, [isOpen, addSelectedEmployee]);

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
      if (res.status == 200 || res.status == 304) {
        setEmployee(res.data.data.users);
        setFilteredEmployee(res.data.data.users);
        getEmployeeStats(res.data.data.users);
      } else {
        setEmployee([]);
      }
    } catch (error) {
      console.log(error);
      setEmployee([]);
    } finally {
      setLoading(false);
    }
  };

  const getEmployeeStats = async (users) => {
    try {
      // Use format to ensure we send the exact date without timezone conversion
      // toISOString() would convert to UTC, causing a potential one-day shift
      const dateToSend = selectedDate
        ? format(new Date(selectedDate), "yyyy-MM-dd")
        : format(new Date(), "yyyy-MM-dd");
      const res = await GetCall("user/stats/availability", { date: dateToSend }, user.token);
      if (res.status === 200) {
        const statsMap = {};
        res.data.forEach(stat => {
          statsMap[stat.userId] = stat;
        });

        setEmployee(prev => prev.map(u => ({
          ...u,
          stats: statsMap[u._id] || null
        })));
        setFilteredEmployee(prev => prev.map(u => ({
          ...u,
          stats: statsMap[u._id] || null
        })));
      }
    } catch (error) {
      console.error("Error fetching employee stats:", error);
    }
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
      case 'training':
        return "bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200";
      case 'management':
        return "bg-teal-100 text-teal-700 border-teal-200 hover:bg-teal-200";
      case 'it':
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
    if (task.type === 'training') return 'Training';
    if (task.type === 'management') return 'Management';
    if (task.type === 'it') return task.projectNumber || 'IT';
    return task.projectNumber || 'Project';
  };

  const handelAddEmployes = async () => {
    if (from === "Edit") {
      // Get existing employee IDs to prevent duplicates
      const existingEmployeeIds = addSelectedEmployee.map((emp) => emp._id);

      // Filter out employees that are already in the list
      const newEmployeeIds = arrayValues.filter(
        (id) => !existingEmployeeIds.includes(id),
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
            format(addDays(new Date(), i), "yyyy-MM-dd"),
          );

      // Create new employee entries with proper workLogs structure
      const newEmployees = newEmployeeIds.map((id) => {
        const emp = employee.find((user) => `${user._id}` === `${id}`);
        if (!emp) return null;

        return {
          _id: emp._id,
          initial: emp.initials || (emp.firstName.charAt(0) + (emp.lastName ? emp.lastName.charAt(0) : "")),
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
      }).filter(Boolean);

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

      // Assuming setAddSelectedEmployee expects an object update in non-Edit mode or just array depending on usage.
      // The original code did: setAddSelectedEmployee((prev) => ({ ...prev, employee: temp }));
      // This implies in Add mode, `addSelectedEmployee` might be the whole `taskData` object?
      // I'll stick to the original logic pattern.
      if (typeof setAddSelectedEmployee === 'function') {
        setAddSelectedEmployee((prev) => {
          if (Array.isArray(prev)) return temp; // Safety check if it was array
          return { ...prev, employee: temp };
        });
      }
    }

    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[750px] h-[80vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 py-4 border-b shrink-0">
          <DialogTitle>Add Employees</DialogTitle>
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
                        className="ml-1 hover:text-destructive"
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
                        <AvatarFallback style={{ backgroundColor: item.color }} className="text-white text-xs">
                          {item.firstName?.[0]}{item.lastName?.[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium leading-none">
                            {item.firstName} {item.lastName}
                          </span>
                          {item.stats && (
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "h-5 text-[10px] px-1.5 font-normal whitespace-nowrap",
                                  item.stats.leaveDeduction >= 9 || (item.stats.status && item.stats.status.includes("Leave"))
                                    ? "text-amber-700 bg-amber-50 border-amber-200"
                                    : item.stats.status && item.stats.status.includes("Half")
                                      ? "text-blue-700 bg-blue-50 border-blue-200"
                                      : item.stats.status && item.stats.status.includes("Short")
                                        ? "text-purple-700 bg-purple-50 border-purple-200"
                                        : item.stats.remaining < 0
                                          ? "text-red-600 bg-red-50 border-red-200"
                                          : item.stats.remaining === 0
                                            ? "text-yellow-600 bg-yellow-50 border-yellow-200"
                                            : "text-green-600 bg-green-50 border-green-200"
                                )}
                              >
                                {item.stats.status && (item.stats.status.includes("Leave") || item.stats.status.includes("Half") || item.stats.status.includes("Short"))
                                  ? item.stats.status
                                  : item.stats.remaining < 0
                                    ? `Over: ${Math.abs(item.stats.remaining)}h`
                                    : `Free: ${item.stats.remaining}h`}
                              </Badge>

                              {/* 3-Day Lookahead Circles */}
                              {item.stats.lookahead && item.stats.lookahead.length > 0 && (
                                <div className="flex gap-1 ml-1" title="Next 3 Days Availability">
                                  {item.stats.lookahead.map((dayStat, idx) => (
                                    <div
                                      key={idx}
                                      className={cn(
                                        "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border",
                                        dayStat.remaining < 0
                                          ? "bg-red-100 text-red-700 border-red-200"
                                          : dayStat.remaining === 0
                                            ? "bg-yellow-100 text-yellow-700 border-yellow-200"
                                            : "bg-green-100 text-green-700 border-green-200"
                                      )}
                                      title={`${format(new Date(dayStat.date), "MMM dd")}: ${dayStat.remaining}h Free`}
                                    >
                                      {format(new Date(dayStat.date), "d")}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Task Insight Pills - Current Day Assignments */}
                              {item.stats.currentDayTasks && item.stats.currentDayTasks.length > 0 && (
                                <TooltipProvider>
                                  <div className="flex flex-wrap gap-1.5 ml-2 pl-2 border-l border-muted-foreground/20 max-w-[450px]">
                                    {item.stats.currentDayTasks.map((task, idx) => (
                                      <Tooltip key={idx}>
                                        <TooltipTrigger asChild>
                                          <button
                                            onClick={(e) => (task.type === 'project' || task.type === 'it') && handleCopyProjectNumber(e, task.projectNumber)}
                                            className={cn(
                                              "h-5 px-1.5 text-[10px] font-medium rounded border flex items-center gap-1 transition-colors whitespace-nowrap",
                                              getTaskPillClasses(task),
                                              (task.type === 'project' || task.type === 'it') && "cursor-pointer"
                                            )}
                                          >
                                            {(task.type === 'project' || task.type === 'it') && <Copy className="w-2.5 h-2.5 opacity-50" />}
                                            <span>{getTaskLabel(task)}</span>
                                            <span className="opacity-70">({task.hours})</span>
                                          </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="bottom" className="text-xs">
                                          <div className="flex flex-col gap-0.5">
                                            <span className="font-medium">
                                              {task.type === 'project' || task.type === 'it'
                                                ? task.projectNumber
                                                : task.type === 'training'
                                                  ? 'Training'
                                                  : 'Management'}
                                            </span>
                                            {task.projectName && (
                                              <span className="text-muted-foreground">{task.projectName}</span>
                                            )}
                                            <span>{task.hours}h assigned</span>
                                            {(task.type === 'project' || task.type === 'it') && (
                                              <span className="text-primary text-[10px]">Click to copy</span>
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
                        <span className="text-xs text-muted-foreground mt-1">
                          {item.email}
                        </span>
                      </div>
                      {isSelected && <Check className="h-4 w-4 text-primary" />}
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

