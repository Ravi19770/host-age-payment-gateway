
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middlewares/auth.middleware");
const idempotency = require("../middlewares/idempotency.middleware");
const paymentController = require("../controller/payment.controller");

// Create Razorpay Order
router.post(
  "/create-order",
  authMiddleware,
  idempotency,
  paymentController.createOrder
);

// Verify Razorpay Payment
router.post(
  "/verify",
  authMiddleware,
  paymentController.verifyPayment
);

// Get all payments for authenticated customer
router.get(
  "/",
  authMiddleware,
  paymentController.getPayments
);

// Get single payment for authenticated customer
router.get(
  "/:id",
  authMiddleware,
  paymentController.getPayment
);

module.exports = router;
