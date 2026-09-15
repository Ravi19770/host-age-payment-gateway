const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Merchant = sequelize.define(
  "Merchant",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    businessName: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },

    website: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    status: {
      type: DataTypes.ENUM(
        "ACTIVE",
        "SUSPENDED"
      ),
      defaultValue: "ACTIVE",
      allowNull: false,
    },
  },
  {
    tableName: "merchants",
    timestamps: true,
  }
);

module.exports = Merchant;