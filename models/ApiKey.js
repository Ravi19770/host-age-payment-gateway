const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const ApiKey = sequelize.define(
  "ApiKey",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    key: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
  },
  {
    tableName: "api_keys",
    timestamps: true, // createdAt, updatedAt
  }
);

module.exports = ApiKey;