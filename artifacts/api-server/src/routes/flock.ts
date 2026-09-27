import { Router, type IRouter } from "express";
import { and, eq, asc, sql } from "drizzle-orm";
import {
  db,
  flocksTable,
  dailyRecordsTable,
  expensesTable,
  eggProductionTable,
  vaccinationsTable,
  feedIngredientsTable,
} from "@workspace/db";
import {
  GetFlockResponse,
  UpdateFlockBody,
  UpdateFlockResponse,
} from "@workspace/api-zod";
import { requireRole } from "../middlewares/authMiddleware";
import { ensureDefaultFeedIngredients } from "../lib/seed";
import { vaccinationCache } from "./vaccinations";
import { summaryCache } from "./summary";

const router: IRouter = Router();

/** GET /active-flock — return id + name of the currently active flock */
router.get("/active-flock", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(404).json({ error: "No active flock" });
    return;
  }
  const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
  if (!flock) {
    res.status(404).json({ error: "Active flock not found" });
    return;
  }
  res.json({
    id: flock.id,
    name: flock.name,
    farmId: flock.farmId,
    numberOfBirds: flock.numberOfBirds,
    startDate: flock.startDate,
    birdType: flock.birdType ?? "layer",
    breed: flock.breed ?? "isa_brown",
    feedFormulaPreset: flock.feedFormulaPreset ?? "klc5",
    targetHarvestWeightG: flock.targetHarvestWeightG ?? 2000,
    pricePerKgLiveWeightUgx: flock.pricePerKgLiveWeightUgx ?? 7000,
  });
});

/** POST /active-flock — switch the active flock */
router.post("/active-flock", async (req, res): Promise<void> => {
  const { flockId } = req.body as { flockId: number };
  if (!flockId || typeof flockId !== "number") {
    res.status(400).json({ error: "flockId is required" });
    return;
  }

  const farmId = req.user?.farmId;
  const filter = farmId
    ? and(eq(flocksTable.id, flockId), eq(flocksTable.farmId, farmId))
    : eq(flocksTable.id, flockId);

  const [flock] = await db.select().from(flocksTable).where(filter).limit(1);
  if (!flock) {
    res.status(404).json({ error: "Flock not found or not in your farm" });
    return;
  }

  req.session.activeFlockId = flock.id;
  req.activeFlockId = flock.id;
  res.json({ id: flock.id, name: flock.name });
});

/** GET /flocks — list all flocks for the current farm */
router.get("/flocks", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) {
    res.status(400).json({ error: "No farm associated with this user" });
    return;
  }

  const rows = await db
    .select()
    .from(flocksTable)
    .where(eq(flocksTable.farmId, farmId))
    .orderBy(asc(flocksTable.id));

  res.json(rows.map((f) => ({
    id: f.id,
    name: f.name,
    numberOfBirds: f.numberOfBirds,
    startDate: f.startDate,
    isActive: f.isActive,
    createdAt: f.createdAt,
    birdType: f.birdType ?? "layer",
    breed: f.breed ?? "isa_brown",
  })));
});

/** POST /flocks — create a new flock for the current farm */
router.post("/flocks", requireRole("admin", "manager"), async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) {
    res.status(400).json({ error: "No farm associated with this user" });
    return;
  }

  const body = req.body as {
    name: string;
    numberOfBirds?: number;
    startDate: string;
    birdType?: string;
    breed?: string;
    targetHarvestWeightG?: number;
    pricePerKgLiveWeightUgx?: number;
    profitMarginPct?: number;
    avgMarketEggPriceTray?: number;
    expectedSalePriceSpentHen?: number;
    endOfCycleWeek?: number;
  };

  if (!body.name || !body.startDate) {
    res.status(400).json({ error: "name and startDate are required" });
    return;
  }

  const isBroiler = body.birdType === "broiler";

  const flock = await db.transaction(async (tx) => {
    const [created] = await tx.insert(flocksTable).values({
      farmId,
      name: body.name,
      numberOfBirds: body.numberOfBirds ?? 200,
      startDate: body.startDate,
      birdType: body.birdType ?? "layer",
      breed: isBroiler ? "isa_brown" : (body.breed === "lohmann_sandy" ? "lohmann_sandy" : "isa_brown"),
      targetHarvestWeightG: body.targetHarvestWeightG ?? 2000,
      pricePerKgLiveWeightUgx: body.pricePerKgLiveWeightUgx ?? 7000,
      profitMarginPct: body.profitMarginPct ?? 0.3,
      avgMarketEggPriceTray: body.avgMarketEggPriceTray ?? 12000,
      expectedSalePriceSpentHen: body.expectedSalePriceSpentHen ?? 12000,
      endOfCycleWeek: isBroiler ? 8 : (body.endOfCycleWeek ?? 80),
      isActive: true,
    }).returning();

    await tx.execute(sql`
      INSERT INTO balances (farm_id, flock_id, fund_source, balance_ugx)
      VALUES (${farmId}, ${created.id}, 'cash_at_hand', 0),
             (${farmId}, ${created.id}, 'donation_fund', 0)
    `);
    return created;
  });

  // Seed default feed ingredients for the new flock (layers only)
  if (!isBroiler) ensureDefaultFeedIngredients().catch(() => {});

  // Auto-switch to the new flock
  req.session.activeFlockId = flock.id;
  req.activeFlockId = flock.id;

  res.status(201).json({
    id: flock.id,
    name: flock.name,
    numberOfBirds: flock.numberOfBirds,
    startDate: flock.startDate,
    birdType: flock.birdType,
    breed: flock.breed,
    isActive: flock.isActive,
  });
});

