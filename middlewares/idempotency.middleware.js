const crypto = require("crypto");
const repository = require("../repositories/idempotency.repository");

module.exports = async (req, res, next) => {
  try {
    // Frontend se key lo, warna generate kar lo
    let key = req.headers["idempotency-key"];

    if (!key) {
      key = crypto.randomUUID();
    }

    // Check duplicate request
    const existing = await repository.find(key);

    if (existing) {
      return res.status(200).json(existing.response);
    }

    // Save key for controller/service
    req.idempotencyKey = key;

    next();
  } catch (err) {
    next(err);
  }
};