import { Router, type IRouter } from "express";
import { db, flocksTable, dailyRecordsTable, expensesTable, feedIngredientsTable, eggProductionTable, eggSalesTable, birdSalesTable, vaccinationsTable, customerCreditsTable } from "@workspace/db";
import { GetSummaryResponse } from "@workspace/api-zod";
import { and, asc, eq, lt, sum, sql, ne } from "drizzle-orm";
import { TtlCache } from "../lib/cache";
import { TRANSFER_CATEGORY } from "../lib/flock-transfers";
import {
  getLayerBodyWeightG,
  getLayerProductionPct,
} from "../lib/layer-breed-standards";

const router: IRouter = Router();

/** Cache summary results per flockId (or "none") for 30 seconds. */
export const summaryCache = new TtlCache<unknown>(30_000);

function getFeedPhase(ageWeeks: number): string {
  if (ageWeeks <  1) return "Pre Starter"; // days 0–6    (1 week)
  if (ageWeeks <  7) return "Starter";     // days 7–48   (6 weeks)
  if (ageWeeks < 11) return "Grower";      // days 49–76  (4 weeks)
  if (ageWeeks < 18) return "Developer";   // days 77–125 (7 weeks)
  if (ageWeeks < 20) return "Pre Layer";   // days 126–139 (2 weeks)
  if (ageWeeks < 29) return "Pre Peak";    // days 140–202 (9 weeks)
  if (ageWeeks < 45) return "Layer 1";     // days 203–314 (16 weeks)
  return "Layer 2";                        // days 315+, from 45 weeks
}

/** Hendrix 5-phase naming (Chick / Grower / Pre-lay / Layer 1 / Layer 2) */
function getHendrixPhase(ageWeeks: number): string {
  if (ageWeeks <  8) return "Chick";    // display weeks 0–7
  if (ageWeeks < 17) return "Grower";   // display weeks 8–16
  if (ageWeeks < 20) return "Pre-lay";  // display weeks 17–19
  if (ageWeeks < 40) return "Layer 1";  // display weeks 20–39
  return "Layer 2";                     // display weeks 40+
}

function getPhaseForPreset(ageWeeks: number, preset: string | null | undefined): string {
  if (preset?.startsWith("hendrix")) return getHendrixPhase(ageWeeks);
  return getFeedPhase(ageWeeks);
}

function getIsaFeedPerBirdKg(ageWeeks: number): number {
  // Per-week rates sourced from Excel (backend ageWeeks = daysPassed / 7)
  if (ageWeeks <  1) return 0.011;
  if (ageWeeks <  2) return 0.019;
  if (ageWeeks <  3) return 0.026;
  if (ageWeeks <  4) return 0.032;
  if (ageWeeks <  5) return 0.038;
  if (ageWeeks <  6) return 0.043;
  if (ageWeeks <  7) return 0.048;
  if (ageWeeks <  8) return 0.052;
  if (ageWeeks <  9) return 0.055;
  if (ageWeeks < 10) return 0.059;
  if (ageWeeks < 11) return 0.062;
  if (ageWeeks < 12) return 0.065;
  if (ageWeeks < 13) return 0.068;
  if (ageWeeks < 14) return 0.071;
  if (ageWeeks < 15) return 0.075;
  if (ageWeeks < 16) return 0.080;
  if (ageWeeks < 17) return 0.086;
  if (ageWeeks < 18) return 0.095;
  if (ageWeeks < 19) return 0.101;
  if (ageWeeks < 20) return 0.105;
  if (ageWeeks < 21) return 0.108;
  if (ageWeeks < 22) return 0.110;
  if (ageWeeks < 23) return 0.112;
  if (ageWeeks < 24) return 0.114;
  if (ageWeeks < 25) return 0.116;
  if (ageWeeks < 26) return 0.118;
  if (ageWeeks < 27) return 0.120;
  if (ageWeeks < 28) return 0.122;
  if (ageWeeks < 29) return 0.123;
  if (ageWeeks < 30) return 0.124;
  return 0.125;
}

