const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const IdempotencyKey = sequelize.define(
  "IdempotencyKey",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    key: {
      type: DataTypes.STRING(128),
      allowNull: false,
      unique: true,
    },

    response: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
  },
  {
    tableName: "idempotency_keys",
    timestamps: true,
  }
);

module.exports = IdempotencyKey;