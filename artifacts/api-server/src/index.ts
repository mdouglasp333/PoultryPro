import app from "./app";
import { logger } from "./lib/logger";
import { backfillFeedCosts, backfillPriceSnapshots } from "./routes/daily-records";
import { ensureAdminExists } from "./lib/auth";
import { ensureDefaultFeedIngredients } from "./lib/seed";
import { runDataMigration, resetStaleVaccinationSchedule, ensureEggSalesTable, ensureBirdSalesTable, ensureCustomersTable, clearDeletedReceiptCredits, markConfirmedNcdIbDosesDone, ensureTransactionTables, ensureTransactionReferenceColumns, seedTransactionBalances, backfillExpensesToDonationFund, backfillRevenueToCashAtHand } from "./lib/data-migration";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

(async () => {
  try {
    await ensureTransactionTables();
    await ensureTransactionReferenceColumns();
  } catch (e) {
    logger.error({ err: e }, "Transaction table setup failed — aborting startup");
    process.exit(1);
  }

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");

    ensureAdminExists()
      .then(() => seedTransactionBalances())
      .then(() => backfillExpensesToDonationFund())
      .then(() => backfillRevenueToCashAtHand())
      .catch((e) =>
        logger.warn({ err: e }, "Admin seed / balance seed / backfill failed (non-fatal)")
      );

    runDataMigration().catch((e) =>
      logger.warn({ err: e }, "Data migration failed (non-fatal)")
    );

    resetStaleVaccinationSchedule().catch((e) =>
      logger.warn({ err: e }, "Vaccination schedule reset failed (non-fatal)")
    );

    markConfirmedNcdIbDosesDone().catch((e) =>
      logger.warn({ err: e }, "Newcastle + IB catch-up failed (non-fatal)")
    );

    ensureDefaultFeedIngredients().catch((e) =>
      logger.warn({ err: e }, "Feed ingredient seed failed (non-fatal)")
    );

    backfillFeedCosts().catch((e) =>
      logger.warn({ err: e }, "Feed cost backfill failed (non-fatal)")
    );
    backfillPriceSnapshots().catch((e) =>
      logger.warn({ err: e }, "Price snapshot backfill failed (non-fatal)")
    );

    ensureEggSalesTable().catch((e) =>
      logger.warn({ err: e }, "Egg sales table creation failed (non-fatal)")
    );

    ensureBirdSalesTable().catch((e) =>
      logger.warn({ err: e }, "Bird sales table creation failed (non-fatal)")
    );

    ensureCustomersTable().catch((e) =>
      logger.warn({ err: e }, "Customers table creation failed (non-fatal)")
    );

    clearDeletedReceiptCredits().catch((e) =>
      logger.warn({ err: e }, "Receipt credits cleanup failed (non-fatal)")
    );
  });
})();