/** DELETE /flocks/:id/permanent — permanently delete a flock and all its data */
router.delete("/flocks/:id/permanent", requireRole("admin"), async (req, res): Promise<void> => {
  const flockId = parseInt(req.params.id, 10);
  const farmId = req.user?.farmId;

  if (!farmId) {
    res.status(400).json({ error: "No farm associated with this user" });
    return;
  }

  const [existing] = await db
    .select()
    .from(flocksTable)
    .where(and(eq(flocksTable.id, flockId), eq(flocksTable.farmId, farmId)))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Flock not found" });
    return;
  }

  // Delete related records that don't have CASCADE (broiler tables cascade automatically)
  await db.delete(dailyRecordsTable).where(eq(dailyRecordsTable.flockId, flockId));
  await db.delete(eggProductionTable).where(eq(eggProductionTable.flockId, flockId));
  await db.delete(expensesTable).where(eq(expensesTable.flockId, flockId));
  await db.delete(vaccinationsTable).where(eq(vaccinationsTable.flockId, flockId));
  await db.delete(feedIngredientsTable).where(eq(feedIngredientsTable.flockId, flockId));

  // Delete the flock (broiler_daily_records and broiler_sales cascade automatically)
  await db.delete(flocksTable).where(and(eq(flocksTable.id, flockId), eq(flocksTable.farmId, farmId)));

  if (req.session?.activeFlockId === flockId) {
    req.session.activeFlockId = undefined;
  }

  res.sendStatus(204);
});

/** DELETE /flocks/:id — archive a flock (deactivate) */
router.delete("/flocks/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const flockId = parseInt(req.params.id, 10);
  const farmId = req.user?.farmId;

  if (!farmId) {
    res.status(400).json({ error: "No farm associated with this user" });
    return;
  }

  const [existing] = await db
    .select()
    .from(flocksTable)
    .where(and(eq(flocksTable.id, flockId), eq(flocksTable.farmId, farmId)))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Flock not found" });
    return;
  }

  await db.update(flocksTable).set({ isActive: false }).where(and(eq(flocksTable.id, flockId), eq(flocksTable.farmId, farmId)));

  if (req.session?.activeFlockId === flockId) {
    req.session.activeFlockId = undefined;
  }

  res.sendStatus(204);
});

/** GET /flock — return the active flock config (for Settings page) */
router.get("/flock", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(404).json({ error: "No active flock configured" });
    return;
  }

  const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
  if (!flock) {
    res.status(404).json({ error: "Flock not found" });
    return;
  }

  res.json(GetFlockResponse.parse(flock));
});

/** PUT /flock — update the active flock config (for Settings page) */
router.put("/flock", async (req, res): Promise<void> => {
  const parsed = UpdateFlockBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid flock body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(400).json({ error: "No active flock" });
    return;
  }

  const [row] = await db
    .update(flocksTable)
    .set(parsed.data)
    .where(eq(flocksTable.id, flockId))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Flock not found" });
    return;
  }

  // Invalidate caches that depend on flock settings (e.g. startDate changes affect vaccination due dates)
  const cacheKey = String(flockId);
  vaccinationCache.delete(cacheKey);
  summaryCache.delete(cacheKey);

  res.json(UpdateFlockResponse.parse(row));
});

export default router;
