
const Payment = require("../models/payment");
const Invoice = require("../models/invoice");

class PaymentRepository {
  async create(data) {
    return Payment.create(data);
  }

  async findById(paymentId) {
    return Payment.findOne({
      where: { paymentId },
    });
  }

  // Find a payment belonging to a specific customer
  async findByIdForUser(paymentId, userId) {
    return Payment.findOne({
      where: {
        paymentId,
        userId,
      },
      include: [
        {
          model: Invoice,
          as: "invoices",
          required: false,
          attributes: [
            "id",
            "invoiceNumber",
            "razorpayInvoiceId",
            "status",
            "shortUrl",
            "invoiceUrl",
            "total",
            "currency",
            "issuedAt",
            "paidAt",
          ],
        },
      ],
    });
  }

  async findByOrderId(orderId) {
    return Payment.findOne({
      where: {
        razorpayOrderId: orderId,
      },
    });
  }

  async findByRazorpayPaymentId(razorpayPaymentId) {
    return Payment.findOne({
      where: { razorpayPaymentId },
    });
  }

  async findByRazorpayInvoiceId(razorpayInvoiceId) {
    return Payment.findOne({
      where: { razorpayInvoiceId },
    });
  }

  async findAllByUser(userId, { page = 1, limit = 20 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(
      100,
      Math.max(1, Number(limit) || 20)
    );

    return Payment.findAndCountAll({
      where: { userId },
      limit: safeLimit,
      offset: (safePage - 1) * safeLimit,
      order: [["createdAt", "DESC"]],
      distinct: true,
      include: [
        {
          model: Invoice,
          as: "invoices",
          required: false,
          attributes: [
            "id",
            "invoiceNumber",
            "razorpayInvoiceId",
            "status",
            "shortUrl",
            "invoiceUrl",
            "total",
            "currency",
            "issuedAt",
            "paidAt",
          ],
        },
      ],
    });
  }

  async updateStatus(paymentId, status) {
    await Payment.update(
      { status },
      {
        where: { paymentId },
      }
    );

    return this.findById(paymentId);
  }

  async getAll() {
    return Payment.findAll({
      order: [["createdAt", "DESC"]],
    });
  }
}

module.exports = new PaymentRepository();
