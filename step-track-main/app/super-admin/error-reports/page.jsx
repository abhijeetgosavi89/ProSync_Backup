"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Select, SelectItem, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, useDisclosure } from "@heroui/react";
import { Tabs, Tab } from "@heroui/tabs";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
    BarChart3,
    Users,
    AlertTriangle,
    PieChart,
    Filter,
    Sparkles,
    RefreshCw,
    TrendingUp,
    FileText,
    Download,
    Tag,
    Calendar,
    TrendingDown,
    Target,
    Award,
    Clock,
    Maximize2,
    X,
    FileSpreadsheet,
} from "lucide-react";
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, subDays, subMonths } from "date-fns";
import jsPDF from "jspdf";
import * as XLSX from "xlsx";

// Chart.js imports
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import { errorPeriodDate, errorInRange } from "@/app/utils/errorPeriod";

// Register Chart.js components
ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

// Date range presets
const DATE_PRESETS = [
    { label: "Today", value: "today" },
    { label: "This Week", value: "week" },
    { label: "This Month", value: "month" },
    { label: "This Quarter", value: "quarter" },
    { label: "Last 7 Days", value: "last7" },
    { label: "Last 30 Days", value: "last30" },
    { label: "Last Month", value: "lastmonth" },
    { label: "All Time", value: "all" },
    { label: "Custom Range", value: "custom" },
];

