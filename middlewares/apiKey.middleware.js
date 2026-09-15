// src/middlewares/apiKey.middleware.js

const ApiKey =
require("../models/ApiKey");

module.exports = async (
  req,
  res,
  next
) => {

  const key =
  req.headers["x-api-key"];

  if (!key) {
    return res.status(401).json({
      success: false,
      message: "API Key Missing",
    });
  }

  const apiKey =
  await ApiKey.findOne({ key });

  if (!apiKey) {
    return res.status(401).json({
      success: false,
      message: "Invalid API Key",
    });
  }

  next();
};