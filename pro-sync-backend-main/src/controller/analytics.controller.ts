import { errorPeriodDateExpr, errorPeriodTaskFilter, errorCounts, MONTH_KEY } from "../services/quality/errorPeriod";
import { Request, Response } from "express";
import mongoose from "mongoose";
import moment from "moment";
import Task from "../models/taskModel/task.model";
import Client from "../models/clientModel/client.model";

/**
 * 📊 Client Analytics Controller
 * Uses MongoDB aggregation for efficient database-level calculations
 */

// Interface for date range params
interface DateRangeParams {
    startDate?: Date;
    endDate?: Date;
    days?: number;
}

// Helper: Get date range from params
const getDateRange = (params: DateRangeParams) => {
    const endDate = params.endDate || new Date();
    const startDate = params.startDate ||
        (params.days ? moment().subtract(params.days, 'days').toDate() : moment().subtract(90, 'days').toDate());
    return { startDate, endDate };
};

/**
 * Get all clients analytics summary
 * Efficient MongoDB aggregation - no client-side loops
 */
export const getAllClientsAnalytics = async (req: Request, res: Response): Promise<void> => {
    try {
        const { days = 90 } = req.body;
        const { startDate, endDate } = getDateRange({ days: parseInt(days as string) });

        console.log(`📊 Fetching all clients analytics for last ${days} days`);

        // 1. Get all active clients
        const clients = await Client.find({ isDeleted: { $ne: true } })
            .select("_id name email department")
            .lean();

        if (!clients.length) {
            res.status(200).json({
                success: true,
                message: "No clients found",
                data: {
                    totalClients: 0,
                    totalTasks: 0,
                    totalCompleted: 0,
                    totalErrors: 0,
                    totalHours: 0,
                    overallCompletionRate: 0,
                    overallOnTimeRate: 100,
                    avgErrorsPerTask: 0,
                    avgHoursPerTask: 0,
                    clientList: [],
                    topPerformers: [],
                    needsAttention: [],
                }
            });
            return;
        }

        const clientIds = clients.map(c => c._id);

        // 2. Aggregation pipeline for client metrics
        const clientMetrics = await Task.aggregate([
            // Match tasks in date range for our clients
            {
                $match: {
                    "project.clientId": { $in: clientIds },
                    assignedDate: { $gte: startDate, $lte: endDate },
                    isDeleted: { $ne: true }
                }
            },
            // Group by client
            {
                $group: {
                    _id: "$project.clientId",
                    clientName: { $first: "$project.clientName" },
                    totalTasks: { $sum: 1 },
                    completedTasks: {
                        $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] }
                    },
                    inProgressTasks: {
                        $sum: { $cond: [{ $eq: ["$draftingStatus", "In Progress"] }, 1, 0] }
                    },
                    pendingTasks: {
                        $sum: { $cond: [{ $eq: ["$draftingStatus", "Pending"] }, 1, 0] }
                    },
                    totalErrors: { $sum: { $ifNull: ["$totalErrorCount", 0] } },
                    totalDraftingHours: { $sum: { $ifNull: ["$draftingHours", 0] } },
                    totalQcHours: { $sum: { $ifNull: ["$qcHours", 0] } },
                    // On-time tracking (completed tasks only)
                    onTimeDeliveries: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$draftingStatus", "Completed"] },
                                        { $lte: ["$taskDeliveryDate", "$dueDateByClient"] }
                                    ]
                                },
                                1,
                                0
                            ]
                        }
                    },
                    lateDeliveries: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$draftingStatus", "Completed"] },
                                        { $gt: ["$taskDeliveryDate", "$dueDateByClient"] }
                                    ]
                                },
                                1,
                                0
                            ]
                        }
                    },
                    // Overdue (not completed and past due)
                    overdueTasks: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $ne: ["$draftingStatus", "Completed"] },
                                        { $lt: [{ $ifNull: ["$revisedDueDate", "$dueDateByClient"] }, new Date()] }
                                    ]
                                },
                                1,
                                0
                            ]
                        }
                    }
                }
            },
            // Add calculated fields
            {
                $addFields: {
                    totalHours: { $add: ["$totalDraftingHours", "$totalQcHours"] },
                    errorRate: {
                        $cond: [
                            { $gt: ["$totalTasks", 0] },
                            { $divide: ["$totalErrors", "$totalTasks"] },
                            0
                        ]
                    },
                    completionRate: {
                        $cond: [
                            { $gt: ["$totalTasks", 0] },
                            { $multiply: [{ $divide: ["$completedTasks", "$totalTasks"] }, 100] },
                            0
                        ]
                    },
                    onTimeRate: {
                        $cond: [
                            { $gt: ["$completedTasks", 0] },
                            {
                                $multiply: [
                                    { $divide: ["$onTimeDeliveries", "$completedTasks"] },
                                    100
                                ]
                            },
                            100
                        ]
                    },
                    avgHoursPerTask: {
                        $cond: [
                            { $gt: ["$totalTasks", 0] },
                            { $divide: [{ $add: ["$totalDraftingHours", "$totalQcHours"] }, "$totalTasks"] },
                            0
                        ]
                    }
                }
            },
            // Calculate performance score
            {
                $addFields: {
                    qualityScore: {
                        $max: [0, { $subtract: [100, { $multiply: ["$errorRate", 10] }] }]
                    }
                }
            },
            {
                $addFields: {
                    performanceScore: {
                        $add: [
                            { $multiply: ["$completionRate", 0.3] },
                            { $multiply: ["$onTimeRate", 0.3] },
                            { $multiply: ["$qualityScore", 0.4] }
                        ]
                    }
                }
            },
            // Sort by total tasks
            { $sort: { totalTasks: -1 } }
        ]);

        // Errors by the shared period rule (task delivery → completion → date marked), not per assigned task.
        const errByClient = await errorCounts({ from: startDate, to: endDate, match: { "project.clientId": { $in: clientIds } }, groupBy: "$project.clientId" });
        clientMetrics.forEach((cm: any) => {
            cm.totalErrors = errByClient.get(String(cm._id))?.errors || 0;
            cm.errorRate = cm.totalTasks > 0 ? cm.totalErrors / cm.totalTasks : 0;
            cm.qualityScore = Math.max(0, 100 - cm.errorRate * 10);
            cm.performanceScore = cm.completionRate * 0.3 + cm.onTimeRate * 0.3 + cm.qualityScore * 0.4;
        });

        // 3. Calculate overall metrics
        const totals = clientMetrics.reduce((acc, cm) => {
            acc.totalTasks += cm.totalTasks;
            acc.totalCompleted += cm.completedTasks;
            acc.totalErrors += cm.totalErrors;
            acc.totalHours += cm.totalHours;
            acc.onTime += cm.onTimeDeliveries;
            acc.late += cm.lateDeliveries;
            return acc;
        }, { totalTasks: 0, totalCompleted: 0, totalErrors: 0, totalHours: 0, onTime: 0, late: 0 });
        totals.totalErrors = [...errByClient.values()].reduce((s, e) => s + e.errors, 0);

        // 4. Top performers (min 3 tasks, sorted by performance score)
        const topPerformers = [...clientMetrics]
            .filter(c => c.totalTasks >= 3)
            .sort((a, b) => b.performanceScore - a.performanceScore)
            .slice(0, 5)
            .map(c => ({
                id: c._id,
                name: c.clientName,
                tasks: c.totalTasks,
                onTimeRate: Math.round(c.onTimeRate),
                performanceScore: Math.round(c.performanceScore)
            }));

        // 5. Needs attention (high errors or low on-time or overdue)
        const needsAttention = [...clientMetrics]
            .filter(c => c.totalTasks >= 3 && (c.errorRate > 0.5 || c.onTimeRate < 70 || c.overdueTasks > 0))
            .sort((a, b) => (b.totalErrors + b.overdueTasks) - (a.totalErrors + a.overdueTasks))
            .slice(0, 5)
            .map(c => ({
                id: c._id,
                name: c.clientName,
                tasks: c.totalTasks,
                errors: c.totalErrors,
                overdue: c.overdueTasks,
                onTimeRate: Math.round(c.onTimeRate)
            }));

        // 6. Format client list for response
        const clientList = clientMetrics.map(c => ({
            id: c._id,
            name: c.clientName,
            tasks: c.totalTasks,
            completed: c.completedTasks,
            inProgress: c.inProgressTasks,
            pending: c.pendingTasks,
            errors: c.totalErrors,
            errorRate: Math.round(c.errorRate * 100) / 100,
            hours: Math.round(c.totalHours * 100) / 100,
            onTimeRate: Math.round(c.onTimeRate * 10) / 10,
            overdue: c.overdueTasks,
            performanceScore: Math.round(c.performanceScore)
        }));

        console.log(`✅ Analytics computed for ${clientList.length} clients`);

        res.status(200).json({
            success: true,
            data: {
                // Overall metrics
                totalClients: clientList.length,
                totalTasks: totals.totalTasks,
                totalCompleted: totals.totalCompleted,
                totalErrors: totals.totalErrors,
                totalHours: Math.round(totals.totalHours * 100) / 100,
                overallCompletionRate: totals.totalTasks > 0
                    ? Math.round((totals.totalCompleted / totals.totalTasks) * 100 * 10) / 10
                    : 0,
                overallOnTimeRate: (totals.onTime + totals.late) > 0
                    ? Math.round((totals.onTime / (totals.onTime + totals.late)) * 100 * 10) / 10
                    : 100,
                avgErrorsPerTask: totals.totalTasks > 0
                    ? Math.round((totals.totalErrors / totals.totalTasks) * 100) / 100
                    : 0,
                avgHoursPerTask: totals.totalTasks > 0
                    ? Math.round((totals.totalHours / totals.totalTasks) * 100) / 100
                    : 0,
                // Lists
                clientList,
                topPerformers,
                needsAttention,
                // Meta
                dateRange: { startDate, endDate, days }
            }
        });

    } catch (error: any) {
        console.error("❌ Error in getAllClientsAnalytics:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching analytics",
            error: error.message
        });
    }
};

