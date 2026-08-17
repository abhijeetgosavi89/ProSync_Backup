import mongoose from 'mongoose';
import Task from '../models/taskModel/task.model';
import Employee from '../models/employeeModel/employee.model';
import OrderType from '../models/orderTypeModel/orderType.model';

/**
 * 📊 Productivity & Lifecycle Report Service
 * 
 * Provides analytics for task lifecycle management:
 * - Productivity Report: Per-employee estimated vs actual variance + speed score
 * - Bottleneck Report: Stage dwell times with recommendations
 * - Lifecycle Stage Distribution: Task distribution across 7 stages
 * - Acknowledgment Response Analytics: Employee response times
 */

const STAGE_LABELS: Record<number, string> = {
    1: 'Assigned – Awaiting Acknowledgment',
    2: 'In Progress – Task Leader Working',
    3: 'Review 1 – Initial QC by TL',
    4: 'Review 2 – QC Member Review',
    5: 'QC Complete – Comments Updated',
    6: 'Final Review – Awaiting Upload',
    7: 'Delivered – Sent to Client',
};

// ─── PRODUCTIVITY REPORT ────────────────────────────────────────────────────

/**
 * Per-employee productivity analytics within a date range.
 * Returns: speed scores, variance, category breakdowns, acknowledgment response times
 */
