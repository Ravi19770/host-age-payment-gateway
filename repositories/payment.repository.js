const Payment = require("../models/Payment");

class PaymentRepository {

  async create(data) {
    return await Payment.create(data);
  }

  async findById(paymentId) {
    return await Payment.findOne({
      where: { paymentId }
    });
  }

  async getAll() {
    return await Payment.findAll();
  }

  async updateStatus(paymentId, status) {
    await Payment.update(
      { status },
      {
        where: { paymentId }
      }
    );

    return this.findById(paymentId);
  }

  async findByOrderId(orderId) {
    return await Payment.findOne({
      where: {
        razorpayOrderId: orderId,
      },
    });
  }

}

module.exports = new PaymentRepository();