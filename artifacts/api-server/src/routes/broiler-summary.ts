import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, broilerDailyRecordsTable, flocksTable, expensesTable, broilerSalesTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/broiler-summary", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const [flock] = await db
    .select()
    .from(flocksTable)
    .where(eq(flocksTable.id, flockId))
    .limit(1);

  if (!flock) { res.status(404).json({ error: "Flock not found" }); return; }

  const [records, expenses, sales] = await Promise.all([
    db
      .select()
      .from(broilerDailyRecordsTable)
      .where(eq(broilerDailyRecordsTable.flockId, flockId))
      .orderBy(broilerDailyRecordsTable.date),
    db
      .select()
      .from(expensesTable)
      .where(eq(expensesTable.flockId, flockId))
      .orderBy(expensesTable.date),
    db
      .select({
        id: broilerSalesTable.id,
        date: broilerSalesTable.date,
        totalRevenueUgx: broilerSalesTable.totalRevenueUgx,
      })
      .from(broilerSalesTable)
      .where(eq(broilerSalesTable.flockId, flockId))
      .orderBy(broilerSalesTable.date),
  ]);

  const birdsStart = flock.numberOfBirds;

  const totalDeaths = records.reduce((s, r) => s + (r.deadBirdsToday ?? 0), 0);
  // Auto-calculate birds alive from start birds minus all deaths — consistent everywhere
  const birdsAlive = birdsStart - totalDeaths;

  const mortalityRate = birdsStart > 0 ? (totalDeaths / birdsStart) * 100 : 0;

  const totalFeedKg = records.reduce((s, r) => s + (r.feedConsumedKg ?? 0), 0);
  const totalFeedCostUgx = records.reduce((s, r) => s + (r.feedCostUgx ?? 0), 0);

  const latestRecord = records[records.length - 1] ?? null;
  const latestWeightG = latestRecord?.avgLiveWeightG ?? 0;

  // FCR = total feed kg consumed / (birds alive * avg live weight kg)
  const totalLiveWeightKg = birdsAlive * (latestWeightG / 1000);
  const fcr = totalLiveWeightKg > 0 ? totalFeedKg / totalLiveWeightKg : 0;

  const targetWeightG    = (flock as any).targetHarvestWeightG ?? 2000;
  const pricePerKgUgx    = (flock as any).pricePerKgLiveWeightUgx ?? 7000;
  const profitMarginPct  = (flock as any).profitMarginPct ?? 0.3;

  // Estimated revenue = birds alive × TARGET weight × flock price
  // This gives the projected harvest revenue if all remaining birds reach target weight
  const estimatedRevenueUgx = birdsAlive * (targetWeightG / 1000) * pricePerKgUgx;

  // Actual revenue = sum of all recorded bird sales
  const totalActualRevenueUgx = sales.reduce((s, sale) => s + (sale.totalRevenueUgx ?? 0), 0);
  const hasSales = sales.length > 0;

  // Flock age in days — use EAT (UTC+3) calendar dates for accuracy
  const EAT_MS = 3 * 60 * 60 * 1000;
  const nowEAT   = new Date(Date.now() + EAT_MS);
  const startEAT = new Date(new Date(flock.startDate).getTime() + EAT_MS);
  const todayDay  = Date.UTC(nowEAT.getUTCFullYear(),   nowEAT.getUTCMonth(),   nowEAT.getUTCDate());
  const startDay  = Date.UTC(startEAT.getUTCFullYear(), startEAT.getUTCMonth(), startEAT.getUTCDate());
  const flockAgeDays = Math.max(0, Math.floor((todayDay - startDay) / 86400000));

  // Weight history for chart — include ALL records (even those without weight)
  const weightHistory = records.map(r => ({
    date: r.date,
    weightG: r.avgLiveWeightG ?? null,
    feedKg: r.feedConsumedKg ?? 0,
    birdsAlive: r.birdsAlive,
    deaths: r.deadBirdsToday ?? 0,
    feedCostUgx: r.feedCostUgx ?? 0,
  }));

  // Expenses (recorded in expenses table — feed cost is reference only, not in P&L)
  const totalOtherExpensesUgx = expenses.reduce((s, e) => s + (e.amountUgx ?? 0), 0);
  // totalCostUgx = feed + other expenses (full cost for pricing strategy)
  const totalCostUgx = totalFeedCostUgx + totalOtherExpensesUgx;

  // Net profit: actual revenue (sales) minus recorded expenses only
  // Feed cost is excluded — actual feed ingredient costs are captured in expenses
  const revenueForProfit = hasSales ? totalActualRevenueUgx : estimatedRevenueUgx;
  const netProfitUgx = revenueForProfit - totalOtherExpensesUgx;

  // Pricing strategy — cost per kg, break-even, suggested sell price
  const costPerKgUgx = totalLiveWeightKg > 0
    ? Math.round(totalCostUgx / totalLiveWeightKg)
    : 0;
  // Suggested sell price adds the desired profit margin on top of cost
  const suggestedPricePerKgUgx = Math.round(costPerKgUgx * (1 + profitMarginPct));
  const marketVsSuggestedDiff = pricePerKgUgx - suggestedPricePerKgUgx;

  // Expense breakdown by category
  const expensesByCategory: Record<string, number> = {};
  for (const e of expenses) {
    const cat = e.category ?? "Other";
    expensesByCategory[cat] = (expensesByCategory[cat] ?? 0) + (e.amountUgx ?? 0);
  }

  // Build daily financials for profit breakdown
  const salesByDate: Record<string, number> = {};
  for (const s of sales) {
    salesByDate[s.date] = (salesByDate[s.date] ?? 0) + (s.totalRevenueUgx ?? 0);
  }
  const expByDate: Record<string, number> = {};
  for (const e of expenses) {
    expByDate[e.date] = (expByDate[e.date] ?? 0) + (e.amountUgx ?? 0);
  }
  // Collect all unique dates from records, sales, expenses
  const allDates = new Set([
    ...records.map(r => r.date),
    ...sales.map(s => s.date),
    ...expenses.map(e => e.date),
  ]);
  const feedCostByDate: Record<string, number> = {};
  for (const r of records) {
    feedCostByDate[r.date] = (feedCostByDate[r.date] ?? 0) + (r.feedCostUgx ?? 0);
  }
  const dailyFinancials = Array.from(allDates).sort().map(date => {
    const revenue = salesByDate[date] ?? 0;
    // Expenses = only actual recorded expenses; feed cost is "reference only" and excluded from P&L
    const exp = expByDate[date] ?? 0;
    return { date, revenue, expenses: exp, profit: revenue - exp };
  });

  res.json({
    birdsStart,
    birdsAlive,
    totalDeaths,
    mortalityRate: Math.round(mortalityRate * 100) / 100,
    totalFeedKg: Math.round(totalFeedKg * 100) / 100,
    totalFeedCostUgx: Math.round(totalFeedCostUgx),
    totalOtherExpensesUgx: Math.round(totalOtherExpensesUgx),
    totalCostUgx: Math.round(totalCostUgx),
    estimatedRevenueUgx: Math.round(estimatedRevenueUgx),
    totalActualRevenueUgx: Math.round(totalActualRevenueUgx),
    hasSales,
    netProfitUgx: Math.round(netProfitUgx),
    latestWeightG: latestWeightG ?? 0,
    targetWeightG,
    weightProgress: targetWeightG > 0 ? Math.min(100, Math.round((latestWeightG / targetWeightG) * 100)) : 0,
    fcr: Math.round(fcr * 100) / 100,
    pricePerKgUgx,
    profitMarginPct,
    costPerKgUgx,
    suggestedPricePerKgUgx,
    marketVsSuggestedDiff,
    flockAgeDays,
    recordCount: records.length,
    flockName: flock.name,
    startDate: flock.startDate,
    weightHistory,
    expenses: expenses.map(e => ({
      id: e.id,
      date: e.date,
      category: e.category,
      amountUgx: e.amountUgx,
      notes: e.notes ?? "",
    })),
    expensesByCategory,
    sales: sales.map(s => ({
      id: s.id,
      date: s.date,
      birdsQty: s.birdsQty,
      avgWeightKg: s.avgWeightKg,
      pricePerKgUgx: s.pricePerKgUgx,
      totalRevenueUgx: s.totalRevenueUgx,
      notes: s.notes ?? "",
    })),
    dailyFinancials,
  });
});

export default router;
