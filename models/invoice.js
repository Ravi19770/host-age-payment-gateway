const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Invoice = sequelize.define(
  "Invoice",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },

    paymentId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    razorpayInvoiceId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    razorpaySubscriptionId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    billingAddress: {
      type: DataTypes.JSONB,
      allowNull: true,
    },

    subscriptionId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },

    razorpayInvoiceId: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },

    razorpayPaymentId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    razorpaySubscriptionId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    razorpayOrderId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    invoiceNumber: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },

    customerName: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    customerEmail: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    billingAddress: {
      type: DataTypes.JSONB,
      allowNull: true,
    },

    plan: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: "INR",
    },

    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    gst: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },

    taxDetails: {
      type: DataTypes.JSONB,
      allowNull: true,
    },

    total: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },

    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "issued",
    },

    invoiceUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    shortUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    invoicePdfUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    pdfPath: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    issuedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    paidAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "invoices",
    timestamps: true,
    indexes: [
      { fields: ["userId"] },
      { fields: ["paymentId"] },
      { fields: ["subscriptionId"] },
      { unique: true, fields: ["razorpayInvoiceId"] },
      { fields: ["razorpayPaymentId"] },
      { fields: ["razorpaySubscriptionId"] },
      { fields: ["status"] },
    ],
  }
);

module.exports = Invoice;
