import { pgTable, text, serial, integer, real, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const flockTable = pgTable("flock", {
  id: serial("id").primaryKey(),
  farmName: text("farm_name").notNull().default("Stephens Poultry Farm"),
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
});

export const insertFlockSchema = createInsertSchema(flockTable).omit({ id: true });
export type InsertFlock = z.infer<typeof insertFlockSchema>;
export type Flock = typeof flockTable.$inferSelect;
