import { pgTable, text, serial, integer, real, date, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { farmsTable } from "./farms";

export const flocksTable = pgTable("flocks", {
  id: serial("id").primaryKey(),
  farmId: integer("farm_id").notNull().references(() => farmsTable.id),
  name: text("name").notNull().default("Flock A"),
  numberOfBirds: integer("number_of_birds").notNull().default(204),
  startDate: date("start_date").notNull(),
  profitMarginPct: real("profit_margin_pct").notNull().default(0.3),
  avgMarketEggPriceTray: real("avg_market_egg_price_tray").notNull().default(12000),
  expectedSalePriceSpentHen: real("expected_sale_price_spent_hen").notNull().default(12000),
  endOfCycleWeek: integer("end_of_cycle_week").notNull().default(80),
  floorSpaceSqm: real("floor_space_sqm").default(18.36),
  feeders: integer("feeders").default(5),
  drinkers: integer("drinkers").default(3),
  nestBoxes: integer("nest_boxes").default(41),
  feedFormulaPreset: text("feed_formula_preset").default("klc5"),
  birdType: text("bird_type").notNull().default("layer"),
  breed: text("breed").notNull().default("isa_brown"),
  targetHarvestWeightG: integer("target_harvest_weight_g").default(2000),
  pricePerKgLiveWeightUgx: real("price_per_kg_live_weight_ugx").default(7000),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertFlockSchema = createInsertSchema(flocksTable).omit({ id: true, createdAt: true });
export type InsertFlock = z.infer<typeof insertFlockSchema>;
export type Flock = typeof flocksTable.$inferSelect;

// Keep legacy export alias so existing backend code compiles during migration
export { flocksTable as flockTable };
