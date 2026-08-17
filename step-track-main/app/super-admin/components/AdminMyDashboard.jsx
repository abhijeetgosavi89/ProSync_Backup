"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { PostCall } from "@/app/assets/apicall";
import {
  Calendar, Clock, AlertCircle, CheckCircle, TrendingUp, Users,
  FileText, Target, BarChart3, Activity, Timer, Award, AlertTriangle,
  User, RefreshCw, Flag, Building, ExternalLink, Package, Shield,
  Briefcase, Flame, ClipboardCheck, Sparkles, ArrowRight,
} from "lucide-react";
import {
  Button, Card, CardBody, CardHeader, Progress, Chip, Badge,
  Select, SelectItem,
} from "@heroui/react";
import { addToast } from "@heroui/toast";
import { useMyTasks } from "@/app/hooks/useTaskData";
import { useTheme } from "@/app/components/ThemeProvider";
import Link from "next/link";

import QCAnalysisCard from "@/app/employee/components/QCAnalysisCard";
import MiniTaskCard from "@/app/employee/components/MiniTaskCard";
import NotificationCenter from "@/app/components/NotificationCenter";
import EmployeeTaskAcknowledgment from "@/app/employee/components/EmployeeTaskAcknowledgment";
import TaskDetailDrawer from "@/app/super-admin/taskScheduleV2/components/TaskDetailDrawer";
import { TrendingDown } from "lucide-react";

