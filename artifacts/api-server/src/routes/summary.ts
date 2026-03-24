import { Router, type IRouter } from "express";
import { db, flockTable, dailyRecordsTable, expensesTable, feedIngredientsTable, eggProductionTable } from "@workspace/db";
import { GetSummaryResponse } from "@workspace/api-zod";
import { asc } from "drizzle-orm";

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

function getFeedPerBirdKg(ageWeeks: number): number {
  if (ageWeeks < 1) return 0.011;
  if (ageWeeks < 2) return 0.019;
  if (ageWeeks < 3) return 0.026;
  if (ageWeeks < 4) return 0.032;
  if (ageWeeks < 5) return 0.038;
  if (ageWeeks < 6) return 0.043;
  if (ageWeeks < 7) return 0.049;
  if (ageWeeks < 8) return 0.053;
  if (ageWeeks < 12) return 0.060;
  if (ageWeeks < 16) return 0.075;
  if (ageWeeks < 18) return 0.090;
  if (ageWeeks < 20) return 0.100;
  return 0.110;
}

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

router.get("/summary", async (_req, res): Promise<void> => {
  const [flockRows, dailyRows, expenseRows, ingredientRows, eggRows] = await Promise.all([
    db.select().from(flockTable).limit(1),
    db.select().from(dailyRecordsTable).orderBy(asc(dailyRecordsTable.date)),
    db.select().from(expensesTable),
    db.select().from(feedIngredientsTable),
    db.select().from(eggProductionTable),
  ]);

  const flock = flockRows[0];

  // Flock metrics
  let flockAgeWeeks = 0;
  let currentLiveBirds = flock?.numberOfBirds ?? 0;
  let mortalityRate = 0;
  let dailyFeedRequirementKg = 0;
  let projectedEggsPerDay = 0;
  let currentFeedPhase = "N/A";

  if (flock) {
    const startDate = new Date(flock.startDate);
    const now = new Date();
    const daysPassed = Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
    flockAgeWeeks = daysPassed / 7;

    const totalDead = dailyRows.reduce((sum, r) => sum + (r.deadBirdsToday ?? 0), 0);
    currentLiveBirds = flock.numberOfBirds - totalDead;
    mortalityRate = flock.numberOfBirds > 0 ? totalDead / flock.numberOfBirds : 0;

    const feedPerBird = getFeedPerBirdKg(flockAgeWeeks);
    dailyFeedRequirementKg = feedPerBird * currentLiveBirds;
    currentFeedPhase = getFeedPhase(flockAgeWeeks);

    const currentWeek = Math.ceil(flockAgeWeeks);
    const pct = getProductionPct(currentWeek) / 100;
    projectedEggsPerDay = pct * currentLiveBirds;
  }

  // Feed cost from phases
  const phaseColumns: Array<keyof typeof ingredientRows[0]> = [
    "preStarter", "starter", "grower", "developer", "preLayer", "prePeak", "layer1", "layer2"
  ];

  // Calculate total feed cost from daily records (feed consumed * avg cost per kg)
  // Simplified: compute based on phase breakdown
  let totalFeedCost = 0;
  if (ingredientRows.length > 0) {
    const phaseMixSizes: Record<string, number> = {
      preStarter: 0, starter: 0, grower: 0, developer: 0, preLayer: 0, prePeak: 0, layer1: 0, layer2: 0
    };
    const phaseMixCosts: Record<string, number> = {
      preStarter: 0, starter: 0, grower: 0, developer: 0, preLayer: 0, prePeak: 0, layer1: 0, layer2: 0
    };

    for (const ing of ingredientRows) {
      for (const phase of phaseColumns) {
        const qty = (ing[phase] as number) ?? 0;
        phaseMixSizes[phase as string] += qty;
        phaseMixCosts[phase as string] += qty * ing.pricePerKgUgx;
      }
    }

    // For each daily record, estimate feed cost by phase
    for (const record of dailyRows) {
      if (!record.feedConsumedKg || !flock) continue;
      const recordDate = new Date(record.date);
      const startDate = new Date(flock.startDate);
      const dayOffset = Math.max(0, Math.floor((recordDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
      const weekOffset = dayOffset / 7;
      const phase = getFeedPhase(weekOffset);

      const phaseKey = phase.replace(" ", "").toLowerCase()
        .replace("prestarter", "preStarter")
        .replace("starter", "starter")
        .replace("grower", "grower")
        .replace("developer", "developer")
        .replace("prelayer", "preLayer")
        .replace("prepeak", "prePeak")
        .replace("layer1", "layer1")
        .replace("layer2", "layer2");

      const phaseKeyMap: Record<string, string> = {
        "prestarter": "preStarter",
        "starter": "starter",
        "grower": "grower",
        "developer": "developer",
        "prelayer": "preLayer",
        "prepeak": "prePeak",
        "layer1": "layer1",
        "layer2": "layer2",
      };
      const normalizedPhase = phaseKeyMap[phase.toLowerCase().replace(/\s/g, "")] ?? "starter";
      const mixSize = phaseMixSizes[normalizedPhase] ?? 0;
      const mixCost = phaseMixCosts[normalizedPhase] ?? 0;
      const costPerKg = mixSize > 0 ? mixCost / mixSize : 0;
      totalFeedCost += record.feedConsumedKg * costPerKg;
    }
  }

  // Other expenses
  const totalOtherExpenses = expenseRows.reduce((sum, e) => sum + (e.amountUgx ?? 0), 0);

  // Revenue
  const totalEggRevenue = dailyRows.reduce((sum, r) => sum + (r.eggRevenueUgx ?? 0), 0);
  const totalCullRevenue = dailyRows.reduce((sum, r) => sum + (r.cullRevenueUgx ?? 0), 0);
  const totalRevenue = totalEggRevenue + totalCullRevenue;

  // Total expenses = actual cash spent (other expenses only).
  // Feed cost is kept separately as a reference metric — ingredients are already captured in other expenses.
  const totalExpenses = totalOtherExpenses;
  const netProfit = totalRevenue - totalExpenses;

  // Egg stats — actual
  const totalActualEggs = dailyRows.reduce((sum, r) => sum + (r.eggsCollected ?? 0), 0);

  // Full-cycle projected eggs (all 80 weeks) — used for forward-looking pricing
  const endWeek = flock?.endOfCycleWeek ?? 80;
  let fullCycleProjectedEggs = 0;
  for (let w = 1; w <= endWeek; w++) {
    fullCycleProjectedEggs += (getProductionPct(w) / 100) * currentLiveBirds * 7;
  }

  // Full-cycle projected feed cost (all 80 weeks) — using feed rate per phase × cost/kg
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
      const ageWeeks = w; // week number = age in weeks
      const feedPerBirdDay = getFeedPerBirdKg(ageWeeks);
      const weekFeed = feedPerBirdDay * currentLiveBirds * 7;
      const phase = getFeedPhase(ageWeeks);
      const phaseKey = phaseKeyMap2[phase.toLowerCase().replace(/\s/g, "")] ?? "starter";
      const mixSize = phaseMixSizes2[phaseKey] ?? 0;
      const mixCost = phaseMixCosts2[phaseKey] ?? 0;
      const costPerKg = mixSize > 0 ? mixCost / mixSize : 0;
      fullCycleProjectedFeedCost += weekFeed * costPerKg;
    }
  }

  // Forward-looking pricing — based on projected full-cycle costs + current other expenses
  const profitMarginPct = flock?.profitMarginPct ?? 0.3;
  const projectedTotalCost = fullCycleProjectedFeedCost + totalOtherExpenses;
  const projectedCostPerEgg = fullCycleProjectedEggs > 0 ? projectedTotalCost / fullCycleProjectedEggs : 0;
  const projectedBreakEvenPerTray = projectedCostPerEgg * 30;
  const projectedSuggestedPricePerTray = projectedBreakEvenPerTray * (1 + profitMarginPct);

  // Actual-based pricing (once eggs are being sold)
  const totalProjectedEggs = fullCycleProjectedEggs; // keep for existing KPI card
  const costPerEgg = totalActualEggs > 0 ? totalExpenses / totalActualEggs : projectedCostPerEgg;
  const suggestedPricePerEgg = costPerEgg * (1 + profitMarginPct);
  const suggestedPricePerTray = projectedSuggestedPricePerTray; // always use projected for guidance
  const breakEvenPricePerTray = projectedBreakEvenPerTray;

  const marketPricePerTray = flock?.avgMarketEggPriceTray ?? 12000;
  const marketVsSuggestedDiff = marketPricePerTray - suggestedPricePerTray;

  // Recurring reminder dates (computed dynamically — not stored as calendar rows)
  function addDaysToDate(dateStr: string, days: number): string {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  }

  let nextNcdIbDate: string | null = null;
  let nextDewormingDate: string | null = null;

  if (flock) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const start = new Date(flock.startDate); start.setHours(0, 0, 0, 0);
    const daysFromStart = Math.floor((today.getTime() - start.getTime()) / 86400000);

    // NCD+IB: first recurring at day 160 (week 23, after week 15 dose at day 104), then every 56 days (8 weeks)
    let nextNcdDay = 160;
    while (nextNcdDay <= daysFromStart) nextNcdDay += 56;
    nextNcdIbDate = addDaysToDate(flock.startDate, nextNcdDay);

    // Deworming: first dose at day 48 (week 7), then every 91 days (3 months)
    let nextDewormDay = 48;
    while (nextDewormDay <= daysFromStart) nextDewormDay += 91;
    nextDewormingDate = addDaysToDate(flock.startDate, nextDewormDay);
  }

  res.json(
    GetSummaryResponse.parse({
      totalFeedCost,
      totalOtherExpenses,
      totalExpenses,
      totalProjectedEggs,
      totalActualEggs,
      totalEggRevenue,
      totalCullRevenue,
      totalRevenue,
      netProfit,
      costPerEgg,
      suggestedPricePerEgg,
      suggestedPricePerTray,
      breakEvenPricePerTray,
      mortalityRate,
      currentLiveBirds,
      flockAgeWeeks,
      currentFeedPhase,
      dailyFeedRequirementKg,
      projectedEggsPerDay,
      marketPricePerTray,
      profitMarginPct,
      marketVsSuggestedDiff,
      nextNcdIbDate,
      nextDewormingDate,
    })
  );
});

export default router;
