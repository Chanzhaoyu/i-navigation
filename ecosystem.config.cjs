const path = require("node:path");
const fs = require("node:fs");

const repoBinary = path.join(__dirname, "bin", "navigation");
const packagedBinary = path.join(__dirname, "navigation");
const script = fs.existsSync(repoBinary) ? repoBinary : packagedBinary;

module.exports = {
  apps: [
    {
      name: "isee-navigation",
      cwd: __dirname,
      script,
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
        APP_PORT: "3333",
        GIN_MODE: "release",
      },
    },
  ],
};
