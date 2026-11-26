const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const WebhookEvent = sequelize.define(
  "WebhookEvent",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    eventId: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },

    eventType: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    entityId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "PROCESSED",
    },

    payload: {
      type: DataTypes.JSONB,
      allowNull: true,
    },

    processedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "webhook_events",
    timestamps: true,
    indexes: [
      { unique: true, fields: ["eventId"] },
      { fields: ["eventType"] },
      { fields: ["entityId"] },
    ],
  }
);

module.exports = WebhookEvent;
