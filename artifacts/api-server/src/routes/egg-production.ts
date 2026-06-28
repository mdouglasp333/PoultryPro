import { Router, type IRouter } from "express";
import { and, eq, asc } from "drizzle-orm";
import { db, eggProductionTable, flocksTable, dailyRecordsTable } from "@workspace/db";
import {
  GetEggProductionResponse,
  UpdateEggProductionWeekBody,
  UpdateEggProductionWeekResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

const PRODUCTION_PCT_TABLE: Record<number, number> = {
  18: 3, 19: 11, 20: 31.1, 21: 49.2, 22: 66.8, 23: 82.2, 24: 90.3,
  25: 93, 26: 94, 27: 94.8, 28: 95.4, 29: 95.7, 30: 96, 31: 96, 32: 96,
  33: 95.9, 34: 95.8, 35: 95.6, 36: 95.5, 37: 95.2, 38: 95, 39: 94.8,
  40: 94.6, 41: 94.5, 42: 94.3, 43: 94, 44: 93.8, 45: 93.6, 46: 93.3,
  47: 93, 48: 92.5, 49: 92.2, 50: 91.9, 51: 91.6, 52: 91.3, 53: 91,
  54: 90.7, 55: 90.4, 56: 90, 57: 89.6, 58: 89.2, 59: 88.8, 60: 88,
  61: 87.6, 62: 87.1, 63: 86.7, 64: 86.2, 65: 85.8, 66: 85.3, 67: 84.8,
  68: 84.4, 69: 83.9, 70: 83.4, 71: 82.9, 72: 82.4, 73: 81.9, 74: 81.5,
  75: 81, 76: 80.5, 77: 80, 78: 79.5, 79: 79.1, 80: 78.6,
};

function getProductionPct(week: number): number {
  return PRODUCTION_PCT_TABLE[week] ?? 0;
}

/** Convert a date string "YYYY-MM-DD" to midnight UTC ms */
function dateToUtcMs(dateStr: string): number {
  return new Date(dateStr + "T00:00:00Z").getTime();
}

router.get("/egg-production", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.json(GetEggProductionResponse.parse([]));
    return;
  }

  const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
  if (!flock) {
    res.json(GetEggProductionResponse.parse([]));
    return;
  }

  const endWeek = flock.endOfCycleWeek || 80;
  const effectiveBirds = flock.numberOfBirds * (1 - 0.005);
  const startMs = dateToUtcMs(flock.startDate);

  // Fetch manual egg-production entries and daily records in parallel
  const [manualRows, dailyRows] = await Promise.all([
    db.select().from(eggProductionTable)
      .where(eq(eggProductionTable.flockId, flockId))
      .orderBy(asc(eggProductionTable.week)),
    db.select({
      date: dailyRecordsTable.date,
      eggsCollected: dailyRecordsTable.eggsCollected,
    }).from(dailyRecordsTable)
      .where(eq(dailyRecordsTable.flockId, flockId))
      .orderBy(asc(dailyRecordsTable.date)),
  ]);

  const manualMap = new Map(manualRows.map((r) => [r.week, r]));

  // Aggregate eggsCollected from daily records into weeks
  // Week number = floor(daysSinceStart / 7)  — 0-indexed, matching age display
  const dailyEggsByWeek = new Map<number, number>();
  for (const row of dailyRows) {
    const recordMs = dateToUtcMs(row.date);
    const daysSinceStart = Math.floor((recordMs - startMs) / 86400000);
    if (daysSinceStart < 0) continue; // record before flock start — skip
    const week = Math.floor(daysSinceStart / 7);
    dailyEggsByWeek.set(week, (dailyEggsByWeek.get(week) ?? 0) + (row.eggsCollected ?? 0));
  }

  const weeks = [];
  for (let w = 0; w <= endWeek; w++) {
    const productionPct = getProductionPct(w) / 100;
    const projectedEggs = productionPct * effectiveBirds * 7;

    // Priority: daily records aggregate → manual entry → 0
    let actualEggs = 0;
    if (dailyEggsByWeek.has(w)) {
      actualEggs = dailyEggsByWeek.get(w)!;
    } else {
      actualEggs = manualMap.get(w)?.actualEggs ?? 0;
    }

    weeks.push({ week: w, productionPct, projectedEggs, actualEggs });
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

  const flockId = req.activeFlockId ?? null;

  const [flock] = flockId
    ? await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1)
    : [];
  const effectiveBirds = flock ? flock.numberOfBirds * (1 - 0.005) : 200;
  const productionPct = getProductionPct(parsed.data.week) / 100;
  const projectedEggs = productionPct * effectiveBirds * 7;

  const filter = flockId
    ? and(eq(eggProductionTable.week, parsed.data.week), eq(eggProductionTable.flockId, flockId))
    : eq(eggProductionTable.week, parsed.data.week);

  const existing = await db.select().from(eggProductionTable).where(filter);

  if (existing.length > 0) {
    await db
      .update(eggProductionTable)
      .set({ actualEggs: parsed.data.actualEggs })
      .where(filter);
  } else {
    await db.insert(eggProductionTable).values({
      week: parsed.data.week,
      flockId,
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
