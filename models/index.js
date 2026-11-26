"use strict";

const addColumnIfMissing = async (queryInterface, tableName, columnName, definition) => {
  const table = await queryInterface.describeTable(tableName);
  if (!table[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition);
  }
};

const addIndexIfMissing = async (queryInterface, tableName, fields, options = {}) => {
  const indexes = await queryInterface.showIndex(tableName);
  const indexName =
    options.name ||
    `${tableName}_${fields.join("_")}${options.unique ? "_unique" : "_idx"}`;

  const alreadyExists = indexes.some(
    (idx) =>
      idx.name === indexName ||
      (Array.isArray(idx.fields) &&
        idx.fields.length === fields.length &&
        idx.fields.every((f, i) => f.attribute === fields[i]) &&
        Boolean(idx.unique) === Boolean(options.unique))
  );

  if (!alreadyExists) {
    await queryInterface.addIndex(tableName, fields, { ...options, name: indexName });
  }
};

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Update payments table safely
    const paymentsExists = await queryInterface.tableExists("payments");
    if (paymentsExists) {
      await addColumnIfMissing(queryInterface, "payments", "userId", {
        type: Sequelize.INTEGER,
        allowNull: true,
      });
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

      const paymentsDesc = await queryInterface.describeTable("payments");
      if (paymentsDesc.razorpayOrderId && !paymentsDesc.razorpayOrderId.allowNull) {
        await queryInterface.changeColumn("payments", "razorpayOrderId", {
          type: Sequelize.STRING,
          allowNull: true,
        });
      }

      await addIndexIfMissing(queryInterface, "payments", ["userId"]);
      await addIndexIfMissing(queryInterface, "payments", ["razorpayOrderId"]);
      await addIndexIfMissing(queryInterface, "payments", ["razorpayPaymentId"]);
      await addIndexIfMissing(queryInterface, "payments", ["razorpayInvoiceId"]);
      await addIndexIfMissing(queryInterface, "payments", ["razorpaySubscriptionId"]);
    }

    // 2. Update subscriptions table safely
    const subscriptionsExists = await queryInterface.tableExists("subscriptions");
    if (subscriptionsExists) {
      await addColumnIfMissing(queryInterface, "subscriptions", "razorpaySubscriptionId", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "subscriptions", "currentPeriodStart", {
        type: Sequelize.DATE,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "subscriptions", "currentPeriodEnd", {
        type: Sequelize.DATE,
        allowNull: true,
      });

      // Convert ENUM plan to VARCHAR safely without losing existing rows
      await queryInterface.sequelize.query(
        'ALTER TABLE "subscriptions" ALTER COLUMN "plan" TYPE VARCHAR(255) USING "plan"::text;'
      );

      await addIndexIfMissing(queryInterface, "subscriptions", ["userId"]);
      await addIndexIfMissing(queryInterface, "subscriptions", ["razorpaySubscriptionId"], {
        unique: true,
      });
    }

    // 3. Update invoices table safely
    const invoicesExists = await queryInterface.tableExists("invoices");
    if (invoicesExists) {
      await addColumnIfMissing(queryInterface, "invoices", "userId", {
        type: Sequelize.INTEGER,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "paymentId", {
        type: Sequelize.STRING,
        allowNull: true,
        references: { model: "payments", key: "paymentId" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      });
      await addColumnIfMissing(queryInterface, "invoices", "subscriptionId", {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "subscriptions", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      });
      await addColumnIfMissing(queryInterface, "invoices", "razorpayInvoiceId", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "razorpayPaymentId", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "razorpaySubscriptionId", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "razorpayOrderId", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "customerName", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "customerEmail", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "billingAddress", {
        type: Sequelize.JSONB,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "plan", {
        type: Sequelize.STRING,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "currency", {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: "INR",
      });
      await addColumnIfMissing(queryInterface, "invoices", "taxDetails", {
        type: Sequelize.JSONB,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "status", {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: "issued",
      });
      await addColumnIfMissing(queryInterface, "invoices", "invoiceUrl", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "shortUrl", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "invoicePdfUrl", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "issuedAt", {
        type: Sequelize.DATE,
        allowNull: true,
      });
      await addColumnIfMissing(queryInterface, "invoices", "paidAt", {
        type: Sequelize.DATE,
        allowNull: true,
      });

      // Allow null invoiceNumber for draft Razorpay invoices while keeping uniqueness on non-null values
      const invoicesDesc = await queryInterface.describeTable("invoices");
      if (invoicesDesc.invoiceNumber && !invoicesDesc.invoiceNumber.allowNull) {
        await queryInterface.changeColumn("invoices", "invoiceNumber", {
          type: Sequelize.STRING,
          allowNull: true,
        });
      }

      // Deduplicate any accidentally duplicated razorpayInvoiceId before adding unique index
      await queryInterface.sequelize.query(`
        UPDATE "invoices" i
        SET "razorpayInvoiceId" = NULL
        WHERE "razorpayInvoiceId" IS NOT NULL
          AND i.id NOT IN (
            SELECT MIN(id) FROM "invoices" WHERE "razorpayInvoiceId" IS NOT NULL GROUP BY "razorpayInvoiceId"
          );
      `);

      await addIndexIfMissing(queryInterface, "invoices", ["userId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["paymentId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["subscriptionId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["razorpayInvoiceId"], {
        unique: true,
      });
      await addIndexIfMissing(queryInterface, "invoices", ["razorpayPaymentId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["razorpaySubscriptionId"]);
      await addIndexIfMissing(queryInterface, "invoices", ["status"]);

      // Reliable backfill: match legacy invoices created via INV-<paymentId> or payments.invoiceNumber
      if (paymentsExists) {
        await queryInterface.sequelize.query(`
          UPDATE "invoices" i
          SET
            "paymentId" = COALESCE(i."paymentId", p."paymentId"),
            "razorpayPaymentId" = COALESCE(i."razorpayPaymentId", p."razorpayPaymentId"),
            "razorpayOrderId" = COALESCE(i."razorpayOrderId", p."razorpayOrderId"),
            "userId" = COALESCE(i."userId", p."userId"),
            "customerName" = COALESCE(i."customerName", p."customerName"),
            "customerEmail" = COALESCE(i."customerEmail", p."email"),
            "plan" = COALESCE(i."plan", p."plan"),
            "currency" = COALESCE(i."currency", p."currency")
          FROM "payments" p
          WHERE i."paymentId" IS NULL
            AND (
              i."invoiceNumber" = CONCAT('INV-', p."paymentId")
              OR (p."invoiceNumber" IS NOT NULL AND i."invoiceNumber" = p."invoiceNumber")
            );
        `);
      }
    }

    // 4. Create webhook_events table for idempotent webhook processing
    const webhookEventsExists = await queryInterface.tableExists("webhook_events");
    if (!webhookEventsExists) {
      await queryInterface.createTable("webhook_events", {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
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

      await addIndexIfMissing(queryInterface, "webhook_events", ["eventId"], {
        unique: true,
      });
      await addIndexIfMissing(queryInterface, "webhook_events", ["eventType"]);
      await addIndexIfMissing(queryInterface, "webhook_events", ["entityId"]);
    }
  },

  async down(queryInterface) {
    const webhookEventsExists = await queryInterface.tableExists("webhook_events");
    if (webhookEventsExists) {
      await queryInterface.dropTable("webhook_events");
    }

    const dropColumnIfPresent = async (tableName, columnName) => {
      const table = await queryInterface.describeTable(tableName);
      if (table[columnName]) {
        await queryInterface.removeColumn(tableName, columnName);
      }
    };

    if (await queryInterface.tableExists("invoices")) {
      for (const col of [
        "paidAt",
        "issuedAt",
        "invoicePdfUrl",
        "shortUrl",
        "invoiceUrl",
        "status",
        "taxDetails",
        "currency",
        "plan",
        "billingAddress",
        "customerEmail",
        "customerName",
        "razorpayOrderId",
        "razorpaySubscriptionId",
        "razorpayPaymentId",
        "razorpayInvoiceId",
        "subscriptionId",
        "paymentId",
        "userId",
      ]) {
        await dropColumnIfPresent("invoices", col);
      }
    }

    if (await queryInterface.tableExists("subscriptions")) {
      for (const col of [
        "currentPeriodEnd",
        "currentPeriodStart",
        "razorpaySubscriptionId",
      ]) {
        await dropColumnIfPresent("subscriptions", col);
      }
    }

    if (await queryInterface.tableExists("payments")) {
      for (const col of [
        "billingAddress",
        "razorpaySubscriptionId",
        "razorpayInvoiceId",
        "userId",
      ]) {
        await dropColumnIfPresent("payments", col);
      }
    }
  },
};
