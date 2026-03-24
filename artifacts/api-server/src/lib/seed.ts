import { db, flocksTable, farmsTable, usersTable, dailyRecordsTable, expensesTable, eggProductionTable, vaccinationsTable, feedIngredientsTable } from "@workspace/db";
import { eq, isNull } from "drizzle-orm";
import { sql } from "drizzle-orm";

export async function ensureDefaultFarmAndFlock(): Promise<void> {
  const existingFarms = await db.select().from(farmsTable).limit(1);
  if (existingFarms.length > 0) {
    // Already migrated — ensure session activeFlockId will be resolved dynamically
    return;
  }

  console.log("[seed] No farms found — running one-time migration...");

  // Read old flock table (legacy, still exists in DB)
  let oldFlockName = "Stephens Poultry Farm";
  let oldFlockData: Record<string, unknown> = {};
  try {
    const result = await db.execute(sql`SELECT * FROM flock LIMIT 1`);
    const rows = result.rows as Record<string, unknown>[];
    if (rows.length > 0) {
      oldFlockData = rows[0];
      oldFlockName = (oldFlockData.farm_name as string) ?? oldFlockName;
    }
  } catch {
    console.log("[seed] Old flock table not found, using defaults");
  }

  // Create default farm
  const slug = oldFlockName.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  const [farm] = await db.insert(farmsTable).values({
    name: oldFlockName,
    slug: slug || "default-farm",
  }).returning();

  console.log(`[seed] Created farm: ${farm.name} (id=${farm.id})`);

  // Create default flock from old data
  const startDate = (oldFlockData.start_date as string) ?? new Date().toISOString().split("T")[0];
  const [flock] = await db.insert(flocksTable).values({
    farmId: farm.id,
    name: "Flock A",
    numberOfBirds: (oldFlockData.number_of_birds as number) ?? 204,
    startDate,
    profitMarginPct: (oldFlockData.profit_margin_pct as number) ?? 0.3,
    avgMarketEggPriceTray: (oldFlockData.avg_market_egg_price_tray as number) ?? 12000,
    expectedSalePriceSpentHen: (oldFlockData.expected_sale_price_spent_hen as number) ?? 12000,
    endOfCycleWeek: (oldFlockData.end_of_cycle_week as number) ?? 80,
    floorSpaceSqm: (oldFlockData.floor_space_sqm as number) ?? 18.36,
    feeders: (oldFlockData.feeders as number) ?? 5,
    drinkers: (oldFlockData.drinkers as number) ?? 3,
    nestBoxes: (oldFlockData.nest_boxes as number) ?? 41,
    isActive: true,
  }).returning();

  console.log(`[seed] Created flock: ${flock.name} (id=${flock.id})`);

  // Assign all users to the default farm
  await db.update(usersTable).set({ farmId: farm.id }).where(isNull(usersTable.farmId));
  console.log("[seed] Assigned all users to default farm");

  // Assign all data records to the default flock
  await db.update(dailyRecordsTable).set({ flockId: flock.id }).where(isNull(dailyRecordsTable.flockId));
  await db.update(expensesTable).set({ flockId: flock.id }).where(isNull(expensesTable.flockId));
  await db.update(eggProductionTable).set({ flockId: flock.id }).where(isNull(eggProductionTable.flockId));
  await db.update(vaccinationsTable).set({ flockId: flock.id }).where(isNull(vaccinationsTable.flockId));
  await db.update(feedIngredientsTable).set({ flockId: flock.id }).where(isNull(feedIngredientsTable.flockId));

  console.log("[seed] Migration complete — all records assigned to default flock");
}
