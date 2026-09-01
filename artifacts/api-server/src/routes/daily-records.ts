import { Router, type IRouter } from "express";
import { and, eq, asc, isNull, inArray } from "drizzle-orm";
import { db, dailyRecordsTable, feedIngredientsTable, flocksTable } from "@workspace/db";
import {
  GetDailyRecordsResponse,
  CreateDailyRecordBody,
  CreateDailyRecordResponse,
  UpdateDailyRecordParams,
  UpdateDailyRecordBody,
  UpdateDailyRecordResponse,
  DeleteDailyRecordParams,
} from "@workspace/api-zod";
import { summaryCache } from "./summary";

const router: IRouter = Router();

// Handles legacy offline-queue format where body was wrapped as { data: {...} }
function unwrapLegacy(body: unknown): unknown {
  if (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "data" in (body as object) &&
    !("date" in (body as object))
  ) {
    return (body as { data: unknown }).data;
  }
  return body;
}

function getFeedPhase(ageWeeks: number): string {
  // Boundaries must match summary.ts exactly
  if (ageWeeks <  1) return "Pre Starter"; // days 0–6 (1 week)
  if (ageWeeks <  7) return "Starter";     // display weeks 2–6
  if (ageWeeks < 11) return "Grower";      // display weeks 7–10
  if (ageWeeks < 18) return "Developer";   // display weeks 11–17
  if (ageWeeks < 20) return "Pre Layer";   // display weeks 18–19
  if (ageWeeks < 29) return "Pre Peak";    // display weeks 20–28
  if (ageWeeks < 46) return "Layer 1";     // display weeks 29–45
  return "Layer 2";                        // display weeks 46+
}

const PHASE_KEY_MAP: Record<string, string> = {
  "prestarter": "preStarter",
  "starter": "starter",
  "grower": "grower",
  "developer": "developer",
  "prelayer": "preLayer",
  "prepeak": "prePeak",
  "layer1": "layer1",
  "layer2": "layer2",
};

async function computeFeedMetrics(
  feedConsumedKg: number,
  recordDate: string,
  flockId: number | null,
): Promise<{ feedCostUgx: number | null; snapshotFeedCostPerKg: number | null }> {
  const flockFilter = flockId ? eq(feedIngredientsTable.flockId, flockId) : undefined;
  const [flockRows, ingredientRows] = await Promise.all([
    flockId
      ? db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1)
      : [],
    db.select().from(feedIngredientsTable).where(flockFilter),
  ]);

  const flock = flockRows[0];
  if (!flock || ingredientRows.length === 0) return { feedCostUgx: null, snapshotFeedCostPerKg: null };

  const startDate = new Date(flock.startDate);
  const recDate = new Date(recordDate);
  const dayOffset = Math.max(0, Math.floor((recDate.getTime() - startDate.getTime()) / 86400000));
  const weekOffset = dayOffset / 7;
  const phase = getFeedPhase(weekOffset);
  const phaseKey = PHASE_KEY_MAP[phase.toLowerCase().replace(/\s/g, "")] ?? "starter";

  let mixSize = 0;
  let mixCost = 0;
  for (const ing of ingredientRows) {
    const qty = (ing[phaseKey as keyof typeof ing] as number) ?? 0;
    mixSize += qty;
    mixCost += qty * ing.pricePerKgUgx;
  }

  const costPerKg = mixSize > 0 ? mixCost / mixSize : 0;
  return {
    feedCostUgx: feedConsumedKg ? feedConsumedKg * costPerKg : null,
    snapshotFeedCostPerKg: costPerKg || null,
  };
}

async function getFlockPriceSnapshot(flockId: number | null): Promise<{
  snapshotEggPricePerEgg: number | null;
  snapshotCullPricePerBird: number | null;
}> {
  if (!flockId) return { snapshotEggPricePerEgg: null, snapshotCullPricePerBird: null };
  const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
  if (!flock) return { snapshotEggPricePerEgg: null, snapshotCullPricePerBird: null };
  return {
    snapshotEggPricePerEgg: (flock.avgMarketEggPriceTray ?? 12000) / 30,
    snapshotCullPricePerBird: flock.expectedSalePriceSpentHen ?? 12000,
  };
}

router.get("/daily-records", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const activeFlockId = req.activeFlockId;
  if (!activeFlockId) { res.status(400).json({ error: "No active flock" }); return; }
  let filter;
  if (req.query.scope === "farm" && farmId) {
    const fls = await db.select({ id: flocksTable.id }).from(flocksTable).where(eq(flocksTable.farmId, farmId));
    if (fls.length === 0) { res.json([]); return; }
    filter = inArray(dailyRecordsTable.flockId, fls.map(f => f.id));
  } else if (req.query.flockId) {
    const id = parseInt(String(req.query.flockId));
    const [flock] = !isNaN(id) && farmId
      ? await db.select({ id: flocksTable.id }).from(flocksTable).where(and(eq(flocksTable.id, id), eq(flocksTable.farmId, farmId))).limit(1)
      : [];
    filter = flock ? eq(dailyRecordsTable.flockId, flock.id) : eq(dailyRecordsTable.flockId, activeFlockId);
  } else {
    filter = eq(dailyRecordsTable.flockId, activeFlockId);
  }
  const rows = await db.select().from(dailyRecordsTable).where(filter).orderBy(asc(dailyRecordsTable.date));
  res.json(GetDailyRecordsResponse.parse(rows));
});

