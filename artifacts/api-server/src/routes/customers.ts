import { Router, type IRouter } from "express";
import { eq, and, ilike, sql } from "drizzle-orm";
import { db, customersTable, customerCreditsTable, eggSalesTable, birdSalesTable } from "@workspace/db";
import { debitFundInTx } from "./transactions";

const router: IRouter = Router();

// ── GET /customers/search?q=name ──────────────────────────────────────────────
router.get("/customers/search", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const q = String(req.query.q ?? "").trim();
  if (!q) { res.json([]); return; }

  const rows = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.farmId, farmId), ilike(customersTable.name, `%${q}%`)))
    .limit(10)
    .orderBy(customersTable.name);

  res.json(rows);
});

// ── GET /customers/:id/balance ─────────────────────────────────────────────────
// Returns the customer's net balance across all egg + bird sales.
// Positive netBalance = they have credit on account.
// Negative netBalance = they still owe the farm money.
router.get("/customers/:id/balance", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const customerId = Number(req.params.id);
  if (!Number.isFinite(customerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));

  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }

  const balanceResult = await db.execute<{ credit: number; outstanding: number; credit_used: number }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN amount_paid_ugx > total_ugx THEN amount_paid_ugx - total_ugx ELSE 0 END), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits WHERE customer_id = ${customerId} AND farm_id = ${farmId} AND flock_id = ${flockId}), 0)
        AS credit,
      COALESCE(SUM(CASE WHEN total_ugx > amount_paid_ugx AND (credit_applied IS NULL OR credit_applied = FALSE)
        THEN total_ugx - amount_paid_ugx ELSE 0 END), 0) AS outstanding,
      COALESCE(SUM(CASE WHEN credit_applied = TRUE THEN GREATEST(total_ugx - amount_paid_ugx, 0) ELSE 0 END), 0) AS credit_used
    FROM (
       SELECT amount_paid_ugx, total_ugx, credit_applied FROM egg_sales  WHERE customer_id = ${customerId} AND flock_id = ${flockId}
      UNION ALL
       SELECT amount_paid_ugx, total_ugx, credit_applied FROM bird_sales WHERE customer_id = ${customerId} AND flock_id = ${flockId}
    ) sales
  `);
  const balance = balanceResult.rows[0];

  const credit = Number(balance?.credit ?? 0);
  const creditUsed = Number(balance?.credit_used ?? 0);
  const outstanding = Number(balance?.outstanding ?? 0);
  const netBalance = credit - creditUsed - outstanding;

  res.json({ customerId, name: customer.name, phone: customer.phone, credit, creditUsed, outstanding, netBalance });
});

// ── GET /customers/balances ────────────────────────────────────────────────────
// Returns net balance per customer (combining egg + bird sales).
// Only customers with a non-zero net balance are returned.
router.get("/customers/balances", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const result = await db.execute(sql`
    SELECT
      c.id           AS customer_id,
      c.name,
      COALESCE(SUM(CASE WHEN s.amount_paid_ugx > s.total_ugx THEN s.amount_paid_ugx - s.total_ugx ELSE 0 END), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits cc WHERE cc.customer_id = c.id AND cc.farm_id = ${farmId} AND cc.flock_id = ${flockId}), 0)
        AS credit,
      COALESCE(SUM(CASE WHEN s.total_ugx > s.amount_paid_ugx AND (s.credit_applied IS NULL OR s.credit_applied = FALSE)
        THEN s.total_ugx - s.amount_paid_ugx ELSE 0 END), 0) AS outstanding,
      COALESCE(SUM(CASE WHEN s.credit_applied = TRUE THEN GREATEST(s.total_ugx - s.amount_paid_ugx, 0) ELSE 0 END), 0) AS credit_used,
      COALESCE(SUM(s.amount_paid_ugx - s.total_ugx), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits cc WHERE cc.customer_id = c.id AND cc.farm_id = ${farmId} AND cc.flock_id = ${flockId}), 0)
        AS net_balance
    FROM customers c
    JOIN (
       SELECT customer_id, amount_paid_ugx, total_ugx, credit_applied FROM egg_sales  WHERE customer_id IS NOT NULL AND flock_id = ${flockId}
      UNION ALL
       SELECT customer_id, amount_paid_ugx, total_ugx, credit_applied FROM bird_sales WHERE customer_id IS NOT NULL AND flock_id = ${flockId}
    ) s ON s.customer_id = c.id
    WHERE c.farm_id = ${farmId}
    GROUP BY c.id, c.name
    HAVING (
      COALESCE(SUM(s.amount_paid_ugx - s.total_ugx), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits cc WHERE cc.customer_id = c.id AND cc.farm_id = ${farmId} AND cc.flock_id = ${flockId}), 0)
    ) != 0
    ORDER BY net_balance DESC
  `);

  res.json((result.rows as any[]).map((r: any) => ({
    customerId:  Number(r.customer_id),
    name:        String(r.name),
    credit:      Number(r.credit),
    creditUsed:  Number(r.credit_used),
    outstanding: Number(r.outstanding),
    netBalance:  Number(r.net_balance),
  })));
});

// ── GET /customers/:id ─────────────────────────────────────────────────────────
router.get("/customers/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const customerId = Number(req.params.id);
  if (!Number.isFinite(customerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));

  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }
  res.json(customer);
});

// ── GET /customers ─────────────────────────────────────────────────────────────
router.get("/customers", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const rows = await db
    .select()
    .from(customersTable)
    .where(eq(customersTable.farmId, farmId))
    .orderBy(customersTable.name);

  res.json(rows);
});

// ── PATCH /customers/:id ───────────────────────────────────────────────────────
router.patch("/customers/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const customerId = Number(req.params.id);
  if (!Number.isFinite(customerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { name, phone } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length === 0) {
    res.status(400).json({ error: "name is required" });
    return;
  }

  const [existing] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));

  if (!existing) { res.status(404).json({ error: "Customer not found" }); return; }

  const trimmedName = name.trim();

  const [updated] = await db
    .update(customersTable)
    .set({ name: trimmedName, phone: phone?.trim() || null })
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)))
    .returning();

  // Cascade name change to all existing sales records for this customer
  await Promise.all([
    db.update(eggSalesTable)
      .set({ buyerName: trimmedName })
      .where(eq(eggSalesTable.customerId, customerId)),
    db.update(birdSalesTable)
      .set({ buyerName: trimmedName })
      .where(eq(birdSalesTable.customerId, customerId)),
  ]);

  res.json(updated);
});

// ── POST /customers/:id/refund ────────────────────────────────────────────────
// Give change back to a customer — reduces their advance balance and debits cash.
router.post("/customers/:id/refund", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const customerId = Number(req.params.id);
  if (!Number.isFinite(customerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const amount = Number(req.body?.amount);
  const note   = String(req.body?.note ?? "").trim() || "Change returned to customer";
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: "amount must be a positive number" }); return;
  }

  // Confirm customer belongs to this farm
  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));
  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }

  // Compute current net balance to cap the refund
  const balResult = await db.execute<{ credit: number; outstanding: number; credit_used: number }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN amount_paid_ugx > total_ugx THEN amount_paid_ugx - total_ugx ELSE 0 END), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits WHERE customer_id = ${customerId} AND farm_id = ${farmId} AND flock_id = ${flockId}), 0)
        AS credit,
      COALESCE(SUM(CASE WHEN total_ugx > amount_paid_ugx AND (credit_applied IS NULL OR credit_applied = FALSE)
        THEN total_ugx - amount_paid_ugx ELSE 0 END), 0) AS outstanding,
      COALESCE(SUM(CASE WHEN credit_applied = TRUE THEN GREATEST(total_ugx - amount_paid_ugx, 0) ELSE 0 END), 0) AS credit_used
    FROM (
      SELECT amount_paid_ugx, total_ugx, credit_applied FROM egg_sales  WHERE customer_id = ${customerId} AND flock_id = ${flockId}
      UNION ALL
      SELECT amount_paid_ugx, total_ugx, credit_applied FROM bird_sales WHERE customer_id = ${customerId} AND flock_id = ${flockId}
    ) sales
  `);
  const bal = balResult.rows[0];
  const netBalance = Number(bal?.credit ?? 0) - Number(bal?.credit_used ?? 0) - Number(bal?.outstanding ?? 0);
  if (amount > netBalance) {
    res.status(400).json({ error: `Cannot refund ${amount} — available balance is only ${netBalance}` }); return;
  }

  const today = new Date().toISOString().slice(0, 10);

  // Wrap both writes in a single transaction so they stay in sync.
  // We capture the customer_credits row ID and store it on the transaction
  // as reference_type='customer_refund' so that deleting the transaction
  // row can also reverse the credit entry.
  await db.transaction(async (tx) => {
    const [creditRow] = await tx
      .insert(customerCreditsTable)
        .values({ customerId, farmId, flockId, amountUgx: -Math.round(amount), note })
      .returning({ id: customerCreditsTable.id });

    await debitFundInTx(tx, {
      farmId, flockId,
      fund: "cash_at_hand",
      amountUgx: amount,
      date: today,
      category: "Customer refund",
      notes: `Change to ${customer.name} — ${note}`,
      referenceType: "customer_refund",
      referenceId: creditRow.id,
    });
  });

  res.json({ ok: true, refunded: Math.round(amount), remaining: Math.round(netBalance - amount) });
});

// ── POST /customers ────────────────────────────────────────────────────────────
router.post("/customers", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const { name, phone } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length === 0) {
    res.status(400).json({ error: "name is required" });
    return;
  }

  const [row] = await db
    .insert(customersTable)
    .values({ farmId, name: name.trim(), phone: phone?.trim() || null })
    .returning();

  res.status(201).json(row);
});

export default router;
