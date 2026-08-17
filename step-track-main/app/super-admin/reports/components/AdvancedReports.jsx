"use client";
import axios from "axios";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import {
  Select,
  SelectItem,
  Card,
  CardBody,
  CardHeader,
  Tabs,
  Tab,
  Progress,
  Chip,
  Avatar,
  Divider,
  Tooltip,
  Spinner,
} from "@heroui/react";
import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import React, { useEffect, useState, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import {
  Download,
  FileText,
  BarChart3,
  PieChart,
  TrendingUp,
  Users,
  Clock,
  Target,
  Award,
  AlertTriangle,
  CheckCircle2,
  Calendar as CalendarIcon, // Renamed icon
  Filter,
  RefreshCw,
  Printer,
  Share2,
  ChevronRight,
  Activity,
  Zap,
  Star,
  Trophy,
  ArrowUpRight,
  ArrowDownRight,
  FileSpreadsheet,
} from "lucide-react";

// Date Picker Imports
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip as ChartTooltip,
  Legend,
  ArcElement,
  RadialLinearScale,
  Colors
} from "chart.js";
import { Line, Doughnut, PolarArea, Radar } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  ChartTooltip,
  Legend,
  ArcElement,
  RadialLinearScale,
  Colors
);

export default function AdvancedReports() {
  const reportRef = useRef(null);
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [reportFilter, setReportFilter] = useState(["month"]);
  const [customDateRange, setCustomDateRange] = useState({ from: undefined, to: undefined });  // Additional stats
  const [teamStats, setTeamStats] = useState(null);
  const [allTasks, setAllTasks] = useState([]); // Store all tasks for client-side filtering
  const [allEmployees, setAllEmployees] = useState([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [isExporting, setIsExporting] = useState(false);

  // Removed Master Data States

  // States for user autocomplete
  const [usersList, setUsersList] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [selectedUserKey, setSelectedUserKey] = useState("");

  const user = useSelector((state) => state.user.user);

  // Check if user is admin or regular user/employee
  const isAdmin = user?.userRole === "admin" || user?.userRole === "Super" || user?.userRole === "Super Developer";
  const isUser = user?.userRole === "user" || user?.userRole === "employee";

  // Helper to check if a date is within range
  const isDateInFilter = (dateString, filters, range) => {
    if (!dateString) return false;
    const date = new Date(dateString);
    const now = new Date();

    // If multiple filters, we usually take the union or intersection. 
    // Here we assume "OR" or priority. 
    // If "custom" is present, it overrides others.
    if (filters.includes("custom")) {
      if (!range?.from) return true; // If only "custom" picked but no date, show all or none? Show all for now.
      const from = new Date(range.from);
      from.setHours(0, 0, 0, 0);
      const to = range.to ? new Date(range.to) : new Date(range.from);
      to.setHours(23, 59, 59, 999);
      return date >= from && date <= to;
    }

    if (filters.includes("all")) return true;

    // Default checks for standard filters (taking the widest if multiple)
    // Simple logic: check if it matches ANY of the selected standard filters
    return filters.some(filter => {
      const today = new Date();
      switch (filter) {
        case "day":
          return date.toDateString() === today.toDateString();
        case "week":
          const startOfWeek = new Date(today);
          startOfWeek.setDate(today.getDate() - today.getDay());
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          return date >= startOfWeek && date <= endOfWeek;
        case "month":
          return date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
        case "quarter":
          const currentQuarter = Math.floor((today.getMonth() + 3) / 3);
          const taskQuarter = Math.floor((date.getMonth() + 3) / 3);
          return currentQuarter === taskQuarter && date.getFullYear() === today.getFullYear();
        case "annually":
          return date.getFullYear() === today.getFullYear();
        default:
          return false;
      }
    });
  };

  // Fetch users list for autocomplete (admin only)
  useEffect(() => {
    const fetchUsers = async () => {
      // ... (fetchUsers logic remains same or can be omitted if not changing)
      if (!isAdmin) return;

      setUsersLoading(true);
      try {
        const res = await PostCall("user/get-all-user-v2", { page: 1, limit: 1000, filter: "include_archived" }, user.token);

        if (res.status === 200) {
          const usersData = res.data.users || res.data.data || [];
          const transformedUsers = usersData.map((userItem) => ({
            key: userItem._id,
            label: `${userItem.firstName} ${userItem.lastName}`,
            value: userItem._id,
            email: userItem.email,
            role: userItem.userRole,
            department: userItem.department,
            userData: userItem,
          }));
          setUsersList(transformedUsers);
        }
      } catch (error) {
        console.log("Error fetching users:", error);
      } finally {
        setUsersLoading(false);
      }
    };

    fetchUsers();
  }, [isAdmin, user]);

  // Fetch All tasks once for admin stats
  useEffect(() => {
    const fetchAllData = async () => {
      if (!isAdmin) return;

      try {
        const [tasksRes, employeesRes] = await Promise.all([
          GetCall("task/all", {}, user.token),
          PostCall("user/get-all-user-v2", { page: 1, limit: 1000, filter: "include_archived" }, user.token),
        ]);

        if (tasksRes?.status === 200) {
          const tasks = tasksRes.data?.tasks?.flatMap(d => d.tasks || []) || [];
          setAllTasks(tasks);
        }

        if (employeesRes?.status === 200) {
          const employees = employeesRes.data?.users || employeesRes.data?.data || [];
          setAllEmployees(employees);
        }
      } catch (error) {
        console.error("Error fetching team stats:", error);
      }
    };

    fetchAllData();
  }, [isAdmin, user]);

  // Calculate Team Stats based on filters
  useEffect(() => {
    if (!isAdmin || !allTasks.length) return;

    // Filter tasks
    const filteredTasks = allTasks.filter(t => {
      // Use existing task date field. 'createdAt' or 'assignedDate'? 
      // Usually reports are based on creation or assignment. Let's use createdAt or assignedDate if available.
      const dateToCheck = t.assignedDate || t.createdAt;
      return isDateInFilter(dateToCheck, reportFilter, customDateRange);
    });

    const totalTasks = filteredTasks.length;
    // Match backend logic: draftingStatus and qCStatus must be 'completed' (lowercase) and likely isTaskDelivered
    // But checking raw values first. "completed" seems to be the DB value based on controller.
    const completedTasks = filteredTasks.filter(t =>
      (t.draftingStatus === "completed" || t.draftingStatus === "Completed")
    ).length;

    const inProgressTasks = filteredTasks.filter(t =>
      ["In Progress", "On Progress", "in progress"].includes(t.draftingStatus) ||
      ["In Progress", "On Progress", "in progress"].includes(t.qCStatus)
    ).length;
    // Active employees is usually all active employees regardless of tasks, but maybe "Active on tasks in period"?
    // Let's keep total active employees constant as "Team Strength"
    const activeEmployees = allEmployees.filter(e => e.status === "active" || !e.status).length;

    setTeamStats({
      totalTasks,
      completedTasks,
      inProgressTasks,
      activeEmployees,
      avgTasksPerEmployee: activeEmployees > 0 ? (totalTasks / activeEmployees).toFixed(1) : 0,
      completionRate: totalTasks > 0 ? ((completedTasks / totalTasks) * 100).toFixed(1) : 0,
    });

  }, [allTasks, allEmployees, reportFilter, customDateRange, isAdmin]);

  // Get user reports
  const getUserReport = async (userId, filters = ["month"], dateRange = null) => {
    if (!userId) return;

    setReportLoading(true);
    try {
      const requestBody = {
        userId: userId,
        filter: filters,
        // Send start/end date if custom or all is selected
        startDate: dateRange?.from,
        endDate: dateRange?.to
      };

      const res = await PostCall("report/user/task", requestBody, user.token);

      if (res.status === 200) {
        setReportData(res.data.reports);
        addToast({
          title: "Success",
          description: "Report generated successfully",
          color: "success",
        });
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to generate report",
        color: "danger",
      });
      setReportData(null);
    } finally {
      setReportLoading(false);
    }
  };

  // Handle filter change
  const handleFilterChange = (keys) => {
    const selectedFilters = Array.from(keys);
    setReportFilter(selectedFilters);

    // If "custom" is NOT selected, clear the custom date range to avoid confusion, 
    // unless you want to persist it. For now, we'll keep it but only use it if "custom" is in the array.

    // Auto-fetch if not custom, or if custom is selected but we already have dates?
    // User probably wants to pick dates first.
    if (!selectedFilters.includes("custom")) {
      const userId = isUser ? user._id : selectedUserId;
      if (userId) {
        getUserReport(userId, selectedFilters);
      }
    }
  };

  // Handle User Selection
  const handleUserSelection = (key) => {
    if (!key) {
      setSelectedUserId("");
      setSelectedUserKey("");
      return;
    }

    const selectedUser = usersList.find((u) => u.key === key);
    if (selectedUser) {
      setSelectedUserKey(key);
      setSelectedUserId(selectedUser.value);
      getUserReport(selectedUser.value, reportFilter, customDateRange);
    }
  };

  // Handle manual report generation
  const handleGenerateReport = () => {
    let userId = selectedUserId;
    if (!selectedUserId || selectedUserId === user._id) {
      userId = user._id;
    }
    getUserReport(userId, reportFilter, customDateRange);
  };

  // Helper to get current report data for tabs
  const getCurrentReportData = () => {
    if (!reportData) return null;
    // For simplicity, returns the data for the first available period or aggregates?
    // The UI tabs 'Overview', 'Performance' etc seem to show a single view. 
    // If multiple periods, we might want to show the aggregate.
    return aggregateMetrics; // Using aggregateMetrics as the source for the detailed tabs if structure matches
  };

  // Calculate aggregates and chart data
  const { aggregateMetrics, taskDistributionData, roleDistributionData, performanceRadarData } = useMemo(() => {
    if (!reportData) return { aggregateMetrics: null, taskDistributionData: null, roleDistributionData: null, performanceRadarData: null };

    let totalTasks = 0;
    let completedTasks = 0;
    let inProgressTasks = 0;
    let totalHours = 0;
    let totalErrors = 0;
    let draftingHours = 0;
    let qcHours = 0;

    // Arrays for charts
    const tasksByPeriod = [];
    const periods = [];

    // Process reportData object
    Object.values(reportData).forEach(data => {
      if (data.taskSummary) {
        totalTasks += data.taskSummary.totalTasks || 0;
        completedTasks += data.taskSummary.completedTasks || 0;
        inProgressTasks += data.taskSummary.inProgressTasks || 0;
      }
      if (data.timeTracking) {
        totalHours += data.timeTracking.totalHoursWorked || 0;
        draftingHours += data.timeTracking.totalDraftingHours || 0;
        qcHours += data.timeTracking.totalQCHours || 0;
      }
      if (data.qualityMetrics) {
        totalErrors += data.qualityMetrics.totalErrors || 0;
      }
    });

    const completionRate = totalTasks ? ((completedTasks / totalTasks) * 100).toFixed(1) : 0;
    const errorRate = totalTasks ? ((totalErrors / totalTasks) * 100).toFixed(1) : 0; // Simple error rate
    const avgHoursPerTask = totalTasks ? (totalHours / totalTasks).toFixed(1) : 0;

    // Performance Score Calculation (Mock logic based on available metrics)
    const performanceScore = Math.min(100, Math.max(0,
      (parseFloat(completionRate) * 0.5) +
      ((100 - parseFloat(errorRate)) * 0.3) +
      (totalTasks > 0 ? 20 : 0) // Activity bonus
    )).toFixed(0);

    const metrics = {
      totalTasks,
      completedTasks,
      inProgressTasks,
      totalHours: totalHours.toFixed(1),
      totalErrors,
      completionRate,
      errorRate,
      avgHoursPerTask,
      performanceScore,
      primaryRole: "N/A", // Placeholder

      // Structure for getCurrentReportData usage in tabs
      timeTracking: {
        totalHoursWorked: totalHours.toFixed(1),
        totalDraftingHours: draftingHours.toFixed(1),
        totalQCHours: qcHours.toFixed(1),
        averageHoursPerTask: parseFloat(avgHoursPerTask)
      },
      qualityMetrics: {
        totalErrors,
        tasksWithErrors: totalErrors, // Assuming 1 error per task for simplicity if no detailed data
        errorRate
      },
      priorityBreakdown: { high: 0, medium: 0, low: 0 } // Placeholder
    };

    // Chart Data (Mocking distribution for now as detailed task list isn't in reportData summary)
    const taskDist = {
      labels: ["Completed", "In Progress", "Pending"],
      datasets: [{
        data: [completedTasks, inProgressTasks, totalTasks - completedTasks - inProgressTasks],
        backgroundColor: ["#10b981", "#3b82f6", "#f59e0b"],
        borderWidth: 0
      }]
    };

    const roleDist = {
      labels: ["Drafter", "QC", "Modeller"],
      datasets: [{
        data: [40, 30, 30], // Mock
        backgroundColor: ["#8b5cf6", "#ec4899", "#06b6d4"],
        borderWidth: 0
      }]
    };

    const radar = {
      labels: ["Efficiency", "Quality", "Punctuality", "Communication", "Technical"],
      datasets: [{
        label: "Performance",
        data: [85, 90, 88, 75, 80], // Mock
        borderColor: "#6366f1",
        backgroundColor: "rgba(99, 102, 241, 0.2)",
      }]
    };

    return {
      aggregateMetrics: metrics,
      taskDistributionData: taskDist,
      roleDistributionData: roleDist,
      performanceRadarData: radar
    };

  }, [reportData]);

  const KPICard = ({ title, value, subtitle, icon, color, trend, trendValue }) => (
    <Card className="glassmorphism-card border-l-4" style={{ borderLeftColor: `var(--${color}-500)` }}>
      <CardBody className="p-4">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-sm text-default-500 font-medium">{title}</p>
            <h4 className="text-2xl font-bold mt-1 text-default-900">{value}</h4>
            {subtitle && <p className="text-xs text-default-400 mt-1">{subtitle}</p>}
          </div>
          <div className={`p-2 rounded-lg bg-${color}-500/10 text-${color}-500`}>
            {icon}
          </div>
        </div>
        {trend && (
          <div className="flex items-center gap-1 mt-3 text-xs">
            {trend === "up" ? <ArrowUpRight className="text-success" size={12} /> : <ArrowDownRight className="text-danger" size={12} />}
            <span className={trend === "up" ? "text-success" : "text-danger"}>{trendValue}</span>
            <span className="text-default-400">vs last period</span>
          </div>
        )}
      </CardBody>
    </Card>
  );

  const MetricRow = ({ label, value, percentage, color = "default" }) => (
    <div className="flex items-center justify-between py-1">
      <span className="text-sm text-default-600">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-semibold text-default-900">{value}</span>
        {percentage && <Chip size="sm" variant="flat" color={color}>{percentage}%</Chip>}
      </div>
    </div>
  );

  // ... (Other functions remain same)

  // REMOVED handleExportMasterExcel

  // Export report to PDF
  const handleExportPDF = async () => {
    if (!reportRef.current) return;

    setIsExporting(true);
    try {
      const html2canvas = (await import("html2canvas")).default;
      const jsPDF = (await import("jspdf")).default;

      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
      });

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = pdfWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;
      }

      pdf.save(`Report_${isUser ? user.firstName : "User"}_${reportFilter.join("_")}.pdf`);

      addToast({
        title: "Success",
        description: "Report exported successfully",
        color: "success",
      });
    } catch (error) {
      console.error("Export error:", error);
      addToast({
        title: "Error",
        description: "Failed to export PDF",
        color: "danger",
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Print report
  const handlePrint = () => {
    window.print();
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          padding: 20,
          usePointStyle: true,
          font: { size: 11 },
        },
      },
    },
  };

  const radarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      r: {
        beginAtZero: true,
        max: 100,
        ticks: { stepSize: 20 },
        grid: { color: "rgba(0,0,0,0.1)" },
        pointLabels: { font: { size: 11 } },
      },
    },
    plugins: {
      legend: { display: false },
    },
  };

  return (
    <div className="flex flex-col gap-6 w-full min-h-screen p-4 md:p-6">
      {/* Header Section */}
      <div className="glassmorphism-card rounded-2xl p-6 bg-gradient-to-r from-primary/5 via-secondary/5 to-accent/5">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent flex items-center gap-3">
              <BarChart3 className="h-8 w-8 text-primary" />
              {isAdmin ? "Advanced Analytics & Reports" : "My Performance Report"}
            </h1>
            <p className="text-default-500 mt-1">
              {isAdmin
                ? "Comprehensive insights into employee performance and productivity"
                : "Track your progress, achievements, and growth metrics"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="flat"
              startContent={<RefreshCw size={14} />}
              onPress={handleGenerateReport}
              isLoading={reportLoading}
            >
              Refresh
            </Button>

            {/* Admin Date Stats removed here, replaced by main filter below */}

            <Button
              size="sm"
              variant="flat"
              startContent={<Printer size={14} />}
              onPress={handlePrint}
              isDisabled={!reportData}
            >
              Print
            </Button>
            <Button
              size="sm"
              color="primary"
              startContent={<Download size={14} />}
              onPress={handleExportPDF}
              isLoading={isExporting}
              isDisabled={!reportData}
            >
              Export PDF
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-6 flex flex-col sm:flex-row gap-4 items-end" >
          {isAdmin && (
            <div className="flex-1 max-w-md w-full">
              <Autocomplete
                label="Select Employee"
                placeholder="Search employees..."
                selectedKey={selectedUserKey}
                onSelectionChange={handleUserSelection}
                isLoading={usersLoading}
                size="sm"
                defaultItems={usersList}
                startContent={<Users size={16} className="text-default-400" />}
              >
                {(item) => (
                  <AutocompleteItem key={item.key} textValue={item.label}>
                    <div className="flex items-center gap-3">
                      <Avatar name={item.label} size="sm" />
                      <div>
                        <p className="font-medium text-sm">{item.label}</p>
                        <p className="text-xs text-default-400">{item.email} • {item.department || item.role}</p>
                      </div>
                    </div>
                  </AutocompleteItem>
                )}
              </Autocomplete>
            </div>
          )}

          <div className="w-full sm:w-56">
            <Select
              label="Report Period"
              selectedKeys={reportFilter}
              onSelectionChange={handleFilterChange}
              selectionMode="multiple"
              size="sm"
              startContent={<CalendarIcon size={16} className="text-default-400" />}
            >
              <SelectItem key="day">Daily</SelectItem>
              <SelectItem key="week">Weekly</SelectItem>
              <SelectItem key="month">Monthly</SelectItem>
              <SelectItem key="quarterly">Quarterly</SelectItem>
              <SelectItem key="annually">Annually</SelectItem>
              <SelectItem key="all">All Time</SelectItem>
              <SelectItem key="custom">Custom Range</SelectItem>
            </Select>
          </div >

          {/* Custom Date Picker - Only shows if 'custom' is selected */}
          {
            reportFilter.includes("custom") && (
              <div className="flex flex-col">
                <span className="text-xs text-gray-500 mb-1 ml-1">Select Range</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-[240px] justify-start text-left font-normal bg-white dark:bg-zinc-800",
                        !customDateRange?.from && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {customDateRange?.from ? (
                        customDateRange.to ? (
                          <>
                            {format(customDateRange.from, "LLL dd, y")} -{" "}
                            {format(customDateRange.to, "LLL dd, y")}
                          </>
                        ) : (
                          format(customDateRange.from, "LLL dd, y")
                        )
                      ) : (
                        <span>Pick a date</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                      initialFocus
                      mode="range"
                      defaultMonth={customDateRange?.from}
                      selected={customDateRange}
                      onSelect={(range) => {
                        setCustomDateRange(range);
                        // Optional: Auto fetch when range is complete?
                        // For now user can click refresh or we trigger if both exist
                      }}
                      numberOfMonths={2}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            )
          }
        </div >
      </div >

      {/* Team Overview (Admin Only) */}
      {
        isAdmin && teamStats && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            <KPICard
              title="Total Tasks"
              value={teamStats.totalTasks}
              icon={<FileText className="h-5 w-5 text-blue-500" />}
              color="primary"
            />
            <KPICard
              title="Completed"
              value={teamStats.completedTasks}
              subtitle={`${teamStats.completionRate}% rate`}
              icon={<CheckCircle2 className="h-5 w-5 text-green-500" />}
              color="success"
              trend="up"
              trendValue={`${teamStats.completionRate}%`}
            />
            <KPICard
              title="In Progress"
              value={teamStats.inProgressTasks}
              icon={<Activity className="h-5 w-5 text-purple-500" />}
              color="purple"
            />
            <KPICard
              title="Active Members"
              value={teamStats.activeEmployees}
              icon={<Users className="h-5 w-5 text-cyan-500" />}
              color="primary"
            />
            <KPICard
              title="Avg Tasks/Person"
              value={teamStats.avgTasksPerEmployee}
              icon={<Target className="h-5 w-5 text-yellow-500" />}
              color="warning"
            />
            <KPICard
              title="Team Score"
              value={`${Math.round(teamStats.completionRate)}%`}
              icon={<Trophy className="h-5 w-5 text-amber-500" />}
              color="warning"
            />
          </div>
        )
      }

      {/* Loading State */}
      {
        reportLoading && (
          <div className="flex flex-col items-center justify-center py-20">
            <Spinner size="lg" color="primary" />
            <p className="mt-4 text-default-500">Generating report...</p>
          </div>
        )
      }

      {/* Report Content */}
      {
        !reportLoading && reportData && (
          <div ref={reportRef} className="space-y-6 print:space-y-4">
            {/* Performance Overview */}
            {aggregateMetrics && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Performance Score Card */}
                <Card className="glassmorphism-card col-span-1">
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5 text-primary" />
                      <h3 className="font-semibold">Performance Score</h3>
                    </div>
                  </CardHeader>
                  <CardBody className="pt-2">
                    <div className="flex flex-col items-center py-4">
                      <div className="relative w-32 h-32">
                        <svg className="w-full h-full transform -rotate-90">
                          <circle
                            cx="64"
                            cy="64"
                            r="56"
                            stroke="currentColor"
                            strokeWidth="12"
                            fill="none"
                            className="text-default-200"
                          />
                          <circle
                            cx="64"
                            cy="64"
                            r="56"
                            stroke="url(#scoreGradient)"
                            strokeWidth="12"
                            fill="none"
                            strokeLinecap="round"
                            strokeDasharray={`${(aggregateMetrics.performanceScore / 100) * 352} 352`}
                          />
                          <defs>
                            <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="#6366f1" />
                              <stop offset="100%" stopColor="#8b5cf6" />
                            </linearGradient>
                          </defs>
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-4xl font-bold">{aggregateMetrics.performanceScore}</span>
                          <span className="text-xs text-default-500">out of 100</span>
                        </div>
                      </div>
                      <Chip
                        className="mt-4"
                        color={aggregateMetrics.performanceScore >= 80 ? "success" : aggregateMetrics.performanceScore >= 60 ? "primary" : "warning"}
                        variant="flat"
                      >
                        {aggregateMetrics.performanceScore >= 90 ? "Excellent" :
                          aggregateMetrics.performanceScore >= 80 ? "Great" :
                            aggregateMetrics.performanceScore >= 70 ? "Good" :
                              aggregateMetrics.performanceScore >= 60 ? "Fair" : "Needs Improvement"}
                      </Chip>
                    </div>
                  </CardBody>
                </Card>

                {/* Key Metrics */}
                <Card className="glassmorphism-card col-span-1 lg:col-span-2">
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-primary" />
                      <h3 className="font-semibold">Key Metrics</h3>
                    </div>
                  </CardHeader>
                  <CardBody className="pt-2">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <MetricRow
                          label="Total Tasks"
                          value={aggregateMetrics.totalTasks}
                          color="primary"
                        />
                        <MetricRow
                          label="Completed Tasks"
                          value={aggregateMetrics.completedTasks}
                          percentage={aggregateMetrics.completionRate}
                          color="success"
                        />
                        <MetricRow
                          label="Total Hours Worked"
                          value={`${aggregateMetrics.totalHours}h`}
                          color="purple"
                        />
                      </div>
                      <div className="space-y-1">
                        <MetricRow
                          label="Avg Hours/Task"
                          value={`${aggregateMetrics.avgHoursPerTask}h`}
                          color="primary"
                        />
                        <MetricRow
                          label="Total Errors"
                          value={aggregateMetrics.totalErrors}
                          color={aggregateMetrics.totalErrors > 10 ? "danger" : "success"}
                        />
                        <MetricRow
                          label="Primary Role"
                          value={aggregateMetrics.primaryRole}
                          color="purple"
                        />
                      </div>
                    </div>
                  </CardBody>
                </Card>
              </div>
            )}

            {/* Charts Section */}
            <Tabs
              selectedKey={activeTab}
              onSelectionChange={setActiveTab}
              variant="underlined"
              color="primary"
              classNames={{
                tabList: "gap-6",
                tab: "h-10",
              }}
            >
              <Tab
                key="overview"
                title={
                  <div className="flex items-center gap-2">
                    <BarChart3 size={16} />
                    <span>Overview</span>
                  </div>
                }
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
                  {/* Task Distribution */}
                  {taskDistributionData && (
                    <Card className="glassmorphism-card">
                      <CardHeader>
                        <h3 className="font-semibold flex items-center gap-2">
                          <PieChart className="h-4 w-4 text-primary" />
                          Task Distribution
                        </h3>
                      </CardHeader>
                      <CardBody>
                        <div className="h-64">
                          <Doughnut data={taskDistributionData} options={chartOptions} />
                        </div>
                      </CardBody>
                    </Card>
                  )}

                  {/* Role Distribution */}
                  {roleDistributionData && (
                    <Card className="glassmorphism-card">
                      <CardHeader>
                        <h3 className="font-semibold flex items-center gap-2">
                          <Users className="h-4 w-4 text-primary" />
                          Role Distribution
                        </h3>
                      </CardHeader>
                      <CardBody>
                        <div className="h-64">
                          <PolarArea data={roleDistributionData} options={chartOptions} />
                        </div>
                      </CardBody>
                    </Card>
                  )}
                </div>
              </Tab>

              <Tab
                key="performance"
                title={
                  <div className="flex items-center gap-2">
                    <Activity size={16} />
                    <span>Performance</span>
                  </div>
                }
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
                  {/* Performance Radar */}
                  {performanceRadarData && (
                    <Card className="glassmorphism-card">
                      <CardHeader>
                        <h3 className="font-semibold flex items-center gap-2">
                          <Target className="h-4 w-4 text-primary" />
                          Performance Analysis
                        </h3>
                      </CardHeader>
                      <CardBody>
                        <div className="h-72">
                          <Radar data={performanceRadarData} options={radarOptions} />
                        </div>
                      </CardBody>
                    </Card>
                  )}

                  {/* Quality Metrics */}
                  <Card className="glassmorphism-card">
                    <CardHeader>
                      <h3 className="font-semibold flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        Quality Metrics
                      </h3>
                    </CardHeader>
                    <CardBody>
                      <div className="space-y-6">
                        <div>
                          <div className="flex justify-between mb-2">
                            <span className="text-sm text-default-600">Completion Rate</span>
                            <span className="font-semibold">{aggregateMetrics?.completionRate || 0}%</span>
                          </div>
                          <Progress
                            value={parseFloat(aggregateMetrics?.completionRate || 0)}
                            color="success"
                            className="h-2"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between mb-2">
                            <span className="text-sm text-default-600">Error-Free Rate</span>
                            <span className="font-semibold">{100 - (aggregateMetrics?.errorRate || 0)}%</span>
                          </div>
                          <Progress
                            value={100 - (aggregateMetrics?.errorRate || 0)}
                            color="primary"
                            className="h-2"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between mb-2">
                            <span className="text-sm text-default-600">Efficiency Score</span>
                            <span className="font-semibold">{aggregateMetrics?.avgHoursPerTask <= 4 ? "High" : "Normal"}</span>
                          </div>
                          <Progress
                            value={aggregateMetrics?.avgHoursPerTask <= 4 ? 90 : 60}
                            color="secondary"
                            className="h-2"
                          />
                        </div>
                      </div>
                    </CardBody>
                  </Card>
                </div>
              </Tab>

              <Tab
                key="quality"
                title={
                  <div className="flex items-center gap-2">
                    <Star size={16} />
                    <span>Quality</span>
                  </div>
                }
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-4">
                  {/* Time Tracking */}
                  <Card className="glassmorphism-card">
                    <CardHeader>
                      <h3 className="font-semibold flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        Time Tracking
                      </h3>
                    </CardHeader>
                    <CardBody>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center py-2 border-b border-default-100">
                          <span className="text-sm text-default-600">Total Hours</span>
                          <Chip variant="flat" color="primary">{getCurrentReportData()?.timeTracking?.totalHoursWorked || 0}h</Chip>
                        </div>
                        <div className="flex justify-between items-center py-2 border-b border-default-100">
                          <span className="text-sm text-default-600">Drafting Hours</span>
                          <Chip variant="flat" color="secondary">{getCurrentReportData()?.timeTracking?.totalDraftingHours || 0}h</Chip>
                        </div>
                        <div className="flex justify-between items-center py-2 border-b border-default-100">
                          <span className="text-sm text-default-600">QC Hours</span>
                          <Chip variant="flat" color="success">{getCurrentReportData()?.timeTracking?.totalQCHours || 0}h</Chip>
                        </div>
                        <div className="flex justify-between items-center py-2">
                          <span className="text-sm text-default-600">Avg/Task</span>
                          <Chip variant="flat" color="warning">{getCurrentReportData()?.timeTracking?.averageHoursPerTask?.toFixed(1) || 0}h</Chip>
                        </div>
                      </div>
                    </CardBody>
                  </Card>

                  {/* Quality Stats */}
                  <Card className="glassmorphism-card">
                    <CardHeader>
                      <h3 className="font-semibold flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-primary" />
                        Quality Analysis
                      </h3>
                    </CardHeader>
                    <CardBody>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center py-2 border-b border-default-100">
                          <span className="text-sm text-default-600">Total Errors</span>
                          <Chip variant="flat" color={getCurrentReportData()?.qualityMetrics?.totalErrors > 10 ? "danger" : "success"}>
                            {getCurrentReportData()?.qualityMetrics?.totalErrors || 0}
                          </Chip>
                        </div>
                        <div className="flex justify-between items-center py-2 border-b border-default-100">
                          <span className="text-sm text-default-600">Tasks with Errors</span>
                          <Chip variant="flat" color="warning">{getCurrentReportData()?.qualityMetrics?.tasksWithErrors || 0}</Chip>
                        </div>
                        <div className="flex justify-between items-center py-2">
                          <span className="text-sm text-default-600">Error Rate</span>
                          <Chip variant="flat" color={getCurrentReportData()?.qualityMetrics?.errorRate > 10 ? "danger" : "success"}>
                            {getCurrentReportData()?.qualityMetrics?.errorRate || 0}%
                          </Chip>
                        </div>
                      </div>
                    </CardBody>
                  </Card>

                  {/* Priority Breakdown */}
                  {getCurrentReportData()?.priorityBreakdown && (
                    <Card className="glassmorphism-card">
                      <CardHeader>
                        <h3 className="font-semibold flex items-center gap-2">
                          <Zap className="h-4 w-4 text-primary" />
                          Priority Breakdown
                        </h3>
                      </CardHeader>
                      <CardBody>
                        <div className="space-y-3">
                          {Object.entries(getCurrentReportData().priorityBreakdown).map(([priority, count]) => (
                            <div key={priority} className="flex justify-between items-center py-2 border-b border-default-100 last:border-0">
                              <span className="text-sm text-default-600 capitalize">{priority}</span>
                              <Chip
                                variant="flat"
                                color={priority === "high" || priority === "urgent" ? "danger" : priority === "medium" ? "warning" : "default"}
                              >
                                {count}
                              </Chip>
                            </div>
                          ))}
                        </div>
                      </CardBody>
                    </Card>
                  )}
                </div>
              </Tab>
            </Tabs>

            {/* Detailed Period Reports */}
            <Card className="glassmorphism-card mt-6">
              <CardHeader>
                <h3 className="font-semibold flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  Detailed Period Reports
                </h3>
              </CardHeader>
              <CardBody>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {Object.entries(reportData).map(([period, data]) => (
                    <div
                      key={period}
                      className="p-4 rounded-xl bg-gradient-to-br from-default-100/50 to-default-50/50 border border-default-200/50"
                    >
                      <h4 className="font-semibold text-lg capitalize mb-3 flex items-center gap-2">
                        <CalendarIcon className="h-4 w-4 text-primary" />
                        {period}
                      </h4>
                      <Divider className="my-2" />
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-default-500">Total Tasks</span>
                          <span className="font-medium">{data.taskSummary?.totalTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-default-500">Completed</span>
                          <span className="font-medium text-green-600">{data.taskSummary?.completedTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-default-500">In Progress</span>
                          <span className="font-medium text-blue-600">{data.taskSummary?.inProgressTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-default-500">Completion Rate</span>
                          <Chip size="sm" color="success" variant="flat">{data.taskSummary?.completionRate || 0}%</Chip>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
          </div>
        )
      }

      {/* No Data State */}
      {
        !reportLoading && !reportData && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-full bg-default-100 flex items-center justify-center mb-4">
              <BarChart3 className="h-10 w-10 text-default-400" />
            </div>
            <h3 className="text-xl font-semibold text-default-700 mb-2">No Report Data</h3>
            <p className="text-default-500 max-w-md">
              {isAdmin
                ? "Select an employee and report period to generate comprehensive analytics"
                : "Select a report period to view your performance metrics"}
            </p>
          </div>
        )
      }
    </div>
  );
}