export async function getProductivityReport(body: {
    startDate?: string;
    endDate?: string;
    employeeIds?: string[];
    orderTypeIds?: string[];
}) {
    try {
        const { startDate, endDate, employeeIds, orderTypeIds } = body;

        // Build query
        const query: any = {};
        if (startDate || endDate) {
            query.assignedDate = {};
            if (startDate) query.assignedDate.$gte = new Date(startDate);
            if (endDate) query.assignedDate.$lte = new Date(endDate);
        }
        if (orderTypeIds?.length) {
            query.orderType = { $in: orderTypeIds.map(id => new mongoose.Types.ObjectId(id)) };
        }

        // Fetch tasks with lifecycle data
        const tasks = await Task.find(query)
            .populate('orderType', 'orderTypeName taskCategories')
            .populate('project', 'projectName projectNumber')
            .lean();

        // Build per-employee metrics
        const employeeMetrics: Record<string, {
            employeeId: string;
            employeeName: string;
            workType: string;
            tasks: Array<{
                taskId: string;
                projectName: string;
                orderType: string;
                estimatedHours: number;
                actualHours: number;
                variance: number;
                speedScore: number;
                stage: number;
                stageLabel: string;
                categoryBreakdown: Array<{
                    name: string;
                    estimated: number;
                    actual: number;
                    variance: number;
                }>;
            }>;
            totalEstimatedHours: number;
            totalActualHours: number;
            totalVariance: number;
            avgSpeedScore: number;
            avgAcknowledgmentResponseMinutes: number;
            taskCount: number;
        }> = {};

        for (const task of tasks) {
            const orderType = task.orderType as any;
            const projectName = (task as any).project?.projectName || 'Unknown';
            const categoryDefaults = (orderType?.taskCategories || []) as any[];

            // Calculate estimated hours from order type categories
            const estimatedTotal = categoryDefaults.reduce((sum: number, c: any) => sum + (c.defaultHours || 0), 0);

            // Process each employee on the task
            for (const emp of (task.employee || []) as any[]) {
                if (employeeIds?.length && !employeeIds.includes(emp.employeeId?.toString() || emp._id?.toString() || '')) {
                    continue;
                }

                const empId = emp.employeeId?.toString() || emp._id?.toString() || 'unknown';
                const empName = emp.name || 'Unknown';

                if (!employeeMetrics[empId]) {
                    employeeMetrics[empId] = {
                        employeeId: empId,
                        employeeName: empName,
                        workType: emp.workType || 'Unknown',
                        tasks: [],
                        totalEstimatedHours: 0,
                        totalActualHours: 0,
                        totalVariance: 0,
                        avgSpeedScore: 0,
                        avgAcknowledgmentResponseMinutes: 0,
                        taskCount: 0,
                    };
                }

                // Calculate actual hours for this employee on this task
                const empActualHours = (task.actualHourLogs || [])
                    .filter((log: any) => log.loggedBy?.toString() === empId)
                    .reduce((sum: number, log: any) => sum + (log.hours || 0), 0);

                // Per-category breakdown
                const categoryBreakdown = categoryDefaults.map((cat: any) => {
                    const catActual = (task.actualHourLogs || [])
                        .filter((log: any) => log.category === cat.name && log.loggedBy?.toString() === empId)
                        .reduce((sum: number, log: any) => sum + (log.hours || 0), 0);
                    return {
                        name: cat.name,
                        estimated: cat.defaultHours || 0,
                        actual: catActual,
                        variance: catActual - (cat.defaultHours || 0),
                    };
                });

                const variance = empActualHours - estimatedTotal;
                const speedScore = estimatedTotal > 0 ? Math.round((estimatedTotal / Math.max(empActualHours, 0.1)) * 100) : 0;
                const currentStage = (task as any).taskLifecycleStage?.stage || 1;

                employeeMetrics[empId].tasks.push({
                    taskId: (task as any)._id.toString(),
                    projectName,
                    orderType: orderType?.orderTypeName || 'Unknown',
                    estimatedHours: estimatedTotal,
                    actualHours: empActualHours,
                    variance,
                    speedScore,
                    stage: currentStage,
                    stageLabel: STAGE_LABELS[currentStage] || 'Unknown',
                    categoryBreakdown,
                });

                employeeMetrics[empId].totalEstimatedHours += estimatedTotal;
                employeeMetrics[empId].totalActualHours += empActualHours;
                employeeMetrics[empId].totalVariance += variance;
                employeeMetrics[empId].taskCount += 1;
            }

            // Acknowledgment response times
            for (const ack of (task.acknowledgments || [])) {
                const empId = ack.employeeId?.toString();
                if (empId && employeeMetrics[empId] && ack.responseTimeMinutes != null) {
                    const current = employeeMetrics[empId];
                    const curTotal = current.avgAcknowledgmentResponseMinutes * (current.taskCount - 1);
                    current.avgAcknowledgmentResponseMinutes = Math.round((curTotal + ack.responseTimeMinutes) / current.taskCount);
                }
            }
        }

        // Compute averages and rank
        const employees = Object.values(employeeMetrics).map(emp => ({
            ...emp,
            avgSpeedScore: emp.totalEstimatedHours > 0
                ? Math.round((emp.totalEstimatedHours / Math.max(emp.totalActualHours, 0.1)) * 100)
                : 0,
            extraCapacityHours: Math.max(0, emp.totalEstimatedHours - emp.totalActualHours),
        }));

        // Sort by speed score descending (best performers first)
        employees.sort((a, b) => b.avgSpeedScore - a.avgSpeedScore);

        // Assign rank
        const rankedEmployees = employees.map((emp, i) => ({ ...emp, rank: i + 1 }));

        return {
            success: true,
            data: {
                employees: rankedEmployees,
                summary: {
                    totalTasks: tasks.length,
                    totalEmployees: rankedEmployees.length,
                    avgSpeedScore: rankedEmployees.length > 0
                        ? Math.round(rankedEmployees.reduce((s, e) => s + e.avgSpeedScore, 0) / rankedEmployees.length)
                        : 0,
                    totalEstimatedHours: rankedEmployees.reduce((s, e) => s + e.totalEstimatedHours, 0),
                    totalActualHours: rankedEmployees.reduce((s, e) => s + e.totalActualHours, 0),
                },
            },
        };
    } catch (error: any) {
        console.error('Error generating productivity report:', error);
        return { success: false, message: error.message || 'Failed to generate productivity report' };
    }
}


// ─── BOTTLENECK REPORT ──────────────────────────────────────────────────────

/**
 * Aggregate stage dwell times across tasks, identify bottleneck stages,
 * and generate recommendations.
 */
