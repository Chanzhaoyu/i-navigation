const path = require("node:path");

module.exports = {
  apps: [
    {
      name: "isee-navigation",
      cwd: __dirname,
      script: path.join(__dirname, "navigation.exe"),
      interpreter: "none",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      restart_delay: 2000,
      max_restarts: 10,
      min_uptime: "10s",
      time: true,
      env: {
        APP_ENV: "production",
        APP_PORT: "3333",
        GIN_MODE: "release",
      },
    },
  ],
};
