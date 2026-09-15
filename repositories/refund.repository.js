const Refund =
require("../models/Refund");

class RefundRepository {

  async create(data) {
    return await Refund.create(data);
  }

  async getAll() {
    return await Refund.findAll();
  }

}

module.exports =
new RefundRepository();