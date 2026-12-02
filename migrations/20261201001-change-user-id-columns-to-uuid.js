
"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Safety check: stop if any table contains records.
    for (const table of ["payments", "invoices", "subscriptions"]) {
      const [rows] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS total FROM "${table}"`
      );

      if (rows[0].total !== 0) {
        throw new Error(
          `Migration stopped: ${table} contains records.`
        );
      }
    }

    // Explicit PostgreSQL conversion.
    await queryInterface.sequelize.query(`
      ALTER TABLE "payments"
      ALTER COLUMN "userId" TYPE UUID
      USING "userId"::text::uuid;
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "invoices"
      ALTER COLUMN "userId" TYPE UUID
      USING "userId"::text::uuid;
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "subscriptions"
      ALTER COLUMN "userId" TYPE UUID
      USING "userId"::text::uuid;
    `);
  },

  async down() {
    throw new Error(
      "UUID migration cannot safely be reverted to INTEGER."
    );
  },
};
