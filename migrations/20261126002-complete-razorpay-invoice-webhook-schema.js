
"use strict";

const addColumnIfMissing = async (queryInterface, table, column, definition) => {
  const columns = await queryInterface.describeTable(table);

  if (!columns[column]) {
    await queryInterface.addColumn(table, column, definition);
    console.log(`Added ${table}.${column}`);
  } else {
    console.log(`${table}.${column} already exists`);
  }
};

const addIndexIfMissing = async (
  queryInterface,
  table,
  fields,
  options = {}
) => {
  const indexes = await queryInterface.showIndex(table);

  const exists = indexes.some((index) => {
    const indexFields = (index.fields || []).map(
      (field) => field.attribute || field.name
    );

    return (
      indexFields.length === fields.length &&
      indexFields.every((field, i) => field === fields[i]) &&
      Boolean(index.unique) === Boolean(options.unique)
    );
  });

  if (!exists) {
    await queryInterface.addIndex(table, fields, options);
    console.log(`Added index: ${table}.${fields.join(",")}`);
  }
};

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Confirm required existing tables
    for (const table of ["payments", "subscriptions", "invoices"]) {
      if (!(await queryInterface.tableExists(table))) {
        throw new Error(`${table} table does not exist. Migration stopped.`);
      }
    }

    // 2. Payments
    // payments.userId is added by migration 20261126001.

    await addColumnIfMissing(queryInterface, "payments", "razorpayInvoiceId", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await addColumnIfMissing(
      queryInterface,
      "payments",
      "razorpaySubscriptionId",
      {
        type: Sequelize.STRING,
        allowNull: true,
      }
    );

    await addColumnIfMissing(queryInterface, "payments", "billingAddress", {
      type: Sequelize.JSONB,
      allowNull: true,
    });

    await addIndexIfMissing(queryInterface, "payments", ["razorpayInvoiceId"]);
    await addIndexIfMissing(
      queryInterface,
      "payments",
      ["razorpaySubscriptionId"]
    );

    // 3. Subscriptions
    await addColumnIfMissing(
      queryInterface,
      "subscriptions",
      "currentPeriodStart",
      {
        type: Sequelize.DATE,
        allowNull: true,
      }
    );

    await addColumnIfMissing(
      queryInterface,
      "subscriptions",
      "currentPeriodEnd",
      {
        type: Sequelize.DATE,
        allowNull: true,
      }
    );

    // Convert existing PostgreSQL ENUM plan to STRING.
    await queryInterface.sequelize.query(`
      ALTER TABLE "subscriptions"
      ALTER COLUMN "plan" TYPE VARCHAR(255)
      USING "plan"::text;
    `);

    await addIndexIfMissing(
      queryInterface,
      "subscriptions",
      ["razorpaySubscriptionId"],
      {
        unique: true,
        name: "subscriptions_razorpay_subscription_id",
      }
    );

    // 4. Invoices: add all missing model columns safely.
    const invoiceColumns = [
      ["userId", { type: Sequelize.INTEGER, allowNull: true }],
      ["paymentId", { type: Sequelize.STRING, allowNull: true }],
      ["subscriptionId", { type: Sequelize.INTEGER, allowNull: true }],
      ["razorpayInvoiceId", { type: Sequelize.STRING, allowNull: true }],
      ["razorpayPaymentId", { type: Sequelize.STRING, allowNull: true }],
      ["razorpaySubscriptionId", { type: Sequelize.STRING, allowNull: true }],
      ["razorpayOrderId", { type: Sequelize.STRING, allowNull: true }],
      ["customerName", { type: Sequelize.STRING, allowNull: true }],
      ["customerEmail", { type: Sequelize.STRING, allowNull: true }],
      ["billingAddress", { type: Sequelize.JSONB, allowNull: true }],
      ["plan", { type: Sequelize.STRING, allowNull: true }],
      [
        "currency",
        {
          type: Sequelize.STRING(3),
          allowNull: false,
          defaultValue: "INR",
        },
      ],
      ["taxDetails", { type: Sequelize.JSONB, allowNull: true }],
      [
        "status",
        {
          type: Sequelize.STRING,
          allowNull: false,
          defaultValue: "issued",
        },
      ],
      ["invoiceUrl", { type: Sequelize.TEXT, allowNull: true }],
      ["shortUrl", { type: Sequelize.TEXT, allowNull: true }],
      ["invoicePdfUrl", { type: Sequelize.TEXT, allowNull: true }],
      ["issuedAt", { type: Sequelize.DATE, allowNull: true }],
      ["paidAt", { type: Sequelize.DATE, allowNull: true }],
    ];

    for (const [column, definition] of invoiceColumns) {
      await addColumnIfMissing(
        queryInterface,
        "invoices",
        column,
        definition
      );
    }

    // Existing invoiceNumber was NOT NULL. Draft invoices need it nullable.
    const currentInvoiceColumns =
      await queryInterface.describeTable("invoices");

    if (currentInvoiceColumns.invoiceNumber &&
        !currentInvoiceColumns.invoiceNumber.allowNull) {
      await queryInterface.changeColumn("invoices", "invoiceNumber", {
        type: Sequelize.STRING,
        allowNull: true,
      });
    }

    // Fill missing currency values before enforcing NOT NULL.
    await queryInterface.sequelize.query(`
      UPDATE "invoices"
      SET "currency" = 'INR'
      WHERE "currency" IS NULL;
    `);

    await queryInterface.changeColumn("invoices", "currency", {
      type: Sequelize.STRING(3),
      allowNull: false,
      defaultValue: "INR",
    });

    // Backfill invoice details only where a matching payment exists.
    await queryInterface.sequelize.query(`
      UPDATE "invoices" AS i
      SET
        "paymentId" = COALESCE(i."paymentId", p."paymentId"),
        "razorpayPaymentId" =
          COALESCE(i."razorpayPaymentId", p."razorpayPaymentId"),
        "razorpayOrderId" =
          COALESCE(i."razorpayOrderId", p."razorpayOrderId"),
        "userId" = COALESCE(i."userId", p."userId"),
        "customerName" = COALESCE(i."customerName", p."customerName"),
        "customerEmail" = COALESCE(i."customerEmail", p."email"),
        "plan" = COALESCE(i."plan", p."plan"),
        "currency" = COALESCE(i."currency", p."currency")
      FROM "payments" AS p
      WHERE
        i."invoiceNumber" = CONCAT('INV-', p."paymentId")
        OR (
          p."invoiceNumber" IS NOT NULL
          AND i."invoiceNumber" = p."invoiceNumber"
        );
    `);

    // Check duplicate non-null invoice numbers before unique index creation.
    const [duplicateInvoiceNumbers] =
      await queryInterface.sequelize.query(`
        SELECT "invoiceNumber", COUNT(*) AS count
        FROM "invoices"
        WHERE "invoiceNumber" IS NOT NULL
        GROUP BY "invoiceNumber"
        HAVING COUNT(*) > 1;
      `);

    if (duplicateInvoiceNumbers.length > 0) {
      throw new Error(
        "Duplicate invoiceNumber values found. Unique index not created; resolve duplicates first."
      );
    }

    // Invoice indexes
    await addIndexIfMissing(queryInterface, "invoices", ["userId"]);
    await addIndexIfMissing(queryInterface, "invoices", ["paymentId"]);
    await addIndexIfMissing(queryInterface, "invoices", ["subscriptionId"]);

    await addIndexIfMissing(
      queryInterface,
      "invoices",
      ["razorpayInvoiceId"],
      { unique: true }
    );

    await addIndexIfMissing(
      queryInterface,
      "invoices",
      ["razorpayPaymentId"]
    );

    await addIndexIfMissing(
      queryInterface,
      "invoices",
      ["razorpaySubscriptionId"]
    );

    await addIndexIfMissing(queryInterface, "invoices", ["status"]);

    await addIndexIfMissing(
      queryInterface,
      "invoices",
      ["invoiceNumber"],
      { unique: true }
    );

    // 5. Webhook events
    if (!(await queryInterface.tableExists("webhook_events"))) {
      await queryInterface.createTable("webhook_events", {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
          allowNull: false,
        },
        eventId: {
          type: Sequelize.STRING,
          allowNull: false,
          unique: true,
        },
        eventType: {
          type: Sequelize.STRING,
          allowNull: false,
        },
        entityId: {
          type: Sequelize.STRING,
          allowNull: true,
        },
        status: {
          type: Sequelize.STRING,
          allowNull: false,
          defaultValue: "PROCESSED",
        },
        payload: {
          type: Sequelize.JSONB,
          allowNull: true,
        },
        processedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
        },
      });

      console.log("Created webhook_events table");
    }

    await addIndexIfMissing(
      queryInterface,
      "webhook_events",
      ["eventId"],
      { unique: true }
    );

    await addIndexIfMissing(
      queryInterface,
      "webhook_events",
      ["eventType"]
    );

    await addIndexIfMissing(
      queryInterface,
      "webhook_events",
      ["entityId"]
    );

    console.log("Razorpay invoice/webhook migration completed.");
  },

  async down() {
    throw new Error(
      "Automatic rollback is disabled. Use a reviewed forward migration."
    );
  },
};
