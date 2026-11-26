const crypto = require("crypto");
const razorpay = require("../config/razorpay");
const config = require("../config");
const ApiError = require("../utils/ApiError");
const Payment = require("../models/payment");
const Subscription = require("../models/subscription");
const WebhookEvent = require("../models/WebhookEvent");
const invoiceService = require("./invoice.service");

const INVOICE_STATUS_RANK = {
  draft: 1,
  issued: 2,
  partially_paid: 3,
  paid: 4,
  expired: 4,
  cancelled: 4,
  deleted: 5,
};

const safeEqualHex = (expectedHex, actualHex) => {
  if (!expectedHex || !actualHex || typeof actualHex !== "string") {
    return false;
  }
  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(actualHex.trim(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const mapMethod = (method) => {
  const val = String(method || "").toLowerCase();
  if (val === "card") return "CARD";
  if (val === "upi") return "UPI";
  if (["netbanking", "bank_transfer"].includes(val)) return "NETBANKING";
  if (["wallet", "paylater"].includes(val)) return "WALLET";
  return null;
};

const toDateFromUnix = (unixSeconds) => {
  if (!unixSeconds || Number.isNaN(Number(unixSeconds))) return null;
  return new Date(Number(unixSeconds) * 1000);
};

class WebhookService {
  verifySignature(rawBody, signature) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
      throw new ApiError(500, "Webhook secret is not configured");
    }

    if (!signature || !rawBody) {
      throw new ApiError(400, "Invalid signature");
    }

    const bodyStr = Buffer.isBuffer(rawBody)
      ? rawBody.toString("utf8")
      : typeof rawBody === "string"
        ? rawBody
        : JSON.stringify(rawBody);

    const expected = crypto
      .createHmac("sha256", secret)
      .update(bodyStr)
      .digest("hex");

    if (!safeEqualHex(expected, signature)) {
      throw new ApiError(400, "Invalid signature");
    }

    return JSON.parse(bodyStr);
  }

  deriveEventId(headers, payload) {
    const headerEventId =
      headers["x-razorpay-event-id"] || headers["X-Razorpay-Event-Id"];
    if (headerEventId && String(headerEventId).trim()) {
      return String(headerEventId).trim();
    }

    const entity =
      payload?.payload?.invoice?.entity ||
      payload?.payload?.payment?.entity ||
      payload?.payload?.subscription?.entity ||
      {};

    const fingerprint = `${payload?.event || "unknown"}:${entity.id || ""}:${
      entity.status || ""
    }:${payload?.created_at || ""}`;

    return `evt_${crypto.createHash("sha256").update(fingerprint).digest("hex")}`;
  }

  extractPrimaryEntityId(payload) {
    return (
      payload?.payload?.invoice?.entity?.id ||
      payload?.payload?.payment?.entity?.id ||
      payload?.payload?.subscription?.entity?.id ||
      null
    );
  }

  async syncPaymentFromEntity(paymentEntity, targetStatus) {
    if (!paymentEntity || !paymentEntity.id) return null;

    let payment =
      (await Payment.findOne({ where: { razorpayPaymentId: paymentEntity.id } })) ||
      (paymentEntity.order_id
        ? await Payment.findOne({ where: { razorpayOrderId: paymentEntity.order_id } })
        : null) ||
      (paymentEntity.invoice_id
        ? await Payment.findOne({ where: { razorpayInvoiceId: paymentEntity.invoice_id } })
        : null);

    if (!payment) return null;

    // Out-of-order protection: never overwrite SUCCESS/REFUNDED with FAILED/PENDING
    const isFinalSuccess = ["SUCCESS", "REFUNDED"].includes(payment.status);
    const nextStatus =
      isFinalSuccess && targetStatus === "FAILED" ? payment.status : targetStatus;

    await payment.update({
      status: nextStatus,
      razorpayPaymentId: payment.razorpayPaymentId || paymentEntity.id,
      razorpayInvoiceId:
        paymentEntity.invoice_id || payment.razorpayInvoiceId || null,
      razorpaySubscriptionId:
        paymentEntity.subscription_id || payment.razorpaySubscriptionId || null,
      paymentMethod:
        payment.paymentMethod || mapMethod(paymentEntity.method) || null,
    });

    return payment;
  }

  async syncInvoiceFromEntity(invoiceEntity, paymentEntity = null) {
    if (!invoiceEntity || !invoiceEntity.id) return null;

    const existing = await invoiceService.upsertFromRazorpayInvoice(invoiceEntity, {
      razorpayPaymentId: paymentEntity?.id || invoiceEntity.payment_id || null,
      razorpayOrderId: paymentEntity?.order_id || invoiceEntity.order_id || null,
      razorpaySubscriptionId: invoiceEntity.subscription_id || null,
    });

    // Guard against out-of-order status downgrade (e.g. delayed invoice.issued after paid)
    const incomingStatus = String(invoiceEntity.status || "").toLowerCase();
    const existingRank = INVOICE_STATUS_RANK[existing.status] || 0;
    const incomingRank = INVOICE_STATUS_RANK[incomingStatus] || 0;
    if (existingRank > incomingRank) {
      await existing.update({ status: existing.status });
    }

    return existing;
  }

  async syncSubscriptionFromEntity(subEntity, statusOverride = null) {
    if (!subEntity || !subEntity.id) return null;

    const sub = await Subscription.findOne({
      where: { razorpaySubscriptionId: subEntity.id },
    });

    if (!sub) return null;

    const nextStatus = statusOverride || String(subEntity.status || sub.status).toUpperCase();
    await sub.update({
      status: nextStatus,
      currentPeriodStart:
        toDateFromUnix(subEntity.current_start) || sub.currentPeriodStart,
      currentPeriodEnd:
        toDateFromUnix(subEntity.current_end) || sub.currentPeriodEnd,
    });

    return sub;
  }

  async handleEvent(rawBody, signature, headers = {}) {
    const payload = this.verifySignature(rawBody, signature);
    const eventType = payload?.event;

    if (!eventType) {
      throw new ApiError(400, "Missing Razorpay webhook event type");
    }

    const eventId = this.deriveEventId(headers, payload);
    const existingEvent = await WebhookEvent.findOne({ where: { eventId } });
    if (existingEvent) {
      return { received: true, duplicate: true, eventId, eventType };
    }

    const paymentEntity = payload?.payload?.payment?.entity || null;
    const invoiceEntity = payload?.payload?.invoice?.entity || null;
    const subscriptionEntity = payload?.payload?.subscription?.entity || null;

    switch (eventType) {
      case "payment.captured": {
        const payment = await this.syncPaymentFromEntity(paymentEntity, "SUCCESS");
        if (paymentEntity?.invoice_id) {
          try {
            const rzpInvoice = await razorpay.invoices.fetch(paymentEntity.invoice_id);
            await invoiceService.upsertFromRazorpayInvoice(rzpInvoice, {
              payment,
              paymentId: payment?.paymentId || null,
              userId: payment?.userId || null,
            });
          } catch (err) {
            config.logger.warn(
              `Webhook invoice fetch deferred for ${paymentEntity.invoice_id}: ${err.message}`
            );
          }
        }
        break;
      }

      case "payment.failed": {
        await this.syncPaymentFromEntity(paymentEntity, "FAILED");
        break;
      }

      case "invoice.issued":
      case "invoice.partially_paid":
      case "invoice.expired":
      case "invoice.cancelled": {
        await this.syncInvoiceFromEntity(invoiceEntity, paymentEntity);
        break;
      }

      case "invoice.paid": {
        if (paymentEntity) {
          await this.syncPaymentFromEntity(paymentEntity, "SUCCESS");
        }
        await this.syncInvoiceFromEntity(invoiceEntity, paymentEntity);
        break;
      }

      case "subscription.activated": {
        await this.syncSubscriptionFromEntity(subscriptionEntity, "ACTIVE");
        break;
      }

      case "subscription.charged": {
        await this.syncSubscriptionFromEntity(subscriptionEntity, "ACTIVE");
        if (paymentEntity) {
          await this.syncPaymentFromEntity(paymentEntity, "SUCCESS");
        }
        if (invoiceEntity) {
          await this.syncInvoiceFromEntity(invoiceEntity, paymentEntity);
        }
        break;
      }

      case "subscription.cancelled": {
        await this.syncSubscriptionFromEntity(subscriptionEntity, "CANCELLED");
        break;
      }

      default:
        break;
    }

    try {
      await WebhookEvent.create({
        eventId,
        eventType,
        entityId: this.extractPrimaryEntityId(payload),
        status: "PROCESSED",
        payload,
        processedAt: new Date(),
      });
    } catch (err) {
      if (err.name === "SequelizeUniqueConstraintError") {
        return { received: true, duplicate: true, eventId, eventType };
      }
      throw err;
    }

    return { received: true, duplicate: false, eventId, eventType };
  }
}

module.exports = new WebhookService();
