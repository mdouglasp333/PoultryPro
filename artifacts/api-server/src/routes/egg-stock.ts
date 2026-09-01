import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, flocksTable, dailyRecordsTable, eggSalesTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/egg-stock", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const [flock] = await db
    .select({ id: flocksTable.id, name: flocksTable.name })
    .from(flocksTable)
    .where(and(
      eq(flocksTable.id, flockId),
      eq(flocksTable.farmId, farmId),
      eq(flocksTable.isActive, true),
    ))
    .limit(1);

  if (!flock) { res.status(404).json({ error: "Active flock not found" }); return; }

  const dailyByFlock = await db
    .select({
      flockId: dailyRecordsTable.flockId,
      collected: sql<number>`coalesce(sum(${dailyRecordsTable.eggsCollected}), 0)`,
      broken:    sql<number>`coalesce(sum(${dailyRecordsTable.brokenEggs}), 0)`,
    })
    .from(dailyRecordsTable)
    .where(eq(dailyRecordsTable.flockId, flockId))
    .groupBy(dailyRecordsTable.flockId);

  const regularByFlock = await db
    .select({
      flockId: eggSalesTable.flockId,
      sold: sql<number>`coalesce(sum(${eggSalesTable.eggsSold}), 0)`,
    })
    .from(eggSalesTable)
    .where(and(
      eq(eggSalesTable.flockId, flockId),
      sql`coalesce(${eggSalesTable.isBrokenEggsSale}, false) = false`
    ))
    .groupBy(eggSalesTable.flockId);

  const brokenByFlock = await db
    .select({
      flockId: eggSalesTable.flockId,
      sold: sql<number>`coalesce(sum(${eggSalesTable.eggsSold}), 0)`,
    })
    .from(eggSalesTable)
    .where(and(
      eq(eggSalesTable.flockId, flockId),
      sql`coalesce(${eggSalesTable.isBrokenEggsSale}, false) = true`
    ))
    .groupBy(eggSalesTable.flockId);

  const perFlock = [flock].map(f => {
    const daily   = dailyByFlock.find(r => r.flockId === f.id);
    const regular = regularByFlock.find(r => r.flockId === f.id);
    const broken  = brokenByFlock.find(r => r.flockId === f.id);
    const collected   = Number(daily?.collected ?? 0);
    const brokenEggs  = Number(daily?.broken ?? 0);
    const regularSold = Number(regular?.sold ?? 0);
    const brokenSold  = Number(broken?.sold ?? 0);
    return {
      flockId: f.id,
      flockName: f.name,
      collected,
      broken: brokenEggs,
      regularSold,
      brokenSold,
      regularAvailable: Math.max(0, collected - brokenEggs - regularSold),
      brokenAvailable:  Math.max(0, brokenEggs - brokenSold),
    };
  });

  const totalCollected = perFlock.reduce((s, f) => s + f.collected, 0);
  const totalBroken    = perFlock.reduce((s, f) => s + f.broken, 0);
  const totalRegSold   = perFlock.reduce((s, f) => s + f.regularSold, 0);
  const totalBrknSold  = perFlock.reduce((s, f) => s + f.brokenSold, 0);

  res.json({
    totalEggsCollected:   totalCollected,
    totalEggsBroken:      totalBroken,
    totalRegularEggsSold: totalRegSold,
    totalBrokenEggsSold:  totalBrknSold,
    regularAvailable:     Math.max(0, totalCollected - totalBroken - totalRegSold),
    brokenAvailable:      Math.max(0, totalBroken - totalBrknSold),
    perFlock,
  });
});

export default router;
