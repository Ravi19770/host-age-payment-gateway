
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Subscription = sequelize.define(
  "Subscription",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },

    razorpaySubscriptionId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    plan: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        isIn: [["BASIC", "PRO", "BUSINESS"]],
      },
    },

    startDate: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    endDate: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    currentPeriodStart: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    currentPeriodEnd: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    status: {
      type: DataTypes.STRING,
      defaultValue: "ACTIVE",
      allowNull: false,
    },
  },
  {
    tableName: "subscriptions",
    timestamps: true,
    indexes: [
      {
        fields: ["userId"],
      },
      {
        unique: true,
        name: "subscriptions_razorpay_subscription_id",
        fields: ["razorpaySubscriptionId"],
      },
    ],
  }
);

module.exports = Subscription;
