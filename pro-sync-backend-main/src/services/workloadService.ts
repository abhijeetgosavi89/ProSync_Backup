// Workload Suggestion Service
// 100% Local algorithm - No API calls needed

import Employee from '../models/employeeModel/employee.model';
import Task from '../models/taskModel/task.model';
import mongoose from 'mongoose';

interface EmployeeSuggestion {
    employeeId: string;
    name: string;
    initials: string;
    color: string;
    score: number;
    currentLoad: number;
    utilizationPercent: number;
    reasons: string[];
}

interface SuggestionRequest {
    taskType: 'Drafter' | 'QC' | 'Leader';
    estimatedHours: number;
    projectType?: string;
    priority?: string;
}

/**
 * Suggest employees for task assignment based on multiple factors
 * Returns ranked list with scores and reasons
 */
export async function suggestEmployees(request: SuggestionRequest): Promise<EmployeeSuggestion[]> {
    const { taskType, estimatedHours, projectType, priority } = request;

    // Get all active employees with their current workload
    const employees = await Employee.aggregate([
        { $match: { isDeleted: false } },
        {
            $lookup: {
                from: 'tasks',
                let: { empId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: { $in: ['$$empId', '$employee.employeeId'] },
                            draftingStatus: { $in: ['In Progress', 'Not Started'] },
                            isDeleted: false
                        }
                    },
                    {
                        $project: {
                            draftingHours: 1,
                            qcHours: 1,
                            priority: 1,
                            difficultyLevel: 1
                        }
                    }
                ],
                as: 'activeTasks'
            }
        },
        {
            $lookup: {
                from: 'tasks',
                let: { empId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: { $in: ['$$empId', '$employee.employeeId'] },
                            isTaskDelivered: true,
                            isDeleted: false
                        }
                    },
                    {
                        $project: {
                            totalErrorCount: 1,
                            draftingHours: 1
                        }
                    }
                ],
                as: 'completedTasks'
            }
        },
        {
            $lookup: {
                from: 'leaves',
                let: { empId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ['$employee', '$$empId'] },
                            status: 'Approved',
                            from: { $lte: new Date() },
                            to: { $gte: new Date() }
                        }
                    }
                ],
                as: 'currentLeave'
            }
        },
        {
            $addFields: {
                isOnLeave: { $gt: [{ $size: '$currentLeave' }, 0] },
                activeTaskCount: { $size: '$activeTasks' },
                currentLoad: {
                    $reduce: {
                        input: '$activeTasks',
                        initialValue: 0,
                        in: { $add: ['$$value', { $add: ['$$this.draftingHours', '$$this.qcHours'] }] }
                    }
                },
                totalCompleted: { $size: '$completedTasks' },
                totalErrors: {
                    $reduce: {
                        input: '$completedTasks',
                        initialValue: 0,
                        in: { $add: ['$$value', '$$this.totalErrorCount'] }
                    }
                }
            }
        },
        {
            $addFields: {
                utilizationPercent: {
                    $multiply: [{ $divide: ['$currentLoad', 45] }, 100] // 45 hours = 100%
                },
                errorRate: {
                    $cond: [
                        { $eq: ['$totalCompleted', 0] },
                        0,
                        { $multiply: [{ $divide: ['$totalErrors', '$totalCompleted'] }, 100] }
                    ]
                }
            }
        },
        {
            $match: {
                isOnLeave: false // Exclude employees on leave
            }
        },
        {
            $project: {
                firstName: 1,
                lastName: 1,
                initials: 1,
                color: 1,
                designation: 1,
                department: 1,
                activeTaskCount: 1,
                currentLoad: 1,
                utilizationPercent: 1,
                totalCompleted: 1,
                errorRate: 1
            }
        }
    ]);

    // Calculate score for each employee
    const suggestions: EmployeeSuggestion[] = employees.map(emp => {
        const { score, reasons } = calculateScore(emp, taskType, estimatedHours, priority);

        return {
            employeeId: emp._id.toString(),
            name: `${emp.firstName} ${emp.lastName}`,
            initials: emp.initials || `${emp.firstName?.[0] || ''}${emp.lastName?.[0] || ''}`,
            color: emp.color || '#6366f1',
            score: Math.round(score),
            currentLoad: Math.round(emp.currentLoad || 0),
            utilizationPercent: Math.round(emp.utilizationPercent || 0),
            reasons
        };
    });

    // Sort by score (highest first)
    suggestions.sort((a, b) => b.score - a.score);

    // Return top 5 suggestions
    return suggestions.slice(0, 5);
}

