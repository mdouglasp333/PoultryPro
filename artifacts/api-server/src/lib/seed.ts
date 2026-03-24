import { db, flocksTable, farmsTable, usersTable, dailyRecordsTable, expensesTable, eggProductionTable, vaccinationsTable, feedIngredientsTable } from "@workspace/db";
import { eq, isNull } from "drizzle-orm";
import { sql } from "drizzle-orm";

const DEFAULT_INGREDIENTS = [
  { name: "Galdus Layer",     pricePerKgUgx: 3680, preStarter: 11, starter: 0,  grower: 0,  developer: 0,   preLayer: 0,   prePeak: 0,   layer1: 0,   layer2: 0   },
  { name: "KBC 30/35",        pricePerKgUgx: 3900, preStarter: 0,  starter: 50, grower: 50, developer: 0,   preLayer: 0,   prePeak: 0,   layer1: 0,   layer2: 0   },
  { name: "KLC 5",            pricePerKgUgx: 4260, preStarter: 0,  starter: 0,  grower: 0,  developer: 50,  preLayer: 50,  prePeak: 50,  layer1: 50,  layer2: 50  },
  { name: "Broken Maize",     pricePerKgUgx: 1200, preStarter: 0,  starter: 76, grower: 87, developer: 260, preLayer: 50,  prePeak: 50,  layer1: 40,  layer2: 30  },
  { name: "Maize Bran",       pricePerKgUgx:  850, preStarter: 0,  starter: 17, grower: 30, developer: 110, preLayer: 180, prePeak: 100, layer1: 70,  layer2: 60  },
  { name: "Soya Cake",        pricePerKgUgx: 2900, preStarter: 0,  starter: 0,  grower: 0,  developer: 180, preLayer: 100, prePeak: 70,  layer1: 60,  layer2: 60  },
  { name: "Sun Flower",       pricePerKgUgx: 1400, preStarter: 0,  starter: 0,  grower: 0,  developer: 100, preLayer: 70,  prePeak: 60,  layer1: 50,  layer2: 50  },
  { name: "Limestone/Shells", pricePerKgUgx:  600, preStarter: 0,  starter: 0,  grower: 0,  developer: 60,  preLayer: 80,  prePeak: 110, layer1: 120, layer2: 117 },
];

export async function ensureDefaultFeedIngredients(): Promise<void> {
  const flocks = await db.select().from(flocksTable);
  for (const flock of flocks) {
    const existing = await db.select().from(feedIngredientsTable).where(eq(feedIngredientsTable.flockId, flock.id)).limit(1);
    if (existing.length === 0) {
      await db.insert(feedIngredientsTable).values(
        DEFAULT_INGREDIENTS.map(ing => ({ ...ing, flockId: flock.id }))
      );
      console.log(`[seed] Seeded default feed ingredients for flock ${flock.id} (${flock.name})`);
    }
  }
}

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
