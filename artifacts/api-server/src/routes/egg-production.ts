import { Router, type IRouter } from "express";
import { and, eq, asc } from "drizzle-orm";
import { db, eggProductionTable, flocksTable, dailyRecordsTable, birdSalesTable } from "@workspace/db";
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
  const farmId = req.user?.farmId;
  const activeFlockId = req.activeFlockId;
  if (!farmId || !activeFlockId) { res.status(400).json({ error: "No active flock" }); return; }
  let flockId = activeFlockId;
  if (req.query.flockId) {
    const id = parseInt(String(req.query.flockId));
    if (isNaN(id)) { res.status(400).json({ error: "Invalid flockId" }); return; }
    const [requested] = await db.select({ id: flocksTable.id }).from(flocksTable)
      .where(and(eq(flocksTable.id, id), eq(flocksTable.farmId, farmId))).limit(1);
    if (!requested) { res.status(404).json({ error: "Flock not found" }); return; }
    flockId = requested.id;
  }

  const [flock] = await db.select().from(flocksTable).where(and(eq(flocksTable.id, flockId), eq(flocksTable.farmId, farmId))).limit(1);
  if (!flock) {
    res.json(GetEggProductionResponse.parse([]));
    return;
  }

  const endWeek = flock.endOfCycleWeek || 80;
  const startMs = dateToUtcMs(flock.startDate);

  // Compute current flock age in EAT (matches summary.ts logic)
  const EAT_MS = 3 * 60 * 60 * 1000;
  const now = new Date();
  const nowEAT   = new Date(now.getTime()   + EAT_MS);
  const startEAT = new Date(new Date(flock.startDate + "T00:00:00Z").getTime() + EAT_MS);
  const nowDay   = Date.UTC(nowEAT.getUTCFullYear(),   nowEAT.getUTCMonth(),   nowEAT.getUTCDate());
  const startDay = Date.UTC(startEAT.getUTCFullYear(), startEAT.getUTCMonth(), startEAT.getUTCDate());
  const daysPassed     = Math.max(0, Math.floor((nowDay - startDay) / (1000 * 60 * 60 * 24)));
  const currentWeekNum = Math.floor(daysPassed / 7);
  // Days elapsed in the current week including today (1–7); 0 only if flock just started
  const daysInCurrentWeek = Math.max(1, (daysPassed % 7) + 1);

  // Fetch manual entries, daily records (eggs + mortality), and bird sales in parallel
  const [manualRows, dailyRows, birdSaleRows] = await Promise.all([
    db.select().from(eggProductionTable)
      .where(eq(eggProductionTable.flockId, flockId))
      .orderBy(asc(eggProductionTable.week)),
    db.select({
      date:           dailyRecordsTable.date,
      eggsCollected:  dailyRecordsTable.eggsCollected,
      deadBirdsToday: dailyRecordsTable.deadBirdsToday,
    }).from(dailyRecordsTable)
      .where(eq(dailyRecordsTable.flockId, flockId))
      .orderBy(asc(dailyRecordsTable.date)),
    db.select({
      date:      birdSalesTable.date,
      birdsSold: birdSalesTable.birdsSold,
    }).from(birdSalesTable)
      .where(eq(birdSalesTable.flockId, flockId))
      .orderBy(asc(birdSalesTable.date)),
  ]);

  const manualMap = new Map(manualRows.map((r) => [r.week, r]));

  // Aggregate eggs, deaths, and bird sales by 0-indexed week
  const dailyEggsByWeek   = new Map<number, number>();
  const deathsByWeek      = new Map<number, number>();
  for (const row of dailyRows) {
    const daysSinceStart = Math.floor((dateToUtcMs(row.date) - startMs) / 86400000);
    if (daysSinceStart < 0) continue;
    const w = Math.floor(daysSinceStart / 7);
    dailyEggsByWeek.set(w, (dailyEggsByWeek.get(w) ?? 0) + (row.eggsCollected  ?? 0));
    deathsByWeek.set(w,    (deathsByWeek.get(w)    ?? 0) + (row.deadBirdsToday ?? 0));
  }
  const salesByWeek = new Map<number, number>();
  for (const row of birdSaleRows) {
    const daysSinceStart = Math.floor((dateToUtcMs(row.date) - startMs) / 86400000);
    if (daysSinceStart < 0) continue;
    const w = Math.floor(daysSinceStart / 7);
    salesByWeek.set(w, (salesByWeek.get(w) ?? 0) + (row.birdsSold ?? 0));
  }

  // Build weekly rows, tracking live birds cumulatively
  // liveBirds at start of week w = initial birds − all deaths/sales in weeks 0..(w-1)
  let cumulativeDeaths = 0;
  let cumulativeSales  = 0;
  const weeks = [];

  for (let w = 0; w <= endWeek; w++) {
    const liveBirds    = Math.max(0, flock.numberOfBirds - cumulativeDeaths - cumulativeSales);
    const productionPct = getProductionPct(w) / 100;

    // For the current partial week project only days elapsed so far;
    // for past and future weeks use the full 7-day period.
    const projDays     = w === currentWeekNum ? daysInCurrentWeek : 7;
    const projectedEggs = productionPct * liveBirds * projDays;

    // Actual eggs: daily records take priority over manual entries
    let actualEggs = 0;
    if (dailyEggsByWeek.has(w)) {
      actualEggs = dailyEggsByWeek.get(w)!;
    } else {
      actualEggs = manualMap.get(w)?.actualEggs ?? 0;
    }

    weeks.push({ week: w, productionPct, projectedEggs, actualEggs });

    // Accumulate this week's removals so next week starts with the right live count
    cumulativeDeaths += deathsByWeek.get(w) ?? 0;
    cumulativeSales  += salesByWeek.get(w)  ?? 0;
  }

  res.setHeader("Cache-Control", "no-store");
  res.json(GetEggProductionResponse.parse(weeks));
});

router.put("/egg-production", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const parsed = UpdateEggProductionWeekBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid egg production body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
  if (!flock) { res.status(404).json({ error: "Active flock not found" }); return; }
  const effectiveBirds = flock.numberOfBirds * (1 - 0.005);
  const productionPct = getProductionPct(parsed.data.week) / 100;
  const projectedEggs = productionPct * effectiveBirds * 7;

  const filter = and(eq(eggProductionTable.week, parsed.data.week), eq(eggProductionTable.flockId, flockId));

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
