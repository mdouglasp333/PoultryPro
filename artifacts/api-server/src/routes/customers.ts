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
      COALESCE(SUM(GREATEST(amount_paid_ugx + CASE WHEN credit_applied THEN COALESCE(credit_used_ugx, GREATEST(total_ugx - amount_paid_ugx, 0)) ELSE 0 END - total_ugx, 0)), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits WHERE customer_id = ${customerId} AND farm_id = ${farmId} AND flock_id = ${flockId}), 0)
        AS credit,
      COALESCE(SUM(CASE WHEN (credit_applied IS NULL OR credit_applied = FALSE)
        AND total_ugx > (amount_paid_ugx + COALESCE(written_off_ugx, 0))
        THEN total_ugx - amount_paid_ugx - COALESCE(written_off_ugx, 0) ELSE 0 END), 0) AS outstanding,
      COALESCE(SUM(CASE WHEN credit_applied = TRUE THEN COALESCE(credit_used_ugx, GREATEST(total_ugx - amount_paid_ugx, 0)) ELSE 0 END), 0) AS credit_used,
      COALESCE(SUM(COALESCE(written_off_ugx, 0)), 0) AS written_off
    FROM (
       SELECT amount_paid_ugx, total_ugx, credit_applied, credit_used_ugx, written_off_ugx FROM egg_sales  WHERE customer_id = ${customerId} AND flock_id = ${flockId}
      UNION ALL
       SELECT amount_paid_ugx, total_ugx, credit_applied, credit_used_ugx, written_off_ugx FROM bird_sales WHERE customer_id = ${customerId} AND flock_id = ${flockId}
    ) sales
  `);
  const balance = balanceResult.rows[0];

  const credit = Number(balance?.credit ?? 0);
  const creditUsed = Number(balance?.credit_used ?? 0);
  const outstanding = Number(balance?.outstanding ?? 0);
  const writtenOff = Number((balance as any)?.written_off ?? 0);
  const netBalance = credit - creditUsed - outstanding;

  res.json({ customerId, name: customer.name, phone: customer.phone, credit, creditUsed, outstanding, writtenOff, netBalance });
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
      COALESCE(SUM(GREATEST(s.amount_paid_ugx + CASE WHEN s.credit_applied THEN COALESCE(s.credit_used_ugx, GREATEST(s.total_ugx - s.amount_paid_ugx, 0)) ELSE 0 END - s.total_ugx, 0)), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits cc WHERE cc.customer_id = c.id AND cc.farm_id = ${farmId} AND cc.flock_id = ${flockId}), 0)
        AS credit,
      COALESCE(SUM(CASE WHEN (s.credit_applied IS NULL OR s.credit_applied = FALSE)
        AND s.total_ugx > (s.amount_paid_ugx + COALESCE(s.written_off_ugx, 0))
        THEN s.total_ugx - s.amount_paid_ugx - COALESCE(s.written_off_ugx, 0) ELSE 0 END), 0) AS outstanding,
      COALESCE(SUM(CASE WHEN s.credit_applied = TRUE THEN COALESCE(s.credit_used_ugx, GREATEST(s.total_ugx - s.amount_paid_ugx, 0)) ELSE 0 END), 0) AS credit_used,
      COALESCE(SUM(s.amount_paid_ugx - s.total_ugx), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits cc WHERE cc.customer_id = c.id AND cc.farm_id = ${farmId} AND cc.flock_id = ${flockId}), 0)
        AS net_balance
    FROM customers c
    LEFT JOIN (
       SELECT customer_id, amount_paid_ugx, total_ugx, credit_applied, credit_used_ugx, written_off_ugx FROM egg_sales  WHERE customer_id IS NOT NULL AND flock_id = ${flockId}
      UNION ALL
       SELECT customer_id, amount_paid_ugx, total_ugx, credit_applied, credit_used_ugx, written_off_ugx FROM bird_sales WHERE customer_id IS NOT NULL AND flock_id = ${flockId}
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

  const amount = req.body?.amount;
  const note   = String(req.body?.note ?? "").trim() || "Change returned to customer";
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    res.status(400).json({ error: "amount must be a positive whole UGX number" }); return;
  }

  // Confirm customer belongs to this farm
  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));
  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }

  const today = new Date().toISOString().slice(0, 10);

  // Lock this customer before rechecking the balance so two simultaneous
  // payouts cannot both spend the same credit.
  // We capture the customer_credits row ID and store it on the transaction
  // as reference_type='customer_refund' so that deleting the transaction
  // row can also reverse the credit entry.
  let remaining = 0;
  try {
    await db.transaction(async (tx) => {
      const locked = await tx.execute(sql`SELECT id FROM customers WHERE id = ${customerId} AND farm_id = ${farmId} FOR UPDATE`);
      if (!locked.rows.length) throw Object.assign(new Error("Customer not found"), { status: 404 });

      const balResult = await tx.execute<{ credit: number; outstanding: number; credit_used: number }>(sql`
        SELECT
          COALESCE(SUM(GREATEST(amount_paid_ugx + CASE WHEN credit_applied THEN COALESCE(credit_used_ugx, GREATEST(total_ugx - amount_paid_ugx, 0)) ELSE 0 END - total_ugx, 0)), 0)
            + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits WHERE customer_id = ${customerId} AND farm_id = ${farmId} AND flock_id = ${flockId}), 0) AS credit,
          COALESCE(SUM(CASE WHEN (credit_applied IS NULL OR credit_applied = FALSE)
        AND total_ugx > (amount_paid_ugx + COALESCE(written_off_ugx, 0))
        THEN total_ugx - amount_paid_ugx - COALESCE(written_off_ugx, 0) ELSE 0 END), 0) AS outstanding,
          COALESCE(SUM(CASE WHEN credit_applied = TRUE THEN COALESCE(credit_used_ugx, GREATEST(total_ugx - amount_paid_ugx, 0)) ELSE 0 END), 0) AS credit_used
        FROM (
          SELECT amount_paid_ugx, total_ugx, credit_applied, credit_used_ugx FROM egg_sales WHERE customer_id = ${customerId} AND flock_id = ${flockId}
          UNION ALL
          SELECT amount_paid_ugx, total_ugx, credit_applied, credit_used_ugx FROM bird_sales WHERE customer_id = ${customerId} AND flock_id = ${flockId}
        ) sales
      `);
      const bal = balResult.rows[0];
      const available = Number(bal?.credit ?? 0) - Number(bal?.credit_used ?? 0) - Number(bal?.outstanding ?? 0);
      if (amount > available) {
        throw Object.assign(new Error(`Cannot return ${amount} — available credit is only ${available}`), { status: 400 });
      }
      remaining = Math.round(available - amount);

      const [creditRow] = await tx.insert(customerCreditsTable)
        .values({ customerId, farmId, flockId, amountUgx: -amount, note })
        .returning({ id: customerCreditsTable.id });

      const { balanceBefore } = await debitFundInTx(tx, {
        farmId, flockId,
        fund: "cash_at_hand",
        amountUgx: amount,
        date: today,
        category: "Customer refund",
        notes: `Change to ${customer.name} — ${note}`,
        referenceType: "customer_refund",
        referenceId: creditRow.id,
      });
      if (balanceBefore < amount) {
        throw Object.assign(new Error(`Cash at Hand has only ${balanceBefore} UGX available for this payout`), { status: 400 });
      }
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 400 || status === 404) {
      res.status(status).json({ error: (err as Error).message }); return;
    }
    req.log.error({ err }, "Customer credit payout failed");
    res.status(500).json({ error: "Could not pay out customer credit." }); return;
  }

  res.json({ ok: true, refunded: amount, remaining });
});

// ── POST /customers/:id/write-off ─────────────────────────────────────────────
// Forgive outstanding customer debt on egg + bird sales for the active flock.
// Does NOT credit any cash/bank fund and does not change inventory or sale totals —
// only closes the unpaid portion so balances/outstanding go to zero (or the partial amount).
router.post("/customers/:id/write-off", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const customerId = Number(req.params.id);
  if (!Number.isFinite(customerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const rawAmount = req.body?.amount;
  const note = String(req.body?.note ?? "").trim() || "Debt written off";
  // amount optional: if omitted or null, write off the full outstanding balance
  const partialAmount =
    rawAmount === undefined || rawAmount === null
      ? null
      : Number(rawAmount);
  if (partialAmount !== null && (!Number.isSafeInteger(partialAmount) || partialAmount <= 0)) {
    res.status(400).json({ error: "amount must be a positive whole UGX number when provided" }); return;
  }

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));
  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }

  const today = new Date().toISOString().slice(0, 10);
  const writeOffTag = ` [Written off ${today}: ${note}]`;

  let writtenOff = 0;
  let remaining = 0;
  let eggSalesUpdated = 0;
  let birdSalesUpdated = 0;

  try {
    await db.transaction(async (tx) => {
      const locked = await tx.execute(sql`SELECT id FROM customers WHERE id = ${customerId} AND farm_id = ${farmId} FOR UPDATE`);
      if (!locked.rows.length) throw Object.assign(new Error("Customer not found"), { status: 404 });

      // Outstanding rows only: unpaid (or partially paid) sales that did not use applied credit
      const eggRows = await tx
        .select()
        .from(eggSalesTable)
        .where(and(
          eq(eggSalesTable.customerId, customerId),
          eq(eggSalesTable.flockId, flockId),
        ));
      const birdRows = await tx
        .select()
        .from(birdSalesTable)
        .where(and(
          eq(birdSalesTable.customerId, customerId),
          eq(birdSalesTable.flockId, flockId),
        ));

      type Outstanding = { kind: "egg" | "bird"; id: number; total: number; paid: number; alreadyWritten: number; notes: string | null; creditApplied: boolean };
      const outstanding: Outstanding[] = [];
      for (const r of eggRows) {
        if (r.creditApplied) continue;
        const paid = Number(r.amountPaidUgx ?? 0);
        const already = Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0);
        const due = Math.round(Number(r.totalUgx) - paid - already);
        if (due > 0) outstanding.push({ kind: "egg", id: r.id, total: Number(r.totalUgx), paid, alreadyWritten: already, notes: r.notes, creditApplied: !!r.creditApplied });
      }
      for (const r of birdRows) {
        if (r.creditApplied) continue;
        const paid = Number(r.amountPaidUgx ?? 0);
        const already = Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0);
        const due = Math.round(Number(r.totalUgx) - paid - already);
        if (due > 0) outstanding.push({ kind: "bird", id: r.id, total: Number(r.totalUgx), paid, alreadyWritten: already, notes: r.notes, creditApplied: !!r.creditApplied });
      }

      // Oldest first so partial write-offs settle earlier invoices first
      outstanding.sort((a, b) => a.id - b.id);

      const totalOutstanding = outstanding.reduce((s, r) => s + Math.round(r.total - r.paid - r.alreadyWritten), 0);
      if (totalOutstanding <= 0) {
        throw Object.assign(new Error("This customer has no outstanding debt to write off"), { status: 400 });
      }

      let toWrite = partialAmount === null ? totalOutstanding : Math.min(partialAmount, totalOutstanding);
      writtenOff = 0;

      for (const row of outstanding) {
        if (toWrite <= 0) break;
        const due = Math.round(row.total - row.paid - row.alreadyWritten);
        if (due <= 0) continue;
        const apply = Math.min(due, toWrite);
        const newWritten = Math.round(row.alreadyWritten + apply);
        const fullySettled = Math.round(row.paid + newWritten) >= row.total;
        const newNotes = ((row.notes ?? "") + writeOffTag).trim().slice(0, 2000);
        // amountPaidUgx is intentionally left unchanged — write-off is not cash collected.

        if (row.kind === "egg") {
          await tx.update(eggSalesTable)
            .set({
              writtenOffUgx: newWritten,
              writeOffReason: note,
              paymentStatus: fullySettled ? "written_off" : (row.paid > 0 ? "partial" : "credit"),
              notes: newNotes,
            })
            .where(eq(eggSalesTable.id, row.id));
          eggSalesUpdated += 1;
        } else {
          await tx.update(birdSalesTable)
            .set({
              writtenOffUgx: newWritten,
              writeOffReason: note,
              paymentStatus: fullySettled ? "written_off" : (row.paid > 0 ? "partial" : "credit"),
              notes: newNotes,
            })
            .where(eq(birdSalesTable.id, row.id));
          birdSalesUpdated += 1;
        }

        toWrite -= apply;
        writtenOff += apply;
      }

      remaining = Math.round(totalOutstanding - writtenOff);
      // Intentionally no debitFundInTx / creditFundInTx — write-off must not move cash or other fund balances.
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 400 || status === 404) {
      res.status(status).json({ error: (err as Error).message }); return;
    }
    req.log.error({ err }, "Customer debt write-off failed");
    res.status(500).json({ error: "Could not write off customer debt." }); return;
  }

  res.json({
    ok: true,
    writtenOff,
    remaining,
    eggSalesUpdated,
    birdSalesUpdated,
  });
});


// ── POST /customers/:id/reverse-write-off ─────────────────────────────────────
// Undo prior write-offs on this customer's egg + bird sales for the active flock.
// Restores outstanding debt. Does not touch cash or fund ledgers.
router.post("/customers/:id/reverse-write-off", async (req, res): Promise<void> => {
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

  let reversed = 0;
  let eggSalesUpdated = 0;
  let birdSalesUpdated = 0;

  try {
    await db.transaction(async (tx) => {
      const locked = await tx.execute(sql`SELECT id FROM customers WHERE id = ${customerId} AND farm_id = ${farmId} FOR UPDATE`);
      if (!locked.rows.length) throw Object.assign(new Error("Customer not found"), { status: 404 });

      const eggRows = await tx
        .select()
        .from(eggSalesTable)
        .where(and(
          eq(eggSalesTable.customerId, customerId),
          eq(eggSalesTable.flockId, flockId),
        ));
      const birdRows = await tx
        .select()
        .from(birdSalesTable)
        .where(and(
          eq(birdSalesTable.customerId, customerId),
          eq(birdSalesTable.flockId, flockId),
        ));

      const stripWriteOffNotes = (notes: string | null) =>
        (notes ?? "").replace(/\s*\[Written off [^\]]*\]/g, "").trim() || null;

      for (const r of eggRows) {
        const w = Math.round(Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
        if (w <= 0 && r.paymentStatus !== "written_off") continue;
        const paid = Math.round(Number(r.amountPaidUgx ?? 0));
        const total = Math.round(Number(r.totalUgx));
        let status: string;
        if (paid <= 0) status = "credit";
        else if (paid >= total) status = "paid";
        else status = "partial";
        reversed += w;
        await tx.update(eggSalesTable)
          .set({
            writtenOffUgx: 0,
            writeOffReason: null,
            paymentStatus: status,
            notes: stripWriteOffNotes(r.notes),
          })
          .where(eq(eggSalesTable.id, r.id));
        eggSalesUpdated += 1;
      }
      for (const r of birdRows) {
        const w = Math.round(Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
        if (w <= 0 && r.paymentStatus !== "written_off") continue;
        const paid = Math.round(Number(r.amountPaidUgx ?? 0));
        const total = Math.round(Number(r.totalUgx));
        let status: string;
        if (paid <= 0) status = "credit";
        else if (paid >= total) status = "paid";
        else status = "partial";
        reversed += w;
        await tx.update(birdSalesTable)
          .set({
            writtenOffUgx: 0,
            writeOffReason: null,
            paymentStatus: status,
            notes: stripWriteOffNotes(r.notes),
          })
          .where(eq(birdSalesTable.id, r.id));
        birdSalesUpdated += 1;
      }

      if (reversed <= 0 && eggSalesUpdated === 0 && birdSalesUpdated === 0) {
        throw Object.assign(new Error("This customer has no write-off to reverse"), { status: 400 });
      }
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 400 || status === 404) {
      res.status(status).json({ error: (err as Error).message }); return;
    }
    req.log.error({ err }, "Customer write-off reverse failed");
    res.status(500).json({ error: "Could not reverse write-off." }); return;
  }

  res.json({ ok: true, reversed, eggSalesUpdated, birdSalesUpdated });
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
