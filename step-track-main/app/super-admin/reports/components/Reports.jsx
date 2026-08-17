"use client";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Select, SelectItem, Card, CardBody } from "@heroui/react";
import { Autocomplete, AutocompleteItem } from "@heroui/autocomplete";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";

// Chart.js imports
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Pie, Doughnut } from "react-chartjs-2";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Calendar as CalendarIcon } from "lucide-react";

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
);

export default function Reports() {
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [reportFilter, setReportFilter] = useState(["month"]);
  const [customDateRange, setCustomDateRange] = useState({ from: undefined, to: undefined });
  const [activeView, setActiveView] = useState("overview");

  // States for user autocomplete
  const [usersList, setUsersList] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [selectedUserKey, setSelectedUserKey] = useState("");

  const user = useSelector((state) => state.user.user);

  // Check if user is admin or regular user/employee
  const isAdmin = user?.userRole === "admin" || user?.userRole === "Super" || user?.userRole === "Super Developer";
  const isUser = user?.userRole === "user" || user?.userRole === "employee";

  // Fetch users list for autocomplete (admin only)
  useEffect(() => {
    const fetchUsers = async () => {
      if (!isAdmin) return;

      setUsersLoading(true);
      try {
        const res = await PostCall("user/get-all-user-v2", { page: 1, limit: 1000, filter: "include_archived" }, user.token);

        if (res.status === 200) {
          // Transform users with proper structure for HeroUI Autocomplete
          const usersData = res.data.users || res.data.data || [];
          const transformedUsers = usersData.map((userItem) => ({
            key: userItem._id,
            label: `${userItem.firstName} ${userItem.lastName}${userItem.status === "inactive" ? " (Inactive)" : ""}`,
            value: userItem._id,
            email: userItem.email,
            role: userItem.userRole,
            status: userItem.status,
            userData: userItem,
          }));
          setUsersList(transformedUsers);
        }
      } catch (error) {
        console.log("Error fetching users:", error);
        addToast({
          title: "Error",
          description: "Failed to fetch users list",
          color: "danger",
        });
      } finally {
        setUsersLoading(false);
      }
    };

    fetchUsers();
  }, [isAdmin, user]);

  // Set user ID based on role on component mount
  useEffect(() => {
    if (isUser && user?._id) {
      setSelectedUserId(user._id);
      getUserReport(user._id, reportFilter);
    }
  }, [user]);

  // Get user reports
  const getUserReport = async (userId, filters = ["month"]) => {
    if (!userId) return;

    setReportLoading(true);
    try {
      const requestBody = {
        userId: userId,
        filter: filters,
        startDate: customDateRange?.from,
        endDate: customDateRange?.to,
      };

      const res = await PostCall("report/user/task", requestBody, user.token);

      if (res.status === 200) {
        setReportData(res.data.reports);
        addToast({
          title: "Success",
          description: "Report fetched successfully",
          color: "success",
        });
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to fetch report",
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

    const userId = isUser ? user._id : selectedUserId;
    if (userId) {
      getUserReport(userId, selectedFilters);
    }
  };

  // Handle user selection from autocomplete
  const handleUserSelection = (key) => {
    console.log("Selected key:", key);

    if (!key) {
      setSelectedUserId("");
      setSelectedUserKey("");
      return;
    }

    const selectedUser = usersList.find((u) => u.key === key);
    console.log("Selected user:", selectedUser);

    if (selectedUser) {
      setSelectedUserKey(key);
      setSelectedUserId(selectedUser.value);
      // Auto-fetch report when user is selected
      getUserReport(selectedUser.value, reportFilter);
    }
  };

  // Handle manual report generation (for admins)
  const handleGenerateReport = () => {
    let userId = selectedUserId;
    if (!selectedUserId || selectedUserId === user._id) {
      userId = user._id;
    }
    getUserReport(userId, reportFilter);
  };

  // Get current report data (first available filter)
  const getCurrentReportData = () => {
    if (!reportData) return null;
    const filterKey = Object.keys(reportData)[0];
    return reportData[filterKey];
  };

  // Get selected user data for display
  const getSelectedUserData = () => {
    if (!selectedUserKey) return null;
    return usersList.find(u => u.key === selectedUserKey);
  };

  // Prepare chart data for task summary
  const getTaskSummaryChartData = () => {
    const currentData = getCurrentReportData();
    if (!currentData?.taskSummary) return null;

    const { taskSummary } = currentData;

    return {
      labels: [
        "Completed",
        "In Progress",
        "Pending",
        "QC In Progress",
        "QC Pending",
      ],
      datasets: [
        {
          label: "Tasks",
          data: [
            taskSummary.completedTasks || 0,
            taskSummary.inProgressTasks || 0,
            taskSummary.pendingTasks || 0,
            taskSummary.qcInProgressTasks || 0,
            taskSummary.qcPendingTasks || 0,
          ],
          backgroundColor: [
            "rgba(34, 197, 94, 0.8)", // Green for completed
            "rgba(59, 130, 246, 0.8)", // Blue for in progress
            "rgba(234, 179, 8, 0.8)", // Yellow for pending
            "rgba(168, 85, 247, 0.8)", // Purple for QC in progress
            "rgba(239, 68, 68, 0.8)", // Red for QC pending
          ],
          borderColor: [
            "rgba(34, 197, 94, 1)",
            "rgba(59, 130, 246, 1)",
            "rgba(234, 179, 8, 1)",
            "rgba(168, 85, 247, 1)",
            "rgba(239, 68, 68, 1)",
          ],
          borderWidth: 1,
        },
      ],
    };
  };

  // Prepare role breakdown chart data
  const getRoleBreakdownChartData = () => {
    const currentData = getCurrentReportData();
    if (!currentData?.roleBreakdown) return null;

    const { roleBreakdown } = currentData;

    return {
      labels: ["Drafter", "QC", "Leader"],
      datasets: [
        {
          data: [
            roleBreakdown.tasksAsDrafter || 0,
            roleBreakdown.tasksAsQC || 0,
            roleBreakdown.tasksAsLeader || 0,
          ],
          backgroundColor: [
            "rgba(99, 102, 241, 0.8)",
            "rgba(16, 185, 129, 0.8)",
            "rgba(245, 158, 11, 0.8)",
          ],
          borderColor: [
            "rgba(99, 102, 241, 1)",
            "rgba(16, 185, 129, 1)",
            "rgba(245, 158, 11, 1)",
          ],
          borderWidth: 2,
        },
      ],
    };
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
        labels: {
          color: "currentColor",
          font: { size: 12 },
        },
      },
      tooltip: {
        backgroundColor: "rgba(31, 41, 55, 0.9)",
        titleColor: "#fff",
        bodyColor: "#fff",
      },
    },
  };

  const pieChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          color: "currentColor",
          font: { size: 11 },
          padding: 15,
        },
      },
      tooltip: {
        backgroundColor: "rgba(31, 41, 55, 0.9)",
        titleColor: "#fff",
        bodyColor: "#fff",
      },
    },
  };

  return (
    <div className="flex flex-col p-4 gap-4 w-full min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header Section */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm">
        <h1 className="text-2xl font-bold mb-6 text-gray-900 dark:text-gray-100">
          {isAdmin ? "Employee Performance Reports" : "My Task Report"}
        </h1>

        <div className="flex flex-col sm:flex-row gap-4 items-start">
          {/* User ID Input - Only show for admins */}
          {isAdmin && (
            <div className="flex-1">
              <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                Select User
              </label>
              <Autocomplete
                // label="Choose user"
                placeholder="Search users..."
                selectedKey={selectedUserKey}
                onSelectionChange={handleUserSelection}
                isLoading={usersLoading}
                className="w-full"
                size="sm"
                defaultItems={usersList}
                allowsCustomValue={false}
                menuTrigger="focus"
              >
                {(item) => (
                  <AutocompleteItem
                    key={item.key}
                    textValue={`${item.label} (${item.email})`}
                  >
                    <div className="flex flex-col">
                      <span className="font-medium text-sm">
                        {item.label}
                      </span>
                      <span className="text-xs text-gray-500">
                        {item.email} • {item.role}
                      </span>
                    </div>
                  </AutocompleteItem>
                )}
              </Autocomplete>

              {/* Debug info for development */}
              {process.env.NODE_ENV === 'development' && (
                <div className="text-xs text-gray-500 mt-1">
                  Users loaded: {usersList.length} | Selected: {selectedUserKey}
                </div>
              )}
            </div>
          )}

          {/* Current User Info - Show for regular users */}
          {isUser && (
            <div className="flex-1">
              <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                User
              </label>
              <div className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-md text-sm">
                {user?.firstName} {user?.lastName} ({user?.email})
              </div>
            </div>
          )}

          <div className="w-full sm:w-48">
            <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
              Report Period
            </label>
            <Select
              placeholder="Select period"
              selectedKeys={reportFilter}
              onSelectionChange={handleFilterChange}
              selectionMode="multiple"
              size="sm"
            >
              <SelectItem key="day">Daily</SelectItem>
              <SelectItem key="week">Weekly</SelectItem>
              <SelectItem key="month">Monthly</SelectItem>
              <SelectItem key="quarterly">Quarterly</SelectItem>
              <SelectItem key="annually">Annually</SelectItem>
              <SelectItem key="all">All Time</SelectItem>
              <SelectItem key="custom">Custom Range</SelectItem>
            </Select>
          </div>

          {/* Custom Date Picker */}
          {reportFilter.includes("custom") && (
            <div className="flex flex-col">
              <span className="text-xs text-gray-500 mb-1 ml-1">Select Range</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-[240px] justify-start text-left font-normal bg-white dark:bg-zinc-800 border-default-200",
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
                    onSelect={setCustomDateRange}
                    numberOfMonths={2}
                  />
                </PopoverContent>
              </Popover>
            </div>
          )}

          {/* Generate Report Button */}
          <Button
            color="primary"
            onClick={handleGenerateReport}
            isLoading={reportLoading}
            disabled={isAdmin && !selectedUserId}
            size="sm"
            className="w-full sm:w-auto"
          >
            {isUser ? "Refresh Report" : "Generate Report"}
          </Button>
        </div>

        {/* Role-based help text */}
        <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-md">
          <p className="text-sm text-blue-700 dark:text-blue-300">
            {isAdmin
              ? "As an admin, you can view reports for any user by selecting them from the dropdown above."
              : "Your personal task report is displayed below. Use the period selector to change the time range."}
          </p>
          {isAdmin && getSelectedUserData() && (
            <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
              Currently viewing:{" "}
              <span className="font-medium">
                {getSelectedUserData().label}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      {reportData && (
        <div className="flex gap-2 mb-4">
          <Button
            variant={activeView === "overview" ? "solid" : "bordered"}
            color="primary"
            size="sm"
            onClick={() => setActiveView("overview")}
          >
            Overview
          </Button>
          <Button
            variant={activeView === "charts" ? "solid" : "bordered"}
            color="primary"
            size="sm"
            onClick={() => setActiveView("charts")}
          >
            Charts
          </Button>
          <Button
            variant={activeView === "detailed" ? "solid" : "bordered"}
            color="primary"
            size="sm"
            onClick={() => setActiveView("detailed")}
          >
            Detailed Report
          </Button>
        </div>
      )}

      {/* Loading State */}
      {reportLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600 dark:text-gray-400">
              Loading report data...
            </p>
          </div>
        </div>
      )}

      {/* Report Content */}
      {!reportLoading && reportData && (
        <>
          {/* Overview Tab */}
          {activeView === "overview" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {Object.entries(reportData).map(([period, data]) => (
                <Card key={period} className="bg-white dark:bg-gray-800">
                  <CardBody className="p-4">
                    <div className="text-center">
                      <h3 className="text-lg font-semibold mb-2 capitalize text-gray-900 dark:text-gray-100">
                        {period} Report
                      </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">
                            Total Tasks:
                          </span>
                          <span className="font-medium">
                            {data.taskSummary?.totalTasks || 0}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">
                            Completed:
                          </span>
                          <span className="font-medium text-green-600">
                            {data.taskSummary?.completedTasks || 0}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">
                            In Progress:
                          </span>
                          <span className="font-medium text-blue-600">
                            {data.taskSummary?.inProgressTasks || 0}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">
                            Success Rate:
                          </span>
                          <span className="font-medium text-purple-600">
                            {data.taskSummary?.completionRate || 0}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
          )}

          {/* Charts Tab */}
          {activeView === "charts" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Task Summary Chart */}
              {getTaskSummaryChartData() && (
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-4">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Task Status Overview
                    </h3>
                    <div style={{ height: "300px" }}>
                      <Bar
                        data={getTaskSummaryChartData()}
                        options={chartOptions}
                      />
                    </div>
                  </CardBody>
                </Card>
              )}

              {/* Role Breakdown Chart */}
              {getRoleBreakdownChartData() && (
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-4">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Role Distribution
                    </h3>
                    <div style={{ height: "300px" }}>
                      <Doughnut
                        data={getRoleBreakdownChartData()}
                        options={pieChartOptions}
                      />
                    </div>
                  </CardBody>
                </Card>
              )}

              {/* Time Tracking */}
              {getCurrentReportData()?.timeTracking && (
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-4">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Time Tracking
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">
                          Total Hours:
                        </span>
                        <span className="font-medium">
                          {getCurrentReportData().timeTracking
                            .totalHoursWorked || 0}
                          h
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">
                          Drafting Hours:
                        </span>
                        <span className="font-medium">
                          {getCurrentReportData().timeTracking
                            .totalDraftingHours || 0}
                          h
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">
                          QC Hours:
                        </span>
                        <span className="font-medium">
                          {getCurrentReportData().timeTracking.totalQCHours ||
                            0}
                          h
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">
                          Avg Hours/Task:
                        </span>
                        <span className="font-medium">
                          {getCurrentReportData().timeTracking.averageHoursPerTask?.toFixed(
                            2,
                          ) || 0}
                          h
                        </span>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              )}

              {/* Quality Metrics */}
              {getCurrentReportData()?.qualityMetrics && (
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-4">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Quality Metrics
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">
                          Total Errors:
                        </span>
                        <span className="font-medium text-red-600">
                          {getCurrentReportData().qualityMetrics.totalErrors ||
                            0}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">
                          Tasks with Errors:
                        </span>
                        <span className="font-medium">
                          {getCurrentReportData().qualityMetrics
                            .tasksWithErrors || 0}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">
                          Error Rate:
                        </span>
                        <span className="font-medium text-orange-600">
                          {getCurrentReportData().qualityMetrics.errorRate || 0}
                          %
                        </span>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              )}
            </div>
          )}

          {/* Detailed Report Tab */}
          {activeView === "detailed" && (
            <div className="space-y-6">
              {Object.entries(reportData).map(([period, data]) => (
                <Card key={period} className="bg-white dark:bg-gray-800">
                  <CardBody className="p-6">
                    <h3 className="text-xl font-semibold mb-4 capitalize text-gray-900 dark:text-gray-100">
                      {period} Report Details
                    </h3>

                    {/* Period Info */}
                    <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        <strong>Period:</strong>{" "}
                        {data.period?.startDate &&
                          new Date(
                            data.period.startDate,
                          ).toLocaleDateString()}{" "}
                        -{" "}
                        {data.period?.endDate &&
                          new Date(data.period.endDate).toLocaleDateString()}
                      </p>
                    </div>

                    {/* Detailed Tables */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Task Summary Table */}
                      <div>
                        <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">
                          Task Summary
                        </h4>
                        <div className="overflow-x-auto">
                          <table className="min-w-full border border-gray-200 dark:border-gray-700">
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  Total Tasks
                                </td>
                                <td className="px-4 py-2 text-sm font-medium">
                                  {data.taskSummary?.totalTasks || 0}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  Completed
                                </td>
                                <td className="px-4 py-2 text-sm font-medium text-green-600">
                                  {data.taskSummary?.completedTasks || 0}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  In Progress
                                </td>
                                <td className="px-4 py-2 text-sm font-medium text-blue-600">
                                  {data.taskSummary?.inProgressTasks || 0}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  Pending
                                </td>
                                <td className="px-4 py-2 text-sm font-medium text-yellow-600">
                                  {data.taskSummary?.pendingTasks || 0}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  QC In Progress
                                </td>
                                <td className="px-4 py-2 text-sm font-medium text-purple-600">
                                  {data.taskSummary?.qcInProgressTasks || 0}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  QC Pending
                                </td>
                                <td className="px-4 py-2 text-sm font-medium text-red-600">
                                  {data.taskSummary?.qcPendingTasks || 0}
                                </td>
                              </tr>
                              <tr className="bg-gray-50 dark:bg-gray-700">
                                <td className="px-4 py-2 text-sm font-medium">
                                  Completion Rate
                                </td>
                                <td className="px-4 py-2 text-sm font-bold text-green-600">
                                  {data.taskSummary?.completionRate || 0}%
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Role Breakdown Table */}
                      <div>
                        <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">
                          Role Distribution
                        </h4>
                        <div className="overflow-x-auto">
                          <table className="min-w-full border border-gray-200 dark:border-gray-700">
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  Tasks as Drafter
                                </td>
                                <td className="px-4 py-2 text-sm font-medium">
                                  {data.roleBreakdown?.tasksAsDrafter || 0}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  Tasks as QC
                                </td>
                                <td className="px-4 py-2 text-sm font-medium">
                                  {data.roleBreakdown?.tasksAsQC || 0}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">
                                  Tasks as Leader
                                </td>
                                <td className="px-4 py-2 text-sm font-medium">
                                  {data.roleBreakdown?.tasksAsLeader || 0}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    {/* Priority and Difficulty Breakdown */}
                    {(data.priorityBreakdown || data.difficultyBreakdown) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                        {data.priorityBreakdown && (
                          <div>
                            <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">
                              Priority Breakdown
                            </h4>
                            <div className="space-y-2">
                              {Object.entries(data.priorityBreakdown).map(
                                ([priority, count]) => (
                                  <div
                                    key={priority}
                                    className="flex justify-between text-sm"
                                  >
                                    <span className="text-gray-600 dark:text-gray-400 capitalize">
                                      {priority}:
                                    </span>
                                    <span className="font-medium">{count}</span>
                                  </div>
                                ),
                              )}
                            </div>
                          </div>
                        )}

                        {data.difficultyBreakdown && (
                          <div>
                            <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">
                              Difficulty Breakdown
                            </h4>
                            <div className="space-y-2">
                              {Object.entries(data.difficultyBreakdown).map(
                                ([difficulty, count]) => (
                                  <div
                                    key={difficulty}
                                    className="flex justify-between text-sm"
                                  >
                                    <span className="text-gray-600 dark:text-gray-400 capitalize">
                                      {difficulty}:
                                    </span>
                                    <span className="font-medium">{count}</span>
                                  </div>
                                ),
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </CardBody>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* No Data State */}
      {!reportLoading && !reportData && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="text-6xl mb-4">📊</div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
            No Report Data
          </h3>
          <p className="text-gray-600 dark:text-gray-400">
            {isAdmin
              ? "Select a user and report period to generate reports"
              : "Select a report period to view your task performance"}
          </p>
        </div>
      )}
    </div>
  );
}
