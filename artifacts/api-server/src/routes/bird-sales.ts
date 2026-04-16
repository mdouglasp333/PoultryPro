import { Router, type IRouter } from "express";
import { eq, and, desc, count } from "drizzle-orm";
import { db, birdSalesTable } from "@workspace/db";

const router: IRouter = Router();

function generateReceiptNumber(date: string, seq: number): string {
  const d = date.replace(/-/g, "");
  return `BSR-${d}-${String(seq).padStart(4, "0")}`;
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

  const { buyerName, date, birdsSold, pricePerBirdUgx, notes } = req.body ?? {};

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

  const [{ seqVal }] = await db
    .select({ seqVal: count() })
    .from(birdSalesTable)
    .where(eq(birdSalesTable.flockId, flockId));

  const receiptNumber = generateReceiptNumber(date, Number(seqVal) + 1);

  const [row] = await db
    .insert(birdSalesTable)
    .values({
      flockId,
      receiptNumber,
      buyerName: buyerName.trim(),
      date,
      birdsSold,
      pricePerBirdUgx,
      totalUgx,
      notes: notes ?? null,
    })
    .returning();

  res.status(201).json(row);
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
