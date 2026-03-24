import { Router, type IRouter } from "express";
import { eq, asc } from "drizzle-orm";
import { db, eggProductionTable, flockTable } from "@workspace/db";
import {
  GetEggProductionResponse,
  UpdateEggProductionWeekBody,
  UpdateEggProductionWeekResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Production % by week for layers (weeks 1-80)
// Based on standard commercial layer production curves
function getProductionPct(week: number): number {
  if (week < 20) return 0;
  if (week <= 22) return (week - 19) * 20; // ramp up 20-60%
  if (week <= 26) return 60 + (week - 22) * 5; // 60-80%
  if (week <= 30) return 80 + (week - 26) * 2.5; // 80-90%
  if (week <= 40) return 90; // peak
  if (week <= 60) return 90 - (week - 40) * 0.5; // gradual decline
  if (week <= 80) return 80 - (week - 60) * 0.5;
  return 70;
}

router.get("/egg-production", async (req, res): Promise<void> => {
  const flockRows = await db.select().from(flockTable).limit(1);
  if (flockRows.length === 0) {
    res.json(GetEggProductionResponse.parse([]));
    return;
  }

  const flock = flockRows[0];
  const endWeek = flock.endOfCycleWeek || 80;
  const effectiveBirds = flock.numberOfBirds * (1 - 0.005);

  const dbRows = await db.select().from(eggProductionTable).orderBy(asc(eggProductionTable.week));
  const dbMap = new Map(dbRows.map((r) => [r.week, r]));

  const weeks = [];
  for (let w = 1; w <= endWeek; w++) {
    const productionPct = getProductionPct(w) / 100;
    const projectedEggs = productionPct * effectiveBirds * 7;
    const dbRow = dbMap.get(w);
    weeks.push({
      week: w,
      productionPct,
      projectedEggs,
      actualEggs: dbRow?.actualEggs ?? 0,
    });
  }

  res.json(GetEggProductionResponse.parse(weeks));
});

router.put("/egg-production", async (req, res): Promise<void> => {
  const parsed = UpdateEggProductionWeekBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid egg production body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const flockRows = await db.select().from(flockTable).limit(1);
  const flock = flockRows[0];
  const effectiveBirds = flock ? flock.numberOfBirds * (1 - 0.005) : 200;
  const productionPct = getProductionPct(parsed.data.week) / 100;
  const projectedEggs = productionPct * effectiveBirds * 7;

  const existing = await db
    .select()
    .from(eggProductionTable)
    .where(eq(eggProductionTable.week, parsed.data.week));

  if (existing.length > 0) {
    await db
      .update(eggProductionTable)
      .set({ actualEggs: parsed.data.actualEggs })
      .where(eq(eggProductionTable.week, parsed.data.week));
  } else {
    await db.insert(eggProductionTable).values({
      week: parsed.data.week,
      productionPct,
      actualEggs: parsed.data.actualEggs ?? 0,
    });
  }

  res.json(
    UpdateEggProductionWeekResponse.parse({
      week: parsed.data.week,
      productionPct,
      projectedEggs,
      actualEggs: parsed.data.actualEggs ?? 0,
    })
  );
});

export default router;
