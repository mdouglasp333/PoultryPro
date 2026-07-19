import { Router, type IRouter } from "express";
import { eq, and, desc, count, inArray } from "drizzle-orm";
import { db, eggSalesTable, flocksTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { creditFundInTx } from "./transactions";

const router: IRouter = Router();

function generateReceiptNumber(date: string, seq: number): string {
  const d = date.replace(/-/g, "");
  return `RCP-${d}-${String(seq).padStart(4, "0")}`;
}

function resolvePayment(paymentStatus: string, amountPaidUgx: number, totalUgx: number, creditApplied = false) {
  if (paymentStatus === "paid") return { status: "paid", amount: creditApplied ? Math.max(0, amountPaidUgx) : totalUgx };
  if (paymentStatus === "credit") return { status: "credit", amount: 0 };
  if (paymentStatus === "overpaid") return { status: "overpaid", amount: Math.max(totalUgx + 1, amountPaidUgx) };
  return { status: "partial", amount: Math.min(Math.max(0, amountPaidUgx), totalUgx) };
}

// ── GET /egg-sales ────────────────────────────────────────────────────────────
router.get("/egg-sales", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  let filter;
  if (req.query.scope === "farm" && farmId) {
    const fls = await db.select({ id: flocksTable.id }).from(flocksTable).where(eq(flocksTable.farmId, farmId));
    if (fls.length === 0) { res.json([]); return; }
    filter = inArray(eggSalesTable.flockId, fls.map(f => f.id));
  } else if (req.query.flockId) {
    const id = parseInt(String(req.query.flockId));
    if (isNaN(id)) { res.status(400).json({ error: "Invalid flockId" }); return; }
    filter = eq(eggSalesTable.flockId, id);
  } else {
    const flockId = req.activeFlockId;
    if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
    filter = eq(eggSalesTable.flockId, flockId);
  }
  const sales = await db.select().from(eggSalesTable).where(filter).orderBy(desc(eggSalesTable.date), desc(eggSalesTable.id));
  res.json(sales);
});

// ── POST /egg-sales ───────────────────────────────────────────────────────────
router.post("/egg-sales", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const { buyerName, customerId, date, traysSold, eggsSold, pricePerTrayUgx, discountUgx, paymentStatus, amountPaidUgx, notes, creditApplied, isBrokenEggsSale } = req.body ?? {};

  if (
    typeof buyerName !== "string" || buyerName.trim().length === 0 ||
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof eggsSold !== "number" || eggsSold <= 0 ||
    typeof pricePerTrayUgx !== "number" || pricePerTrayUgx <= 0
  ) {
    res.status(400).json({ error: "Invalid data. Provide buyerName, date, eggsSold, pricePerTrayUgx." });
    return;
  }

  const resolvedTrays = traysSold ?? parseFloat((eggsSold / 30).toFixed(1));
  const discount = typeof discountUgx === "number" && discountUgx >= 0 ? Math.round(discountUgx) : 0;
  const grossTotal = Math.round((eggsSold / 30) * pricePerTrayUgx);
  const totalUgx = Math.max(0, grossTotal - discount);

  const rawStatus = typeof paymentStatus === "string" ? paymentStatus : "paid";
  const validStatus = ["paid", "partial", "credit", "overpaid"].includes(rawStatus) ? rawStatus : "paid";
  const { amount: resolvedAmountPaid } = resolvePayment(validStatus, amountPaidUgx ?? 0, totalUgx, creditApplied === true);

  const [{ seqVal }] = await db
    .select({ seqVal: count() })
    .from(eggSalesTable)
    .where(eq(eggSalesTable.flockId, flockId));

  const receiptNumber = generateReceiptNumber(date, Number(seqVal) + 1);

  const resolvedCustomerId = typeof customerId === "number" && customerId > 0 ? customerId : null;

  let row: typeof eggSalesTable.$inferSelect;
  try {
    row = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(eggSalesTable)
        .values({
          flockId,
          receiptNumber,
          buyerName: buyerName.trim(),
          customerId: resolvedCustomerId,
          date,
          traysSold: resolvedTrays,
          eggsSold,
          pricePerTrayUgx,
          discountUgx: discount,
          totalUgx,
          paymentStatus: validStatus,
          amountPaidUgx: resolvedAmountPaid,
          notes: notes ?? null,
          isBrokenEggsSale: isBrokenEggsSale === true,
        })
        .returning();

      if (resolvedAmountPaid > 0) {
        await creditFundInTx(tx, {
          fund: "cash_at_hand",
          amountUgx: resolvedAmountPaid,
          date,
          category: "Egg sale revenue",
          notes: `Receipt ${receiptNumber}`,
          referenceType: "egg_sale",
          referenceId: inserted.id,
        });
      }

      return inserted;
    });
  } catch (e) {
    console.error("[egg-sales] Atomic sale+credit failed:", e);
    res.status(500).json({ error: "Failed to record sale — transaction rolled back." });
    return;
  }

  res.status(201).json(row);
});

// ── PATCH /egg-sales/:id/payment ─────────────────────────────────────────────
router.patch("/egg-sales/:id/payment", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { paymentStatus, amountPaidUgx } = req.body ?? {};
  const validStatus = ["paid", "partial", "credit", "overpaid"].includes(paymentStatus) ? paymentStatus as string : null;
  if (!validStatus) { res.status(400).json({ error: "paymentStatus must be paid|partial|credit|overpaid" }); return; }

  const [existing] = await db
    .select()
    .from(eggSalesTable)
    .where(and(eq(eggSalesTable.id, id), eq(eggSalesTable.flockId, flockId)));

  if (!existing) { res.status(404).json({ error: "Sale not found" }); return; }

  const { amount } = resolvePayment(validStatus, amountPaidUgx ?? 0, existing.totalUgx);

  const [updated] = await db
    .update(eggSalesTable)
    .set({ paymentStatus: validStatus, amountPaidUgx: amount })
    .where(and(eq(eggSalesTable.id, id), eq(eggSalesTable.flockId, flockId)))
    .returning();

  res.json(updated);
});

// ── DELETE /egg-sales/:id ─────────────────────────────────────────────────────
// Deleting a receipt:
//  • Eggs from the sale are automatically restored to available stock (dynamic
//    calculation excludes this record from totals once deleted).
//  • If the customer had already paid any amount, that money is stored as a
//    standalone credit on the customer account so it is not lost.
router.delete("/egg-sales/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(eggSalesTable)
        .where(and(eq(eggSalesTable.id, id), eq(eggSalesTable.flockId, flockId)))
        .returning();

      if (!deleted) throw Object.assign(new Error("NOT_FOUND"), {});

      await tx.execute(sql`
        UPDATE balances b
        SET balance_ugx = balance_ugx - COALESCE(t.amount_ugx, 0),
            updated_at = NOW()
        FROM transactions t
        WHERE t.reference_type = 'egg_sale'
          AND t.reference_id = ${id}
          AND b.fund_source = t.source_or_destination
          AND b.farm_id = t.farm_id
      `);

      await tx.execute(sql`
        DELETE FROM transactions
        WHERE reference_type = 'egg_sale' AND reference_id = ${id}
      `);
    });
  } catch (err: any) {
    if (err.message === "NOT_FOUND") {
      res.status(404).json({ error: "Sale not found" }); return;
    }
    console.error("[egg-sales] DELETE failed:", err);
    res.status(500).json({ error: "Failed to delete sale." }); return;
  }

  res.json({ ok: true });
});

export default router;
