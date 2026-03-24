import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import flockRouter from "./flock";
import dailyRecordsRouter from "./daily-records";
import expensesRouter from "./expenses";
import feedFormulationRouter from "./feed-formulation";
import eggProductionRouter from "./egg-production";
import vaccinationsRouter from "./vaccinations";
import summaryRouter from "./summary";
import { requireAuth, requireRole } from "../middlewares/authMiddleware";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);

const protectedRouter: IRouter = Router();
protectedRouter.use(requireAuth);

// 'user' role can only mutate daily-records; block writes to everything else
protectedRouter.use((req, res, next) => {
  const isWrite = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
  const isDailyRecord = req.path.startsWith("/daily-records");
  if (isWrite && !isDailyRecord && req.user?.role === "user") {
    res.status(403).json({ error: "Insufficient permissions" });
    return;
  }
  next();
});

protectedRouter.use(flockRouter);
protectedRouter.use(summaryRouter);
protectedRouter.use(dailyRecordsRouter);
protectedRouter.use(expensesRouter);
protectedRouter.use(feedFormulationRouter);
protectedRouter.use(eggProductionRouter);
protectedRouter.use(vaccinationsRouter);
router.use(protectedRouter);

export default router;
