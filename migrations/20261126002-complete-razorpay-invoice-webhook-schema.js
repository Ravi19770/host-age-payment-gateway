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

const addIndexIfMissing = async (queryInterface, table, fields, options = {}) => {
  const indexes = await queryInterface.showIndex(table);

  const exists = indexes.some((index) =>
    index.fields?.length === fields.length &&
    index.fields.every((field, i) => field.attribute === fields[i]) &&
    Boolean(index.unique) === Boolean(options.unique)
  );

  if (!exists) {
    await queryInterface.addIndex(table, fields, options);
    console.log(`Added index on ${table}: ${fields.join(", ")}`);
  }
};

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Payments
    if (!(await queryInterface.tableExists("payments"))) {
      throw new Error("payments table does not exist. Migration stopped.");
    }

    await addColumnIfMissing(queryInterface, "payments", "razorpayInvoiceId", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await addColumnIfMissing(queryInterface, "payments", "razorpaySubscriptionId", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await addColumnIfMissing(queryInterface, "payments", "billingAddress", {
      type: Sequelize.JSONB,
      allowNull: true,
    });

    await addIndexIfMissing(queryInterface, "payments", ["razorpayInvoiceId"]);
    await addIndexIfMissing(queryInterface, "payments", ["razorpaySubscriptionId"]);

    // 2. Subscriptions
    if (await queryInterface.tableExists("subscriptions")) {
      await addColumnIfMissing(queryInterface, "subscriptions", "currentPeriodStart", {
        type: Sequelize.DATE,
        allowNull: true,
      });

      await addColumnIfMissing(queryInterface, "subscriptions", "currentPeriodEnd", {
        type: Sequelize.DATE,
        allowNull: true,
      });

      await queryInterface.sequelize.query(`
        ALTER TABLE "subscriptions"
        ALTER COLUMN "plan" TYPE VARCHAR(255)
        USING "plan"::text;
      `);

      await addIndexIfMissing(
        queryInterface,
        "subscriptions",
        ["razorpaySubscriptionId"],
        { unique: true, name: "subscriptions_razorpay_subscription_id" }
      );
    }

    // 3. Invoices
    if (await queryInterface.tableExists("invoices")) {
      const invoiceColumns = await queryInterface.describeTable("invoices");

      if (invoiceColumns.invoiceNumber && !invoiceColumns.invoiceNumber.allowNull) {
        await queryInterface.changeColumn("invoices", "invoiceNumber", {
          type: Sequelize.STRING,
          allowNull: true,
        });
        console.log("Made invoices.invoiceNumber nullable");
      }

      // Align existing currency values before enforcing NOT NULL.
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

      // Align the existing invoice plan type with the model.
      await queryInterface.sequelize.query(`
        ALTER TABLE "invoices"
        ALTER COLUMN "plan" TYPE VARCHAR(255)
        USING "plan"::text;
      `);

      await addIndexIfMissing(queryInterface, "invoices", ["userId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["paymentId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["subscriptionId"]);
      await addIndexIfMissing(
        queryInterface,
        "invoices",
        ["razorpayInvoiceId"],
        { unique: true }
      );
      await addIndexIfMissing(queryInterface, "invoices", ["razorpayPaymentId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["razorpaySubscriptionId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["status"]);
      await addIndexIfMissing(
        queryInterface,
        "invoices",
        ["invoiceNumber"],
        { unique: true }
      );

      // Backfill ownership and payment references when a matching payment exists.
      await queryInterface.sequelize.query(`
        UPDATE "invoices" AS i
        SET
          "paymentId" = COALESCE(i."paymentId", p."paymentId"),
          "razorpayPaymentId" = COALESCE(i."razorpayPaymentId", p."razorpayPaymentId"),
          "razorpayOrderId" = COALESCE(i."razorpayOrderId", p."razorpayOrderId"),
          "userId" = COALESCE(i."userId", p."userId"),
          "customerName" = COALESCE(i."customerName", p."customerName"),
          "customerEmail" = COALESCE(i."customerEmail", p."email"),
          "plan" = COALESCE(i."plan", p."plan"),
          "currency" = COALESCE(i."currency", p."currency")
        FROM "payments" AS p
        WHERE i."paymentId" IS NULL
          AND (
            i."invoiceNumber" = CONCAT('INV-', p."paymentId")
            OR (
              p."invoiceNumber" IS NOT NULL
              AND i."invoiceNumber" = p."invoiceNumber"
            )
          );
      `);
    }

    // 4. Webhook events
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
    await addIndexIfMissing(queryInterface, "webhook_events", ["eventType"]);
    await addIndexIfMissing(queryInterface, "webhook_events", ["entityId"]);

    console.log("Razorpay invoice/webhook schema migration completed.");
  },

  async down() {
    throw new Error(
      "Destructive rollback is disabled for this migration. Use a reviewed forward migration instead."
    );
  },
};
