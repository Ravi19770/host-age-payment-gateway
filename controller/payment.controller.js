const paymentService = require("../services/payment.service");
const asyncHandler = require("../utils/asyncHandler");

// Create Razorpay Order
exports.createOrder = asyncHandler(async (req, res) => {
  const result = await paymentService.createPayment(
    req.body,
    req.idempotencyKey
  );

  return res.status(201).json({
    success: true,
    order: result.order,
    payment: result.payment,
  });
});

// Verify Razorpay Payment
exports.verifyPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyPayment(req.body);

  return res.status(200).json({
    success: true,
    message: "Payment verified successfully",
    payment: result.payment,
  });
});

// Get Single Payment
exports.getPayment = asyncHandler(async (req, res) => {
  const payment = await paymentService.getPayment(req.params.id);

  return res.json({
    success: true,
    payment,
  });
});

// Get All Payments
exports.getPayments = asyncHandler(async (req, res) => {
  const payments = await paymentService.getPayments();

  return res.json({
    success: true,
    payments,
  });
});