export async function getBottleneckReport(body: {
    startDate?: string;
    endDate?: string;
    orderTypeIds?: string[];
    thresholdMultiplier?: number; // default 2x
}) {
    try {
        const { startDate, endDate, orderTypeIds, thresholdMultiplier = 2 } = body;

        const query: any = {};
        if (startDate || endDate) {
            query.assignedDate = {};
            if (startDate) query.assignedDate.$gte = new Date(startDate);
            if (endDate) query.assignedDate.$lte = new Date(endDate);
        }
        if (orderTypeIds?.length) {
            query.orderType = { $in: orderTypeIds.map(id => new mongoose.Types.ObjectId(id)) };
        }

        // Only tasks with stage history
        query['stageHistory.0'] = { $exists: true };

        const tasks = await Task.find(query)
            .select('stageHistory taskLifecycleStage employee project')
            .populate('project', 'projectName')
            .lean();

        // Aggregate dwell times per stage
        const stages: Record<number, {
            stage: number;
            label: string;
            totalDwellMinutes: number;
            count: number;
            avgDwellMinutes: number;
            maxDwellMinutes: number;
            employeeDwellTimes: Record<string, { name: string; totalMinutes: number; count: number }>;
        }> = {};

        for (let s = 1; s <= 7; s++) {
            stages[s] = {
                stage: s,
                label: STAGE_LABELS[s],
                totalDwellMinutes: 0,
                count: 0,
                avgDwellMinutes: 0,
                maxDwellMinutes: 0,
                employeeDwellTimes: {},
            };
        }

        for (const task of tasks) {
            for (const sh of (task.stageHistory || [])) {
                const dwell = sh.dwellTimeMinutes || 0;
                const stageNum = sh.stage;
                if (stageNum >= 1 && stageNum <= 7 && dwell > 0) {
                    stages[stageNum].totalDwellMinutes += dwell;
                    stages[stageNum].count += 1;
                    if (dwell > stages[stageNum].maxDwellMinutes) {
                        stages[stageNum].maxDwellMinutes = dwell;
                    }

                    // Track per-employee dwell at this stage
                    const advancedBy = sh.advancedBy?.toString();
                    const advancedByName = sh.advancedByName || 'Unknown';
                    if (advancedBy) {
                        if (!stages[stageNum].employeeDwellTimes[advancedBy]) {
                            stages[stageNum].employeeDwellTimes[advancedBy] = {
                                name: advancedByName,
                                totalMinutes: 0,
                                count: 0,
                            };
                        }
                        stages[stageNum].employeeDwellTimes[advancedBy].totalMinutes += dwell;
                        stages[stageNum].employeeDwellTimes[advancedBy].count += 1;
                    }
                }
            }
        }

        // Compute averages
        const stageResults = Object.values(stages).map(s => ({
            ...s,
            avgDwellMinutes: s.count > 0 ? Math.round(s.totalDwellMinutes / s.count) : 0,
            avgDwellHours: s.count > 0 ? +(s.totalDwellMinutes / s.count / 60).toFixed(1) : 0,
            maxDwellHours: +(s.maxDwellMinutes / 60).toFixed(1),
            topEmployees: Object.values(s.employeeDwellTimes)
                .map(e => ({
                    ...e,
                    avgMinutes: e.count > 0 ? Math.round(e.totalMinutes / e.count) : 0,
                }))
                .sort((a, b) => b.avgMinutes - a.avgMinutes)
                .slice(0, 5),
        }));

        // Identify bottlenecks (stages with avg dwell > threshold * overall average)
        const overallAvgDwell = stageResults.reduce((s, st) => s + st.avgDwellMinutes, 0) / Math.max(stageResults.filter(s => s.count > 0).length, 1);

        const bottleneckThreshold = overallAvgDwell * thresholdMultiplier;
        const bottleneckStages = stageResults
            .filter(s => s.count > 0 && s.avgDwellMinutes > bottleneckThreshold)
            .sort((a, b) => b.avgDwellMinutes - a.avgDwellMinutes);

        // Generate recommendations
        const recommendations: string[] = [];
        for (const bottleneck of bottleneckStages) {
            const avgHours = bottleneck.avgDwellHours;
            if (bottleneck.stage === 4) {
                recommendations.push(
                    `Stage 4 (QC Review) averages ${avgHours}h — consider adding more QC members or distributing QC workload`
                );
            } else if (bottleneck.stage === 1) {
                recommendations.push(
                    `Stage 1 (Acknowledgment) averages ${avgHours}h — employees may not be checking notifications promptly`
                );
            } else if (bottleneck.stage === 6) {
                recommendations.push(
                    `Stage 6 (Final Review) averages ${avgHours}h — upload/delivery process may need streamlining`
                );
            } else {
                recommendations.push(
                    `Stage ${bottleneck.stage} (${bottleneck.label}) averages ${avgHours}h — above ${thresholdMultiplier}x the overall average of ${+(overallAvgDwell / 60).toFixed(1)}h`
                );
            }
        }

        // Lifecycle stage distribution (current)
        const stageDistribution: Record<number, number> = {};
        for (let s = 1; s <= 7; s++) stageDistribution[s] = 0;
        for (const task of tasks) {
            const currentStage = (task as any).taskLifecycleStage?.stage || 1;
            stageDistribution[currentStage] = (stageDistribution[currentStage] || 0) + 1;
        }

        return {
            success: true,
            data: {
                stages: stageResults,
                bottleneckStages: bottleneckStages.map(b => ({
                    stage: b.stage,
                    label: b.label,
                    avgDwellHours: b.avgDwellHours,
                    maxDwellHours: b.maxDwellHours,
                    tasksAnalyzed: b.count,
                })),
                recommendations,
                stageDistribution: Object.entries(stageDistribution).map(([stage, count]) => ({
                    stage: parseInt(stage),
                    label: STAGE_LABELS[parseInt(stage)],
                    count,
                    percentage: tasks.length > 0 ? Math.round((count / tasks.length) * 100) : 0,
                })),
                summary: {
                    totalTasksAnalyzed: tasks.length,
                    overallAvgDwellHours: +(overallAvgDwell / 60).toFixed(1),
                    bottleneckCount: bottleneckStages.length,
                },
            },
        };
    } catch (error: any) {
        console.error('Error generating bottleneck report:', error);
        return { success: false, message: error.message || 'Failed to generate bottleneck report' };
    }
}


