import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { unlinkDonationInTx } from "../lib/flock-transfers";

const router: IRouter = Router();

const VALID_TYPES = ["Income", "Expense", "Donation"] as const;
const VALID_SOURCES = ["cash_at_hand", "donation_fund"] as const;

function getRows(result: unknown): any[] {
  return (result as any).rows ?? (Array.isArray(result) ? result : []);
}

type DrizzleTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Credit a fund balance and insert a transaction row within an existing
 * drizzle transaction context. Use this when the caller already opened a
 * db.transaction() — e.g. inside a sale insert — so the credit is atomic
 * with the parent operation.
 */
export async function creditFundInTx(
  tx: DrizzleTx,
  opts: {
    farmId: number;
    flockId: number;
    fund: "cash_at_hand" | "donation_fund";
    amountUgx: number;
    date: string;
    category: string;
    notes?: string;
    referenceType?: string;
    referenceId?: number;
  }
): Promise<void> {
  const amount = Math.round(opts.amountUgx);
  const balanceResult = await tx.execute(sql`
    UPDATE balances
    SET balance_ugx = balance_ugx + ${amount},
        updated_at = NOW()
    WHERE farm_id = ${opts.farmId} AND flock_id = ${opts.flockId} AND fund_source = ${opts.fund}
    RETURNING id
  `);
  if (getRows(balanceResult).length !== 1) throw new Error("Fund balance row is missing");
  await tx.execute(sql`
    INSERT INTO transactions (farm_id, flock_id, date, type, source_or_destination, category, amount_ugx, notes, reference_type, reference_id)
    VALUES (
      ${opts.farmId}, ${opts.flockId},
      ${opts.date},
      'Income',
      ${opts.fund},
      ${opts.category},
      ${amount},
      ${opts.notes ?? null},
      ${opts.referenceType ?? null},
      ${opts.referenceId ?? null}
    )
  `);
}

/**
 * Convenience wrapper that opens its own db.transaction().
 * Safe to call from contexts that don't already hold a transaction.
 */
export async function creditFund(opts: Parameters<typeof creditFundInTx>[1]): Promise<void> {
  await db.transaction((tx) => creditFundInTx(tx, opts));
}

/**
 * Debit a fund balance and insert a transaction row within an existing
 * drizzle transaction context. Returns the balance BEFORE the debit so the
 * caller can detect an overdraft. The debit is always applied — the caller
 * decides whether to surface a warning.
 */
export async function debitFundInTx(
  tx: DrizzleTx,
  opts: {
    farmId: number;
    flockId: number;
    fund: "cash_at_hand" | "donation_fund";
    amountUgx: number;
    date: string;
    category: string;
    notes?: string;
    referenceType?: string;
    referenceId?: number;
  }
): Promise<{ balanceBefore: number }> {
  const amount = Math.round(opts.amountUgx);
  const balResult = await tx.execute(sql`
    SELECT balance_ugx FROM balances
    WHERE farm_id = ${opts.farmId} AND flock_id = ${opts.flockId} AND fund_source = ${opts.fund}
    FOR UPDATE
  `);
  const balanceRows = getRows(balResult);
  if (balanceRows.length !== 1) throw new Error("Fund balance row is missing");
  const balanceBefore = Number(balanceRows[0].balance_ugx);
  await tx.execute(sql`
    UPDATE balances
    SET balance_ugx = balance_ugx - ${amount},
        updated_at = NOW()
    WHERE farm_id = ${opts.farmId} AND flock_id = ${opts.flockId} AND fund_source = ${opts.fund}
  `);
  await tx.execute(sql`
    INSERT INTO transactions (farm_id, flock_id, date, type, source_or_destination, category, amount_ugx, notes, reference_type, reference_id)
    VALUES (
      ${opts.farmId}, ${opts.flockId},
      ${opts.date},
      'Expense',
      ${opts.fund},
      ${opts.category},
      ${amount},
      ${opts.notes ?? null},
      ${opts.referenceType ?? null},
      ${opts.referenceId ?? null}
    )
  `);
  return { balanceBefore };
}

