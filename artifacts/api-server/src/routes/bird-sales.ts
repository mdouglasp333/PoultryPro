import { Router, type IRouter } from "express";
import { eq, and, desc, count, inArray } from "drizzle-orm";
import { db, birdSalesTable, customerCreditsTable, flocksTable } from "@workspace/db";

const router: IRouter = Router();

function generateReceiptNumber(date: string, seq: number): string {
  const d = date.replace(/-/g, "");
  return `BSR-${d}-${String(seq).padStart(4, "0")}`;
}

function resolvePayment(paymentStatus: string, amountPaidUgx: number, totalUgx: number, creditApplied = false) {
  if (paymentStatus === "paid") return { status: "paid", amount: creditApplied ? Math.max(0, amountPaidUgx) : totalUgx };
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
  } else if (req.query.flockId) {
    const id = parseInt(String(req.query.flockId));
    if (isNaN(id)) { res.status(400).json({ error: "Invalid flockId" }); return; }
    filter = eq(birdSalesTable.flockId, id);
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
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const { buyerName, customerId, date, birdsSold, pricePerBirdUgx, discountUgx, paymentStatus, amountPaidUgx, notes, creditApplied } = req.body ?? {};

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
  const { amount: resolvedAmountPaid } = resolvePayment(validStatus, amountPaidUgx ?? 0, totalUgx, creditApplied === true);

  const [{ seqVal }] = await db
    .select({ seqVal: count() })
    .from(birdSalesTable)
    .where(eq(birdSalesTable.flockId, flockId));

  const receiptNumber = generateReceiptNumber(date, Number(seqVal) + 1);

  const resolvedCustomerId = typeof customerId === "number" && customerId > 0 ? customerId : null;

  const [row] = await db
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
      paymentStatus: validStatus,
      amountPaidUgx: resolvedAmountPaid,
      notes: notes ?? null,
    })
    .returning();

  res.status(201).json(row);
});

// ── PATCH /bird-sales/:id/payment ─────────────────────────────────────────────
router.patch("/bird-sales/:id/payment", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { paymentStatus, amountPaidUgx } = req.body ?? {};
  const validStatus = ["paid", "partial", "credit", "overpaid"].includes(paymentStatus) ? paymentStatus as string : null;
  if (!validStatus) { res.status(400).json({ error: "paymentStatus must be paid|partial|credit|overpaid" }); return; }

  const [existing] = await db
    .select()
    .from(birdSalesTable)
    .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)));

  if (!existing) { res.status(404).json({ error: "Sale not found" }); return; }

  const { amount } = resolvePayment(validStatus, amountPaidUgx ?? 0, existing.totalUgx);

  const [updated] = await db
    .update(birdSalesTable)
    .set({ paymentStatus: validStatus, amountPaidUgx: amount })
    .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)))
    .returning();

  res.json(updated);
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
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const farmId = req.user?.farmId;

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [deleted] = await db
    .delete(birdSalesTable)
    .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Sale not found" }); return; }

  // If the customer had paid any amount, save it as a credit so it is not lost
  if (deleted.customerId && farmId && (deleted.amountPaidUgx ?? 0) > 0) {
    await db.insert(customerCreditsTable).values({
      customerId: deleted.customerId,
      farmId,
      amountUgx: deleted.amountPaidUgx,
      note: `Credit from deleted bird sale receipt ${deleted.receiptNumber}`,
    });
  }

  res.json({ ok: true, creditCreated: !!(deleted.customerId && (deleted.amountPaidUgx ?? 0) > 0) });
});

export default router;
