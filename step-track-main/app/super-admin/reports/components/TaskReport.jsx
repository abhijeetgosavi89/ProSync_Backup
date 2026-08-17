// components/reports/TaskReport.tsx
"use client";
import { PostCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Select, SelectItem, Card, CardBody } from "@heroui/react";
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
} from 'chart.js';
import { Bar, Pie, Doughnut, Line } from 'react-chartjs-2';
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Calendar as CalendarIcon } from "lucide-react";

// Import types
// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

export default function TaskReport() {
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportFilter, setReportFilter] = useState(["month"]);
  const [customDateRange, setCustomDateRange] = useState({ from: undefined, to: undefined });
  const [activeView, setActiveView] = useState("overview");

  const user = useSelector((state) => state.user.user);

  // Fetch task reports (no user ID required)
  const getTaskReport = async (filters = ["month"]) => {
    setReportLoading(true);
    try {
      const requestBody = {
        filter: filters,
        startDate: customDateRange?.from,
        endDate: customDateRange?.to,
      };

      const res = await PostCall("report/task/task-report", requestBody, user.token);

      if (res.status === 200) {
        setReportData(res.data.reports);
        addToast({
          title: "Success",
          description: "Task reports fetched successfully",
          color: "success",
        });
      }
    } catch (error) {
      console.log(error);
      addToast({
        title: "Error",
        description: "Failed to fetch task reports",
        color: "danger",
      });
      setReportData(null);
    } finally {
      setReportLoading(false);
    }
  };

  // Auto-fetch report on component mount
  useEffect(() => {
    getTaskReport(reportFilter);
  }, []);

  // Handle filter change
  const handleFilterChange = (keys) => {
    const selectedFilters = Array.from(keys);
    setReportFilter(selectedFilters);
    getTaskReport(selectedFilters);
  };

  // Handle manual report generation
  const handleGenerateReport = () => {
    getTaskReport(reportFilter);
  };

  // Get current report data (first available filter)
  const getCurrentReportData = () => {
    if (!reportData) return null;
    const filterKey = Object.keys(reportData)[0];
    return reportData[filterKey];
  };

  // Prepare chart data for task summary
  const getTaskSummaryChartData = () => {
    const currentData = getCurrentReportData();
    if (!currentData?.taskSummary) return null;

    const { taskSummary } = currentData;

    return {
      labels: ['Completed', 'In Progress', 'Pending', 'QC In Progress', 'QC Pending', 'Overdue'],
      datasets: [
        {
          label: 'Tasks',
          data: [
            taskSummary.completedTasks || 0,
            taskSummary.inProgressTasks || 0,
            taskSummary.pendingTasks || 0,
            taskSummary.qcInProgressTasks || 0,
            taskSummary.qcPendingTasks || 0,
            taskSummary.overdueTasks || 0
          ],
          backgroundColor: [
            'rgba(34, 197, 94, 0.8)',   // Green for completed
            'rgba(59, 130, 246, 0.8)',  // Blue for in progress
            'rgba(234, 179, 8, 0.8)',   // Yellow for pending
            'rgba(168, 85, 247, 0.8)',  // Purple for QC in progress
            'rgba(239, 68, 68, 0.8)',   // Red for QC pending
            'rgba(220, 38, 127, 0.8)',  // Pink for overdue
          ],
          borderColor: [
            'rgba(34, 197, 94, 1)',
            'rgba(59, 130, 246, 1)',
            'rgba(234, 179, 8, 1)',
            'rgba(168, 85, 247, 1)',
            'rgba(239, 68, 68, 1)',
            'rgba(220, 38, 127, 1)',
          ],
          borderWidth: 1
        }
      ]
    };
  };

  // Prepare priority breakdown chart data
  const getPriorityBreakdownChartData = () => {
    const currentData = getCurrentReportData();
    if (!currentData?.priorityBreakdown) return null;

    const labels = Object.keys(currentData.priorityBreakdown);
    const data = Object.values(currentData.priorityBreakdown).map(item => item.count);

    return {
      labels: labels.map(label => label.charAt(0).toUpperCase() + label.slice(1)),
      datasets: [
        {
          data: data,
          backgroundColor: [
            'rgba(239, 68, 68, 0.8)',   // Red for high
            'rgba(245, 158, 11, 0.8)',  // Orange for medium
            'rgba(34, 197, 94, 0.8)',   // Green for low
          ],
          borderColor: [
            'rgba(239, 68, 68, 1)',
            'rgba(245, 158, 11, 1)',
            'rgba(34, 197, 94, 1)',
          ],
          borderWidth: 2
        }
      ]
    };
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: {
          color: 'currentColor',
          font: { size: 12 }
        }
      },
      tooltip: {
        backgroundColor: 'rgba(31, 41, 55, 0.9)',
        titleColor: '#fff',
        bodyColor: '#fff',
      }
    }
  };

  const pieChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: 'currentColor',
          font: { size: 11 },
          padding: 15
        }
      },
      tooltip: {
        backgroundColor: 'rgba(31, 41, 55, 0.9)',
        titleColor: '#fff',
        bodyColor: '#fff',
      }
    }
  };

  return (
    <div className="flex flex-col p-4 gap-4 w-full min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header Section */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm">
        <h1 className="text-2xl font-bold mb-6 text-gray-900 dark:text-gray-100">
          Task Reports Dashboard
        </h1>

        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
          <div className="w-full sm:w-48">
            <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
              Report Period
            </label>
            <Select
              placeholder="Select period"
              selectedKeys={new Set(reportFilter)}
              onSelectionChange={(keys) => handleFilterChange(keys)}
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

          <Button
            color="primary"
            onClick={handleGenerateReport}
            isLoading={reportLoading}
            size="sm"
            className="w-full sm:w-auto"
          >
            Generate Report
          </Button>
        </div>

        <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-md">
          <p className="text-sm text-blue-700 dark:text-blue-300">
            Overall task performance and analytics across all users and projects.
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      {reportData && (
        <div className="flex gap-2 mb-4 overflow-x-auto">
          {[
            { key: 'overview', label: 'Overview' },
            { key: 'charts', label: 'Charts' },
            { key: 'workforce', label: 'Workforce' },
            { key: 'projects', label: 'Projects' },
            { key: 'detailed', label: 'Detailed' }
          ].map((tab) => (
            <Button
              key={tab.key}
              variant={activeView === tab.key ? "solid" : "bordered"}
              color="primary"
              size="sm"
              onClick={() => setActiveView(tab.key)}
              className="whitespace-nowrap"
            >
              {tab.label}
            </Button>
          ))}
        </div>
      )}

      {/* Loading State */}
      {reportLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600 dark:text-gray-400">Loading task reports...</p>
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
                          <span className="text-gray-600 dark:text-gray-400">Total Tasks:</span>
                          <span className="font-medium">{data.taskSummary?.totalTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Completed:</span>
                          <span className="font-medium text-green-600">{data.taskSummary?.completedTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">In Progress:</span>
                          <span className="font-medium text-blue-600">{data.taskSummary?.inProgressTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Not Started:</span>
                          <span className="font-medium text-slate-600">{data.taskSummary?.notStartedTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">On Hold:</span>
                          <span className="font-medium text-orange-600">{data.taskSummary?.onHoldTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Overdue:</span>
                          <span className="font-medium text-red-600">{data.taskSummary?.overdueTasks || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-400">Success Rate:</span>
                          <span className="font-medium text-purple-600">{data.taskSummary?.completionRate || 0}%</span>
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
                    <div style={{ height: '300px' }}>
                      <Bar data={getTaskSummaryChartData()} options={chartOptions} />
                    </div>
                  </CardBody>
                </Card>
              )}

              {/* Priority Breakdown Chart */}
              {getPriorityBreakdownChartData() && (
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-4">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Priority Distribution
                    </h3>
                    <div style={{ height: '300px' }}>
                      <Doughnut data={getPriorityBreakdownChartData()} options={pieChartOptions} />
                    </div>
                  </CardBody>
                </Card>
              )}

              {/* Time Tracking */}
              {getCurrentReportData()?.timeTracking && (
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-4">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Time Analytics
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Total Hours:</span>
                        <span className="font-medium">{getCurrentReportData()?.timeTracking.totalHoursWorked || 0}h</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Drafting Hours:</span>
                        <span className="font-medium">{getCurrentReportData()?.timeTracking.totalDraftingHours || 0}h</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">QC Hours:</span>
                        <span className="font-medium">{getCurrentReportData()?.timeTracking.totalQCHours || 0}h</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Avg Hours/Task:</span>
                        <span className="font-medium">{getCurrentReportData()?.timeTracking.averageHoursPerTask || 0}h</span>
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
                        <span className="text-gray-600 dark:text-gray-400">Total Errors:</span>
                        <span className="font-medium text-red-600">{getCurrentReportData()?.qualityMetrics.totalErrors || 0}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Tasks with Errors:</span>
                        <span className="font-medium">{getCurrentReportData()?.qualityMetrics.tasksWithErrors || 0}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Error Rate:</span>
                        <span className="font-medium text-orange-600">{getCurrentReportData()?.qualityMetrics.errorRate || 0}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">Avg Errors/Task:</span>
                        <span className="font-medium">{getCurrentReportData()?.qualityMetrics.averageErrorsPerTask || 0}</span>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              )}
            </div>
          )}

          {/* Workforce Analysis Tab */}
          {activeView === "workforce" && getCurrentReportData()?.workforceAnalysis && (
            <div className="space-y-6">
              <Card className="bg-white dark:bg-gray-800">
                <CardBody className="p-6">
                  <h3 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
                    Workforce Performance
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {Object.entries(getCurrentReportData()?.workforceAnalysis || {}).map(([workType, data]) => (
                      <div key={workType} className="p-4 border rounded-lg">
                        <h4 className="font-semibold text-lg capitalize mb-3">{workType}s</h4>
                        <div className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Employees:</span>
                            <span className="font-medium">{data.employeeCount}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Total Tasks:</span>
                            <span className="font-medium">{data.totalTasks}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Completed:</span>
                            <span className="font-medium text-green-600">{data.totalCompletedTasks}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Avg Tasks/Employee:</span>
                            <span className="font-medium">{data.avgTasksPerEmployee}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Completion Rate:</span>
                            <span className="font-medium text-purple-600">{data.completionRate}%</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardBody>
              </Card>
            </div>
          )}

          {/* Projects Analysis Tab */}
          {activeView === "projects" && getCurrentReportData()?.projectAnalysis && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Project Types */}
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-6">
                    <h3 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Project Types
                    </h3>
                    <div className="space-y-4">
                      {getCurrentReportData()?.projectAnalysis.map((project, index) => (
                        <div key={index} className="p-4 border rounded-lg">
                          <h4 className="font-semibold mb-2 capitalize">{project.projectType}</h4>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div>Tasks: {project.taskCount}</div>
                            <div>Clients: {project.uniqueClients}</div>
                            <div className="text-green-600">Completed: {project.completedTasks}</div>
                            <div className="text-purple-600">Rate: {project.completionRate}%</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardBody>
                </Card>

                {/* Top Clients */}
                <Card className="bg-white dark:bg-gray-800">
                  <CardBody className="p-6">
                    <h3 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
                      Top Clients
                    </h3>
                    <div className="space-y-4">
                      {getCurrentReportData()?.clientAnalysis.slice(0, 5).map((client, index) => (
                        <div key={index} className="p-4 border rounded-lg">
                          <h4 className="font-semibold mb-2">{client.clientName}</h4>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div>Tasks: {client.taskCount}</div>
                            <div>Hours: {client.totalHours}</div>
                            <div className="text-green-600">Completed: {client.completedTasks}</div>
                            <div className="text-purple-600">Rate: {client.completionRate}%</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardBody>
                </Card>
              </div>
            </div>
          )}

          {/* Detailed Report Tab */}
          {activeView === "detailed" && (
            <div className="space-y-6">
              {Object.entries(reportData).map(([period, data]) => (
                <Card key={period} className="bg-white dark:bg-gray-800">
                  <CardBody className="p-6">
                    <h3 className="text-xl font-semibold mb-4 capitalize text-gray-900 dark:text-gray-100">
                      {period} Detailed Report
                    </h3>

                    {/* Period Info */}
                    <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        <strong>Period:</strong> {data.period?.startDate && new Date(data.period.startDate).toLocaleDateString()} - {data.period?.endDate && new Date(data.period.endDate).toLocaleDateString()}
                      </p>
                    </div>

                    {/* Summary Tables */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Task Summary */}
                      <div>
                        <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">Task Summary</h4>
                        <div className="overflow-x-auto">
                          <table className="min-w-full border border-gray-200 dark:border-gray-700">
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Total Tasks</td><td className="px-4 py-2 text-sm font-medium">{data.taskSummary?.totalTasks || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Completed</td><td className="px-4 py-2 text-sm font-medium text-green-600">{data.taskSummary?.completedTasks || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">In Progress</td><td className="px-4 py-2 text-sm font-medium text-blue-600">{data.taskSummary?.inProgressTasks || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Pending</td><td className="px-4 py-2 text-sm font-medium text-yellow-600">{data.taskSummary?.pendingTasks || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">QC In Progress</td><td className="px-4 py-2 text-sm font-medium text-purple-600">{data.taskSummary?.qcInProgressTasks || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">QC Pending</td><td className="px-4 py-2 text-sm font-medium text-red-600">{data.taskSummary?.qcPendingTasks || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Overdue</td><td className="px-4 py-2 text-sm font-medium text-red-800">{data.taskSummary?.overdueTasks || 0}</td></tr>
                              <tr className="bg-gray-50 dark:bg-gray-700"><td className="px-4 py-2 text-sm font-medium">Completion Rate</td><td className="px-4 py-2 text-sm font-bold text-green-600">{data.taskSummary?.completionRate || 0}%</td></tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Quality Metrics */}
                      <div>
                        <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">Quality Metrics</h4>
                        <div className="overflow-x-auto">
                          <table className="min-w-full border border-gray-200 dark:border-gray-700">
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Total Errors</td><td className="px-4 py-2 text-sm font-medium text-red-600">{data.qualityMetrics?.totalErrors || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Tasks with Errors</td><td className="px-4 py-2 text-sm font-medium">{data.qualityMetrics?.tasksWithErrors || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Avg Errors/Task</td><td className="px-4 py-2 text-sm font-medium">{data.qualityMetrics?.averageErrorsPerTask || 0}</td></tr>
                              <tr><td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400">Max Errors in Task</td><td className="px-4 py-2 text-sm font-medium text-red-600">{data.qualityMetrics?.maxErrorsInTask || 0}</td></tr>
                              <tr className="bg-gray-50 dark:bg-gray-700"><td className="px-4 py-2 text-sm font-medium">Error Rate</td><td className="px-4 py-2 text-sm font-bold text-orange-600">{data.qualityMetrics?.errorRate || 0}%</td></tr>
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
                            <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">Priority Breakdown</h4>
                            <div className="space-y-2">
                              {Object.entries(data.priorityBreakdown).map(([priority, details]) => (
                                <div key={priority} className="flex justify-between text-sm">
                                  <span className="text-gray-600 dark:text-gray-400 capitalize">{priority}:</span>
                                  <span className="font-medium">{details.count} ({details.completionRate}%)</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {data.difficultyBreakdown && (
                          <div>
                            <h4 className="font-medium mb-3 text-gray-900 dark:text-gray-100">Difficulty Breakdown</h4>
                            <div className="space-y-2">
                              {Object.entries(data.difficultyBreakdown).map(([difficulty, details]) => (
                                <div key={difficulty} className="flex justify-between text-sm">
                                  <span className="text-gray-600 dark:text-gray-400 capitalize">{difficulty}:</span>
                                  <span className="font-medium">{details.count} ({details.completionRate}%)</span>
                                </div>
                              ))}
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
            No Task Data Available
          </h3>
          <p className="text-gray-600 dark:text-gray-400">
            Select a report period to view comprehensive task analytics
          </p>
        </div>
      )}
    </div>
  );
}
