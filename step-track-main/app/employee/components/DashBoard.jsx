"use client";

import { PostCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { useEffect, useState, useCallback, useMemo } from "react";
import { useSelector } from "react-redux";
import moment from "moment";
import { useMyTasks } from "@/app/hooks/useTaskData";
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

  // ✅ Helper to check if a task is scheduled for today
  const isScheduledForToday = useCallback((task) => {
    if (!task || !user?._id) return false;
    const todayStr = new Date().toDateString();
    const emp = task.employee?.find(e => (e._id?.toString() || e.id?.toString()) === user._id.toString());
    if (!emp || !emp.workLogs) return false;
    return emp.workLogs.some(log => log.date && new Date(log.date).toDateString() === todayStr);
  }, [user?._id]);

  useEffect(() => {
    getData();
    getTaskData();
  }, [dateFilter, customDateRange]); // Re-fetch when date range changes

  // ✅ Real-Time Live WebSocket Listener (No refresh needed when admin updates tasks/hours)
  useEffect(() => {
    const handleLiveUpdate = () => {
      refetchTasks();
      getTaskData();
    };
    window.addEventListener("task-live-update", handleLiveUpdate);
    return () => window.removeEventListener("task-live-update", handleLiveUpdate);
  }, [refetchTasks]);

  // ✅ NEW: Sync selectedTask with myTasks cache to reflect real-time updates
  useEffect(() => {
    if (selectedTask && myTasks.length > 0) {
      const updatedMatch = myTasks.find(t => t._id === selectedTask._id);
      if (updatedMatch && JSON.stringify(updatedMatch) !== JSON.stringify(selectedTask)) {
        setSelectedTask(updatedMatch);
      }
    }
  }, [myTasks]); // Depend only on myTasks changing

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
    try {
      let obj = { id: user._id };
      // Use correct backend route: /leave-by-employee
      let res = await PostCall("leave-by-employee", obj, user.token);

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

  const getTaskData = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Calculate date range with full 00:00:00.000 to 23:59:59.999 boundaries
      const now = new Date();
      let startDate, endDate;

      switch (dateFilter) {
        case "day":
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
          endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
          break;
        case "week": {
          const currentDay = now.getDay();
          const distanceToMonday = now.getDate() - currentDay + (currentDay === 0 ? -6 : 1);
          const monday = new Date(now.getFullYear(), now.getMonth(), distanceToMonday, 0, 0, 0, 0);
          const sunday = new Date(now.getFullYear(), now.getMonth(), distanceToMonday + 6, 23, 59, 59, 999);
          startDate = monday.toISOString();
          endDate = sunday.toISOString();
          break;
        }
        case "month":
          startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString();
          break;
        case "quarter": {
          const quarterMonth = Math.floor(now.getMonth() / 3) * 3;
          startDate = new Date(now.getFullYear(), quarterMonth, 1, 0, 0, 0, 0).toISOString();
          endDate = new Date(now.getFullYear(), quarterMonth + 3, 0, 23, 59, 59, 999).toISOString();
          break;
        }
        case "year":
          startDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).toISOString();
          endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999).toISOString();
          break;
        case "custom":
          if (customDateRange.start) {
            const s = new Date(customDateRange.start);
            s.setHours(0, 0, 0, 0);
            startDate = s.toISOString();
            const e = customDateRange.end ? new Date(customDateRange.end) : new Date(s);
            e.setHours(23, 59, 59, 999);
            endDate = e.toISOString();
          } else {
            startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString();
          }
          break;
        case "all":
        default:
          startDate = null;
          endDate = null;
          break;
      }

      const statsPayload = {
        userId: user._id,
        ...(startDate && { startDate }),
        ...(endDate && { endDate })
      };

      const statsRes = await PostCall("user-task-stats", statsPayload, user.token);

      if (statsRes.status === 200) {
        setTaskStats(statsRes.data.stats);
        if (statsRes.data.stats.roleStats) {
          setRoleStats(statsRes.data.stats.roleStats);
        }
        setFilterDates({ startDate, endDate });
      } else if (statsRes.status === 400) {
        console.log("Stats error:", statsRes.message);
        setError(statsRes.message);
        return;
      } else {
        console.log("Failed to get task stats:", statsRes.message);
        setError("Failed to load task statistics");
        return;
      }

    } catch (err) {
      console.log("Error fetching stats data:", err);
      setError("Failed to load task stats");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([getData(), getTaskData(), refetchTasks()]);
    setIsRefreshing(false);
  };

  // ✅ ENHANCED: Stat Card with better styling
  const StatCard = ({ title, value, icon: Icon, color, trend, subtitle, iconColor }) => (
    <Card className={`${color} border-none shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 overflow-hidden relative`}>
      {/* Decorative gradient line at top */}
      <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${currentColors?.gradient || 'from-blue-500 to-purple-500'}`} />
      <CardBody className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">{title}</p>
            <div className="flex items-baseline gap-2 mt-1">
              <p className="text-3xl font-bold text-gray-900 dark:text-white">{value || 0}</p>
              {trend !== undefined && trend !== null && (
                <span className={`inline-flex items-center text-xs font-medium px-1.5 py-0.5 rounded-full ${trend > 0
                  ? 'text-green-700 bg-green-100 dark:text-green-400 dark:bg-green-900/30'
                  : trend < 0
                    ? 'text-red-700 bg-red-100 dark:text-red-400 dark:bg-red-900/30'
                    : 'text-gray-700 bg-gray-100 dark:text-gray-400 dark:bg-gray-800'
                  }`}>
                  {trend > 0 ? <TrendingUp className="h-3 w-3 mr-0.5" /> : trend < 0 ? <TrendingDown className="h-3 w-3 mr-0.5" /> : null}
                  {Math.abs(trend)}%
                </span>
              )}
            </div>
            {subtitle && <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{subtitle}</p>}
          </div>
          <div className={`p-3 rounded-xl ${iconColor || 'bg-gray-100 dark:bg-gray-800'}`}>
            <Icon className="h-6 w-6 text-gray-700 dark:text-gray-300" />
          </div>
        </div>
      </CardBody>
    </Card>
  );



  const TaskCard = ({ task }) => {
    const getPriorityColor = (priority) => {
      switch (priority) {
        case 'High': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
        case 'Medium': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
        case 'Low': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
        default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
      }
    };

    const getStatusColor = (status) => {
      switch (status) {
        case 'Completed': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
        case 'In Progress': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
        case 'Pending': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
        case 'Not Started': return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
        default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
      }
    };

    const getDifficultyColor = (difficulty) => {
      switch (difficulty) {
        case 'Easy': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
        case 'Moderate': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
        case 'Complex': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
        default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
      }
    };

    const getQualityColor = (score) => {
      switch (score) {
        case 'Excellent': return 'text-green-600';
        case 'Good': return 'text-blue-600';
        case 'Fair': return 'text-yellow-600';
        case 'Needs Improvement': return 'text-red-600';
        default: return 'text-gray-600';
      }
    };

    const isOverdue = task.isOverdue;
    const isUrgent = task.isUrgent;
    const daysUntilDue = task.daysUntilDue;

    return (
      <Card className={`hover:shadow-lg transition-all duration-200 border-l-4 ${isOverdue ? 'border-l-red-500 shadow-red-100' :
        isUrgent ? 'border-l-orange-500 shadow-orange-100' :
          'border-l-blue-500'
        }`}>
        <CardBody className="p-5">
          {/* Header with Project Info */}
          <div className="flex justify-between items-start mb-4">
            <div className="flex-1 min-w-0">
              <h4 className="font-semibold text-base text-gray-900 dark:text-white truncate">
                {task.project?.projectName || 'Unnamed Project'}
              </h4>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                {task.project?.projectNumber} • {task.project?.clientName}
              </p>
            </div>

            {/* Priority & Status Badges */}
            <div className="flex flex-col gap-1 ml-3">
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(task.priority)}`}>
                {task.priority || 'Normal'}
              </span>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.draftingStatus)}`}>
                {task.draftingStatus || 'Unknown'}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mb-4">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-gray-600 dark:text-gray-400">Progress</span>
              <span className="font-medium">{task.completionPercentage || 0}%</span>
            </div>
            <Progress
              value={task.completionPercentage || 0}
              color={task.completionPercentage === 100 ? "success" :
                task.completionPercentage >= 70 ? "primary" :
                  task.completionPercentage >= 30 ? "warning" : "danger"}
              size="sm"
              aria-label="Task progress"
            />
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-gray-50 dark:bg-gray-800 p-2 rounded-lg">
              <div className="flex items-center gap-1 mb-1">
                <Timer className="h-3 w-3 text-blue-500" />
                <span className="text-xs text-gray-600 dark:text-gray-400">Your Hours</span>
              </div>
              <div className="font-semibold text-sm">
                {task.userHours || 0}h
                {task.userQcHours > 0 && (
                  <span className="text-xs text-gray-500 ml-1">
                    (+{task.userQcHours}h QC)
                  </span>
                )}
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800 p-2 rounded-lg">
              <div className="flex items-center gap-1 mb-1">
                <Users className="h-3 w-3 text-green-500" />
                <span className="text-xs text-gray-600 dark:text-gray-400">Team Size</span>
              </div>
              <div className="font-semibold text-sm">
                {task.totalTeamMembers || 0} members
              </div>
            </div>
          </div>

          {/* Task Details */}
          <div className="space-y-2 text-xs text-gray-600 dark:text-gray-400 mb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-3 w-3" />
                <span>Type: {task.taskType || 'N/A'}</span>
              </div>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getDifficultyColor(task.difficultyLevel)}`}>
                {task.difficultyLevel || 'Unknown'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="h-3 w-3" />
              <span className={isOverdue ? 'text-red-600 font-medium' : isUrgent ? 'text-orange-600 font-medium' : ''}>
                Due: {task.dueDateByClient ? new Date(task.dueDateByClient).toLocaleDateString() : 'N/A'}
                {isOverdue && ` (${Math.abs(daysUntilDue)} days overdue)`}
                {!isOverdue && daysUntilDue > 0 && ` (${daysUntilDue} days left)`}
                {isUrgent && ' ⚠️'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="h-3 w-3" />
                <span>Your Role: {task.userRole || 'N/A'}</span>
              </div>
              <span className={`text-xs font-medium ${getQualityColor(task.qualityScore)}`}>
                {task.qualityScore}
              </span>
            </div>

            {/* Order Types */}
            {task.orderType && task.orderType.length > 0 && (
              <div className="flex items-center gap-2">
                <FileText className="h-3 w-3" />
                <span>Orders: {task.orderType.slice(0, 2).join(', ')}{task.orderType.length > 2 ? `... (+${task.orderType.length - 2})` : ''}</span>
              </div>
            )}
          </div>

          {/* Error & Quality Info */}
          {(task.userErrorCount > 0 || task.totalErrorCount > 0) && (
            <div className="border-t pt-3 mb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-3 w-3 text-orange-500" />
                  <span className="text-xs text-gray-600 dark:text-gray-400">
                    Your Errors:
                    <span className={`ml-1 font-medium ${task.userErrorCount > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                      {task.userErrorCount || 0}
                    </span>
                  </span>
                </div>
                <span className="text-xs text-gray-500">
                  Team Total: {task.totalErrorCount || 0}
                </span>
              </div>
              {task.userErrors && task.userErrors.length > 0 && (
                <div className="flex gap-1 mt-2">
                  {task.userErrors.slice(0, 3).map((error, idx) => (
                    <div
                      key={idx}
                      className="w-3 h-3 rounded-full border border-white"
                      style={{ backgroundColor: error.errorColor }}
                      title={error.errorTypeId}
                    />
                  ))}
                  {task.userErrors.length > 3 && (
                    <span className="text-xs text-gray-500 ml-1">+{task.userErrors.length - 3}</span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Team Members Preview */}
          {task.teamMembers && task.teamMembers.length > 0 && (
            <div className="border-t pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-600 dark:text-gray-400">Team Members</span>
                <span className="text-xs text-gray-500">Total: {task.draftingHours}h</span>
              </div>
              <div className="flex gap-1">
                {task.teamMembers.slice(0, 4).map((member, idx) => (
                  <div
                    key={member._id}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-medium border-2 border-white shadow-sm"
                    style={{ backgroundColor: member.color }}
                    title={`${member.name} (${member.workType}) - ${member.totalHours}h`}
                  >
                    {member.initial}
                  </div>
                ))}
                {task.teamMembers.length > 4 && (
                  <div className="w-6 h-6 rounded-full bg-gray-300 dark:bg-gray-600 flex items-center justify-center text-xs text-gray-600 dark:text-gray-400 border-2 border-white shadow-sm">
                    +{task.teamMembers.length - 4}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ✅ UPDATED: Quick Actions with View Details */}
          <div className="flex gap-2 mt-4 pt-3 border-t">
            {task.logSheetLink && (
              <Button
                size="sm"
                variant="flat"
                className="text-xs flex-1"
                onClick={() => window.open(task.logSheetLink, '_blank')}
              >
                View Log Sheet
              </Button>
            )}
            <Button
              size="sm"
              color="primary"
              variant="flat"
              className="text-xs flex-1"
              onClick={() => handleViewDetails(task)} // ✅ Updated to handle view details
            >
              View Details
            </Button>
          </div>
        </CardBody>
      </Card>
    );
  };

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
