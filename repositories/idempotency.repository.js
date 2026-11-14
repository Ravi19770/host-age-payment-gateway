const IdempotencyKey = require("../models/IdempotencyKey");

class IdempotencyRepository {
  async find(key) {
    return IdempotencyKey.findOne({
      where: { key },
    });
  }

  async create(data) {
    return IdempotencyKey.create(data);
  }

  async update(key, response) {
    const record = await this.find(key);

    if (!record) return null;

    await record.update({ response });

    return record;
  }

  async delete(key) {
    return IdempotencyKey.destroy({
      where: { key },
    });
  }
}

module.exports = new IdempotencyRepository();