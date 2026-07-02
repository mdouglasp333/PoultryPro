import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, flocksTable, dailyRecordsTable, eggSalesTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/egg-stock", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const flocks = await db
    .select({ id: flocksTable.id })
    .from(flocksTable)
    .where(eq(flocksTable.farmId, farmId));

  if (flocks.length === 0) {
    res.json({ totalEggsCollected: 0, totalEggsBroken: 0, totalRegularEggsSold: 0, totalBrokenEggsSold: 0, regularAvailable: 0, brokenAvailable: 0 });
    return;
  }

  const flockIds = flocks.map(f => f.id);

  const [records] = await db
    .select({
      totalCollected: sql<number>`coalesce(sum(${dailyRecordsTable.eggsCollected}), 0)`,
      totalBroken:    sql<number>`coalesce(sum(${dailyRecordsTable.brokenEggs}), 0)`,
    })
    .from(dailyRecordsTable)
    .where(sql`${dailyRecordsTable.flockId} = ANY(${sql.raw(`ARRAY[${flockIds.join(",")}]::int[]`)})`);

  const [regularSales] = await db
    .select({ total: sql<number>`coalesce(sum(${eggSalesTable.eggsSold}), 0)` })
    .from(eggSalesTable)
    .where(
      and(
        sql`${eggSalesTable.flockId} = ANY(${sql.raw(`ARRAY[${flockIds.join(",")}]::int[]`)})`,
        eq(eggSalesTable.isBrokenEggsSale, false)
      )
    );

  const [brokenSales] = await db
    .select({ total: sql<number>`coalesce(sum(${eggSalesTable.eggsSold}), 0)` })
    .from(eggSalesTable)
    .where(
      and(
        sql`${eggSalesTable.flockId} = ANY(${sql.raw(`ARRAY[${flockIds.join(",")}]::int[]`)})`,
        eq(eggSalesTable.isBrokenEggsSale, true)
      )
    );

  const totalCollected  = Number(records?.totalCollected ?? 0);
  const totalBroken     = Number(records?.totalBroken ?? 0);
  const totalRegSold    = Number(regularSales?.total ?? 0);
  const totalBrknSold   = Number(brokenSales?.total ?? 0);

  res.json({
    totalEggsCollected:   totalCollected,
    totalEggsBroken:      totalBroken,
    totalRegularEggsSold: totalRegSold,
    totalBrokenEggsSold:  totalBrknSold,
    regularAvailable:     Math.max(0, totalCollected - totalBroken - totalRegSold),
    brokenAvailable:      Math.max(0, totalBroken - totalBrknSold),
  });
});

export default router;
