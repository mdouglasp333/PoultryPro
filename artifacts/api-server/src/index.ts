import app from "./app";
import { logger } from "./lib/logger";
import { startPushScheduler } from "./lib/push";
import { ensureFlockTransfersTable } from "./lib/flock-transfers";
import { backfillFeedCosts, backfillPriceSnapshots } from "./routes/daily-records";
import { ensureAdminExists } from "./lib/auth";
import { ensureFarmPlanColumns } from "./lib/farm-plans";
import { ensureDefaultFeedIngredients } from "./lib/seed";
import { regroupLegacyExpenses } from "./lib/expense-recategorize";
import { runDataMigration, resetStaleVaccinationSchedule, ensureEggSalesTable, ensureBirdSalesTable, ensureCustomersTable, clearDeletedReceiptCredits, markConfirmedNcdIbDosesDone, ensureTransactionTables, ensureTransactionReferenceColumns, seedTransactionBalances, ensureCreditAppliedColumn, ensureLoansTable, migrateLegacyFlockOwnership, zeroConfirmedSettledCustomerBalances, repairInflatedWriteOffs, reclassifyOtherInventoryToToxinBinder, normalizeToxinBinderGramsToKg } from "./lib/data-migration";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(
    `Invalid PORT value: "${rawPort}"`,
  );
}

(async () => {
  try {
    await ensureTransactionTables();
    await ensureTransactionReferenceColumns();
    await ensureFlockTransfersTable();
    await ensureCustomersTable();
    await ensureLoansTable();
    await migrateLegacyFlockOwnership();
    await seedTransactionBalances();
    await ensureFarmPlanColumns();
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

    // Vaccination reminders as phone notifications (non-fatal if it fails).
    startPushScheduler();

    // Legacy ledger correction jobs were intentionally retired: their
    // farm-wide updates cannot safely reconcile independent flock ledgers.
    // New ledger writes are flock-scoped and legacy rows are assigned above.
    ensureCreditAppliedColumn()
      .then(() => ensureEggSalesTable())
      .then(() => ensureBirdSalesTable())
      .then(() => repairInflatedWriteOffs())
      .then(() => ensureAdminExists())
      .then(() => ensureFarmPlanColumns()) // marks the owner farm on a brand-new database
      .then(() => seedTransactionBalances())
      .catch((e) =>
        logger.warn({ err: e }, "Sales table / balance backfill failed (non-fatal)")
      );

    // Confirmed: Aunt Dduka and JaneDoe - JohnDoe owe nothing. Offsets any
    // leftover balance with a correction entry; sale records are untouched.
    ensureCreditAppliedColumn()
      .then(() => zeroConfirmedSettledCustomerBalances())
      .catch((e) => logger.warn({ err: e }, "Customer balance correction failed (non-fatal)"));

    regroupLegacyExpenses().catch((e) =>
      logger.warn({ err: e }, "Expense regroup failed (non-fatal)")
    );

    runDataMigration().catch((e) =>
      logger.warn({ err: e }, "Data migration failed (non-fatal)")
    );

    reclassifyOtherInventoryToToxinBinder().catch((e) =>
      logger.warn({ err: e }, "Inventory Other → Toxin Binder reclassify failed (non-fatal)")
    );

    normalizeToxinBinderGramsToKg().catch((e) =>
      logger.warn({ err: e }, "Toxin Binder gram→kg conversion failed (non-fatal)")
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

    ensureCustomersTable().catch((e) =>
      logger.warn({ err: e }, "Customers table creation failed (non-fatal)")
    );

    ensureLoansTable().catch((e) =>
      logger.warn({ err: e }, "Loans table creation failed (non-fatal)")
    );

    clearDeletedReceiptCredits().catch((e) =>
      logger.warn({ err: e }, "Receipt credits cleanup failed (non-fatal)")
    );
  });
})();