// ─── ACKNOWLEDGMENT RESPONSE ANALYTICS ──────────────────────────────────────

/**
 * Analytics on employee acknowledgment response times across tasks.
 */
export async function getAcknowledgmentAnalytics(body: {
    startDate?: string;
    endDate?: string;
}) {
    try {
        const { startDate, endDate } = body;

        const query: any = { 'acknowledgments.0': { $exists: true } };
        if (startDate || endDate) {
            query.assignedDate = {};
            if (startDate) query.assignedDate.$gte = new Date(startDate);
            if (endDate) query.assignedDate.$lte = new Date(endDate);
        }

        const tasks = await Task.find(query)
            .select('acknowledgments project')
            .populate('project', 'projectName')
            .lean();

        const employeeResponseTimes: Record<string, {
            employeeName: string;
            totalResponseMinutes: number;
            count: number;
            fastest: number;
            slowest: number;
        }> = {};

        for (const task of tasks) {
            for (const ack of (task.acknowledgments || [])) {
                const empId = ack.employeeId?.toString();
                if (!empId || ack.responseTimeMinutes == null) continue;

                if (!employeeResponseTimes[empId]) {
                    employeeResponseTimes[empId] = {
                        employeeName: ack.employeeName,
                        totalResponseMinutes: 0,
                        count: 0,
                        fastest: Infinity,
                        slowest: 0,
                    };
                }

                const data = employeeResponseTimes[empId];
                data.totalResponseMinutes += ack.responseTimeMinutes;
                data.count += 1;
                if (ack.responseTimeMinutes < data.fastest) data.fastest = ack.responseTimeMinutes;
                if (ack.responseTimeMinutes > data.slowest) data.slowest = ack.responseTimeMinutes;
            }
        }

        const employees = Object.entries(employeeResponseTimes)
            .map(([id, data]) => ({
                employeeId: id,
                employeeName: data.employeeName,
                avgResponseMinutes: data.count > 0 ? Math.round(data.totalResponseMinutes / data.count) : 0,
                fastest: data.fastest === Infinity ? 0 : data.fastest,
                slowest: data.slowest,
                totalAcknowledgments: data.count,
            }))
            .sort((a, b) => a.avgResponseMinutes - b.avgResponseMinutes); // Fastest responders first

        return {
            success: true,
            data: {
                employees,
                summary: {
                    totalAcknowledgments: employees.reduce((s, e) => s + e.totalAcknowledgments, 0),
                    avgResponseMinutes: employees.length > 0
                        ? Math.round(employees.reduce((s, e) => s + e.avgResponseMinutes, 0) / employees.length)
                        : 0,
                    totalTasksAnalyzed: tasks.length,
                },
            },
        };
    } catch (error: any) {
        console.error('Error generating acknowledgment analytics:', error);
        return { success: false, message: error.message || 'Failed to generate acknowledgment analytics' };
    }
}
