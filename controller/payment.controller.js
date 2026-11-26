const paymentService = require("../services/payment.service");
const asyncHandler = require("../utils/asyncHandler");

// Create Razorpay Order
exports.createOrder = asyncHandler(async (req, res) => {
  const result = await paymentService.createPayment(
    req.body,
    req.idempotencyKey,
    req.user
  );

  return res.status(201).json({
    success: true,
    order: result.order,
    payment: result.payment,
  });
});

// Verify Razorpay Payment
exports.verifyPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyPayment(req.body, req.user);

  return res.status(200).json({
    success: true,
    message: "Payment verified successfully",
    payment: result.payment,
    invoice: result.invoice || null,
  });
});

// Get Single Payment (scoped to authenticated user)
exports.getPayment = asyncHandler(async (req, res) => {
  const payment = await paymentService.getPayment(req.params.id, req.user.id);

  return res.json({
    success: true,
    payment,
  });
});

// Get All Payments (scoped to authenticated user)
exports.getPayments = asyncHandler(async (req, res) => {
  const result = await paymentService.getPayments(req.user.id, req.query);

  return res.json({
    success: true,
    ...result,
  });
});
