import { Router, type IRouter } from "express";
import { eq, and, desc, count } from "drizzle-orm";
import { db, birdSalesTable } from "@workspace/db";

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
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const sales = await db
    .select()
    .from(birdSalesTable)
    .where(eq(birdSalesTable.flockId, flockId))
    .orderBy(desc(birdSalesTable.date), desc(birdSalesTable.id));

  res.json(sales);
});

// ── POST /bird-sales ──────────────────────────────────────────────────────────
router.post("/bird-sales", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const { buyerName, customerId, date, birdsSold, pricePerBirdUgx, paymentStatus, amountPaidUgx, notes, creditApplied } = req.body ?? {};

  if (
    typeof buyerName !== "string" || buyerName.trim().length === 0 ||
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof birdsSold !== "number" || birdsSold <= 0 ||
    typeof pricePerBirdUgx !== "number" || pricePerBirdUgx <= 0
  ) {
    res.status(400).json({ error: "Invalid data. Provide buyerName, date, birdsSold, pricePerBirdUgx." });
    return;
  }

  const totalUgx = Math.round(birdsSold * pricePerBirdUgx);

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
router.delete("/bird-sales/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [deleted] = await db
    .delete(birdSalesTable)
    .where(and(eq(birdSalesTable.id, id), eq(birdSalesTable.flockId, flockId)))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Sale not found" }); return; }
  res.json({ ok: true });
});

export default router;
