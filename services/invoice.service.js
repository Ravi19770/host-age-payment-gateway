const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");

const Invoice = require("../models/invoice");
const Payment = require("../models/payment");

class InvoiceService {

  generateInvoiceNumber() {
    return `INV-${Date.now()}`;
  }

  async createInvoice(paymentId) {

    // Find payment
    const payment = await Payment.findOne({
      where: { paymentId }
    });

    if (!payment) {
      throw new Error("Payment not found");
    }

    // Prevent duplicate invoice
    const existing = await Invoice.findOne({
      where: {
        invoiceNumber: `INV-${payment.paymentId}`
      }
    });

    if (existing) {
      return existing;
    }

    const amount = Number(payment.amount);
    const gst = Number((amount * 0.18).toFixed(2));
    const total = Number((amount + gst).toFixed(2));

    const invoice = await Invoice.create({
      invoiceNumber: `INV-${payment.paymentId}`,
      amount,
      gst,
      total,
      pdfPath: null,
    });

    const pdfPath = await this.createPDF(invoice);

    invoice.pdfPath = pdfPath;

    await invoice.save();

    console.log("✅ Invoice Created:", invoice.invoiceNumber);

    return invoice;
  }

  async createPDF(invoice) {

    const fileName = `${invoice.invoiceNumber}.pdf`;

    const dir = path.join(process.cwd(), "uploads", "invoice");

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const filePath = path.join(dir, fileName);

    const doc = new PDFDocument();

    doc.pipe(fs.createWriteStream(filePath));

    doc.fontSize(20).text("INVOICE", { align: "center" });

    doc.moveDown();

    doc.text(`Invoice No: ${invoice.invoiceNumber}`);
    doc.text(`Amount: ₹${invoice.amount}`);
    doc.text(`GST: ₹${invoice.gst}`);
    doc.text(`Total: ₹${invoice.total}`);

    doc.moveDown();

    doc.text("Payment Successful");

    doc.end();

    return filePath;
  }
}

module.exports = new InvoiceService();