import { Router, type IRouter } from "express";
import { and, asc, eq } from "drizzle-orm";
import { db, broilerDailyRecordsTable, flocksTable, feedIngredientsTable } from "@workspace/db";

const router: IRouter = Router();

// ── Helper: compute feed cost from current ingredient prices ─────────────────
async function computeFeedCost(flockId: number, feedKg: number): Promise<number> {
  if (!feedKg) return 0;
  const ingredients = await db
    .select({ pricePerKgUgx: feedIngredientsTable.pricePerKgUgx })
    .from(feedIngredientsTable)
    .where(eq(feedIngredientsTable.flockId, flockId));
  if (!ingredients.length) return 0;
  const totalPricePerKg = ingredients.reduce((s, i) => s + (i.pricePerKgUgx ?? 0), 0);
  const avgPricePerKg = totalPricePerKg / ingredients.length;
  return feedKg * avgPricePerKg;
}

// ── GET /broiler-records ──────────────────────────────────────────────────────
router.get("/broiler-records", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const rows = await db
    .select()
    .from(broilerDailyRecordsTable)
    .where(eq(broilerDailyRecordsTable.flockId, flockId))
    .orderBy(asc(broilerDailyRecordsTable.date));

  res.json(rows);
});

// ── POST /broiler-records ─────────────────────────────────────────────────────
// Upsert: if a record exists for that date, update it; otherwise insert.
router.post("/broiler-records", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const { date, birdsAlive, deadBirdsToday = 0, feedConsumedKg = 0, avgLiveWeightG, notes } =
    req.body as {
      date: string;
      birdsAlive: number;
      deadBirdsToday?: number;
      feedConsumedKg?: number;
      avgLiveWeightG?: number;
      notes?: string;
    };

  if (!date || birdsAlive == null) {
    res.status(400).json({ error: "date and birdsAlive are required" });
    return;
  }

  const feedCostUgx = await computeFeedCost(flockId, feedConsumedKg);

  const existing = await db
    .select()
    .from(broilerDailyRecordsTable)
    .where(and(eq(broilerDailyRecordsTable.flockId, flockId), eq(broilerDailyRecordsTable.date, date)))
    .limit(1);

  let row;
  if (existing.length > 0) {
    [row] = await db
      .update(broilerDailyRecordsTable)
      .set({ birdsAlive, deadBirdsToday, feedConsumedKg, feedCostUgx, avgLiveWeightG: avgLiveWeightG ?? null, notes: notes ?? null })
      .where(eq(broilerDailyRecordsTable.id, existing[0].id))
      .returning();
  } else {
    [row] = await db
      .insert(broilerDailyRecordsTable)
      .values({ flockId, date, birdsAlive, deadBirdsToday, feedConsumedKg, feedCostUgx, avgLiveWeightG: avgLiveWeightG ?? null, notes: notes ?? null })
      .returning();
  }

  res.json(row);
});

// ── PUT /broiler-records/:id ──────────────────────────────────────────────────
router.put("/broiler-records/:id", async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const { date, birdsAlive, deadBirdsToday = 0, feedConsumedKg = 0, avgLiveWeightG, notes } =
    req.body as {
      date: string;
      birdsAlive: number;
      deadBirdsToday?: number;
      feedConsumedKg?: number;
      avgLiveWeightG?: number;
      notes?: string;
    };

  const feedCostUgx = await computeFeedCost(flockId, feedConsumedKg);

  const [row] = await db
    .update(broilerDailyRecordsTable)
    .set({ date, birdsAlive, deadBirdsToday, feedConsumedKg, feedCostUgx, avgLiveWeightG: avgLiveWeightG ?? null, notes: notes ?? null })
    .where(and(eq(broilerDailyRecordsTable.id, id), eq(broilerDailyRecordsTable.flockId, flockId)))
    .returning();

  if (!row) { res.status(404).json({ error: "Record not found" }); return; }
  res.json(row);
});

// ── DELETE /broiler-records/:id ───────────────────────────────────────────────
router.delete("/broiler-records/:id", async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  await db
    .delete(broilerDailyRecordsTable)
    .where(and(eq(broilerDailyRecordsTable.id, id), eq(broilerDailyRecordsTable.flockId, flockId)));

  res.json({ ok: true });
});

export default router;
