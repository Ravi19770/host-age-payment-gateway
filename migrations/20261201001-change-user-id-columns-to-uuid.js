
"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Allow existing records only when userId is NULL.
    for (const table of ["payments", "invoices", "subscriptions"]) {
      const [rows] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS total
         FROM "${table}"
         WHERE "userId" IS NOT NULL`
      );

      if (rows[0].total !== 0) {
        throw new Error(
          `Migration stopped: ${table} contains non-NULL userId values.`
        );
      }
    }

    // Convert userId columns while preserving existing records.
    for (const table of ["payments", "invoices", "subscriptions"]) {
      await queryInterface.sequelize.query(`
        ALTER TABLE "${table}"
        ALTER COLUMN "userId" TYPE UUID
        USING NULL::uuid;
      `);
    }
  },

  async down() {
    throw new Error(
      "UUID migration cannot safely be reverted to INTEGER."
    );
  },
};
