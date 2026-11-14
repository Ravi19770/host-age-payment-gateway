const crypto = require("crypto");
const repository = require("../repositories/idempotency.repository");

module.exports = (req, res, next) => {
  const key = req.headers["idempotency-key"];

  if (!key || typeof key !== "string" || key.length > 128) {
    return res.status(400).json({
      success: false,
      message: "A valid Idempotency-Key header is required",
    });
  }

  req.idempotencyKey = key.trim();
  next();
};