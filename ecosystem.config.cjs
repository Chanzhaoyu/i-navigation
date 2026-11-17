const path = require("node:path");

module.exports = {
  apps: [
    {
      name: "isee-navigation",
      cwd: __dirname,
      script: path.join(__dirname, "bin", "navigation"),
      interpreter: "none",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      restart_delay: 2000,
      max_restarts: 10,
      min_uptime: "10s",
      kill_timeout: 8000,
      max_memory_restart: "512M",
      time: true,
      env: {
        APP_ENV: "production",
        GIN_MODE: "release",
      },
    },
  ],
};
