require("dotenv").config();

const logger = {
  info: (msg) => console.log("[INFO]", msg),
  warn: (msg) => console.warn("[WARN]", msg),
  error: (msg) => console.error("[ERROR]", msg),
};

const config = {
  PORT: process.env.PORT || 5001,
  JWT_SECRET: process.env.JWT_SECRET || "dev_secret",

  DB_HOST: process.env.DB_HOST,
  DB_USER: process.env.DB_USER,
  DB_PASS: process.env.DB_PASS,
  DB_NAME: process.env.DB_NAME,

  REDIS_URL: process.env.REDIS_URL,
  ENABLE_REDIS: process.env.ENABLE_REDIS === "true",

  ENABLE_WORKERS: process.env.ENABLE_WORKERS === "true",

  SMTP_HOST: process.env.SMTP_HOST,

  logger,
};

module.exports = config;