
require("dotenv").config();

const app = require("./app");
const config = require("./config");
const { connectDB, sequelize } = require("./config/db");
const { initRedis } = require("./redis");

// Load models
const Payment = require("./models/payment");
const Invoice = require("./models/invoice");
const Subscription = require("./models/subscription");

require("./models/refund");
require("./models/Merchant");
require("./models/ApiKey");
require("./models/AuditLog");
require("./models/IdempotencyKey");
require("./queues/invoice.queue");

// Define Invoice associations
Invoice.belongsTo(Payment, {
  foreignKey: "paymentId",
  targetKey: "paymentId",
  as: "payment",
});

Invoice.belongsTo(Subscription, {
  foreignKey: "subscriptionId",
  as: "subscription",
});

console.log(
  "REDIS ENV:",
  process.env.REDIS_HOST,
  process.env.REDIS_PORT
);

const startServer = async () => {
  try {
    // Connect database
    await connectDB();

    // Safe synchronization: does not drop existing tables
    await sequelize.sync({ alter: false });

    config.logger.info("Database Connected");

    // Initialize Redis
    if (config.ENABLE_REDIS) {
      await initRedis();
      config.logger.info("Redis Connected");
    } else {
      config.logger.warn("Redis Disabled");
    }

    // Initialize workers
    if (config.ENABLE_WORKERS) {
      require("./workers")();
      config.logger.info("Workers Enabled");
    }

    // Start server
    app.listen(config.PORT, () => {
      config.logger.info(
        `Server running on port ${config.PORT}`
      );
    });

    } catch (err) {
    console.error("\n========== STARTUP ERROR ==========");
    console.error("MESSAGE:", err.message);
    console.error("DATABASE MESSAGE:", err.parent?.message);
    console.error("DATABASE DETAIL:", err.parent?.detail);
    console.error("DATABASE CODE:", err.parent?.code);
    console.error("DATABASE CONSTRAINT:", err.parent?.constraint);
    console.error("SQL:", err.sql);
    console.error("STACK:", err.stack);
    console.error("===================================\n");

    process.exit(1);
  }
};

startServer();
