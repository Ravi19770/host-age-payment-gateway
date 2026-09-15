const express = require("express");
const router = express.Router();

const webhookController = require("../controller/webhook.controller");
router.post(
  "/razorpay",
  express.raw({ type: "application/json" }),
  webhookController.paymentWebhook
);

module.exports = router;