const IdempotencyKey =
require("../models/IdempotencyKey");

class IdempotencyRepository {

  async find(key) {
    return await IdempotencyKey.findOne({
      where: {
        key,
      },
    });
  }

  async create(data) {
    return await IdempotencyKey.create(data);
  }

}

module.exports =
new IdempotencyRepository();