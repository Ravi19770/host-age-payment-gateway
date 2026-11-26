
"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const paymentsExists = await queryInterface.tableExists("payments");

    if (!paymentsExists) {
      throw new Error("payments table does not exist. Migration stopped.");
    }

    const columns = await queryInterface.describeTable("payments");

    if (!columns.userId) {
      await queryInterface.addColumn("payments", "userId", {
        type: Sequelize.INTEGER,
        allowNull: true,
      });

      console.log("Added payments.userId");
    } else {
      console.log("payments.userId already exists");
    }

    const indexes = await queryInterface.showIndex("payments");

    const userIdIndexExists = indexes.some((index) =>
      index.fields.some((field) => field.attribute === "userId")
    );

    if (!userIdIndexExists) {
      await queryInterface.addIndex("payments", ["userId"], {
        name: "payments_user_id_idx",
      });

      console.log("Created payments.userId index");
    }
  },

  async down(queryInterface) {
    const paymentsExists = await queryInterface.tableExists("payments");

    if (!paymentsExists) return;

    const columns = await queryInterface.describeTable("payments");

    if (columns.userId) {
      await queryInterface.removeColumn("payments", "userId");
    }
  },
};
