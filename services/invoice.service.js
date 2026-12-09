const axios = require("axios");
const PDFDocument = require("pdfkit");
const razorpay = require("../config/razorpay");
const ApiError = require("../utils/ApiError");

const Invoice = require("../models/invoice");
const Payment = require("../models/payment");
const Subscription = require("../models/subscription");
const invoiceRepository = require("../repositories/invoice.repository");

const TRUSTED_RAZORPAY_HOSTS = new Set([
  "rzp.io",
  "razorpay.com",
]);

const isTrustedRazorpayUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return false;

  try {
    const parsed = new URL(rawUrl);

    if (parsed.protocol !== "https:") return false;

    const hostname = parsed.hostname.toLowerCase();

    return (
      TRUSTED_RAZORPAY_HOSTS.has(hostname) ||
      hostname.endsWith(".rzp.io") ||
      hostname.endsWith(".razorpay.com") ||
      /^rzp-\d+-prod-api-invoices\.s3\.ap-south-1\.amazonaws\.com$/.test(hostname)
    );
  } catch {
    return false;
  }
};

const sanitizeRazorpayUrl = (rawUrl) => {
  return isTrustedRazorpayUrl(rawUrl) ? rawUrl : null;
};

const toMajorUnits = (minorAmount) => {
  if (
    minorAmount === undefined ||
    minorAmount === null ||
    Number.isNaN(Number(minorAmount))
  ) {
    return null;
  }

  return Number((Number(minorAmount) / 100).toFixed(2));
};

const toDateFromUnix = (unixSeconds) => {
  if (!unixSeconds || Number.isNaN(Number(unixSeconds))) {
    return null;
  }

  return new Date(Number(unixSeconds) * 1000);
};

const sanitizeFilenamePart = (value) => {
  return String(value || "invoice")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 64);
};

const mapRazorpayError = (
  err,
  fallbackMessage = "Razorpay API error"
) => {
  const statusCode =
    err?.statusCode ||
    err?.response?.status ||
    err?.status;

  const description =
    err?.error?.description ||
    err?.response?.data?.error?.description ||
    err?.message ||
    fallbackMessage;

  if (statusCode === 404) {
    return new ApiError(404, description);
  }

  return new ApiError(502, description);
};

class InvoiceService {
  isTrustedRazorpayUrl(url) {
    return isTrustedRazorpayUrl(url);
  }

  generateInvoiceNumber() {
    return `INV-${Date.now()}`;
  }

  buildTaxDetails(rzpInvoice, amount, gst, total) {
    const lineItems = Array.isArray(rzpInvoice?.line_items)
      ? rzpInvoice.line_items.map((item) => ({
        name: item.name || null,
        description: item.description || null,
        quantity: item.quantity || 1,
        amount: toMajorUnits(item.amount),
        taxableAmount: toMajorUnits(item.taxable_amount),
        taxAmount: toMajorUnits(item.tax_amount),
        grossAmount: toMajorUnits(item.gross_amount),
        netAmount: toMajorUnits(item.net_amount),
        taxes: Array.isArray(item.taxes) ? item.taxes : [],
      }))
      : [];

    return {
      taxableAmount: amount,
      gstAmount: gst,
      totalAmount: total,
      lineItems,
    };
  }

