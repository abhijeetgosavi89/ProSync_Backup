"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { useSelector } from "react-redux";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useTasks, useCompletedTasks } from "@/app/hooks/useTaskData";
import { GetCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { toast } from "sonner";
import { format, startOfDay, endOfDay, subDays, startOfMonth, endOfMonth, startOfYear } from "date-fns";

// Icons
import {
    Shield,
    Download,
    RefreshCw,
    Calendar,
    TrendingUp,
    Users,
    AlertTriangle,
    FileText,
    Target,
    Clock,
    BarChart3,
    Bot,
    Send,
    Sparkles,
    MessageSquare,
    FileSpreadsheet,
    Mail,
    Timer,
    ChevronRight,
    Zap,
    Brain,
    PieChart,
    Activity,
    Loader2,
    X,
} from "lucide-react";

// Existing Analytics Components
import QualityDashboard from "../taskScheduleV2/components/QualityDashboard";
import EmployeeQualityTab from "./components/EmployeeQualityTab";
import ProjectInsightsDashboard from "../taskScheduleV2/components/ProjectInsightsDashboard";
import ErrorTrendAnalysis from "../taskScheduleV2/components/ErrorTrendAnalysis";

// Widgets
import {
    OrderTypeWidget,
    ErrorFrequencyWidget,
    QualityTrendsWidget,
    ClientWorkloadWidget,
    StatusPipelineWidget,
    EmployeeEfficiencyWidget,
    WeeklyTrendWidget,
    PriorityDistributionWidget,
    OverdueTasksWidget,
} from "../components/widgets";

// Advanced Export Component
import AdvancedExport from "./components/AdvancedExport";
import { errorInRange } from "@/app/utils/errorPeriod";

// Dialog component
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

// ============================================================================
// AI CHATBOT COMPONENT
// ============================================================================
function AIChatbot({ tasks, completedTasks, stats }) {
    const user = useSelector((state) => state.user.user);
    const [messages, setMessages] = useState([
        {
            role: "assistant",
            content: "👋 Hello! I'm your Quality AI Assistant. I can help you with:\n\n• **Analyze quality metrics** - Ask about error rates, performance, trends\n• **Generate reports** - Create PDF/Excel reports on demand\n• **Schedule tasks** - Set up automated report generation\n• **Get insights** - AI-powered recommendations\n\nTry asking: \"Show me error trends for this month\" or \"Generate employee performance report\"",
            timestamp: new Date(),
        }
    ]);
    const [input, setInput] = useState("");
    const [isTyping, setIsTyping] = useState(false);
    const chatEndRef = useRef(null);

    const scrollToBottom = () => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    // AI Response Generator with Gemini API
    const generateAIResponse = async (query) => {
        try {
            // Call Gemini AI API
            const response = await fetch("/api/ai", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    type: "insights",
                    prompt: query,
                    context: {
                        stats,
                        taskCount: stats?.total || 0,
                        completedTasks: stats?.completed || 0,
                        errorCount: stats?.errorCount || 0,
                        totalHours: stats?.totalHours || 0,
                        overdueCount: stats?.overdueCount || 0,
                        completionRate: stats?.completionRate || 0,
                    }
                })
            });

            const data = await response.json();

            if (data.success) {
                return {
                    content: `🤖 **Gemini AI Response**\n\n${data.response}`,
                    type: "ai_response"
                };
            } else {
                throw new Error(data.error || "AI request failed");
            }
        } catch (error) {
            console.error("Gemini AI Error:", error);
            // Fallback to basic response
            const lowerQuery = query.toLowerCase();

            if (lowerQuery.includes("error")) {
                return {
                    content: `📊 **Error Analysis**\n\n• Total Errors: ${stats?.errorCount || 0}\n• Error Rate: ${stats?.total > 0 ? ((stats?.errorCount / stats?.total) * 100).toFixed(1) : 0}%\n\n💡 Review high-error tasks for process improvements.`,
                    type: "analysis"
                };
            }

            if (lowerQuery.includes("hour") || lowerQuery.includes("time")) {
                return {
                    content: `⏱️ **Hours Analysis**\n\n• Total Hours: ${stats?.totalHours || 0}h\n• Active Tasks: ${stats?.active || 0}\n• Completed: ${stats?.completed || 0}`,
                    type: "analysis"
                };
            }

            if (lowerQuery.includes("insight") || lowerQuery.includes("suggest")) {
                const insights = [];
                if (stats?.overdueCount > 0) insights.push(`⚠️ ${stats.overdueCount} overdue tasks`);
                if (stats?.errorCount > 5) insights.push(`📊 High error rate - review QA`);
                if (insights.length === 0) insights.push(`✅ All metrics healthy`);

                return {
                    content: `💡 **Quick Insights**\n\n${insights.join('\n')}`,
                    type: "insights"
                };
            }

            return {
                content: `I can help with:\n• "Show error analysis"\n• "Quality hours breakdown"\n• "Give me insights"\n• "Generate report"\n\nType your question!`,
                type: "help"
            };
        }
    };

    const handleSend = async () => {
        if (!input.trim()) return;

        const userMessage = {
            role: "user",
            content: input,
            timestamp: new Date(),
        };

        setMessages(prev => [...prev, userMessage]);
        setInput("");
        setIsTyping(true);

        // Simulate AI processing time
        await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1000));

        const response = await generateAIResponse(input);

        const aiMessage = {
            role: "assistant",
            content: response.content,
            type: response.type,
            actions: response.actions,
            timestamp: new Date(),
        };

        setMessages(prev => [...prev, aiMessage]);
        setIsTyping(false);
    };

    const handleAction = (action) => {
        switch (action) {
            case "generate_pdf_employee":
                toast.success("Generating Employee Performance Report...", { description: "PDF will download shortly" });
                break;
            case "export_excel_employee":
                toast.success("Exporting to Excel...", { description: "Spreadsheet will download shortly" });
                break;
            case "generate_pdf_quality":
                toast.success("Generating Quality Summary Report...");
                break;
            case "generate_pdf_errors":
                toast.success("Generating Error Analysis Report...");
                break;
            case "schedule_daily":
                toast.success("Daily Digest Configured!", { description: "Reports will be sent at 9:00 AM" });
                break;
            case "schedule_weekly":
                toast.success("Weekly Report Configured!", { description: "Reports will be sent every Monday" });
                break;
            default:
                toast.info("Action: " + action);
        }
    };

    const quickActions = [
        { label: "Error Trends", query: "Show me error trends" },
        { label: "Employee Report", query: "Generate employee performance report" },
        { label: "Get Insights", query: "Give me insights" },
        { label: "Schedule Report", query: "Schedule weekly report" },
    ];

    return (
        <Card className="h-[600px] flex flex-col bg-gradient-to-br from-slate-50 to-white dark:from-slate-900 dark:to-slate-800 border-2 border-indigo-100 dark:border-indigo-900/50">
            <CardHeader className="pb-3 border-b bg-gradient-to-r from-indigo-500/5 to-purple-500/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
                            <Bot className="w-5 h-5" />
                        </div>
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                Quality AI Assistant
                                <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">Online</Badge>
                            </CardTitle>
                            <CardDescription className="text-xs">Powered by AI • Reports • Insights • Automation</CardDescription>
                        </div>
                    </div>
                    <Sparkles className="w-5 h-5 text-indigo-500" />
                </div>
            </CardHeader>

            <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                            <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${msg.role === "user"
                                ? "bg-gradient-to-r from-indigo-500 to-purple-600 text-white"
                                : "bg-white dark:bg-slate-800 border shadow-sm"
                                }`}>
                                <div className="whitespace-pre-wrap text-sm">{msg.content}</div>
                                {msg.actions && (
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {msg.actions.map((action, actionIdx) => (
                                            <Button
                                                key={actionIdx}
                                                size="sm"
                                                variant="outline"
                                                className="text-xs h-7"
                                                onClick={() => handleAction(action.action)}
                                            >
                                                {action.label}
                                            </Button>
                                        ))}
                                    </div>
                                )}
                                <div className="text-[10px] opacity-50 mt-1">
                                    {msg.timestamp.toLocaleTimeString()}
                                </div>
                            </div>
                        </div>
                    ))}
                    {isTyping && (
                        <div className="flex justify-start">
                            <div className="bg-white dark:bg-slate-800 border rounded-2xl px-4 py-3 shadow-sm">
                                <div className="flex space-x-2">
                                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" />
                                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: "0.1s" }} />
                                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: "0.2s" }} />
                                </div>
                            </div>
                        </div>
                    )}
                    <div ref={chatEndRef} />
                </div>

                {/* Quick Actions */}
                <div className="px-4 py-2 border-t bg-slate-50/50 dark:bg-slate-900/50">
                    <div className="flex gap-2 overflow-x-auto pb-1">
                        {quickActions.map((qa, idx) => (
                            <Button
                                key={idx}
                                size="sm"
                                variant="ghost"
                                className="text-xs whitespace-nowrap h-7 bg-white dark:bg-slate-800 border"
                                onClick={() => setInput(qa.query)}
                            >
                                {qa.label}
                            </Button>
                        ))}
                    </div>
                </div>

                {/* Input */}
                <div className="p-4 border-t bg-white dark:bg-slate-900">
                    <div className="flex gap-2">
                        <Input
                            placeholder="Ask about quality metrics, generate reports..."
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyPress={(e) => e.key === "Enter" && handleSend()}
                            className="flex-1"
                        />
                        <Button onClick={handleSend} className="bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700">
                            <Send className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

// ============================================================================
// QUALITY HOURS TAB
// ============================================================================
function QualityHoursTab({ tasks, completedTasks }) {
    const hoursData = useMemo(() => {
        const byClient = {};
        const byTaskType = {};
        const byEmployee = {};
        let totalHours = 0;

        const processTasks = (taskList) => {
            taskList.forEach(task => {
                const client = task.project?.clientName || task.project?.client?.clientName || task.department?.name || "Unknown Client";
                const taskType = task.taskType || "General";

                task.employee?.forEach(emp => {
                    const empName = emp.name || emp.userName || "Unknown";
                    emp.workLogs?.forEach(log => {
                        const qcHours = parseFloat(log.qcHours) || 0;
                        totalHours += qcHours;
                        byClient[client] = (byClient[client] || 0) + qcHours;
                        byTaskType[taskType] = (byTaskType[taskType] || 0) + qcHours;
                        byEmployee[empName] = (byEmployee[empName] || 0) + qcHours;
                    });
                });
            });
        };

        processTasks(tasks);
        processTasks(completedTasks);

        return {
            byClient: Object.entries(byClient).sort((a, b) => b[1] - a[1]).slice(0, 10),
            byTaskType: Object.entries(byTaskType).sort((a, b) => b[1] - a[1]).slice(0, 10),
            byEmployee: Object.entries(byEmployee).sort((a, b) => b[1] - a[1]).slice(0, 10),
            totalHours: totalHours.toFixed(1),
        };
    }, [tasks, completedTasks]);

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase">Total QC Hours</p>
                                <p className="text-2xl font-bold text-blue-700 dark:text-blue-300">{hoursData.totalHours}</p>
                            </div>
                            <Clock className="w-8 h-8 text-blue-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-green-600 dark:text-green-400 uppercase">Top Client</p>
                                <p className="text-lg font-bold text-green-700 dark:text-green-300 truncate" title={hoursData.byClient[0]?.[0]}>
                                    {hoursData.byClient[0]?.[0] || "N/A"}
                                </p>
                            </div>
                            <Users className="w-8 h-8 text-green-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-purple-600 dark:text-purple-400 uppercase">Top Task Type</p>
                                <p className="text-lg font-bold text-purple-700 dark:text-purple-300 truncate">
                                    {hoursData.byTaskType[0]?.[0] || "N/A"}
                                </p>
                            </div>
                            <FileText className="w-8 h-8 text-purple-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-orange-600 dark:text-orange-400 uppercase">Top Performer</p>
                                <p className="text-lg font-bold text-orange-700 dark:text-orange-300 truncate">
                                    {hoursData.byEmployee[0]?.[0] || "N/A"}
                                </p>
                            </div>
                            <Target className="w-8 h-8 text-orange-500/30" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Detailed Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* By Client */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Users className="w-4 h-4 text-blue-500" />
                            Hours by Client
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {hoursData.byClient.map(([client, hours], idx) => (
                                <div key={client} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}</span>
                                        <span className="text-sm font-medium truncate max-w-[150px]">{client}</span>
                                    </div>
                                    <Badge variant="secondary">{hours.toFixed(1)}h</Badge>
                                </div>
                            ))}
                            {hoursData.byClient.length === 0 && (
                                <p className="text-sm text-gray-500 text-center py-4">No data available</p>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* By Task Type */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <FileText className="w-4 h-4 text-purple-500" />
                            Hours by Task Type
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {hoursData.byTaskType.map(([type, hours], idx) => (
                                <div key={type} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}</span>
                                        <span className="text-sm font-medium truncate max-w-[150px]">{type}</span>
                                    </div>
                                    <Badge variant="secondary">{hours.toFixed(1)}h</Badge>
                                </div>
                            ))}
                            {hoursData.byTaskType.length === 0 && (
                                <p className="text-sm text-gray-500 text-center py-4">No data available</p>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* By Employee */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Target className="w-4 h-4 text-orange-500" />
                            Hours by Employee
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {hoursData.byEmployee.map(([emp, hours], idx) => (
                                <div key={emp} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}</span>
                                        <span className="text-sm font-medium truncate max-w-[150px]">{emp}</span>
                                    </div>
                                    <Badge variant="secondary">{hours.toFixed(1)}h</Badge>
                                </div>
                            ))}
                            {hoursData.byEmployee.length === 0 && (
                                <p className="text-sm text-gray-500 text-center py-4">No data available</p>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

// ============================================================================
// ERROR METRICS TAB
// ============================================================================
function ErrorMetricsTab({ tasks, completedTasks }) {
    const errorData = useMemo(() => {
        const byEmployee = {};
        const byClient = {};
        const byTaskType = {};
        let totalErrors = 0;

        const processTasks = (taskList) => {
            taskList.forEach(task => {
                const client = task.project?.clientName || task.project?.client?.clientName || task.department?.name || "Unknown Client";
                const taskType = task.taskType || "General";

                task.employee?.forEach(emp => {
                    const empName = emp.name || emp.userName || "Unknown";
                    const errors = emp.employeeErrors?.length || 0;
                    totalErrors += errors;

                    byEmployee[empName] = (byEmployee[empName] || 0) + errors;
                    byClient[client] = (byClient[client] || 0) + errors;
                    byTaskType[taskType] = (byTaskType[taskType] || 0) + errors;
                });
            });
        };

        processTasks(tasks);
        processTasks(completedTasks);

        return {
            byEmployee: Object.entries(byEmployee).sort((a, b) => b[1] - a[1]).slice(0, 10),
            byClient: Object.entries(byClient).sort((a, b) => b[1] - a[1]).slice(0, 10),
            byTaskType: Object.entries(byTaskType).sort((a, b) => b[1] - a[1]).slice(0, 10),
            totalErrors,
            taskCount: tasks.length + completedTasks.length,
        };
    }, [tasks, completedTasks]);

    const errorRate = errorData.taskCount > 0 ? ((errorData.totalErrors / errorData.taskCount) * 100).toFixed(1) : 0;

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className={`bg-gradient-to-br ${errorData.totalErrors > 0 ? "from-red-50 to-rose-50 dark:from-red-950/30 dark:to-rose-950/30" : "from-green-50 to-emerald-50 dark:from-green-950/30"}`}>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-xs font-medium uppercase ${errorData.totalErrors > 0 ? "text-red-600 dark:text-red-400" : "text-green-600"}`}>Total Errors</p>
                                <p className={`text-2xl font-bold ${errorData.totalErrors > 0 ? "text-red-700 dark:text-red-300" : "text-green-700"}`}>{errorData.totalErrors}</p>
                            </div>
                            <AlertTriangle className={`w-8 h-8 ${errorData.totalErrors > 0 ? "text-red-500/30" : "text-green-500/30"}`} />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase">Error Rate</p>
                                <p className="text-2xl font-bold text-amber-700 dark:text-amber-300">{errorRate}%</p>
                            </div>
                            <PieChart className="w-8 h-8 text-amber-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase">Tasks Analyzed</p>
                                <p className="text-2xl font-bold text-blue-700 dark:text-blue-300">{errorData.taskCount}</p>
                            </div>
                            <Activity className="w-8 h-8 text-blue-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-purple-600 dark:text-purple-400 uppercase">Avg Errors/Task</p>
                                <p className="text-2xl font-bold text-purple-700 dark:text-purple-300">
                                    {errorData.taskCount > 0 ? (errorData.totalErrors / errorData.taskCount).toFixed(2) : 0}
                                </p>
                            </div>
                            <TrendingUp className="w-8 h-8 text-purple-500/30" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Error Breakdown Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* By Employee */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Users className="w-4 h-4 text-red-500" />
                            Errors by Employee
                        </CardTitle>
                        <CardDescription>Employees with most errors</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {errorData.byEmployee.map(([emp, errors], idx) => (
                                <div key={emp} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}</span>
                                        <span className="text-sm font-medium truncate max-w-[150px]">{emp}</span>
                                    </div>
                                    <Badge variant={errors > 5 ? "destructive" : "secondary"}>{errors}</Badge>
                                </div>
                            ))}
                            {errorData.byEmployee.length === 0 && (
                                <p className="text-sm text-green-600 text-center py-4">✅ No errors found!</p>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* By Client */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-amber-500" />
                            Errors by Client
                        </CardTitle>
                        <CardDescription>Clients with most errors</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {errorData.byClient.map(([client, errors], idx) => (
                                <div key={client} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}</span>
                                        <span className="text-sm font-medium truncate max-w-[150px]">{client}</span>
                                    </div>
                                    <Badge variant={errors > 5 ? "destructive" : "secondary"}>{errors}</Badge>
                                </div>
                            ))}
                            {errorData.byClient.length === 0 && (
                                <p className="text-sm text-green-600 text-center py-4">✅ No errors found!</p>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* By Task Type */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <FileText className="w-4 h-4 text-purple-500" />
                            Errors by Task Type
                        </CardTitle>
                        <CardDescription>Task types with most errors</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {errorData.byTaskType.map(([type, errors], idx) => (
                                <div key={type} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}</span>
                                        <span className="text-sm font-medium truncate max-w-[150px]">{type}</span>
                                    </div>
                                    <Badge variant={errors > 5 ? "destructive" : "secondary"}>{errors}</Badge>
                                </div>
                            ))}
                            {errorData.byTaskType.length === 0 && (
                                <p className="text-sm text-green-600 text-center py-4">✅ No errors found!</p>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

// ============================================================================
// QUALITY ROLES TAB
// ============================================================================
function QualityRolesTab({ tasks, completedTasks }) {
    const [searchQuery, setSearchQuery] = useState("");

    const rolesData = useMemo(() => {
        const employeeRoles = {};
        const roleTotals = {}; // roleName -> { tasks: 0, hours: 0 }
        let overallActiveEmployees = 0;

        const processTasks = (taskList) => {
            taskList.forEach(task => {
                task.employee?.forEach(emp => {
                    const empId = emp._id || emp.username || emp.name;
                    if (!empId) return;

                    // Calculate total logged hours on this task
                    let taskHours = 0;
                    emp.workLogs?.forEach(log => {
                        taskHours += (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);
                    });

                    // Skip tasks with 0 hours logged/assigned
                    if (taskHours === 0) return;

                    const role = emp.workType || "Designer";

                    // Initialize employee stats if not exists
                    if (!employeeRoles[empId]) {
                        employeeRoles[empId] = {
                            _id: emp._id,
                            name: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.username || "Unknown",
                            initial: emp.initial || "?",
                            color: emp.color || "#6366f1",
                            totalTasks: 0,
                            totalHours: 0,
                            roles: {}
                        };
                    }

                    // Initialize role stats for employee
                    if (!employeeRoles[empId].roles[role]) {
                        employeeRoles[empId].roles[role] = { count: 0, hours: 0 };
                    }

                    employeeRoles[empId].roles[role].count++;
                    employeeRoles[empId].roles[role].hours += taskHours;
                    employeeRoles[empId].totalTasks++;
                    employeeRoles[empId].totalHours += taskHours;

                    // Aggregate for role totals
                    if (!roleTotals[role]) {
                        roleTotals[role] = { tasks: 0, hours: 0 };
                    }
                    roleTotals[role].tasks++;
                    roleTotals[role].hours += taskHours;
                });
            });
        };

        processTasks(tasks);
        processTasks(completedTasks);

        const employeeList = Object.values(employeeRoles);
        overallActiveEmployees = employeeList.length;

        // Find top roles
        let topRoleByTasks = "N/A";
        let maxRoleTasks = 0;
        let topRoleByHours = "N/A";
        let maxRoleHours = 0;

        Object.entries(roleTotals).forEach(([role, data]) => {
            if (data.tasks > maxRoleTasks) {
                maxRoleTasks = data.tasks;
                topRoleByTasks = role;
            }
            if (data.hours > maxRoleHours) {
                maxRoleHours = data.hours;
                topRoleByHours = role;
            }
        });

        // Find top employee
        let topEmp = null;
        let maxEmpTasks = 0;
        employeeList.forEach(emp => {
            if (emp.totalTasks > maxEmpTasks) {
                maxEmpTasks = emp.totalTasks;
                topEmp = emp;
            }
        });

        return {
            employees: employeeList.sort((a, b) => b.totalTasks - a.totalTasks || b.totalHours - a.totalHours),
            activeCount: overallActiveEmployees,
            topRoleByTasks,
            topRoleByHours,
            topEmp: topEmp ? topEmp.name : "N/A",
        };
    }, [tasks, completedTasks]);

    // Filter employees based on search query
    const filteredEmployees = useMemo(() => {
        if (!searchQuery.trim()) return rolesData.employees;
        const q = searchQuery.toLowerCase();
        return rolesData.employees.filter(emp => 
            emp.name.toLowerCase().includes(q)
        );
    }, [rolesData.employees, searchQuery]);

    const getRoleBadgeStyle = (role) => {
        const lower = role.toLowerCase();
        if (lower.includes("qc")) {
            return "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 border-purple-200 dark:border-purple-800";
        }
        if (lower.includes("leader")) {
            return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800";
        }
        if (lower.includes("buddy")) {
            return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800";
        }
        if (lower.includes("designer")) {
            return "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800";
        }
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-800";
    };

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/30 dark:to-blue-950/30 border-indigo-200 dark:border-indigo-800/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Active Employees</p>
                                <p className="text-2xl font-bold text-indigo-700 dark:text-indigo-300">{rolesData.activeCount}</p>
                            </div>
                            <Users className="w-8 h-8 text-indigo-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30 border-green-200 dark:border-green-800/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-green-600 dark:text-green-400 uppercase tracking-wider">Top Role (Tasks)</p>
                                <p className="text-lg font-bold text-green-700 dark:text-green-300 truncate max-w-[180px]">
                                    {rolesData.topRoleByTasks}
                                </p>
                            </div>
                            <Target className="w-8 h-8 text-green-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30 border-purple-200 dark:border-purple-800/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-purple-600 dark:text-purple-400 uppercase tracking-wider">Top Role (Hours)</p>
                                <p className="text-lg font-bold text-purple-700 dark:text-purple-300 truncate max-w-[180px]">
                                    {rolesData.topRoleByHours}
                                </p>
                            </div>
                            <Clock className="w-8 h-8 text-purple-500/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase tracking-wider">Most Tasks Done</p>
                                <p className="text-lg font-bold text-amber-700 dark:text-amber-300 truncate max-w-[180px]">
                                    {rolesData.topEmp}
                                </p>
                            </div>
                            <Zap className="w-8 h-8 text-amber-500/30" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Filter Toolbar */}
            <div className="flex items-center gap-3">
                <div className="relative flex-1 max-w-md">
                    <Input
                        placeholder="Search employees..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-white dark:bg-slate-900 border-indigo-150 dark:border-slate-800 pl-9"
                    />
                    <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
            </div>

            {/* Main Cards List */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredEmployees.map((emp) => (
                    <Card key={emp._id || emp.name} className="hover:shadow-md transition-all border-t-4" style={{ borderTopColor: emp.color }}>
                        <CardHeader className="pb-2">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold" style={{ backgroundColor: emp.color }}>
                                    {emp.initial}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="text-sm font-semibold text-foreground truncate">{emp.name}</h4>
                                    <div className="flex gap-4 text-xs text-muted-foreground mt-0.5">
                                        <span>Tasks: <strong className="text-foreground">{emp.totalTasks}</strong></span>
                                        <span>Hours: <strong className="text-foreground">{emp.totalHours.toFixed(1)}h</strong></span>
                                    </div>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-2">
                            <div className="space-y-2">
                                <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wide mb-1">Roles Summary</div>
                                <div className="grid grid-cols-1 gap-1.5">
                                    {Object.entries(emp.roles).map(([role, data]) => (
                                        <div key={role} className={`flex items-center justify-between p-1.5 rounded border text-xs ${getRoleBadgeStyle(role)}`}>
                                            <span className="font-semibold truncate max-w-[150px]">{role}</span>
                                            <div className="flex items-center gap-1.5 font-medium">
                                                <Badge variant="secondary" className="px-1.5 py-0 text-[10px] bg-slate-200/50 dark:bg-slate-850">
                                                    {data.count} {data.count === 1 ? 'task' : 'tasks'}
                                                </Badge>
                                                <Badge variant="outline" className="px-1.5 py-0 text-[10px] border-current">
                                                    {data.hours.toFixed(1)}h
                                                </Badge>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}
                {filteredEmployees.length === 0 && (
                    <div className="col-span-full py-12 text-center bg-secondary/10 rounded-xl border border-dashed">
                        <Users className="w-12 h-12 text-slate-400 mx-auto mb-2 opacity-50" />
                        <p className="text-sm text-muted-foreground">No employees matching search criteria</p>
                    </div>
                )}
            </div>
        </div>
    );
}

// ============================================================================
// MAIN QUALITY PAGE
// ============================================================================
function QualityPage() {
    const user = useSelector((state) => state.user.user);
    const [dateRange, setDateRange] = useState("30");
    const [customStartDate, setCustomStartDate] = useState(format(startOfMonth(new Date()), "yyyy-MM-dd"));
    const [customEndDate, setCustomEndDate] = useState(format(endOfDay(new Date()), "yyyy-MM-dd"));

    const [activeTab, setActiveTab] = useState("overview");
    const [showExportModal, setShowExportModal] = useState(false);

    const [tasksData, setTasksData] = useState([]);
    const [completedTasksData, setCompletedTasksData] = useState([]);
    const [loading, setLoading] = useState(true);

    // Calculate Start/End Date objects based on dateRange dropdown
    const filterDateInfo = useMemo(() => {
        const now = new Date();
        if (dateRange === "custom") {
            return {
                start: startOfDay(new Date(customStartDate)),
                end: endOfDay(new Date(customEndDate))
            };
        }

        const days = parseInt(dateRange, 10);
        return {
            start: subDays(now, days),
            end: now
        };
    }, [dateRange, customStartDate, customEndDate]);

    // Fetch data - FIXED: Paginate through ALL tasks to capture accurate quality data
    const fetchAllTasks = async () => {
        if (!user?.token) return;
        try {
            setLoading(true);

            // Fetch ALL pages for a given endpoint
            const fetchPaginated = async (endpoint) => {
                const results = [];
                let page = 1;
                const limit = 500;
                let hasMore = true;

                while (hasMore) {
                    const res = await GetCall(endpoint, { page, limit }, user.token);
                    if (res?.status !== 200 || !res?.data?.tasks) break;

                    const tasksArr = res.data.tasks;
                    const flat = Array.isArray(tasksArr) && tasksArr.length > 0 && tasksArr[0].tasks !== undefined
                        ? tasksArr.flatMap(d => d.tasks || [])
                        : (Array.isArray(tasksArr) ? tasksArr : []);
                    
                    results.push(...flat);

                    const totalCount = res.data.totalCount || res.data.noOfRecord || 0;
                    hasMore = res.data.hasMore === true || (results.length < totalCount && flat.length > 0);
                    page++;

                    if (page > 50) break; // Infinite loop safety
                }
                return results;
            };

            const [allActive, allCompleted] = await Promise.all([
                fetchPaginated("task/all"),
                fetchPaginated("completed-live-task")
            ]);

            setTasksData(allActive);
            setCompletedTasksData(allCompleted);
            console.log(`📊 [Quality Hub] Fetched ${allActive.length} active and ${allCompleted.length} completed tasks.`);
        } catch (error) {
            console.error("Error fetching tasks for Quality Hub:", error);
            toast.error("Failed to sync latest quality metrics");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAllTasks();
    }, [user?.token]);

    const refetch = fetchAllTasks;

    // Helper to extract flat list of tasks from mixed API structures
    const extractTasks = (data) => {
        if (!data) return [];
        return Array.isArray(data) ? data : [];
    };

    // Errors follow ONE rule everywhere (utils/errorPeriod): an error counts in the period its task ended —
    // delivery date, else completion date, else the date it was marked. Each task carries only those errors,
    // so every tab (header, Errors, Dashboard, Projects, Trends, Export, AI) counts the same errors.
    const hasErrorInRange = (task) => (task.employee || []).some((e) =>
        (e?.employeeErrors || []).some((x) => errorInRange(task, x, filterDateInfo.start, filterDateInfo.end)));
    const scopeErrors = (task) => ({
        ...task,
        employee: (task.employee || []).map((e) => (e?.employeeErrors?.length
            ? { ...e, employeeErrors: e.employeeErrors.filter((x) => errorInRange(task, x, filterDateInfo.start, filterDateInfo.end)) }
            : e)),
    });

    // Process tasks
    const allTasks = useMemo(() => {
        const rawTasks = extractTasks(tasksData);
        const isRestricted = user?.userRole?.toLowerCase() === "admin";
        const assignedClients = user?.assignedClients || [];

        return rawTasks.filter(task => {
            // 1. Date Filter (assigned in the range, or holds an error that belongs to the range)
            const taskDate = new Date(task.assignedDate || task.createdAt);
            const inDateRange = (taskDate >= filterDateInfo.start && taskDate <= filterDateInfo.end) || hasErrorInRange(task);
            if (!inDateRange) return false;

            // 2. Client Filter for restricted admins
            if (isRestricted) {
                const taskClient = task.project?.clientName || task.project?.client?.clientName || task.department?.name;
                return assignedClients.some(ac => ac?.toLowerCase() === taskClient?.toLowerCase());
            }

            return true;
        }).map(scopeErrors);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tasksData, filterDateInfo, user]);

    // Completed tasks belong to the period they ENDED in (delivery date, else completion date) — the same rule as errors.
    const completedTasks = useMemo(() => {
        const rawTasks = extractTasks(completedTasksData);
        return rawTasks.filter(task => {
            const taskDate = new Date(task.taskDeliveryDate || task.completedAt || task.assignedDate || task.createdAt);
            return (taskDate >= filterDateInfo.start && taskDate <= filterDateInfo.end) || hasErrorInRange(task);
        }).map(scopeErrors);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [completedTasksData, filterDateInfo]);

    // Calculate summary stats
    const stats = useMemo(() => {
        const active = allTasks.length;
        const completed = completedTasks.length;
        const total = active + completed;

        let totalHours = 0;
        let errorCount = 0;
        let overdueCount = 0;
        const now = new Date();

        [...allTasks, ...completedTasks].forEach((task) => {
            task.employee?.forEach((emp) => {
                emp.workLogs?.forEach((log) => {
                    totalHours += parseFloat(log.qcHours) || 0;
                });
                errorCount += emp.employeeErrors?.length || 0;
            });
            if (task.dueDate && new Date(task.dueDate) < now && task.draftingStatus !== "Completed") {
                overdueCount++;
            }
        });

        return {
            active,
            completed,
            total,
            totalHours: totalHours.toFixed(1),
            errorCount,
            overdueCount,
            completionRate: total > 0 ? ((completed / total) * 100).toFixed(1) : 0,
        };
    }, [allTasks, completedTasks]);

    return (
        <div className="p-4 lg:p-6 space-y-6 max-w-[1800px] mx-auto">
            {/* Page Header */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 dark:from-indigo-900/20 dark:via-purple-900/20 dark:to-pink-900/20 p-6 rounded-2xl border">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
                        <Shield className="w-8 h-8" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                            Quality Hub
                            <Badge className="bg-gradient-to-r from-indigo-500 to-purple-600 text-white">
                                <Sparkles className="w-3 h-3 mr-1" />
                                AI Powered
                            </Badge>
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Quality metrics, insights, reports & AI assistant
                        </p>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                    <Select value={dateRange} onValueChange={setDateRange} className="min-w-[140px]">
                        <SelectTrigger className="w-[140px] bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800">
                            <Calendar className="w-4 h-4 mr-2 text-indigo-500" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="7">Last 7 Days</SelectItem>
                            <SelectItem value="30">Last 30 Days</SelectItem>
                            <SelectItem value="60">Last 60 Days</SelectItem>
                            <SelectItem value="90">Last 90 Days</SelectItem>
                            <SelectItem value="365">Last Year</SelectItem>
                            <SelectItem value="custom">Custom Range</SelectItem>
                        </SelectContent>
                    </Select>

                    {/* Custom Date Pickers */}
                    {dateRange === "custom" && (
                        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1 rounded-md border border-indigo-200 dark:border-indigo-800">
                            <input
                                type="date"
                                value={customStartDate}
                                onChange={(e) => setCustomStartDate(e.target.value)}
                                className="bg-transparent text-sm px-2 outline-none dark:text-white"
                            />
                            <span className="text-gray-400 text-sm">to</span>
                            <input
                                type="date"
                                value={customEndDate}
                                onChange={(e) => setCustomEndDate(e.target.value)}
                                className="bg-transparent text-sm px-2 outline-none dark:text-white"
                            />
                        </div>
                    )}
                </div>

                <Button variant="outline" onClick={() => refetch()}>
                    <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </Button>

                <Button variant="outline" onClick={() => setShowExportModal(true)}>
                    <Download className="w-4 h-4 mr-2" />
                    Export
                </Button>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase">Active</p>
                                <p className="text-2xl font-bold text-blue-700 dark:text-blue-300">{stats.active}</p>
                            </div>
                            <FileText className="w-8 h-8 text-blue-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30 border-green-200 dark:border-green-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-green-600 dark:text-green-400 uppercase">Completed</p>
                                <p className="text-2xl font-bold text-green-700 dark:text-green-300">{stats.completed}</p>
                            </div>
                            <Target className="w-8 h-8 text-green-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30 border-purple-200 dark:border-purple-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-purple-600 dark:text-purple-400 uppercase">QC Hours</p>
                                <p className="text-2xl font-bold text-purple-700 dark:text-purple-300">{stats.totalHours}</p>
                            </div>
                            <Clock className="w-8 h-8 text-purple-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase">Rate</p>
                                <p className="text-2xl font-bold text-amber-700 dark:text-amber-300">{stats.completionRate}%</p>
                            </div>
                            <TrendingUp className="w-8 h-8 text-amber-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className={`bg-gradient-to-br ${stats.overdueCount > 0 ? "from-red-50 to-rose-50 dark:from-red-950/30 border-red-200 dark:border-red-800" : "from-gray-50 border-gray-200 dark:border-gray-800"}`}>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-xs font-medium uppercase ${stats.overdueCount > 0 ? "text-red-600 dark:text-red-400" : "text-gray-600"}`}>Overdue</p>
                                <p className={`text-2xl font-bold ${stats.overdueCount > 0 ? "text-red-700 dark:text-red-300" : "text-gray-700"}`}>{stats.overdueCount}</p>
                            </div>
                            <AlertTriangle className={`w-8 h-8 ${stats.overdueCount > 0 ? "text-red-500/30" : "text-gray-500/30"}`} />
                        </div>
                    </CardContent>
                </Card>

                <Card className={`bg-gradient-to-br ${stats.errorCount > 0 ? "from-rose-50 to-pink-50 dark:from-rose-950/30 border-rose-200 dark:border-rose-800" : "from-green-50 dark:from-green-950/30 border-green-200"}`}>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-xs font-medium uppercase ${stats.errorCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-green-600"}`}>Errors</p>
                                <p className={`text-2xl font-bold ${stats.errorCount > 0 ? "text-rose-700 dark:text-rose-300" : "text-green-700"}`}>{stats.errorCount}</p>
                            </div>
                            <Shield className={`w-8 h-8 ${stats.errorCount > 0 ? "text-rose-500/30" : "text-green-500/30"}`} />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Main Content - Tabs + AI Chatbot */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Tabs Section */}
                <div className="xl:col-span-2">
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                        <TabsList className="grid w-full grid-cols-4 md:grid-cols-8 lg:w-auto lg:inline-grid gap-1 h-auto p-1">
                            <TabsTrigger value="overview" className="gap-1.5 text-xs">
                                <BarChart3 className="w-3.5 h-3.5" />
                                Overview
                            </TabsTrigger>
                            <TabsTrigger value="hours" className="gap-1.5 text-xs">
                                <Clock className="w-3.5 h-3.5" />
                                QC Hours
                            </TabsTrigger>
                            <TabsTrigger value="errors" className="gap-1.5 text-xs">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Errors
                            </TabsTrigger>
                            <TabsTrigger value="roles" className="gap-1.5 text-xs">
                                <Users className="w-3.5 h-3.5" />
                                Task & Roles
                            </TabsTrigger>
                            <TabsTrigger value="employees" className="gap-1.5 text-xs">
                                <Users className="w-3.5 h-3.5" />
                                Employees
                            </TabsTrigger>
                            <TabsTrigger value="projects" className="gap-1.5 text-xs">
                                <FileText className="w-3.5 h-3.5" />
                                Projects
                            </TabsTrigger>
                            <TabsTrigger value="trends" className="gap-1.5 text-xs">
                                <TrendingUp className="w-3.5 h-3.5" />
                                Trends
                            </TabsTrigger>
                            <TabsTrigger value="reports" className="gap-1.5 text-xs">
                                <Download className="w-3.5 h-3.5" />
                                Export
                            </TabsTrigger>
                        </TabsList>

                        {/* Overview Tab */}
                        <TabsContent value="overview" className="space-y-6 mt-6">
                            {loading ? (
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    {[1, 2, 3, 4].map((i) => (
                                        <Skeleton key={i} className="h-[300px] rounded-lg" />
                                    ))}
                                </div>
                            ) : (
                                <QualityDashboard tasks={allTasks} completedTasks={completedTasks} />
                            )}
                        </TabsContent>

                        {/* Hours Tab */}
                        <TabsContent value="hours" className="mt-6">
                            <QualityHoursTab tasks={allTasks} completedTasks={completedTasks} />
                        </TabsContent>

                        {/* Errors Tab */}
                        <TabsContent value="errors" className="mt-6">
                            <ErrorMetricsTab tasks={allTasks} completedTasks={completedTasks} />
                        </TabsContent>

                        {/* Task & Roles Tab */}
                        <TabsContent value="roles" className="mt-6">
                            <QualityRolesTab tasks={allTasks} completedTasks={completedTasks} />
                        </TabsContent>


                        {/* Employees Tab — server stats (work logged in the range); select + export / compare */}
                        <TabsContent value="employees" className="mt-6">
                            <EmployeeQualityTab from={format(filterDateInfo.start, "yyyy-MM-dd")} to={format(filterDateInfo.end, "yyyy-MM-dd")} />
                        </TabsContent>

                        {/* Projects Tab */}
                        <TabsContent value="projects" className="mt-6">
                            <ProjectInsightsDashboard tasks={allTasks} completedTasks={completedTasks} />
                        </TabsContent>

                        {/* Error Trends Tab */}
                        <TabsContent value="trends" className="mt-6">
                            <ErrorTrendAnalysis tasks={allTasks} completedTasks={completedTasks} />
                        </TabsContent>

                        {/* Reports/Export Tab */}
                        <TabsContent value="reports" className="mt-6">
                            <AdvancedExport
                                tasks={allTasks}
                                completedTasks={completedTasks}
                                stats={stats}
                                onClose={() => { }}
                            />
                        </TabsContent>
                    </Tabs>
                </div>

                {/* AI Chatbot */}
                <div className="xl:col-span-1">
                    <AIChatbot tasks={allTasks} completedTasks={completedTasks} stats={stats} />
                </div>
            </div>

            {/* Export Modal */}
            <Dialog open={showExportModal} onOpenChange={setShowExportModal}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Download className="w-5 h-5 text-indigo-500" />
                            Export Quality Reports
                        </DialogTitle>
                    </DialogHeader>
                    <AdvancedExport
                        tasks={allTasks}
                        completedTasks={completedTasks}
                        stats={stats}
                        onClose={() => setShowExportModal(false)}
                    />
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default isAuth(QualityPage, ["admin", "super", "super developer"]);