export default function AdminMyDashboard({ parentDateFilter, parentCustomDateRange }) {
  const user = useSelector((s) => s.user?.user);
  const { currentColors } = useTheme();

  const [taskStats, setTaskStats] = useState({});
  const [roleStats, setRoleStats] = useState({});
  const [leaveReport, setLeaveReport] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dateRange, setDateRange] = useState("month");
  const [filterDates, setFilterDates] = useState({ startDate: null, endDate: null });
  
  // Sync with parent filter if provided
  const effectiveDateFilter = parentDateFilter || dateRange;
  const [taskViewTab, setTaskViewTab] = useState("active");
  const [detailTask, setDetailTask] = useState(null);

  const { data: myTasks = [], isLoading: isTasksLoading, refetch: refetchTasks } = useMyTasks(user?._id);

  useEffect(() => { if (user?._id) { fetchStats(); fetchLeave(); } }, [effectiveDateFilter, parentCustomDateRange, user?._id]);

  const fetchStats = useCallback(async () => {
    if (!user?._id) return;
    setIsLoading(true);
    try {
      const now = new Date();
      let startDate, endDate = now.toISOString();
      switch (effectiveDateFilter) {
        case "day": startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(); break;
        case "week": startDate = new Date(now.getTime() - 7 * 86400000).toISOString(); break;
        case "month": startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString(); break;
        case "quarter": { const qm = Math.floor(now.getMonth() / 3) * 3; startDate = new Date(now.getFullYear(), qm, 1).toISOString(); break; }
        case "year": startDate = new Date(now.getFullYear(), 0, 1).toISOString(); break;
        case "custom": 
          if (parentCustomDateRange?.start) {
            startDate = new Date(parentCustomDateRange.start).toISOString();
            endDate = parentCustomDateRange.end ? new Date(parentCustomDateRange.end).toISOString() : new Date(parentCustomDateRange.start).toISOString();
          } else {
            startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
          }
          break;
        default: startDate = null; endDate = null;
      }
      setFilterDates({ startDate, endDate });
      const res = await PostCall("user-task-stats", { userId: user._id, ...(startDate && { startDate, endDate }) }, user.token);
      if (res.status === 200) {
        setTaskStats(res.data.stats || {});
        setRoleStats(res.data.stats?.roleStats || {});
      }
    } catch (e) { console.error(e); }
    finally { setIsLoading(false); }
  }, [user, effectiveDateFilter, parentCustomDateRange]);

  const fetchLeave = useCallback(async () => {
    try {
      const res = await PostCall("leave-by-employee", { id: user._id }, user.token);
      if (res.status === 200) setLeaveReport(res.data?.leaves || res.data?.report?.report || []);
      else setLeaveReport([]);
    } catch { setLeaveReport([]); }
  }, [user]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchStats(), fetchLeave(), refetchTasks()]);
    setIsRefreshing(false);
  };

  const activeTasks = myTasks.filter(t => t.draftingStatus !== "Completed");
  const completedTasks = myTasks.filter(t => t.draftingStatus === "Completed");
  const displayTasks = taskViewTab === "active" ? activeTasks : completedTasks.slice(0, 30);

  // ── StatCard ────────────────────────────────────────────────────────
  const StatCard = ({ title, value, icon: Icon, color, subtitle, iconColor, trend }) => (
    <Card className={`${color} border-none shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 overflow-hidden relative`}>
      <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-purple-500"}`} />
      <CardBody className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">{title}</p>
            <div className="flex items-baseline gap-2 mt-1">
              <p className="text-3xl font-bold text-gray-900 dark:text-white">{value || 0}</p>
              {trend !== undefined && trend !== null && (
                <span className={`inline-flex items-center text-xs font-medium px-1.5 py-0.5 rounded-full ${trend > 0 ? "text-green-700 bg-green-100" : trend < 0 ? "text-red-700 bg-red-100" : "text-gray-700 bg-gray-100"}`}>
                  {trend > 0 ? <TrendingUp className="h-3 w-3 mr-0.5" /> : trend < 0 ? <TrendingDown className="h-3 w-3 mr-0.5" /> : null}
                  {Math.abs(trend)}%
                </span>
              )}
            </div>
            {subtitle && <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{subtitle}</p>}
          </div>
          <div className={`p-3 rounded-xl ${iconColor || "bg-gray-100 dark:bg-gray-800"}`}>
            <Icon className="h-6 w-6 text-gray-700 dark:text-gray-300" />
          </div>
        </div>
      </CardBody>
    </Card>
  );

  if (isLoading || isTasksLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <RefreshCw className="w-6 h-6 animate-spin text-primary" />
        <span className="ml-2 text-default-500">Loading your dashboard…</span>
      </div>
    );
  }

  const todayCompletedCount = myTasks.filter(t => {
    if (t.draftingStatus !== "Completed") return false;
    return new Date(t.modifiedAt || t.createdAt).toDateString() === new Date().toDateString();
  }).length;

  const urgentTask = activeTasks.find(t => t.isUrgent || t.isOverdue) || activeTasks[0];

  return (
    <div className="space-y-6 animate-fade-in">


      {/* ── Stat Cards ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard title="Total Tasks" value={taskStats.totalTasks} icon={FileText} color="stat-card-blue" iconColor="bg-blue-100 dark:bg-blue-900/50" />
        <StatCard title="Completed" value={taskStats.completedTasks} icon={CheckCircle} color="stat-card-green" iconColor="bg-green-100 dark:bg-green-900/50" subtitle={`${(taskStats.completionRate || 0).toFixed(1)}% rate`} />
        <StatCard title="In Progress" value={taskStats.inProgressTasks} icon={Activity} color="stat-card-amber" iconColor="bg-amber-100 dark:bg-amber-900/50" />
        <StatCard title="On Hold" value={taskStats.onHoldTasks} icon={Timer} color="stat-card-purple" iconColor="bg-purple-100 dark:bg-purple-900/50" />
        <StatCard title="Overdue" value={taskStats.overdueTasks} icon={AlertTriangle} color="stat-card-rose" iconColor="bg-red-100 dark:bg-red-900/50" />
      </div>

      {/* ── Role-Based Insights ────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2"><Award className="h-6 w-6 text-yellow-500" /> Role-Based Insights</h3>
          <p className="text-sm text-gray-500">Hours per role • {effectiveDateFilter === "all" ? "All time" : effectiveDateFilter}</p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Object.entries(roleStats || {}).map(([role, data], i) => {
            const hours = typeof data === "number" ? data : (data?.hours || 0);
            const count = typeof data === "number" ? 0 : (data?.count || 0);
            if (hours === 0 && count === 0) return null;
            return (
              <Card key={role} className="border-none shadow-sm bg-white dark:bg-gray-800/50 hover:shadow-md transition-all">
                <CardBody className="p-4">
                  <div className="flex justify-between items-center mb-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{role}</p>
                    <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full">
                      {((hours / (taskStats.totalDraftingHours || 1)) * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <p className="text-2xl font-bold">{hours.toFixed(1)}</p>
                    <p className="text-xs text-gray-500">hours</p>
                  </div>
                  {count > 0 && <p className="text-xs text-gray-400 mt-1">{count} task{count !== 1 ? "s" : ""}</p>}
                  <Progress value={(hours / (taskStats.totalDraftingHours || 1)) * 100} size="sm" className="mt-3" color={i % 2 === 0 ? "primary" : "secondary"} aria-label={`${role} hours percentage`} />
                </CardBody>
              </Card>
            );
          })}
          {Object.keys(roleStats || {}).length === 0 && (
            <div className="col-span-full py-8 text-center bg-gray-50 dark:bg-gray-800/20 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
              <p className="text-gray-500 italic">No role-based metrics for this period</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Task Progress · Performance · Today's Focus ────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Task Progress */}
        <Card>
          <CardHeader><h3 className="text-lg font-semibold flex items-center gap-2"><BarChart3 className="h-5 w-5" /> Task Progress</h3></CardHeader>
          <CardBody className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1"><span>Completed Tasks</span><span>{(taskStats.completionRate || 0).toFixed(1)}%</span></div>
              <Progress value={taskStats.completionRate || 0} color="success" aria-label="Overall task completion rate" />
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

        {/* Performance */}
        <Card>
          <CardHeader><h3 className="text-lg font-semibold flex items-center gap-2"><TrendingUp className="h-5 w-5" /> Performance</h3></CardHeader>
          <CardBody className="space-y-4">
            <div className="space-y-3">
              {[
                { label: "Avg. Hours/Task", value: `${(taskStats.avgDraftingHours || 0).toFixed(1)}h` },
                { label: "High Priority", value: taskStats.highPriorityTasks || 0, color: "text-red-600" },
                { label: "Avg. Errors", value: (taskStats.avgErrorCount || 0).toFixed(1) },
                {
                  label: "Quality Score", color: "text-green-600",
                  value: (taskStats.avgErrorCount || 0) < 1 ? "Excellent" : (taskStats.avgErrorCount || 0) < 3 ? "Good" : "Needs Improvement"
                },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex justify-between items-center">
                  <span className="text-sm text-gray-600 dark:text-gray-400">{label}</span>
                  <span className={`font-semibold ${color || ""}`}>{value}</span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>

        {/* Today's Focus */}
        <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20">
          <CardHeader><h3 className="text-lg font-semibold flex items-center gap-2"><Target className="h-5 w-5 text-amber-600" /> Today's Focus</h3></CardHeader>
          <CardBody>
            <div className="space-y-4">
              {urgentTask ? (
                <div onClick={() => setDetailTask(urgentTask)} className={`p-3 rounded-lg border-l-4 cursor-pointer hover:shadow-md transition-shadow ${urgentTask.isOverdue ? "bg-red-50 dark:bg-red-950/30 border-red-500" : urgentTask.isUrgent ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500" : "bg-white dark:bg-gray-800 border-blue-500"}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <Chip size="sm" color={urgentTask.isOverdue ? "danger" : urgentTask.isUrgent ? "warning" : "primary"} variant="flat">
                      {urgentTask.isOverdue ? "Overdue" : urgentTask.isUrgent ? "Due Soon" : "Next Up"}
                    </Chip>
                  </div>
                  <p className="font-medium text-sm truncate">{urgentTask.project?.projectName}</p>
                  <p className="text-xs text-gray-500 mt-1">{urgentTask.project?.projectNumber} • {urgentTask.completionPercentage || 0}% complete</p>
                  <Progress value={urgentTask.completionPercentage || 0} size="sm" color={urgentTask.isOverdue ? "danger" : urgentTask.isUrgent ? "warning" : "primary"} className="mt-2" aria-label="Urgent task progress" />
                </div>
              ) : (
                <div className="text-center p-4 bg-green-50 dark:bg-green-950/30 rounded-lg">
                  <CheckCircle className="h-8 w-8 text-green-500 mx-auto mb-2" />
                  <p className="text-sm font-medium text-green-700 dark:text-green-300">All caught up!</p>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-amber-200 dark:border-amber-800">
                <div className="text-center"><div className="text-xl font-bold text-blue-600">{activeTasks.length}</div><div className="text-[10px] text-gray-500 uppercase">Active</div></div>
                <div className="text-center"><div className="text-xl font-bold text-green-600">{todayCompletedCount}</div><div className="text-[10px] text-gray-500 uppercase">Done Today</div></div>
                <div className="text-center"><div className="text-xl font-bold text-amber-600 flex items-center justify-center gap-0.5">{taskStats.completedTasks || 0}<Flame className="h-4 w-4" /></div><div className="text-[10px] text-gray-500 uppercase">Total Done</div></div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ── QC Analysis · Leave Summary ───────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <QCAnalysisCard startDate={filterDates.startDate} endDate={filterDates.endDate} />
        <Card className="bg-gradient-to-br from-violet-50 to-purple-50 dark:from-violet-950/30 dark:to-purple-950/20 border-none shadow-sm">
          <CardBody className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-violet-100 dark:bg-violet-900/50"><Calendar className="h-4 w-4 text-violet-600 dark:text-violet-400" /></div>
                <h4 className="font-semibold text-gray-900 dark:text-white">Leave Summary</h4>
              </div>
              <Link href="/super-admin/manageLeave" className="text-xs text-violet-600 hover:underline flex items-center gap-1">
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
                    {leaveReport.map((leave, idx) => {
                      const fromDateStr = new Date(leave.from).toLocaleDateString("en-US", { month: "short", day: "numeric" });
                      const toDateStr = leave.to ? new Date(leave.to).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
                      const isSameDay = leave.to ? new Date(leave.from).toDateString() === new Date(leave.to).toDateString() : true;

                      return (
                        <div key={leave._id || idx} className="p-2.5 bg-white/70 dark:bg-gray-800/60 rounded-lg shadow-sm border border-gray-150/50 dark:border-gray-700/30 flex justify-between items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-xs text-gray-900 dark:text-white">
                                {leave.type}
                              </span>
                              <span className="text-[10px] text-gray-400">•</span>
                              <span className="text-[10px] font-medium text-gray-500">
                                {fromDateStr} {leave.to && !isSameDay ? ` - ${toDateStr}` : ""}
                              </span>
                            </div>
                            {leave.description && (
                              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 italic">
                                "{leave.description}"
                              </p>
                            )}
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
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400">
                    <Calendar className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    <p className="text-xs">No recent leaves recorded</p>
                  </div>
                )}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ── My Tasks ──────────────────────────────────────────────── */}
      <Card className="border-none shadow-lg bg-white dark:bg-gradient-to-br dark:from-gray-800 dark:via-gray-850 dark:to-gray-900">
        <CardHeader className="flex justify-between items-center px-6 pt-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-100 to-indigo-100 dark:from-blue-900/60 dark:to-indigo-900/40 shadow-sm">
              <Briefcase className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">My Tasks</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">{myTasks.length} tasks assigned to you</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex bg-gray-100 dark:bg-gray-700/50 rounded-lg p-1">
              {["active", "completed"].map(tab => (
                <button key={tab} onClick={() => setTaskViewTab(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${taskViewTab === tab ? "bg-white dark:bg-gray-600 shadow-sm " + (tab === "active" ? "text-blue-600" : "text-green-600") : "text-gray-500 hover:text-gray-700"}`}>
                  {tab === "active" ? `Active (${activeTasks.length})` : `Completed (${completedTasks.length})`}
                </button>
              ))}
            </div>
            <Link href="/super-admin/taskHistory">
              <Button size="sm" variant="flat" color="primary" className="gap-1">
                View All <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardBody className="px-6 pb-6">
          {isTasksLoading ? (
            <div className="flex justify-center items-center h-40">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500" />
              <p className="ml-4 text-gray-600 dark:text-gray-400">Loading tasks…</p>
            </div>
          ) : displayTasks.length > 0 ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {displayTasks.slice(0, 30).map((task, i) => (
                  <MiniTaskCard key={task._id || i} task={task} onViewDetails={setDetailTask} compact />
                ))}
              </div>
              {myTasks.length > 30 && (
                <div className="mt-4 text-center">
                  <Link href="/super-admin/taskHistory">
                    <Button size="sm" variant="light" color="primary">+{myTasks.length - 30} more → View All</Button>
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800/40 dark:to-gray-900/60 rounded-xl border border-gray-100 dark:border-gray-700/30">
              <FileText className="h-14 w-14 mx-auto mb-4 text-gray-300 dark:text-gray-600" />
              <p className="text-gray-500 dark:text-gray-400 font-medium">{taskViewTab === "active" ? "No active tasks" : "No completed tasks yet"}</p>
              <p className="text-sm text-gray-400 mt-1">{taskViewTab === "active" ? "All your tasks are completed! 🎉" : "Completed tasks will appear here"}</p>
              <Button size="sm" variant="flat" color="primary" className="mt-4" onClick={handleRefresh}>
                <RefreshCw className="h-4 w-4 mr-2" /> Refresh
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* ── Task Detail Drawer — NO Lifecycle / Hours Logger / Employee Breakdown ── */}
      <TaskDetailDrawer
        task={detailTask}
        isOpen={!!detailTask}
        onClose={() => setDetailTask(null)}
        currentUser={user}
      />
    </div>
  );
}
