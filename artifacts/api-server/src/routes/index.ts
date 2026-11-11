import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import flockRouter from "./flock";
import farmsRouter from "./farms";
import dailyRecordsRouter from "./daily-records";
import expensesRouter from "./expenses";
import feedFormulationRouter from "./feed-formulation";
import eggProductionRouter from "./egg-production";
import vaccinationsRouter from "./vaccinations";
import treatmentsRouter from "./treatments";
import summaryRouter from "./summary";
import broilerRecordsRouter from "./broiler-records";
import broilerSummaryRouter from "./broiler-summary";
import broilerSalesRouter from "./broiler-sales";
import eggSalesRouter from "./egg-sales";
import eggStockRouter from "./egg-stock";
import birdSalesRouter from "./bird-sales";
import farmFinancialSummaryRouter from "./farm-financial-summary";
import inventoryRouter from "./inventory";
import customersRouter from "./customers";
import transactionsRouter from "./transactions";
import loansRouter from "./loans";
import pushRouter, { publicPushRouter } from "./push";
import farmAdminRouter from "./farm-admin";
import creditFixRouter from "./credit-fix";
import { farmAccessGuard } from "../lib/farm-plans";
import { requireAuth, resolveActiveFlock } from "../middlewares/authMiddleware";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(publicPushRouter);

const protectedRouter: IRouter = Router();
protectedRouter.use(requireAuth);

// Resolve the active flock for the user (populates req.activeFlockId from session)
protectedRouter.use(resolveActiveFlock);

// Farms whose free trial ended (or that were paused) can read but not save.
protectedRouter.use(farmAccessGuard);

// 'user' role can only read+write daily-records; block everything else for writes,
// and block expenses entirely (read + write)
protectedRouter.use((req, res, next) => {
  if (req.user?.role !== "user") return next();
  const isDailyRecord = req.path.startsWith("/daily-records");
  const isExpenses = req.path.startsWith("/expenses");
  // Every role may turn vaccination reminders on/off for their own phone.
  const isPush = req.path.startsWith("/push");
  const isWrite = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
  if (isExpenses || (isWrite && !isDailyRecord && !isPush)) {
    res.status(403).json({ error: "Insufficient permissions" });
    return;
  }
  next();
});

protectedRouter.use(flockRouter);
protectedRouter.use(farmsRouter);
protectedRouter.use(summaryRouter);
protectedRouter.use(dailyRecordsRouter);
protectedRouter.use(expensesRouter);
protectedRouter.use(feedFormulationRouter);
protectedRouter.use(eggProductionRouter);
protectedRouter.use(vaccinationsRouter);
protectedRouter.use(treatmentsRouter);
protectedRouter.use(broilerRecordsRouter);
protectedRouter.use(broilerSummaryRouter);
protectedRouter.use(broilerSalesRouter);
protectedRouter.use(eggSalesRouter);
protectedRouter.use(eggStockRouter);
protectedRouter.use(birdSalesRouter);
protectedRouter.use(farmFinancialSummaryRouter);
protectedRouter.use(inventoryRouter);
protectedRouter.use(customersRouter);
protectedRouter.use(transactionsRouter);
protectedRouter.use(loansRouter);
protectedRouter.use(creditFixRouter);
protectedRouter.use(pushRouter);
protectedRouter.use(farmAdminRouter);
router.use(protectedRouter);

export default router;