/**
 * Convenience wrapper that opens its own db.transaction().
 */
export async function debitFund(opts: Parameters<typeof debitFundInTx>[1]): Promise<{ balanceBefore: number }> {
  return db.transaction((tx) => debitFundInTx(tx, opts));
}

// ── GET /api/balances ─────────────────────────────────────────────────────────
router.get("/balances", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const result = await db.execute(sql`
    SELECT fund_source, balance_ugx
    FROM balances
    WHERE farm_id = ${farmId} AND flock_id = ${flockId}
  `);
  const rows = getRows(result);
  const cash = rows.find((r: any) => r.fund_source === "cash_at_hand");
  const donation = rows.find((r: any) => r.fund_source === "donation_fund");
  res.json({
    cashAtHand: Number(cash?.balance_ugx ?? 0),
    donationFund: Number(donation?.balance_ugx ?? 0),
    combined: Number(cash?.balance_ugx ?? 0) + Number(donation?.balance_ugx ?? 0),
  });
});

// ── GET /api/flock-transfers ──────────────────────────────────────────────────
// Donations between flocks that involve the active flock (both directions).
router.get("/flock-transfers", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const result = await db.execute(sql`
    SELECT ft.expense_id, ft.donation_tx_id, ft.from_flock_id, ft.to_flock_id,
           ff.name AS from_flock_name, tf.name AS to_flock_name, ft.linked_existing
    FROM flock_transfers ft
    JOIN flocks ff ON ff.id = ft.from_flock_id
    JOIN flocks tf ON tf.id = ft.to_flock_id
    WHERE ft.farm_id = ${farmId} AND (ft.from_flock_id = ${flockId} OR ft.to_flock_id = ${flockId})
  `);
  const all = getRows(result);
  res.json({
    outgoing: all.filter((r: any) => Number(r.from_flock_id) === flockId).map((r: any) => ({
      expenseId: Number(r.expense_id), toFlockId: Number(r.to_flock_id), toFlockName: r.to_flock_name,
    })),
    incoming: all.filter((r: any) => Number(r.to_flock_id) === flockId).map((r: any) => ({
      donationTxId: r.donation_tx_id == null ? null : Number(r.donation_tx_id),
      expenseId: Number(r.expense_id), fromFlockName: r.from_flock_name,
    })),
  });
});

// ── POST /api/flock-transfers/unlink ─────────────────────────────────────────
// From the receiving flock: "this donation didn't come from a flock".
// Keeps the money, restores the real donor, and turns the giving flock's
// expense back into an ordinary expense.
router.post("/flock-transfers/unlink", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  if (req.user?.role === "user") { res.status(403).json({ error: "Insufficient permissions" }); return; }
  const donationTxId = Number(req.body?.donationTxId);
  const donorName = typeof req.body?.donorName === "string" ? req.body.donorName.trim() : "";
  if (!Number.isInteger(donationTxId) || !donorName) {
    res.status(400).json({ error: "Provide the donation and who gave it." });
    return;
  }
  try {
    let result: Awaited<ReturnType<typeof unlinkDonationInTx>> = null;
    await db.transaction(async (tx) => {
      result = await unlinkDonationInTx(tx, { farmId, receiverFlockId: flockId, donationTxId, donorName });
    });
    if (!result) { res.status(404).json({ error: "That donation isn't linked to another flock." }); return; }
    res.json({ ok: true, ...(result as object) });
  } catch (err) {
    console.error("[flock-transfers] unlink error:", err);
    res.status(500).json({ error: "Could not unlink the donation." });
  }
});