/**
 * Get analytics for a single client
 */
export const getClientAnalytics = async (req: Request, res: Response): Promise<void> => {
    try {
        const { clientId } = req.params;
        const { days = 90 } = req.body;

        if (!clientId || !mongoose.Types.ObjectId.isValid(clientId)) {
            res.status(400).json({
                success: false,
                message: "Valid client ID is required"
            });
            return;
        }

        const { startDate, endDate } = getDateRange({ days: parseInt(days as string) });
        const clientObjectId = new mongoose.Types.ObjectId(clientId);

        console.log(`📊 Fetching analytics for client ${clientId}`);

        // Get client info
        const client = await Client.findById(clientId).lean();
        if (!client) {
            res.status(404).json({
                success: false,
                message: "Client not found"
            });
            return;
        }

        // Get basic metrics via aggregation
        const [metrics] = await Task.aggregate([
            {
                $match: {
                    "project.clientId": clientObjectId,
                    assignedDate: { $gte: startDate, $lte: endDate },
                    isDeleted: { $ne: true }
                }
            },
            {
                $group: {
                    _id: null,
                    totalTasks: { $sum: 1 },
                    completed: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] } },
                    inProgress: { $sum: { $cond: [{ $eq: ["$draftingStatus", "In Progress"] }, 1, 0] } },
                    pending: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Pending"] }, 1, 0] } },
                    totalErrors: { $sum: { $ifNull: ["$totalErrorCount", 0] } },
                    tasksWithErrors: {
                        $sum: { $cond: [{ $gt: ["$totalErrorCount", 0] }, 1, 0] }
                    },
                    draftingHours: { $sum: { $ifNull: ["$draftingHours", 0] } },
                    qcHours: { $sum: { $ifNull: ["$qcHours", 0] } },
                    onTime: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$draftingStatus", "Completed"] },
                                        { $lte: ["$taskDeliveryDate", "$dueDateByClient"] }
                                    ]
                                },
                                1, 0
                            ]
                        }
                    },
                    late: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$draftingStatus", "Completed"] },
                                        { $gt: ["$taskDeliveryDate", "$dueDateByClient"] }
                                    ]
                                },
                                1, 0
                            ]
                        }
                    },
                    overdue: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $ne: ["$draftingStatus", "Completed"] },
                                        { $lt: [{ $ifNull: ["$revisedDueDate", "$dueDateByClient"] }, new Date()] }
                                    ]
                                },
                                1, 0
                            ]
                        }
                    }
                }
            }
        ]);

        // Default metrics if no tasks found
        const m = metrics || {
            totalTasks: 0, completed: 0, inProgress: 0, pending: 0,
            totalErrors: 0, tasksWithErrors: 0,
            draftingHours: 0, qcHours: 0,
            onTime: 0, late: 0, overdue: 0
        };

        const clientErr = (await errorCounts({ from: startDate, to: endDate, match: { "project.clientId": clientObjectId } })).get("");
        m.totalErrors = clientErr?.errors || 0;
        m.tasksWithErrors = clientErr?.tasks || 0;

        const totalHours = m.draftingHours + m.qcHours;

        // Get status breakdown
        const statusBreakdown = await Task.aggregate([
            {
                $match: {
                    "project.clientId": clientObjectId,
                    assignedDate: { $gte: startDate, $lte: endDate },
                    isDeleted: { $ne: true }
                }
            },
            {
                $group: {
                    _id: "$draftingStatus",
                    count: { $sum: 1 }
                }
            }
        ]);

        // Get task type breakdown
        const taskTypeBreakdown = await Task.aggregate([
            {
                $match: {
                    "project.clientId": clientObjectId,
                    assignedDate: { $gte: startDate, $lte: endDate },
                    isDeleted: { $ne: true }
                }
            },
            {
                $group: {
                    _id: "$taskType",
                    count: { $sum: 1 }
                }
            }
        ]);

        // Get team performance
        const teamPerformance = await Task.aggregate([
            {
                $match: {
                    "project.clientId": clientObjectId,
                    assignedDate: { $gte: startDate, $lte: endDate },
                    isDeleted: { $ne: true }
                }
            },
            { $unwind: "$employee" },
            {
                $group: {
                    _id: "$employee.employeeId",
                    name: { $first: "$employee.employeeName" },
                    tasks: { $sum: 1 },
                    completed: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] } },
                    hours: {
                        $sum: {
                            $add: [
                                { $ifNull: ["$draftingHours", 0] },
                                { $ifNull: ["$qcHours", 0] }
                            ]
                        }
                    },
                    errors: { $sum: { $ifNull: ["$totalErrorCount", 0] } }
                }
            },
            { $sort: { tasks: -1 } },
            { $limit: 20 }
        ]);

        // Get monthly trends (last 6 months) — errors by the shared period rule
        const trendErrors = await errorCounts({ from: moment().subtract(6, 'months').toDate(), to: new Date(), match: { "project.clientId": clientObjectId }, groupBy: MONTH_KEY });
        const monthlyTrends = await Task.aggregate([
            {
                $match: {
                    "project.clientId": clientObjectId,
                    assignedDate: { $gte: moment().subtract(6, 'months').toDate(), $lte: new Date() },
                    isDeleted: { $ne: true }
                }
            },
            {
                $group: {
                    _id: {
                        year: { $year: "$assignedDate" },
                        month: { $month: "$assignedDate" }
                    },
                    tasks: { $sum: 1 },
                    completed: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] } },
                    errors: { $sum: { $ifNull: ["$totalErrorCount", 0] } },
                    hours: {
                        $sum: {
                            $add: [
                                { $ifNull: ["$draftingHours", 0] },
                                { $ifNull: ["$qcHours", 0] }
                            ]
                        }
                    }
                }
            },
            { $sort: { "_id.year": 1, "_id.month": 1 } }
        ]).then(results => results.map(r => ({
            month: `${r._id.year}-${String(r._id.month).padStart(2, '0')}`,
            tasks: r.tasks,
            completed: r.completed,
            errors: trendErrors.get(`${r._id.year}-${String(r._id.month).padStart(2, '0')}`)?.errors || 0,
            hours: Math.round(r.hours * 100) / 100
        })));

        console.log(`✅ Analytics computed for client: ${client.name}`);

        res.status(200).json({
            success: true,
            data: {
                client: {
                    id: client._id,
                    name: client.name,
                    email: client.email,
                    department: client.department
                },
                overview: {
                    totalTasks: m.totalTasks,
                    completed: m.completed,
                    inProgress: m.inProgress,
                    pending: m.pending,
                    completionRate: m.totalTasks > 0
                        ? Math.round((m.completed / m.totalTasks) * 100 * 10) / 10
                        : 0,
                    onTimeRate: m.completed > 0
                        ? Math.round((m.onTime / m.completed) * 100 * 10) / 10
                        : 100,
                    overdue: m.overdue
                },
                quality: {
                    totalErrors: m.totalErrors,
                    tasksWithErrors: m.tasksWithErrors,
                    errorRate: m.totalTasks > 0
                        ? Math.round((m.totalErrors / m.totalTasks) * 100) / 100
                        : 0,
                    avgErrorsPerTask: m.totalTasks > 0
                        ? Math.round((m.totalErrors / m.totalTasks) * 100) / 100
                        : 0
                },
                hours: {
                    drafting: Math.round(m.draftingHours * 100) / 100,
                    qc: Math.round(m.qcHours * 100) / 100,
                    total: Math.round(totalHours * 100) / 100,
                    avgPerTask: m.totalTasks > 0
                        ? Math.round((totalHours / m.totalTasks) * 100) / 100
                        : 0
                },
                delivery: {
                    onTime: m.onTime,
                    late: m.late,
                    overdue: m.overdue,
                    onTimeRate: m.completed > 0
                        ? Math.round((m.onTime / m.completed) * 100 * 10) / 10
                        : 100
                },
                statusBreakdown: statusBreakdown.map(s => ({
                    status: s._id || "Unknown",
                    count: s.count
                })),
                taskTypeBreakdown: taskTypeBreakdown.map(t => ({
                    type: t._id || "Unknown",
                    count: t.count
                })),
                teamPerformance: teamPerformance.map(t => ({
                    id: t._id,
                    name: t.name || "Unknown",
                    tasks: t.tasks,
                    completed: t.completed,
                    hours: Math.round(t.hours * 100) / 100,
                    errors: t.errors
                })),
                monthlyTrends,
                dateRange: { startDate, endDate, days }
            }
        });

    } catch (error: any) {
        console.error("❌ Error in getClientAnalytics:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching client analytics",
            error: error.message
        });
    }
};

