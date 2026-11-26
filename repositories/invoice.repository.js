const { Op } = require("sequelize");
const Invoice = require("../models/invoice");
const Payment = require("../models/payment");
const Subscription = require("../models/subscription");

const ALLOWED_SORT_FIELDS = new Set([
  "createdAt",
  "issuedAt",
  "paidAt",
  "total",
  "amount",
  "status",
  "invoiceNumber",
]);

class InvoiceRepository {
  async create(data, options = {}) {
    return Invoice.create(data, options);
  }

  async findByIdForUser(identifier, userId) {
    const where = { userId };

    if (/^\d+$/.test(String(identifier))) {
      where.id = Number(identifier);
    } else if (String(identifier).startsWith("inv_")) {
      where.razorpayInvoiceId = String(identifier);
    } else {
      where[Op.or] = [
        { invoiceNumber: String(identifier) },
        { razorpayInvoiceId: String(identifier) },
      ];
    }

    return Invoice.findOne({
      where,
      include: [
        {
          model: Payment,
          as: "payment",
          required: false,
          attributes: [
            "paymentId",
            "razorpayOrderId",
            "razorpayPaymentId",
            "status",
            "paymentMethod",
            "plan",
            "domain",
          ],
        },
        {
          model: Subscription,
          as: "subscription",
          required: false,
          attributes: [
            "id",
            "razorpaySubscriptionId",
            "plan",
            "status",
            "currentPeriodStart",
            "currentPeriodEnd",
          ],
        },
      ],
    });
  }

  async findAllByUser(
    userId,
    { page = 1, limit = 10, sortBy = "createdAt", sortOrder = "DESC", status } = {}
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
    const safeSortBy = ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : "createdAt";
    const safeSortOrder = String(sortOrder).toUpperCase() === "ASC" ? "ASC" : "DESC";

    const where = { userId };
    if (status) {
      where.status = String(status).trim().toLowerCase();
    }

    return Invoice.findAndCountAll({
      where,
      limit: safeLimit,
      offset: (safePage - 1) * safeLimit,
      order: [[safeSortBy, safeSortOrder]],
      include: [
        {
          model: Payment,
          as: "payment",
          required: false,
          attributes: [
            "paymentId",
            "razorpayOrderId",
            "razorpayPaymentId",
            "status",
            "paymentMethod",
            "plan",
            "domain",
          ],
        },
        {
          model: Subscription,
          as: "subscription",
          required: false,
          attributes: [
            "id",
            "razorpaySubscriptionId",
            "plan",
            "status",
          ],
        },
      ],
    });
  }

  async findByRazorpayInvoiceId(razorpayInvoiceId) {
    if (!razorpayInvoiceId) return null;
    return Invoice.findOne({ where: { razorpayInvoiceId } });
  }

  async findByPaymentId(paymentId) {
    if (!paymentId) return null;
    return Invoice.findOne({ where: { paymentId } });
  }

  async findByRazorpayPaymentId(razorpayPaymentId) {
    if (!razorpayPaymentId) return null;
    return Invoice.findOne({ where: { razorpayPaymentId } });
  }

  async findByRazorpayOrderId(razorpayOrderId) {
    if (!razorpayOrderId) return null;
    return Invoice.findOne({ where: { razorpayOrderId } });
  }
}

module.exports = new InvoiceRepository();
