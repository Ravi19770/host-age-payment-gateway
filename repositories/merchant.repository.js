const Merchant =
require("../models/Merchant");

class MerchantRepository {

  async create(data) {
    return await Merchant.create(data);
  }

  async findById(id) {
    return await Merchant.findByPk(id);
  }

  async getAll() {
    return await Merchant.findAll();
  }

}

module.exports =
new MerchantRepository();