import { Router, type IRouter } from "express";
import healthRouter from "./health";
import flockRouter from "./flock";
import dailyRecordsRouter from "./daily-records";
import expensesRouter from "./expenses";
import feedFormulationRouter from "./feed-formulation";
import eggProductionRouter from "./egg-production";
import vaccinationsRouter from "./vaccinations";
import summaryRouter from "./summary";

const router: IRouter = Router();

router.use(healthRouter);
router.use(flockRouter);
router.use(dailyRecordsRouter);
router.use(expensesRouter);
router.use(feedFormulationRouter);
router.use(eggProductionRouter);
router.use(vaccinationsRouter);
router.use(summaryRouter);

export default router;
