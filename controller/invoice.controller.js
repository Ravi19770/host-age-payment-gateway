
const asyncHandler = require("../utils/asyncHandler");
const invoiceService = require("../services/invoice.service");

class InvoiceController {
  // POST /api/invoices/generate/:paymentId
  generateInvoice = asyncHandler(async (req, res) => {
    const invoice = await invoiceService.createOrSyncInvoiceForPayment(
      req.params.paymentId,
      { userId: req.user.id }
    );

    return res.status(201).json({
      success: true,
      invoice: invoiceService.formatInvoiceDto(invoice),
    });
  });

  // GET /api/invoices
  getInvoices = asyncHandler(async (req, res) => {
    const result = await invoiceService.listCustomerInvoices(
      req.user.id,
      req.query
    );

    return res.status(200).json({
      success: true,
      ...result,
    });
  });

  // GET /api/invoices/:id
  getInvoice = asyncHandler(async (req, res) => {
    const invoice = await invoiceService.getCustomerInvoice(
      req.params.id,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      invoice,
    });
  });

  // GET /api/invoices/:id/download
  downloadInvoice = asyncHandler(async (req, res) => {
    const result = await invoiceService.downloadCustomerInvoice(
      req.params.id,
      req.user.id
    );

    if (result.mode === "stream") {
      res.setHeader("Content-Type", result.contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.filename}"`
      );
      res.setHeader("Cache-Control", "private, no-store");

      return res.status(200).send(result.buffer);
    }

    if (
      req.query.redirect === "false" ||
      String(req.headers.accept || "").includes("application/json")
    ) {
      return res.status(200).json({
        success: true,
        downloadUrl: result.url,
        invoice: result.invoice,
      });
    }

    return res.redirect(302, result.url);
  });

  // POST /api/invoices/:id/sync
  syncInvoice = asyncHandler(async (req, res) => {
    const invoice = await invoiceService.syncCustomerInvoice(
      req.params.id,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      invoice,
    });
  });
}

module.exports = new InvoiceController();
