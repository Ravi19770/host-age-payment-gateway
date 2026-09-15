const { v4: uuidv4 } = require("uuid");
const paymentRepository = require("../repositories/payment.repository");
const ApiError = require("../utils/ApiError");
const razorpay = require("../config/razorpay");
const crypto = require("crypto");

const idempotencyRepository = require("../repositories/idempotency.repository");
const emailQueue = require("../queues/email.queue");
const invoiceQueue = require("../queues/invoice.queue");

class PaymentService {

  async createPayment(data, idempotencyKey) {
    console.log("Incoming Payment Data:", data);

    // =========================
    // Validate Amount
    // =========================


    const amount = Number(data.amount);

    if (isNaN(amount) || amount <= 0) {
      throw new ApiError(400, "Invalid payment amount");
    }

    // =========================
    // Create Razorpay Order
    // =========================
    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100), // amount in paise
      currency: "INR",
      receipt: `INV-${Date.now()}`,
    });


    // =========================
    // Save Payment
    // =========================
    const payment = await paymentRepository.create({
      paymentId: uuidv4(),

      customerName:
        data.customerName ||
        data.billing?.fullName ||
        "",

      email:
        data.email ||
        data.billing?.email ||
        "",

      amount,

      paymentMethod:
        data.paymentMethod || null,

      razorpayOrderId: order.id,

      plan: data.plan,

      domain: data.domain,

      status: "PENDING",


    });

    // =========================
    // Save Idempotency Response
    // =========================
    if (
      idempotencyKey &&
      idempotencyRepository &&
      typeof idempotencyRepository.create === "function"
    ) {
      await idempotencyRepository.create({
        key: idempotencyKey,
        response: {
          payment,
          order,
        },
      });
    }

    return {
      payment,
      order,
    };
  }

  async verifyPayment(data) {

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      throw new ApiError(400, "Missing payment verification data");
    }

    const body = `${razorpay_order_id}|${razorpay_payment_id}`;

    const expectedSignature = crypto
      .createHmac(
        "sha256",
        process.env.RAZORPAY_KEY_SECRET
      )
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      throw new ApiError(400, "Invalid Payment Signature");
    }

    const payment =
      await paymentRepository.findByOrderId(
        razorpay_order_id
      );
    if (payment.status === "SUCCESS") {
      return { payment };
    }
    await payment.update({

      status: "SUCCESS",

      razorpayPaymentId:
        razorpay_payment_id,

      razorpaySignature:
        razorpay_signature,

        invoiceNumber,

    });

    await emailQueue.add("sendEmail", {
      to: payment.email,
      subject: "Payment Successful",
      html: "<h2>Payment Successful</h2>",
    });

    await invoiceQueue.add("generateInvoice", {
      paymentId: payment.paymentId,
    });

    return {
      payment,
    };
  }
}

module.exports = new PaymentService();