// src/services/sessionService.ts
import mongoose from 'mongoose';
import UserSession, { IUserSession } from '../models/UserSession/UserSession';
import { UAParser } from 'ua-parser-js';

/**
 * 🔐 Session Service
 * Manages user login sessions with device detection, suspicious login alerts,
 * and remote session revocation (soft logout).
 */

// ========== DEVICE DETECTION ==========

interface DeviceInfo {
    browser?: string;
    browserVersion?: string;
    os?: string;
    osVersion?: string;
    device?: 'desktop' | 'mobile' | 'tablet' | 'unknown';
    isMobile?: boolean;
}

/**
 * Parse user agent string to extract device info
 */
export const parseUserAgent = (userAgent: string): DeviceInfo => {
    try {
        const parser = new UAParser(userAgent);
        const result = parser.getResult();

        let deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown' = 'unknown';
        const device = result.device?.type;

        if (device === 'mobile') deviceType = 'mobile';
        else if (device === 'tablet') deviceType = 'tablet';
        else if (result.os?.name) deviceType = 'desktop';

        return {
            browser: result.browser?.name,
            browserVersion: result.browser?.version,
            os: result.os?.name,
            osVersion: result.os?.version,
            device: deviceType,
            isMobile: deviceType === 'mobile' || deviceType === 'tablet'
        };
    } catch (error) {
        console.error('Error parsing user agent:', error);
        return { device: 'unknown', isMobile: false };
    }
};

// ========== SESSION CREATION ==========

interface CreateSessionOptions {
    userId: string;
    ipAddress: string;
    userAgent?: string;
    location?: {
        country?: string;
        city?: string;
        timezone?: string;
    };
    sessionToken?: string;
}

/**
 * Create a new login session
 */
export const createLoginSession = async (options: CreateSessionOptions): Promise<IUserSession> => {
    try {
        console.log(`🔐 [SESSION] Creating session for user: ${options.userId}, IP: ${options.ipAddress}`);

        const deviceInfo = options.userAgent ? parseUserAgent(options.userAgent) : undefined;
        console.log(`🔐 [SESSION] Device info:`, deviceInfo);

        // Check for suspicious login before creating session
        const suspiciousCheck = await detectSuspiciousLogin(
            options.userId,
            options.ipAddress,
            options.userAgent
        );
        console.log(`🔐 [SESSION] Suspicious check result:`, suspiciousCheck);

        const sessionData = {
            userId: new mongoose.Types.ObjectId(options.userId),
            ipAddress: options.ipAddress,
            userAgent: options.userAgent,
            deviceInfo,
            location: {
                ...options.location,
                ip: options.ipAddress
            },
            sessionToken: options.sessionToken,
            loginTime: new Date(),
            lastActivityAt: new Date(),
            isActive: true,
            isSuspicious: suspiciousCheck.isSuspicious,
            suspiciousReason: suspiciousCheck.reason
        };
        console.log(`🔐 [SESSION] Session data to save:`, JSON.stringify(sessionData, null, 2));

        const session = new UserSession(sessionData);
        const savedSession = await session.save();
        console.log(`✅ [SESSION] Session saved with ID: ${savedSession._id}`);

        // Log suspicious login
        if (suspiciousCheck.isSuspicious) {
            console.warn(`⚠️ Suspicious login detected for user ${options.userId}: ${suspiciousCheck.reason}`);
        }

        console.log(`✅ Session created for user ${options.userId} from ${options.ipAddress}`);
        return savedSession;
    } catch (error) {
        console.error('❌ [SESSION] Error creating login session:', error);
        throw error;
    }
};

// ========== SUSPICIOUS LOGIN DETECTION ==========

interface SuspiciousCheckResult {
    isSuspicious: boolean;
    reason?: string;
}

/**
 * Detect suspicious login patterns
 */
