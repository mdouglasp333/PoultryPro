/**
 * Flock-to-flock donations.
 *
 * When Flock A records an expense with category TRANSFER_CATEGORY and picks a
 * receiving flock, a matching Donation is created automatically in the
 * receiver's Donation Fund. The two are linked through flock_transfers:
 *   - editing the expense (amount/date/receiver) updates the donation
 *   - deleting the expense removes the donation
 *   - the donation can't be edited/deleted on the receiver's side
 *
 * Transfers are internal moves of money, so farm-wide expense/profit totals
 * leave them out (see excludeTransfers below and its callers).
 */
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export const TRANSFER_CATEGORY = "Donation to another flock";
export const TRANSFER_REF = "flock_transfer";

type DrizzleTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const rows = (r: unknown): any[] => (r as any).rows ?? (Array.isArray(r) ? r : []);

export async function ensureFlockTransfersTable(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS flock_transfers (
      id             SERIAL PRIMARY KEY,
      farm_id        INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      from_flock_id  INTEGER NOT NULL REFERENCES flocks(id) ON DELETE CASCADE,
      to_flock_id    INTEGER NOT NULL REFERENCES flocks(id) ON DELETE CASCADE,
      expense_id     INTEGER NOT NULL UNIQUE REFERENCES expenses(id) ON DELETE CASCADE,
      donation_tx_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
      amount_ugx     REAL NOT NULL,
      date           DATE NOT NULL,
      linked_existing BOOLEAN NOT NULL DEFAULT FALSE,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  // What a hand-entered donation looked like before it was linked, so an
  // unlink can put it back exactly.
  await db.execute(sql`ALTER TABLE flock_transfers ADD COLUMN IF NOT EXISTS orig_category TEXT`);
  await db.execute(sql`ALTER TABLE flock_transfers ADD COLUMN IF NOT EXISTS orig_notes TEXT`);
  await db.execute(sql`ALTER TABLE flock_transfers ADD COLUMN IF NOT EXISTS orig_date DATE`);
}

/** Returns the receiving flock if it's valid (same farm, different flock), else null. */
export async function validReceiver(
  tx: DrizzleTx, farmId: number, fromFlockId: number, toFlockId: unknown,
): Promise<{ id: number; name: string } | null> {
  const id = Number(toFlockId);
  if (!Number.isInteger(id) || id <= 0 || id === fromFlockId) return null;
  const r = rows(await tx.execute(sql`
    SELECT id, name FROM flocks WHERE id = ${id} AND farm_id = ${farmId}
  `))[0];
  return r ? { id: Number(r.id), name: String(r.name) } : null;
}

async function flockName(tx: DrizzleTx, flockId: number): Promise<string> {
  const r = rows(await tx.execute(sql`SELECT name FROM flocks WHERE id = ${flockId}`))[0];
  return r ? String(r.name) : `Flock #${flockId}`;
}

async function adjustBalance(tx: DrizzleTx, farmId: number, flockId: number, delta: number) {
  if (delta === 0) return;
  const r = await tx.execute(sql`
    UPDATE balances SET balance_ugx = balance_ugx + ${delta}, updated_at = NOW()
    WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'donation_fund'
    RETURNING id
  `);
  if (rows(r).length !== 1) throw new Error("Receiver's Donation Fund balance row is missing");
}

/**
 * Find a donation that was typed in by hand on the receiver's side for this
 * same money (same amount, within 7 days, not linked to anything yet).
 * Used when converting old expenses so the money isn't added twice.
 */
async function findManualDonation(
  tx: DrizzleTx, farmId: number, toFlockId: number, amount: number, date: string, fromName: string,
): Promise<{ id: number; category: string; notes: string | null; date: string } | null> {
  // Only donations whose donor name points at the giving flock — never a
  // personal donation that merely has the same amount.
  const r = rows(await tx.execute(sql`
    SELECT t.id, t.category, t.notes, t.date::text AS date FROM transactions t
    WHERE t.farm_id = ${farmId} AND t.flock_id = ${toFlockId}
      AND (t.category ILIKE ${"%" + fromName + "%"} OR t.category ILIKE '%flock%')
      AND t.type = 'Donation' AND t.source_or_destination = 'donation_fund'
      AND t.reference_type IS NULL
      AND ROUND(t.amount_ugx) = ${Math.round(amount)}
      AND ABS(t.date - ${date}::date) <= 7
      AND NOT EXISTS (SELECT 1 FROM flock_transfers ft WHERE ft.donation_tx_id = t.id)
    ORDER BY ABS(t.date - ${date}::date), t.id
    LIMIT 1
  `))[0];
  return r ? { id: Number(r.id), category: String(r.category), notes: r.notes ?? null, date: String(r.date) } : null;
}

export type TransferResult = { toFlockName: string; linkedExisting: boolean };

/**
 * Create the receiver's donation for an expense.
 * linkExisting: when converting an old expense, reuse a matching hand-entered
 * donation instead of adding the money again.
 */
export async function createTransferInTx(tx: DrizzleTx, opts: {
  farmId: number; fromFlockId: number; toFlock: { id: number; name: string };
  expenseId: number; amountUgx: number; date: string; linkExisting?: boolean;
}): Promise<TransferResult> {
  const amount = Math.round(opts.amountUgx);
  const fromName = await flockName(tx, opts.fromFlockId);
  const note = `Automatic — donated by ${fromName} (expense #${opts.expenseId}). Edit or delete it from ${fromName}'s expenses.`;

  let donationId: number | null = null;
  let linkedExisting = false;
  let orig: { category: string; notes: string | null; date: string } | null = null;
  if (opts.linkExisting) {
    const match = await findManualDonation(tx, opts.farmId, opts.toFlock.id, amount, opts.date, fromName);
    if (match) {
      donationId = match.id;
      orig = match;
      linkedExisting = true;
      // Already counted in the receiver's balance — just link and label it.
      await tx.execute(sql`
        UPDATE transactions
        SET reference_type = ${TRANSFER_REF}, reference_id = ${opts.expenseId},
            category = ${fromName}, date = ${opts.date}, notes = ${note}
        WHERE id = ${donationId}
      `);
    }
  }
  if (!donationId) {
    await adjustBalance(tx, opts.farmId, opts.toFlock.id, amount);
    const ins = rows(await tx.execute(sql`
      INSERT INTO transactions (farm_id, flock_id, date, type, source_or_destination, category, amount_ugx, notes, reference_type, reference_id)
      VALUES (${opts.farmId}, ${opts.toFlock.id}, ${opts.date}, 'Donation', 'donation_fund',
              ${fromName}, ${amount}, ${note}, ${TRANSFER_REF}, ${opts.expenseId})
      RETURNING id
    `))[0];
    donationId = Number(ins.id);
  }
  await tx.execute(sql`
    INSERT INTO flock_transfers (farm_id, from_flock_id, to_flock_id, expense_id, donation_tx_id, amount_ugx, date, linked_existing, orig_category, orig_notes, orig_date)
    VALUES (${opts.farmId}, ${opts.fromFlockId}, ${opts.toFlock.id}, ${opts.expenseId}, ${donationId}, ${amount}, ${opts.date}, ${linkedExisting},
            ${orig?.category ?? null}, ${orig?.notes ?? null}, ${orig?.date ?? null})
  `);
  return { toFlockName: opts.toFlock.name, linkedExisting };
}

export type TransferRow = {
  id: number; to_flock_id: number; donation_tx_id: number | null; amount_ugx: number; date: string;
  linked_existing: boolean; orig_category: string | null; orig_notes: string | null; orig_date: string | null;
};

export async function getTransferForExpense(tx: DrizzleTx, expenseId: number): Promise<TransferRow | null> {
  const r = rows(await tx.execute(sql`
    SELECT id, to_flock_id, donation_tx_id, amount_ugx, date::text AS date,
           linked_existing, orig_category, orig_notes, orig_date::text AS orig_date
    FROM flock_transfers WHERE expense_id = ${expenseId}
  `))[0];
  return r ? { ...r, id: Number(r.id), to_flock_id: Number(r.to_flock_id),
    donation_tx_id: r.donation_tx_id == null ? null : Number(r.donation_tx_id), amount_ugx: Number(r.amount_ugx),
    linked_existing: r.linked_existing === true || r.linked_existing === "t" } : null;
}

/** Remove the receiver's donation (and its money) for an expense. */
export async function removeTransferInTx(tx: DrizzleTx, farmId: number, expenseId: number): Promise<void> {
  const t = await getTransferForExpense(tx, expenseId);
  if (!t) return;
  if (t.linked_existing && t.donation_tx_id) {
    // This donation was typed in by hand before it was linked: give it back
    // its own details and keep the money — never remove it.
    await restoreDonation(tx, t, null);
    await tx.execute(sql`DELETE FROM flock_transfers WHERE id = ${t.id}`);
    return;
  }
  if (t.donation_tx_id) {
    const d = rows(await tx.execute(sql`
      SELECT amount_ugx FROM transactions WHERE id = ${t.donation_tx_id}
    `))[0];
    if (d) {
      await adjustBalance(tx, farmId, t.to_flock_id, -Math.round(Number(d.amount_ugx)));
      await tx.execute(sql`DELETE FROM transactions WHERE id = ${t.donation_tx_id}`);
    }
  }
  await tx.execute(sql`DELETE FROM flock_transfers WHERE id = ${t.id}`);
}

/** Keep the receiver's donation in step with an edited expense. */
export async function updateTransferInTx(tx: DrizzleTx, farmId: number, t: TransferRow, opts: {
  amountUgx: number; date: string;
}): Promise<void> {
  const amount = Math.round(opts.amountUgx);
  if (t.donation_tx_id) {
    const d = rows(await tx.execute(sql`
      SELECT amount_ugx FROM transactions WHERE id = ${t.donation_tx_id}
    `))[0];
    if (d) {
      await adjustBalance(tx, farmId, t.to_flock_id, amount - Math.round(Number(d.amount_ugx)));
      await tx.execute(sql`
        UPDATE transactions SET amount_ugx = ${amount}, date = ${opts.date} WHERE id = ${t.donation_tx_id}
      `);
    }
  }
  await tx.execute(sql`
    UPDATE flock_transfers SET amount_ugx = ${amount}, date = ${opts.date} WHERE id = ${t.id}
  `);
}

/** Turn a linked donation back into an ordinary donation (money unchanged). */
async function restoreDonation(tx: DrizzleTx, t: TransferRow, donorName: string | null): Promise<void> {
  if (!t.donation_tx_id) return;
  const donor = donorName?.trim() || t.orig_category || "Unknown donor";
  const notes = t.linked_existing ? t.orig_notes : null;
  const date = t.orig_date ?? t.date;
  await tx.execute(sql`
    UPDATE transactions
    SET reference_type = NULL, reference_id = NULL, category = ${donor}, notes = ${notes}, date = ${date}
    WHERE id = ${t.donation_tx_id}
  `);
}

/**
 * Undo a wrong link from the receiving flock's side: the donation stays (with
 * the donor's real name) and the giving flock's expense goes back to an
 * ordinary expense ("Other"), so neither flock's money changes.
 */
export async function unlinkDonationInTx(tx: DrizzleTx, opts: {
  farmId: number; receiverFlockId: number; donationTxId: number; donorName: string;
}): Promise<{ expenseId: number; fromFlockName: string; removedDuplicate: boolean } | null> {
  const r = rows(await tx.execute(sql`
    SELECT ft.expense_id, ff.name AS from_name FROM flock_transfers ft
    JOIN flocks ff ON ff.id = ft.from_flock_id
    WHERE ft.farm_id = ${opts.farmId} AND ft.to_flock_id = ${opts.receiverFlockId}
      AND ft.donation_tx_id = ${opts.donationTxId}
  `))[0];
  if (!r) return null;
  const expenseId = Number(r.expense_id);
  const t = await getTransferForExpense(tx, expenseId);
  if (!t) return null;

  // If the app created this donation and the same money is already typed in
  // by hand (same amount, within 7 days), the automatic one is a duplicate:
  // remove it and its money. Otherwise keep the money under the real donor.
  let removedDuplicate = false;
  if (!t.linked_existing && t.donation_tx_id) {
    const dup = rows(await tx.execute(sql`
      SELECT t.id FROM transactions t
      WHERE t.farm_id = ${opts.farmId} AND t.flock_id = ${opts.receiverFlockId}
        AND t.type = 'Donation' AND t.reference_type IS NULL AND t.id <> ${t.donation_tx_id}
        AND ROUND(t.amount_ugx) = ${Math.round(t.amount_ugx)}
        AND ABS(t.date - ${t.date}::date) <= 7
      LIMIT 1
    `))[0];
    if (dup) {
      await adjustBalance(tx, opts.farmId, opts.receiverFlockId, -Math.round(t.amount_ugx));
      await tx.execute(sql`DELETE FROM transactions WHERE id = ${t.donation_tx_id}`);
      removedDuplicate = true;
    }
  }
  if (!removedDuplicate) await restoreDonation(tx, t, opts.donorName);
  await tx.execute(sql`DELETE FROM flock_transfers WHERE id = ${t.id}`);
  await tx.execute(sql`
    UPDATE expenses
    SET category = 'Other',
        notes = TRIM(COALESCE(notes, '') || ' (was wrongly marked as a donation to another flock — check the category)')
    WHERE id = ${expenseId} AND category = ${TRANSFER_CATEGORY}
  `);
  return { expenseId, fromFlockName: String(r.from_name), removedDuplicate };
}
