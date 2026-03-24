import { Router, type IRouter } from "express";
import { eq, asc, isNull } from "drizzle-orm";
import { db, dailyRecordsTable, feedIngredientsTable, flockTable } from "@workspace/db";
import {
  GetDailyRecordsResponse,
  CreateDailyRecordBody,
  CreateDailyRecordResponse,
  UpdateDailyRecordParams,
  UpdateDailyRecordBody,
  UpdateDailyRecordResponse,
  DeleteDailyRecordParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function getFeedPhase(ageWeeks: number): string {
  if (ageWeeks < 1) return "Pre Starter";
  if (ageWeeks < 8) return "Starter";
  if (ageWeeks < 12) return "Grower";
  if (ageWeeks < 16) return "Developer";
  if (ageWeeks < 18) return "Pre Layer";
  if (ageWeeks < 20) return "Pre Peak";
  if (ageWeeks < 40) return "Layer 1";
  return "Layer 2";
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

async function computeFeedCostUgx(
  feedConsumedKg: number,
  recordDate: string,
): Promise<number | null> {
  const [flockRows, ingredientRows] = await Promise.all([
    db.select().from(flockTable).limit(1),
    db.select().from(feedIngredientsTable),
  ]);

  const flock = flockRows[0];
  if (!flock || ingredientRows.length === 0 || !feedConsumedKg) return null;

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
  return feedConsumedKg * costPerKg;
}

router.get("/daily-records", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(dailyRecordsTable)
    .orderBy(asc(dailyRecordsTable.date));
  res.json(GetDailyRecordsResponse.parse(rows));
});

router.post("/daily-records", async (req, res): Promise<void> => {
  const parsed = CreateDailyRecordBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid daily record body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const feedCostUgx = parsed.data.feedConsumedKg
    ? await computeFeedCostUgx(parsed.data.feedConsumedKg, parsed.data.date)
    : null;

  const payload = { ...parsed.data, feedCostUgx };

  const existing = await db
    .select()
    .from(dailyRecordsTable)
    .where(eq(dailyRecordsTable.date, parsed.data.date));

  let row;
  if (existing.length > 0) {
    [row] = await db
      .update(dailyRecordsTable)
      .set(payload)
      .where(eq(dailyRecordsTable.date, parsed.data.date))
      .returning();
  } else {
    [row] = await db.insert(dailyRecordsTable).values(payload).returning();
  }
  res.json(CreateDailyRecordResponse.parse(row));
});

router.put("/daily-records/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateDailyRecordParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateDailyRecordBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid daily record body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const feedCostUgx = parsed.data.feedConsumedKg
    ? await computeFeedCostUgx(parsed.data.feedConsumedKg, parsed.data.date)
    : null;

  const [row] = await db
    .update(dailyRecordsTable)
    .set({ ...parsed.data, feedCostUgx })
    .where(eq(dailyRecordsTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  res.json(UpdateDailyRecordResponse.parse(row));
});

router.delete("/daily-records/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteDailyRecordParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .delete(dailyRecordsTable)
    .where(eq(dailyRecordsTable.id, params.data.id));

  res.sendStatus(204);
});

export async function backfillFeedCosts(): Promise<void> {
  const unlockedRows = await db
    .select()
    .from(dailyRecordsTable)
    .where(isNull(dailyRecordsTable.feedCostUgx));

  if (unlockedRows.length === 0) return;

  const [flockRows, ingredientRows] = await Promise.all([
    db.select().from(flockTable).limit(1),
    db.select().from(feedIngredientsTable),
  ]);

  const flock = flockRows[0];
  if (!flock || ingredientRows.length === 0) return;

  for (const record of unlockedRows) {
    if (!record.feedConsumedKg) continue;
    const startDate = new Date(flock.startDate);
    const recDate = new Date(record.date);
    const dayOffset = Math.max(0, Math.floor((recDate.getTime() - startDate.getTime()) / 86400000));
    const phase = getFeedPhase(dayOffset / 7);
    const phaseKey = PHASE_KEY_MAP[phase.toLowerCase().replace(/\s/g, "")] ?? "starter";

    let mixSize = 0;
    let mixCost = 0;
    for (const ing of ingredientRows) {
      const qty = (ing[phaseKey as keyof typeof ing] as number) ?? 0;
      mixSize += qty;
      mixCost += qty * ing.pricePerKgUgx;
    }

    const costPerKg = mixSize > 0 ? mixCost / mixSize : 0;
    const feedCostUgx = record.feedConsumedKg * costPerKg;

    await db
      .update(dailyRecordsTable)
      .set({ feedCostUgx })
      .where(eq(dailyRecordsTable.id, record.id));
  }

  console.log(`[backfill] Locked feed costs for ${unlockedRows.length} daily record(s).`);
}

export default router;
