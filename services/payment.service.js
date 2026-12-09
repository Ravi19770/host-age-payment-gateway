
const { v4: uuidv4 } = require("uuid");
const crypto = require("crypto");

const paymentRepository = require("../repositories/payment.repository");
const idempotencyRepository = require("../repositories/idempotency.repository");
const ApiError = require("../utils/ApiError");
const razorpay = require("../config/razorpay");
const config = require("../config");

const emailQueue = require("../queues/email.queue");
const invoiceQueue = require("../queues/invoice.queue");
const invoiceService = require("./invoice.service");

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

const classifyTax = ({
  customerCountry,
  customerStateCode,
  supplierStateCode,
  exportEligible,
  validLut,
}) => {
  const country = String(customerCountry || "").trim().toUpperCase();

  if (!country) {
    return "REVIEW_REQUIRED";
  }

  // Foreign customers: never automatically add GST.
  if (country !== "IN") {
    if (!exportEligible) {
      return "REVIEW_REQUIRED";
    }

    return validLut
      ? "EXPORT_LUT"
      : "REVIEW_REQUIRED";
  }

  if (!/^\d{2}$/.test(String(customerStateCode || "")) ||
      !/^\d{2}$/.test(String(supplierStateCode || ""))) {
    return "REVIEW_REQUIRED";
  }

  return String(customerStateCode) === String(supplierStateCode)
    ? "DOMESTIC_CGST_SGST"
    : "DOMESTIC_IGST";
};

const calculatePaymentTax = ({ baseAmount, currency, billingAddress }) => {
  const base = Number(baseAmount);

  if (!Number.isFinite(base) || base <= 0) {
    throw new ApiError(400, "Invalid payment base amount");
  }

  const disabledResult = {
    baseAmount: base,
    gstAmount: 0,
    gstRate: 0,
    taxType: "NONE",
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    totalAmount: base,
  };

  if (String(process.env.GST_ENABLED).toLowerCase() !== "true") {
    return disabledResult;
  }

  if (String(currency).toUpperCase() !== "INR") {
    return disabledResult;
  }

  const gstin = String(process.env.GSTIN || "").trim();
  const supplierStateCode = String(
    process.env.GST_REGISTERED_STATE_CODE || ""
  ).trim();

  const customerStateCode = String(
    billingAddress?.stateCode ||
    billingAddress?.state_code ||
    ""
  ).trim();

  const gstRate = Number(process.env.GST_RATE || 18);

  if (
    !/^\d{2}[A-Z0-9]{13}$/.test(gstin) ||
    !/^\d{2}$/.test(supplierStateCode) ||
    gstin.slice(0, 2) !== supplierStateCode ||
    !/^\d{2}$/.test(customerStateCode) ||
    !Number.isFinite(gstRate) ||
    gstRate <= 0 ||
    gstRate > 100
  ) {
    throw new ApiError(
      400,
      "Valid GST registration and customer billing state code are required"
    );
  }

  const gstAmount = Number((base * gstRate / 100).toFixed(2));
  const sameState = supplierStateCode === customerStateCode;

  const cgstAmount = sameState
    ? Number((gstAmount / 2).toFixed(2))
    : 0;

  const sgstAmount = sameState
    ? Number((gstAmount - cgstAmount).toFixed(2))
    : 0;

  return {
    baseAmount: base,
    gstAmount,
    gstRate,
    taxType: sameState ? "CGST_SGST" : "IGST",
    cgstAmount,
    sgstAmount,
    igstAmount: sameState ? 0 : gstAmount,
    totalAmount: Number((base + gstAmount).toFixed(2)),
  };
};

