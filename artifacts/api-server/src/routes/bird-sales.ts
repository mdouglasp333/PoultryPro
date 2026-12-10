import { Router, type IRouter } from "express";
import { eq, and, desc, count, inArray } from "drizzle-orm";
import { db, birdSalesTable, flocksTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { creditFundInTx } from "./transactions";
import { validateSaleChange } from "../lib/sale-change";

const router: IRouter = Router();

function generateReceiptNumber(date: string, seq: number): string {
  const d = date.replace(/-/g, "");
  return `BSR-${d}-${String(seq).padStart(4, "0")}`;
}

function resolvePayment(paymentStatus: string, amountPaidUgx: number, totalUgx: number, creditApplied = false) {
  if (creditApplied) {
    return { status: "paid", amount: Math.max(0, amountPaidUgx) };
  }
  if (paymentStatus === "paid") return { status: "paid", amount: totalUgx };
  if (paymentStatus === "credit") return { status: "credit", amount: 0 };
  if (paymentStatus === "overpaid") return { status: "overpaid", amount: Math.max(totalUgx + 1, amountPaidUgx) };
  return { status: "partial", amount: Math.min(Math.max(0, amountPaidUgx), totalUgx) };
}

// ── GET /bird-sales ───────────────────────────────────────────────────────────
router.get("/bird-sales", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  let filter;
  if (req.query.scope === "farm" && farmId) {
    const fls = await db.select({ id: flocksTable.id }).from(flocksTable).where(eq(flocksTable.farmId, farmId));
    if (fls.length === 0) { res.json([]); return; }
    filter = inArray(birdSalesTable.flockId, fls.map(f => f.id));
  } else {
    const flockId = req.activeFlockId;
    if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
    filter = eq(birdSalesTable.flockId, flockId);
  }
  const sales = await db.select().from(birdSalesTable).where(filter).orderBy(desc(birdSalesTable.date), desc(birdSalesTable.id));
  res.json(sales);
});