  mapRazorpayInvoiceFields(rzpInvoice, context = {}) {
    const taxable = toMajorUnits(rzpInvoice.taxable_amount);
    const tax = toMajorUnits(rzpInvoice.tax_amount);
    const gross = toMajorUnits(rzpInvoice.gross_amount);
    const razorpayTotal = toMajorUnits(rzpInvoice.amount);

    const total =
      razorpayTotal ??
      gross ??
      (context.amount !== undefined && context.amount !== null
        ? Number(Number(context.amount).toFixed(2))
        : 0);

    const gst = tax ?? 0;

    const amount =
      taxable ??
      Number(Math.max(0, total - gst).toFixed(2));

    const customerDetails = rzpInvoice.customer_details || {};

    const customerName =
      customerDetails.customer_name ||
      customerDetails.name ||
      context.customerName ||
      null;

    const rawEmail =
      customerDetails.customer_email ||
      customerDetails.email ||
      context.customerEmail ||
      null;

    const customerEmail = rawEmail
      ? String(rawEmail).trim().toLowerCase()
      : null;

    const shortUrl = sanitizeRazorpayUrl(rzpInvoice.short_url);

    const invoiceUrl = sanitizeRazorpayUrl(
      rzpInvoice.invoice_url || rzpInvoice.short_url
    );

    const invoicePdfUrl = sanitizeRazorpayUrl(
      rzpInvoice.pdf || rzpInvoice.pdf_url
    );

    const status = rzpInvoice.status
      ? String(rzpInvoice.status).trim().toLowerCase()
      : "issued";

    return {
      razorpayInvoiceId: rzpInvoice.id,

      razorpayPaymentId:
        rzpInvoice.payment_id ||
        context.razorpayPaymentId ||
        null,

      razorpaySubscriptionId:
        rzpInvoice.subscription_id ||
        context.razorpaySubscriptionId ||
        null,

      razorpayOrderId:
        rzpInvoice.order_id ||
        context.razorpayOrderId ||
        null,

      invoiceNumber:
        rzpInvoice.invoice_number ||
        rzpInvoice.receipt ||
        context.invoiceNumber ||
        rzpInvoice.id,

      customerName,
      customerEmail,

      billingAddress:
        customerDetails.billing_address ||
        context.billingAddress ||
        null,

      plan:
        context.plan ||
        rzpInvoice.notes?.plan ||
        null,

      currency: String(
        rzpInvoice.currency || context.currency || "INR"
      ).toUpperCase(),

      amount,
      gst,

      taxDetails: this.buildTaxDetails(
        rzpInvoice,
        amount,
        gst,
        total
      ),

      total,
      status,
      invoiceUrl,
      shortUrl,
      invoicePdfUrl,

      issuedAt:
        toDateFromUnix(rzpInvoice.issued_at) ||
        toDateFromUnix(rzpInvoice.date) ||
        toDateFromUnix(rzpInvoice.created_at),

      paidAt: toDateFromUnix(rzpInvoice.paid_at),
    };
  }

  async resolveContext(rzpInvoice, context = {}) {
    let payment = context.payment || null;

    const notes = rzpInvoice.notes || {};

    const paymentId =
      context.paymentId ||
      notes.hostage_payment_id ||
      null;

    if (!payment && paymentId) {
      payment = await Payment.findOne({
        where: { paymentId },
      });
    }

    if (!payment && rzpInvoice.payment_id) {
      payment = await Payment.findOne({
        where: {
          razorpayPaymentId: rzpInvoice.payment_id,
        },
      });
    }

    if (!payment && rzpInvoice.order_id) {
      payment = await Payment.findOne({
        where: {
          razorpayOrderId: rzpInvoice.order_id,
        },
      });
    }

    let subscription = context.subscription || null;

    if (!subscription && context.subscriptionId) {
      subscription = await Subscription.findByPk(
        context.subscriptionId
      );
    }

    if (!subscription && rzpInvoice.subscription_id) {
      subscription = await Subscription.findOne({
        where: {
          razorpaySubscriptionId: rzpInvoice.subscription_id,
        },
      });
    }

    const userId =
      context.userId ??
      payment?.userId ??
      subscription?.userId ??
      (notes.hostage_user_id
        ? String(notes.hostage_user_id)
        : null);

    return {
      ...context,

      payment,
      subscription,

      userId,

      paymentId:
        context.paymentId ||
        payment?.paymentId ||
        paymentId ||
        null,

      subscriptionId:
        context.subscriptionId ||
        subscription?.id ||
        null,

      razorpayPaymentId:
        context.razorpayPaymentId ||
        payment?.razorpayPaymentId ||
        rzpInvoice.payment_id ||
        null,

      razorpayOrderId:
        context.razorpayOrderId ||
        payment?.razorpayOrderId ||
        rzpInvoice.order_id ||
        null,

      razorpaySubscriptionId:
        context.razorpaySubscriptionId ||
        subscription?.razorpaySubscriptionId ||
        rzpInvoice.subscription_id ||
        null,

      customerName:
        context.customerName ||
        payment?.customerName ||
        null,

      customerEmail:
        context.customerEmail ||
        payment?.email ||
        null,

      billingAddress:
        context.billingAddress ||
        payment?.billingAddress ||
        null,

      plan:
        context.plan ||
        payment?.plan ||
        subscription?.plan ||
        notes.plan ||
        null,

      currency:
        context.currency ||
        payment?.currency ||
        rzpInvoice.currency ||
        "INR",

      amount:
        context.amount ??
        (payment?.amount !== undefined
          ? Number(payment.amount)
          : null),

      baseAmount:
        payment?.baseAmount != null
          ? Number(payment.baseAmount)
          : null,

      gstAmount:
        payment?.gstAmount != null
          ? Number(payment.gstAmount)
          : 0,

      gstRate:
        payment?.gstRate != null
          ? Number(payment.gstRate)
          : 0,

      taxType: payment?.taxType || "NONE",
    };
  }

