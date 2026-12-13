import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, broilerSalesTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/broiler-sales", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const sales = await db
    .select()
    .from(broilerSalesTable)
    .where(eq(broilerSalesTable.flockId, flockId))
    .orderBy(broilerSalesTable.date);

  res.json(sales);
});

router.post("/broiler-sales", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const { date, birdsQty, avgWeightKg, pricePerKgUgx, notes, buyerName } = req.body ?? {};

  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof birdsQty !== "number" || birdsQty <= 0 ||
    typeof avgWeightKg !== "number" || avgWeightKg <= 0 ||
    typeof pricePerKgUgx !== "number" || pricePerKgUgx <= 0
  ) {
    res.status(400).json({ error: "Invalid sale data. Provide date, birdsQty, avgWeightKg, pricePerKgUgx." });
    return;
  }

  const totalRevenueUgx = Math.round(birdsQty * avgWeightKg * pricePerKgUgx);
  const name =
    typeof buyerName === "string" && buyerName.trim()
      ? buyerName.trim()
      : null;

  const [row] = await db
    .insert(broilerSalesTable)
    .values({
      flockId,
      date,
      buyerName: name,
      birdsQty,
      avgWeightKg,
      pricePerKgUgx,
      totalRevenueUgx,
      notes: notes ?? null,
    })
    .returning();

  res.status(201).json(row);
});

router.delete("/broiler-sales/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [deleted] = await db
    .delete(broilerSalesTable)
    .where(and(eq(broilerSalesTable.id, id), eq(broilerSalesTable.flockId, flockId)))
    .returning();

  if (!deleted) { res.status(404).json({ error: "Sale not found" }); return; }
  res.json({ ok: true });
});

export default router;
