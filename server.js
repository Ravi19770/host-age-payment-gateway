require("dotenv").config();
const app = require("./app");
const config = require("./config");
const { connectDB, sequelize } = require("./config/db");
const { initRedis } = require("./redis");

require("./models/payment");
require("./models/invoice");
require("./models/refund");
require("./models/Merchant");
require("./models/ApiKey");
require("./models/AuditLog");
require("./models/IdempotencyKey");
require("./models/subscription");
require("./queues/invoice.queue");



console.log("REDIS ENV:", process.env.REDIS_HOST, process.env.REDIS_PORT);

const startServer = async () => {
  try {
    // DB connect
    await connectDB();
    await sequelize.sync({ force: true });

    config.logger.info("Database Connected");

    // Redis init (SAFE)
    if (config.ENABLE_REDIS) {
      await initRedis();
      config.logger.info("Redis Connected");
    } else {
      config.logger.warn("Redis Disabled");
    }

    // Workers
    if (config.ENABLE_WORKERS) {
      require("./workers")();
      config.logger.info("Workers Enabled");
    }

    app.listen(config.PORT, () => {
      config.logger.info(`Server running on port ${config.PORT}`);
    });

  } catch (err) {
    config.logger.error(`Startup Failed: ${err.message}`);
    process.exit(1);
  }
};

startServer();