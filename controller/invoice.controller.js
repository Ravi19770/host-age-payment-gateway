const { error } = require("node:console");
const Invoice = require("../models/invoice");

const Payment = require("../models/Payment");

const InvoiceService = require("../services/invoice.service");

class InvoiceController {

  async generateInvoice(req, res) {
    // your code
  }

  async getInvoice(req, res) {
    try {
      const invoice = await Invoice.findById(req.params.id);

      if (!invoice) {
        return res.status(404).json({
          success: false,
          message: "Invoice not found"
        });
      }

      return res.json({
        success: true,
        invoice
      });

    } catch (error) {
      return res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }
}

module.exports = new InvoiceController();