module.exports = {
    apps: [{
        name: 'prosync-api',
        script: './dist/server.js',  // Compiled JS for production
        // ATLAS M0 FREE TIER: Reduced from 6 to 2 workers.
        // 6 workers × 5 pool = 30 connections + change streams was hitting Atlas limits.
        // 2 workers × 5 pool = 10 connections — safe for M0 operational budget.
        // Upgrade to M10+ paid tier to restore higher concurrency.
        instances: 2,
        exec_mode: 'cluster',
        watch: false,
        max_memory_restart: '500M',
        node_args: '--max-old-space-size=2048',
        // TZ is also set defensively at the top of src/server.ts, but setting it
        // here means the PM2 log timestamps and any pre-bootstrap code agree with
        // the application's IST-only date model.
        env_development: {
            NODE_ENV: 'development',
            PORT: 8080,
            TZ: 'Asia/Kolkata',
        },
        env_production: {
            NODE_ENV: 'production',
            PORT: 8080,
            TZ: 'Asia/Kolkata',
        },
        // Graceful shutdown
        kill_timeout: 5000,
        listen_timeout: 8000,
        // Restart strategy
        exp_backoff_restart_delay: 100,
        // Logging
        log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
        error_file: './logs/pm2-error.log',
        out_file: './logs/pm2-out.log',
        merge_logs: true,
    }],
};
