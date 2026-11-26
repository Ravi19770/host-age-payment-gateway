const { Worker } = require("bullmq");
const invoiceService = require("../services/invoice.service");

const connection = {
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: Number(process.env.REDIS_PORT || 6379),
};

const invoiceWorker = new Worker(
  "invoiceQueue",
  async (job) => {
    try {
      console.log(
        `📄 Generating invoice for Payment ID: ${job.data.paymentId}`
      );

      await invoiceService.createInvoice(job.data.paymentId);

      console.log(
        `✅ Invoice generated successfully for ${job.data.paymentId}`
      );
    } catch (error) {
      console.error(
        `❌ Invoice generation failed for ${job.data.paymentId}`,
        error
      );

      throw error; // Important: BullMQ will mark the job as failed
    }
      },
  {
    connection,
    concurrency: 5,
  }
);

// Worker Events
invoiceWorker.on("completed", (job) => {
  console.log(`✅ Job ${job.id} completed`);
  console.log(`Invoice job ${job.id} completed`);
});

invoiceWorker.on("failed", (job, err) => {
  console.error(`❌ Job ${job?.id} failed`, err);
  console.error(`Invoice job ${job?.id} failed: ${err.message}`);
});

invoiceWorker.on("error", (err) => {
  console.error("❌ Invoice Worker Error:", err);
  console.error(`Invoice worker error: ${err.message}`);
});

module.exports = invoiceWorker;
