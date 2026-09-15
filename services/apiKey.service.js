// src/services/apiKey.service.js

const crypto = require("crypto");


function generateApiKey() {
  return crypto
    .randomBytes(32)
    .toString("hex");
}

module.exports = {
  generateApiKey,
};