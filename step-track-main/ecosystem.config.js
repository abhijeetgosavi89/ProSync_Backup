module.exports = {
    apps: [{
        name: 'prosync-frontend',
        script: './server.js',       // Custom HTTPS server
        instances: 1,                // 1 worker to save memory
        exec_mode: 'cluster',
        watch: false,
        max_memory_restart: '3G',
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
        error_file: './logs/pm2-error.log',
        out_file: './logs/pm2-out.log',
        merge_logs: true,
    }],
};
