require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Sequelize } = require("sequelize");
const { sequelize } = require("../config/db");

const MIGRATIONS_DIR = path.resolve(__dirname, "..", "migrations");

const ensureMetaTable = async () => {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS "SequelizeMeta" (
      "name" VARCHAR(255) NOT NULL PRIMARY KEY
    );
  `);
};

const getAppliedMigrations = async () => {
  const [rows] = await sequelize.query(
    'SELECT "name" FROM "SequelizeMeta" ORDER BY "name" ASC;'
  );
  return new Set(rows.map((r) => r.name));
};

const getMigrationFiles = () => {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".js"))
    .sort();
};

const runUp = async () => {
  await ensureMetaTable();
  const applied = await getAppliedMigrations();
  const files = getMigrationFiles();
  const queryInterface = sequelize.getQueryInterface();

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const migration = require(path.join(MIGRATIONS_DIR, file));
    console.log(`Applying migration: ${file}`);
    await migration.up(queryInterface, Sequelize);
    await sequelize.query('INSERT INTO "SequelizeMeta" ("name") VALUES (:name);', {
      replacements: { name: file },
    });
    count += 1;
    console.log(`Applied migration: ${file}`);
  }

  if (count === 0) {
    console.log("No pending migrations.");
  }
};

const runDown = async () => {
  await ensureMetaTable();
  const applied = Array.from(await getAppliedMigrations());
  if (applied.length === 0) {
    console.log("No applied migrations to revert.");
    return;
  }

  const last = applied[applied.length - 1];
  const migration = require(path.join(MIGRATIONS_DIR, last));
  const queryInterface = sequelize.getQueryInterface();

  console.log(`Reverting migration: ${last}`);
  await migration.down(queryInterface, Sequelize);
  await sequelize.query('DELETE FROM "SequelizeMeta" WHERE "name" = :name;', {
    replacements: { name: last },
  });
  console.log(`Reverted migration: ${last}`);
};

const main = async () => {
  const direction = process.argv[2] === "down" ? "down" : "up";
  try {
    await sequelize.authenticate();
    if (direction === "down") {
      await runDown();
    } else {
      await runUp();
    }
    await sequelize.close();
    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    await sequelize.close().catch(() => {});
    process.exit(1);
  }
};

main();
