
require("dotenv").config();

const { sequelize } = require("../config/db");

async function checkDatabase() {
  try {
    const [database] = await sequelize.query(`
      SELECT
        current_database() AS database_name,
        current_schema() AS current_schema,
        current_user AS database_user,
        inet_server_addr() AS server_address,
        inet_server_port() AS server_port
    `);

    console.log("\nCONNECTED DATABASE:");
    console.table(database);

    const [columns] = await sequelize.query(`
      SELECT table_schema, column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'subscriptions'
      ORDER BY table_schema, ordinal_position
    `);

    console.log("\nSUBSCRIPTIONS TABLE COLUMNS:");
    console.table(columns);

    const [indexes] = await sequelize.query(`
      SELECT schemaname, indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'subscriptions'
    `);

    console.log("\nSUBSCRIPTIONS INDEXES:");
    console.table(indexes);

  } catch (error) {
    console.error("DATABASE DIAGNOSTIC ERROR:", error.message);
  } finally {
    await sequelize.close();
  }
}

checkDatabase();
