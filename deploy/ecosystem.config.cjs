// pm2 config for the home server (R-01).
//   pm2 start deploy/ecosystem.config.cjs && pm2 save
// Secrets live OUTSIDE the repo in $JARS_ENV_FILE (default ~/.config/jars/env, chmod 600):
//   SHEET_ID, GOOGLE_SA_KEY_FILE (absolute path), PORT, DB_PATH (absolute path).
// A second instance (dev) on the same machine: JARS_APP_NAME=jars-dev JARS_ENV_FILE=~/.config/jars-dev/env
const { readFileSync } = require("node:fs");
const { homedir } = require("node:os");
const { join } = require("node:path");
const { parseEnv } = require("node:util");

const envFile =
  process.env.JARS_ENV_FILE ?? join(homedir(), ".config", "jars", "env");

module.exports = {
  apps: [
    {
      name: process.env.JARS_APP_NAME ?? "jars",
      cwd: join(__dirname, "..", "apps", "server"),
      script: "src/main.ts",
      interpreter: "node",
      node_args: "--import tsx",
      env: {
        NODE_ENV: "production",
        ...parseEnv(readFileSync(envFile, "utf8")),
      },
      autorestart: true,
      restart_delay: 5000,
      max_memory_restart: "400M",
      time: true,
    },
  ],
};