// ── GET /api/transactions ─────────────────────────────────────────────────────
router.get("/transactions", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const typeFilter = typeof req.query.type === "string" ? req.query.type : null;
  const sourceFilter = typeof req.query.source === "string" ? req.query.source : null;
  const limitParam = typeof req.query.limit === "string" ? parseInt(req.query.limit) : 200;
  const limit = isNaN(limitParam) || limitParam < 1 ? 200 : Math.min(limitParam, 500);

  let result;
  if (typeFilter && sourceFilter) {
    result = await db.execute(sql`
      SELECT * FROM transactions
      WHERE farm_id = ${farmId} AND flock_id = ${flockId}
        AND type = ${typeFilter}
        AND source_or_destination = ${sourceFilter}
      ORDER BY date DESC, id DESC
      LIMIT ${limit}
    `);
  } else if (typeFilter) {
    result = await db.execute(sql`
      SELECT * FROM transactions
      WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND type = ${typeFilter}
      ORDER BY date DESC, id DESC
      LIMIT ${limit}
    `);
  } else if (sourceFilter) {
    result = await db.execute(sql`
      SELECT * FROM transactions
      WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND source_or_destination = ${sourceFilter}
      ORDER BY date DESC, id DESC
      LIMIT ${limit}
    `);
  } else {
    result = await db.execute(sql`
      SELECT * FROM transactions
      WHERE farm_id = ${farmId} AND flock_id = ${flockId}
      ORDER BY date DESC, id DESC
      LIMIT ${limit}
    `);
  }
  res.json(getRows(result));
});

// ── POST /api/transactions ────────────────────────────────────────────────────
router.post("/transactions", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const { date, type, sourceOrDestination, category, amountUgx, notes } = req.body ?? {};

  if (
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !VALID_TYPES.includes(type) ||
    !VALID_SOURCES.includes(sourceOrDestination) ||
    typeof category !== "string" || category.trim().length === 0 ||
    typeof amountUgx !== "number" || amountUgx <= 0
  ) {
    res.status(400).json({
      error: "Invalid data. Provide date, type (Income/Expense/Donation), sourceOrDestination, category, amountUgx.",
    });
    return;
  }

  const amount = Math.round(amountUgx);

  try {
    let newRow: any;
    await db.transaction(async (tx) => {
      if (type === "Expense") {
        const balResult = await tx.execute(sql`
          SELECT balance_ugx FROM balances
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = ${sourceOrDestination}
          FOR UPDATE
        `);
        const balRows = getRows(balResult);
        if (balRows.length !== 1) throw new Error("Fund balance row is missing");
        const balance = Number(balRows[0].balance_ugx);
        if (balance < amount) {
          throw Object.assign(new Error("INSUFFICIENT_BALANCE"), { balance, fund: sourceOrDestination });
        }
        await tx.execute(sql`
          UPDATE balances
          SET balance_ugx = balance_ugx - ${amount}, updated_at = NOW()
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = ${sourceOrDestination}
        `);
      } else {
        const updatedBalance = await tx.execute(sql`
          UPDATE balances
          SET balance_ugx = balance_ugx + ${amount}, updated_at = NOW()
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = ${sourceOrDestination}
          RETURNING id
        `);
        if (getRows(updatedBalance).length !== 1) throw new Error("Fund balance row is missing");
      }

      const insertResult = await tx.execute(sql`
        INSERT INTO transactions (farm_id, flock_id, date, type, source_or_destination, category, amount_ugx, notes)
        VALUES (
          ${farmId}, ${flockId}, ${date}, ${type}, ${sourceOrDestination},
          ${category.trim()}, ${amount}, ${notes?.trim() ?? null}
        )
        RETURNING *
      `);
      newRow = getRows(insertResult)[0];
    });

    res.status(201).json(newRow ?? {});
  } catch (err: any) {
    if (err.message === "INSUFFICIENT_BALANCE") {
      res.status(400).json({
        error: "Insufficient balance",
        balance: err.balance,
        required: amount,
        fund: err.fund,
      });
    } else {
      console.error("[transactions] POST error:", err);
      res.status(500).json({ error: "Failed to save transaction." });
    }
  }
});

