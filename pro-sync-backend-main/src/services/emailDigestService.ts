import { EmailDigestConfig, EmailDigestLog, IEmailDigestConfig, DigestDefinition } from '../models/emailDigestModel/emailDigest.model';
import Employee from '../models/employeeModel/employee.model';
import Task from '../models/taskModel/task.model';
import mongoose from 'mongoose';
import Leave from '../models/leaveModel/leaveModel';
// @ts-ignore - nodemailer types optional
import nodemailer from 'nodemailer';
import moment from 'moment-timezone';
import logger from '../utils/logger';
import { istStartOfDay } from '../utils/istTime';

// ... (existing code helpers)


const getCompletionFromStatus = (status: string): number => {
    switch (status) {
        case 'Completed': return 100;
        case 'Quality Check Done': return 90;
        case 'Designer QC Done': return 80;
        case 'Submitted to QC': return 70;
        case 'Hold by QC': return 60;
        case 'On Progress': return 40;
        case 'Assigned': return 10;
        default: return 0;
    }
};

// Helper to get work hours from task employees
const getTaskWorkHours = (task: any): number => {
    if (!task.employee || !Array.isArray(task.employee)) return 0;
    return task.employee.reduce((total: number, emp: any) => {
        const empHours = emp.workLogs?.reduce((sum: number, log: any) => sum + (log.hours || 0), 0) || 0;
        return total + empHours;
    }, 0);
};

/**
 * Email Digest Service
 * Handles generation, scheduling, and sending of email digests
 */

