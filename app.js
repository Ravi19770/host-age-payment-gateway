
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const auth = require("./middlewares/auth.middleware");

const app = express();

app.use(cors({
  origin: [
    "http://localhost:3000",
    "https://host-age.in",
    "https://www.host-age.in"
  ],
  credentials: true
}));
app.use(helmet());
app.use(morgan("dev"));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Payment routes
app.use("/api/payment", require("./routes/payment.routes"));

// Invoice routes
app.use("/api/invoices", require("./routes/invoice.routes"));

// Authenticated customer information
app.get("/api/auth/me", auth, (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      id: req.user.id,
      name: req.user.name || req.user.customerName || null,
      email: req.user.email || null,
    },
  });
});


app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Payment Gateway API is running",
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Payment Gateway API is healthy",
    timestamp: new Date().toISOString(),
  });
});

// Error handling
app.use(require("./middlewares/notFound.middleware"));
app.use(require("./middlewares/error.middleware"));

module.exports = app;
