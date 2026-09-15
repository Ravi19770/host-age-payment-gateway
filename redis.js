const Redis = require("ioredis");

let redisClient = null;

const initRedis = async () => {
  try {
    console.log(
      "Connecting Redis to:",
      process.env.REDIS_HOST,
      process.env.REDIS_PORT
    );

    redisClient = new Redis({
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT),
      maxRetriesPerRequest: 1
    });

    await redisClient.ping();

    console.log("✅ Redis Connected");

    return redisClient;
  } catch (err) {
    console.error("❌ Redis Connection Failed:", err.message);
    return null;
  }
};

module.exports = {
  initRedis,
  getRedis: () => redisClient
};