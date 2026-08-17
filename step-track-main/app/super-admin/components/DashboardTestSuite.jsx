"use client";

import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall, DeleteCall } from "@/app/assets/apicall";
import {
    Card,
    CardBody,
    CardHeader,
    Button,
    Progress,
    Chip,
    Divider,
    Accordion,
    AccordionItem,
    Textarea,
} from "@heroui/react";
import {
    CheckCircle,
    XCircle,
    AlertCircle,
    Play,
    RefreshCw,
    Database,
    BarChart3,
    Users,
    Clock,
    FileText,
    Zap,
    Bug,
    Eye,
    Terminal,
} from "lucide-react";
import { addToast } from "@heroui/toast";

/**
 * 🧪 DashboardTestSuite - ENHANCED with Raw API Response Debugging
 * 
 * This component:
 * 1. Shows RAW API responses to identify data structure issues
 * 2. Validates actual data exists (not just API success)
 * 3. Deep inspection of nested structures
 * 4. Compares expected vs actual data
 */
export default function DashboardTestSuite() {
    const user = useSelector((state) => state.user.user);
    const [isRunning, setIsRunning] = useState(false);
    const [testResults, setTestResults] = useState([]);
    const [overallStatus, setOverallStatus] = useState("pending");
    const [apiLogs, setApiLogs] = useState([]);
    const [showRawData, setShowRawData] = useState(false);

    // Track raw data for verification
    const [rawData, setRawData] = useState({
        activeTasks: null,
        completedTasks: null,
        employees: null,
        projects: null,
    });

    // Computed stats
    const [computedStats, setComputedStats] = useState({
        totalActive: 0,
        totalCompleted: 0,
        inProgress: 0,
        pending: 0,
        totalErrors: 0,
        totalHours: 0,
        totalQCHours: 0,
        totalEmployees: 0,
        totalProjects: 0,
    });

    // Add to API log
    const logApi = (endpoint, status, data, error = null) => {
        setApiLogs(prev => [...prev, {
            timestamp: new Date().toLocaleTimeString(),
            endpoint,
            status,
            dataLength: Array.isArray(data) ? data.length : typeof data,
            data: JSON.stringify(data, null, 2).substring(0, 2000), // Limit size
            error: error?.message || null,
        }]);
    };

    // === TEST DEFINITIONS ===
    const tests = [
        {
            id: "api-tasks",
            name: "Active Tasks API (task/all)",
            category: "API",
            description: "Fetches active tasks - should return department arrays with nested tasks",
            critical: true,
            run: async () => {
                console.log("🔍 Testing task/all endpoint...");
                const res = await GetCall("task/all", {}, user.token);

                logApi("task/all", res?.status, res?.data);

                if (res?.status !== 200) {
                    throw new Error(`API returned status ${res?.status || 'undefined'}`);
                }

                const tasks = res.data?.tasks;

                if (!tasks) {
                    throw new Error(`Missing 'tasks' key in response. Got keys: ${Object.keys(res.data || {}).join(', ')}`);
                }

                if (!Array.isArray(tasks)) {
                    throw new Error(`'tasks' is not an array. Type: ${typeof tasks}`);
                }

                setRawData(prev => ({ ...prev, activeTasks: tasks }));

                // Count actual tasks across departments
                let totalTasks = 0;
                let deptDetails = [];
                tasks.forEach(dept => {
                    const deptTasks = dept.tasks?.length || 0;
                    totalTasks += deptTasks;
                    if (deptTasks > 0) {
                        deptDetails.push(`${dept.departmentName || dept.clientName || 'Unknown'}: ${deptTasks}`);
                    }
                });

                return {
                    passed: true,
                    hasData: totalTasks > 0,
                    message: totalTasks > 0
                        ? `✅ Found ${totalTasks} active tasks in ${tasks.length} departments. [${deptDetails.join(', ')}]`
                        : `⚠️ API works but returned 0 tasks. Check if tasks exist in database.`,
                    data: { departments: tasks.length, totalTasks }
                };
            }
        },
        {
            id: "api-completed",
            name: "Completed Tasks API (completed-live-task)",
            category: "API",
            description: "Fetches completed tasks",
            critical: true,
            run: async () => {
                console.log("🔍 Testing completed-live-task endpoint...");
                const res = await GetCall("completed-live-task", {}, user.token);

                logApi("completed-live-task", res?.status, res?.data);

                if (res?.status !== 200) {
                    throw new Error(`API returned status ${res?.status || 'undefined'}`);
                }

                const tasks = res.data?.tasks;

                if (!tasks) {
                    throw new Error(`Missing 'tasks' key in response. Got keys: ${Object.keys(res.data || {}).join(', ')}`);
                }

                setRawData(prev => ({ ...prev, completedTasks: tasks }));

                // Count actual tasks
                let totalCompleted = 0;
                tasks.forEach(dept => {
                    totalCompleted += dept.tasks?.length || 0;
                });

                return {
                    passed: true,
                    hasData: totalCompleted > 0,
                    message: totalCompleted > 0
                        ? `✅ Found ${totalCompleted} completed tasks`
                        : `⚠️ API works but returned 0 completed tasks`,
                    data: { totalCompleted }
                };
            }
        },
        {
            id: "api-employees",
            name: "Employee API (user/all/0)",
            category: "API",
            description: "Fetches all employees",
            run: async () => {
                const res = await GetCall("user/all/0", {}, user.token);

                logApi("user/all/0", res?.status, res?.data);

                if (res?.status !== 200) {
                    throw new Error(`API returned status ${res?.status || 'undefined'}`);
                }

                const employees = res.data || [];
                setRawData(prev => ({ ...prev, employees }));
                setComputedStats(prev => ({ ...prev, totalEmployees: employees.length }));

                return {
                    passed: true,
                    hasData: employees.length > 0,
                    message: employees.length > 0
                        ? `✅ Found ${employees.length} employees`
                        : `⚠️ No employees found`,
                    data: { count: employees.length }
                };
            }
        },
        {
            id: "api-projects",
            name: "Projects API (project/all)",
            category: "API",
            description: "Fetches all projects",
            run: async () => {
                const res = await GetCall("project/all", {}, user.token);

                logApi("project/all", res?.status, res?.data);

                if (res?.status !== 200) {
                    throw new Error(`API returned status ${res?.status || 'undefined'}`);
                }

                const projects = res.data?.projects || res.data || [];
                setRawData(prev => ({ ...prev, projects }));
                setComputedStats(prev => ({ ...prev, totalProjects: projects.length }));

                return {
                    passed: true,
                    hasData: projects.length > 0,
                    message: projects.length > 0
                        ? `✅ Found ${projects.length} projects`
                        : `⚠️ No projects found`,
                    data: { count: projects.length }
                };
            }
        },
        {
            id: "deep-inspect-tasks",
            name: "Deep Task Structure Inspection",
            category: "Validation",
            description: "Inspects task data structure for required fields",
            critical: true,
            run: async () => {
                const tasks = rawData.activeTasks;
                if (!tasks) {
                    throw new Error("No task data available - run API tests first");
                }

                // Flatten all tasks
                const allTasks = tasks.flatMap(dept => dept.tasks || []);

                if (allTasks.length === 0) {
                    return {
                        passed: true,
                        hasData: false,
                        message: "⚠️ No tasks to inspect - database may be empty",
                        data: {}
                    };
                }

                // Inspect first task structure
                const sampleTask = allTasks[0];
                const fields = Object.keys(sampleTask);

                const requiredFields = ['_id', 'project', 'employee', 'draftingStatus'];
                const missing = requiredFields.filter(f => !fields.includes(f));

                // Check employee structure
                const hasEmployeeData = sampleTask.employee && Array.isArray(sampleTask.employee) && sampleTask.employee.length > 0;
                const hasWorkLogs = hasEmployeeData && sampleTask.employee[0].workLogs?.length > 0;

                return {
                    passed: missing.length === 0,
                    hasData: true,
                    message: missing.length === 0
                        ? `✅ Task structure valid. Fields: ${fields.slice(0, 10).join(', ')}... | Has Employees: ${hasEmployeeData} | Has WorkLogs: ${hasWorkLogs}`
                        : `❌ Missing required fields: ${missing.join(', ')}`,
                    data: { fields, missing, hasEmployeeData, hasWorkLogs }
                };
            }
        },
        {
            id: "calc-task-counts",
            name: "Task Count Calculation",
            category: "Calculation",
            description: "Counts tasks by status",
            run: async () => {
                const activeTasks = rawData.activeTasks || [];
                const completedTasks = rawData.completedTasks || [];

                const allActive = activeTasks.flatMap(dept => dept.tasks || []);
                const allCompleted = completedTasks.flatMap(dept => dept.tasks || []);

                const inProgress = allActive.filter(t => t.draftingStatus === "In Progress").length;
                const pending = allActive.filter(t =>
                    t.draftingStatus === "Pending" || t.draftingStatus === "Not Started"
                ).length;

                // Get unique statuses
                const statusBreakdown = {};
                allActive.forEach(t => {
                    const status = t.draftingStatus || "Unknown";
                    statusBreakdown[status] = (statusBreakdown[status] || 0) + 1;
                });

                setComputedStats(prev => ({
                    ...prev,
                    totalActive: allActive.length,
                    totalCompleted: allCompleted.length,
                    inProgress,
                    pending,
                }));

                const statusList = Object.entries(statusBreakdown)
                    .map(([s, c]) => `${s}:${c}`)
                    .join(', ');

                return {
                    passed: true,
                    hasData: allActive.length > 0 || allCompleted.length > 0,
                    message: `Active: ${allActive.length}, Completed: ${allCompleted.length} | Status: [${statusList || 'none'}]`,
                    data: { totalActive: allActive.length, totalCompleted: allCompleted.length, statusBreakdown }
                };
            }
        },
        {
            id: "calc-hours",
            name: "Hours Aggregation",
            category: "Calculation",
            description: "Sums hours from work logs",
            run: async () => {
                const allTasks = [
                    ...(rawData.activeTasks || []).flatMap(dept => dept.tasks || []),
                    ...(rawData.completedTasks || []).flatMap(dept => dept.tasks || [])
                ];

                let totalDraftingHours = 0;
                let totalQCHours = 0;
                let workLogCount = 0;

                allTasks.forEach(task => {
                    // Direct task hours
                    totalDraftingHours += parseFloat(task.draftingHours) || 0;
                    totalQCHours += parseFloat(task.qcHours) || 0;

                    // Work log hours
                    (task.employee || []).forEach(emp => {
                        (emp.workLogs || []).forEach(log => {
                            totalDraftingHours += parseFloat(log.hours) || 0;
                            totalQCHours += parseFloat(log.qcHours) || 0;
                            workLogCount++;
                        });
                    });
                });

                setComputedStats(prev => ({
                    ...prev,
                    totalHours: totalDraftingHours.toFixed(1),
                    totalQCHours: totalQCHours.toFixed(1),
                }));

                return {
                    passed: true,
                    hasData: totalDraftingHours > 0 || totalQCHours > 0,
                    message: `Drafting: ${totalDraftingHours.toFixed(1)}h, QC: ${totalQCHours.toFixed(1)}h | Work Logs scanned: ${workLogCount}`,
                    data: { drafting: totalDraftingHours, qc: totalQCHours, workLogCount }
                };
            }
        },
        {
            id: "calc-errors",
            name: "Error Count",
            category: "Calculation",
            description: "Counts errors from tasks",
            run: async () => {
                const allTasks = [
                    ...(rawData.activeTasks || []).flatMap(dept => dept.tasks || []),
                    ...(rawData.completedTasks || []).flatMap(dept => dept.tasks || [])
                ];

                let totalErrors = 0;
                let tasksWithErrors = 0;

                allTasks.forEach(task => {
                    const taskErrors = parseInt(task.totalErrorCount) || 0;
                    if (taskErrors > 0) {
                        totalErrors += taskErrors;
                        tasksWithErrors++;
                    }

                    (task.employee || []).forEach(emp => {
                        const empErrors = (emp.employeeErrors || []).length;
                        if (empErrors > 0) {
                            totalErrors += empErrors;
                        }
                    });
                });

                setComputedStats(prev => ({ ...prev, totalErrors }));

                return {
                    passed: true,
                    hasData: true,
                    message: `Total Errors: ${totalErrors} | Tasks with errors: ${tasksWithErrors}`,
                    data: { errors: totalErrors, tasksWithErrors }
                };
            }
        },
        {
            id: "verify-data-exists",
            name: "Data Existence Verification",
            category: "Validation",
            description: "Confirms data actually exists in the system",
            critical: true,
            run: async () => {
                const { totalActive, totalCompleted, totalEmployees, totalProjects } = computedStats;

                const checks = [
                    { name: "Active Tasks", value: totalActive, required: false },
                    { name: "Completed Tasks", value: totalCompleted, required: false },
                    { name: "Employees", value: totalEmployees, required: true },
                    { name: "Projects", value: totalProjects, required: true },
                ];

                const failed = checks.filter(c => c.required && c.value === 0);
                const empty = checks.filter(c => c.value === 0);

                if (failed.length > 0) {
                    throw new Error(`Missing required data: ${failed.map(c => c.name).join(', ')}`);
                }

                if (empty.length === checks.length) {
                    return {
                        passed: false,
                        hasData: false,
                        message: "⚠️ ALL DATA IS EMPTY - Database may be empty or API authentication issue",
                        data: checks
                    };
                }

                return {
                    passed: true,
                    hasData: true,
                    message: `✅ System has data: ${checks.map(c => `${c.name}=${c.value}`).join(', ')}`,
                    data: checks
                };
            }
        },
        {
            id: "dashboard-data-match",
            name: "Dashboard Data Match",
            category: "Validation",
            description: "Verifies computed stats match expected dashboard values",
            run: async () => {
                const { totalActive, totalCompleted, inProgress, pending } = computedStats;

                // The test itself verifies the computation matches raw data
                const allActive = (rawData.activeTasks || []).flatMap(dept => dept.tasks || []);
                const allCompleted = (rawData.completedTasks || []).flatMap(dept => dept.tasks || []);

                const expectedActive = allActive.length;
                const expectedCompleted = allCompleted.length;

                const matches = totalActive === expectedActive && totalCompleted === expectedCompleted;

                return {
                    passed: matches,
                    hasData: true,
                    message: matches
                        ? `✅ Computed stats match raw data: Active=${totalActive}, Completed=${totalCompleted}`
                        : `❌ Mismatch! Expected Active=${expectedActive}, Got=${totalActive}`,
                    data: { totalActive, totalCompleted, expectedActive, expectedCompleted }
                };
            }
        },
    ];

    // === RUN ALL TESTS ===
    const runAllTests = async () => {
        setIsRunning(true);
        setOverallStatus("running");
        setTestResults([]);
        setApiLogs([]);

        const results = [];
        let allPassed = true;
        let hasAnyData = false;

        for (const test of tests) {
            try {
                const startTime = Date.now();
                const result = await test.run();
                const duration = Date.now() - startTime;

                results.push({
                    ...test,
                    status: result.passed ? "passed" : "failed",
                    hasData: result.hasData,
                    message: result.message,
                    data: result.data,
                    duration,
                });

                if (!result.passed) allPassed = false;
                if (result.hasData) hasAnyData = true;
            } catch (error) {
                console.error(`Test ${test.id} failed:`, error);
                results.push({
                    ...test,
                    status: "failed",
                    hasData: false,
                    message: `❌ ${error.message}`,
                    error: error.message,
                    duration: 0,
                });
                allPassed = false;
            }

            setTestResults([...results]);
            await new Promise(r => setTimeout(r, 150));
        }

        setOverallStatus(allPassed ? (hasAnyData ? "passed" : "warning") : "failed");
        setIsRunning(false);

        addToast({
            title: allPassed
                ? (hasAnyData ? "All Tests Passed ✅" : "Tests Passed but No Data ⚠️")
                : "Some Tests Failed ❌",
            description: `${results.filter(r => r.status === "passed").length}/${results.length} tests passed`,
            color: allPassed ? (hasAnyData ? "success" : "warning") : "danger",
        });
    };

    // === RENDER ===
    const passedCount = testResults.filter(r => r.status === "passed").length;
    const failedCount = testResults.filter(r => r.status === "failed").length;
    const withDataCount = testResults.filter(r => r.hasData).length;
    const progress = testResults.length > 0 ? (testResults.length / tests.length) * 100 : 0;

    return (
        <div className="p-4 max-w-5xl mx-auto space-y-6">
            {/* Header */}
            <Card className="bg-gradient-to-r from-blue-600 to-purple-600">
                <CardBody className="py-6">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="bg-white/20 p-3 rounded-xl">
                                <Bug className="text-white" size={28} />
                            </div>
                            <div className="text-white">
                                <h1 className="text-2xl font-bold">Dashboard Debug Suite</h1>
                                <p className="text-white/80 text-sm">
                                    Comprehensive API & Data Verification
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            <Button
                                size="sm"
                                variant="flat"
                                className="bg-white/20 text-white"
                                startContent={<Eye size={16} />}
                                onPress={() => setShowRawData(!showRawData)}
                            >
                                {showRawData ? "Hide" : "Show"} Raw Data
                            </Button>
                            <Button
                                size="lg"
                                color="default"
                                variant="flat"
                                className="bg-white/20 text-white"
                                startContent={isRunning ? <RefreshCw className="animate-spin" size={18} /> : <Play size={18} />}
                                onPress={runAllTests}
                                isDisabled={isRunning}
                            >
                                {isRunning ? "Running..." : "Run All Tests"}
                            </Button>
                        </div>
                    </div>
                </CardBody>
            </Card>

            {/* Progress */}
            {testResults.length > 0 && (
                <Card>
                    <CardBody>
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-medium">Test Progress</span>
                            <div className="flex items-center gap-4">
                                <Chip color="success" variant="flat" size="sm">
                                    ✅ {passedCount} Passed
                                </Chip>
                                <Chip color="danger" variant="flat" size="sm">
                                    ❌ {failedCount} Failed
                                </Chip>
                                <Chip color="warning" variant="flat" size="sm">
                                    📊 {withDataCount} With Data
                                </Chip>
                            </div>
                        </div>
                        <Progress
                            value={progress}
                            color={overallStatus === "passed" ? "success" : overallStatus === "warning" ? "warning" : "danger"}
                            size="md"
                        />
                    </CardBody>
                </Card>
            )}

            {/* Computed Stats Summary */}
            {testResults.length > 0 && (
                <Card>
                    <CardHeader className="pb-0">
                        <h3 className="text-lg font-semibold flex items-center gap-2">
                            <BarChart3 size={18} />
                            Computed Statistics (What Dashboard Should Show)
                        </h3>
                    </CardHeader>
                    <CardBody>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                            <StatBox label="Active Tasks" value={computedStats.totalActive} color="blue" highlight={computedStats.totalActive === 0} />
                            <StatBox label="Completed" value={computedStats.totalCompleted} color="green" />
                            <StatBox label="In Progress" value={computedStats.inProgress} color="yellow" highlight={computedStats.inProgress === 0} />
                            <StatBox label="Pending" value={computedStats.pending} color="orange" />
                            <StatBox label="Total Hours" value={`${computedStats.totalHours}h`} color="purple" />
                            <StatBox label="QC Hours" value={`${computedStats.totalQCHours}h`} color="indigo" />
                            <StatBox label="Total Errors" value={computedStats.totalErrors} color="red" />
                            <StatBox label="Employees" value={computedStats.totalEmployees} color="teal" />
                            <StatBox label="Projects" value={computedStats.totalProjects} color="cyan" />
                        </div>

                        {computedStats.totalActive === 0 && computedStats.totalCompleted === 0 && (
                            <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                                <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                                    ⚠️ No task data found. This means either:
                                </p>
                                <ul className="text-sm text-yellow-700 dark:text-yellow-300 mt-2 ml-4 list-disc">
                                    <li>Database has no tasks - create tasks in Task Schedule V2</li>
                                    <li>API is returning empty data - check console logs below</li>
                                    <li>Data structure mismatch - inspect raw API response</li>
                                </ul>
                            </div>
                        )}
                    </CardBody>
                </Card>
            )}

            {/* Test Results */}
            {testResults.length > 0 && (
                <Card>
                    <CardHeader>
                        <h3 className="text-lg font-semibold">Detailed Test Results</h3>
                    </CardHeader>
                    <CardBody className="pt-0">
                        <div className="space-y-2">
                            {testResults.map(test => (
                                <div
                                    key={test.id}
                                    className={`p-3 rounded-lg border ${test.status === "passed"
                                            ? test.hasData
                                                ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800"
                                                : "bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800"
                                            : "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"
                                        }`}
                                >
                                    <div className="flex items-start justify-between">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2">
                                                {test.status === "passed"
                                                    ? <CheckCircle className="text-green-500" size={16} />
                                                    : <XCircle className="text-red-500" size={16} />
                                                }
                                                <p className="font-medium text-sm">{test.name}</p>
                                                <Chip size="sm" variant="flat" color={test.critical ? "warning" : "default"}>
                                                    {test.category}
                                                </Chip>
                                            </div>
                                            <p className="text-xs text-gray-500 mt-1">{test.description}</p>
                                            <p className="text-sm mt-2 font-mono">{test.message}</p>
                                        </div>
                                        <span className="text-xs text-gray-400">{test.duration}ms</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardBody>
                </Card>
            )}

            {/* Raw API Logs */}
            {showRawData && apiLogs.length > 0 && (
                <Card>
                    <CardHeader>
                        <h3 className="text-lg font-semibold flex items-center gap-2">
                            <Terminal size={18} />
                            Raw API Response Logs
                        </h3>
                    </CardHeader>
                    <CardBody className="pt-0">
                        <div className="space-y-4">
                            {apiLogs.map((log, idx) => (
                                <div key={idx} className="border rounded-lg p-3 bg-gray-900 text-gray-100">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="font-mono text-sm text-blue-400">{log.endpoint}</span>
                                        <div className="flex items-center gap-2">
                                            <Chip size="sm" color={log.status === 200 ? "success" : "danger"}>
                                                Status: {log.status}
                                            </Chip>
                                            <span className="text-xs text-gray-400">{log.timestamp}</span>
                                        </div>
                                    </div>
                                    <pre className="text-xs overflow-x-auto whitespace-pre-wrap max-h-60 overflow-y-auto">
                                        {log.data}
                                    </pre>
                                </div>
                            ))}
                        </div>
                    </CardBody>
                </Card>
            )}

            {/* Instructions */}
            <Card className="bg-gray-50 dark:bg-gray-800">
                <CardBody>
                    <h4 className="font-semibold mb-2">🔧 Troubleshooting Guide</h4>
                    <div className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
                        <p><strong>If tests pass but show 0 data:</strong></p>
                        <ul className="list-disc ml-4 space-y-1">
                            <li>Click "Show Raw Data" to see actual API responses</li>
                            <li>Check if the database has tasks (go to Task Schedule V2 and verify)</li>
                            <li>Open browser console (F12) for detailed logs</li>
                        </ul>
                        <p className="mt-3"><strong>If API tests fail:</strong></p>
                        <ul className="list-disc ml-4 space-y-1">
                            <li>Check if backend server is running</li>
                            <li>Verify authentication (try logging out and back in)</li>
                            <li>Check network tab in browser dev tools</li>
                        </ul>
                    </div>
                </CardBody>
            </Card>
        </div>
    );
}

// Helper component
function StatBox({ label, value, color, highlight = false }) {
    const colorClasses = {
        blue: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300",
        green: "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300",
        yellow: "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300",
        orange: "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300",
        red: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300",
        purple: "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300",
        indigo: "bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300",
        teal: "bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300",
        cyan: "bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300",
    };

    return (
        <div className={`p-3 rounded-lg text-center ${colorClasses[color]} ${highlight ? 'ring-2 ring-red-500' : ''}`}>
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-xs">{label}</p>
        </div>
    );
}