export const detectSuspiciousLogin = async (
    userId: string,
    newIpAddress: string,
    newUserAgent?: string
): Promise<SuspiciousCheckResult> => {
    try {
        // Get user's recent sessions (last 30 days)
        const recentSessions = await UserSession.find({
            userId: new mongoose.Types.ObjectId(userId),
            loginTime: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        })
            .sort({ loginTime: -1 })
            .limit(20)
            .lean();

        if (recentSessions.length === 0) {
            // First login - not suspicious
            return { isSuspicious: false };
        }

        // Check 1: New IP address never seen before
        const knownIPs = new Set(recentSessions.map(s => s.ipAddress));
        const isNewIP = !knownIPs.has(newIpAddress);

        // Check 2: Multiple active sessions from different IPs
        const activeSessions = await UserSession.find({
            userId: new mongoose.Types.ObjectId(userId),
            isActive: true,
            revokedAt: { $exists: false }
        }).lean();

        const activeIPs = new Set(activeSessions.map(s => s.ipAddress));
        const hasMultipleActiveIPs = activeIPs.size >= 3;

        // Check 3: Rapid logins from different locations
        const lastSession = recentSessions[0];
        const timeSinceLastLogin = Date.now() - new Date(lastSession.loginTime).getTime();
        const rapidLogin = timeSinceLastLogin < 5 * 60 * 1000; // Less than 5 minutes
        const differentIP = lastSession.ipAddress !== newIpAddress;
        const rapidDifferentLocation = rapidLogin && differentIP;

        // Determine if suspicious
        if (hasMultipleActiveIPs) {
            return {
                isSuspicious: true,
                reason: `Multiple active sessions from ${activeIPs.size} different IPs`
            };
        }

        if (rapidDifferentLocation) {
            return {
                isSuspicious: true,
                reason: `Rapid login from different IP (${newIpAddress}) within 5 minutes`
            };
        }

        if (isNewIP && recentSessions.length >= 5) {
            return {
                isSuspicious: true,
                reason: `Login from new IP address: ${newIpAddress}`
            };
        }

        return { isSuspicious: false };
    } catch (error) {
        console.error('Error detecting suspicious login:', error);
        return { isSuspicious: false };
    }
};

// ========== SESSION QUERIES ==========

/**
 * Get all sessions for a specific user
 */
export const getUserSessions = async (userId: string, includeRevoked = false) => {
    try {
        const query: any = { userId: new mongoose.Types.ObjectId(userId) };
        if (!includeRevoked) {
            query.revokedAt = { $exists: false };
        }

        const sessions = await UserSession.find(query)
            .sort({ loginTime: -1 })
            .lean();

        return {
            success: true,
            sessions,
            count: sessions.length
        };
    } catch (error) {
        console.error('Error getting user sessions:', error);
        return { success: false, sessions: [], count: 0 };
    }
};

/**
 * Get all active sessions (admin function)
 */
export const getAllActiveSessions = async (options?: {
    limit?: number;
    skip?: number;
    sortBy?: string;
}) => {
    try {
        console.log(`📊 [SESSION] Fetching all active sessions...`);

        const query = {
            isActive: true,
            revokedAt: { $exists: false }
        };
        console.log(`📊 [SESSION] Query:`, JSON.stringify(query));

        const sessions = await UserSession.find(query)
            .populate('userId', 'firstName lastName email userRole')
            .sort({ lastActivityAt: -1 })
            .skip(options?.skip || 0)
            .limit(options?.limit || 100)
            .lean();

        console.log(`📊 [SESSION] Found ${sessions.length} active sessions`);

        const total = await UserSession.countDocuments(query);
        console.log(`📊 [SESSION] Total count: ${total}`);

        return {
            success: true,
            sessions,
            total,
            count: sessions.length
        };
    } catch (error) {
        console.error('❌ [SESSION] Error getting all active sessions:', error);
        return { success: false, sessions: [], total: 0, count: 0 };
    }
};

/**
 * Get suspicious login alerts
 */
export const getSuspiciousLogins = async (options?: {
    limit?: number;
    onlyActive?: boolean;
}) => {
    try {
        const query: any = { isSuspicious: true };
        if (options?.onlyActive) {
            query.isActive = true;
            query.revokedAt = { $exists: false };
        }

        const sessions = await UserSession.find(query)
            .populate('userId', 'firstName lastName email userRole')
            .sort({ loginTime: -1 })
            .limit(options?.limit || 50)
            .lean();

        return {
            success: true,
            sessions,
            count: sessions.length
        };
    } catch (error) {
        console.error('Error getting suspicious logins:', error);
        return { success: false, sessions: [], count: 0 };
    }
};

