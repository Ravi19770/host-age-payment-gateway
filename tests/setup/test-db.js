"use strict";

// Force test environment before loading application modules.
process.env.NODE_ENV = "test";

require("dotenv").config();

const originalDbName = process.env.DB_NAME;
const testDbName = process.env.DB_TEST_NAME;

if (!testDbName) {
  throw new Error("DB_TEST_NAME is required for payment tests.");
}

if (testDbName === originalDbName) {
  throw new Error("Refusing to run destructive test sync on the main database.");
}

if (!testDbName.toLowerCase().endsWith("_test")) {
  throw new Error("Test database name must end with _test.");
}

if (process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is configured. Use a dedicated test connection before running tests."
  );
}

// Point Sequelize to the isolated test database.
process.env.DB_NAME = testDbName;

const { sequelize } = require("../../config/db");

// Load all Sequelize models and associations.
require("../../models");

beforeAll(async () => {
  await sequelize.authenticate();
  console.log("Connected to isolated PostgreSQL test database.");

  // Safe because the database name has been checked above.
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});
