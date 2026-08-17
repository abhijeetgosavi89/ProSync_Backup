import express from 'express';
import {
    heartbeat,
    getOnlineUsers,
    getUserActivityHistory,
    getPresenceStats,
    logLogin,
    logLogout
} from '../../controller/presenceController/presence.controller';

const router = express.Router();

// ✅ Public routes (for logged-in users)
router.post('/heartbeat', heartbeat as any);
router.post('/login', logLogin as any);
router.post('/logout', logLogout as any);

// ✅ Protected routes
router.get('/online-users', getOnlineUsers as any);

// ✅ Super Admin only routes
router.get('/stats', getPresenceStats as any);
router.get('/history/:userId', getUserActivityHistory as any);

export default router;
