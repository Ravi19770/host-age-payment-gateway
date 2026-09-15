const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Refund = sequelize.define(
  "Refund",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    refundId: {
      type: DataTypes.STRING,
      unique: true,
      allowNull: false,
    },

    paymentId: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },

    reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    status: {
      type: DataTypes.ENUM(
        "PENDING",
        "SUCCESS",
        "FAILED",
        "REFUND"
      ),
      defaultValue: "PENDING",
      allowNull: false,
    },
  },
  {
    tableName: "refunds",
    timestamps: true,
  }
);

module.exports = Refund;