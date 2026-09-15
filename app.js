const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");


const app = express();

app.use(cors());
app.use(helmet());
app.use(morgan("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/api/payment", require("./routes/payment.routes"));


// Auth
app.get("/api/auth/me", (req, res) => {
  res.json({
    success: true,
    user: {
      id: 1,
      name: "Test User",
      email: "test@host-age.in",
    },
  });
});

// Error handling
app.use(require("./middlewares/notFound.middleware"));
app.use(require("./middlewares/error.middleware"));

module.exports = app;