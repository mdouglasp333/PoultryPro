import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import {
  db,
  flocksTable,
  dailyRecordsTable,
  expensesTable,
  broilerSalesTable,
  eggSalesTable,
  birdSalesTable,
  balancesTable,
} from "@workspace/db";
import { sql } from "drizzle-orm";
import { TRANSFER_CATEGORY } from "../lib/flock-transfers";

const router: IRouter = Router();

router.get("/farm-financial-summary", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) {
    res.status(400).json({ error: "No farm associated with this user" });
    return;
  }

  const flocks = await db
    .select()
    .from(flocksTable)
    .where(eq(flocksTable.farmId, farmId));

  const results = await Promise.all(
    flocks.map(async (flock) => {
      const isBroiler = flock.birdType === "broiler";

      let totalRevenue = 0;

      if (!isBroiler) {
        const [dailyRev] = await db
          .select({
            total: sql<number>`COALESCE(SUM(egg_revenue_ugx),0) + COALESCE(SUM(cull_revenue_ugx),0) + COALESCE(SUM(poo_revenue_ugx),0)`,
          })
          .from(dailyRecordsTable)
          .where(eq(dailyRecordsTable.flockId, flock.id));

        const [eggSalesRev] = await db
          .select({ total: sql<number>`COALESCE(SUM(amount_paid_ugx),0)` })
          .from(eggSalesTable)
          .where(eq(eggSalesTable.flockId, flock.id));

        const [birdSalesRev] = await db
          .select({ total: sql<number>`COALESCE(SUM(amount_paid_ugx),0)` })
          .from(birdSalesTable)
          .where(eq(birdSalesTable.flockId, flock.id));

        totalRevenue = Number(dailyRev?.total ?? 0)
          + Number(eggSalesRev?.total ?? 0)
          + Number(birdSalesRev?.total ?? 0);
      } else {
        const [rev] = await db
          .select({
            total: sql<number>`COALESCE(SUM(total_revenue_ugx),0)`,
          })
          .from(broilerSalesTable)
          .where(eq(broilerSalesTable.flockId, flock.id));
        totalRevenue = Number(rev?.total ?? 0);
      }

      const [exp] = await db
        .select({
          total: sql<number>`COALESCE(SUM(amount_ugx),0)`,
        })
        .from(expensesTable)
        .where(eq(expensesTable.flockId, flock.id));
      const totalExpenses = Number(exp?.total ?? 0);
      // Donations this flock gave to other flocks (internal moves of money).
      const [tr] = await db
        .select({ total: sql<number>`COALESCE(SUM(amount_ugx),0)` })
        .from(expensesTable)
        .where(and(eq(expensesTable.flockId, flock.id), eq(expensesTable.category, TRANSFER_CATEGORY)));
      const transfersOutUgx = Number(tr?.total ?? 0);

      return {
        flockId: flock.id,
        flockName: flock.name,
        birdType: flock.birdType ?? "layer",
        startDate: flock.startDate,
        isActive: flock.isActive,
        numberOfBirds: flock.numberOfBirds,
        totalRevenue,
        totalExpenses,
        transfersOutUgx,
        netProfit: totalRevenue - totalExpenses,
      };
    })
  );

  // Farm-wide totals leave out donations between flocks — the money is still
  // on the farm, and it's counted when the receiving flock spends it.
  const farmRevenue = results.reduce((s, r) => s + r.totalRevenue, 0);
  const farmExpenses = results.reduce((s, r) => s + r.totalExpenses - r.transfersOutUgx, 0);
  const farmTotal = {
    totalRevenue: farmRevenue,
    totalExpenses: farmExpenses,
    netProfit: farmRevenue - farmExpenses,
  };

  const [cashBalance] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${balancesTable.balanceUgx}), 0)`,
    })
    .from(balancesTable)
    .where(eq(balancesTable.farmId, farmId));

  res.json({
    flocks: results,
    farmTotal: {
      ...farmTotal,
      cashAtHand: Number(cashBalance?.total ?? 0),
    },
  });
});

export default router;