  async upsertFromRazorpayInvoice(rzpInvoice, context = {}) {
    if (!rzpInvoice || !rzpInvoice.id) {
      throw new ApiError(
        502,
        "Invalid invoice response from Razorpay"
      );
    }

    const resolved = await this.resolveContext(
      rzpInvoice,
      context
    );

    const mapped = this.mapRazorpayInvoiceFields(
      rzpInvoice,
      resolved
    );

    let existing =
      await invoiceRepository.findByRazorpayInvoiceId(
        rzpInvoice.id
      );

    if (!existing && resolved.paymentId) {
      existing = await invoiceRepository.findByPaymentId(
        resolved.paymentId
      );
    }

    if (!existing && mapped.razorpayPaymentId) {
      existing =
        await invoiceRepository.findByRazorpayPaymentId(
          mapped.razorpayPaymentId
        );
    }

    if (!existing && mapped.razorpayOrderId) {
      existing =
        await invoiceRepository.findByRazorpayOrderId(
          mapped.razorpayOrderId
        );
    }

    // Build local GST details from the saved payment tax calculation.
    const localGstAmount = Number(resolved.gstAmount || 0);
    const localBaseAmount = Number(resolved.baseAmount || 0);
    const localTaxType = resolved.taxType || "NONE";

    const createLocalGstInvoice =
      String(process.env.GST_ENABLED).toLowerCase() === "true" &&
      localGstAmount > 0 &&
      localBaseAmount > 0 &&
      ["CGST_SGST", "IGST"].includes(localTaxType);

    const localTaxDetails = createLocalGstInvoice
      ? {
          localTaxInvoice: true,
          source: "HOSTAGE_LOCAL",
          gstRate: Number(resolved.gstRate || 0),
          taxType: localTaxType,
          cgstAmount:
            localTaxType === "CGST_SGST"
              ? Number((localGstAmount / 2).toFixed(2))
              : 0,
          sgstAmount:
            localTaxType === "CGST_SGST"
              ? Number((localGstAmount - localGstAmount / 2).toFixed(2))
              : 0,
          igstAmount:
            localTaxType === "IGST" ? localGstAmount : 0,
          sacCode: process.env.GST_SAC_CODE || "",
          supplier: {
            legalName: process.env.GST_LEGAL_NAME || "",
            gstin: process.env.GSTIN || "",
            address: process.env.GST_REGISTERED_ADDRESS || "",
            stateName: process.env.GST_STATE_NAME || "",
            stateCode: process.env.GST_STATE_CODE || "",
          },
          customerStateCode:
            resolved.billingAddress?.stateCode ||
            resolved.billingAddress?.state_code ||
            "",
        }
      : null;

    // Preserve locally calculated GST details during Razorpay refresh.
    const preserveLocalGst =
      existing &&
      Number(existing.gst || 0) > 0 &&
      existing.taxDetails &&
      typeof existing.taxDetails === "object";

    const payload = {
      ...mapped,

      ...(localTaxDetails
        ? {
            amount: localBaseAmount,
            gst: localGstAmount,
            total: Number(resolved.amount || 0),
            taxDetails: localTaxDetails,
            billingAddress:
              resolved.billingAddress || mapped.billingAddress,
          }
        : {}),

      ...(preserveLocalGst
        ? {
            amount: existing.amount,
            gst: existing.gst,
            taxDetails: existing.taxDetails,
            total: existing.total,
            billingAddress: existing.billingAddress || mapped.billingAddress,
          }
        : {}),

      userId:
        existing?.userId ??
        resolved.userId ??
        null,

      paymentId:
        existing?.paymentId ??
        resolved.paymentId ??
        null,

      subscriptionId:
        existing?.subscriptionId ??
        resolved.subscriptionId ??
        null,
    };

    let invoice;

    if (existing) {
      invoice = await existing.update(payload);
    } else {
      try {
        invoice = await invoiceRepository.create(payload);
      } catch (err) {
        if (err.name !== "SequelizeUniqueConstraintError") {
          throw err;
        }

        const duplicate =
          await invoiceRepository.findByRazorpayInvoiceId(
            rzpInvoice.id
          );

        if (!duplicate) {
          throw err;
        }

        invoice = await duplicate.update(payload);
      }
    }

    // Synchronize payment fields only when those attributes
    // are actually defined in the Sequelize Payment model.
    if (resolved.paymentId) {
      const paymentUpdate = {};

      if (Payment.rawAttributes.razorpayInvoiceId) {
        paymentUpdate.razorpayInvoiceId =
          invoice.razorpayInvoiceId;
      }

      if (Payment.rawAttributes.invoiceNumber) {
        paymentUpdate.invoiceNumber =
          invoice.invoiceNumber;
      }

      if (Object.keys(paymentUpdate).length > 0) {
        await Payment.update(paymentUpdate, {
          where: {
            paymentId: resolved.paymentId,
          },
        });
      }
    }

    return invoice;
  }