// Email transporter
const createTransporter = () => {
    return nodemailer.createTransport({
        service: 'Gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });
};

// ============================================
// DIGEST DATA AGGREGATION
// ============================================

interface DailyDigestData {
    userName: string;
    date: string;
    activeTasks: number;
    overdueTasks: number;
    completedYesterday: number;
    priorityTasks: Array<{
        projectName: string;
        projectNumber: string;
        clientName: string;
        dueDate: string;
        progress: number;
        priorityColor: string;
        progressColor: string;
    }>;
    upcomingDeadlines: Array<{
        projectName: string;
        dueDate: string;
    }>;
    leaveBalance: {
        casual: number;
        sick: number;
        earned: number;
    };
    dashboardUrl: string;
    unsubscribeUrl: string;
}

interface WeeklyDigestData {
    userName: string;
    weekStart: string;
    weekEnd: string;
    tasksCompleted: number;
    completedTrend: number;
    averageCompletion: number;
    totalHoursLogged: number;
    overdueCount: number;
    teamMembers?: Array<{
        name: string;
        initials: string;
        role: string;
        tasksDone: number;
        hoursLogged: number;
        efficiency: number;
        efficiencyColor: string;
        trendEmoji: string;
        avatarColor: string;
    }>;
    alerts: string[];
    recommendations: string[];
    dashboardUrl: string;
    unsubscribeUrl: string;
}

/**
 * Gather data for daily digest
 */
export const gatherDailyDigestData = async (
    userId: string,
    config: IEmailDigestConfig
): Promise<DailyDigestData> => {
    const employee = await Employee.findById(userId);
    if (!employee) {
        throw new Error('Employee not found');
    }

    const today = moment().startOf('day');
    const yesterday = moment().subtract(1, 'day').startOf('day');
    const threeDaysFromNow = moment().add(3, 'days').endOf('day');

    // Get user's tasks
    const userTasks = await Task.find({
        'employee._id': userId,
        isDeleted: false
    }).lean();

    // Active tasks (not completed)
    const activeTasks = userTasks.filter(t => t.draftingStatus !== 'Completed');

    // Overdue tasks
    const overdueTasks = activeTasks.filter(t => {
        const dueDate = moment(t.revisedDueDate || t.dueDateByClient);
        return dueDate.isBefore(today);
    });

    // Completed yesterday (use updatedAt as completion timestamp)
    const completedYesterday = userTasks.filter(t => {
        return t.draftingStatus === 'Completed' &&
            moment(t.updatedAt).isBetween(yesterday, today);
    });

    // Priority tasks (top 5 by due date, not completed)
    const priorityTasks = activeTasks
        .sort((a, b) => {
            const dateA = new Date(a.revisedDueDate || a.dueDateByClient || '9999-12-31');
            const dateB = new Date(b.revisedDueDate || b.dueDateByClient || '9999-12-31');
            return dateA.getTime() - dateB.getTime();
        })
        .slice(0, 5)
        .map(t => {
            const progress = getCompletionFromStatus(t.draftingStatus);
            return {
                projectName: t.project?.projectName || 'Unnamed Project',
                projectNumber: t.project?.projectNumber || '',
                clientName: t.project?.clientName || 'Unknown Client',
                dueDate: (t.revisedDueDate || t.dueDateByClient) ? moment(t.revisedDueDate || t.dueDateByClient).format('MMM DD, YYYY') : 'No due date',
                progress,
                priorityColor: getPriorityColor(t.priority),
                progressColor: getProgressColor(progress)
            };
        });

    // Upcoming deadlines (next 3 days)
    const upcomingDeadlines = activeTasks
        .filter(t => {
            const dueDate = moment(t.revisedDueDate || t.dueDateByClient);
            return dueDate.isBetween(today, threeDaysFromNow);
        })
        .map(t => ({
            projectName: t.project?.projectName || 'Unnamed Project',
            dueDate: (t.revisedDueDate || t.dueDateByClient) ? moment(t.revisedDueDate || t.dueDateByClient).format('MMM DD') : 'N/A'
        }));

    // Leave balance
    const leaves = await Leave.find({
        employeeId: userId,
        status: 'Approved',
        isDeleted: false
    });

    const leaveBalance = {
        casual: 12 - leaves.filter(l => l.type?.includes('Casual')).length,
        sick: 6 - leaves.filter(l => l.type?.includes('Sick')).length,
        earned: 15 - leaves.filter(l => l.type?.includes('Earned')).length
    };

    return {
        userName: `${employee.firstName} ${employee.lastName}`,
        date: moment().format('dddd, MMMM DD, YYYY'),
        activeTasks: activeTasks.length,
        overdueTasks: overdueTasks.length,
        completedYesterday: completedYesterday.length,
        priorityTasks,
        upcomingDeadlines,
        leaveBalance,
        dashboardUrl: `${process.env.FRONTEND_URL || 'https://prosync.com'}/employee`,
        unsubscribeUrl: `${process.env.FRONTEND_URL || 'https://prosync.com'}/settings/notifications`
    };
};

/**
 * Gather data for weekly digest (manager version includes team data)
 */
export const gatherWeeklyDigestData = async (
    userId: string,
    config: IEmailDigestConfig,
    /**
     * Reporting window. Monthly digests reuse this gatherer over a month-long
     * range rather than duplicating every aggregation below — the shape of the
     * data is identical, only the boundaries differ.
     */
    period: 'week' | 'month' = 'week'
): Promise<WeeklyDigestData> => {
    const employee = await Employee.findById(userId);
    if (!employee) {
        throw new Error('Employee not found');
    }

    // Variable names say "week" for historical reasons; they hold the selected
    // period and the equivalent previous period used for the trend comparison.
    const unit = period === 'month' ? 'month' : 'isoWeek';
    const step = period === 'month' ? 'month' : 'week';

    const weekStart = moment().startOf(unit as any);
    const weekEnd = moment().endOf(unit as any);
    const lastWeekStart = moment().subtract(1, step as any).startOf(unit as any);
    const lastWeekEnd = moment().subtract(1, step as any).endOf(unit as any);

    // Get user's tasks for this week
    const currentWeekTasks = await Task.find({
        'employee._id': userId,
        updatedAt: { $gte: weekStart.toDate(), $lte: weekEnd.toDate() },
        isDeleted: false
    }).lean();

    const lastWeekTasks = await Task.find({
        'employee._id': userId,
        updatedAt: { $gte: lastWeekStart.toDate(), $lte: lastWeekEnd.toDate() },
        isDeleted: false
    }).lean();

    const completedThisWeek = currentWeekTasks.filter(t => t.draftingStatus === 'Completed').length;
    const completedLastWeek = lastWeekTasks.filter(t => t.draftingStatus === 'Completed').length;
    const trend = completedLastWeek > 0
        ? Math.round(((completedThisWeek - completedLastWeek) / completedLastWeek) * 100)
        : 0;

    // Calculate hours logged (sum of all worklog hours from employees)
    const totalHours = currentWeekTasks.reduce((sum, task) => {
        return sum + getTaskWorkHours(task);
    }, 0);

    // Overdue tasks
    const overdueTasks = currentWeekTasks.filter(t => {
        return t.draftingStatus !== 'Completed' &&
            (t.revisedDueDate || t.dueDateByClient) &&
            moment(t.revisedDueDate || t.dueDateByClient).isBefore(moment());
    });

    // Average completion based on drafting status
    const avgCompletion = currentWeekTasks.length > 0
        ? Math.round(currentWeekTasks.reduce((sum, t) => sum + getCompletionFromStatus(t.draftingStatus), 0) / currentWeekTasks.length)
        : 0;

    // For managers, include team data
    let teamMembers: WeeklyDigestData['teamMembers'] = undefined;
    if (config.role === 'manager' || config.role === 'admin' || config.role === 'super-admin') {
        // Get team members in same department
        const teamEmployees = await Employee.find({
            department: employee.department,
            _id: { $ne: userId },
            isDeleted: false
        }).limit(10);

        teamMembers = await Promise.all(teamEmployees.map(async (member) => {
            const memberTasks = await Task.find({
                'employee._id': member._id,
                updatedAt: { $gte: weekStart.toDate(), $lte: weekEnd.toDate() },
                isDeleted: false
            }).lean();

            const memberCompleted = memberTasks.filter(t => t.draftingStatus === 'Completed').length;
            const memberHours = memberTasks.reduce((sum, task) => {
                return sum + getTaskWorkHours(task);
            }, 0);

            const efficiency = memberTasks.length > 0
                ? Math.round((memberCompleted / memberTasks.length) * 100)
                : 0;

            return {
                name: `${member.firstName} ${member.lastName}`,
                initials: `${member.firstName?.[0] || ''}${member.lastName?.[0] || ''}`,
                role: member.designation || 'Employee',
                tasksDone: memberCompleted,
                hoursLogged: memberHours,
                efficiency,
                efficiencyColor: efficiency >= 80 ? '#22c55e' : efficiency >= 50 ? '#f59e0b' : '#ef4444',
                trendEmoji: efficiency >= 80 ? '🚀' : efficiency >= 50 ? '→' : '⚠️',
                avatarColor: getRandomColor(member._id.toString())
            };
        }));
    }

    // Generate alerts
    const alerts: string[] = [];
    if (overdueTasks.length > 0) {
        alerts.push(`${overdueTasks.length} task(s) are overdue and need attention`);
    }
    if (avgCompletion < 50) {
        alerts.push(`Average task completion is below 50% - consider reviewing workload`);
    }

    // Generate recommendations
    const recommendations: string[] = [];
    if (completedThisWeek > completedLastWeek) {
        recommendations.push(`Great progress! You completed ${completedThisWeek - completedLastWeek} more tasks than last week`);
    }
    if (totalHours > 45) {
        recommendations.push(`High workload detected (${totalHours}h). Consider delegating some tasks`);
    }

    return {
        userName: `${employee.firstName} ${employee.lastName}`,
        weekStart: weekStart.format('MMM DD'),
        weekEnd: weekEnd.format('MMM DD, YYYY'),
        tasksCompleted: completedThisWeek,
        completedTrend: trend,
        averageCompletion: avgCompletion,
        totalHoursLogged: Math.round(totalHours),
        overdueCount: overdueTasks.length,
        teamMembers,
        alerts,
        recommendations,
        dashboardUrl: `${process.env.FRONTEND_URL || 'https://prosync.com'}/dashboard`,
        unsubscribeUrl: `${process.env.FRONTEND_URL || 'https://prosync.com'}/settings/notifications`
    };
};

// ============================================
// EMAIL TEMPLATE GENERATORS
// ============================================

/**
 * Generate daily digest HTML email
 */
export const generateDailyDigestEmail = (data: DailyDigestData): string => {
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Daily Digest - PROSync</title>
</head>
<body style="margin: 0; padding: 20px; background-color: #f1f5f9; font-family: 'Inter', -apple-system, sans-serif;">
    <div style="max-width: 600px; margin: auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
        
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 24px;">☀️ Good Morning, ${data.userName}!</h1>
            <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0; font-size: 14px;">
                Here's your daily briefing for ${data.date}
            </p>
        </div>
        
        <!-- Quick Stats -->
        <div style="display: flex; background: #f8fafc; padding: 20px; border-bottom: 1px solid #e2e8f0;">
            <div style="flex: 1; text-align: center; border-right: 1px solid #e2e8f0;">
                <div style="font-size: 28px; font-weight: bold; color: #3b82f6;">${data.activeTasks}</div>
                <div style="color: #64748b; font-size: 12px;">Active Tasks</div>
            </div>
            <div style="flex: 1; text-align: center; border-right: 1px solid #e2e8f0;">
                <div style="font-size: 28px; font-weight: bold; color: #ef4444;">${data.overdueTasks}</div>
                <div style="color: #64748b; font-size: 12px;">Overdue</div>
            </div>
            <div style="flex: 1; text-align: center;">
                <div style="font-size: 28px; font-weight: bold; color: #22c55e;">${data.completedYesterday}</div>
                <div style="color: #64748b; font-size: 12px;">Done Yesterday</div>
            </div>
        </div>
        
        <!-- Priority Tasks -->
        <div style="padding: 20px;">
            <h2 style="color: #1e293b; font-size: 18px; margin: 0 0 15px 0;">🎯 Today's Priority Tasks</h2>
            ${data.priorityTasks.length > 0 ? data.priorityTasks.map(task => `
            <div style="background: white; border-left: 4px solid ${task.priorityColor}; padding: 15px; margin-bottom: 10px; border-radius: 0 8px 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                <div style="font-weight: 600; color: #1e293b;">${task.projectName}</div>
                <div style="color: #64748b; font-size: 13px; margin-top: 5px;">
                    📅 Due: ${task.dueDate} • ${task.clientName}
                </div>
                <div style="margin-top: 10px;">
                    <div style="background: #e2e8f0; border-radius: 4px; height: 6px;">
                        <div style="background: ${task.progressColor}; width: ${task.progress}%; height: 100%; border-radius: 4px;"></div>
                    </div>
                    <span style="font-size: 11px; color: #64748b;">${task.progress}% complete</span>
                </div>
            </div>
            `).join('') : '<p style="color: #64748b; text-align: center;">No priority tasks for today! 🎉</p>'}
        </div>
        
        ${data.upcomingDeadlines.length > 0 ? `
        <!-- Upcoming Deadlines -->
        <div style="padding: 20px; background: #fef3c7; margin: 0 20px 20px; border-radius: 12px;">
            <h2 style="color: #92400e; font-size: 16px; margin: 0 0 10px 0;">⚠️ Upcoming Deadlines (Next 3 Days)</h2>
            <ul style="margin: 0; padding-left: 20px;">
                ${data.upcomingDeadlines.map(d => `
                <li style="color: #78350f; margin-bottom: 8px;">
                    <strong>${d.projectName}</strong> - Due ${d.dueDate}
                </li>
                `).join('')}
            </ul>
        </div>
        ` : ''}
        
        <!-- Leave Balance -->
        <div style="padding: 20px;">
            <h3 style="color: #1e293b; font-size: 14px; margin: 0 0 10px 0;">📊 Leave Balance</h3>
            <div style="display: flex; gap: 10px;">
                <div style="background: #dbeafe; padding: 10px 15px; border-radius: 8px; flex: 1; text-align: center;">
                    <div style="font-size: 18px; font-weight: bold; color: #1d4ed8;">${data.leaveBalance.casual}</div>
                    <div style="font-size: 11px; color: #3b82f6;">Casual</div>
                </div>
                <div style="background: #dcfce7; padding: 10px 15px; border-radius: 8px; flex: 1; text-align: center;">
                    <div style="font-size: 18px; font-weight: bold; color: #16a34a;">${data.leaveBalance.sick}</div>
                    <div style="font-size: 11px; color: #22c55e;">Sick</div>
                </div>
                <div style="background: #fef3c7; padding: 10px 15px; border-radius: 8px; flex: 1; text-align: center;">
                    <div style="font-size: 18px; font-weight: bold; color: #ca8a04;">${data.leaveBalance.earned}</div>
                    <div style="font-size: 11px; color: #eab308;">Earned</div>
                </div>
            </div>
        </div>
        
        <!-- CTA -->
        <div style="padding: 20px; text-align: center;">
            <a href="${data.dashboardUrl}" style="display: inline-block; background: linear-gradient(135deg, #667eea, #764ba2); color: white; padding: 12px 30px; border-radius: 8px; text-decoration: none; font-weight: 600;">
                Open Dashboard →
            </a>
        </div>
        
        <!-- Footer -->
        <div style="padding: 20px; background: #f1f5f9; text-align: center; border-top: 1px solid #e2e8f0;">
            <p style="color: #64748b; font-size: 12px; margin: 0;">
                You're receiving this because you subscribed to daily digests.
                <a href="${data.unsubscribeUrl}" style="color: #3b82f6;">Manage preferences</a>
            </p>
            <p style="color: #94a3b8; font-size: 11px; margin: 10px 0 0;">
                © ${new Date().getFullYear()} PROSync by Stepron Technologies
            </p>
        </div>
    </div>
</body>
</html>
    `;
};

// ============================================
// SEND FUNCTIONS
// ============================================

/**
 * Send daily digest email
 */
export const sendDailyDigest = async (config: IEmailDigestConfig, sharedTransporter?: any): Promise<boolean> => {
    try {
        if (!config.dailyDigest.enabled || config.globalUnsubscribe) {
            return false;
        }

        const data = await gatherDailyDigestData(config.userId.toString(), config);
        const html = generateDailyDigestEmail(data);

        const transporter = sharedTransporter || createTransporter();
        const mailOptions = {
            from: `"PROSync" <${process.env.EMAIL_USER}>`,
            to: config.email,
            subject: `☀️ Daily Digest - ${data.activeTasks} Active Tasks | ${moment().format('MMM DD')}`,
            html
        };

        await transporter.sendMail(mailOptions);

        // Log the sent email
        await EmailDigestLog.create({
            userId: config.userId,
            email: config.email,
            digestType: 'daily',
            subject: mailOptions.subject,
            templateUsed: 'daily_digest_v1',
            delivered: true,
            deliveredAt: new Date()
        });

        logger.info(`Daily digest sent to ${config.email}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send daily digest to ${config.email}:`, error);

        await EmailDigestLog.create({
            userId: config.userId,
            email: config.email,
            digestType: 'daily',
            subject: 'Daily Digest',
            delivered: false,
            bounced: true,
            bounceReason: (error as Error).message
        });

        return false;
    }
};

/**
 * Send weekly digest email
 */
/**
 * Monthly digest.
 *
 * Reuses the weekly gatherer and template over a month-long window. Previously
 * there was no monthly sender at all: `processDigestTrigger` routed monthly to
 * `sendWeeklyDigest`, so a digest labelled "monthly" contained one week of data.
 */
export const sendMonthlyDigest = async (
    config: IEmailDigestConfig,
    sharedTransporter?: any
): Promise<boolean> => {
    try {
        if (!config.monthlyDigest?.enabled || config.globalUnsubscribe) {
            return false;
        }

        const data = await gatherWeeklyDigestData(config.userId.toString(), config, 'month');
        const monthLabel = moment().format('MMMM YYYY');

        const transporter = sharedTransporter || createTransporter();
        const mailOptions = {
            from: `"PROSync" <${process.env.EMAIL_USER}>`,
            to: config.email,
            subject: `📈 Monthly Report - ${monthLabel} | ${data.tasksCompleted} Tasks Completed`,
            html: generateWeeklyDigestEmail({
                ...data,
                // The template shows this range in its header, so label it as the
                // month rather than leaving week-shaped copy on a monthly email.
                weekStart: moment().startOf('month').format('MMM D'),
                weekEnd: moment().endOf('month').format('MMM D, YYYY'),
            }),
        };

        await transporter.sendMail(mailOptions);

        await EmailDigestLog.create({
            userId: config.userId,
            email: config.email,
            digestType: 'monthly',
            subject: mailOptions.subject,
            templateUsed: 'monthly_digest_v1',
            delivered: true,
            deliveredAt: new Date(),
        });

        logger.info(`Monthly digest sent to ${config.email}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send monthly digest to ${config.email}:`, error);
        return false;
    }
};

/**
 * Weekly digest template.
 *
 * `gatherWeeklyDigestData` has always collected trends, hours, team efficiency,
 * alerts and recommendations — but the sender discarded all of it and mailed a
 * two-line placeholder. This renders the data that was already being computed.
 *
 * Table-based layout with inline CSS: Outlook's rendering engine ignores
 * `display: flex`, which is what the daily template uses for its stat row.
 */
export const generateWeeklyDigestEmail = (data: WeeklyDigestData): string => {
    const trendArrow = data.completedTrend > 0 ? '▲' : data.completedTrend < 0 ? '▼' : '■';
    const trendColour = data.completedTrend > 0 ? '#22c55e' : data.completedTrend < 0 ? '#ef4444' : '#64748b';

    const statCell = (value: string | number, label: string, colour: string) => `
        <td align="center" style="padding:16px 8px;border-right:1px solid #e2e8f0;">
            <div style="font-size:26px;font-weight:bold;color:${colour};line-height:1.2;">${value}</div>
            <div style="color:#64748b;font-size:12px;margin-top:4px;">${label}</div>
        </td>`;

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Weekly Report - PROSync</title>
</head>
<body style="margin:0;padding:20px;background-color:#f1f5f9;font-family:'Inter',-apple-system,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:auto;background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr>
            <td style="background:linear-gradient(135deg,#0ea5e9 0%,#6366f1 100%);padding:28px;text-align:center;">
                <h1 style="color:#ffffff;margin:0;font-size:22px;">📊 Your Week in Review</h1>
                <p style="color:rgba(255,255,255,0.9);margin:8px 0 0;font-size:14px;">
                    ${data.userName} &middot; ${data.weekStart} – ${data.weekEnd}
                </p>
            </td>
        </tr>

        <tr>
            <td style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                        ${statCell(data.tasksCompleted, 'Completed', '#22c55e')}
                        ${statCell(`${data.totalHoursLogged}h`, 'Hours Logged', '#3b82f6')}
                        ${statCell(data.overdueCount, 'Overdue', data.overdueCount > 0 ? '#ef4444' : '#94a3b8')}
                        <td align="center" style="padding:16px 8px;">
                            <div style="font-size:26px;font-weight:bold;color:${trendColour};line-height:1.2;">
                                ${trendArrow} ${Math.abs(data.completedTrend)}%
                            </div>
                            <div style="color:#64748b;font-size:12px;margin-top:4px;">vs Last Week</div>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

        ${data.alerts.length > 0 ? `
        <tr><td style="padding:20px 20px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fef3c7;border-radius:12px;">
                <tr><td style="padding:16px;">
                    <h2 style="color:#92400e;font-size:15px;margin:0 0 8px;">⚠️ Needs Attention</h2>
                    <ul style="margin:0;padding-left:18px;color:#92400e;font-size:13px;">
                        ${data.alerts.map(a => `<li style="margin-bottom:4px;">${a}</li>`).join('')}
                    </ul>
                </td></tr>
            </table>
        </td></tr>` : ''}

        ${data.teamMembers && data.teamMembers.length > 0 ? `
        <tr><td style="padding:20px;">
            <h2 style="color:#1e293b;font-size:17px;margin:0 0 12px;">👥 Team Performance</h2>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
                <tr style="background:#f8fafc;">
                    <th align="left"  style="padding:8px;color:#64748b;font-weight:600;">Member</th>
                    <th align="right" style="padding:8px;color:#64748b;font-weight:600;">Tasks</th>
                    <th align="right" style="padding:8px;color:#64748b;font-weight:600;">Hours</th>
                    <th align="right" style="padding:8px;color:#64748b;font-weight:600;">Efficiency</th>
                </tr>
                ${data.teamMembers.map(m => `
                <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px;color:#1e293b;">${m.name} <span style="color:#94a3b8;">&middot; ${m.role}</span></td>
                    <td align="right" style="padding:8px;color:#1e293b;">${m.tasksDone}</td>
                    <td align="right" style="padding:8px;color:#1e293b;">${m.hoursLogged}h</td>
                    <td align="right" style="padding:8px;color:${m.efficiencyColor};font-weight:600;">${m.efficiency}% ${m.trendEmoji}</td>
                </tr>`).join('')}
            </table>
        </td></tr>` : ''}

        ${data.recommendations.length > 0 ? `
        <tr><td style="padding:0 20px 20px;">
            <h2 style="color:#1e293b;font-size:15px;margin:0 0 8px;">💡 Suggestions</h2>
            <ul style="margin:0;padding-left:18px;color:#475569;font-size:13px;">
                ${data.recommendations.map(r => `<li style="margin-bottom:4px;">${r}</li>`).join('')}
            </ul>
        </td></tr>` : ''}

        <tr><td align="center" style="padding:0 20px 24px;">
            <a href="${data.dashboardUrl}" style="display:inline-block;background:#6366f1;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;">
                Open Dashboard
            </a>
        </td></tr>

        <tr><td style="background:#f8fafc;padding:16px;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="margin:0;color:#94a3b8;font-size:11px;">
                PROSync weekly digest &middot;
                <a href="${data.unsubscribeUrl}" style="color:#94a3b8;">Unsubscribe</a>
            </p>
        </td></tr>
    </table>
</body>
</html>`;
};

export const sendWeeklyDigest = async (config: IEmailDigestConfig, sharedTransporter?: any): Promise<boolean> => {
    try {
        if (!config.weeklyDigest.enabled || config.globalUnsubscribe) {
            return false;
        }

        const data = await gatherWeeklyDigestData(config.userId.toString(), config);

        const transporter = sharedTransporter || createTransporter();
        const mailOptions = {
            from: `"PROSync" <${process.env.EMAIL_USER}>`,
            to: config.email,
            subject: `📊 Weekly Report - ${data.tasksCompleted} Tasks Completed | Week of ${data.weekStart}`,
            html: generateWeeklyDigestEmail(data)
        };

        await transporter.sendMail(mailOptions);

        await EmailDigestLog.create({
            userId: config.userId,
            email: config.email,
            digestType: 'weekly',
            subject: mailOptions.subject,
            templateUsed: 'weekly_digest_v1',
            delivered: true,
            deliveredAt: new Date()
        });

        logger.info(`Weekly digest sent to ${config.email}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send weekly digest to ${config.email}:`, error);
        return false;
    }
};

// ============================================
// SCHEDULER FUNCTIONS
// ============================================

/**
 * Process daily digests for all users
 */
/**
 * Atomically claim a digest send for one recipient.
 *
 * PM2 runs `instances: 2`, so both workers fire the cron on the same tick. This
 * conditional update — "set lastSentAt to now, but only if it is still before
 * the start of this period" — is won by exactly one worker; the loser gets null
 * and skips. Without it every recipient receives two of every digest.
 *
 * Claiming BEFORE sending means a crash mid-send loses that period's digest
 * rather than spamming on the retry. For a digest that is the right trade.
 *
 * @returns true if this worker owns the send
 */
const claimDigestSend = async (
    configId: any,
    field: 'dailyDigest' | 'weeklyDigest' | 'monthlyDigest',
    periodStart: Date
): Promise<boolean> => {
    const claimed = await EmailDigestConfig.findOneAndUpdate(
        {
            _id: configId,
            $or: [
                { [`${field}.lastSentAt`]: { $lt: periodStart } },
                { [`${field}.lastSentAt`]: null },
                { [`${field}.lastSentAt`]: { $exists: false } },
            ],
        },
        { $set: { [`${field}.lastSentAt`]: new Date() } },
        { new: true }
    );
    return Boolean(claimed);
};

export const processDailyDigests = async (): Promise<{ sent: number; failed: number }> => {
    const currentHour = moment().format('HH');
    // Start of today in IST — a daily digest may be claimed once per calendar day.
    const periodStart = istStartOfDay();

    // Find all configs where daily digest is enabled and time matches current hour
    const configs = await EmailDigestConfig.find({
        'dailyDigest.enabled': true,
        'dailyDigest.time': { $regex: `^${currentHour}:` },
        globalUnsubscribe: false
    });

    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const config of configs) {
        if (!(await claimDigestSend(config._id, 'dailyDigest', periodStart))) {
            skipped++;
            continue;
        }
        const success = await sendDailyDigest(config);
        if (success) sent++;
        else failed++;
    }

    if (configs.length > 0) {
        logger.info(
            `Daily digests processed: ${sent} sent, ${failed} failed, ${skipped} already claimed`
        );
    }
    return { sent, failed };
};

/**
 * Process weekly digests for all users
 */
export const processWeeklyDigests = async (): Promise<{ sent: number; failed: number }> => {
    // ⚠️ `.day()` (0 = Sunday … 6 = Saturday), NOT `.isoWeekday()` (1 = Monday … 7 = Sunday).
    // The schema stores dayOfWeek as 0-6, so comparing against isoWeekday meant a
    // Sunday digest (stored as 0) could never match any value it returns, and
    // every other day was silently shifted.
    const currentDay = moment().day();
    const currentHour = moment().format('HH');
    // Claim window is the last 6 days, so a weekly digest can only fire once per week.
    const periodStart = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);

    const configs = await EmailDigestConfig.find({
        'weeklyDigest.enabled': true,
        'weeklyDigest.dayOfWeek': currentDay,
        'weeklyDigest.time': { $regex: `^${currentHour}:` },
        globalUnsubscribe: false
    });

    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const config of configs) {
        if (!(await claimDigestSend(config._id, 'weeklyDigest', periodStart))) {
            skipped++;
            continue;
        }
        const success = await sendWeeklyDigest(config);
        if (success) sent++;
        else failed++;
    }

    if (configs.length > 0) {
        logger.info(
            `Weekly digests processed: ${sent} sent, ${failed} failed, ${skipped} already claimed`
        );
    }
    return { sent, failed };
};

