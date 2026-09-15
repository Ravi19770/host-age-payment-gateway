const express = require("express");
const router = express.Router();

const bitrixController = require("../controllers/bitrix.controller");

// Create Contact + Deal
router.post(
  "/create",
  bitrixController.createLead
);

// Update Deal after payment success
router.put(
  "/update",
  bitrixController.updateDeal
);

module.exports = router;