"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("payments");

    const columns = {
      baseAmount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: true,
      },
      gstAmount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0,
      },
      gstRate: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 0,
      },
      taxType: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: "NONE",
      },
    };

    for (const [name, definition] of Object.entries(columns)) {
      if (!table[name]) {
        await queryInterface.addColumn(
          "payments",
          name,
          definition
        );
      }
    }

    await queryInterface.sequelize.query(`
      UPDATE "payments"
      SET "baseAmount" = "amount"
      WHERE "baseAmount" IS NULL;
    `);
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable("payments");

    for (const name of [
      "taxType",
      "gstRate",
      "gstAmount",
      "baseAmount",
    ]) {
      if (table[name]) {
        await queryInterface.removeColumn("payments", name);
      }
    }
  },
};