/**
 * Process monthly digests for all users.
 *
 * Previously absent entirely: the model and admin UI offered a monthly digest,
 * and `processDigestTrigger` fell back to the WEEKLY sender for it — so a
 * "monthly" digest silently contained a week of data.
 *
 * Monthly reuses the weekly gatherer over a month-long window rather than
 * duplicating the aggregation logic; `gatherWeeklyDigestData` is range-driven,
 * so the same shape describes both periods.
 */
export const processMonthlyDigests = async (): Promise<{ sent: number; failed: number }> => {
    const currentDayOfMonth = moment().date();
    const currentHour = moment().format('HH');
    // Claim window is 27 days, safely shorter than the shortest month.
    const periodStart = new Date(Date.now() - 27 * 24 * 60 * 60 * 1000);

    const configs = await EmailDigestConfig.find({
        'monthlyDigest.enabled': true,
        'monthlyDigest.dayOfMonth': currentDayOfMonth,
        'monthlyDigest.time': { $regex: `^${currentHour}:` },
        globalUnsubscribe: false
    });

    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const config of configs) {
        if (!(await claimDigestSend(config._id, 'monthlyDigest', periodStart))) {
            skipped++;
            continue;
        }
        const success = await sendMonthlyDigest(config);
        if (success) sent++;
        else failed++;
    }

    if (configs.length > 0) {
        logger.info(
            `Monthly digests processed: ${sent} sent, ${failed} failed, ${skipped} already claimed`
        );
    }
    return { sent, failed };
};