router.get("/summary", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  // Never fall back to "all rows": with several farms on one server that would
  // add up other farms' records (e.g. a brand-new farm with no flock yet).
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const cacheKey = String(flockId);

  // Optional date range (Reports → Financial month filter). Finance totals then
  // count only records, expenses, sales and refunds dated inside the range;
  // flock-wide figures (live birds, age, projections) still use everything.
  const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const rangeFrom = isoDate(req.query.from);
  const rangeTo = isoDate(req.query.to);
  const ranged = !!(rangeFrom || rangeTo);
  const inRange = (d: string | null | undefined) =>
    !ranged || (!!d && (!rangeFrom || d >= rangeFrom) && (!rangeTo || d <= rangeTo));

  const hit = ranged ? undefined : summaryCache.get(cacheKey);
  if (hit) {
    res.json(hit);
    return;
  }

  const [flockRows, dailyRows, expenseRows, ingredientRows, eggRows, eggSalesRows, birdSalesRows] = await Promise.all([
    flockId
      ? db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1)
      : db.select().from(flocksTable).limit(1),
    flockId
      ? db.select().from(dailyRecordsTable).where(eq(dailyRecordsTable.flockId, flockId)).orderBy(asc(dailyRecordsTable.date))
      : db.select().from(dailyRecordsTable).orderBy(asc(dailyRecordsTable.date)),
    flockId
      ? db.select().from(expensesTable).where(eq(expensesTable.flockId, flockId))
      // All-flocks view: leave out donations between flocks (internal transfers).
      : db.select().from(expensesTable).where(ne(expensesTable.category, TRANSFER_CATEGORY)),
    flockId
      ? db.select().from(feedIngredientsTable).where(eq(feedIngredientsTable.flockId, flockId))
      : db.select().from(feedIngredientsTable),
    flockId
      ? db.select().from(eggProductionTable).where(eq(eggProductionTable.flockId, flockId))
      : db.select().from(eggProductionTable),
    flockId
      ? db.select({ date: eggSalesTable.date, totalUgx: eggSalesTable.totalUgx, amountPaidUgx: eggSalesTable.amountPaidUgx }).from(eggSalesTable).where(eq(eggSalesTable.flockId, flockId))
      : db.select({ date: eggSalesTable.date, totalUgx: eggSalesTable.totalUgx, amountPaidUgx: eggSalesTable.amountPaidUgx }).from(eggSalesTable),
    flockId
      ? db.select({ date: birdSalesTable.date, totalUgx: birdSalesTable.totalUgx, amountPaidUgx: birdSalesTable.amountPaidUgx, birdsSold: birdSalesTable.birdsSold }).from(birdSalesTable).where(eq(birdSalesTable.flockId, flockId))
      : db.select({ date: birdSalesTable.date, totalUgx: birdSalesTable.totalUgx, amountPaidUgx: birdSalesTable.amountPaidUgx, birdsSold: birdSalesTable.birdsSold }).from(birdSalesTable),
  ]);

  const flock = flockRows[0];
  const finDaily = dailyRows.filter(r => inRange(r.date));
  const finExpenses = expenseRows.filter(e => inRange(e.date));
  const finEggSales = eggSalesRows.filter(r => inRange(r.date));
  const finBirdSales = birdSalesRows.filter(r => inRange(r.date));

  let flockAgeWeeks = 0;
  let currentLiveBirds = flock?.numberOfBirds ?? 0;
  let mortalityRate = 0;
  let dailyFeedRequirementKg = 0;
  let expectedBodyWeightG: number | null = null;
  let projectedEggsPerDay = 0;
  let currentFeedPhase = "N/A";

  if (flock) {
    const startDate = new Date(flock.startDate);
    const now = new Date();
    // Compute daysPassed using East Africa Time (UTC+3) calendar dates
    const EAT_MS = 3 * 60 * 60 * 1000;
    const nowEAT   = new Date(now.getTime()       + EAT_MS);
    const startEAT = new Date(startDate.getTime() + EAT_MS);
    const nowDay   = Date.UTC(nowEAT.getUTCFullYear(),   nowEAT.getUTCMonth(),   nowEAT.getUTCDate());
    const startDay = Date.UTC(startEAT.getUTCFullYear(), startEAT.getUTCMonth(), startEAT.getUTCDate());
    const daysPassed = Math.max(0, Math.floor((nowDay - startDay) / (1000 * 60 * 60 * 24)));
    flockAgeWeeks = daysPassed / 7;

    const totalDead = dailyRows.reduce((sum, r) => sum + (r.deadBirdsToday ?? 0), 0);
    const totalSold = birdSalesRows.reduce((sum, r) => sum + (r.birdsSold ?? 0), 0);
    currentLiveBirds = flock.numberOfBirds - totalDead - totalSold;
    mortalityRate = flock.numberOfBirds > 0 ? totalDead / flock.numberOfBirds : 0;

    const currentWeek = Math.floor(flockAgeWeeks);
    const feedPerBird = getIsaFeedPerBirdKg(flockAgeWeeks);
    dailyFeedRequirementKg = feedPerBird * currentLiveBirds;
    expectedBodyWeightG = getLayerBodyWeightG(flock.breed, currentWeek);
    currentFeedPhase = getPhaseForPreset(flockAgeWeeks, flock.feedFormulaPreset);

    const pct = getLayerProductionPct(flock.breed, currentWeek) / 100;
    projectedEggsPerDay = pct * currentLiveBirds;
  }

  const phaseColumns: Array<keyof typeof ingredientRows[0]> = [
    "preStarter", "starter", "grower", "developer", "preLayer", "prePeak", "layer1", "layer2"
  ];

  const phaseMixSizes: Record<string, number> = {
    preStarter: 0, starter: 0, grower: 0, developer: 0, preLayer: 0, prePeak: 0, layer1: 0, layer2: 0
  };
  const phaseMixCosts: Record<string, number> = {
    preStarter: 0, starter: 0, grower: 0, developer: 0, preLayer: 0, prePeak: 0, layer1: 0, layer2: 0
  };
  if (ingredientRows.length > 0) {
    for (const ing of ingredientRows) {
      for (const phase of phaseColumns) {
        const qty = (ing[phase] as number) ?? 0;
        phaseMixSizes[phase as string] += qty;
        phaseMixCosts[phase as string] += qty * ing.pricePerKgUgx;
      }
    }
  }

  // Phase name → formula column key, chosen by active preset
  const isHendrixPreset = flock?.feedFormulaPreset?.startsWith("hendrix") ?? false;
  const phaseKeyMap: Record<string, string> = isHendrixPreset
    ? {
        // Hendrix 5-phase names → formula column keys
        "chick": "starter", "grower": "developer", "prelay": "preLayer",
        "layer1": "layer1", "layer2": "layer2",
      }
    : {
        // Koudijs 8-phase names → formula column keys
        "prestarter": "preStarter", "starter": "starter", "grower": "grower",
        "developer": "developer", "prelayer": "preLayer", "prepeak": "prePeak",
        "layer1": "layer1", "layer2": "layer2",
      };

  let totalFeedCost = 0;
  for (const record of finDaily) {
    if (!record.feedConsumedKg) continue;
    if (record.feedCostUgx != null) {
      totalFeedCost += record.feedCostUgx;
    } else if (flock && ingredientRows.length > 0) {
      const recordDate = new Date(record.date);
      const startDate = new Date(flock.startDate);
      const dayOffset = Math.max(0, Math.floor((recordDate.getTime() - startDate.getTime()) / 86400000));
      const phase = getPhaseForPreset(dayOffset / 7, flock.feedFormulaPreset);
      const normalizedPhase = phaseKeyMap[phase.toLowerCase().replace(/[- ]/g, "")] ?? "starter";
      const mixSize = phaseMixSizes[normalizedPhase] ?? 0;
      const mixCost = phaseMixCosts[normalizedPhase] ?? 0;
      const costPerKg = mixSize > 0 ? mixCost / mixSize : 0;
      totalFeedCost += record.feedConsumedKg * costPerKg;
    }
  }

  const totalOtherExpenses = finExpenses.reduce((sum, e) => sum + (e.amountUgx ?? 0), 0);
  const totalEggRevenue = finDaily.reduce((sum, r) => sum + (r.eggRevenueUgx ?? 0), 0);
  const totalEggSalesRevenue = finEggSales.reduce((s, r) => s + (r.totalUgx ?? 0), 0);
  const totalBirdSalesRevenue = finBirdSales.reduce((s, r) => s + (r.totalUgx ?? 0), 0);
  const totalCullRevenue = finDaily.reduce((sum, r) => sum + (r.cullRevenueUgx ?? 0), 0);
  const totalPooRevenue = finDaily.reduce((sum, r) => sum + (r.pooRevenueUgx ?? 0), 0);

  // Total cash refunded back to customers (negative customer_credits entries).
  const [refundRow] = await db
    .select({ total: sql<number>`coalesce(sum(abs(${customerCreditsTable.amountUgx})), 0)` })
    .from(customerCreditsTable)
    .where(and(
      eq(customerCreditsTable.flockId, flockId),
      lt(customerCreditsTable.amountUgx, 0),
      // Balance corrections are book adjustments, not cash handed back.
      sql`coalesce(${customerCreditsTable.note}, '') NOT LIKE 'Balance correction%'`,
      rangeFrom ? sql`(${customerCreditsTable.createdAt} AT TIME ZONE 'Africa/Kampala')::date >= ${rangeFrom}::date` : sql`true`,
      rangeTo ? sql`(${customerCreditsTable.createdAt} AT TIME ZONE 'Africa/Kampala')::date <= ${rangeTo}::date` : sql`true`,
    ));
  const totalRefunds = Number(refundRow?.total ?? 0);

  const totalRevenue = totalEggRevenue + totalEggSalesRevenue + totalBirdSalesRevenue + totalCullRevenue + totalPooRevenue;
  // Ingredient purchases are already captured in Other Expenses, so totalExpenses
  // uses only the recorded expenses to avoid double-counting feed ingredients
  const totalExpenses = totalOtherExpenses;
  const netProfit = totalRevenue - totalExpenses;
  const totalActualEggs = finDaily.reduce((sum, r) => sum + (r.eggsCollected ?? 0), 0);

  const endWeek = flock?.endOfCycleWeek ?? 80;
  let fullCycleProjectedEggs = 0;
  for (let w = 1; w <= endWeek; w++) {
    fullCycleProjectedEggs += (getLayerProductionPct(flock?.breed, w) / 100) * currentLiveBirds * 7;
  }

  let fullCycleProjectedFeedCost = 0;
  if (ingredientRows.length > 0 && flock) {
    const phaseMixSizes2: Record<string, number> = {
      preStarter: 0, starter: 0, grower: 0, developer: 0, preLayer: 0, prePeak: 0, layer1: 0, layer2: 0
    };
    const phaseMixCosts2: Record<string, number> = {
      preStarter: 0, starter: 0, grower: 0, developer: 0, preLayer: 0, prePeak: 0, layer1: 0, layer2: 0
    };
    const phaseColumnsLocal = ["preStarter", "starter", "grower", "developer", "preLayer", "prePeak", "layer1", "layer2"] as const;
    for (const ing of ingredientRows) {
      for (const phase of phaseColumnsLocal) {
        const qty = (ing[phase] as number) ?? 0;
        phaseMixSizes2[phase] += qty;
        phaseMixCosts2[phase] += qty * ing.pricePerKgUgx;
      }
    }
    const phaseKeyMap2: Record<string, string> = {
      "prestarter": "preStarter", "starter": "starter", "grower": "grower",
      "developer": "developer", "prelayer": "preLayer", "prepeak": "prePeak",
      "layer1": "layer1", "layer2": "layer2",
    };
    for (let w = 1; w <= endWeek; w++) {
      // Use midpoint of display week w (w-0.5 backend ageWeeks) for accurate
      // phase classification: week 1 → Pre Starter, week 2 → Starter, etc.
      const ageWeeks = w - 0.5;
      const feedPerBirdDay = getIsaFeedPerBirdKg(ageWeeks);
      const weekFeed = feedPerBirdDay * currentLiveBirds * 7;
      const phase = getFeedPhase(ageWeeks);
      const phaseKey = phaseKeyMap2[phase.toLowerCase().replace(/\s/g, "")] ?? "starter";
      const mixSize = phaseMixSizes2[phaseKey] ?? 0;
      const mixCost = phaseMixCosts2[phaseKey] ?? 0;
      const costPerKg = mixSize > 0 ? mixCost / mixSize : 0;
      fullCycleProjectedFeedCost += weekFeed * costPerKg;
    }
  }

  const profitMarginPct = flock?.profitMarginPct ?? 0.3;

  // Spread total actual expenses over expected full-cycle egg production.
  // Using actual eggs so far as the denominator causes inflated prices early in
  // the cycle because rearing costs are huge but eggs are few — dividing by
  // projected total eggs gives a realistic per-egg cost at any point in the cycle.
  const totalProjectedEggs = fullCycleProjectedEggs;
  // For a chosen date range, cost per egg = that period's expenses ÷ eggs collected in it.
  const costPerEgg = ranged
    ? (totalActualEggs > 0 ? totalExpenses / totalActualEggs : 0)
    : fullCycleProjectedEggs > 0
      ? totalExpenses / fullCycleProjectedEggs
      : 0;
  const suggestedPricePerEgg = costPerEgg * (1 + profitMarginPct);
  const breakEvenPricePerTray = costPerEgg * 30;
  const suggestedPricePerTray = breakEvenPricePerTray * (1 + profitMarginPct);

  const marketPricePerTray = flock?.avgMarketEggPriceTray ?? 12000;
  const marketVsSuggestedDiff = marketPricePerTray - suggestedPricePerTray;

  function addDaysToDate(dateStr: string, days: number): string {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  }

  let nextNcdIbDate: string | null = null;
  let nextDewormingDate: string | null = null;

  if (flock) {
    // Derive recurring reminders from the actual vaccination schedule table so
    // this banner always agrees with the Vaccination Calendar — instead of a
    // separate hardcoded cycle that could drift out of sync with it.
    // Overdue (not-yet-checked-off) doses are already surfaced by the "missed"
    // banner, so this picks the next dose that is not yet overdue.
    const todayStr = new Date().toISOString().split("T")[0];
    const vaccRows = await db
      .select()
      .from(vaccinationsTable)
      .where(eq(vaccinationsTable.flockId, flock.id))
      .orderBy(asc(vaccinationsTable.dayOffset));

    const nextNcd = vaccRows.find(
      (v) => !v.done && v.vaccine === "Newcastle + IB" && addDaysToDate(flock.startDate, v.dayOffset - 1) >= todayStr
    );
    if (nextNcd) nextNcdIbDate = addDaysToDate(flock.startDate, nextNcd.dayOffset - 1);

    const nextDeworm = vaccRows.find(
      (v) => !v.done && v.vaccine === "Dewormer" && addDaysToDate(flock.startDate, v.dayOffset - 1) >= todayStr
    );
    if (nextDeworm) nextDewormingDate = addDaysToDate(flock.startDate, nextDeworm.dayOffset - 1);
  }

  // Build daily financials for profit breakdown panels
  // Expenses = only actual recorded expenses (feed cost is "reference only" and excluded from P&L)
  const expByDate: Record<string, number> = {};
  for (const e of finExpenses) {
    expByDate[e.date] = (expByDate[e.date] ?? 0) + (e.amountUgx ?? 0);
  }
  const revByDate: Record<string, number> = {};
  for (const r of finDaily) {
    revByDate[r.date] = (revByDate[r.date] ?? 0) + (r.eggRevenueUgx ?? 0) + (r.cullRevenueUgx ?? 0) + (r.pooRevenueUgx ?? 0);
  }
  for (const s of finEggSales) {
    revByDate[s.date] = (revByDate[s.date] ?? 0) + (s.totalUgx ?? 0);
  }
  for (const s of finBirdSales) {
    revByDate[s.date] = (revByDate[s.date] ?? 0) + (s.totalUgx ?? 0);
  }
  const allFinDates = new Set([...finDaily.map(r => r.date), ...finExpenses.map(e => e.date), ...finEggSales.map(s => s.date), ...finBirdSales.map(s => s.date)]);
  const dailyFinancials = Array.from(allFinDates).sort().map(date => {
    const revenue = revByDate[date] ?? 0;
    const expenses = expByDate[date] ?? 0;
    return { date, revenue, expenses, profit: revenue - expenses };
  });

  const payload = GetSummaryResponse.parse({
    totalFeedCost,
    totalOtherExpenses,
    totalExpenses,
    totalProjectedEggs,
    totalActualEggs,
    totalEggRevenue,
    totalEggSalesRevenue,
    totalBirdSalesRevenue,
    totalCullRevenue,
    totalPooRevenue,
    totalRevenue,
    totalRefunds,
    netProfit,
    costPerEgg,
    suggestedPricePerEgg,
    suggestedPricePerTray,
    breakEvenPricePerTray,
    mortalityRate,
    currentLiveBirds,
    flockAgeWeeks,
    flockStartDate: flock?.startDate ?? null,
    currentFeedPhase,
    dailyFeedRequirementKg,
    expectedBodyWeightG,
    projectedEggsPerDay,
    marketPricePerTray,
    profitMarginPct,
    marketVsSuggestedDiff,
    nextNcdIbDate,
    nextDewormingDate,
  });

  const fullPayload = { ...payload, dailyFinancials, periodFrom: rangeFrom, periodTo: rangeTo };
  if (!ranged) summaryCache.set(cacheKey, fullPayload);
  res.setHeader("Cache-Control", "no-store");
  res.json(fullPayload);
});

export default router;