// ── POST /bird-sales ──────────────────────────────────────────────────────────
router.post("/bird-sales", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const farmId = req.user?.farmId;
  if (!flockId || !farmId) { res.status(400).json({ error: "No active flock" }); return; }

  const { buyerName, customerId, date, birdsSold, pricePerBirdUgx, discountUgx, paymentStatus, amountPaidUgx, cashTenderedUgx, changeGivenUgx, notes, creditApplied } = req.body ?? {};

  if (
    typeof buyerName !== "string" || buyerName.trim().length === 0 ||
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof birdsSold !== "number" || birdsSold <= 0 ||
    typeof pricePerBirdUgx !== "number" || pricePerBirdUgx <= 0
  ) {
    res.status(400).json({ error: "Invalid data. Provide buyerName, date, birdsSold, pricePerBirdUgx." });
    return;
  }

  const discount = typeof discountUgx === "number" && discountUgx >= 0 ? Math.round(discountUgx) : 0;
  const grossTotal = Math.round(birdsSold * pricePerBirdUgx);
  const totalUgx = Math.max(0, grossTotal - discount);

  const rawStatus = typeof paymentStatus === "string" ? paymentStatus : "paid";
  const validStatus = ["paid", "partial", "credit", "overpaid"].includes(rawStatus) ? rawStatus : "paid";
  const resolvedCustomerId = typeof customerId === "number" && customerId > 0 ? customerId : null;

  // Existing customer credit is only applied when the user explicitly selects it.
  const effectiveCreditApplied = creditApplied === true;
  if (effectiveCreditApplied && (!resolvedCustomerId || totalUgx <= 0)) {
    res.status(400).json({ error: "Apply Credit requires a customer and a positive invoice." }); return;
  }

  let cashAmount = amountPaidUgx ?? 0;
  let creditUsed = 0;
  if (effectiveCreditApplied && resolvedCustomerId) {
    const availableResult = await db.execute<{ net_balance: number }>(sql`
      SELECT
        COALESCE(SUM(CASE WHEN amount_paid_ugx > total_ugx THEN amount_paid_ugx - total_ugx ELSE 0 END), 0)
        + COALESCE((SELECT SUM(amount_ugx) FROM customer_credits WHERE customer_id = ${resolvedCustomerId} AND farm_id = ${farmId} AND flock_id = ${flockId}), 0)
        - COALESCE(SUM(CASE WHEN credit_applied = TRUE THEN GREATEST(total_ugx - amount_paid_ugx, 0) ELSE 0 END), 0)
        - COALESCE(SUM(CASE WHEN (credit_applied IS NULL OR credit_applied = FALSE)
          AND total_ugx > (amount_paid_ugx + COALESCE(written_off_ugx, 0))
          THEN total_ugx - amount_paid_ugx - COALESCE(written_off_ugx, 0) ELSE 0 END), 0)
        AS net_balance
      FROM (
        SELECT amount_paid_ugx, total_ugx, credit_applied, written_off_ugx FROM egg_sales WHERE customer_id = ${resolvedCustomerId} AND flock_id = ${flockId}
        UNION ALL
        SELECT amount_paid_ugx, total_ugx, credit_applied, written_off_ugx FROM bird_sales WHERE customer_id = ${resolvedCustomerId} AND flock_id = ${flockId}
      ) sales
    `);
    const availableCredit = Math.max(0, Number(availableResult.rows[0]?.net_balance ?? 0));
    if (availableCredit <= 0) {
      res.status(400).json({ error: "This customer has no available credit to apply." });
      return;
    }
    creditUsed = Math.min(availableCredit, totalUgx);
    const requiredCash = totalUgx - creditUsed;
    if (cashTenderedUgx === undefined && changeGivenUgx === undefined) {
      if (cashAmount !== requiredCash) {
        res.status(400).json({ error: `Cash after credit must be ${requiredCash} UGX.` }); return;
      }
    } else if (!Number.isSafeInteger(cashAmount) || cashAmount < requiredCash) {
      res.status(400).json({ error: `Retained cash must be at least ${requiredCash} UGX after credit.` }); return;
    }
  }

  const { status: resolvedStatus, amount: resolvedAmountPaid } = resolvePayment(
    validStatus,
    cashAmount,
    totalUgx,
    effectiveCreditApplied,
  );
  let cashChange: ReturnType<typeof validateSaleChange>;
  try {
    cashChange = validateSaleChange(cashTenderedUgx, changeGivenUgx, resolvedAmountPaid);
    if (cashChange && resolvedStatus !== "paid" && resolvedStatus !== "overpaid") throw new Error("Give change requires a settled sale.");
  } catch (e) {
    res.status(400).json({ error: (e as Error).message }); return;
  }

  const [{ seqVal }] = await db
    .select({ seqVal: count() })
    .from(birdSalesTable)
    .where(eq(birdSalesTable.flockId, flockId));

  const receiptNumber = generateReceiptNumber(date, Number(seqVal) + 1);

  let row: typeof birdSalesTable.$inferSelect;
  try {
    row = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(birdSalesTable)
        .values({
          flockId,
          receiptNumber,
          buyerName: buyerName.trim(),
          customerId: resolvedCustomerId,
          date,
          birdsSold,
          pricePerBirdUgx,
          discountUgx: discount,
          totalUgx,
          paymentStatus: effectiveCreditApplied && resolvedAmountPaid > totalUgx - creditUsed ? "overpaid" : resolvedStatus,
          amountPaidUgx: resolvedAmountPaid,
          creditUsedUgx: effectiveCreditApplied ? creditUsed : null,
          cashTenderedUgx: cashChange?.tendered ?? null,
          changeGivenUgx: cashChange?.change ?? null,
          notes: notes ?? null,
          creditApplied: effectiveCreditApplied,
        })
        .returning();

      if (resolvedAmountPaid > 0) {
        await creditFundInTx(tx, {
          farmId, flockId,
          fund: "cash_at_hand",
          amountUgx: resolvedAmountPaid,
          date,
          category: "Bird sale revenue",
          notes: `Receipt ${receiptNumber}`,
          referenceType: "bird_sale",
          referenceId: inserted.id,
        });
      }

      return inserted;
    });
  } catch (e) {
    console.error("[bird-sales] Atomic sale+credit failed:", e);
    res.status(500).json({ error: "Failed to record sale — transaction rolled back." });
    return;
  }

  res.status(201).json(row);
});

