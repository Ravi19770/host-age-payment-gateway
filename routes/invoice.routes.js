
const express = require("express");
const router = express.Router();

const auth = require("../middlewares/auth.middleware");
const invoiceController = require("../controller/invoice.controller");

// All invoice routes require authentication.
router.post(
  "/generate/:paymentId",
  auth,
  invoiceController.generateInvoice
);

router.get("/", auth, invoiceController.getInvoices);

router.get("/:id/download", auth, invoiceController.downloadInvoice);

router.post("/:id/sync", auth, invoiceController.syncInvoice);

router.get("/:id", auth, invoiceController.getInvoice);

module.exports = router;
