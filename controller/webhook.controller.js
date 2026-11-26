const webhookService = require("../services/webhook.service");

exports.paymentWebhook = async (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Raw webhook body is required",
      });
    }

    const result = await webhookService.handleEvent(
      req.body,
      req.headers["x-razorpay-signature"],
      req.headers
    );

    return res.status(200).json(result);
  } catch (err) {
    const statusCode =
      Number.isInteger(err.statusCode) &&
      err.statusCode >= 400 &&
      err.statusCode <= 599
        ? err.statusCode
        : 500;

    console.error("Razorpay webhook processing failed:", err);

    return res.status(statusCode).json({
      success: false,
      message:
        statusCode === 500
          ? "Webhook processing failed"
          : err.message,
    });
  }
};