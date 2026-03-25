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
import summaryRouter from "./summary";
import { requireAuth, resolveActiveFlock } from "../middlewares/authMiddleware";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);

const protectedRouter: IRouter = Router();
protectedRouter.use(requireAuth);

// Resolve the active flock for the user (populates req.activeFlockId from session)
protectedRouter.use(resolveActiveFlock);

// 'user' role can read+write daily-records and mark vaccinations done;
// block expenses entirely and all other writes
protectedRouter.use((req, res, next) => {
  if (req.user?.role !== "user") return next();
  const isDailyRecord = req.path.startsWith("/daily-records");
  const isVaccination = req.path.startsWith("/vaccination-schedule");
  const isExpenses = req.path.startsWith("/expenses");
  const isWrite = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
  if (isExpenses || (isWrite && !isDailyRecord && !isVaccination)) {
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
router.use(protectedRouter);

export default router;
