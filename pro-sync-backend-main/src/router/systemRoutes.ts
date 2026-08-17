// routes/systemRoutes.ts
import { Router } from 'express';
import { 
  controlPM2Process, 
  getPM2Processes, 
  getSystemUsageReport,
  getPM2Logs,
  clearPM2Logs,
  getPM2LogFiles
} from '../controller/systemController';
import { authMiddleware } from '../middleware/authMiddleware';

const SystemRouter = Router();

// 🔐 Middleware for system routes (high security)
const systemSecurityMiddleware = [
  authMiddleware, // JWT token verification
//   validateSystemAccess, // Additional system access validation
];

/**
 * @route   POST /api/system/usage-report
 * @desc    Get comprehensive system usage report
 * @access  Private (High Security)
 * @body    {
 *   includeProcesses?: boolean,
 *   includeNetwork?: boolean,
 *   includePorts?: boolean,
 *   includeUsers?: boolean
 * }
 */
SystemRouter.post('/usage-report', systemSecurityMiddleware, getSystemUsageReport);

/**
 * @route   POST /api/system/pm2-control
 * @desc    Control PM2 processes (restart, stop, start, reload)
 * @access  Private (High Security)
 * @body    {
 *   action: 'restart' | 'stop' | 'start' | 'reload' | 'status',
 *   processName?: string
 * }
 */
SystemRouter.post('/pm2-control', systemSecurityMiddleware, controlPM2Process);

/**
 * @route   GET /api/system/pm2-processes
 * @desc    Get PM2 process list
 * @access  Private (High Security)
 */
SystemRouter.get('/pm2-processes', systemSecurityMiddleware, getPM2Processes);

/**
 * @route   POST /api/system/pm2-logs
 * @desc    Get PM2 logs for a specific process
 * @access  Private (High Security)
 * @body    {
 *   processName: string,
 *   lines?: number,
 *   type?: 'out' | 'err' | 'all'
 * }
 */
SystemRouter.post('/pm2-logs', systemSecurityMiddleware, getPM2Logs);

/**
 * @route   POST /api/system/pm2-flush
 * @desc    Clear PM2 logs for a specific process
 * @access  Private (High Security)
 * @body    {
 *   processName: string
 * }
 */
SystemRouter.post('/pm2-flush', systemSecurityMiddleware, clearPM2Logs);

/**
 * @route   POST /api/system/pm2-log-files
 * @desc    Get PM2 logs using direct file access (alternative method)
 * @access  Private (High Security)
 * @body    {
 *   processName: string,
 *   logType?: 'out' | 'err' | 'all',
 *   lines?: number
 * }
 */
SystemRouter.post('/pm2-log-files', systemSecurityMiddleware, getPM2LogFiles);

/**
 * @route   POST /api/system/health-check
 * @desc    Quick system health check
 * @access  Private (Medium Security)
 */
SystemRouter.post('/health-check', authMiddleware, async (req, res) => {
  try {
    const healthData = {
      timestamp: new Date(),
      status: 'healthy',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      pid: process.pid,
      version: process.version,
      platform: process.platform,
    };

    res.status(200).json({
      success: true,
      data: healthData,
      message: "System health check completed",
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: "Health check failed",
      error: error.message,
    });
  }
});

export default SystemRouter;