router.post("/daily-records", async (req, res): Promise<void> => {
  const parsed = CreateDailyRecordBody.safeParse(unwrapLegacy(req.body));
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid daily record body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const [feedMetrics, priceSnapshot] = await Promise.all([
    parsed.data.feedConsumedKg
      ? computeFeedMetrics(parsed.data.feedConsumedKg, parsed.data.date, flockId)
      : Promise.resolve({ feedCostUgx: null, snapshotFeedCostPerKg: null }),
    getFlockPriceSnapshot(flockId),
  ]);

  const payload = {
    ...parsed.data,
    flockId,
    feedCostUgx: feedMetrics.feedCostUgx,
    snapshotFeedCostPerKg: feedMetrics.snapshotFeedCostPerKg,
    snapshotEggPricePerEgg: priceSnapshot.snapshotEggPricePerEgg,
    snapshotCullPricePerBird: priceSnapshot.snapshotCullPricePerBird,
  };

  const existingFilter = and(eq(dailyRecordsTable.date, parsed.data.date), eq(dailyRecordsTable.flockId, flockId));

  const existing = await db.select().from(dailyRecordsTable).where(existingFilter);

  let row;
  if (existing.length > 0) {
    [row] = await db
      .update(dailyRecordsTable)
      .set(payload)
      .where(existingFilter)
      .returning();
  } else {
    [row] = await db.insert(dailyRecordsTable).values(payload).returning();
  }
  summaryCache.delete(String(flockId ?? "none"));
  res.json(CreateDailyRecordResponse.parse(row));
});

router.put("/daily-records/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateDailyRecordParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateDailyRecordBody.safeParse(unwrapLegacy(req.body));
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid daily record body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const [feedMetrics, priceSnapshot] = await Promise.all([
    parsed.data.feedConsumedKg
      ? computeFeedMetrics(parsed.data.feedConsumedKg, parsed.data.date, flockId)
      : Promise.resolve({ feedCostUgx: null, snapshotFeedCostPerKg: null }),
    getFlockPriceSnapshot(flockId),
  ]);

  const [row] = await db
    .update(dailyRecordsTable)
    .set({
      ...parsed.data,
      feedCostUgx: feedMetrics.feedCostUgx,
      snapshotFeedCostPerKg: feedMetrics.snapshotFeedCostPerKg,
      snapshotEggPricePerEgg: priceSnapshot.snapshotEggPricePerEgg,
      snapshotCullPricePerBird: priceSnapshot.snapshotCullPricePerBird,
    })
    .where(and(eq(dailyRecordsTable.id, params.data.id), eq(dailyRecordsTable.flockId, flockId)))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  summaryCache.delete(String(flockId ?? "none"));
  res.json(UpdateDailyRecordResponse.parse(row));
});

router.delete("/daily-records/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteDailyRecordParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(dailyRecordsTable).where(and(eq(dailyRecordsTable.id, params.data.id), eq(dailyRecordsTable.flockId, flockId)));
  summaryCache.delete(String(req.activeFlockId ?? "none"));
  res.sendStatus(204);
});

/** Backfill feedCostUgx for records that are missing it */
async function backfillFeedCosts(): Promise<void> {
  const unlockedRows = await db
    .select()
    .from(dailyRecordsTable)
    .where(isNull(dailyRecordsTable.feedCostUgx));

  if (unlockedRows.length === 0) return;

  for (const record of unlockedRows) {
    if (!record.feedConsumedKg || !record.flockId) continue;
    const metrics = await computeFeedMetrics(record.feedConsumedKg, record.date, record.flockId);
    if (metrics.feedCostUgx != null) {
      await db
        .update(dailyRecordsTable)
        .set({ feedCostUgx: metrics.feedCostUgx })
        .where(eq(dailyRecordsTable.id, record.id));
    }
  }

  console.log(`[backfill] Locked feed costs for ${unlockedRows.length} daily record(s).`);
}

/** Backfill price snapshots for records missing them */
async function backfillPriceSnapshots(): Promise<void> {
  const rows = await db
    .select()
    .from(dailyRecordsTable)
    .where(isNull(dailyRecordsTable.snapshotEggPricePerEgg));

  if (rows.length === 0) return;

  for (const record of rows) {
    if (!record.flockId) continue;
    const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, record.flockId)).limit(1);
    if (!flock) continue;

    const currentEggPrice = (flock.avgMarketEggPriceTray ?? 12000) / 30;
    const currentCullPrice = flock.expectedSalePriceSpentHen ?? 12000;

    const sold = record.eggsSold ?? 0;
    const eggRev = record.eggRevenueUgx ?? 0;
    const snapshotEggPricePerEgg = sold > 0 && eggRev > 0 ? eggRev / sold : currentEggPrice;

    const culled = record.birdsCulledSold ?? 0;
    const cullRev = record.cullRevenueUgx ?? 0;
    const snapshotCullPricePerBird = culled > 0 && cullRev > 0 ? cullRev / culled : currentCullPrice;

    await db
      .update(dailyRecordsTable)
      .set({ snapshotEggPricePerEgg, snapshotCullPricePerBird })
      .where(eq(dailyRecordsTable.id, record.id));
  }

  console.log(`[backfill] Snapshotted prices for ${rows.length} daily record(s).`);
}

export { backfillFeedCosts, backfillPriceSnapshots };
export default router;