// ============================================
// HELPER FUNCTIONS
// ============================================

function getPriorityColor(priority: string | undefined): string {
    switch (priority?.toLowerCase()) {
        case 'high': return '#ef4444';
        case 'moderate': return '#f59e0b';
        case 'low': return '#22c55e';
        default: return '#6b7280';
    }
}

function getProgressColor(progress: number): string {
    if (progress >= 80) return '#22c55e';
    if (progress >= 50) return '#3b82f6';
    if (progress >= 25) return '#f59e0b';
    return '#ef4444';
}

function getRandomColor(seed: string): string {
    const colors = ['#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4'];
    const index = seed.charCodeAt(0) % colors.length;
    return colors[index];
}

// ============================================
// ADMIN TRIGGER FUNCTIONS
// ============================================

/**
 * Get recipients based on digest definition
 */
const getRecipients = async (digest: any): Promise<any[]> => {
    let query: any = { isDeleted: false }; // Ensure we only get active employees

    if (digest.recipientType === 'all') {
        // No filter
    } else if (digest.recipientType === 'department') {
        query.department = { $in: digest.selectedDepartments || [] };
    } else if (digest.recipientType === 'role') {
        // Match either designation or userRole (handling inconsistencies)
        query.$or = [
            { userRole: { $in: digest.selectedRoles || [] } },
            { designation: { $in: digest.selectedRoles || [] } }
        ];
    } else if (digest.recipientType === 'custom') {
        query._id = { $in: digest.selectedUsers || [] };
    }

    // Always exclude deleted users (already handled by logic above, but good for safety)
    return Employee.find(query);
};

