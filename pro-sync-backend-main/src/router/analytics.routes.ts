import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import {
    getAllClientsAnalytics,
    getClientAnalytics,
    getStaffingAnalysis,
    getAdvancedInsights,
    getAIQuickStats,
    getAIInsights,
    getWorkforceAnalytics
} from "../controller/analytics.controller";

const router = express.Router();

/**
 * 📊 Analytics Routes
 * 
 * POST /analytics/clients         - Get all clients analytics dashboard
 * POST /analytics/clients/:clientId - Get single client analytics
 * POST /analytics/workforce       - Get workforce performance trend
 * GET  /analytics/ai/quick-stats  - AI assistant quick context
 * GET  /analytics/ai/insights     - AI assistant role-based insights
 */

// All clients analytics (dashboard)
router.post("/clients", authMiddleware, getAllClientsAnalytics);

// Single client analytics
router.post("/clients/:clientId", authMiddleware, getClientAnalytics);

// Staffing Analysis
router.get("/staffing", authMiddleware, getStaffingAnalysis);

// Advanced Insights
router.get("/advanced-insights", authMiddleware, getAdvancedInsights);

// 🤖 AI Assistant Analytics
router.get("/ai/quick-stats", authMiddleware, getAIQuickStats);
router.get("/ai/insights", authMiddleware, getAIInsights);

// 👥 Workforce Analytics
router.post("/workforce", authMiddleware, getWorkforceAnalytics);

export default router;

