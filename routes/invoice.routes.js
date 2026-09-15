const express = require("express");
const router = express.Router();

const auth = require("../middlewares/auth.middleware");
const invoiceController = require("../controller/invoice.controller");

// Generate invoice
router.post(
  "/generate/:paymentId",
  auth,
  invoiceController.generateInvoice
);

// Get invoice
router.get(
  "/:id",
  auth,
  invoiceController.getInvoice
);

module.exports = router;