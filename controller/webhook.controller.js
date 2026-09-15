const crypto = require("crypto");

exports.paymentWebhook = async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];

    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

    // IMPORTANT: raw body buffer → string
    const body = req.body.toString();

    const expected = crypto
      .createHmac("sha256", secret)
      .update(body)
      .digest("hex");

    if (signature !== expected) {
      return res.status(400).json({
        success: false,
        message: "Invalid signature",
      });
    }

    const event = JSON.parse(body).event;

    switch (event) {
      case "payment.captured":
        console.log("PAYMENT SUCCESS");
        break;

      case "payment.failed":
        console.log("PAYMENT FAILED");
        break;
    }

    return res.json({ received: true });

  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};