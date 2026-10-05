"use client";

import { PostCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import moment from "moment";
import { useMyTasks } from "@/app/hooks/useTaskData";
import { istDayBounds, istRangeForPreset, isSameIstDay } from "@/app/utilities/globalFunctions";
import { StatCard } from "./DashboardCards";
import {
  Calendar,
  Clock,
  AlertCircle,
  CheckCircle,
  TrendingUp,
  Users,
  FileText,
  Target,
  BarChart3,
  Activity,
  Timer,
  Award,
  AlertTriangle,
  User,
  RefreshCw,
  MapPin,
  FolderOpen,
  Flag,
  Building,
  Phone,
  Mail,
  ExternalLink,
  Package,
  Zap,
  Shield,
  X,
  Copy,
  MessageCircle,
} from "lucide-react";
import TaskComments from "@/app/components/TaskComments";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Progress,
  Chip,
  Divider,
  Badge,
  Select,
  SelectItem,
} from "@heroui/react";
import { addToast } from "@heroui/toast";
import ClockInSection from "./ClockInSection";
import QCAnalysisCard from "./QCAnalysisCard";
import AttendanceInsights from "./AttendanceInsights";
import NotificationCenter from "@/app/components/NotificationCenter";
import MiniTaskCard from "./MiniTaskCard";
import TaskQuickActionsEditor from "./TaskQuickActionsEditor";
import EmployeeTaskAcknowledgment from "./EmployeeTaskAcknowledgment";
import TaskDetailDrawer from "@/app/super-admin/taskScheduleV2/components/TaskDetailDrawer";
import Link from "next/link";
import { ArrowRight, Briefcase, Flame, ClipboardCheck, Sparkles, TrendingDown } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";
import CelebrationBanner from "@/app/components/CelebrationBanner";
import UnifiedDashboardHeader from "@/app/components/UnifiedDashboardHeader";
import TodayFocusHero from "./TodayFocusHero";
import { SurveyFocusCard } from "@/app/components/survey/SurveyFocus";