  buildCreateInvoicePayload(payment, options = {}) {
    const currency = String(
      payment.currency || "INR"
    ).toUpperCase();

    const amountMinor = Math.round(
      Number(payment.amount) * 100
    );

    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      throw new ApiError(
        400,
        "Payment amount is invalid for invoice creation"
      );
    }

    const billing =
      options.billingAddress ||
      payment.billingAddress ||
      null;

    const customer = {
      name: payment.customerName || "Host-Age Customer",
      email: payment.email,
    };

    if (
      billing &&
      billing.line1 &&
      billing.zipcode &&
      billing.city &&
      billing.country
    ) {
      customer.billing_address = {
        line1: billing.line1,
        ...(billing.line2 ? { line2: billing.line2 } : {}),
        zipcode: billing.zipcode,
        city: billing.city,
        ...(billing.state ? { state: billing.state } : {}),
        country: billing.country,
      };
    }

    return {
      type: "invoice",

      description: `Host-Age ${payment.plan || "Hosting"} Plan${payment.domain ? ` - ${payment.domain}` : ""
        }`,

      currency,
      customer,

      line_items: [
        {
          name: `Host-Age ${payment.plan || "Hosting"} Plan`,

          description: payment.domain
            ? `Domain: ${payment.domain}`
            : "Host-Age hosting subscription",

          amount: amountMinor,
          currency,
          quantity: 1,
        },
      ],

      sms_notify: 0,
      email_notify: 0,

      receipt: `HA-${String(payment.paymentId)
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 32)}`,

      notes: {
        hostage_user_id: payment.userId
          ? String(payment.userId)
          : "",

        hostage_payment_id: String(payment.paymentId),

        ...(payment.razorpayPaymentId
          ? {
            razorpay_payment_id: String(
              payment.razorpayPaymentId
            ),
          }
          : {}),

        ...(payment.plan
          ? { plan: String(payment.plan) }
          : {}),
      },
    };
  }

  async createOrSyncInvoiceForPayment(
    paymentOrId,
    options = {}
  ) {
    const payment =
      typeof paymentOrId === "string"
        ? await Payment.findOne({
          where: { paymentId: paymentOrId },
        })
        : paymentOrId;

    if (!payment) {
      throw new ApiError(404, "Payment record not found");
    }

    if (
      options.userId !== undefined &&
      options.userId !== null &&
      String(payment.userId) !== String(options.userId)
    ) {
      throw new ApiError(404, "Payment record not found");
    }

    const existing =
      await invoiceRepository.findByPaymentId(
        payment.paymentId
      );

    if (
      existing?.razorpayInvoiceId &&
      !options.forceRefresh
    ) {
      return existing;
    }

    const existingRazorpayInvoiceId =
      options.razorpayInvoiceId ||
      options.razorpayPayment?.invoice_id ||
      payment.razorpayInvoiceId ||
      existing?.razorpayInvoiceId ||
      null;

    let razorpayInvoice;

    try {
      if (existingRazorpayInvoiceId) {
        razorpayInvoice = await razorpay.invoices.fetch(
          existingRazorpayInvoiceId
        );
      } else {
        const payload = this.buildCreateInvoicePayload(
          payment,
          options
        );

        razorpayInvoice = await razorpay.invoices.create(
          payload
        );
      }
    } catch (err) {
      throw mapRazorpayError(
        err,
        "Failed to communicate with Razorpay Invoices API"
      );
    }

    return this.upsertFromRazorpayInvoice(
      razorpayInvoice,
      {
        payment,
        paymentId: payment.paymentId,
        userId: options.userId ?? payment.userId,
      }
    );
  }

  // Backward-compatible worker entry point.
  async createInvoice(paymentId) {
    return this.createOrSyncInvoiceForPayment(paymentId);
  }

  formatInvoiceDto(invoice) {
    const raw = invoice.toJSON
      ? invoice.toJSON()
      : invoice;

    const safeUrl = sanitizeRazorpayUrl(
      raw.shortUrl || raw.invoiceUrl
    );

    return {
      id: raw.id,
      invoiceNumber: raw.invoiceNumber,

      razorpayInvoiceId: raw.razorpayInvoiceId,
      paymentId: raw.paymentId,
      razorpayPaymentId: raw.razorpayPaymentId,

      subscriptionId: raw.subscriptionId,
      razorpaySubscriptionId: raw.razorpaySubscriptionId,
      razorpayOrderId: raw.razorpayOrderId,

      customerName: raw.customerName,
      customerEmail: raw.customerEmail,
      billingAddress: raw.billingAddress,

      plan:
        raw.plan ||
        raw.payment?.plan ||
        raw.subscription?.plan ||
        null,

      amount: Number(raw.amount || 0),
      currency: raw.currency,

      gst: Number(raw.gst || 0),
      taxDetails: raw.taxDetails,
      total: Number(raw.total || 0),

      status: raw.status,

      invoiceUrl: safeUrl,
      shortUrl: sanitizeRazorpayUrl(raw.shortUrl),

      hasDownloadablePdf: Boolean(
        raw.taxDetails?.localTaxInvoice === true ||
        sanitizeRazorpayUrl(raw.invoicePdfUrl) ||
        safeUrl
      ),

      downloadPath: raw.id
        ? `/api/invoices/${raw.id}/download`
        : null,

      issuedAt: raw.issuedAt,
      paidAt: raw.paidAt,

      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,

      payment: raw.payment || null,
      subscription: raw.subscription || null,
    };
  }

  async listCustomerInvoices(userId, query = {}) {
    if (!userId) {
      throw new ApiError(401, "Authentication required");
    }

    const page = Math.max(
      1,
      Number(query.page) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, Number(query.limit) || 10)
    );

    const { rows, count } =
      await invoiceRepository.findAllByUser(userId, {
        page,
        limit,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        status: query.status,
      });

    return {
      invoices: rows.map((invoice) =>
        this.formatInvoiceDto(invoice)
      ),

      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit) || 1,
      },
    };
  }

  async getCustomerInvoice(identifier, userId) {
    if (!userId) {
      throw new ApiError(401, "Authentication required");
    }

    const invoice =
      await invoiceRepository.findByIdForUser(
        identifier,
        userId
      );

    if (!invoice) {
      throw new ApiError(404, "Invoice not found");
    }

    return this.formatInvoiceDto(invoice);
  }

  async syncCustomerInvoice(identifier, userId) {
    let invoice =
      await invoiceRepository.findByIdForUser(
        identifier,
        userId
      );

    if (!invoice) {
      throw new ApiError(404, "Invoice not found");
    }

    if (!invoice.razorpayInvoiceId) {
      throw new ApiError(
        400,
        "Invoice is not linked to a Razorpay invoice ID"
      );
    }

    let razorpayInvoice;

    try {
      razorpayInvoice = await razorpay.invoices.fetch(
        invoice.razorpayInvoiceId
      );
    } catch (err) {
      throw mapRazorpayError(
        err,
        "Failed to fetch invoice from Razorpay"
      );
    }

    invoice = await this.upsertFromRazorpayInvoice(
      razorpayInvoice,
      {
        userId,
        paymentId: invoice.paymentId,
        subscriptionId: invoice.subscriptionId,
      }
    );

    return this.formatInvoiceDto(invoice);
  }

  async fetchSignedPdfUrlFromHostedInvoice(invoiceUrl) {
    if (!isTrustedRazorpayUrl(invoiceUrl)) {
      throw new ApiError(502, "Untrusted Razorpay hosted invoice URL");
    }

    let response = await axios.get(invoiceUrl, {
      responseType: "text",
      timeout: 20000,
      maxRedirects: 0,
      maxContentLength: 5 * 1024 * 1024,
      headers: { Accept: "text/html" },
      validateStatus: (status) => status < 400,
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const redirectUrl = response.headers.location;

      if (!isTrustedRazorpayUrl(redirectUrl)) {
        throw new ApiError(502, "Untrusted Razorpay invoice redirect");
      }

      response = await axios.get(redirectUrl, {
        responseType: "text",
        timeout: 20000,
        maxRedirects: 0,
        maxContentLength: 5 * 1024 * 1024,
        headers: { Accept: "text/html" },
      });
    }

    const match = String(response.data || "").match(
      /var\s+data\s*=\s*(\{[\s\S]*?\});/
    );

    if (!match) {
      throw new ApiError(502, "Razorpay invoice PDF link was not found");
    }

    let data;
    try {
      data = JSON.parse(match[1]);
    } catch {
      throw new ApiError(502, "Invalid Razorpay invoice response");
    }

    const signedPdfUrl = data?.invoice?.signed_pdf_url;

    if (
      !signedPdfUrl ||
      new URL(signedPdfUrl).hostname !==
        "rzp-1415-prod-api-invoices.s3.ap-south-1.amazonaws.com" ||
      !isTrustedRazorpayUrl(signedPdfUrl)
    ) {
      throw new ApiError(502, "Razorpay returned an untrusted PDF URL");
    }

    return signedPdfUrl;
  }

  async fetchPdfBufferFromUrl(pdfUrl) {
    if (!isTrustedRazorpayUrl(pdfUrl)) {
      throw new ApiError(
        502,
        "Untrusted Razorpay invoice PDF URL"
      );
    }

    let response;

    try {
      response = await axios.get(pdfUrl, {
        responseType: "arraybuffer",
        timeout: 20000,

        // Do not follow redirects to an unverified host.
        maxRedirects: 0,

        maxContentLength: 25 * 1024 * 1024,
      });
    } catch (err) {
      throw err;
    }

    const buffer = Buffer.from(response.data);

    const contentType = String(
      response.headers?.["content-type"] || ""
    ).toLowerCase();

    const isPdf =
      contentType.includes("application/pdf") ||
      buffer.subarray(0, 5).toString("ascii") === "%PDF-";

    if (!isPdf) {
      const error = new Error(
        "Razorpay URL did not return a valid PDF"
      );

      error.code = "NOT_A_PDF";

      throw error;
    }

    return buffer;
  }

  async generateLocalTaxInvoicePdf(invoice) {
    const details = invoice.taxDetails || {};
    const supplier = details.supplier || {};
    const billing = invoice.billingAddress || {};

    const money = (value) =>
      `INR ${Number(value || 0).toFixed(2)}`;

    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: `GST Tax Invoice ${invoice.invoiceNumber || invoice.id}`,
        Author: supplier.legalName || "Host-Age",
      },
    });

    const chunks = [];

    const completed = new Promise((resolve, reject) => {
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
    });

    doc.fontSize(20).text("TAX INVOICE", { align: "center" });
    doc.moveDown();

    doc.fontSize(11).text(supplier.legalName || "Host-Age");
    doc.fontSize(9).text(supplier.address || "");
    doc.text(`GSTIN: ${supplier.gstin || ""}`);
    doc.text(
      `State: ${supplier.stateName || ""} (${supplier.stateCode || ""})`
    );

    doc.moveDown();
    doc.fontSize(11).text(
      `Invoice Number: ${invoice.invoiceNumber || invoice.id}`
    );
    doc.text(
      `Invoice Date: ${
        invoice.issuedAt
          ? new Date(invoice.issuedAt).toLocaleDateString("en-IN")
          : new Date().toLocaleDateString("en-IN")
      }`
    );

    doc.moveDown();
    doc.fontSize(12).text("Bill To");
    doc.fontSize(10).text(invoice.customerName || "Customer");
    doc.text(invoice.customerEmail || "");

    [
      billing.line1,
      billing.line2,
      billing.city,
      billing.state,
      billing.zipcode || billing.postalCode,
      billing.country,
    ].filter(Boolean).forEach((line) => doc.text(String(line)));

    doc.moveDown();
    doc.text(`Description: Host-Age ${invoice.plan || "Hosting Service"}`);
    doc.text(`SAC Code: ${details.sacCode || ""}`);
    doc.moveDown();

    doc.text(`Taxable Value: ${money(invoice.amount)}`);
    doc.text(`GST Rate: ${Number(details.gstRate || 0)}%`);

    if (details.taxType === "CGST_SGST") {
      doc.text(`CGST: ${money(details.cgstAmount)}`);
      doc.text(`SGST: ${money(details.sgstAmount)}`);
    } else if (details.taxType === "IGST") {
      doc.text(`IGST: ${money(details.igstAmount)}`);
    }

    doc.moveDown();
    doc.fontSize(12).text(`Total GST: ${money(invoice.gst)}`);
    doc.fontSize(14).text(`Invoice Total: ${money(invoice.total)}`);

    doc.moveDown();
    doc.fontSize(8).text(
      "This is a computer-generated tax invoice.",
      { align: "center" }
    );

    doc.end();
    return completed;
  }

  async downloadCustomerInvoice(identifier, userId) {
    let invoice =
      await invoiceRepository.findByIdForUser(
        identifier,
        userId
      );

    if (!invoice) {
      throw new ApiError(404, "Invoice not found");
    }

    const filename = `invoice-${sanitizeFilenamePart(
      invoice.invoiceNumber || invoice.razorpayInvoiceId || invoice.id
    )}.pdf`;

    if (invoice.taxDetails?.localTaxInvoice === true) {
      const buffer = await this.generateLocalTaxInvoicePdf(invoice);

      return {
        mode: "stream",
        buffer,
        filename,
        contentType: "application/pdf",
        invoice: this.formatInvoiceDto(invoice),
      };
    }

    if (!invoice.razorpayInvoiceId) {
      throw new ApiError(
        404,
        "Original Razorpay invoice is unavailable for this record"
      );
    }

    const refreshFromRazorpay = async () => {
      let razorpayInvoice;

      try {
        razorpayInvoice = await razorpay.invoices.fetch(
          invoice.razorpayInvoiceId
        );
      } catch (err) {
        throw mapRazorpayError(
          err,
          "Failed to retrieve invoice details from Razorpay"
        );
      }

      invoice = await this.upsertFromRazorpayInvoice(
        razorpayInvoice,
        {
          userId,
          paymentId: invoice.paymentId,
          subscriptionId: invoice.subscriptionId,
        }
      );
    };

    if (!invoice.invoicePdfUrl && !invoice.shortUrl) {
      await refreshFromRazorpay();
    }

    if (
      invoice.invoicePdfUrl &&
      isTrustedRazorpayUrl(invoice.invoicePdfUrl)
    ) {
      try {
        const buffer = await this.fetchPdfBufferFromUrl(
          invoice.invoicePdfUrl
        );

        return {
          mode: "stream",
          buffer,
          filename,
          contentType: "application/pdf",
          invoice: this.formatInvoiceDto(invoice),
        };
      } catch (err) {
        const statusCode =
          err?.response?.status ||
          err?.statusCode;

        const shouldRefresh =
          [301, 302, 401, 403, 404, 410].includes(statusCode) ||
          err?.code === "NOT_A_PDF";

        if (shouldRefresh) {
          await refreshFromRazorpay();

          if (
            invoice.invoicePdfUrl &&
            isTrustedRazorpayUrl(invoice.invoicePdfUrl)
          ) {
            try {
              const refreshedBuffer =
                await this.fetchPdfBufferFromUrl(
                  invoice.invoicePdfUrl
                );

              return {
                mode: "stream",
                buffer: refreshedBuffer,
                filename,
                contentType: "application/pdf",
                invoice: this.formatInvoiceDto(invoice),
              };
            } catch {
              // Continue to the hosted invoice URL fallback.
            }
          }
        } else if (!invoice.shortUrl && !invoice.invoiceUrl) {
          throw new ApiError(
            502,
            "Failed to download invoice PDF from Razorpay"
          );
        }
      }
    }

    const hostedInvoiceUrl = sanitizeRazorpayUrl(
      invoice.shortUrl || invoice.invoiceUrl
    );

    if (hostedInvoiceUrl) {
      try {
        const signedPdfUrl =
          await this.fetchSignedPdfUrlFromHostedInvoice(hostedInvoiceUrl);

        const pdfBuffer =
          await this.fetchPdfBufferFromUrl(signedPdfUrl);

        return {
          mode: "stream",
          buffer: pdfBuffer,
          filename,
          contentType: "application/pdf",
          invoice: this.formatInvoiceDto(invoice),
        };
      } catch (err) {
        console.error(
          "Razorpay signed invoice PDF download failed:",
          err.message
        );
      }
    }

    const verifiedUrl = hostedInvoiceUrl;

    if (verifiedUrl) {
      return {
        mode: "redirect",
        url: verifiedUrl,
        filename,
        invoice: this.formatInvoiceDto(invoice),
      };
    }

    throw new ApiError(
      404,
      "Original Razorpay invoice PDF or hosted URL is currently unavailable"
    );
  }
}

module.exports = new InvoiceService();