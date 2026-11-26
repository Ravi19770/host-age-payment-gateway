const Refund = require("../models/refund");

class RefundRepository {
  async create(data, options = {}) {
    return Refund.create(data, options);
  }

  async getAll(options = {}) {
    return Refund.findAll(options);
  }

  async findById(id) {
    return Refund.findByPk(id);
  }

  async findByRazorpayRefundId(razorpayRefundId) {
    return Refund.findOne({
      where: { razorpayRefundId },
    });
  }

  async findByPaymentId(paymentId) {
    return Refund.findOne({
      where: { paymentId },
    });
  }

  async updateById(id, data) {
    const refund = await Refund.findByPk(id);

    if (!refund) {
      return null;
    }

    return refund.update(data);
  }
}

module.exports = new RefundRepository();