// ========== SESSION REVOCATION (SOFT LOGOUT) ==========

/**
 * Revoke a specific session
 */
export const revokeSession = async (
    sessionId: string,
    revokedBy: string,
    reason?: string
) => {
    try {
        const session = await UserSession.findByIdAndUpdate(
            sessionId,
            {
                $set: {
                    isActive: false,
                    revokedAt: new Date(),
                    revokedBy: new mongoose.Types.ObjectId(revokedBy),
                    revokedReason: reason || 'Revoked by admin'
                }
            },
            { new: true }
        ).populate('userId', 'firstName lastName email');

        if (!session) {
            return { success: false, message: 'Session not found' };
        }

        console.log(`🔒 Session ${sessionId} revoked by ${revokedBy}`);

        return {
            success: true,
            message: 'Session revoked successfully',
            session
        };
    } catch (error) {
        console.error('Error revoking session:', error);
        return { success: false, message: 'Failed to revoke session' };
    }
};

/**
 * Revoke all sessions for a user (except optionally the current one)
 */
export const revokeAllUserSessions = async (
    userId: string,
    revokedBy: string,
    exceptSessionId?: string
) => {
    try {
        const query: any = {
            userId: new mongoose.Types.ObjectId(userId),
            isActive: true,
            revokedAt: { $exists: false }
        };

        if (exceptSessionId) {
            query._id = { $ne: new mongoose.Types.ObjectId(exceptSessionId) };
        }

        const result = await UserSession.updateMany(query, {
            $set: {
                isActive: false,
                revokedAt: new Date(),
                revokedBy: new mongoose.Types.ObjectId(revokedBy),
                revokedReason: 'Bulk revocation by admin'
            }
        });

        console.log(`🔒 Revoked ${result.modifiedCount} sessions for user ${userId}`);

        return {
            success: true,
            message: `${result.modifiedCount} sessions revoked`,
            revokedCount: result.modifiedCount
        };
    } catch (error) {
        console.error('Error revoking all user sessions:', error);
        return { success: false, message: 'Failed to revoke sessions', revokedCount: 0 };
    }
};

// ========== SESSION ACTIVITY ==========

/**
 * Update session last activity time
 */
export const updateSessionActivity = async (sessionId: string) => {
    try {
        await UserSession.findByIdAndUpdate(sessionId, {
            $set: { lastActivityAt: new Date() }
        });
        return true;
    } catch (error) {
        console.error('Error updating session activity:', error);
        return false;
    }
};

/**
 * Mark session as logged out
 */
export const markSessionLoggedOut = async (sessionId: string) => {
    try {
        await UserSession.findByIdAndUpdate(sessionId, {
            $set: {
                isActive: false,
                logoutTime: new Date()
            }
        });
        console.log(`👋 Session ${sessionId} logged out`);
        return true;
    } catch (error) {
        console.error('Error marking session as logged out:', error);
        return false;
    }
};

/**
 * Check if session is still valid (not revoked)
 */
export const isSessionValid = async (sessionId: string): Promise<boolean> => {
    try {
        const session = await UserSession.findById(sessionId).lean();
        if (!session) return false;

        return session.isActive && !session.revokedAt;
    } catch (error) {
        console.error('Error checking session validity:', error);
        return false;
    }
};

/**
 * Get session statistics for dashboard
 */
export const getSessionStats = async () => {
    try {
        const [
            totalActive,
            suspiciousCount,
            todayLogins,
            uniqueUsersToday
        ] = await Promise.all([
            UserSession.countDocuments({ isActive: true, revokedAt: { $exists: false } }),
            UserSession.countDocuments({ isSuspicious: true, isActive: true }),
            UserSession.countDocuments({
                loginTime: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }
            }),
            UserSession.distinct('userId', {
                loginTime: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }
            }).then(users => users.length)
        ]);

        return {
            success: true,
            stats: {
                activeSessions: totalActive,
                suspiciousLogins: suspiciousCount,
                todayLogins,
                uniqueUsersToday
            }
        };
    } catch (error) {
        console.error('Error getting session stats:', error);
        return { success: false, stats: null };
    }
};