const normalizePlan = (value) => {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+PLAN$/, "");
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
  // Format payment response
  formatPaymentDto(payment, invoice = null) {
    const raw = payment.toJSON
      ? payment.toJSON()
      : payment;

    const linkedInvoice =
      invoice ||
      (Array.isArray(raw.invoices) && raw.invoices.length
        ? raw.invoices[0]
        : null);

    return {
      id: raw.id,
      paymentId: raw.paymentId,
      razorpayOrderId: raw.razorpayOrderId,
      razorpayPaymentId: raw.razorpayPaymentId,
      razorpayInvoiceId:
        raw.razorpayInvoiceId ||
        linkedInvoice?.razorpayInvoiceId ||
        null,
      invoiceId: linkedInvoice?.id || null,
      invoiceNumber:
        linkedInvoice?.invoiceNumber ||
        raw.invoiceNumber ||
        null,
      invoiceStatus: linkedInvoice?.status || null,
      customerName: raw.customerName,
      email: raw.email,
      amount: Number(raw.amount),
      baseAmount: Number(raw.baseAmount ?? raw.amount),
      gstAmount: Number(raw.gstAmount || 0),
      gstRate: Number(raw.gstRate || 0),
      taxType: raw.taxType || "NONE",
      currency: raw.currency,
      plan: raw.plan,
      domain: raw.domain,
      status: raw.status,
      paymentMethod: raw.paymentMethod,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  }

  // CREATE PAYMENT
  async createPayment(data, idempotencyKey, user) {
    if (!user || !user.id) {
      throw new ApiError(401, "Authenticated user is required");
    }

    if (!idempotencyKey) {
      throw new ApiError(400, "Idempotency key is required");
    }

    if (!data || typeof data !== "object") {
      throw new ApiError(400, "Invalid payment request");
    }

    const customerName = String(
      data.customerName ||
      data.billing?.fullName ||
      user.name ||
      ""
    ).trim();

    const email = String(
      data.email ||
      data.billing?.email ||
      user.email ||
      ""
    ).trim().toLowerCase();

    if (!customerName || !email) {
      throw new ApiError(
        400,
        "Customer name and email are required"
      );
    }

    const countryCode = String(
      data.billing?.countryCode ||
      data.countryCode ||
      ""
    ).trim().toUpperCase();

    if (!/^[A-Z]{2}$/.test(countryCode)) {
      throw new ApiError(
        400,
        "Valid billing country code is required"
      );
    }

    const currency = countryCode === "IN" ? "INR" : "USD";

    if (String(data.currency || "").toUpperCase() !== currency) {
      throw new ApiError(
        400,
        "Currency does not match billing country"
      );
    }

    const plan = normalizePlan(data.plan);

    if (!PLANS[plan]) {
      throw new ApiError(
        400,
        "Invalid or unsupported paid plan"
      );
    }

    const baseAmount = PLANS[plan][currency];

    const billingAddress =
      data.billingAddress ||
      data.billing?.address ||
      null;

    const tax = calculatePaymentTax({
      baseAmount,
      currency,
      billingAddress,
    });

    const amount = tax.totalAmount;

    const scopedIdempotencyKey =
      `u:${user.id}:${idempotencyKey}`;

    // Reserve the customer-scoped idempotency key.
    try {
      await idempotencyRepository.create({
        key: scopedIdempotencyKey,
        response: {
          state: "PROCESSING",
          userId: String(user.id),
        },
      });
    } catch (error) {
      const existing = await idempotencyRepository.find(
        scopedIdempotencyKey
      );

      if (!existing) {
        throw error;
      }

      if (
        existing.response?.state === "COMPLETED" &&
        existing.response?.userId === String(user.id)
      ) {
        return {
          order: existing.response.order,
          payment: existing.response.payment,
        };
      }

      throw new ApiError(
        409,
        "This payment request is already processing or requires reconciliation."
      );
    }

    let order = null;

    try {
      // Create Razorpay order
      order = await razorpay.orders.create({
        amount: Math.round(amount * 100),
        currency,
        receipt: `HA-${uuidv4().replace(/-/g, "").slice(0, 20)}`,
        notes: {
          hostage_user_id: String(user.id),
          plan,
        },
      });

      // Save payment record
      const payment = await paymentRepository.create({
        userId: user.id,
        paymentId: uuidv4(),
        customerName,
        email,
        billingAddress,
        amount,
        baseAmount: tax.baseAmount,
        gstAmount: tax.gstAmount,
        gstRate: tax.gstRate,
        taxType: tax.taxType,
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

      // Mark idempotency request completed
      await idempotencyRepository.update(
        scopedIdempotencyKey,
        {
          state: "COMPLETED",
          userId: String(user.id),
          order,
          payment: paymentData,
        }
      );

      return {
        order,
        payment: paymentData,
      };

    } catch (error) {
      if (!order) {
        await idempotencyRepository.delete(
          scopedIdempotencyKey
        );
      } else {
        // Preserve reservation when Razorpay created an order.
        // Reconciliation is required before another order is created.
        try {
          await idempotencyRepository.update(
            scopedIdempotencyKey,
            {
              state: "RECONCILIATION_REQUIRED",
              userId: String(user.id),
              razorpayOrderId: order.id,
            }
          );
        } catch (updateError) {
          config.logger.error(
            `Idempotency reconciliation update failed: ${updateError.message}`
          );
        }
      }

      throw error;
    }
  }

  // VERIFY PAYMENT
  async verifyPayment(data, user) {
    if (!user || !user.id) {
      throw new ApiError(401, "Authenticated user is required");
    }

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
      throw new ApiError(
        400,
        "Missing payment verification data"
      );
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;

    if (!secret) {
      throw new ApiError(
        500,
        "Payment verification configuration is missing"
      );
    }

    // Verify Razorpay HMAC signature
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (!safeEqual(expectedSignature, razorpay_signature)) {
      throw new ApiError(400, "Invalid payment signature");
    }

    const paymentRecord =
      await paymentRepository.findByOrderId(
        razorpay_order_id
      );

    if (!paymentRecord) {
      throw new ApiError(404, "Payment record not found");
    }

    // Never allow access to a payment with missing or different ownership.
    if (
      String(paymentRecord.userId) !== String(user.id)
    ) {
      throw new ApiError(404, "Payment record not found");
    }

    if (
      paymentRecord.razorpayPaymentId &&
      paymentRecord.razorpayPaymentId !== razorpay_payment_id
    ) {
      throw new ApiError(409, "Payment ID mismatch");
    }

    if (paymentRecord.status === "SUCCESS") {
      return {
        payment: this.formatPaymentDto(paymentRecord),
        invoice: null,
      };
    }

    // Fetch actual payment details from Razorpay
    const [razorpayPayment, razorpayOrder] =
      await Promise.all([
        razorpay.payments.fetch(razorpay_payment_id),
        razorpay.orders.fetch(razorpay_order_id),
      ]);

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
      Number(razorpayOrder.amount) !== expectedAmount ||
      razorpayPayment.currency !== paymentRecord.currency ||
      razorpayOrder.currency !== paymentRecord.currency
    ) {
      throw new ApiError(
        400,
        "Payment amount or currency mismatch"
      );
    }

    if (
      razorpayPayment.status !== "captured" &&
      razorpayPayment.captured !== true
    ) {
      throw new ApiError(
        400,
        "Payment has not been captured"
      );
    }

    const invoiceNumber = `HA-${Date.now()}`;

    // Update payment only after Razorpay verification.
    await paymentRecord.update({
      status: "SUCCESS",
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      razorpayInvoiceId:
        razorpayPayment.invoice_id || null,
      invoiceNumber,
      paymentMethod: getPaymentMethod(
        razorpayPayment.method
      ),
    });

    // Email notification is non-blocking for payment success.
    try {
      await emailQueue.add("sendEmail", {
        to: paymentRecord.email,
        subject: "Payment Successful",
        html: "<h2>Payment Successful</h2>",
      });
    } catch (error) {
      config.logger.warn(
        `Email queue skipped: ${error.message}`
      );
    }

    // Synchronize invoice with Razorpay.
    let invoice = null;

    try {
      invoice =
        await invoiceService.createOrSyncInvoiceForPayment(
          paymentRecord,
          { razorpayPayment }
        );
    } catch (error) {
      config.logger.warn(
        `Invoice synchronization deferred for ${paymentRecord.paymentId}: ${error.message}`
      );

      // Queue fallback only when workers are enabled.
      if (config.ENABLE_REDIS && config.ENABLE_WORKERS) {
        try {
          await invoiceQueue.add("generateInvoice", {
            paymentId: paymentRecord.paymentId,
          });
        } catch (queueError) {
          config.logger.error(
            `Invoice queue failed: ${queueError.message}`
          );
        }
      }
    }

    return {
      payment: this.formatPaymentDto(
        paymentRecord,
        invoice
      ),
      invoice,
    };
  }

  // GET SINGLE PAYMENT
  async getPayment(paymentId, userId) {
    if (!userId) {
      throw new ApiError(401, "Authentication required");
    }

    const payment =
      await paymentRepository.findByIdForUser(
        paymentId,
        userId
      );

    if (!payment) {
      throw new ApiError(404, "Payment not found");
    }

    return this.formatPaymentDto(payment);
  }

  // GET CUSTOMER PAYMENT HISTORY
  async getPayments(userId, query = {}) {
    if (!userId) {
      throw new ApiError(401, "Authentication required");
    }

    const page = Math.max(
      1,
      Number(query.page) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, Number(query.limit) || 20)
    );

    const { rows, count } =
      await paymentRepository.findAllByUser(
        userId,
        { page, limit }
      );

    return {
      payments: rows.map((payment) =>
        this.formatPaymentDto(payment)
      ),
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit) || 1,
      },
    };
  }
}

module.exports = new PaymentService();
