
const { v4: uuidv4 } = require("uuid");
const crypto = require("crypto");

const paymentRepository = require("../repositories/payment.repository");
const idempotencyRepository = require("../repositories/idempotency.repository");
const ApiError = require("../utils/ApiError");
const razorpay = require("../config/razorpay");

const emailQueue = require("../queues/email.queue");
const invoiceQueue = require("../queues/invoice.queue");

// All prices are in major currency units.
// Razorpay order amount is converted to paise/cents below.
const PLANS = {
  PRO: {
    INR: 670,
    USD: 7.11,
  },
  PREMIUM: {
    INR: 1245,
    USD: 13.21,
  },
};

const normalizePlan = (value) => {
  const plan = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+PLAN$/, "");

  return plan;
};

const safeEqual = (a, b) => {
  const first = Buffer.from(String(a || ""), "utf8");
  const second = Buffer.from(String(b || ""), "utf8");

  return (
    first.length === second.length &&
    crypto.timingSafeEqual(first, second)
  );
};

const getPaymentMethod = (method) => {
  const value = String(method || "").toLowerCase();

  if (value === "card") return "CARD";
  if (value === "upi") return "UPI";
  if (["netbanking", "bank_transfer"].includes(value)) {
    return "NETBANKING";
  }
  if (["wallet", "paylater"].includes(value)) {
    return "WALLET";
  }

  return null;
};

class PaymentService {
  async createPayment(data, idempotencyKey) {
    if (!idempotencyKey) {
      throw new ApiError(400, "Idempotency key is required");
    }

    const customerName =
      data.customerName || data.billing?.fullName || "";

    const email =
      data.email || data.billing?.email || "";

    if (
      typeof customerName !== "string" ||
      typeof email !== "string" ||
      !customerName.trim() ||
      !email.trim()
    ) {
      throw new ApiError(400, "Customer name and email are required");
    }

    const countryCode = String(
      data.billing?.countryCode || data.countryCode || ""
    ).trim().toUpperCase();

    if (!/^[A-Z]{2}$/.test(countryCode)) {
      throw new ApiError(400, "Valid billing country code is required");
    }

    // India uses INR. All other supported countries use USD.
    const currency = countryCode === "IN" ? "INR" : "USD";

    if (String(data.currency || "").toUpperCase() !== currency) {
      throw new ApiError(400, "Currency does not match billing country");
    }

    const plan = normalizePlan(data.plan);

    if (!PLANS[plan]) {
      throw new ApiError(400, "Invalid or unsupported paid plan");
    }

    const amount = PLANS[plan][currency];

    // Reserve the idempotency key BEFORE creating a Razorpay order.
    try {
      await idempotencyRepository.create({
        key: idempotencyKey,
        response: { state: "PROCESSING" },
      });
    } catch (error) {
      const existing = await idempotencyRepository.find(idempotencyKey);

      if (!existing) {
        throw error;
      }

      if (existing.response?.state === "COMPLETED") {
        return {
          order: existing.response.order,
          payment: existing.response.payment,
        };
      }

      throw new ApiError(
        409,
        "This payment request is already being processed. Please wait."
      );
    }

    let orderCreated = false;

    try {
      const order = await razorpay.orders.create({
        amount: Math.round(amount * 100),
        currency,
        receipt: `HA-${uuidv4().replace(/-/g, "").slice(0, 20)}`,
      });

      orderCreated = true;

      const payment = await paymentRepository.create({
        paymentId: uuidv4(),
        customerName: customerName.trim(),
        email: email.trim().toLowerCase(),
        amount,
        currency,
        paymentMethod: null,
        razorpayOrderId: order.id,
        plan,
        domain: data.domain || null,
        status: "PENDING",
      });

      const paymentData = payment.toJSON
        ? payment.toJSON()
        : payment;

      await idempotencyRepository.update(idempotencyKey, {
        state: "COMPLETED",
        order,
        payment: paymentData,
      });

      return { order, payment: paymentData };
    } catch (error) {
      // If Razorpay did not create an order, release the reservation
      // so the customer can safely retry.
      // If an order was created, keep the reservation for reconciliation.
      if (!orderCreated) {
        await idempotencyRepository.delete(idempotencyKey);
      }

      throw error;
    }
  }

  async verifyPayment(data) {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = data || {};

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      throw new ApiError(400, "Missing payment verification data");
    }

    const body = `${razorpay_order_id}|${razorpay_payment_id}`;

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (!safeEqual(expectedSignature, razorpay_signature)) {
      throw new ApiError(400, "Invalid payment signature");
    }

    const paymentRecord = await paymentRepository.findByOrderId(
      razorpay_order_id
    );

    if (!paymentRecord) {
      throw new ApiError(404, "Payment record not found");
    }

    if (paymentRecord.status === "SUCCESS") {
      return { payment: paymentRecord };
    }

    // Verify the actual payment details directly with Razorpay.
    const razorpayPayment = await razorpay.payments.fetch(
      razorpay_payment_id
    );

    const razorpayOrder = await razorpay.orders.fetch(
      razorpay_order_id
    );

    if (
      razorpayPayment.order_id !== razorpay_order_id ||
      razorpayOrder.id !== razorpay_order_id
    ) {
      throw new ApiError(400, "Payment order mismatch");
    }

    const expectedAmount = Math.round(
      Number(paymentRecord.amount) * 100
    );

    if (
      Number(razorpayPayment.amount) !== expectedAmount ||
      razorpayPayment.currency !== paymentRecord.currency ||
      razorpayOrder.currency !== paymentRecord.currency ||
      Number(razorpayOrder.amount) !== expectedAmount
    ) {
      throw new ApiError(400, "Payment amount or currency mismatch");
    }

    if (
      razorpayPayment.status !== "captured" &&
      razorpayPayment.captured !== true
    ) {
      throw new ApiError(400, "Payment has not been captured");
    }

    const invoiceNumber = `HA-${Date.now()}`;

    await paymentRecord.update({
      status: "SUCCESS",
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      invoiceNumber,
      paymentMethod: getPaymentMethod(razorpayPayment.method),
    });

    // Keep the existing email and invoice queue integrations.
    await emailQueue.add("sendEmail", {
      to: paymentRecord.email,
      subject: "Payment Successful",
      html: "<h2>Payment Successful</h2>",
    });

    await invoiceQueue.add("generateInvoice", {
      paymentId: paymentRecord.paymentId,
    });

    return { payment: paymentRecord };
  }

  async getPayment(paymentId) {
    const payment = await paymentRepository.findById(paymentId);

    if (!payment) {
      throw new ApiError(404, "Payment not found");
    }

    return payment;
  }

  async getPayments() {
    return paymentRepository.getAll();
  }
}

module.exports = new PaymentService();
