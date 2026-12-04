module.exports = {
  apps: [{
    name: 'custardpay-server',
    script: 'server.js',
    cwd: __dirname,
    exec_mode: 'fork',
    instances: 1,
    autorestart: true,
    watch: false,
    min_uptime: '10s',
    max_restarts: 10,
    restart_delay: 1000,
    exp_backoff_restart_delay: 100,
    max_memory_restart: '512M',
    time: true,
  }],
};
