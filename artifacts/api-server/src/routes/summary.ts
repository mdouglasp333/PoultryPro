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

function getProductionPct(week: number): number {
  if (week < 20) return 0;
  if (week <= 22) return (week - 19) * 20;
  if (week <= 26) return 60 + (week - 22) * 5;
  if (week <= 30) return 80 + (week - 26) * 2.5;
  if (week <= 40) return 90;
  if (week <= 60) return 90 - (week - 40) * 0.5;
  if (week <= 80) return 80 - (week - 60) * 0.5;
  return 70;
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

  const totalExpenses = totalFeedCost + totalOtherExpenses;
  const netProfit = totalRevenue - totalExpenses;

  // Egg stats
  const totalProjectedEggs = eggRows.reduce((sum, r) => {
    const pct = getProductionPct(r.week) / 100;
    const birds = currentLiveBirds;
    return sum + pct * birds * 7;
  }, 0);
  const totalActualEggs = dailyRows.reduce((sum, r) => sum + (r.eggsCollected ?? 0), 0);

  const costPerEgg = totalActualEggs > 0 ? totalExpenses / totalActualEggs : 0;
  const profitMarginPct = flock?.profitMarginPct ?? 0.3;
  const suggestedPricePerEgg = costPerEgg * (1 + profitMarginPct);
  const suggestedPricePerTray = suggestedPricePerEgg * 30;
  const breakEvenPricePerTray = costPerEgg * 30;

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
    })
  );
});

export default router;
