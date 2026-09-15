const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const AuditLog = sequelize.define(
  "AuditLog",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    action: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    entity: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    entityId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    payload: {
      type: DataTypes.JSONB, // PostgreSQL JSON support
      allowNull: true,
    },
  },
  {
    tableName: "audit_logs",
    timestamps: true,
  }
);

module.exports = AuditLog;