function DashBoard() {
  const user = useSelector((state) => state.user.user);
  const { currentColors } = useTheme();
  const [leaveReport, setLeaveReport] = useState([]);
  const [taskStats, setTaskStats] = useState({});
  const [roleStats, setRoleStats] = useState({});
  const { data: myTasks = [], isLoading: isTasksLoading, refetch: refetchTasks } = useMyTasks(user?._id);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // ✅ Date range filter for statistics
  const [dateFilter, setDateFilter] = useState("month"); // day, week, month, quarter, year, all
  const [customDateRange, setCustomDateRange] = useState({ start: null, end: null });

  // ✅ NEW: Tab state for Active/Completed tasks
  const [taskViewTab, setTaskViewTab] = useState("active"); // active | completed

  const [selectedTask, setSelectedTask] = useState(null);
  // Drawer state — replaces the heavy modal (no Lifecycle/Hours/Breakdown)
  const [detailTask, setDetailTask] = useState(null);

  // ✅ NEW: Modal state for Quick Actions Editor
  const [isQuickActionsOpen, setIsQuickActionsOpen] = useState(false);

  // ✅ Date range values for child components
  const [filterDates, setFilterDates] = useState({ startDate: null, endDate: null });

  // 🔒 Keep latest values in refs to avoid stale closures in WebSocket event listeners
  const userRef = useRef(user);
  useEffect(() => { userRef.current = user; }, [user]);

  const dateFilterRef = useRef(dateFilter);
  useEffect(() => { dateFilterRef.current = dateFilter; }, [dateFilter]);

  const customDateRangeRef = useRef(customDateRange);
  useEffect(() => { customDateRangeRef.current = customDateRange; }, [customDateRange]);

  // ✅ Helper to check if a task is scheduled for today
  // Compared on the IST calendar day: `toDateString()` uses the browser's zone,
  // so a worklog stored at 19:00 IST read as "tomorrow" for a UTC-set machine.
  const isScheduledForToday = useCallback((task) => {
    if (!task || !user?._id) return false;
    const emp = task.employee?.find(e => (e._id?.toString() || e.id?.toString()) === user._id.toString());
    if (!emp || !emp.workLogs) return false;
    return emp.workLogs.some(log => log.date && isSameIstDay(log.date, new Date()));
  }, [user?._id]);

  // `customDateRange` is only consulted when the filter is "custom"; depending on
  // the object identity re-fired this effect (and both network calls) on every
  // unrelated setState that recreated it.
  useEffect(() => {
    if (user?._id && user?.token) {
      getData();
      getTaskData(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id, user?.token, dateFilter, customDateRange.start, customDateRange.end]);

  // ✅ Real-Time Live WebSocket Listener (No refresh needed when admin updates tasks/hours)
  useEffect(() => {
    const handleLiveUpdate = () => {
      refetchTasks();
      getTaskData(true); // Silent update — no full page reload or UI flicker
    };
    window.addEventListener("task-live-update", handleLiveUpdate);
    return () => window.removeEventListener("task-live-update", handleLiveUpdate);
  }, [refetchTasks]);

  // ✅ NEW: Sync selectedTask with myTasks cache to reflect real-time updates
  //
  // Compares identity then `updatedAt` rather than JSON.stringify-ing both task
  // objects. Tasks carry nested employee/workLogs/stageHistory arrays, so the
  // old deep-serialise ran on the render path every time the cache changed.
  useEffect(() => {
    if (!selectedTask || myTasks.length === 0) return;
    const updatedMatch = myTasks.find(t => t._id === selectedTask._id);
    if (!updatedMatch || updatedMatch === selectedTask) return;
    if (updatedMatch.updatedAt !== selectedTask.updatedAt) {
      setSelectedTask(updatedMatch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTasks]);

  // Open drawer for task details
  const handleViewDetails = (task) => {
    setDetailTask(task);
  };

  // Quick Actions still uses selectedTask + isQuickActionsOpen separately
  const handleOpenQuickActions = (task) => {
    setSelectedTask(task);
    setIsQuickActionsOpen(true);
  };

  const getData = async () => {
    const currentUser = userRef.current || user;
    if (!currentUser?._id || !currentUser?.token) return;

    try {
      let obj = { id: currentUser._id };
      // Use correct backend route: /leave-by-employee
      let res = await PostCall("leave-by-employee", obj, currentUser.token);

      if (res.status === 200) {
        // Handle the leave-by-employee response format
        const data = res?.data?.leaves || res?.data?.report?.report || [];
        setLeaveReport(data);
      } else if (res.status === 204) {
        // No leaves found - not an error
        setLeaveReport([]);
      } else {
        console.log("Failed to get leave report:", res?.message);
      }
    } catch (err) {
      console.log("Error fetching leave data:", err);
      // Don't set error for leave data - it's optional
      setLeaveReport([]);
    }
  };

  const getTaskData = async (silent = false) => {
    const currentUser = userRef.current || user;
    if (!currentUser?._id || !currentUser?.token) return;

    try {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }

      const activeDateFilter = dateFilterRef.current || dateFilter;
      const activeCustomRange = customDateRangeRef.current || customDateRange;

      let startDate = null;
      let endDate = null;

      if (activeDateFilter === "custom") {
        const from = activeCustomRange.start;
        if (from) {
          const bounds = istDayBounds(from, activeCustomRange.end || from);
          startDate = bounds.startDate;
          endDate = bounds.endDate;
        } else {
          const { startKey, endKey } = istRangeForPreset("month");
          ({ startDate, endDate } = istDayBounds(startKey, endKey));
        }
      } else {
        const { startKey, endKey } = istRangeForPreset(activeDateFilter);
        if (startKey && endKey) {
          ({ startDate, endDate } = istDayBounds(startKey, endKey));
        }
      }

      const statsPayload = {
        userId: currentUser._id,
        ...(startDate && { startDate }),
        ...(endDate && { endDate })
      };

      const statsRes = await PostCall("user-task-stats", statsPayload, currentUser.token);

      if (statsRes.status === 200) {
        setTaskStats(statsRes.data.stats);
        if (statsRes.data.stats.roleStats) {
          setRoleStats(statsRes.data.stats.roleStats);
        }
        setFilterDates({ startDate, endDate });
        if (silent) setError(null);
      } else if (statsRes.status === 400) {
        console.log("Stats error:", statsRes.message);
        if (!silent) setError(statsRes.message);
        return;
      } else {
        console.log("Failed to get task stats:", statsRes.message);
        if (!silent) setError("Failed to load task statistics");
        return;
      }

    } catch (err) {
      console.log("Error fetching stats data:", err);
      if (!silent) setError("Failed to load task stats");
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([getData(), getTaskData(), refetchTasks()]);
    setIsRefreshing(false);
  };

  // StatCard and TaskCard now live in ./DashboardCards.jsx at module scope.
  // Defining them inside this component gave them a fresh identity on every
  // render, which made React remount the whole card subtree each time.


  // Error state (keep existing error handling)
  if (error && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
          Something went wrong
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">{error}</p>
        <Button onClick={handleRefresh} color="primary">
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <CelebrationBanner />
      <UnifiedDashboardHeader
        user={user}
        taskStats={taskStats}
        dateFilter={dateFilter}
        setDateFilter={setDateFilter}
        customDateRange={customDateRange}
        setCustomDateRange={setCustomDateRange}
        handleRefresh={handleRefresh}
        loading={isRefreshing}
      />

      {/* ✅ EXCLUSIVE HERO HUB: Today's Focus (Multi-day duration, carousel, upfront hours, live sync) */}
      <SurveyFocusCard />
      <TodayFocusHero
        tasks={myTasks}
        user={user}
        onViewDetails={handleViewDetails}
        onAcknowledged={() => {
          refetchTasks();
          getTaskData();
        }}
      />

      {/* ✅ ENHANCED: Quick Stats Grid with improved colors */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Tasks"
          value={taskStats.totalTasks}
          icon={FileText}
          color="stat-card-blue"
          iconColor="bg-blue-100 dark:bg-blue-900/50"
        />
        <StatCard
          title="Completed"
          value={taskStats.completedTasks}
          icon={CheckCircle}
          color="stat-card-green"
          iconColor="bg-green-100 dark:bg-green-900/50"
          subtitle={`${(taskStats.completionRate || 0).toFixed(1)}% completion`}
        />
        <StatCard
          title="In Progress"
          value={taskStats.inProgressTasks}
          icon={Activity}
          color="stat-card-amber"
          iconColor="bg-amber-100 dark:bg-amber-900/50"
        />
        <StatCard
          title="On Hold"
          value={taskStats.onHoldTasks}
          icon={Timer}
          color="stat-card-purple"
          iconColor="bg-purple-100 dark:bg-purple-900/50"
        />
        <StatCard
          title="Overdue"
          value={taskStats.overdueTasks}
          icon={AlertTriangle}
          color="stat-card-rose"
          iconColor="bg-red-100 dark:bg-red-900/50"
        />
      </div>

      {/* ✅ NEW: Role-Based Insights Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Award className="h-6 w-6 text-yellow-500" />
            Role-Based Insights
          </h3>
          <p className="text-sm text-gray-500">Hours spent per role • {dateFilter === "all" ? "All time" : dateFilter}</p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Object.entries(roleStats || {}).map(([role, data], index) => {
            // Handle both old format (number) and new format (object) for backward compatibility
            const hours = typeof data === 'number' ? data : (data?.hours || 0);
            const count = typeof data === 'number' ? 0 : (data?.count || 0);

            if (hours === 0 && count === 0) return null;

            return (
              <Card key={role} className="border-none shadow-sm bg-white dark:bg-gray-800/50 hover:shadow-md transition-all">
                <CardBody className="p-4">
                  <div className="flex justify-between items-center mb-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{role}</p>
                    <Badge variant="flat" color="primary" className="text-[10px]">
                      {((hours / (taskStats.totalDraftingHours || 1)) * 100).toFixed(0)}%
                    </Badge>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <p className="text-2xl font-bold">{hours.toFixed(1)}</p>
                    <p className="text-xs text-gray-500">hours</p>
                  </div>
                  {count > 0 && (
                    <p className="text-xs text-gray-400 mt-1">
                      {count} task{count !== 1 ? 's' : ''}
                    </p>
                  )}
                  <Progress
                    value={(hours / (taskStats.totalDraftingHours || 1)) * 100}
                    size="sm"
                    className="mt-3"
                    color={index % 2 === 0 ? "primary" : "secondary"}
                    aria-label={`${role} hours percentage`}
                  />
                </CardBody>
              </Card>
            );
          })}
          {Object.values(roleStats || {}).every(val => (typeof val === 'number' ? val === 0 : val.hours === 0)) && (
            <div className="col-span-full py-8 text-center bg-gray-50 dark:bg-gray-800/20 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
              <p className="text-gray-500 italic">No role-based metrics logged for this period</p>
            </div>
          )}
        </div>
      </div>

      {/* Performance Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Task Progress */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Task Progress
            </h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Completed Tasks</span>
                <span>{(taskStats.completionRate || 0).toFixed(1)}%</span>
              </div>
              <Progress
                value={taskStats.completionRate || 0}
                color="success"
                className="max-w-full"
                aria-label="Task completion progress"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="text-center p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                <div className="text-2xl font-bold text-green-600">{taskStats.completedTasks || 0}</div>
                <div className="text-gray-600 dark:text-gray-400">Done</div>
              </div>
              <div className="text-center p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <div className="text-2xl font-bold text-blue-600">{taskStats.inProgressTasks || 0}</div>
                <div className="text-gray-600 dark:text-gray-400">Active</div>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Performance Stats */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Performance
            </h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600 dark:text-gray-400">Avg. Hours/Task</span>
                <span className="font-semibold">{(taskStats.avgDraftingHours || 0).toFixed(1)}h</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600 dark:text-gray-400">High Priority</span>
                <span className="font-semibold text-red-600">{taskStats.highPriorityTasks || 0}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600 dark:text-gray-400">Avg. Errors</span>
                <span className="font-semibold">{(taskStats.avgErrorCount || 0).toFixed(1)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600 dark:text-gray-400">Quality Score</span>
                <span className="font-semibold text-green-600">
                  {(taskStats.avgErrorCount || 0) < 1 ? 'Excellent' :
                    (taskStats.avgErrorCount || 0) < 3 ? 'Good' : 'Needs Improvement'}
                </span>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Daily Tasks Summary & Quick Action Card */}
        <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20">
          <CardHeader>
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-600" />
              Daily Workspace Overview
            </h3>
          </CardHeader>
          <CardBody>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 p-3 bg-white/80 dark:bg-gray-800/80 rounded-xl border border-amber-200/60 dark:border-amber-800/60">
                <div className="text-center">
                  <div className="text-2xl font-black text-blue-600">{myTasks.filter(t => t.draftingStatus !== "Completed").length}</div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase">Active</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-black text-green-600">
                    {myTasks.filter(t => {
                      if (t.draftingStatus !== "Completed") return false;
                      const completedDate = new Date(t.modifiedAt || t.createdAt);
                      return completedDate.toDateString() === new Date().toDateString();
                    }).length}
                  </div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase">Done Today</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-black text-amber-600 flex items-center justify-center gap-0.5">
                    {taskStats.completedTasks || 0}
                    <Flame className="h-4 w-4" />
                  </div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase">Total Done</div>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ✅ ENHANCED: Quality & Performance Section (Attendance moved to Horilla) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <QCAnalysisCard startDate={filterDates.startDate} endDate={filterDates.endDate} />
        {/* ClockInSection and AttendanceInsights removed - will integrate with Horilla */}
        {/* Compact Leave Summary Card */}
        <Card className="bg-gradient-to-br from-violet-50 to-purple-50 dark:from-violet-950/30 dark:to-purple-950/20 border-none shadow-sm">
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-violet-100 dark:bg-violet-900/50">
                  <Calendar className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                </div>
                <h4 className="font-semibold text-gray-900 dark:text-white">Leave Summary</h4>
              </div>
              <Link href="/employee/manageLeave" className="text-xs text-violet-600 hover:underline flex items-center gap-1">
                Apply Leave <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
              {/* Left Column: Stats Stack */}
              <div className="flex flex-col gap-2">
                <div className="p-3 bg-white/60 dark:bg-gray-800/50 rounded-xl text-center shadow-sm">
                  <div className="text-2xl font-bold text-violet-700 dark:text-violet-400">{leaveReport.length || 0}</div>
                  <div className="text-[10px] uppercase tracking-wide text-gray-500 font-medium">Applied</div>
                </div>
                <div className="p-3 bg-white/60 dark:bg-gray-800/50 rounded-xl text-center shadow-sm">
                  <div className="text-2xl font-bold text-green-600">{leaveReport.filter(l => l.status === "Approved").length}</div>
                  <div className="text-[10px] uppercase tracking-wide text-gray-500 font-medium">Approved</div>
                </div>
                <div className="p-3 bg-white/60 dark:bg-gray-800/50 rounded-xl text-center shadow-sm">
                  <div className="text-2xl font-bold text-amber-600">{leaveReport.filter(l => l.status === "Pending").length}</div>
                  <div className="text-[10px] uppercase tracking-wide text-gray-500 font-medium">Pending</div>
                </div>
              </div>

              {/* Right Columns (span 2): Recent Leaves Feed */}
              <div className="md:col-span-2 bg-white/40 dark:bg-gray-800/30 rounded-xl p-3 border border-violet-100 dark:border-violet-900/30">
                <p className="text-xs font-semibold text-violet-800 dark:text-violet-400 mb-2 uppercase tracking-wide">Recent History</p>
                {leaveReport.length > 0 ? (
                  <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                    {leaveReport.map((leave, idx) => (
                      <div key={leave._id || idx} className="p-2.5 bg-white/70 dark:bg-gray-800/60 rounded-lg shadow-sm border border-gray-150/50 dark:border-gray-700/30 flex justify-between items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-xs text-gray-900 dark:text-white">
                              {leave.type}
                            </span>
                            <span className="text-[10px] text-gray-400">•</span>
                            <span className="text-[10px] font-medium text-gray-500">
                              {moment(leave.from).format("MMM DD")} {leave.to && moment(leave.from).format("YYYY-MM-DD") !== moment(leave.to).format("YYYY-MM-DD") ? ` - ${moment(leave.to).format("MMM DD")}` : ""}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 italic">
                            "{leave.description}"
                          </p>
                        </div>
                        <Chip
                          size="sm"
                          variant="flat"
                          color={leave.status === "Approved" ? "success" : leave.status === "Pending" ? "warning" : "danger"}
                          className="text-[9px] h-5 shrink-0"
                        >
                          {leave.status}
                        </Chip>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400 text-xs italic">
                    No leaves logged.
                  </div>
                )}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ✅ REDESIGNED: Active Tasks - Mini Cards Grid with Tabs */}
      <Card className="border-none shadow-lg dark:shadow-2xl dark:shadow-black/20 bg-white dark:bg-gradient-to-br dark:from-gray-800 dark:via-gray-850 dark:to-gray-900">
        <CardHeader className="flex justify-between items-center px-6 pt-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-100 to-indigo-100 dark:from-blue-900/60 dark:to-indigo-900/40 shadow-sm">
              <Briefcase className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                My Tasks
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {myTasks?.length || 0} tasks assigned to you
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Active/Completed Tabs */}
            <div className="flex bg-gray-100 dark:bg-gray-700/50 rounded-lg p-1">
              <button
                onClick={() => setTaskViewTab("active")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200 ${taskViewTab === "active"
                  ? "bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-400 shadow-sm"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                  }`}
              >
                Active
              </button>
              <button
                onClick={() => setTaskViewTab("completed")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200 ${taskViewTab === "completed"
                  ? "bg-white dark:bg-gray-600 text-green-600 dark:text-green-400 shadow-sm"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                  }`}
              >
                Completed
              </button>
            </div>
            <Link href="/employee/taskHistory">
              <Button size="sm" variant="flat" color="primary" className="gap-1">
                View All
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardBody className="px-6 pb-6">
          {isTasksLoading ? (
            <div className="flex justify-center items-center h-40">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500"></div>
              <p className="ml-4 text-gray-600 dark:text-gray-400">Loading your tasks...</p>
            </div>
          ) : (() => {
            // Filter tasks based on active tab
            let filteredTasks = taskViewTab === "active"
              ? myTasks?.filter(t => t.draftingStatus !== "Completed") || []
              : myTasks?.filter(t => t.draftingStatus === "Completed").slice(0, 30) || [];

            if (taskViewTab === "active") {
              filteredTasks = [...filteredTasks].sort((a, b) => {
                const aScheduled = isScheduledForToday(a);
                const bScheduled = isScheduledForToday(b);
                if (aScheduled && !bScheduled) return -1;
                if (!aScheduled && bScheduled) return 1;

                const aUrgent = a.isUrgent || a.isOverdue;
                const bUrgent = b.isUrgent || b.isOverdue;
                if (aUrgent && !bUrgent) return -1;
                if (!aUrgent && bUrgent) return 1;

                return 0;
              });
            }

            return filteredTasks.length > 0 ? (
              <>
                {/* Mini cards grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {filteredTasks.slice(0, 30).map((task, index) => (
                    <MiniTaskCard
                      key={task._id || index}
                      task={task}
                      onViewDetails={handleViewDetails}
                      compact
                    />
                  ))}
                </div>

                {/* Show more indicator */}
                {myTasks.length > 30 && (
                  <div className="mt-4 text-center">
                    <Link href="/employee/taskHistory">
                      <Button size="sm" variant="light" color="primary">
                        +{myTasks.length - 30} more tasks → View All
                      </Button>
                    </Link>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-12 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800/40 dark:to-gray-900/60 rounded-xl border border-gray-100 dark:border-gray-700/30">
                <FileText className="h-14 w-14 mx-auto mb-4 text-gray-300 dark:text-gray-600" />
                <p className="text-gray-500 dark:text-gray-400 font-medium">
                  {taskViewTab === "active" ? "No active tasks" : "No completed tasks yet"}
                </p>
                <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">
                  {taskViewTab === "active"
                    ? "All your tasks are completed! 🎉"
                    : "Completed tasks will appear here"}
                </p>
                <Button
                  size="sm"
                  variant="flat"
                  color="primary"
                  className="mt-4"
                  onClick={handleRefresh}
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Refresh
                </Button>
              </div>
            );
          })()}
        </CardBody>
      </Card>

      {/* Task Detail Drawer — no Lifecycle, no Hours Logger, no Employee Breakdown */}
      <TaskDetailDrawer
        task={detailTask}
        isOpen={!!detailTask}
        onClose={() => setDetailTask(null)}
        currentUser={user}
      />

      {/* ✅ NEW: Quick Actions Editor Modal */}
      <TaskQuickActionsEditor
        task={selectedTask}
        isOpen={isQuickActionsOpen}
        onClose={() => setIsQuickActionsOpen(false)}
        onSave={(updatedTask) => {
          // Now handled completely by React Query and WebSocket context cache invalidation automatically!
          setIsQuickActionsOpen(false);
          addToast({
            title: 'Task Updated',
            description: `Successfully updated hours for ${updatedTask.project?.projectName || 'Project'}.`,
            color: 'success',
          });
        }}
      />
    </div>
  );
}

export default isAuth(DashBoard, ["employee", "admin"]);
