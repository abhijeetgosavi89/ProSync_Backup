"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Button,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
} from "@heroui/react";
import {
  Zap,
  ChevronLeft,
  ChevronRight,
  Eye,
  CheckCircle,
  Clock,
  Calendar,
  Layers,
  Pause,
  ArrowRight,
  UserCheck,
  Briefcase,
} from "lucide-react";
import { PostCall } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";

/**
 * TodayFocusHero — Prominent, full-width Hero section for Today's Focus tasks
 *
 * Features:
 * - Placed directly below header banner
 * - Auto-rotating carousel with 8s slowed interval & pause on hover
 * - Visual indicators for multi-task availability (+X More Tasks badge & pagination dots)
 * - Task Schedule Page matching status colors (Overdue, On Hold, Due Today, Extended, Pending, In Progress)
 * - Upfront per-day DAILY BREAKDOWN schedule pills (e.g., Aug 10: 6h, Aug 11: 3h)
 * - Upfront hours breakdown: Booked Today, Total Defined Hours, Remaining Hours
 * - Action buttons: Acknowledge & View Details ONLY
 * - "View All Today's Tasks" modal trigger button
 */
export default function TodayFocusHero({
  tasks = [],
  user,
  onViewDetails,
  onAcknowledged,
}) {
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState(null);
  const { isOpen: isViewAllOpen, onOpen: onOpenViewAll, onClose: onCloseViewAll } = useDisclosure();

  const todayStr = useMemo(() => new Date().toDateString(), []);

  // Filter tasks for Today's Focus (Assigned for today or running active tasks)
  const todaysTasks = useMemo(() => {
    if (!tasks || !user?._id) return [];

    return tasks.filter((task) => {
      // Exclude completed tasks
      const isCompleted =
        task.draftingStatus === "Completed" || task.draftingStatus === "Delivered" || (task.completionPercentage || 0) >= 100;
      if (isCompleted) return false;

      const emp = (task.employee || []).find(
        (e) => (e._id?.toString() || e.id?.toString() || e.employeeId?.toString()) === user._id.toString()
      );
      if (!emp) return false;

      const hasTodayWorklog = (emp.workLogs || []).some(
        (log) => log.date && new Date(log.date).toDateString() === todayStr
      );

      const isRunning =
        task.draftingStatus === "In Progress" ||
        task.draftingStatus === "Assigned" ||
        task.draftingStatus === "Pending" ||
        task.draftingStatus === "Not Started" ||
        task.draftingStatus === "On Hold";

      return hasTodayWorklog || isRunning;
    });
  }, [tasks, user?._id, todayStr]);

  // Status highlight matching Task Schedule Page (TaskDataTable.jsx & MiniTaskCard.jsx)
  const getTaskStatusHighlight = useCallback((task) => {
    const isCompleted =
      task.draftingStatus === "Completed" ||
      task.draftingStatus === "Delivered" ||
      (task.completionPercentage || 0) >= 100;

    const dueDate = task.dueDateByClient || task.dueDate;

    let daysLeft = null;
    if (dueDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const due = new Date(dueDate);
      due.setHours(0, 0, 0, 0);
      daysLeft = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    }

    const isExtended =
      !isCompleted &&
      dueDate &&
      (task.employee || []).some((emp) =>
        (emp.workLogs || []).some((log) => {
          if (!log.date) return false;
          const logDate = new Date(log.date);
          logDate.setHours(0, 0, 0, 0);
          const dueObj = new Date(dueDate);
          dueObj.setHours(0, 0, 0, 0);
          const h = parseFloat(log.hours) || 0;
          const qh = parseFloat(log.qcHours) || 0;
          return logDate > dueObj && (h > 0 || qh > 0);
        })
      );

    if (daysLeft !== null && daysLeft < 0) {
      // 🔴 Overdue: Red
      return {
        borderClass: "border-l-4 border-l-red-600 bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-800",
        badgeText: "Overdue",
        badgeClass: "bg-red-100 text-red-700 border-red-300 dark:bg-red-900/50 dark:text-red-300",
        boxBg: "bg-red-50/60 dark:bg-red-950/30 border-red-100 dark:border-red-900/40",
      };
    }
    if (task.draftingStatus === "On Hold") {
      // 🟣 On Hold: Purple
      return {
        borderClass: "border-l-4 border-l-purple-600 bg-purple-50/40 dark:bg-purple-950/20 border-purple-200 dark:border-purple-800",
        badgeText: "On Hold",
        badgeClass: "bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900/50 dark:text-purple-300",
        boxBg: "bg-purple-50/60 dark:bg-purple-950/30 border-purple-100 dark:border-purple-900/40",
      };
    }
    if (isExtended) {
      // 💗 Extended: Pink
      return {
        borderClass: "border-l-4 border-l-pink-600 bg-pink-50/40 dark:bg-pink-950/20 border-pink-200 dark:border-pink-800",
        badgeText: "Extended",
        badgeClass: "bg-pink-100 text-pink-700 border-pink-300 dark:bg-pink-900/50 dark:text-pink-300",
        boxBg: "bg-pink-50/60 dark:bg-pink-950/30 border-pink-100 dark:border-pink-900/40",
      };
    }
    if (daysLeft === 0) {
      // 🔵 Due Today: Blue
      return {
        borderClass: "border-l-4 border-l-blue-600 bg-blue-50/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800",
        badgeText: "Due Today",
        badgeClass: "bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/50 dark:text-blue-300",
        boxBg: "bg-blue-50/60 dark:bg-blue-950/30 border-blue-100 dark:border-blue-900/40",
      };
    }
    if (task.draftingStatus === "Not Started" || task.draftingStatus === "Pending") {
      // 🟡 Pending / Not Started: Amber/Gold
      return {
        borderClass: "border-l-4 border-l-amber-600 bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800",
        badgeText: task.draftingStatus || "Pending",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-300",
        boxBg: "bg-amber-50/60 dark:bg-amber-950/30 border-amber-100 dark:border-amber-900/40",
      };
    }

    // 🟢 Default / In Progress: Emerald
    return {
      borderClass: "border-l-4 border-l-emerald-600 bg-emerald-50/20 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800",
      badgeText: task.draftingStatus || "In Progress",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300",
      boxBg: "bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-100 dark:border-emerald-900/40",
    };
  }, []);

  // Auto-rotation timer (8s slowed interval, pauses when hovered)
  useEffect(() => {
    if (isHovered || todaysTasks.length <= 2) return;
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 2 >= todaysTasks.length ? 0 : prev + 2));
    }, 8000);
    return () => clearInterval(interval);
  }, [isHovered, todaysTasks.length]);

  const handlePrev = () => {
    setCarouselIndex((prev) => (prev - 2 < 0 ? Math.max(0, todaysTasks.length - 2) : prev - 2));
  };

  const handleNext = () => {
    setCarouselIndex((prev) => (prev + 2 >= todaysTasks.length ? 0 : prev + 2));
  };

  // Helper to extract task hours details and daily breakdown for current user
  const getTaskHoursInfo = useCallback(
    (task) => {
      const emp = (task.employee || []).find(
        (e) => (e._id?.toString() || e.id?.toString() || e.employeeId?.toString()) === user?._id?.toString()
      );
      const workLogs = emp?.workLogs || [];
      const assignedDays = workLogs.length;

      // Extract date range for multi-day tasks
      const validDates = workLogs
        .map((l) => (l.date ? new Date(l.date) : null))
        .filter((d) => d && !isNaN(d.getTime()))
        .sort((a, b) => a - b);

      const startDateStr = validDates[0]
        ? validDates[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "";
      const endDateStr = validDates[validDates.length - 1]
        ? validDates[validDates.length - 1].toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "";

      // Hours booked today
      const todayLogs = workLogs.filter(
        (l) => l.date && new Date(l.date).toDateString() === todayStr
      );
      const bookedToday = todayLogs.reduce(
        (sum, l) => sum + (parseFloat(l.hours) || 0) + (parseFloat(l.qcHours) || 0),
        0
      );

      // Total defined task hours
      const totalDefinedHours =
        workLogs.reduce(
          (sum, l) => sum + (parseFloat(l.hours) || 0) + (parseFloat(l.qcHours) || 0),
          0
        ) ||
        task.userHours ||
        task.estimatedTotalHours ||
        0;

      // Remaining hours calculation
      const loggedTotalHours = task.userHours || 0;
      const remainingHours = Math.max(0, totalDefinedHours - loggedTotalHours);

      // DAILY BREAKDOWN schedule array for each assigned date
      const dailyBreakdown = workLogs
        .map((log) => {
          const d = log.date ? new Date(log.date) : null;
          const dateStr = d && !isNaN(d.getTime()) ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
          const isToday = d ? d.toDateString() === todayStr : false;
          const hours = (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);
          return { dateStr, hours, isToday };
        })
        .filter((item) => item.hours > 0 || item.dateStr);

      // Acknowledgment check
      const currentStage = task.taskLifecycleStage?.stage || 1;
      const hasAcknowledged = (task.acknowledgments || []).some(
        (a) =>
          a.employeeId?.toString() === user?._id?.toString() &&
          a.stage === currentStage
      );

      return {
        empRole: emp?.workType || "Team Member",
        assignedDays,
        startDateStr,
        endDateStr,
        bookedToday,
        totalDefinedHours,
        remainingHours,
        dailyBreakdown,
        hasAcknowledged,
        currentStage,
      };
    },
    [user?._id, todayStr]
  );

  const handleAcknowledgeClick = async (e, task) => {
    e?.stopPropagation?.();
    if (!task?._id || !user?.token) return;
    setAcknowledgingId(task._id);
    try {
      const response = await PostCall(`task/${task._id}/acknowledge`, {}, user.token);
      if (response?.data?.success) {
        addToast({
          title: "Task Acknowledged! ✅",
          description: "You've confirmed receipt of this task.",
          color: "success",
        });
        onAcknowledged?.();
      } else {
        addToast({
          title: "Error",
          description: response?.data?.message || "Failed to acknowledge task",
          color: "danger",
        });
      }
    } catch (err) {
      console.error("Acknowledge error:", err);
      addToast({
        title: "Error",
        description: "Failed to acknowledge task",
        color: "danger",
      });
    } finally {
      setAcknowledgingId(null);
    }
  };

  const visibleTasks = todaysTasks.slice(carouselIndex, carouselIndex + 2);
  const totalPages = Math.ceil(todaysTasks.length / 2);
  const currentPage = Math.floor(carouselIndex / 2) + 1;
  const remainingCountAhead = Math.max(0, todaysTasks.length - (carouselIndex + 2));

  return (
    <>
      <div
        className="bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-amber-600/10 dark:from-amber-950/30 dark:via-orange-950/20 dark:to-amber-900/20 rounded-2xl p-5 md:p-6 border-2 border-amber-300/70 dark:border-amber-700/50 shadow-lg relative overflow-hidden backdrop-blur-sm transition-all duration-300 group/hero"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-amber-200/80 dark:border-amber-800/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-md shrink-0">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">
                  Today's Focus
                </h2>
                <span className="inline-flex items-center gap-1 bg-red-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full animate-pulse uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 bg-white rounded-full"></span> LIVE
                </span>
                
                {/* PROMINENT MULTI-TASK BADGE NOTIFICATION */}
                {todaysTasks.length > 2 && (
                  <span className="inline-flex items-center gap-1 bg-amber-500 text-white text-xs font-black px-2.5 py-0.5 rounded-full shadow-sm animate-bounce">
                    🔥 {todaysTasks.length} Tasks Assigned Today
                  </span>
                )}

                {isHovered && todaysTasks.length > 2 && (
                  <span className="inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-700">
                    <Pause className="w-2.5 h-2.5" /> Auto-rotate paused
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 font-medium mt-0.5">
                Running ongoing tasks & today's assigned tasks with daily per-day breakdown
              </p>
            </div>
          </div>

          {/* Action Bar: View All Trigger & Carousel Navigation */}
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
            {todaysTasks.length > 0 && (
              <Button
                size="sm"
                className="bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md transition-transform active:scale-95 ring-2 ring-amber-300"
                onPress={onOpenViewAll}
              >
                <Layers className="w-3.5 h-3.5 mr-1" />
                View All ({todaysTasks.length} Tasks)
              </Button>
            )}

            {todaysTasks.length > 2 && (
              <div className="flex items-center gap-1 bg-white dark:bg-gray-800 p-1 rounded-xl border border-amber-200 dark:border-amber-800 shadow-sm">
                <button
                  onClick={handlePrev}
                  className="p-1.5 hover:bg-amber-50 dark:hover:bg-amber-950 text-amber-700 dark:text-amber-400 rounded-lg transition disabled:opacity-40"
                  title="Previous Tasks"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-gray-600 dark:text-gray-300 px-2 font-mono">
                  {carouselIndex + 1}-{Math.min(carouselIndex + 2, todaysTasks.length)} of {todaysTasks.length}
                </span>
                <button
                  onClick={handleNext}
                  className="p-1.5 hover:bg-amber-50 dark:hover:bg-amber-950 text-amber-700 dark:text-amber-400 rounded-lg transition relative"
                  title="Next Tasks"
                >
                  <ChevronRight className="w-4 h-4" />
                  {remainingCountAhead > 0 && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white dark:border-gray-800"></span>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Task Cards Grid with Task Schedule Color Coding & Daily Breakdown */}
        {todaysTasks.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 transition-all duration-700 ease-in-out">
            {visibleTasks.map((task) => {
              const hoursInfo = getTaskHoursInfo(task);
              const statusHighlight = getTaskStatusHighlight(task);
              const isAcknowledging = acknowledgingId === task._id;

              return (
                <div
                  key={task._id}
                  className={`bg-white dark:bg-gray-850 rounded-xl p-5 shadow-sm hover:shadow-md transition-all duration-200 relative flex flex-col justify-between space-y-4 ${statusHighlight.borderClass}`}
                >
                  <div>
                    {/* Top Badges & Title */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-[11px] font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/40 px-2 py-0.5 rounded">
                            #{task.project?.projectNumber || "TASK"}
                          </span>
                          <span className="text-[11px] font-bold text-gray-600 dark:text-gray-400">
                            {task.project?.clientName || "General"}
                          </span>
                        </div>
                        <h3
                          className="text-base font-bold text-gray-900 dark:text-white leading-snug cursor-pointer hover:text-amber-600 transition"
                          onClick={() => onViewDetails?.(task)}
                        >
                          {task.project?.projectName || "Unnamed Task"}
                        </h3>
                      </div>

                      {/* Status Badge matching Task Schedule Page */}
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border shrink-0 ${statusHighlight.badgeClass}`}
                      >
                        {statusHighlight.badgeText}
                      </span>
                    </div>

                    {/* Role, Coordinator, Work Type & Multi-Day Duration Badges */}
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-gray-200 dark:border-gray-700">
                        Role: {hoursInfo.empRole}
                      </span>

                      {/* Coordinator Badge */}
                      <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                        <UserCheck className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                        Coord: {task.coordinatorName || (Array.isArray(task.coordinatorsList) && task.coordinatorsList.length > 0 ? task.coordinatorsList.join(", ") : null) || task.coordinator?.name || (task.coordinatorId?.fullName ? task.coordinatorId.fullName : task.coordinatorId?.firstName ? `${task.coordinatorId.firstName} ${task.coordinatorId.lastName || ''}`.trim() : null) || "Unassigned"}
                      </span>

                      {/* Work Type Badge */}
                      <span className="bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                        <Briefcase className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                        Work Type: {Array.isArray(task.orderType) && task.orderType.length > 0 ? task.orderType.join(", ") : (task.orderType || task.taskType || "Standard")}
                      </span>

                      {hoursInfo.assignedDays > 1 && (
                        <span className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold px-2.5 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {hoursInfo.assignedDays} Days Duration
                          {hoursInfo.startDateStr && (
                            <span className="text-[10px] opacity-80">
                              ({hoursInfo.startDateStr} - {hoursInfo.endDateStr})
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    {/* DAILY BREAKDOWN SECTION (Exact per-day hours schedule as requested) */}
                    <div className={`mt-4 p-3.5 rounded-xl space-y-2 border ${statusHighlight.boxBg}`}>
                      <div className="text-[11px] font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" /> Daily Breakdown
                      </div>

                      {hoursInfo.dailyBreakdown.length > 0 ? (
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
                          {hoursInfo.dailyBreakdown.map((item, idx) => (
                            <div
                              key={idx}
                              className={`p-2 rounded-lg text-center min-w-[65px] transition ${
                                item.isToday
                                  ? "bg-amber-500 text-white font-extrabold shadow-sm border border-amber-600"
                                  : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200"
                              }`}
                            >
                              <div className={`text-[10px] font-medium ${item.isToday ? "text-amber-100 font-bold" : "text-gray-500 dark:text-gray-400"}`}>
                                {item.dateStr}
                              </div>
                              <div className="text-sm font-black mt-0.5">
                                {item.hours}h
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-gray-500 italic">No per-day logs scheduled</div>
                      )}

                      <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-200/80 dark:border-gray-700/80">
                        <span className="text-gray-600 dark:text-gray-400 font-semibold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-500" /> Booked Today:
                          <span className="text-blue-600 dark:text-blue-400 font-extrabold text-sm ml-1">
                            {hoursInfo.bookedToday.toFixed(1)} hrs
                          </span>
                        </span>
                        <span className="text-gray-900 dark:text-white font-extrabold text-xs">
                          Total Defined: {hoursInfo.totalDefinedHours.toFixed(1)} hrs
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-xs text-gray-700 dark:text-gray-300 font-medium">
                        <span>Remaining Hours:</span>
                        <span className="font-extrabold text-amber-700 dark:text-amber-400">
                          {hoursInfo.remainingHours.toFixed(1)} hrs remaining
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons: Acknowledge & Details ONLY */}
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                    {!hoursInfo.hasAcknowledged ? (
                      <Button
                        size="sm"
                        color="warning"
                        className="flex-1 font-bold text-xs text-white shadow-sm"
                        isLoading={isAcknowledging}
                        onPress={(e) => handleAcknowledgeClick(e, task)}
                      >
                        ✋ Acknowledge Task
                      </Button>
                    ) : (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" /> Task Acknowledged
                      </span>
                    )}

                    <Button
                      size="sm"
                      variant="flat"
                      className="font-bold text-xs text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700"
                      onPress={() => onViewDetails?.(task)}
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" /> Details
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center p-8 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-dashed border-amber-300 dark:border-amber-800">
            <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm font-bold text-gray-800 dark:text-gray-200">
              No Pending Tasks for Today!
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              All today's tasks are completed or no scheduled work remaining.
            </p>
          </div>
        )}

        {/* CAROUSEL PAGINATION FOOTER WITH MORE TASKS AFFORDANCE */}
        {todaysTasks.length > 2 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 mt-5 pt-3 border-t border-amber-200/60 dark:border-amber-800/60">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                {Array.from({ length: totalPages }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`rounded-full transition-all duration-300 ${
                      idx + 1 === currentPage
                        ? "w-4 h-2 bg-amber-500"
                        : "w-2 h-2 bg-amber-200 dark:bg-amber-800"
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 ml-1 font-mono">
                Page {currentPage} of {totalPages}
              </span>
            </div>

            {remainingCountAhead > 0 && (
              <Button
                size="sm"
                variant="light"
                onClick={handleNext}
                className="text-xs font-black text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800"
              >
                ⚡ +{remainingCountAhead} More Task{remainingCountAhead > 1 ? "s" : ""} Assigned Today — Click to Slide <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* VIEW ALL TODAY'S TASKS MODAL POPUP */}
      <Modal isOpen={isViewAllOpen} onClose={onCloseViewAll} size="3xl" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1 border-b border-gray-200 dark:border-gray-800">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500" />
              All Assigned & Running Tasks for Today ({todaysTasks.length})
            </h2>
            <p className="text-xs text-gray-500 font-normal">
              Full overview of all tasks scheduled or ongoing for today with daily per-day breakdown
            </p>
          </ModalHeader>
          <ModalBody className="p-4 md:p-6 space-y-4">
            {todaysTasks.map((task) => {
              const hoursInfo = getTaskHoursInfo(task);
              const statusHighlight = getTaskStatusHighlight(task);
              const isAcknowledging = acknowledgingId === task._id;

              return (
                <div
                  key={task._id}
                  className={`bg-white dark:bg-gray-850 rounded-xl p-5 shadow-sm relative flex flex-col justify-between space-y-4 ${statusHighlight.borderClass}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-[11px] font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/40 px-2 py-0.5 rounded">
                            #{task.project?.projectNumber || "TASK"}
                          </span>
                          <span className="text-[11px] font-bold text-gray-600 dark:text-gray-400">
                            {task.project?.clientName || "General"}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-white">
                          {task.project?.projectName || "Unnamed Task"}
                        </h3>
                      </div>
                      <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border shrink-0 ${statusHighlight.badgeClass}`}>
                        {statusHighlight.badgeText}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-gray-200 dark:border-gray-700">
                        Role: {hoursInfo.empRole}
                      </span>
                      {/* Coordinator Badge */}
                      <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                        <UserCheck className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                        Coord: {task.coordinatorName || (Array.isArray(task.coordinatorsList) && task.coordinatorsList.length > 0 ? task.coordinatorsList.join(", ") : null) || task.coordinator?.name || (task.coordinatorId?.fullName ? task.coordinatorId.fullName : task.coordinatorId?.firstName ? `${task.coordinatorId.firstName} ${task.coordinatorId.lastName || ''}`.trim() : null) || "Unassigned"}
                      </span>
                      {/* Work Type Badge */}
                      <span className="bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold px-2.5 py-0.5 rounded-md border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                        <Briefcase className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                        Work Type: {Array.isArray(task.orderType) && task.orderType.length > 0 ? task.orderType.join(", ") : (task.orderType || task.taskType || "Standard")}
                      </span>
                      {hoursInfo.assignedDays > 1 && (
                        <span className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold px-2.5 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {hoursInfo.assignedDays} Days Duration ({hoursInfo.startDateStr} - {hoursInfo.endDateStr})
                        </span>
                      )}
                    </div>

                    <div className={`mt-4 p-3.5 rounded-xl space-y-2 border ${statusHighlight.boxBg}`}>
                      <div className="text-[11px] font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" /> Daily Breakdown
                      </div>
                      {hoursInfo.dailyBreakdown.length > 0 && (
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
                          {hoursInfo.dailyBreakdown.map((item, idx) => (
                            <div
                              key={idx}
                              className={`p-2 rounded-lg text-center min-w-[65px] ${
                                item.isToday
                                  ? "bg-amber-500 text-white font-extrabold"
                                  : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                              }`}
                            >
                              <div className={`text-[10px] ${item.isToday ? "text-amber-100 font-bold" : "text-gray-500"}`}>
                                {item.dateStr}
                              </div>
                              <div className="text-sm font-black mt-0.5">{item.hours}h</div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-200 dark:border-gray-700">
                        <span className="text-gray-600 dark:text-gray-400 font-semibold">Booked Today: <span class="text-blue-600 font-bold">{hoursInfo.bookedToday.toFixed(1)} hrs</span></span>
                        <span className="text-gray-900 dark:text-white font-extrabold">Total Defined: {hoursInfo.totalDefinedHours.toFixed(1)} hrs</span>
                      </div>
                      <div className="flex justify-between items-center text-xs pt-1 text-gray-700 dark:text-gray-300 font-medium">
                        <span>Remaining Hours:</span>
                        <span className="font-extrabold text-amber-700 dark:text-amber-400">
                          {hoursInfo.remainingHours.toFixed(1)} hrs remaining
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                    {!hoursInfo.hasAcknowledged ? (
                      <Button
                        size="sm"
                        color="warning"
                        className="font-bold text-xs text-white"
                        isLoading={isAcknowledging}
                        onPress={(e) => handleAcknowledgeClick(e, task)}
                      >
                        ✋ Acknowledge Task
                      </Button>
                    ) : (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" /> Task Acknowledged
                      </span>
                    )}

                    <Button
                      size="sm"
                      variant="flat"
                      className="font-bold text-xs"
                      onPress={() => {
                        onCloseViewAll();
                        onViewDetails?.(task);
                      }}
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" /> Details
                    </Button>
                  </div>
                </div>
              );
            })}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onCloseViewAll} className="font-bold text-xs">
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