// ── PATCH /bird-sales/:id/payment ─────────────────────────────────────────────
router.patch("/bird-sales/:id/payment", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const farmId = req.user?.farmId;
  if (!flockId || !farmId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { paymentStatus, amountPaidUgx, cashTenderedUgx, changeGivenUgx } = req.body ?? {};
  const validStatus = ["paid", "partial", "credit", "overpaid"].includes(paymentStatus) ? paymentStatus as string : null;
  if (!validStatus) { res.status(400).json({ error: "paymentStatus must be paid|partial|credit|overpaid" }); return; }

  try {
    let updated: typeof birdSalesTable.$inferSelect | undefined;

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(birdSalesTable)
        .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)));

      if (!existing) throw Object.assign(new Error("NOT_FOUND"), {});

      const { amount: newAmount } = resolvePayment(validStatus, amountPaidUgx ?? 0, existing.totalUgx);
      const oldAmount = Math.round(existing.amountPaidUgx ?? 0);
      const delta = Math.round(newAmount) - oldAmount;
      const cashChange = validateSaleChange(cashTenderedUgx, changeGivenUgx, delta);
      if (cashChange && (!["paid", "overpaid"].includes(validStatus) || existing.creditApplied)) {
        throw new Error("Give change requires a cash payment that settles the sale.");
      }

      // Update the sale record
      const [row] = await tx
        .update(birdSalesTable)
        .set({
          paymentStatus: validStatus,
          amountPaidUgx: newAmount,
          cashTenderedUgx: cashChange
            ? (existing.cashTenderedUgx ?? oldAmount) + cashChange.tendered
            : existing.cashTenderedUgx == null ? null : existing.cashTenderedUgx + delta,
          changeGivenUgx: existing.changeGivenUgx == null && !cashChange
            ? null : (existing.changeGivenUgx ?? 0) + (cashChange?.change ?? 0),
        })
        .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)))
        .returning();
      updated = row;

      if (delta === 0) return;

      // Find existing linked transaction for this sale
      const txResult = await tx.execute(sql`
        SELECT id, amount_ugx FROM transactions
        WHERE reference_type = 'bird_sale' AND reference_id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
        LIMIT 1
      `);
      const txRows = (txResult as any).rows ?? (Array.isArray(txResult) ? txResult : []);
      const linkedTx = txRows[0];

      if (delta > 0) {
        // Customer paid more — credit the fund
        await tx.execute(sql`
          UPDATE balances
          SET balance_ugx = balance_ugx + ${delta}, updated_at = NOW()
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'cash_at_hand'
        `);
        if (linkedTx) {
          await tx.execute(sql`
            UPDATE transactions
            SET amount_ugx = amount_ugx + ${delta}
            WHERE id = ${linkedTx.id} AND farm_id = ${farmId} AND flock_id = ${flockId}
          `);
        } else {
          const saleDate = existing.date ?? new Date().toISOString().slice(0, 10);
          await tx.execute(sql`
            INSERT INTO transactions (farm_id, flock_id, date, type, source_or_destination, category, amount_ugx, notes, reference_type, reference_id)
            VALUES (
              ${farmId}, ${flockId},
              ${saleDate},
              'Income',
              'cash_at_hand',
              'Bird Sale',
              ${delta},
              ${existing.buyerName ? `Payment from ${existing.buyerName}` : 'Bird sale payment'},
              'bird_sale',
              ${id}
            )
          `);
        }
      } else {
        // Payment reduced — reverse the over-credited amount
        const reversal = Math.abs(delta);
        await tx.execute(sql`
          UPDATE balances
          SET balance_ugx = balance_ugx - ${reversal}, updated_at = NOW()
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'cash_at_hand'
        `);
        if (linkedTx) {
          const newTxAmount = Math.round(Number(linkedTx.amount_ugx)) - reversal;
          if (newTxAmount <= 0) {
            await tx.execute(sql`DELETE FROM transactions WHERE id = ${linkedTx.id} AND farm_id = ${farmId} AND flock_id = ${flockId}`);
          } else {
            await tx.execute(sql`UPDATE transactions SET amount_ugx = ${newTxAmount} WHERE id = ${linkedTx.id} AND farm_id = ${farmId} AND flock_id = ${flockId}`);
          }
        }
      }
    });

    res.json(updated);
  } catch (err: any) {
    if (err.message === "NOT_FOUND") { res.status(404).json({ error: "Sale not found" }); return; }
    if (err.message?.includes("change") || err.message?.includes("Cash tendered")) { res.status(400).json({ error: err.message }); return; }
    console.error("[bird-sales] PATCH payment failed:", err);
    res.status(500).json({ error: "Failed to update payment." });
  }
});

