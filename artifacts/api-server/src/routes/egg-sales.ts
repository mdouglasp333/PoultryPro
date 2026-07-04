import { Router, type IRouter } from "express";
import { eq, and, desc, count, inArray } from "drizzle-orm";
import { db, eggSalesTable, customerCreditsTable, flocksTable } from "@workspace/db";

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

  const [row] = await db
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
  const farmId = req.user?.farmId;

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [deleted] = await db
    .delete(eggSalesTable)
    .where(and(eq(eggSalesTable.id, id), eq(eggSalesTable.flockId, flockId)))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Sale not found" }); return; }

  // If the customer had paid any amount, save it as a credit so it is not lost
  if (deleted.customerId && farmId && (deleted.amountPaidUgx ?? 0) > 0) {
    await db.insert(customerCreditsTable).values({
      customerId: deleted.customerId,
      farmId,
      amountUgx: deleted.amountPaidUgx,
      note: `Credit from deleted egg sale receipt ${deleted.receiptNumber}`,
    });
  }

  res.json({ ok: true, creditCreated: !!(deleted.customerId && (deleted.amountPaidUgx ?? 0) > 0) });
});

export default router;
