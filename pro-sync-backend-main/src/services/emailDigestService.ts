import { EmailDigestConfig, EmailDigestLog, IEmailDigestConfig, DigestDefinition } from '../models/emailDigestModel/emailDigest.model';
import Employee from '../models/employeeModel/employee.model';
import Task from '../models/taskModel/task.model';
import mongoose from 'mongoose';
import Leave from '../models/leaveModel/leaveModel';
// @ts-ignore - nodemailer types optional
import nodemailer from 'nodemailer';
import moment from 'moment-timezone';
import logger from '../utils/logger';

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
        const dueDate = moment(t.dueDateByClient);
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
            const dateA = new Date(a.dueDateByClient || '9999-12-31');
            const dateB = new Date(b.dueDateByClient || '9999-12-31');
            return dateA.getTime() - dateB.getTime();
        })
        .slice(0, 5)
        .map(t => {
            const progress = getCompletionFromStatus(t.draftingStatus);
            return {
                projectName: t.project?.projectName || 'Unnamed Project',
                projectNumber: t.project?.projectNumber || '',
                clientName: t.project?.clientName || 'Unknown Client',
                dueDate: t.dueDateByClient ? moment(t.dueDateByClient).format('MMM DD, YYYY') : 'No due date',
                progress,
                priorityColor: getPriorityColor(t.priority),
                progressColor: getProgressColor(progress)
            };
        });

    // Upcoming deadlines (next 3 days)
    const upcomingDeadlines = activeTasks
        .filter(t => {
            const dueDate = moment(t.dueDateByClient);
            return dueDate.isBetween(today, threeDaysFromNow);
        })
        .map(t => ({
            projectName: t.project?.projectName || 'Unnamed Project',
            dueDate: t.dueDateByClient ? moment(t.dueDateByClient).format('MMM DD') : 'N/A'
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
    config: IEmailDigestConfig
): Promise<WeeklyDigestData> => {
    const employee = await Employee.findById(userId);
    if (!employee) {
        throw new Error('Employee not found');
    }

    const weekStart = moment().startOf('isoWeek');
    const weekEnd = moment().endOf('isoWeek');
    const lastWeekStart = moment().subtract(1, 'week').startOf('isoWeek');
    const lastWeekEnd = moment().subtract(1, 'week').endOf('isoWeek');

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
            t.dueDateByClient &&
            moment(t.dueDateByClient).isBefore(moment());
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
export const sendWeeklyDigest = async (config: IEmailDigestConfig, sharedTransporter?: any): Promise<boolean> => {
    try {
        if (!config.weeklyDigest.enabled || config.globalUnsubscribe) {
            return false;
        }

        const data = await gatherWeeklyDigestData(config.userId.toString(), config);
        // Use weekly template (similar structure to daily but different content)
        // For brevity, using a simplified version here

        const transporter = sharedTransporter || createTransporter();
        const mailOptions = {
            from: `"PROSync" <${process.env.EMAIL_USER}>`,
            to: config.email,
            subject: `📊 Weekly Report - ${data.tasksCompleted} Tasks Completed | Week of ${data.weekStart}`,
            html: `<h1>Weekly Report for ${data.userName}</h1><p>Tasks completed: ${data.tasksCompleted}</p>`
            // Replace with full weekly template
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
export const processDailyDigests = async (): Promise<{ sent: number; failed: number }> => {
    const currentTime = moment().format('HH:mm');
    const currentHour = moment().format('HH');

    // Find all configs where daily digest is enabled and time matches current hour
    const configs = await EmailDigestConfig.find({
        'dailyDigest.enabled': true,
        'dailyDigest.time': { $regex: `^${currentHour}:` },
        globalUnsubscribe: false
    });

    let sent = 0;
    let failed = 0;

    for (const config of configs) {
        const success = await sendDailyDigest(config);
        if (success) sent++;
        else failed++;
    }

    logger.info(`Daily digests processed: ${sent} sent, ${failed} failed`);
    return { sent, failed };
};

/**
 * Process weekly digests for all users
 */
export const processWeeklyDigests = async (): Promise<{ sent: number; failed: number }> => {
    const currentDay = moment().isoWeekday(); // 1 = Monday
    const currentHour = moment().format('HH');

    const configs = await EmailDigestConfig.find({
        'weeklyDigest.enabled': true,
        'weeklyDigest.dayOfWeek': currentDay,
        'weeklyDigest.time': { $regex: `^${currentHour}:` },
        globalUnsubscribe: false
    });

    let sent = 0;
    let failed = 0;

    for (const config of configs) {
        const success = await sendWeeklyDigest(config);
        if (success) sent++;
        else failed++;
    }

    logger.info(`Weekly digests processed: ${sent} sent, ${failed} failed`);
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

        for (const user of recipients) {
            // Construct a temporary config to satisfy the sender function signature
            // We force-enable the digest type being triggered
            const tempConfig: any = {
                userId: user._id,
                email: user.email,
                role: user.userRole || 'employee',
                department: user.department,
                globalUnsubscribe: false, // Force send for manual triggers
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
                    // Fallback to weekly sender for now as monthly specific logic is yet to be implemented
                    success = await sendWeeklyDigest(tempConfig, sharedTransporter);
                }
            } catch (err) {
                logger.error(`Failed to send triggered digest to ${user.email}`, err);
            }

            if (success) sent++;
            else failed++;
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
    sendDailyDigest,
    sendWeeklyDigest,
    processDailyDigests,
    processWeeklyDigests,
    processDigestTrigger
};