/**
 * Calculate fitness score for an employee
 */
function calculateScore(
    employee: any,
    taskType: string,
    estimatedHours: number,
    priority?: string
): { score: number; reasons: string[] } {
    let score = 100;
    const reasons: string[] = [];

    // 1. Workload factor (40% weight)
    const utilization = employee.utilizationPercent || 0;
    if (utilization < 50) {
        score += 20;
        reasons.push('🟢 Low workload');
    } else if (utilization < 80) {
        score += 5;
        reasons.push('🟡 Moderate workload');
    } else {
        score -= 30;
        reasons.push('🔴 High workload');
    }

    // 2. Skill/Role match (25% weight)
    if (employee.designation?.toLowerCase().includes(taskType.toLowerCase())) {
        score += 25;
        reasons.push(`✅ ${taskType} specialist`);
    }

    // 3. Quality factor (20% weight)
    const errorRate = employee.errorRate || 0;
    if (errorRate < 2) {
        score += 20;
        reasons.push('⭐ Excellent quality');
    } else if (errorRate < 5) {
        score += 10;
        reasons.push('👍 Good quality');
    } else if (errorRate > 10) {
        score -= 15;
        reasons.push('⚠️ Quality concerns');
    }

    // 4. Experience factor (15% weight)
    const completed = employee.totalCompleted || 0;
    if (completed > 100) {
        score += 15;
        reasons.push('🏅 Experienced');
    } else if (completed > 50) {
        score += 10;
    } else if (completed < 10) {
        score -= 5;
        reasons.push('🆕 New employee');
    }

    // 5. Priority handling
    if (priority === 'Urgent' && utilization > 70) {
        score -= 20;
        reasons.push('⚡ Too busy for urgent task');
    }

    // Ensure score is between 0-100
    score = Math.max(0, Math.min(100, score));

    return { score, reasons };
}

/**
 * Get quick workload summary for dashboard
 */
export async function getWorkloadSummary(): Promise<{
    overloaded: number;
    balanced: number;
    underutilized: number;
    onLeave: number;
}> {
    const employees = await Employee.aggregate([
        { $match: { isDeleted: false } },
        {
            $lookup: {
                from: 'tasks',
                let: { empId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: { $in: ['$$empId', '$employee.employeeId'] },
                            draftingStatus: { $in: ['In Progress', 'Not Started'] }
                        }
                    }
                ],
                as: 'activeTasks'
            }
        },
        {
            $lookup: {
                from: 'leaves',
                let: { empId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ['$employee', '$$empId'] },
                            status: 'Approved',
                            from: { $lte: new Date() },
                            to: { $gte: new Date() }
                        }
                    }
                ],
                as: 'currentLeave'
            }
        },
        {
            $addFields: {
                isOnLeave: { $gt: [{ $size: '$currentLeave' }, 0] },
                taskCount: { $size: '$activeTasks' }
            }
        },
        {
            $group: {
                _id: null,
                overloaded: { $sum: { $cond: [{ $and: [{ $not: '$isOnLeave' }, { $gte: ['$taskCount', 5] }] }, 1, 0] } },
                balanced: { $sum: { $cond: [{ $and: [{ $not: '$isOnLeave' }, { $gte: ['$taskCount', 2] }, { $lt: ['$taskCount', 5] }] }, 1, 0] } },
                underutilized: { $sum: { $cond: [{ $and: [{ $not: '$isOnLeave' }, { $lt: ['$taskCount', 2] }] }, 1, 0] } },
                onLeave: { $sum: { $cond: ['$isOnLeave', 1, 0] } }
            }
        }
    ]);

    return employees[0] || { overloaded: 0, balanced: 0, underutilized: 0, onLeave: 0 };
}

export default { suggestEmployees, getWorkloadSummary };
