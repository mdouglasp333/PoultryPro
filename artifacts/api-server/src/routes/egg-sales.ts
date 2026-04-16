import { Router, type IRouter } from "express";
import { eq, and, desc, count } from "drizzle-orm";
import { db, eggSalesTable } from "@workspace/db";

const router: IRouter = Router();

function generateReceiptNumber(date: string, seq: number): string {
  const d = date.replace(/-/g, "");
  return `RCP-${d}-${String(seq).padStart(4, "0")}`;
}

// ── GET /egg-sales ────────────────────────────────────────────────────────────
router.get("/egg-sales", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const sales = await db
    .select()
    .from(eggSalesTable)
    .where(eq(eggSalesTable.flockId, flockId))
    .orderBy(desc(eggSalesTable.date), desc(eggSalesTable.id));

  res.json(sales);
});

// ── POST /egg-sales ───────────────────────────────────────────────────────────
router.post("/egg-sales", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const { buyerName, date, traysSold, eggsSold, pricePerTrayUgx, notes } = req.body ?? {};

  if (
    typeof buyerName !== "string" || buyerName.trim().length === 0 ||
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof eggsSold !== "number" || eggsSold <= 0 ||
    typeof pricePerTrayUgx !== "number" || pricePerTrayUgx <= 0
  ) {
    res.status(400).json({ error: "Invalid data. Provide buyerName, date, eggsSold, pricePerTrayUgx." });
    return;
  }

  const resolvedTrays = traysSold ?? Math.ceil(eggsSold / 30);
  const totalUgx = Math.round(resolvedTrays * pricePerTrayUgx);

  const [{ seqVal }] = await db
    .select({ seqVal: count() })
    .from(eggSalesTable)
    .where(eq(eggSalesTable.flockId, flockId));

  const receiptNumber = generateReceiptNumber(date, Number(seqVal) + 1);

  const [row] = await db
    .insert(eggSalesTable)
    .values({
      flockId,
      receiptNumber,
      buyerName: buyerName.trim(),
      date,
      traysSold: resolvedTrays,
      eggsSold,
      pricePerTrayUgx,
      totalUgx,
      notes: notes ?? null,
    })
    .returning();

  res.status(201).json(row);
});

// ── DELETE /egg-sales/:id ─────────────────────────────────────────────────────
router.delete("/egg-sales/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [deleted] = await db
    .delete(eggSalesTable)
    .where(and(eq(eggSalesTable.id, id), eq(eggSalesTable.flockId, flockId)))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Sale not found" }); return; }
  res.json({ ok: true });
});

export default router;
