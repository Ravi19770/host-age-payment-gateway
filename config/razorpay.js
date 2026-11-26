const Razorpay = require("razorpay");

if (
  process.env.NODE_ENV !== "test" &&
  (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)
) {
  throw new Error("Razorpay env keys missing");
}

let razorpay;

if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
  razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
} else {
  // In test environments where keys are omitted, tests should mock this module.
  const missingKeyProxy = () => {
    throw new Error("Razorpay env keys missing");
  };
  razorpay = {
    orders: { create: missingKeyProxy, fetch: missingKeyProxy },
    payments: { fetch: missingKeyProxy },
    invoices: { create: missingKeyProxy, fetch: missingKeyProxy, all: missingKeyProxy },
    subscriptions: { fetch: missingKeyProxy },
  };
}

module.exports = razorpay;