// ── DELETE /bird-sales/:id ────────────────────────────────────────────────────
// Deleting a receipt:
//  • Birds from the sale are automatically restored to the live bird count
//    (the summary subtracts total bird_sales; removing this record reduces that
//    subtraction, so the birds reappear in the current flock count).
//  • If the customer had already paid any amount, that money is stored as a
//    standalone credit on the customer account so it is not lost.
router.delete("/bird-sales/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const farmId = req.user?.farmId;
  if (!flockId || !farmId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(birdSalesTable)
        .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)))
        .returning();

      if (!deleted) throw Object.assign(new Error("NOT_FOUND"), {});

      await tx.execute(sql`
        UPDATE balances b
        SET balance_ugx = balance_ugx - COALESCE(t.amount_ugx, 0),
            updated_at = NOW()
        FROM transactions t
        WHERE t.reference_type = 'bird_sale'
          AND t.reference_id = ${id}
          AND b.fund_source = t.source_or_destination
          AND b.farm_id = t.farm_id
           AND b.flock_id = t.flock_id
           AND t.farm_id = ${farmId} AND t.flock_id = ${flockId}
      `);

      await tx.execute(sql`
        DELETE FROM transactions
        WHERE reference_type = 'bird_sale' AND reference_id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);
    });
  } catch (err: any) {
    if (err.message === "NOT_FOUND") {
      res.status(404).json({ error: "Sale not found" }); return;
    }
    console.error("[bird-sales] DELETE failed:", err);
    res.status(500).json({ error: "Failed to delete sale." }); return;
  }

  res.json({ ok: true });
});


// ── POST /bird-sales/:id/write-off ──────────────────────────────────────────
// Write off the remaining unpaid amount on a single sale. Does NOT change
// amount_paid_ugx (cash collected stays accurate). Sets written_off_ugx.
router.post("/bird-sales/:id/write-off", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const reason = String(req.body?.reason ?? req.body?.note ?? "").trim() || "Debt written off";
  const today = new Date().toISOString().slice(0, 10);
  const writeOffTag = ` [Written off ${today}: ${reason}]`;

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(birdSalesTable)
        .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)));
      if (!existing) throw Object.assign(new Error("Sale not found"), { status: 404 });
      if (existing.creditApplied) {
        throw Object.assign(new Error("Cannot write off a sale that used customer credit"), { status: 400 });
      }

      const paid = Math.round(Number(existing.amountPaidUgx ?? 0));
      const already = Math.round(Number((existing as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
      const total = Math.round(Number(existing.totalUgx));
      const due = total - paid - already;
      if (due <= 0) {
        throw Object.assign(new Error("This sale has no outstanding balance to write off"), { status: 400 });
      }

      const newWritten = already + due;
      const newNotes = ((existing.notes ?? "") + writeOffTag).trim().slice(0, 2000);

      await tx.update(birdSalesTable)
        .set({
          writtenOffUgx: newWritten,
          writeOffReason: reason,
          paymentStatus: "written_off",
          notes: newNotes,
        })
        .where(eq(birdSalesTable.id, id));
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 400 || status === 404) {
      res.status(status).json({ error: (err as Error).message }); return;
    }
    req.log.error({ err }, "bird sale write-off failed");
    res.status(500).json({ error: "Could not write off sale." }); return;
  }

  res.json({ ok: true });
});

// ── POST /bird-sales/:id/reverse-write-off ──────────────────────────────────
// Undo a write-off on a single sale. Restores outstanding debt; cash unchanged.
router.post("/bird-sales/:id/reverse-write-off", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(birdSalesTable)
        .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)));
      if (!existing) throw Object.assign(new Error("Sale not found"), { status: 404 });

      const written = Math.round(Number((existing as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
      if (written <= 0 && existing.paymentStatus !== "written_off") {
        throw Object.assign(new Error("This sale has no write-off to reverse"), { status: 400 });
      }

      const paid = Math.round(Number(existing.amountPaidUgx ?? 0));
      const total = Math.round(Number(existing.totalUgx));
      let status: string;
      if (paid <= 0) status = "credit";
      else if (paid >= total) status = "paid";
      else status = "partial";

      const notes = (existing.notes ?? "").replace(/\s*\[Written off [^\]]*\]/g, "").trim() || null;

      await tx.update(birdSalesTable)
        .set({
          writtenOffUgx: 0,
          writeOffReason: null,
          paymentStatus: status,
          notes,
        })
        .where(eq(birdSalesTable.id, id));
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 400 || status === 404) {
      res.status(status).json({ error: (err as Error).message }); return;
    }
    req.log.error({ err }, "bird sale reverse write-off failed");
    res.status(500).json({ error: "Could not reverse write-off." }); return;
  }

  res.json({ ok: true });
});

export default router;
