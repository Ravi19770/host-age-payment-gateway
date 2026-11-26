const { Worker } = require("bullmq");
const refundService = require("../services/refund.service");
const connection = require("../config/redis");

const refundWorker = new Worker(
  "refundQueue",
  async (job) => {
    return await refundService.processRefund(job.data);
  },
  {
    connection,
  }
);

refundWorker.on("completed", (job, result) => {
  console.log(`Refund job ${job.id} completed`, result);
});

refundWorker.on("failed", (job, err) => {
  console.error(
    `Refund job ${job?.id || "unknown"} failed:`,
    err.message
  );
});

module.exports = refundWorker;