function ErrorReportsPage() {
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(true);
    const [tasksData, setTasksData] = useState([]);
    const [categories, setCategories] = useState([]);
    const [errorTypes, setErrorTypes] = useState([]); // Error definitions with category
    const [employees, setEmployees] = useState([]);
    const [clients, setClients] = useState([]);

    // Filters
    const [datePreset, setDatePreset] = useState("month");
    const [selectedCategory, setSelectedCategory] = useState("all");
    const [selectedEmployee, setSelectedEmployee] = useState("all");
    const [selectedClient, setSelectedClient] = useState("all");
    const [activeTab, setActiveTab] = useState("overview");

    // Custom Date Range State
    const [customStartDate, setCustomStartDate] = useState(format(startOfMonth(new Date()), "yyyy-MM-dd"));
    const [customEndDate, setCustomEndDate] = useState(format(endOfMonth(new Date()), "yyyy-MM-dd"));

    // AI Insights
    const [aiInsights, setAiInsights] = useState("");
    const [loadingInsights, setLoadingInsights] = useState(false);
    const { isOpen: isInsightsOpen, onOpen: onInsightsOpen, onClose: onInsightsClose } = useDisclosure();
    const [exportingPdf, setExportingPdf] = useState(false);
    const [exportingExcel, setExportingExcel] = useState(false);

    // Employee Detail Modal
    const { isOpen: isEmployeeDetailOpen, onOpen: onEmployeeDetailOpen, onClose: onEmployeeDetailClose } = useDisclosure();
    const [selectedEmployeeDetail, setSelectedEmployeeDetail] = useState(null);

    // Error Details Popup Modal (NEW)
    const { isOpen: isErrorDetailOpen, onOpen: onErrorDetailOpen, onClose: onErrorDetailClose } = useDisclosure();
    const [selectedErrorDetail, setSelectedErrorDetail] = useState(null);

    // Calculate date range
    const dateRange = useMemo(() => {
        const now = new Date();
        switch (datePreset) {
            case "today": return { start: startOfDay(now), end: endOfDay(now) };
            case "week": return { start: startOfWeek(now), end: endOfWeek(now) };
            case "month": return { start: startOfMonth(now), end: endOfMonth(now) };
            case "quarter": return { start: startOfQuarter(now), end: endOfQuarter(now) };
            case "last7": return { start: subDays(now, 7), end: now };
            case "last30": return { start: subDays(now, 30), end: now };
            case "lastmonth":
                const lastM = subMonths(now, 1);
                return { start: startOfMonth(lastM), end: endOfMonth(lastM) };
            case "custom":
                return {
                    start: startOfDay(new Date(customStartDate)),
                    end: endOfDay(new Date(customEndDate))
                };
            case "all": return { start: new Date(2020, 0, 1), end: now };
            default: return { start: startOfMonth(now), end: endOfMonth(now) };
        }
    }, [datePreset, customStartDate, customEndDate]);

    // Fetch data - FIXED: Paginate through ALL tasks to get accurate error counts
    const fetchData = async () => {
        if (!user?.token) return;
        try {
            setLoading(true);

            // Helper: Fetch ALL pages from a paginated API endpoint
            const fetchAllPages = async (endpoint) => {
                const allTasks = [];
                let page = 1;
                const limit = 500; // Max batch size for efficiency
                let hasMore = true;

                while (hasMore) {
                    const res = await GetCall(endpoint, { page, limit }, user.token);
                    if (res?.status !== 200 || !res?.data?.tasks) break;

                    const tasksArr = res.data.tasks;
                    // Handle both department-grouped and flat arrays
                    const flatTasks = Array.isArray(tasksArr) && tasksArr.length > 0 && tasksArr[0].tasks !== undefined
                        ? tasksArr.flatMap(dept => dept.tasks || [])
                        : (Array.isArray(tasksArr) ? tasksArr : []);

                    allTasks.push(...flatTasks);
                    
                    // Check if there are more pages
                    const totalCount = res.data.totalCount || res.data.noOfRecord || 0;
                    hasMore = res.data.hasMore === true || (allTasks.length < totalCount && flatTasks.length > 0);
                    page++;

                    // Safety: prevent infinite loops
                    if (page > 50) break;
                }

                console.log(`📊 [Error Reports] Fetched ${allTasks.length} total tasks from ${endpoint} across ${page - 1} page(s)`);
                return allTasks;
            };

            // Fetch all tasks (paginated), categories, employees, clients in parallel
            const [activeTasks, completedTasks, categoriesRes, employeesRes, clientsRes] = await Promise.all([
                fetchAllPages("task/all"),
                fetchAllPages("completed-live-task"),
                GetCall("error-category?includeInactive=true", null, user.token),
                GetCall("user/all/0", null, user.token),
                GetCall("client/all", null, user.token),
            ]);

            // Fetch error definitions separately with POST (to avoid route ordering issue)
            const errorsRes = await PostCall("error/get-all-errors-v2", { limit: 1000, filter: 'active' }, user.token);

            const allTasks = [...activeTasks, ...completedTasks];
            console.log("📊 [Error Reports] Total combined tasks:", allTasks.length, "(Active:", activeTasks.length, "Completed:", completedTasks.length, ")");

            setTasksData(allTasks);
            setCategories(categoriesRes?.data?.data || []);

            // NEW: Parse error definitions from get-all-errors-v2 response
            let errorDefs = [];
            const errorsData = errorsRes?.data?.errors || errorsRes?.data?.data || [];
            console.log('🔍 [DEBUG] errorsRes:', errorsRes?.data);
            console.log('🔍 [DEBUG] errorsData type:', typeof errorsData, 'isArray:', Array.isArray(errorsData));

            if (Array.isArray(errorsData)) {
                errorsData.forEach(item => {
                    if (item.errorTypeId) {
                        // Each error has populated category object
                        errorDefs.push({
                            ...item,
                            categoryId: item.category?._id || item.category,
                            categoryName: item.category?.name || 'Uncategorized',
                            categoryColor: item.category?.color || '#6366F1',
                        });
                    }
                });
            }
            console.log('🔍 [DEBUG] Parsed errorDefs count:', errorDefs.length);
            console.log('🔍 [DEBUG] Sample errorDef:', errorDefs[0]);
            setErrorTypes(errorDefs);

            setEmployees(employeesRes?.data?.data?.users || employeesRes?.data?.users || []);
            setClients(clientsRes?.data?.data?.clients || clientsRes?.data?.clients || []);
        } catch (error) {
            console.error("Error fetching data:", error);
            toast.error("Failed to load report data");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [user?.token]);

    // Filter and compute error data
    const errorMetrics = useMemo(() => {
        let allErrors = [];
        let tasksWithErrors = 0;
        const byCategory = {};
        const byEmployee = {};
        const byClient = {};
        const byErrorType = {};
        const byDate = {};
        const byProject = {};

        console.log("Processing tasks:", tasksData.length);

        tasksData.forEach((task) => {
            const taskDate = new Date(task.assignedDate || task.createdAt);
            // Date filter is per error (below): an error counts in the period its task ended —
            // delivery date, else completion date, else the date marked (same rule on every page).

            // Apply client filter
            if (selectedClient !== "all" && task.project?.clientId !== selectedClient) return;

            let taskHasErrors = false;

            // Errors are in employee array, in employeeErrors field
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    // Apply employee filter
                    if (selectedEmployee !== "all" && emp._id !== selectedEmployee) return;

                    if (emp.employeeErrors && Array.isArray(emp.employeeErrors) && emp.employeeErrors.length > 0) {
                        emp.employeeErrors.forEach((error) => {
                            if (datePreset !== "all" && !errorInRange(task, error, dateRange.start, dateRange.end)) return;
                            const errDate = errorPeriodDate(task, error) || taskDate;
                            // NEW: Lookup the Error definition by errorTypeId to get category
                            const errorDef = errorTypes.find(et =>
                                et.errorTypeId === error.errorTypeId ||
                                et._id === error.errorTypeId ||
                                et.errorTypeId === error.errorCode
                            );

                            // Get category from errorDef (which has the category link)
                            const errorCategoryId = errorDef?.categoryId || errorDef?.category?._id || errorDef?.category || "uncategorized";

                            // DEBUG: Log lookup for first error
                            if (allErrors.length === 0) {
                                console.log('🔍 [DEBUG] error.errorTypeId:', error.errorTypeId);
                                console.log('🔍 [DEBUG] Found errorDef:', errorDef);
                                console.log('🔍 [DEBUG] errorTypes available:', errorTypes.length);
                            }

                            // Resolve category name and color from errorDef or categories array
                            const categoryFromDef = categories.find(c => c._id === errorCategoryId);
                            const resolvedCategoryName = errorDef?.categoryName || categoryFromDef?.name || 'Uncategorized';
                            const resolvedCategoryColor = errorDef?.categoryColor || categoryFromDef?.color || '#6366F1';

                            // Apply category filter
                            if (selectedCategory !== "all" && errorCategoryId !== selectedCategory) return;

                            const dateKey = format(errDate, "yyyy-MM-dd");
                            const errorData = {
                                ...error,
                                taskId: task._id,
                                taskName: task.orderNumber || task.project?.projectName || "Unknown Task",
                                projectName: task.project?.projectName,
                                projectNumber: task.project?.projectNumber,
                                employeeId: emp._id,
                                employeeName: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.initial || "Unknown",
                                employeeInitial: emp.initial,
                                employeeColor: emp.color,
                                clientId: task.project?.clientId,
                                clientName: task.project?.clientName || "Unknown",
                                date: errDate,
                                markedAt: error.addedAt || null,
                                dateKey,
                                // Resolved category info
                                categoryId: errorCategoryId,
                                categoryName: resolvedCategoryName,
                                categoryColor: resolvedCategoryColor,
                                // Error type info
                                errorTypeId: error.errorTypeId || error.errorCode || error.type || "Unknown",
                                errorColor: error.errorColor || error.textColor || "#EF4444",
                                errorName: error.errorName || error.errorTypeId || "Error",
                            };

                            allErrors.push(errorData);
                            taskHasErrors = true;

                            // Group by category
                            if (!byCategory[errorCategoryId]) byCategory[errorCategoryId] = { count: 0, errors: [] };
                            byCategory[errorCategoryId].count++;
                            byCategory[errorCategoryId].errors.push(errorData);

                            // Group by employee
                            const empKey = emp._id || "unknown";
                            if (!byEmployee[empKey]) byEmployee[empKey] = {
                                name: errorData.employeeName,
                                initial: emp.initial,
                                color: emp.color,
                                count: 0,
                                tasks: new Set(),
                            };
                            byEmployee[empKey].count++;
                            byEmployee[empKey].tasks.add(task._id);

                            // Group by client
                            const clientKey = task.project?.clientId || "unknown";
                            if (!byClient[clientKey]) byClient[clientKey] = {
                                name: task.project?.clientName || "Unknown",
                                count: 0,
                                tasks: new Set(),
                            };
                            byClient[clientKey].count++;
                            byClient[clientKey].tasks.add(task._id);

                            // Group by error type
                            const errorType = error.errorTypeId || error.errorCode || "Unknown";
                            if (!byErrorType[errorType]) byErrorType[errorType] = {
                                name: errorType,
                                color: error.errorColor || error.textColor || "#6B7280",
                                count: 0,
                            };
                            byErrorType[errorType].count++;

                            // Group by date
                            if (!byDate[dateKey]) byDate[dateKey] = { count: 0, date: errDate };
                            byDate[dateKey].count++;

                            // Group by project
                            const projectKey = task.project?.projectName || "Unknown";
                            if (!byProject[projectKey]) byProject[projectKey] = { count: 0, clientName: task.project?.clientName };
                            byProject[projectKey].count++;
                        });
                    }
                });
            }

            if (taskHasErrors) tasksWithErrors++;
        });

        // Convert Set to count for byEmployee and byClient
        Object.values(byEmployee).forEach(emp => {
            emp.taskCount = emp.tasks.size;
            delete emp.tasks;
        });
        Object.values(byClient).forEach(client => {
            client.taskCount = client.tasks.size;
            delete client.tasks;
        });

        // Calculate error trend (compare first half to second half of period)
        const midPoint = new Date((dateRange.start.getTime() + dateRange.end.getTime()) / 2);
        let firstHalfErrors = 0, secondHalfErrors = 0;
        allErrors.forEach(err => {
            const d = new Date(err.date);
            if (d < midPoint) firstHalfErrors++;
            else secondHalfErrors++;
        });
        const errorTrend = firstHalfErrors > 0
            ? ((secondHalfErrors - firstHalfErrors) / firstHalfErrors * 100).toFixed(1)
            : 0;

        console.log("Found errors:", allErrors.length);

        return {
            totalErrors: allErrors.length,
            totalTasks: tasksWithErrors,
            totalEmployees: Object.keys(byEmployee).length,
            totalCategories: Object.keys(byCategory).length,
            totalClients: Object.keys(byClient).length,
            errors: allErrors,
            byCategory,
            byEmployee,
            byClient,
            byErrorType,
            byDate,
            byProject,
            errorTrend: parseFloat(errorTrend),
            avgErrorsPerTask: tasksWithErrors > 0 ? (allErrors.length / tasksWithErrors).toFixed(1) : 0,
            avgErrorsPerEmployee: Object.keys(byEmployee).length > 0
                ? (allErrors.length / Object.keys(byEmployee).length).toFixed(1)
                : 0,
        };
    }, [tasksData, dateRange, selectedCategory, selectedEmployee, selectedClient, datePreset, categories, errorTypes]);

    // Generate AI insights
    const generateInsights = async () => {
        if (errorMetrics.totalErrors === 0) {
            toast.info("No errors to analyze for the selected period");
            return;
        }

        setLoadingInsights(true);
        try {
            const topEmployees = Object.entries(errorMetrics.byEmployee)
                .sort((a, b) => b[1].count - a[1].count)
                .slice(0, 5)
                .map(([id, data]) => ({ name: data.name, errors: data.count }));

            const topErrorTypes = Object.entries(errorMetrics.byErrorType)
                .sort((a, b) => b[1].count - a[1].count)
                .slice(0, 5)
                .map(([type, data]) => ({ type, count: data.count }));

            const response = await fetch("/api/ai", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    prompt: `You are a quality assurance analyst. Analyze this error report data and provide actionable insights for a drafting/CAD company:

**Error Summary (${format(dateRange.start, "MMM d")} - ${format(dateRange.end, "MMM d, yyyy")})**
- Total Errors: ${errorMetrics.totalErrors}
- Tasks with Errors: ${errorMetrics.totalTasks}
- Employees with Errors: ${errorMetrics.totalEmployees}
- Average Errors per Task: ${errorMetrics.avgErrorsPerTask}
- Error Trend: ${errorMetrics.errorTrend > 0 ? '+' : ''}${errorMetrics.errorTrend}% (vs previous period)

**Top Error Types:**
${topErrorTypes.map((t, i) => `${i + 1}. ${t.type}: ${t.count} occurrences`).join('\n')}

**Top Employees by Errors:**
${topEmployees.map((e, i) => `${i + 1}. ${e.name}: ${e.errors} errors`).join('\n')}

Provide:
1. A brief overview of the error situation
2. Identify the most critical areas needing attention
3. 3-4 specific, actionable recommendations to reduce errors
4. Suggest training or process improvements

Keep the response concise and professional.`,
                    type: "insights",
                }),
            });
            const data = await response.json();
            if (data.success) {
                setAiInsights(data.response);
                toast.success("AI Insights Generated");
            } else {
                setAiInsights(generateLocalInsights());
            }
        } catch (error) {
            console.error("AI error:", error);
            setAiInsights(generateLocalInsights());
        } finally {
            setLoadingInsights(false);
        }
    };

    const generateLocalInsights = () => {
        const topEmployees = Object.entries(errorMetrics.byEmployee)
            .sort((a, b) => b[1].count - a[1].count)
            .slice(0, 3);

        const topErrorTypes = Object.entries(errorMetrics.byErrorType)
            .sort((a, b) => b[1].count - a[1].count)
            .slice(0, 3);

        let insights = `## Error Analysis Summary\n\n`;
        insights += `📊 **Overview**\n`;
        insights += `- Total of **${errorMetrics.totalErrors} errors** across **${errorMetrics.totalTasks} tasks**\n`;
        insights += `- **${errorMetrics.totalEmployees} employees** made errors in this period\n`;
        insights += `- Average: **${errorMetrics.avgErrorsPerTask} errors/task**\n\n`;

        if (errorMetrics.errorTrend !== 0) {
            insights += errorMetrics.errorTrend > 0
                ? `⚠️ Error rate has **increased by ${errorMetrics.errorTrend}%** compared to the previous period\n\n`
                : `✅ Error rate has **decreased by ${Math.abs(errorMetrics.errorTrend)}%** compared to the previous period\n\n`;
        }

        if (topEmployees.length > 0) {
            insights += `👥 **Focus Areas by Employee:**\n`;
            topEmployees.forEach(([, data], i) => {
                insights += `${i + 1}. **${data.name}**: ${data.count} errors - Consider additional training\n`;
            });
            insights += `\n`;
        }

        if (topErrorTypes.length > 0) {
            insights += `🔍 **Common Error Types:**\n`;
            topErrorTypes.forEach(([type, data], i) => {
                insights += `${i + 1}. **${type}**: ${data.count} occurrences\n`;
            });
            insights += `\n`;
        }

        insights += `💡 **Recommendations:**\n`;
        insights += `1. Review work processes for employees with high error counts\n`;
        insights += `2. Implement additional QC checkpoints for complex tasks\n`;
        insights += `3. Create documentation for common error types\n`;

        return insights;
    };

    // Open Employee Detail Modal
    const openEmployeeDetail = (employeeId, employeeName) => {
        const empData = errorMetrics.byEmployee[employeeId];
        if (!empData) return;

        // Calculate per-employee metrics
        const empErrors = errorMetrics.errors.filter(e => e.employeeId === employeeId || e.employeeName === employeeName);
        const daysInPeriod = Math.max(1, Math.ceil((dateRange.end - dateRange.start) / (1000 * 60 * 60 * 24)));

        // Daily error breakdown
        const dailyBreakdown = {};
        empErrors.forEach(err => {
            const date = format(new Date(err.date), 'yyyy-MM-dd');
            if (!dailyBreakdown[date]) dailyBreakdown[date] = 0;
            dailyBreakdown[date]++;
        });

        // Error type breakdown - use resolved category names from error data
        const errorTypeBreakdown = {};
        empErrors.forEach(err => {
            // Use the resolved categoryName from errorMetrics (populated during processing)
            const type = err.categoryName || err.errorName || err.errorTypeId || 'Unknown';
            if (!errorTypeBreakdown[type]) errorTypeBreakdown[type] = 0;
            errorTypeBreakdown[type]++;
        });

        // Team average for comparison
        const teamAverage = errorMetrics.totalErrors / Math.max(1, errorMetrics.totalEmployees);

        setSelectedEmployeeDetail({
            id: employeeId,
            name: employeeName || empData.name || 'Unknown',
            totalErrors: empData.count,
            tasksAffected: empData.taskCount,
            avgPerDay: (empData.count / daysInPeriod).toFixed(2),
            percentOfTotal: ((empData.count / errorMetrics.totalErrors) * 100).toFixed(1),
            teamAverage: teamAverage.toFixed(1),
            aboveAverage: empData.count > teamAverage,
            dailyBreakdown,
            errorTypes: Object.entries(errorTypeBreakdown).sort((a, b) => b[1] - a[1]),
            errors: empErrors.slice(0, 20), // Recent 20 errors
        });
        onEmployeeDetailOpen();
    };

    // Open Error Details Popup - Shows category and label breakdown (NEW)
    const openErrorDetails = (employeeId, employeeName, employeeColor, employeeInitial) => {
        const empErrors = errorMetrics.errors.filter(e => e.employeeId === employeeId);

        if (empErrors.length === 0) {
            toast.info("No error details available");
            return;
        }

        // Group by category - use pre-resolved category info
        const byCategory = {};
        empErrors.forEach(err => {
            // Use the pre-resolved category info from errorMetrics
            const catId = err.categoryId || err.category?._id || err.category || 'uncategorized';
            const catName = err.categoryName || err.category?.name || 'Uncategorized';
            const catColor = err.categoryColor || err.category?.color || '#6366F1';
            if (!byCategory[catId]) {
                byCategory[catId] = {
                    name: catName,
                    color: catColor,
                    count: 0,
                    errors: []
                };
            }
            byCategory[catId].count++;
            byCategory[catId].errors.push(err);
        });

        // Group by error label/type
        const byLabel = {};
        empErrors.forEach(err => {
            const label = err.errorName || err.errorTypeId || err.errorCode || 'Unknown Error';
            const labelColor = err.errorColor || err.textColor || '#EF4444';
            if (!byLabel[label]) {
                byLabel[label] = {
                    count: 0,
                    color: labelColor,
                    tasks: new Set()
                };
            }
            byLabel[label].count++;
            byLabel[label].tasks.add(err.taskId);
        });

        // Convert Set to count
        Object.values(byLabel).forEach(l => {
            l.taskCount = l.tasks.size;
            delete l.tasks;
        });

        // Group by project
        const byProject = {};
        empErrors.forEach(err => {
            const proj = err.projectName || 'Unknown Project';
            if (!byProject[proj]) {
                byProject[proj] = { count: 0, projectNumber: err.projectNumber };
            }
            byProject[proj].count++;
        });

        // Calculate insights
        const mostCommonCategory = Object.entries(byCategory).sort((a, b) => b[1].count - a[1].count)[0];
        const mostCommonLabel = Object.entries(byLabel).sort((a, b) => b[1].count - a[1].count)[0];
        const avgErrorsPerProject = Object.keys(byProject).length > 0
            ? (empErrors.length / Object.keys(byProject).length).toFixed(1)
            : 0;

        setSelectedErrorDetail({
            employeeId,
            employeeName: employeeName || 'Unknown Employee',
            employeeColor: employeeColor || '#6366F1',
            employeeInitial: employeeInitial || employeeName?.charAt(0) || '?',
            totalErrors: empErrors.length,
            byCategory: Object.entries(byCategory).sort((a, b) => b[1].count - a[1].count),
            byLabel: Object.entries(byLabel).sort((a, b) => b[1].count - a[1].count),
            byProject: Object.entries(byProject).sort((a, b) => b[1].count - a[1].count).slice(0, 5),
            recentErrors: empErrors.slice(0, 8),
            insights: {
                mostCommonCategory: mostCommonCategory ? mostCommonCategory[1].name : 'N/A',
                mostCommonCategoryCount: mostCommonCategory ? mostCommonCategory[1].count : 0,
                mostCommonLabel: mostCommonLabel ? mostCommonLabel[0] : 'N/A',
                mostCommonLabelCount: mostCommonLabel ? mostCommonLabel[1].count : 0,
                avgErrorsPerProject,
                projectsAffected: Object.keys(byProject).length,
            }
        });
        onErrorDetailOpen();
    };

    // Export to PDF - Professional Modern Design
    const exportToPDF = async () => {
        setExportingPdf(true);
        try {
            const doc = new jsPDF();
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            const margin = 15;
            let y = 0;

            // Helper functions for drawing
            const drawGradientRect = (x, y, w, h, color1, color2, direction = 'horizontal') => {
                const steps = 20;
                for (let i = 0; i < steps; i++) {
                    const ratio = i / steps;
                    const r = Math.round(color1[0] + (color2[0] - color1[0]) * ratio);
                    const g = Math.round(color1[1] + (color2[1] - color1[1]) * ratio);
                    const b = Math.round(color1[2] + (color2[2] - color1[2]) * ratio);
                    doc.setFillColor(r, g, b);
                    if (direction === 'horizontal') {
                        doc.rect(x + (w / steps) * i, y, w / steps + 0.5, h, 'F');
                    } else {
                        doc.rect(x, y + (h / steps) * i, w, h / steps + 0.5, 'F');
                    }
                }
            };

            const drawRoundedRect = (x, y, w, h, r, color) => {
                doc.setFillColor(...color);
                doc.roundedRect(x, y, w, h, r, r, 'F');
            };

            const drawMetricCard = (x, y, w, h, label, value, subtext, color, trend = null) => {
                // Card background
                drawRoundedRect(x, y, w, h, 3, [245, 247, 250]);
                // Left accent bar
                doc.setFillColor(...color);
                doc.roundedRect(x, y, 4, h, 2, 2, 'F');
                // Value
                doc.setFontSize(20);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(...color);
                doc.text(value, x + 12, y + 18);
                // Label
                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(100, 100, 100);
                doc.text(label, x + 12, y + 28);
                // Subtext/trend
                if (subtext) {
                    doc.setFontSize(7);
                    doc.setTextColor(120, 120, 120);
                    doc.text(subtext, x + 12, y + 36);
                }
                if (trend !== null) {
                    const trendColor = trend >= 0 ? [220, 38, 38] : [22, 163, 74];
                    doc.setTextColor(...trendColor);
                    doc.setFontSize(8);
                    doc.text(`${trend >= 0 ? '↑' : '↓'} ${Math.abs(trend)}%`, x + w - 25, y + 18);
                }
            };

            const drawBarChart = (x, y, w, h, data, maxValue, barColor) => {
                const barCount = Math.min(data.length, 8);
                const barWidth = (w - 40) / barCount;
                const chartHeight = h - 25;

                // Background
                drawRoundedRect(x, y, w, h, 3, [250, 250, 252]);

                // Bars
                data.slice(0, barCount).forEach((item, i) => {
                    const barHeight = (item.count / maxValue) * chartHeight;
                    const barX = x + 30 + i * barWidth;
                    const barY = y + h - 15 - barHeight;

                    // Bar with gradient effect
                    doc.setFillColor(...barColor);
                    doc.roundedRect(barX + 2, barY, barWidth - 4, barHeight, 2, 2, 'F');

                    // Value on top
                    doc.setFontSize(7);
                    doc.setFont('helvetica', 'bold');
                    doc.setTextColor(60, 60, 60);
                    doc.text(item.count.toString(), barX + barWidth / 2, barY - 3, { align: 'center' });

                    // Label below
                    doc.setFontSize(6);
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(100, 100, 100);
                    const shortName = (item.name || item.type || '').substring(0, 8);
                    doc.text(shortName, barX + barWidth / 2, y + h - 5, { align: 'center' });
                });
            };

            const drawPieChart = (centerX, centerY, radius, data, colors) => {
                const total = data.reduce((sum, d) => sum + d.count, 0);
                let startAngle = -Math.PI / 2;

                data.slice(0, 6).forEach((item, i) => {
                    const sliceAngle = (item.count / total) * 2 * Math.PI;
                    const endAngle = startAngle + sliceAngle;

                    doc.setFillColor(...colors[i % colors.length]);

                    // Draw pie slice
                    doc.moveTo(centerX, centerY);
                    const segments = 20;
                    for (let j = 0; j <= segments; j++) {
                        const angle = startAngle + (sliceAngle * j / segments);
                        const px = centerX + radius * Math.cos(angle);
                        const py = centerY + radius * Math.sin(angle);
                        if (j === 0) doc.lineTo(px, py);
                        else doc.lineTo(px, py);
                    }
                    doc.lineTo(centerX, centerY);
                    doc.fill();

                    startAngle = endAngle;
                });
            };

            // ==========================================
            // PAGE 1: Cover & Executive Summary
            // ==========================================

            // Header gradient
            drawGradientRect(0, 0, pageWidth, 50, [99, 102, 241], [139, 92, 246]);

            // Logo/Title
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(28);
            doc.setFont('helvetica', 'bold');
            doc.text('PROSYNC', margin, 28);
            doc.setFontSize(12);
            doc.setFont('helvetica', 'normal');
            doc.text('Error Analytics Report', margin, 40);

            // Date badge
            doc.setFillColor(255, 255, 255, 0.2);
            const dateText = `${format(dateRange.start, 'MMM d')} - ${format(dateRange.end, 'MMM d, yyyy')}`;
            doc.roundedRect(pageWidth - 70, 18, 55, 18, 3, 3, 'F');
            doc.setFontSize(9);
            doc.setTextColor(255, 255, 255);
            doc.text(dateText, pageWidth - 65, 30);

            y = 60;

            // Section title with icon
            doc.setFillColor(99, 102, 241);
            doc.circle(margin + 3, y + 3, 3, 'F');
            doc.setTextColor(30, 30, 30);
            doc.setFontSize(16);
            doc.setFont('helvetica', 'bold');
            doc.text('Executive Summary', margin + 12, y + 6);
            y += 18;

            // KPI Cards Grid (2x3)
            const cardW = (pageWidth - margin * 2 - 10) / 3;
            const cardH = 42;

            drawMetricCard(margin, y, cardW, cardH, 'Total Errors', errorMetrics.totalErrors.toString(), 'Logged this period', [220, 38, 38]);
            drawMetricCard(margin + cardW + 5, y, cardW, cardH, 'Tasks Affected', errorMetrics.totalTasks.toString(), 'Tasks with issues', [234, 88, 12]);
            drawMetricCard(margin + (cardW + 5) * 2, y, cardW, cardH, 'Employees', errorMetrics.totalEmployees.toString(), 'With errors', [99, 102, 241]);
            y += cardH + 8;

            drawMetricCard(margin, y, cardW, cardH, 'Avg/Task', errorMetrics.avgErrorsPerTask.toString(), 'Errors per task', [139, 92, 246], errorMetrics.errorTrend);
            drawMetricCard(margin + cardW + 5, y, cardW, cardH, 'Error Types', errorTypeDistribution.length.toString(), 'Categories', [16, 185, 129]);
            drawMetricCard(margin + (cardW + 5) * 2, y, cardW, cardH, 'Trend', `${errorMetrics.errorTrend > 0 ? '+' : ''}${errorMetrics.errorTrend}%`, 'vs Previous', errorMetrics.errorTrend > 0 ? [220, 38, 38] : [22, 163, 74]);
            y += cardH + 20;

            // Charts Section Title
            doc.setFillColor(234, 88, 12);
            doc.circle(margin + 3, y + 3, 3, 'F');
            doc.setTextColor(30, 30, 30);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('Top Employees by Errors', margin + 12, y + 6);
            y += 12;

            // Bar Chart - Top Employees
            const maxEmployeeErrors = Math.max(...topEmployees.slice(0, 8).map(e => e.count), 1);
            drawBarChart(margin, y, pageWidth - margin * 2, 60, topEmployees.slice(0, 8), maxEmployeeErrors, [99, 102, 241]);
            y += 70;

            // Error Types Distribution
            doc.setFillColor(139, 92, 246);
            doc.circle(margin + 3, y + 3, 3, 'F');
            doc.setTextColor(30, 30, 30);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('Error Type Distribution', margin + 12, y + 6);
            y += 12;

            // Error types table with colored bars
            const tableY = y;
            drawRoundedRect(margin, y, pageWidth - margin * 2, 55, 3, [250, 250, 252]);
            y += 8;

            const pieColors = [[99, 102, 241], [234, 88, 12], [139, 92, 246], [16, 185, 129], [236, 72, 153], [249, 115, 22]];
            errorTypeDistribution.slice(0, 5).forEach((err, i) => {
                const pct = errorMetrics.totalErrors > 0 ? (err.count / errorMetrics.totalErrors * 100).toFixed(1) : 0;
                const barWidth = Math.max((err.count / (errorMetrics.totalErrors || 1)) * 80, 5);

                // Color dot
                doc.setFillColor(...pieColors[i % pieColors.length]);
                doc.circle(margin + 8, y + 2, 2, 'F');

                // Type name
                doc.setFontSize(9);
                doc.setTextColor(40, 40, 40);
                doc.setFont('helvetica', 'normal');
                doc.text(err.type.substring(0, 25), margin + 15, y + 4);

                // Progress bar
                doc.setFillColor(230, 230, 235);
                doc.roundedRect(margin + 80, y, 80, 6, 2, 2, 'F');
                doc.setFillColor(...pieColors[i % pieColors.length]);
                doc.roundedRect(margin + 80, y, barWidth, 6, 2, 2, 'F');

                // Count & percentage
                doc.setFontSize(8);
                doc.setFont('helvetica', 'bold');
                doc.text(`${err.count} (${pct}%)`, margin + 165, y + 4);

                y += 10;
            });

            // ==========================================
            // PAGE 2: Daily Trends & AI Insights
            // ==========================================
            doc.addPage();
            y = 20;

            // Header bar
            drawGradientRect(0, 0, pageWidth, 15, [99, 102, 241], [139, 92, 246]);
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            doc.text('PROSYNC Error Analytics - Detailed Analysis', margin, 10);

            y = 25;

            // Daily Error Trend Section
            doc.setFillColor(16, 185, 129);
            doc.circle(margin + 3, y + 3, 3, 'F');
            doc.setTextColor(30, 30, 30);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('Daily Error Trend', margin + 12, y + 6);
            y += 12;

            // Daily trend mini-chart
            const dailyData = Object.entries(errorMetrics.byDate || {}).sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
            if (dailyData.length > 0) {
                const chartX = margin;
                const chartY = y;
                const chartW = pageWidth - margin * 2;
                const chartH = 50;

                drawRoundedRect(chartX, chartY, chartW, chartH, 3, [250, 250, 252]);

                const maxDaily = Math.max(...dailyData.map(d => d[1].count), 1);
                const barW = (chartW - 20) / dailyData.length;

                dailyData.forEach(([date, data], i) => {
                    const barH = (data.count / maxDaily) * (chartH - 20);
                    const barX = chartX + 10 + i * barW;
                    const barY = chartY + chartH - 10 - barH;

                    doc.setFillColor(99, 102, 241);
                    doc.roundedRect(barX + 1, barY, barW - 2, barH, 1, 1, 'F');

                    // Date label
                    doc.setFontSize(5);
                    doc.setTextColor(100, 100, 100);
                    const shortDate = date.substring(5); // MM-DD
                    doc.text(shortDate, barX + barW / 2, chartY + chartH - 3, { align: 'center' });

                    // Count on top
                    if (data.count > 0) {
                        doc.setFontSize(6);
                        doc.setTextColor(60, 60, 60);
                        doc.text(data.count.toString(), barX + barW / 2, barY - 2, { align: 'center' });
                    }
                });
                y += chartH + 10;
            }

            // AI Insights Section
            doc.setFillColor(139, 92, 246);
            doc.circle(margin + 3, y + 3, 3, 'F');
            doc.setTextColor(30, 30, 30);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('AI-Powered Insights & Recommendations', margin + 12, y + 6);
            y += 12;

            // AI insights box
            const insightsBoxY = y;
            drawGradientRect(margin, y, pageWidth - margin * 2, 80, [243, 232, 255], [237, 233, 254], 'vertical');
            doc.setDrawColor(139, 92, 246);
            doc.setLineWidth(0.5);
            doc.roundedRect(margin, y, pageWidth - margin * 2, 80, 3, 3, 'S');

            y += 8;
            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(60, 40, 80);

            const insightsText = aiInsights || generateLocalInsights();
            const cleanInsights = insightsText.replace(/[*#]/g, '').substring(0, 800);
            const insightLines = doc.splitTextToSize(cleanInsights, pageWidth - margin * 2 - 10);
            insightLines.slice(0, 12).forEach(line => {
                doc.text(line, margin + 5, y);
                y += 5;
            });

            y = insightsBoxY + 90;

            // Recommendations Summary
            doc.setFillColor(22, 163, 74);
            doc.circle(margin + 3, y + 3, 3, 'F');
            doc.setTextColor(30, 30, 30);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('Quick Action Items', margin + 12, y + 6);
            y += 12;

            const recommendations = [
                { icon: '📋', text: 'Review QC processes for high-error employees', priority: 'High' },
                { icon: '📚', text: 'Schedule additional training sessions on common error types', priority: 'Medium' },
                { icon: '🔍', text: 'Implement peer review checkpoints for complex tasks', priority: 'Medium' },
                { icon: '📊', text: 'Track weekly progress and set error reduction targets', priority: 'Low' },
            ];

            recommendations.forEach((rec, i) => {
                const priorityColor = rec.priority === 'High' ? [220, 38, 38] : rec.priority === 'Medium' ? [234, 88, 12] : [22, 163, 74];

                // Checkbox style
                doc.setFillColor(245, 247, 250);
                doc.roundedRect(margin, y, pageWidth - margin * 2, 12, 2, 2, 'F');

                // Number
                doc.setFillColor(...priorityColor);
                doc.circle(margin + 6, y + 6, 4, 'F');
                doc.setTextColor(255, 255, 255);
                doc.setFontSize(8);
                doc.setFont('helvetica', 'bold');
                doc.text((i + 1).toString(), margin + 6, y + 8, { align: 'center' });

                // Text
                doc.setTextColor(40, 40, 40);
                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.text(rec.text, margin + 15, y + 8);

                // Priority badge
                doc.setFillColor(...priorityColor);
                doc.roundedRect(pageWidth - margin - 30, y + 2, 25, 8, 2, 2, 'F');
                doc.setTextColor(255, 255, 255);
                doc.setFontSize(6);
                doc.text(rec.priority, pageWidth - margin - 17, y + 7, { align: 'center' });

                y += 15;
            });

            // ==========================================
            // PAGE 3: Detailed Employee Report
            // ==========================================
            if (Object.keys(errorMetrics.byEmployee).length > 0) {
                doc.addPage();
                y = 20;

                // Header
                drawGradientRect(0, 0, pageWidth, 15, [99, 102, 241], [139, 92, 246]);
                doc.setTextColor(255, 255, 255);
                doc.setFontSize(10);
                doc.setFont('helvetica', 'bold');
                doc.text('PROSYNC Error Analytics - Employee Details', margin, 10);

                y = 25;
                doc.setFillColor(234, 88, 12);
                doc.circle(margin + 3, y + 3, 3, 'F');
                doc.setTextColor(30, 30, 30);
                doc.setFontSize(14);
                doc.setFont('helvetica', 'bold');
                doc.text('Employee Error Breakdown', margin + 12, y + 6);
                y += 15;

                // Table header
                drawRoundedRect(margin, y, pageWidth - margin * 2, 10, 2, [99, 102, 241]);
                doc.setTextColor(255, 255, 255);
                doc.setFontSize(8);
                doc.setFont('helvetica', 'bold');
                doc.text('#', margin + 5, y + 7);
                doc.text('Employee Name', margin + 15, y + 7);
                doc.text('Errors', margin + 80, y + 7);
                doc.text('Tasks', margin + 105, y + 7);
                doc.text('% Total', margin + 125, y + 7);
                doc.text('Avg/Day', margin + 150, y + 7);
                doc.text('Status', margin + 175, y + 7);
                y += 12;

                // Employee rows
                const sortedEmployees = Object.entries(errorMetrics.byEmployee)
                    .sort((a, b) => b[1].count - a[1].count)
                    .slice(0, 15);

                sortedEmployees.forEach(([id, data], i) => {
                    const pct = ((data.count / errorMetrics.totalErrors) * 100).toFixed(1);
                    const daysInPeriod = Math.max(1, Math.ceil((dateRange.end - dateRange.start) / (1000 * 60 * 60 * 24)));
                    const avgPerDay = (data.count / daysInPeriod).toFixed(2);
                    const status = data.count > 5 ? 'Needs Review' : data.count > 2 ? 'Monitor' : 'Good';
                    const statusColor = status === 'Needs Review' ? [220, 38, 38] : status === 'Monitor' ? [234, 88, 12] : [22, 163, 74];

                    // Alternate row bg
                    if (i % 2 === 0) {
                        drawRoundedRect(margin, y - 2, pageWidth - margin * 2, 10, 1, [248, 250, 252]);
                    }

                    doc.setTextColor(60, 60, 60);
                    doc.setFontSize(8);
                    doc.setFont('helvetica', 'normal');
                    doc.text((i + 1).toString(), margin + 5, y + 5);
                    doc.text((data.name || 'Unknown').substring(0, 20), margin + 15, y + 5);
                    doc.setFont('helvetica', 'bold');
                    doc.text(data.count.toString(), margin + 80, y + 5);
                    doc.setFont('helvetica', 'normal');
                    doc.text(data.taskCount.toString(), margin + 105, y + 5);
                    doc.text(`${pct}%`, margin + 125, y + 5);
                    doc.text(avgPerDay, margin + 150, y + 5);

                    // Status badge
                    doc.setFillColor(...statusColor);
                    doc.roundedRect(margin + 170, y, 25, 7, 2, 2, 'F');
                    doc.setTextColor(255, 255, 255);
                    doc.setFontSize(6);
                    doc.text(status, margin + 182, y + 5, { align: 'center' });

                    y += 10;

                    if (y > 270 && i < sortedEmployees.length - 1) {
                        doc.addPage();
                        y = 20;
                    }
                });
            }

            // Footer on all pages
            const totalPages = doc.internal.getNumberOfPages();
            for (let i = 1; i <= totalPages; i++) {
                doc.setPage(i);
                // Footer line
                doc.setDrawColor(200, 200, 200);
                doc.setLineWidth(0.3);
                doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);
                // Footer text
                doc.setFontSize(7);
                doc.setTextColor(120, 120, 120);
                doc.text(`Generated: ${format(new Date(), 'MMM d, yyyy HH:mm')}`, margin, pageHeight - 8);
                doc.text(`PROSYNC v5 Error Analytics`, pageWidth / 2, pageHeight - 8, { align: 'center' });
                doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
            }

            doc.save(`PROSYNC_Error_Report_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
            toast.success('Professional PDF exported! 📊', {
                description: 'Report includes charts, insights, and employee details'
            });
        } catch (error) {
            console.error('PDF export error:', error);
            toast.error('Failed to export PDF', { description: error.message });
        } finally {
            setExportingPdf(false);
        }
    };

    // Export to Excel
    const exportToExcel = async () => {
        setExportingExcel(true);
        try {
            const wb = XLSX.utils.book_new();

            // Summary Sheet
            const summaryData = [
                ['PROSYNC Error Analytics Report'],
                [`Period: ${format(dateRange.start, 'MMM d, yyyy')} - ${format(dateRange.end, 'MMM d, yyyy')}`],
                [''],
                ['EXECUTIVE SUMMARY'],
                ['Metric', 'Value'],
                ['Total Errors', errorMetrics.totalErrors],
                ['Tasks with Errors', errorMetrics.totalTasks],
                ['Employees with Errors', errorMetrics.totalEmployees],
                ['Error Types Count', errorTypeDistribution.length],
                ['Average Errors per Task', errorMetrics.avgErrorsPerTask],
                ['Error Trend', `${errorMetrics.errorTrend > 0 ? '+' : ''}${errorMetrics.errorTrend}%`],
            ];
            const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
            XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

            // Errors Detail Sheet
            const errorsData = [
                ['Error Type', 'Task/Project', 'Employee', 'Client', 'Task End Date (counted in)', 'Date Marked'],
                ...errorMetrics.errors.map(err => [
                    err.errorTypeId,
                    err.taskName,
                    err.employeeName,
                    err.clientName,
                    err.date ? format(new Date(err.date), 'yyyy-MM-dd') : '',
                    err.markedAt ? format(new Date(err.markedAt), 'yyyy-MM-dd') : '',
                ])
            ];
            const errorsSheet = XLSX.utils.aoa_to_sheet(errorsData);
            XLSX.utils.book_append_sheet(wb, errorsSheet, 'All Errors');

            // By Employee Sheet
            const empData = [
                ['Employee', 'Error Count', 'Tasks Affected', '% of Total'],
                ...Object.entries(errorMetrics.byEmployee)
                    .sort((a, b) => b[1].count - a[1].count)
                    .map(([id, data]) => [
                        data.name,
                        data.count,
                        data.taskCount,
                        `${((data.count / errorMetrics.totalErrors) * 100).toFixed(1)}%`
                    ])
            ];
            const empSheet = XLSX.utils.aoa_to_sheet(empData);
            XLSX.utils.book_append_sheet(wb, empSheet, 'By Employee');

            // By Error Type Sheet
            const typeData = [
                ['Error Type', 'Count', '% of Total'],
                ...errorTypeDistribution.map(err => [
                    err.type,
                    err.count,
                    `${((err.count / errorMetrics.totalErrors) * 100).toFixed(1)}%`
                ])
            ];
            const typeSheet = XLSX.utils.aoa_to_sheet(typeData);
            XLSX.utils.book_append_sheet(wb, typeSheet, 'By Error Type');

            // By Client Sheet
            const clientData = [
                ['Client', 'Error Count', 'Tasks Affected', '% of Total'],
                ...clientDistribution.map(client => [
                    client.name,
                    client.count,
                    client.taskCount,
                    `${((client.count / errorMetrics.totalErrors) * 100).toFixed(1)}%`
                ])
            ];
            const clientSheet = XLSX.utils.aoa_to_sheet(clientData);
            XLSX.utils.book_append_sheet(wb, clientSheet, 'By Client');

            XLSX.writeFile(wb, `PROSYNC_Error_Report_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
            toast.success('Excel exported successfully!');
        } catch (error) {
            console.error('Excel export error:', error);
            toast.error('Failed to export Excel');
        } finally {
            setExportingExcel(false);
        }
    };

    // Derived data for charts and tables
    const topEmployees = Object.entries(errorMetrics.byEmployee)
        .map(([id, data]) => ({ id, ...data }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

    const errorTypeDistribution = Object.entries(errorMetrics.byErrorType)
        .map(([type, data]) => ({ type, ...data }))
        .sort((a, b) => b.count - a.count);

    const clientDistribution = Object.entries(errorMetrics.byClient)
        .map(([id, data]) => ({ id, ...data }))
        .sort((a, b) => b.count - a.count);

    const projectDistribution = Object.entries(errorMetrics.byProject)
        .map(([name, data]) => ({ name, ...data }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[60vh]">
                <Spinner size="lg" color="primary" />
            </div>
        );
    }

    return (
        <div className="p-4 lg:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-red-500/10 via-orange-500/10 to-yellow-500/10 border border-white/10 backdrop-blur-sm">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-red-500 to-orange-600 text-white shadow-lg">
                        <BarChart3 className="w-8 h-8" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold dark:text-white text-slate-800">Error Analytics Dashboard</h1>
                        <p className="text-sm dark:text-gray-400 text-slate-600">
                            {format(dateRange.start, "MMM d, yyyy")} - {format(dateRange.end, "MMM d, yyyy")}
                            {datePreset === "all" && " (All Time)"}
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="bordered"
                        onClick={fetchData}
                        startContent={<RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />}
                    >
                        Refresh
                    </Button>
                    <Button
                        onClick={generateInsights}
                        isLoading={loadingInsights}
                        className="bg-gradient-to-r from-violet-500 to-purple-600 text-white"
                        startContent={!loadingInsights && <Sparkles className="w-4 h-4" />}
                    >
                        AI Insights
                    </Button>
                    <Button
                        variant="bordered"
                        startContent={<FileSpreadsheet className="w-4 h-4" />}
                        isLoading={exportingExcel}
                        onPress={exportToExcel}
                    >
                        Excel
                    </Button>
                    <Button
                        className="bg-gradient-to-r from-red-500 to-rose-600 text-white"
                        startContent={<Download className="w-4 h-4" />}
                        isLoading={exportingPdf}
                        onPress={exportToPDF}
                    >
                        PDF
                    </Button>
                </div>
            </div>

            {/* Filters */}
            <Card className="bg-default-100/50 backdrop-blur-md border border-white/10">
                <CardHeader className="pb-2">
                    <div className="flex items-center gap-2 text-lg font-semibold">
                        <Filter className="w-5 h-5 text-blue-400" />
                        Filters
                    </div>
                </CardHeader>
                <CardBody>
                    <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <Select
                                label="Date Range"
                                selectedKeys={[datePreset]}
                                onChange={(e) => setDatePreset(e.target.value)}
                                size="sm"
                                classNames={{ trigger: "bg-default-100" }}
                            >
                                {DATE_PRESETS.map((p) => (
                                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                                ))}
                            </Select>
                            <Select
                                label="Error Category"
                                selectedKeys={[selectedCategory]}
                                onChange={(e) => setSelectedCategory(e.target.value)}
                                size="sm"
                                classNames={{ trigger: "bg-default-100" }}
                            >
                                <SelectItem key="all" value="all">All Categories</SelectItem>
                                {categories.map((c) => (
                                    <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
                                ))}
                            </Select>
                            <Select
                                label="Employee"
                                selectedKeys={[selectedEmployee]}
                                onChange={(e) => setSelectedEmployee(e.target.value)}
                                size="sm"
                                classNames={{ trigger: "bg-default-100" }}
                            >
                                <SelectItem key="all" value="all">All Employees</SelectItem>
                                {employees.map((e) => (
                                    <SelectItem key={e._id} value={e._id}>{e.userName || `${e.firstName} ${e.lastName}`}</SelectItem>
                                ))}
                            </Select>
                            <Select
                                label="Client"
                                selectedKeys={[selectedClient]}
                                onChange={(e) => setSelectedClient(e.target.value)}
                                size="sm"
                                classNames={{ trigger: "bg-default-100" }}
                            >
                                <SelectItem key="all" value="all">All Clients</SelectItem>
                                {clients.map((c) => (
                                    <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
                                ))}
                            </Select>
                        </div>

                        {/* Custom Date Pickers */}
                        {datePreset === "custom" && (
                            <div className="flex items-center gap-4 bg-default-100/50 p-2 rounded-lg border border-default-200">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-default-600">Start:</span>
                                    <input
                                        type="date"
                                        value={customStartDate}
                                        onChange={(e) => setCustomStartDate(e.target.value)}
                                        className="bg-default-100 border border-default-200 rounded-md px-3 py-1.5 text-sm outline-none focus:border-primary"
                                    />
                                </div>
                                <span className="text-default-400">to</span>
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-default-600">End:</span>
                                    <input
                                        type="date"
                                        value={customEndDate}
                                        onChange={(e) => setCustomEndDate(e.target.value)}
                                        className="bg-default-100 border border-default-200 rounded-md px-3 py-1.5 text-sm outline-none focus:border-primary"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </CardBody>
            </Card>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                <Card className="bg-gradient-to-br from-red-500/20 to-red-600/10 border border-red-500/20 backdrop-blur-sm col-span-1">
                    <CardBody className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-red-500/20">
                                <AlertTriangle className="w-6 h-6 text-red-400" />
                            </div>
                            <div>
                                <p className="text-3xl font-bold text-red-400">{errorMetrics.totalErrors}</p>
                                <p className="text-xs text-gray-400">Total Errors</p>
                            </div>
                        </div>
                    </CardBody>
                </Card>
                <Card className="bg-gradient-to-br from-blue-500/20 to-blue-600/10 border border-blue-500/20 backdrop-blur-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-blue-500/20">
                                <FileText className="w-6 h-6 text-blue-400" />
                            </div>
                            <div>
                                <p className="text-3xl font-bold text-blue-400">{errorMetrics.totalTasks}</p>
                                <p className="text-xs text-gray-400">Tasks w/ Errors</p>
                            </div>
                        </div>
                    </CardBody>
                </Card>
                <Card className="bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-amber-500/20 backdrop-blur-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-amber-500/20">
                                <Users className="w-6 h-6 text-amber-400" />
                            </div>
                            <div>
                                <p className="text-3xl font-bold text-amber-400">{errorMetrics.totalEmployees}</p>
                                <p className="text-xs text-gray-400">Employees</p>
                            </div>
                        </div>
                    </CardBody>
                </Card>
                <Card className="bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 border border-emerald-500/20 backdrop-blur-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-emerald-500/20">
                                <Tag className="w-6 h-6 text-emerald-400" />
                            </div>
                            <div>
                                <p className="text-3xl font-bold text-emerald-400">{errorTypeDistribution.length}</p>
                                <p className="text-xs text-gray-400">Error Types</p>
                            </div>
                        </div>
                    </CardBody>
                </Card>
                <Card className="bg-gradient-to-br from-purple-500/20 to-purple-600/10 border border-purple-500/20 backdrop-blur-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-purple-500/20">
                                <Target className="w-6 h-6 text-purple-400" />
                            </div>
                            <div>
                                <p className="text-3xl font-bold text-purple-400">{errorMetrics.avgErrorsPerTask}</p>
                                <p className="text-xs text-gray-400">Avg/Task</p>
                            </div>
                        </div>
                    </CardBody>
                </Card>
                <Card className={`bg-gradient-to-br ${errorMetrics.errorTrend > 0 ? 'from-red-500/20 to-red-600/10 border-red-500/20' : 'from-green-500/20 to-green-600/10 border-green-500/20'} backdrop-blur-sm`}>
                    <CardBody className="p-4">
                        <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-lg ${errorMetrics.errorTrend > 0 ? 'bg-red-500/20' : 'bg-green-500/20'}`}>
                                {errorMetrics.errorTrend > 0
                                    ? <TrendingUp className="w-6 h-6 text-red-400" />
                                    : <TrendingDown className="w-6 h-6 text-green-400" />
                                }
                            </div>
                            <div>
                                <p className={`text-3xl font-bold ${errorMetrics.errorTrend > 0 ? 'text-red-400' : 'text-green-400'}`}>
                                    {errorMetrics.errorTrend > 0 ? '+' : ''}{errorMetrics.errorTrend}%
                                </p>
                                <p className="text-xs text-gray-400">Trend</p>
                            </div>
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* AI Insights */}
            {aiInsights && (
                <Card className="bg-gradient-to-r from-violet-500/10 via-purple-500/10 to-fuchsia-500/10 border border-violet-500/20 backdrop-blur-md">
                    <CardHeader className="pb-2 flex justify-between items-center">
                        <div className="flex items-center gap-2 text-lg font-semibold text-violet-300">
                            <Sparkles className="w-5 h-5" />
                            AI-Powered Insights
                        </div>
                        <Button
                            size="sm"
                            variant="flat"
                            className="bg-violet-500/20 text-violet-300"
                            startContent={<Maximize2 className="w-4 h-4" />}
                            onPress={onInsightsOpen}
                        >
                            View Full
                        </Button>
                    </CardHeader>
                    <CardBody>
                        <div className="prose prose-invert prose-sm max-w-none text-gray-300 line-clamp-6 overflow-hidden">
                            {aiInsights.substring(0, 500)}...
                        </div>
                    </CardBody>
                </Card>
            )}

            {/* AI Insights Modal */}
            <Modal
                isOpen={isInsightsOpen}
                onClose={onInsightsClose}
                size="3xl"
                scrollBehavior="inside"
                classNames={{
                    base: "bg-default-100/95 backdrop-blur-xl border border-violet-500/20",
                    header: "border-b border-default-200",
                    body: "py-4",
                }}
            >
                <ModalContent>
                    <ModalHeader className="flex items-center gap-2 text-violet-300">
                        <Sparkles className="w-5 h-5" />
                        AI-Powered Error Analysis
                    </ModalHeader>
                    <ModalBody>
                        <div className="prose prose-invert prose-sm max-w-none whitespace-pre-wrap text-gray-300">
                            {aiInsights}
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onInsightsClose}>
                            Close
                        </Button>
                        <Button
                            className="bg-gradient-to-r from-violet-500 to-purple-600 text-white"
                            onPress={() => {
                                navigator.clipboard.writeText(aiInsights);
                                toast.success('Insights copied to clipboard!');
                            }}
                        >
                            Copy to Clipboard
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Employee Detail Modal */}
            <Modal
                isOpen={isEmployeeDetailOpen}
                onClose={onEmployeeDetailClose}
                size="4xl"
                scrollBehavior="inside"
                classNames={{
                    base: "bg-default-100/95 backdrop-blur-xl border border-amber-500/20",
                    header: "border-b border-default-200",
                    body: "py-4",
                }}
            >
                <ModalContent>
                    <ModalHeader className="flex items-center gap-2 text-amber-300">
                        <Users className="w-5 h-5" />
                        {selectedEmployeeDetail?.name} - Error Report
                    </ModalHeader>
                    <ModalBody>
                        {selectedEmployeeDetail && (
                            <div className="space-y-6">
                                {/* Summary Cards */}
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20">
                                        <p className="text-3xl font-bold text-red-400">{selectedEmployeeDetail.totalErrors}</p>
                                        <p className="text-xs text-gray-400">Total Errors</p>
                                    </div>
                                    <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
                                        <p className="text-3xl font-bold text-blue-400">{selectedEmployeeDetail.tasksAffected}</p>
                                        <p className="text-xs text-gray-400">Tasks Affected</p>
                                    </div>
                                    <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/20">
                                        <p className="text-3xl font-bold text-purple-400">{selectedEmployeeDetail.avgPerDay}</p>
                                        <p className="text-xs text-gray-400">Avg/Day</p>
                                    </div>
                                    <div className={`p-4 rounded-xl ${selectedEmployeeDetail.aboveAverage ? 'bg-red-500/10 border-red-500/20' : 'bg-green-500/10 border-green-500/20'} border`}>
                                        <p className={`text-3xl font-bold ${selectedEmployeeDetail.aboveAverage ? 'text-red-400' : 'text-green-400'}`}>
                                            {selectedEmployeeDetail.aboveAverage ? '↑' : '↓'} {selectedEmployeeDetail.percentOfTotal}%
                                        </p>
                                        <p className="text-xs text-gray-400">vs Team Avg ({selectedEmployeeDetail.teamAverage})</p>
                                    </div>
                                </div>

                                {/* Error Type Breakdown */}
                                <div className="bg-default-100/50 rounded-xl p-4">
                                    <h4 className="text-sm font-semibold text-gray-300 mb-3 flex items-center gap-2">
                                        <Tag className="w-4 h-4 text-purple-400" />
                                        Error Type Breakdown
                                    </h4>
                                    <div className="space-y-2">
                                        {selectedEmployeeDetail.errorTypes.slice(0, 6).map(([type, count], i) => {
                                            const pct = ((count / selectedEmployeeDetail.totalErrors) * 100).toFixed(1);
                                            const colors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-purple-500', 'bg-blue-500', 'bg-green-500'];
                                            return (
                                                <div key={type} className="flex items-center gap-3">
                                                    <span className="text-sm text-gray-400 w-32 truncate">{type}</span>
                                                    <div className="flex-1 h-6 bg-default-200/50 rounded-full overflow-hidden">
                                                        <div
                                                            className={`h-full ${colors[i % colors.length]} rounded-full flex items-center justify-end px-2`}
                                                            style={{ width: `${Math.max(pct, 5)}%` }}
                                                        >
                                                            <span className="text-xs text-white font-medium">{count}</span>
                                                        </div>
                                                    </div>
                                                    <span className="text-xs text-gray-500 w-12">{pct}%</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Daily Trend Mini Chart */}
                                {Object.keys(selectedEmployeeDetail.dailyBreakdown).length > 0 && (
                                    <div className="bg-default-100/50 rounded-xl p-4">
                                        <h4 className="text-sm font-semibold text-gray-300 mb-3 flex items-center gap-2">
                                            <Calendar className="w-4 h-4 text-blue-400" />
                                            Daily Error Timeline
                                        </h4>
                                        <div className="h-[150px]">
                                            <Bar
                                                data={{
                                                    labels: Object.keys(selectedEmployeeDetail.dailyBreakdown).sort().slice(-14).map(d => format(new Date(d), 'MMM d')),
                                                    datasets: [{
                                                        data: Object.entries(selectedEmployeeDetail.dailyBreakdown).sort((a, b) => a[0].localeCompare(b[0])).slice(-14).map(([, v]) => v),
                                                        backgroundColor: 'rgba(99, 102, 241, 0.7)',
                                                        borderRadius: 4,
                                                    }]
                                                }}
                                                options={{
                                                    responsive: true,
                                                    maintainAspectRatio: false,
                                                    plugins: { legend: { display: false } },
                                                    scales: {
                                                        x: { grid: { display: false }, ticks: { color: '#9ca3af', font: { size: 9 } } },
                                                        y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#9ca3af', stepSize: 1 } }
                                                    }
                                                }}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onEmployeeDetailClose}>Close</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Visual Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Daily Error Trend - Line Chart */}
                <Card className="lg:col-span-2 bg-default-100/50 backdrop-blur-md border border-white/10">
                    <CardHeader className="pb-2">
                        <div className="flex items-center justify-between w-full">
                            <div className="flex items-center gap-2 font-semibold">
                                <TrendingUp className="w-5 h-5 text-blue-400" />
                                Error Trend
                            </div>
                            <span className="text-xs text-default-400">
                                {datePreset === 'all' ? 'Monthly aggregation' :
                                 datePreset === 'quarter' || datePreset === 'last30' || datePreset === 'lastmonth' ? 'Weekly aggregation' :
                                 'Daily'}
                            </span>
                        </div>
                    </CardHeader>
                    <CardBody>
                        <div className="h-[250px]">
                            {(() => {
                                const rawDates = errorMetrics.byDate || {};
                                if (Object.keys(rawDates).length === 0) {
                                    return (
                                        <div className="flex items-center justify-center h-full text-default-400">
                                            No data available for the selected period
                                        </div>
                                    );
                                }

                                // Smart aggregation based on date range
                                const totalDays = Math.ceil((dateRange.end - dateRange.start) / (1000 * 60 * 60 * 24));
                                let labels = [];
                                let values = [];

                                if (totalDays <= 31) {
                                    // Daily - show all days in range, fill 0 for missing
                                    const allDays = [];
                                    for (let d = new Date(dateRange.start); d <= dateRange.end; d.setDate(d.getDate() + 1)) {
                                        allDays.push(format(new Date(d), 'yyyy-MM-dd'));
                                    }
                                    labels = allDays.map(d => format(new Date(d), 'MMM d'));
                                    values = allDays.map(d => rawDates[d]?.count || 0);
                                } else if (totalDays <= 120) {
                                    // Weekly aggregation
                                    const weeklyData = {};
                                    Object.entries(rawDates).forEach(([dateKey, val]) => {
                                        const d = new Date(dateKey);
                                        // Get start of week (Sunday)
                                        const weekStart = new Date(d);
                                        weekStart.setDate(d.getDate() - d.getDay());
                                        const weekKey = format(weekStart, 'yyyy-MM-dd');
                                        if (!weeklyData[weekKey]) weeklyData[weekKey] = 0;
                                        weeklyData[weekKey] += val.count;
                                    });
                                    const sorted = Object.entries(weeklyData).sort((a, b) => a[0].localeCompare(b[0]));
                                    labels = sorted.map(([wk]) => `Wk ${format(new Date(wk), 'MMM d')}`);
                                    values = sorted.map(([, v]) => v);
                                } else {
                                    // Monthly aggregation (quarter, all-time, etc.)
                                    const monthlyData = {};
                                    Object.entries(rawDates).forEach(([dateKey, val]) => {
                                        const monthKey = dateKey.substring(0, 7); // 'yyyy-MM'
                                        if (!monthlyData[monthKey]) monthlyData[monthKey] = 0;
                                        monthlyData[monthKey] += val.count;
                                    });
                                    const sorted = Object.entries(monthlyData).sort((a, b) => a[0].localeCompare(b[0]));
                                    labels = sorted.map(([mk]) => format(new Date(mk + '-01'), 'MMM yyyy'));
                                    values = sorted.map(([, v]) => v);
                                }

                                return (
                                    <Line
                                        data={{
                                            labels,
                                            datasets: [{
                                                label: 'Errors',
                                                data: values,
                                                borderColor: 'rgb(99, 102, 241)',
                                                backgroundColor: 'rgba(99, 102, 241, 0.1)',
                                                fill: true,
                                                tension: 0.4,
                                                pointBackgroundColor: 'rgb(99, 102, 241)',
                                                pointBorderColor: '#fff',
                                                pointRadius: labels.length > 30 ? 2 : 4,
                                                pointHoverRadius: 6,
                                            }]
                                        }}
                                        options={{
                                            responsive: true,
                                            maintainAspectRatio: false,
                                            plugins: {
                                                legend: { display: false },
                                                tooltip: {
                                                    backgroundColor: 'rgba(17, 24, 39, 0.9)',
                                                    titleColor: '#fff',
                                                    bodyColor: '#9ca3af',
                                                    cornerRadius: 8,
                                                }
                                            },
                                            scales: {
                                                x: {
                                                    grid: { color: 'rgba(255,255,255,0.05)' },
                                                    ticks: {
                                                        color: '#9ca3af',
                                                        font: { size: 10 },
                                                        maxTicksLimit: 14,
                                                        maxRotation: labels.length > 20 ? 45 : 0,
                                                    }
                                                },
                                                y: {
                                                    beginAtZero: true,
                                                    grid: { color: 'rgba(255,255,255,0.05)' },
                                                    ticks: { color: '#9ca3af', stepSize: 1 }
                                                }
                                            }
                                        }}
                                    />
                                );
                            })()}
                        </div>
                    </CardBody>
                </Card>

                {/* Error Type Distribution - Doughnut Chart */}
                <Card className="bg-default-100/50 backdrop-blur-md border border-white/10">
                    <CardHeader className="pb-2">
                        <div className="flex items-center gap-2 font-semibold">
                            <PieChart className="w-5 h-5 text-purple-400" />
                            Error Types
                        </div>
                    </CardHeader>
                    <CardBody>
                        <div className="h-[250px] flex items-center justify-center">
                            {errorTypeDistribution.length > 0 ? (
                                <Doughnut
                                    data={{
                                        labels: errorTypeDistribution.slice(0, 6).map(e => e.type),
                                        datasets: [{
                                            data: errorTypeDistribution.slice(0, 6).map(e => e.count),
                                            backgroundColor: [
                                                'rgba(99, 102, 241, 0.8)',
                                                'rgba(234, 88, 12, 0.8)',
                                                'rgba(139, 92, 246, 0.8)',
                                                'rgba(16, 185, 129, 0.8)',
                                                'rgba(236, 72, 153, 0.8)',
                                                'rgba(249, 115, 22, 0.8)',
                                            ],
                                            borderColor: 'rgba(0,0,0,0.2)',
                                            borderWidth: 2,
                                        }]
                                    }}
                                    options={{
                                        responsive: true,
                                        maintainAspectRatio: false,
                                        cutout: '60%',
                                        plugins: {
                                            legend: {
                                                position: 'bottom',
                                                labels: {
                                                    color: '#9ca3af',
                                                    font: { size: 10 },
                                                    padding: 10,
                                                    boxWidth: 12,
                                                }
                                            },
                                            tooltip: {
                                                backgroundColor: 'rgba(17, 24, 39, 0.9)',
                                                titleColor: '#fff',
                                                bodyColor: '#9ca3af',
                                                cornerRadius: 8,
                                            }
                                        }
                                    }}
                                />
                            ) : (
                                <div className="text-gray-500">No error types found</div>
                            )}
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* Top Employees - Compact Grid with Progress Bars */}
            <Card className="bg-default-100/50 backdrop-blur-md border border-white/10">
                <CardHeader className="pb-2">
                    <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-2 font-semibold">
                            <BarChart3 className="w-5 h-5 text-amber-400" />
                            Top 10 Employees by Errors
                        </div>
                        <Chip size="sm" variant="flat" color="warning">{topEmployees.length} employees</Chip>
                    </div>
                </CardHeader>
                <CardBody className="pt-0">
                    {topEmployees.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {topEmployees.slice(0, 10).map((emp, idx) => {
                                const maxErrors = topEmployees[0]?.count || 1;
                                const pct = ((emp.count / maxErrors) * 100).toFixed(0);
                                const totalPct = ((emp.count / errorMetrics.totalErrors) * 100).toFixed(1);
                                const colors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-indigo-500', 'bg-indigo-500'];
                                const barColor = colors[Math.min(idx, 4)];

                                return (
                                    <div
                                        key={emp.id}
                                        className="flex items-center gap-2 p-2 rounded-lg bg-default-100/30 hover:bg-default-200/50 cursor-pointer transition-all"
                                        onClick={() => openEmployeeDetail(emp.id, emp.name)}
                                    >
                                        {/* Rank Badge */}
                                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${idx < 3 ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white' : 'bg-default-200 text-gray-400'}`}>
                                            {idx + 1}
                                        </div>

                                        {/* Avatar */}
                                        <div
                                            className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                                            style={{ backgroundColor: emp.color || "#6366F1" }}
                                        >
                                            {emp.initial || emp.name?.charAt(0) || "?"}
                                        </div>

                                        {/* Name & Progress */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="text-sm font-medium truncate">{emp.name}</span>
                                                <span className="text-xs font-bold text-red-400 ml-2">{emp.count}</span>
                                            </div>
                                            <div className="h-1.5 bg-default-200/50 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full ${barColor} rounded-full transition-all`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </div>

                                        {/* Percentage */}
                                        <span className="text-[10px] text-gray-500 w-10 text-right">{totalPct}%</span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="flex items-center justify-center py-8 text-gray-500">
                            <Award className="w-8 h-8 mr-2 text-green-400" />
                            No errors found - Great job! 🎉
                        </div>
                    )}
                </CardBody>
            </Card>

            {/* Tabs */}
            <Tabs
                selectedKey={activeTab}
                onSelectionChange={setActiveTab}
                color="primary"
                variant="underlined"
                classNames={{
                    tabList: "gap-6",
                    cursor: "bg-primary",
                    tab: "px-0 h-12",
                }}
            >
                <Tab key="overview" title="Overview">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                        {/* Top Employees by Errors */}
                        <Card className="bg-default-100/50 backdrop-blur-md border border-white/10">
                            <CardHeader className="pb-2">
                                <div className="flex items-center justify-between w-full">
                                    <div className="flex items-center gap-2 font-semibold">
                                        <Users className="w-5 h-5 text-amber-400" />
                                        Top Employees by Errors
                                    </div>
                                    <Chip size="sm" variant="flat" color="warning">{topEmployees.length}</Chip>
                                </div>
                            </CardHeader>
                            <CardBody>
                                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                                    {topEmployees.length > 0 ? topEmployees.map((emp, idx) => (
                                        <div
                                            key={emp.id}
                                            className="flex items-center justify-between p-3 rounded-lg bg-default-100/50 hover:bg-default-200/50 transition-colors cursor-pointer"
                                            onClick={() => openEmployeeDetail(emp.id, emp.name)}
                                        >
                                            <div className="flex items-center gap-3">
                                                <span className="text-sm font-bold text-gray-500 w-6">#{idx + 1}</span>
                                                <div
                                                    className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                                                    style={{ backgroundColor: emp.color || "#6366F1" }}
                                                >
                                                    {emp.initial || emp.name?.charAt(0) || "?"}
                                                </div>
                                                <div>
                                                    <span className="font-medium hover:text-amber-400 transition-colors">{emp.name}</span>
                                                    <p className="text-xs text-gray-500">{emp.taskCount} tasks affected</p>
                                                </div>
                                            </div>
                                            <Chip color="danger" variant="flat" size="sm">{emp.count}</Chip>
                                        </div>
                                    )) : (
                                        <div className="text-center py-12">
                                            <Award className="w-12 h-12 text-green-400 mx-auto mb-3" />
                                            <p className="text-gray-400">No errors found in selected period</p>
                                            <p className="text-sm text-gray-500">Great job! 🎉</p>
                                        </div>
                                    )}
                                </div>
                            </CardBody>
                        </Card>

                        {/* Error Types Distribution */}
                        <Card className="bg-default-100/50 backdrop-blur-md border border-white/10">
                            <CardHeader className="pb-2">
                                <div className="flex items-center justify-between w-full">
                                    <div className="flex items-center gap-2 font-semibold">
                                        <PieChart className="w-5 h-5 text-purple-400" />
                                        Error Types
                                    </div>
                                    <Chip size="sm" variant="flat" color="secondary">{errorTypeDistribution.length}</Chip>
                                </div>
                            </CardHeader>
                            <CardBody>
                                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                                    {errorTypeDistribution.length > 0 ? errorTypeDistribution.slice(0, 10).map((err, idx) => (
                                        <div
                                            key={err.type}
                                            className="flex items-center justify-between p-3 rounded-lg bg-default-100/50 hover:bg-default-200/50 transition-colors"
                                        >
                                            <div className="flex items-center gap-3">
                                                <span className="text-sm font-bold text-gray-500 w-6">#{idx + 1}</span>
                                                <div
                                                    className="w-3 h-3 rounded-full"
                                                    style={{ backgroundColor: err.color }}
                                                />
                                                <span className="font-medium">{err.type}</span>
                                            </div>
                                            <Chip
                                                style={{ backgroundColor: err.color + "30", color: err.color }}
                                                variant="flat"
                                                size="sm"
                                            >
                                                {err.count}
                                            </Chip>
                                        </div>
                                    )) : (
                                        <p className="text-center text-gray-500 py-8">No error types found</p>
                                    )}
                                </div>
                            </CardBody>
                        </Card>

                        {/* Top Projects with Errors */}
                        <Card className="bg-default-100/50 backdrop-blur-md border border-white/10">
                            <CardHeader className="pb-2">
                                <div className="flex items-center gap-2 font-semibold">
                                    <FileText className="w-5 h-5 text-blue-400" />
                                    Top Projects by Errors
                                </div>
                            </CardHeader>
                            <CardBody>
                                <div className="space-y-2 max-h-[300px] overflow-y-auto">
                                    {projectDistribution.length > 0 ? projectDistribution.map((proj, idx) => (
                                        <div
                                            key={proj.name}
                                            className="flex items-center justify-between p-3 rounded-lg bg-default-100/50 hover:bg-default-200/50 transition-colors"
                                        >
                                            <div className="flex items-center gap-3">
                                                <span className="text-sm font-bold text-gray-500 w-6">#{idx + 1}</span>
                                                <div>
                                                    <span className="font-medium">{proj.name}</span>
                                                    <p className="text-xs text-gray-500">{proj.clientName}</p>
                                                </div>
                                            </div>
                                            <Chip color="primary" variant="flat" size="sm">{proj.count}</Chip>
                                        </div>
                                    )) : (
                                        <p className="text-center text-gray-500 py-8">No project errors found</p>
                                    )}
                                </div>
                            </CardBody>
                        </Card>

                        {/* Client Distribution */}
                        <Card className="bg-default-100/50 backdrop-blur-md border border-white/10">
                            <CardHeader className="pb-2">
                                <div className="flex items-center gap-2 font-semibold">
                                    <Target className="w-5 h-5 text-cyan-400" />
                                    Errors by Client
                                </div>
                            </CardHeader>
                            <CardBody>
                                <div className="space-y-2 max-h-[300px] overflow-y-auto">
                                    {clientDistribution.length > 0 ? clientDistribution.slice(0, 8).map((client, idx) => (
                                        <div
                                            key={client.id}
                                            className="flex items-center justify-between p-3 rounded-lg bg-default-100/50 hover:bg-default-200/50 transition-colors"
                                        >
                                            <div className="flex items-center gap-3">
                                                <span className="text-sm font-bold text-gray-500 w-6">#{idx + 1}</span>
                                                <div>
                                                    <span className="font-medium">{client.name}</span>
                                                    <p className="text-xs text-gray-500">{client.taskCount} tasks</p>
                                                </div>
                                            </div>
                                            <Chip color="warning" variant="flat" size="sm">{client.count}</Chip>
                                        </div>
                                    )) : (
                                        <p className="text-center text-gray-500 py-8">No client errors found</p>
                                    )}
                                </div>
                            </CardBody>
                        </Card>
                    </div>
                </Tab>

                <Tab key="byEmployee" title="By Employee">
                    <Card className="bg-default-100/50 backdrop-blur-md border border-white/10 mt-4">
                        <CardBody className="p-0">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead className="bg-default-100">
                                        <tr>
                                            <th className="text-left p-4 font-semibold">#</th>
                                            <th className="text-left p-4 font-semibold">Employee</th>
                                            <th className="text-right p-4 font-semibold">Errors</th>
                                            <th className="text-right p-4 font-semibold">Tasks Affected</th>
                                            <th className="text-right p-4 font-semibold">% of Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {Object.entries(errorMetrics.byEmployee)
                                            .sort((a, b) => b[1].count - a[1].count)
                                            .map(([id, data], idx) => (
                                                <tr key={id} className="border-t border-default-100 hover:bg-default-100/50">
                                                    <td className="p-4 text-gray-500">#{idx + 1}</td>
                                                    <td className="p-4">
                                                        <div className="flex items-center gap-3">
                                                            <div
                                                                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                                                                style={{ backgroundColor: data.color || "#6366F1" }}
                                                            >
                                                                {data.initial || data.name?.charAt(0) || "?"}
                                                            </div>
                                                            <span className="font-medium">{data.name}</span>
                                                        </div>
                                                    </td>
                                                    <td className="p-4 text-right">
                                                        <Chip
                                                            color="danger"
                                                            variant="flat"
                                                            size="sm"
                                                            className="cursor-pointer hover:scale-110 hover:shadow-lg transition-all duration-200"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                openErrorDetails(id, data.name, data.color, data.initial);
                                                            }}
                                                        >
                                                            {data.count}
                                                        </Chip>
                                                    </td>
                                                    <td className="p-4 text-right text-gray-400">{data.taskCount}</td>
                                                    <td className="p-4 text-right text-gray-400">
                                                        {errorMetrics.totalErrors > 0
                                                            ? ((data.count / errorMetrics.totalErrors) * 100).toFixed(1)
                                                            : 0}%
                                                    </td>
                                                </tr>
                                            ))}
                                    </tbody>
                                </table>
                                {Object.keys(errorMetrics.byEmployee).length === 0 && (
                                    <p className="text-center text-gray-500 py-8">No employee errors found</p>
                                )}
                            </div>
                        </CardBody>
                    </Card>
                </Tab>

                <Tab key="byClient" title="By Client">
                    <Card className="bg-default-100/50 backdrop-blur-md border border-white/10 mt-4">
                        <CardBody className="p-0">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead className="bg-default-100">
                                        <tr>
                                            <th className="text-left p-4 font-semibold">#</th>
                                            <th className="text-left p-4 font-semibold">Client</th>
                                            <th className="text-right p-4 font-semibold">Errors</th>
                                            <th className="text-right p-4 font-semibold">Tasks Affected</th>
                                            <th className="text-right p-4 font-semibold">% of Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {clientDistribution.map((client, idx) => (
                                            <tr key={client.id} className="border-t border-default-100 hover:bg-default-100/50">
                                                <td className="p-4 text-gray-500">#{idx + 1}</td>
                                                <td className="p-4 font-medium">{client.name}</td>
                                                <td className="p-4 text-right">
                                                    <Chip color="warning" variant="flat" size="sm">{client.count}</Chip>
                                                </td>
                                                <td className="p-4 text-right text-gray-400">{client.taskCount}</td>
                                                <td className="p-4 text-right text-gray-400">
                                                    {errorMetrics.totalErrors > 0
                                                        ? ((client.count / errorMetrics.totalErrors) * 100).toFixed(1)
                                                        : 0}%
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {clientDistribution.length === 0 && (
                                    <p className="text-center text-gray-500 py-8">No client errors found</p>
                                )}
                            </div>
                        </CardBody>
                    </Card>
                </Tab>

                <Tab key="details" title="All Errors">
                    <Card className="bg-default-100/50 backdrop-blur-md border border-white/10 mt-4">
                        <CardHeader className="flex justify-between items-center flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                                <span className="font-semibold">All Errors</span>
                                <Chip size="sm" variant="flat" color="danger">{errorMetrics.errors.length}</Chip>
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="bordered"
                                    size="sm"
                                    startContent={<FileSpreadsheet className="w-4 h-4" />}
                                    isLoading={exportingExcel}
                                    onPress={exportToExcel}
                                >
                                    Export Excel
                                </Button>
                                <Button
                                    className="bg-gradient-to-r from-red-500 to-rose-600 text-white"
                                    size="sm"
                                    startContent={<Download className="w-4 h-4" />}
                                    isLoading={exportingPdf}
                                    onPress={exportToPDF}
                                >
                                    Export PDF
                                </Button>
                            </div>
                        </CardHeader>
                        <CardBody className="p-0">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead className="bg-default-100">
                                        <tr>
                                            <th className="text-left p-4 font-semibold">Error Type</th>
                                            <th className="text-left p-4 font-semibold">Task/Project</th>
                                            <th className="text-left p-4 font-semibold">Employee</th>
                                            <th className="text-left p-4 font-semibold">Client</th>
                                            <th className="text-left p-4 font-semibold" title="Errors count in the period their task ended (delivery date)">Task End Date</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {errorMetrics.errors.slice(0, 50).map((error, idx) => (
                                            <tr key={idx} className="border-t border-default-100 hover:bg-default-100/50">
                                                <td className="p-4">
                                                    <Chip
                                                        style={{
                                                            backgroundColor: (error.errorColor || "#EF4444") + "20",
                                                            color: error.errorColor || "#EF4444"
                                                        }}
                                                        variant="flat"
                                                        size="sm"
                                                    >
                                                        {error.errorTypeId}
                                                    </Chip>
                                                </td>
                                                <td className="p-4">
                                                    <div>
                                                        <span className="font-medium block max-w-[200px] truncate">{error.taskName}</span>
                                                        {error.projectNumber && (
                                                            <span className="text-xs text-gray-500">#{error.projectNumber}</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="p-4">
                                                    <div className="flex items-center gap-2">
                                                        <div
                                                            className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold"
                                                            style={{ backgroundColor: error.employeeColor || "#6366F1" }}
                                                        >
                                                            {error.employeeInitial || error.employeeName?.charAt(0) || "?"}
                                                        </div>
                                                        <span>{error.employeeName}</span>
                                                    </div>
                                                </td>
                                                <td className="p-4">{error.clientName}</td>
                                                <td className="p-4 text-sm text-gray-400">
                                                    {error.date ? format(new Date(error.date), "MMM d, yyyy") : "-"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {errorMetrics.errors.length === 0 && (
                                    <div className="text-center py-12">
                                        <Award className="w-12 h-12 text-green-400 mx-auto mb-3" />
                                        <p className="text-gray-400">No errors found for selected filters</p>
                                    </div>
                                )}
                                {errorMetrics.errors.length > 50 && (
                                    <p className="text-center text-gray-400 py-4 border-t border-default-100">
                                        Showing first 50 of {errorMetrics.errors.length} errors
                                    </p>
                                )}
                            </div>
                        </CardBody>
                    </Card>
                </Tab>
            </Tabs>

            {/* Error Details Popup Modal - Redesigned: theme-aware, wider, richer */}
            <Modal
                isOpen={isErrorDetailOpen}
                onClose={onErrorDetailClose}
                size="5xl"
                backdrop="blur"
                scrollBehavior="inside"
                classNames={{
                    wrapper: "z-[100]",
                    base: "bg-background border border-default-200 shadow-2xl",
                    header: "border-b border-default-200 bg-default-50",
                    body: "py-6 bg-background",
                    footer: "border-t border-default-200 bg-default-50",
                }}
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex gap-3 items-center px-6 py-4">
                                {selectedErrorDetail && (
                                    <div className="flex items-center gap-4 w-full">
                                        {/* Employee Avatar */}
                                        <div
                                            className="w-14 h-14 rounded-2xl flex items-center justify-center text-white text-xl font-bold shadow-lg flex-shrink-0"
                                            style={{ backgroundColor: selectedErrorDetail.employeeColor }}
                                        >
                                            {selectedErrorDetail.employeeInitial}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="text-xl font-bold text-foreground">{selectedErrorDetail.employeeName}</h3>
                                            <p className="text-sm text-default-500">Error Breakdown &amp; Insights</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="text-right">
                                                <p className="text-3xl font-black text-danger">{selectedErrorDetail.totalErrors}</p>
                                                <p className="text-xs text-default-500">{selectedErrorDetail.totalErrors === 1 ? 'Error' : 'Total Errors'}</p>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </ModalHeader>
                            <ModalBody className="px-6">
                                {selectedErrorDetail && (
                                    <div className="space-y-5">
                                        {/* Top Insight Cards */}
                                        <div className="grid grid-cols-3 gap-4">
                                            <div className="rounded-2xl p-4 border border-danger-200 bg-danger-50 dark:bg-danger-500/10 dark:border-danger-500/30">
                                                <p className="text-xs font-semibold text-danger-600 dark:text-danger-400 mb-1 uppercase tracking-wide">Most Common Category</p>
                                                <p className="text-lg font-black text-foreground truncate">{selectedErrorDetail.insights.mostCommonCategory}</p>
                                                <p className="text-xs text-default-500 mt-1">⚠ {selectedErrorDetail.insights.mostCommonCategoryCount} errors</p>
                                            </div>
                                            <div className="rounded-2xl p-4 border border-warning-200 bg-warning-50 dark:bg-warning-500/10 dark:border-warning-500/30">
                                                <p className="text-xs font-semibold text-warning-600 dark:text-warning-400 mb-1 uppercase tracking-wide">Most Common Error</p>
                                                <p className="text-lg font-black text-foreground truncate">{selectedErrorDetail.insights.mostCommonLabel}</p>
                                                <p className="text-xs text-default-500 mt-1">🔁 {selectedErrorDetail.insights.mostCommonLabelCount} occurrences</p>
                                            </div>
                                            <div className="rounded-2xl p-4 border border-secondary-200 bg-secondary-50 dark:bg-secondary-500/10 dark:border-secondary-500/30">
                                                <p className="text-xs font-semibold text-secondary-600 dark:text-secondary-400 mb-1 uppercase tracking-wide">Projects Affected</p>
                                                <p className="text-lg font-black text-foreground">{selectedErrorDetail.insights.projectsAffected}</p>
                                                <p className="text-xs text-default-500 mt-1">📁 Avg {selectedErrorDetail.insights.avgErrorsPerProject} errors/project</p>
                                            </div>
                                        </div>

                                        {/* Category + Error Type side by side */}
                                        <div className="grid grid-cols-2 gap-4">
                                            {/* By Category */}
                                            <div className="rounded-2xl p-4 border border-default-200 bg-default-50 dark:bg-default-100/20">
                                                <h4 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                                                    <Tag className="w-4 h-4 text-indigo-500" />
                                                    By Category
                                                </h4>
                                                <div className="space-y-3">
                                                    {selectedErrorDetail.byCategory.map(([id, cat]) => {
                                                        const pct = Math.round((cat.count / selectedErrorDetail.totalErrors) * 100);
                                                        return (
                                                            <div key={id}>
                                                                <div className="flex items-center justify-between mb-1">
                                                                    <div className="flex items-center gap-2">
                                                                        <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
                                                                        <span className="text-sm font-medium text-foreground truncate max-w-[120px]">{cat.name}</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="text-xs text-default-400">{pct}%</span>
                                                                        <span className="text-sm font-bold text-foreground">{cat.count}</span>
                                                                    </div>
                                                                </div>
                                                                <div className="h-2 bg-default-200 rounded-full overflow-hidden">
                                                                    <div
                                                                        className="h-full rounded-full transition-all duration-700"
                                                                        style={{ width: `${pct}%`, backgroundColor: cat.color }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    {selectedErrorDetail.byCategory.length === 0 && (
                                                        <p className="text-sm text-default-400 text-center py-2">No categories found</p>
                                                    )}
                                                </div>
                                            </div>

                                            {/* By Error Label */}
                                            <div className="rounded-2xl p-4 border border-default-200 bg-default-50 dark:bg-default-100/20">
                                                <h4 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                                                    <AlertTriangle className="w-4 h-4 text-danger" />
                                                    By Error Type
                                                </h4>
                                                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                                                    {selectedErrorDetail.byLabel.map(([label, data]) => {
                                                        const pct = Math.round((data.count / selectedErrorDetail.totalErrors) * 100);
                                                        return (
                                                            <div key={label} className="flex items-center gap-2">
                                                                <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ backgroundColor: data.color }} />
                                                                <span className="text-sm text-foreground flex-1 truncate" title={label}>{label}</span>
                                                                <div className="w-24 h-2 bg-default-200 rounded-full overflow-hidden flex-shrink-0">
                                                                    <div
                                                                        className="h-full rounded-full"
                                                                        style={{ width: `${Math.max(pct, 4)}%`, backgroundColor: data.color }}
                                                                    />
                                                                </div>
                                                                <span className="text-sm font-bold text-foreground w-6 text-right">{data.count}</span>
                                                            </div>
                                                        );
                                                    })}
                                                    {selectedErrorDetail.byLabel.length === 0 && (
                                                        <p className="text-sm text-default-400 text-center py-2">No error types found</p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Projects Affected */}
                                        {selectedErrorDetail.byProject.length > 0 && (
                                            <div className="rounded-2xl p-4 border border-default-200 bg-default-50 dark:bg-default-100/20">
                                                <h4 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                                                    <FileText className="w-4 h-4 text-blue-500" />
                                                    Top Projects Affected
                                                </h4>
                                                <div className="grid grid-cols-5 gap-3">
                                                    {selectedErrorDetail.byProject.map(([proj, data]) => (
                                                        <div key={proj} className="rounded-xl p-3 text-center border border-default-200 bg-background hover:border-danger-300 hover:bg-danger-50 dark:hover:bg-danger-500/10 transition-colors">
                                                            <p className="text-xs text-default-500 truncate mb-1 font-medium" title={proj}>{proj}</p>
                                                            <p className="text-2xl font-black text-danger">{data.count}</p>
                                                            {data.projectNumber && (
                                                                <p className="text-[10px] text-default-400 mt-0.5">#{data.projectNumber}</p>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Recent Errors Timeline */}
                                        {selectedErrorDetail.recentErrors.length > 0 && (
                                            <div className="rounded-2xl p-4 border border-default-200 bg-default-50 dark:bg-default-100/20">
                                                <h4 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                                                    <Clock className="w-4 h-4 text-success-500" />
                                                    Recent Errors
                                                    <span className="ml-auto text-xs font-normal text-default-400">{selectedErrorDetail.recentErrors.length} shown</span>
                                                </h4>
                                                <div className="divide-y divide-default-100 max-h-[180px] overflow-y-auto">
                                                    {selectedErrorDetail.recentErrors.map((err, idx) => (
                                                        <div key={idx} className="flex items-center gap-3 py-2.5">
                                                            <div
                                                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                                                style={{ backgroundColor: err.errorColor || '#EF4444' }}
                                                            />
                                                            <div className="flex-1 min-w-0">
                                                                <p className="text-sm font-semibold text-foreground truncate">
                                                                    {err.errorName || err.errorTypeId || 'Unknown Error'}
                                                                </p>
                                                                <p className="text-xs text-default-400 truncate">
                                                                    {err.projectName}{err.projectNumber && ` (#${err.projectNumber})`}
                                                                </p>
                                                            </div>
                                                            <span className="text-xs font-medium text-default-400 flex-shrink-0 bg-default-100 px-2 py-0.5 rounded-full">
                                                                {err.date ? format(new Date(err.date), 'MMM d') : '-'}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </ModalBody>
                            <ModalFooter className="px-6">
                                <Button variant="flat" onPress={onClose} className="text-foreground">
                                    Close
                                </Button>
                                <Button
                                    className="bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-semibold"
                                    onPress={() => {
                                        if (selectedErrorDetail) {
                                            openEmployeeDetail(selectedErrorDetail.employeeId, selectedErrorDetail.employeeName);
                                            onClose();
                                        }
                                    }}
                                >
                                    View Full Profile
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>
        </div>
    );
}

export default isAuth(ErrorReportsPage, ["admin", "super", "super developer"]);
