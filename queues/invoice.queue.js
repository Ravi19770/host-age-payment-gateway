const Queue = require("bull");
const Invoice = require("../models/invoice");
const Payment = require("../models/payment");

const invoiceQueue = new Queue("invoiceQueue", {
  redis: {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: process.env.REDIS_PORT || 6379,
  },
});

// Generate Invoice
invoiceQueue.process("generateInvoice", async (job) => {
  try {
    const { paymentId } = job.data;

    const payment = await Payment.findOne({
      where: {
        paymentId,
      },
    });

    if (!payment) {
      throw new Error("Payment not found");
    }

    // Check if invoice already exists
    const existingInvoice = await Invoice.findOne({
      where: {
        invoiceNumber: `INV-${payment.paymentId}`,
      },
    });

    if (existingInvoice) {
      return existingInvoice;
    }

    const amount = Number(payment.amount);
    const gst = Number((amount * 0.18).toFixed(2));
    const total = Number((amount + gst).toFixed(2));

    const invoice = await Invoice.create({
      invoiceNumber: `INV-${payment.paymentId}`,
      amount,
      gst,
      total,
      pdfPath: null,
    });

    console.log("✅ Invoice Generated:", invoice.invoiceNumber);

    return invoice;
  } catch (err) {
    console.error("❌ Invoice Queue Error:", err.message);
    throw err;
  }
});

module.exports = invoiceQueue;