/**
 * 📊 Staffing Analysis Controller
 * Calculates Login vs Occupancy, Over/Under staffing
 */
export const getStaffingAnalysis = async (req: Request, res: Response): Promise<void> => {
    try {
        const startOfToday = moment().startOf('day').toDate();
        const endOfToday = moment().endOf('day').toDate();

        // 1. Get Logged In Employees (Capacity)
        const loggedInEmployees = await mongoose.model('employees').find({
            isDeleted: { $ne: true },
            lastLoginAt: { $gte: startOfToday }
        }).select('firstName lastName leaveBalance');

        const loggedInCount = loggedInEmployees.length;
        const totalCapacity = loggedInCount * 9; // 9 hours shift

        // 2. Get Assigned/Utilized Hours (Demand)
        const utilizationStats = await Task.aggregate([
            { $match: { isDeleted: { $ne: true } } },
            { $unwind: "$employee" },
            { $unwind: "$employee.workLogs" },
            {
                $match: {
                    "employee.workLogs.date": { $gte: startOfToday, $lte: endOfToday }
                }
            },
            {
                $group: {
                    _id: null,
                    totalAssignedHours: { $sum: { $add: ["$employee.workLogs.hours", "$employee.workLogs.qcHours"] } }
                }
            }
        ]);

        const assignedHours = utilizationStats.length > 0 ? utilizationStats[0].totalAssignedHours : 0;

        // 3. Calculate Status
        const utilizationRate = totalCapacity > 0 ? (assignedHours / totalCapacity) * 100 : 0;

        let status = 'Balanced';
        if (assignedHours < totalCapacity) status = 'Overstaffed'; // More staff than work
        if (assignedHours > totalCapacity) status = 'Understaffed'; // More work than staff

        // 4. Historical Trend (Last 7 days)
        const trendStats = await Task.aggregate([
            { $match: { isDeleted: { $ne: true } } },
            { $unwind: "$employee" },
            { $unwind: "$employee.workLogs" },
            {
                $match: {
                    "employee.workLogs.date": { $gte: moment().subtract(6, 'days').startOf('day').toDate() }
                }
            },
            {
                $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } },
                    hours: { $sum: { $add: ["$employee.workLogs.hours", "$employee.workLogs.qcHours"] } }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        // Last 7 days skeleton
        const labels = [];
        const dataPoints = [];
        for (let i = 6; i >= 0; i--) {
            const dateStr = moment().subtract(i, 'days').format('YYYY-MM-DD');
            const dayName = moment().subtract(i, 'days').format('ddd');
            const record = trendStats.find(t => t._id === dateStr);
            labels.push(dayName);
            dataPoints.push(record ? record.hours : 0);
        }

        res.status(200).json({
            success: true,
            data: {
                status,
                loggedInCount,
                capacity: totalCapacity,
                assigned: Math.round(assignedHours * 100) / 100,
                utilization: Math.round(utilizationRate * 10) / 10,
                chart: { labels, data: dataPoints }
            }
        });

    } catch (error: any) {
        console.error("Staffing Analysis Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * 📊 Advanced Analytics Insights
 * Task Difficulty, Roles, Teams
 */
export const getAdvancedInsights = async (req: Request, res: Response): Promise<void> => {
    try {
        const { days = 30 } = req.query;
        // Helper was not exported, implementing inline
        const startDate = moment().subtract(Number(days), 'days').toDate();
        const endDate = new Date();

        const commonMatch = {
            assignedDate: { $gte: startDate, $lte: endDate },
            isDeleted: { $ne: true }
        };

        const difficultyDist = await Task.aggregate([
            { $match: commonMatch },
            { $group: { _id: "$difficultyLevel", count: { $sum: 1 } } }
        ]);

        const roleDist = await Task.aggregate([
            { $match: commonMatch },
            { $unwind: "$employee" },
            { $group: { _id: "$employee.workType", count: { $sum: 1 } } }
        ]);

        const teamDist = await Task.aggregate([
            { $match: commonMatch },
            { $unwind: "$teams" },
            {
                $lookup: {
                    from: "teams",
                    localField: "teams",
                    foreignField: "_id",
                    as: "teamInfo"
                }
            },
            { $unwind: "$teamInfo" },
            { $group: { _id: "$teamInfo.name", count: { $sum: 1 }, avgErrors: { $avg: "$totalErrorCount" } } }
        ]);

        res.status(200).json({
            success: true,
            data: {
                difficulty: difficultyDist.map((d: any) => ({ label: d._id || 'Unassigned', value: d.count })),
                roles: roleDist.map((d: any) => ({ label: d._id || 'Unknown', value: d.count })),
                teams: teamDist.map((d: any) => ({ label: d._id, tasks: d.count, avgErrors: Math.round(d.avgErrors * 100) / 100 }))
            }
        });

    } catch (error: any) {
        console.error("Advanced Insights Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * 🤖 AI Assistant Context - Quick Stats
 * Provides real-time stats for AI chat context
 */
export const getAIQuickStats = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user?._id;
        const userRole = (req as any).user?.userRole || 'employee';

        const today = new Date();
        const startOfToday = moment().startOf('day').toDate();
        const endOfToday = moment().endOf('day').toDate();
        const startOfWeek = moment().startOf('week').toDate();

        // Get pending tasks for user
        let taskFilter: any = {
            isDeleted: { $ne: true },
            draftingStatus: { $ne: 'Completed' }
        };

        if (userRole === 'employee') {
            taskFilter['employee.employeeId'] = new mongoose.Types.ObjectId(userId);
        }

        const pendingTasks = await Task.countDocuments(taskFilter);

        // Get upcoming deadlines (next 3 days)
        const upcomingDeadlines = await Task.countDocuments({
            ...taskFilter,
            dueDateByClient: {
                $gte: today,
                $lte: moment().add(3, 'days').toDate()
            }
        });

        // Get today's completed tasks
        const todayCompleted = await Task.countDocuments({
            isDeleted: { $ne: true },
            draftingStatus: 'Completed',
            taskDeliveryDate: { $gte: startOfToday, $lte: endOfToday },
            ...(userRole === 'employee' ? { 'employee.employeeId': new mongoose.Types.ObjectId(userId) } : {})
        });

        // Get week progress
        const weekTotal = await Task.countDocuments({
            isDeleted: { $ne: true },
            assignedDate: { $gte: startOfWeek },
            ...(userRole === 'employee' ? { 'employee.employeeId': new mongoose.Types.ObjectId(userId) } : {})
        });

        const weekCompleted = await Task.countDocuments({
            isDeleted: { $ne: true },
            draftingStatus: 'Completed',
            assignedDate: { $gte: startOfWeek },
            ...(userRole === 'employee' ? { 'employee.employeeId': new mongoose.Types.ObjectId(userId) } : {})
        });

        const weeklyProgress = weekTotal > 0 ? Math.round((weekCompleted / weekTotal) * 100) : 0;

        // Time-based greeting
        const hour = today.getHours();
        const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

        res.status(200).json({
            success: true,
            data: {
                greeting,
                dayOfWeek: today.toLocaleDateString('en-US', { weekday: 'long' }),
                pendingTasks,
                upcomingDeadlines,
                todayCompleted,
                weeklyProgress: `${weeklyProgress}%`,
                role: userRole
            }
        });

    } catch (error: any) {
        console.error("AI Quick Stats Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * 🤖 AI Assistant - Role-Based Insights
 * Generates insights based on user role for AI context
 */
export const getAIInsights = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user?._id;
        const userRole = (req as any).user?.userRole || 'employee';

        const startOfMonth = moment().startOf('month').toDate();
        const endOfMonth = moment().endOf('month').toDate();

        const insights: any[] = [];
        const recommendations: string[] = [];

        // Base match for employee
        let userMatch: any = {};
        if (userRole === 'employee' && userId) {
            userMatch['employee.employeeId'] = new mongoose.Types.ObjectId(userId);
        }

        // Employee/All: Task completion stats
        const taskStats = await Task.aggregate([
            {
                $match: {
                    isDeleted: { $ne: true },
                    assignedDate: { $gte: startOfMonth, $lte: endOfMonth },
                    ...userMatch
                }
            },
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    completed: { $sum: { $cond: [{ $eq: ['$draftingStatus', 'Completed'] }, 1, 0] } },
                    errors: { $sum: { $ifNull: ['$totalErrorCount', 0] } },
                    hours: { $sum: { $add: [{ $ifNull: ['$draftingHours', 0] }, { $ifNull: ['$qcHours', 0] }] } }
                }
            }
        ]);

        const stats = taskStats[0] || { total: 0, completed: 0, errors: 0, hours: 0 };
        // Errors by the shared period rule; an employee sees only their own errors.
        stats.errors = (await errorCounts({
            from: startOfMonth, to: endOfMonth,
            employeeId: userRole === 'employee' && userId ? String(userId) : undefined,
        })).get("")?.errors || 0;
        const completionRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
        const qualityScore = stats.total > 0 ? Math.max(0, 100 - (stats.errors / stats.total) * 10) : 100;

        insights.push({
            title: userRole === 'employee' ? 'Your Task Completion Rate' : 'Overall Completion Rate',
            value: `${completionRate}%`,
            change: 0,
            trend: completionRate >= 80 ? 'up' : completionRate >= 60 ? 'stable' : 'down',
            category: 'productivity',
            description: `Based on ${stats.total} tasks this month`
        });

        insights.push({
            title: 'Quality Score',
            value: `${Math.round(qualityScore)}%`,
            change: 0,
            trend: qualityScore >= 90 ? 'up' : qualityScore >= 70 ? 'stable' : 'down',
            category: 'quality',
            description: `Based on ${stats.errors} errors across tasks`
        });

        // Admin+ insights
        if (['admin', 'super', 'super developer'].includes(userRole)) {
            const teamCount = await mongoose.model('teams').countDocuments({ isDeleted: { $ne: true } });
            const activeProjects = await Task.distinct('project.projectName', {
                isDeleted: { $ne: true },
                draftingStatus: { $ne: 'Completed' }
            });

            insights.push({
                title: 'Active Projects',
                value: activeProjects.length,
                change: 0,
                trend: 'stable',
                category: 'workload',
                description: 'Projects with pending tasks'
            });

            recommendations.push(`You have ${stats.total - stats.completed} tasks pending this month.`);
            if (stats.errors > 5) {
                recommendations.push(`Quality attention: ${stats.errors} errors logged. Consider QC review.`);
            }
        }

        // Super Admin insights
        if (['super', 'super developer'].includes(userRole)) {
            const employeeCount = await mongoose.model('employees').countDocuments({
                isDeleted: { $ne: true },
                role: { $ne: 'admin' }
            });

            insights.push({
                title: 'Total Workforce',
                value: employeeCount,
                change: 0,
                trend: 'stable',
                category: 'attendance',
                description: 'Active employees in system'
            });

            recommendations.push('Review team workload distribution for optimal productivity.');
        }

        const summary = completionRate >= 80
            ? `Great progress! ${completionRate}% completion rate this month.`
            : `Current completion rate is ${completionRate}%. Focus on pending tasks to improve.`;

        res.status(200).json({
            success: true,
            data: {
                insights,
                summary,
                recommendations,
                generatedAt: new Date()
            }
        });

    } catch (error: any) {
        console.error("AI Insights Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * 📊 Get Comprehensive Workforce Analytics
 * Aggregates all employee logs, tasks, and errors for a specific period
 */
export const getWorkforceAnalytics = async (req: Request, res: Response): Promise<void> => {
    try {
        const { dateRange = "week", customRange } = req.body;
        
        let startDate: Date;
        let endDate = moment().endOf('day').toDate();

        const now = moment();
        switch (dateRange) {
            case "today": startDate = now.startOf('day').toDate(); break;
            case "week": startDate = now.startOf('week').toDate(); break;
            case "month": startDate = now.startOf('month').toDate(); break;
            case "year": startDate = now.startOf('year').toDate(); break;
            case "all": startDate = new Date(0); break;
            case "custom": 
                startDate = customRange?.from ? new Date(customRange.from) : now.subtract(7, 'days').toDate();
                endDate = customRange?.to ? new Date(customRange.to) : endDate;
                break;
            default: startDate = now.subtract(7, 'days').toDate();
        }

        // 1. Aggregate Daily Hours Trend & Active Workers
        const trendStats = await Task.aggregate([
            { $match: { isDeleted: { $ne: true } } },
            { $unwind: "$employee" },
            { $unwind: "$employee.workLogs" },
            {
                $match: {
                    "employee.workLogs.date": { $gte: startDate, $lte: endDate }
                }
            },
            {
                $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } },
                    hours: { $sum: { $add: ["$employee.workLogs.hours", "$employee.workLogs.qcHours"] } },
                    activeWorkers: { $addToSet: "$employee._id" }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        // 2. Aggregate Task Metrics (Assigned in period)
        const taskMetrics = await Task.aggregate([
            {
                $match: {
                    isDeleted: { $ne: true },
                    assignedDate: { $gte: startDate, $lte: endDate }
                }
            },
            {
                $group: {
                    _id: null,
                    totalTasks: { $sum: 1 },
                    completedTasks: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] } }
                }
            }
        ]);

        // 3. Aggregate Errors (shared period rule: task delivery → completion → date marked)
        const errorMetrics = await Task.aggregate([
            { $match: { isDeleted: { $ne: true }, ...errorPeriodTaskFilter(startDate, endDate) } },
            { $unwind: "$employee" },
            { $unwind: "$employee.employeeErrors" },
            { $addFields: { _errDate: errorPeriodDateExpr() } },
            { $match: { _errDate: { $gte: startDate, $lte: endDate } } },
            { $count: "totalErrors" }
        ]);

        // 4. Employee Rankings & Breakdown
        const employeeMetrics = await Task.aggregate([
            { $match: { isDeleted: { $ne: true } } },
            { $unwind: "$employee" },
            {
                $facet: {
                    "hours": [
                        { $unwind: "$employee.workLogs" },
                        { $match: { "employee.workLogs.date": { $gte: startDate, $lte: endDate } } },
                        {
                            $group: {
                                _id: "$employee._id",
                                name: { $first: "$employee.name" },
                                initials: { $first: "$employee.initials" },
                                color: { $first: "$employee.color" },
                                draftingHours: { $sum: "$employee.workLogs.hours" },
                                qcHours: { $sum: "$employee.workLogs.qcHours" }
                            }
                        }
                    ],
                    "tasks": [
                        { $match: { assignedDate: { $gte: startDate, $lte: endDate } } },
                        {
                            $group: {
                                _id: "$employee._id",
                                assigned: { $sum: 1 },
                                completed: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] } }
                            }
                        }
                    ]
                }
            }
        ]);

        // Format result
        const totals = {
            totalHours: trendStats.reduce((acc, t) => acc + t.hours, 0),
            totalTasks: taskMetrics[0]?.totalTasks || 0,
            completedTasks: taskMetrics[0]?.completedTasks || 0,
            totalErrors: errorMetrics[0]?.totalErrors || 0,
            uniqueActiveWorkers: new Set(trendStats.flatMap(t => t.activeWorkers.map((id: any) => id.toString()))).size
        };

        res.status(200).json({
            success: true,
            data: {
                summary: {
                    ...totals,
                    completionRate: totals.totalTasks > 0 ? Math.round((totals.completedTasks / totals.totalTasks) * 100) : 0,
                    avgHoursPerEmp: totals.uniqueActiveWorkers > 0 ? Math.round((totals.totalHours / totals.uniqueActiveWorkers) * 10) / 10 : 0
                },
                dailyTrend: trendStats.map(t => ({
                    date: t._id,
                    hours: Math.round(t.hours * 10) / 10,
                    activeWorkers: t.activeWorkers.length
                }))
            }
        });

    } catch (error: any) {
        console.error("Workforce Analytics Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
