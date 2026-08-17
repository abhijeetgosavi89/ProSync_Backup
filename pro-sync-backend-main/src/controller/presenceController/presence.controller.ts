import { Request, Response } from 'express';
import Employee from '../../models/employeeModel/employee.model';
import ActivityLog from '../../models/activityLogModel/activityLog.model';

// ✅ Heartbeat - Update user presence status
export const heartbeat = async (req: Request, res: Response) => {
    try {
        const { userId, status, metadata } = req.body;

        if (!userId) {
            return res.status(400).json({ success: false, message: 'User ID required' });
        }

        // Get current user status
        const user = await Employee.findById(userId).select('presenceStatus');
        const previousStatus = user?.presenceStatus || 'offline';
        const newStatus = status || 'online';

        // Update user presence
        await Employee.findByIdAndUpdate(userId, {
            presenceStatus: newStatus,
            lastSeenAt: new Date(),
            lastActivityAt: status === 'online' ? new Date() : undefined
        });

        // Log status change if different
        if (previousStatus !== newStatus) {
            // Use frontend-provided IP if available, otherwise capture from request
            let ip = metadata?.ip;
            if (!ip || ip === 'unknown') {
                const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
                ip = Array.isArray(clientIp) ? clientIp[0] : clientIp;
                ip = ip?.replace('::ffff:', '');
            }

            await ActivityLog.create({
                userId,
                action: `status_${newStatus}`,
                fromStatus: previousStatus,
                toStatus: newStatus,
                metadata: { ...metadata, ip },
                timestamp: new Date()
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Presence updated',
            status: newStatus
        });
    } catch (error: any) {
        console.error('Heartbeat error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Get online users count and list
export const getOnlineUsers = async (req: Request, res: Response) => {
    try {
        const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

        // Mark users as offline if no heartbeat for 2 minutes
        await Employee.updateMany(
            {
                presenceStatus: { $in: ['online', 'away'] },
                lastSeenAt: { $lt: twoMinutesAgo }
            },
            { presenceStatus: 'offline' }
        );

        // Get online users
        const onlineUsers = await Employee.find({
            presenceStatus: { $in: ['online', 'away'] },
            isDeleted: false
        }).select('firstName lastName initials color presenceStatus lastSeenAt department designation');

        const counts = {
            online: onlineUsers.filter(u => u.presenceStatus === 'online').length,
            away: onlineUsers.filter(u => u.presenceStatus === 'away').length,
            total: onlineUsers.length
        };

        return res.status(200).json({
            success: true,
            counts,
            users: onlineUsers
        });
    } catch (error: any) {
        console.error('Get online users error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Get user activity history (Super Admin only)
export const getUserActivityHistory = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;
        const { limit = 50, page = 1 } = req.query;

        const skip = (Number(page) - 1) * Number(limit);

        const activities = await ActivityLog.find({ userId })
            .sort({ timestamp: -1 })
            .skip(skip)
            .limit(Number(limit))
            .lean();

        const total = await ActivityLog.countDocuments({ userId });

        return res.status(200).json({
            success: true,
            activities,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                pages: Math.ceil(total / Number(limit))
            }
        });
    } catch (error: any) {
        console.error('Get activity history error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Get all presence stats (Super Admin only)
export const getPresenceStats = async (req: Request, res: Response) => {
    try {
        const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

        // Auto-offline stale users
        await Employee.updateMany(
            {
                presenceStatus: { $in: ['online', 'away'] },
                lastSeenAt: { $lt: twoMinutesAgo }
            },
            { presenceStatus: 'offline' }
        );

        // Get all users with status
        const allUsers = await Employee.find({ isDeleted: false })
            .select('firstName lastName initials color presenceStatus lastSeenAt lastLoginAt department designation userRole')
            .sort({ presenceStatus: 1, lastSeenAt: -1 });

        const stats = {
            online: allUsers.filter(u => u.presenceStatus === 'online').length,
            away: allUsers.filter(u => u.presenceStatus === 'away').length,
            offline: allUsers.filter(u => u.presenceStatus === 'offline').length,
            total: allUsers.length
        };

        // Get today's login count
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayLogins = await ActivityLog.countDocuments({
            action: 'login',
            timestamp: { $gte: today }
        });

        return res.status(200).json({
            success: true,
            stats: { ...stats, todayLogins },
            users: allUsers
        });
    } catch (error: any) {
        console.error('Get presence stats error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Log login event
export const logLogin = async (req: Request, res: Response) => {
    try {
        const { userId, metadata } = req.body;

        // Use frontend-provided IP if available, otherwise capture from request
        let ip = metadata?.ip;
        if (!ip || ip === 'unknown') {
            const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
            ip = Array.isArray(clientIp) ? clientIp[0] : clientIp;
            ip = ip?.replace('::ffff:', '');
        }

        await ActivityLog.create({
            userId,
            action: 'login',
            toStatus: 'online',
            metadata: { ...metadata, ip },
            timestamp: new Date()
        });

        await Employee.findByIdAndUpdate(userId, {
            presenceStatus: 'online',
            lastSeenAt: new Date(),
            lastActivityAt: new Date(),
            lastLoginAt: new Date()
        });

        return res.status(200).json({ success: true, message: 'Login logged' });
    } catch (error: any) {
        console.error('Log login error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// ✅ Log logout event
export const logLogout = async (req: Request, res: Response) => {
    try {
        const { userId, metadata } = req.body;

        // Use frontend-provided IP if available, otherwise capture from request
        let ip = metadata?.ip;
        if (!ip || ip === 'unknown') {
            const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
            ip = Array.isArray(clientIp) ? clientIp[0] : clientIp;
            ip = ip?.replace('::ffff:', '');
        }

        await ActivityLog.create({
            userId,
            action: 'logout',
            fromStatus: 'online',
            toStatus: 'offline',
            metadata: { ...metadata, ip },
            timestamp: new Date()
        });

        await Employee.findByIdAndUpdate(userId, {
            presenceStatus: 'offline',
            lastSeenAt: new Date()
        });

        return res.status(200).json({ success: true, message: 'Logout logged' });
    } catch (error: any) {
        console.error('Log logout error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

