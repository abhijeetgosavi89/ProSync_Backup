/**
 * PROSync Unified PM2 Configuration
 * ==================================
 * Start both backend and frontend with one command:
 *   pm2 start ecosystem.config.js --env production
 * 
 * Monitor:
 *   pm2 status
 *   pm2 logs
 *   pm2 monit
 */

const path = require('path');

module.exports = {
    apps: [
        // ===========================
        // Backend API Server
        // ===========================
        {
            name: 'prosync-api',
            cwd: path.join(__dirname, 'pro-sync-backend-main'),
            script: './dist/server.js',
            instances: process.env.API_INSTANCES || 6,
            exec_mode: 'cluster',
            watch: false,
            max_memory_restart: '500M',
            node_args: '--max-old-space-size=2048',
            env_development: {
                NODE_ENV: 'development',
                PORT: 8080,
            },
            env_production: {
                NODE_ENV: 'production',
                PORT: 8080,
            },
            // Graceful shutdown
            kill_timeout: 5000,
            listen_timeout: 8000,
            // Restart strategy
            exp_backoff_restart_delay: 100,
            // Logging
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            error_file: path.join(__dirname, 'logs', 'api-error.log'),
            out_file: path.join(__dirname, 'logs', 'api-out.log'),
            merge_logs: true,
        },
        // ===========================
        // Frontend Next.js Server
        // ===========================
        {
            name: 'prosync-frontend',
            cwd: path.join(__dirname, 'step-track-main'),
            script: './server.js',
            instances: process.env.FRONTEND_INSTANCES || 2,
            exec_mode: 'cluster',
            watch: false,
            max_memory_restart: '500M',
            env_development: {
                NODE_ENV: 'development',
                PORT: 443,
            },
            env_production: {
                NODE_ENV: 'production',
                PORT: 443,
            },
            // Graceful shutdown
            kill_timeout: 5000,
            listen_timeout: 8000,
            // Restart strategy
            exp_backoff_restart_delay: 100,
            // Logging
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            error_file: path.join(__dirname, 'logs', 'frontend-error.log'),
            out_file: path.join(__dirname, 'logs', 'frontend-out.log'),
            merge_logs: true,
        },
    ],
};