// ── PUT /api/transactions/:id ─────────────────────────────────────────────────
router.put("/transactions/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { date, category, amountUgx, notes } = req.body ?? {};
  if (
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof category !== "string" || category.trim().length === 0 ||
    typeof amountUgx !== "number" || amountUgx <= 0
  ) {
    res.status(400).json({ error: "Provide date, category, amountUgx (>0)." });
    return;
  }

  const newAmount = Math.round(amountUgx);

  try {
    let updated: any;
    await db.transaction(async (tx) => {
      const fetchResult = await tx.execute(sql`
        SELECT * FROM transactions WHERE id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId} FOR UPDATE
      `);
      const rows = getRows(fetchResult);
      if (!rows.length) throw Object.assign(new Error("NOT_FOUND"), {});
      const existing = rows[0];

      if (existing.type !== "Donation") {
        throw Object.assign(new Error("NOT_DONATION"), {});
      }
      if (existing.reference_type === "flock_transfer") {
        throw Object.assign(new Error("FROM_OTHER_FLOCK"), {});
      }

      const oldAmount = Number(existing.amount_ugx);
      const delta = newAmount - oldAmount;

      if (delta !== 0) {
        const updatedBalance = await tx.execute(sql`
          UPDATE balances
          SET balance_ugx = balance_ugx + ${delta}, updated_at = NOW()
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = ${existing.source_or_destination}
          RETURNING id
        `);
        if (getRows(updatedBalance).length !== 1) throw new Error("Fund balance row is missing");
      }

      const updateResult = await tx.execute(sql`
        UPDATE transactions
        SET date = ${date}, category = ${category.trim()},
            amount_ugx = ${newAmount}, notes = ${notes?.trim() ?? null}
        WHERE id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
        RETURNING *
      `);
      updated = getRows(updateResult)[0];
    });

    res.json(updated ?? {});
  } catch (err: any) {
    if (err.message === "NOT_FOUND") {
      res.status(404).json({ error: "Transaction not found" });
    } else if (err.message === "NOT_DONATION") {
      res.status(400).json({ error: "Only Donation transactions can be edited here." });
    } else if (err.message === "FROM_OTHER_FLOCK") {
      res.status(400).json({ error: "This donation came from another flock. Edit it from that flock's expenses." });
    } else {
      console.error("[transactions] PUT error:", err);
      res.status(500).json({ error: "Failed to update transaction." });
    }
  }
});

// ── DELETE /api/transactions/:id ──────────────────────────────────────────────
router.delete("/transactions/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    await db.transaction(async (tx) => {
      const fetchResult = await tx.execute(sql`
        SELECT * FROM transactions WHERE id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);
      const rows = getRows(fetchResult);
      if (!rows.length) throw Object.assign(new Error("NOT_FOUND"), {});
      const tx_row = rows[0];
      if (tx_row.reference_type === "flock_transfer") {
        throw Object.assign(new Error("FROM_OTHER_FLOCK"), {});
      }

      const delta = tx_row.type === "Expense"
        ? Number(tx_row.amount_ugx)
        : -Number(tx_row.amount_ugx);

      const updatedBalance = await tx.execute(sql`
        UPDATE balances
        SET balance_ugx = balance_ugx + ${delta}, updated_at = NOW()
        WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = ${tx_row.source_or_destination}
        RETURNING id
      `);
      if (getRows(updatedBalance).length !== 1) throw new Error("Fund balance row is missing");

      // If this transaction is linked to a customer refund credit entry,
      // delete that credit row too so the customer balance is restored.
      if (tx_row.reference_type === "customer_refund" && tx_row.reference_id) {
        await tx.execute(sql`
          DELETE FROM customer_credits WHERE id = ${tx_row.reference_id} AND farm_id = ${farmId} AND flock_id = ${flockId}
        `);
      }

      await tx.execute(sql`
        DELETE FROM transactions WHERE id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);
    });

    res.json({ ok: true });
  } catch (err: any) {
    if (err.message === "NOT_FOUND") {
      res.status(404).json({ error: "Transaction not found" });
    } else if (err.message === "FROM_OTHER_FLOCK") {
      res.status(400).json({ error: "This donation came from another flock. Delete it from that flock's expenses." });
    } else {
      console.error("[transactions] DELETE error:", err);
      res.status(500).json({ error: "Failed to delete transaction." });
    }
  }
});

export default router;
