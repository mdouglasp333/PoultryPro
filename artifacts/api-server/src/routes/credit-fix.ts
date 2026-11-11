import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

const router = Router();

// ── GET /credit-fix/inspect ──────────────────────────────────────────────────
// Returns the candidate credit-funded sales and their current state, plus any
// linked cash income transaction that may need to be removed.
router.get("/credit-fix/inspect", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const sales = await db.execute(sql`
    SELECT s.id, s.receipt_number, s.buyer_name, s.date, s.total_ugx,
           s.amount_paid_ugx, s.payment_status, s.credit_applied, s.credit_used_ugx,
           t.id AS tx_id, t.amount_ugx AS tx_amount
    FROM egg_sales s
    LEFT JOIN transactions t
      ON t.reference_type = 'egg_sale' AND t.reference_id = s.id
      AND t.type = 'Income' AND t.source_or_destination = 'cash_at_hand'
    WHERE s.farm_id = ${farmId} AND s.flock_id = ${flockId}
      AND (s.buyer_name ILIKE '%Dduka%' OR s.buyer_name ILIKE '%JaneDoe%' OR s.buyer_name ILIKE '%JohnDoe%')
    ORDER BY s.date, s.id
  `);
  res.json((sales as any).rows ?? sales);
});

// ── POST /credit-fix/apply ───────────────────────────────────────────────────
// Marks the known credit-funded sales as credit_applied, removes their false
// cash income transactions, and adjusts the cash_at_hand balance accordingly.
// Idempotent: sales already marked credit_applied are skipped.
router.post("/credit-fix/apply", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  try {
    const result = await db.transaction(async (tx) => {
      const candidates = await tx.execute<{ id: number; receipt_number: string; buyer_name: string; total_ugx: number; credit_applied: boolean | null }>(sql`
        SELECT id, receipt_number, buyer_name, total_ugx, credit_applied
        FROM egg_sales
        WHERE farm_id = ${farmId} AND flock_id = ${flockId}
          AND (
            (buyer_name ILIKE '%Dduka%' AND receipt_number = 'RCP-20260729-0041')
            OR (buyer_name ILIKE '%JaneDoe%' AND receipt_number = 'RCP-20260806-0052')
            OR (buyer_name ILIKE '%JaneDoe%' AND date = '2026-11-05' AND total_ugx = 6000)
            OR (buyer_name ILIKE '%JaneDoe%' AND date = '2026-11-09' AND total_ugx = 6000)
          )
          AND (credit_applied IS NULL OR credit_applied = FALSE)
      `);
      const rows = ((candidates as any).rows ?? []) as any[];

      const changed: any[] = [];
      for (const s of rows) {
        await tx.execute(sql`
          UPDATE egg_sales
          SET credit_applied = TRUE, amount_paid_ugx = 0, credit_used_ugx = ${Math.round(Number(s.total_ugx))}, payment_status = 'paid'
          WHERE id = ${s.id}
        `);

        const txRow = await tx.execute<{ id: number; amount_ugx: number }>(sql`
          SELECT id, amount_ugx FROM transactions
          WHERE reference_type = 'egg_sale' AND reference_id = ${s.id}
            AND type = 'Income' AND source_or_destination = 'cash_at_hand'
          LIMIT 1
        `);
        const t = ((txRow as any).rows ?? [])[0];
        if (t) {
          await tx.execute(sql`
            UPDATE balances SET balance_ugx = balance_ugx - ${Number(t.amount_ugx)}, updated_at = NOW()
            WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'cash_at_hand'
          `);
          await tx.execute(sql`DELETE FROM transactions WHERE id = ${t.id}`);
        }

        changed.push({
          id: s.id,
          receipt: s.receipt_number,
          buyer: s.buyer_name,
          creditUsed: Math.round(Number(s.total_ugx)),
          cashTxRemoved: t ? Number(t.amount_ugx) : 0,
        });
      }

      const balances = await tx.execute(sql`
        SELECT c.id, c.name,
          COALESCE(SUM(CASE WHEN e.amount_paid_ugx > e.total_ugx THEN e.amount_paid_ugx - e.total_ugx ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN e.credit_applied = TRUE THEN GREATEST(e.total_ugx - e.amount_paid_ugx, 0) ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN e.total_ugx > e.amount_paid_ugx AND (e.credit_applied IS NULL OR e.credit_applied = FALSE) THEN e.total_ugx - e.amount_paid_ugx ELSE 0 END), 0)
          AS net_balance
        FROM customers c
        LEFT JOIN egg_sales e ON e.customer_id = c.id
        WHERE c.farm_id = ${farmId} AND c.flock_id = ${flockId}
          AND (c.name ILIKE '%Dduka%' OR c.name ILIKE '%JaneDoe%' OR c.name ILIKE '%JohnDoe%')
        GROUP BY c.id, c.name
      `);

      return { changed, balances: (balances as any).rows ?? balances };
    });

    res.json({ ok: true, ...result });
  } catch (e) {
    console.error("[credit-fix] apply failed:", e);
    res.status(500).json({ error: "Failed to apply credit-balance fix." });
  }
});

export default router;