/**
 * Manually trigger a digest
 */
export const processDigestTrigger = async (digestId: string): Promise<{ recipientCount: number; sent: number; failed: number }> => {
    try {
        logger.info(`Manual trigger requested for digest ID: ${digestId}`);
        const DigestDefinitionModel = mongoose.model('DigestDefinition');
        const digest = await DigestDefinitionModel.findById(digestId);
        if (!digest) {
            logger.warn(`Digest configuration not found for ID: ${digestId}`);
            throw new Error("Digest configuration not found");
        }

        logger.info(`Digest definition found: ${digest.name}`);
        const recipients = await getRecipients(digest);
        let sent = 0;
        let failed = 0;

        logger.info(`Processing manual trigger for digest '${digest.name}' - ${recipients.length} recipients found`);
        const sharedTransporter = createTransporter();

        // Honour unsubscribes even on a manual trigger.
        //
        // This previously hardcoded `globalUnsubscribe: false` to "force send",
        // which mailed people who had explicitly opted out. Beyond being wrong,
        // that is how a sending domain gets flagged as spam and takes the rest
        // of the app's transactional email down with it.
        const unsubscribedIds = new Set(
            (
                await EmailDigestConfig.find({
                    userId: { $in: recipients.map((u: any) => u._id) },
                    globalUnsubscribe: true,
                })
                    .select('userId')
                    .lean()
            ).map((c: any) => String(c.userId))
        );

        let skippedUnsubscribed = 0;

        for (const user of recipients) {
            if (unsubscribedIds.has(String(user._id))) {
                skippedUnsubscribed++;
                continue;
            }

            // Temporary config to satisfy the sender signature. The digest type
            // being triggered is enabled explicitly; the unsubscribe check above
            // is what protects the recipient.
            const tempConfig: any = {
                userId: user._id,
                email: user.email,
                role: user.userRole || 'employee',
                department: user.department,
                globalUnsubscribe: false,
                dailyDigest: { enabled: true },
                weeklyDigest: { enabled: true },
                monthlyDigest: { enabled: true }
            };

            let success = false;
            try {
                if (digest.frequency === 'daily') {
                    success = await sendDailyDigest(tempConfig, sharedTransporter);
                } else if (digest.frequency === 'weekly') {
                    success = await sendWeeklyDigest(tempConfig, sharedTransporter);
                } else if (digest.frequency === 'monthly') {
                    success = await sendMonthlyDigest(tempConfig, sharedTransporter);
                }
            } catch (err) {
                logger.error(`Failed to send triggered digest to ${user.email}`, err);
            }

            if (success) sent++;
            else failed++;
        }

        if (skippedUnsubscribed > 0) {
            logger.info(
                `Digest '${digest.name}': skipped ${skippedUnsubscribed} unsubscribed recipient(s)`
            );
        }

        return { recipientCount: recipients.length, sent, failed };
    } catch (error) {
        logger.error(`Critical error in processDigestTrigger for ID ${digestId}:`, error);
        throw error; // Re-throw to be caught by route handler
    }
};

// Export all functions
export default {
    gatherDailyDigestData,
    gatherWeeklyDigestData,
    generateDailyDigestEmail,
    generateWeeklyDigestEmail,
    sendDailyDigest,
    sendWeeklyDigest,
    sendMonthlyDigest,
    processDailyDigests,
    processWeeklyDigests,
    processMonthlyDigests,
    processDigestTrigger
};

