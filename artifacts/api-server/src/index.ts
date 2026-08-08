import app from "./app";
import { logger } from "./lib/logger";
import { backfillFeedCosts, backfillPriceSnapshots } from "./routes/daily-records";
import { ensureAdminExists } from "./lib/auth";
import { ensureDefaultFeedIngredients } from "./lib/seed";
import { runDataMigration, resetStaleVaccinationSchedule, ensureEggSalesTable, ensureBirdSalesTable, ensureCustomersTable, clearDeletedReceiptCredits, markConfirmedNcdIbDosesDone, ensureTransactionTables, ensureTransactionReferenceColumns, seedTransactionBalances, resetDonationFundToZero, backfillRevenueToCashAtHand, ensureCreditAppliedColumn, fixSale58CreditApplied, fixSale59CreditApplied, fixSale75CreditApplied, fixSale76CreditApplied, reconcileCashAtHandBalance, deduplicateCashAtHandTransactions, deleteOrphanedRefundCredits, ensureLoansTable } from "./lib/data-migration";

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

    // Critical ordering:
    // 1. ensureCreditAppliedColumn — adds column + restores any incorrectly
    //    flagged sales from a prior bad migration run
    // 2. ensureEggSalesTable / ensureBirdSalesTable — safe backfill UPDATEs
    //    that skip credit_applied=TRUE rows
    // 3. backfillRevenueToCashAtHand — re-credits restored sales and any
    //    other sales that have no linked transaction yet
    ensureCreditAppliedColumn()
      .then(() => fixSale58CreditApplied())     // reverses spurious txn, marks credit_applied
      .then(() => fixSale59CreditApplied())     // sale 59 was advance credit, not cash
      .then(() => fixSale75CreditApplied())     // sale 75 (JaneDoe) was credit draw, not new cash
      .then(() => fixSale76CreditApplied())     // sale 76 re-entered as cash; should be credit draw
      .then(() => ensureEggSalesTable())
      .then(() => ensureBirdSalesTable())
      .then(() => ensureAdminExists())
      .then(() => seedTransactionBalances())
      .then(() => backfillRevenueToCashAtHand())
      .then(() => deduplicateCashAtHandTransactions())
      .then(() => deleteOrphanedRefundCredits())
      .then(() => reconcileCashAtHandBalance()) // LAST: recompute balance from final ledger state
      .catch((e) =>
        logger.warn({ err: e }, "Sales table / balance backfill failed (non-fatal)")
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
