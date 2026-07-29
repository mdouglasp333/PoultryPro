import { pgTable, serial, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { flocksTable } from "./flock";

export const eggProductionTable = pgTable("egg_production", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").references(() => flocksTable.id),
  week: integer("week").notNull(),
  productionPct: real("production_pct").notNull().default(0),
  actualEggs: real("actual_eggs").default(0),
});

export const insertEggProductionSchema = createInsertSchema(eggProductionTable).omit({ id: true, flockId: true });
export type InsertEggProduction = z.infer<typeof insertEggProductionSchema>;
export type EggProduction = typeof eggProductionTable.$inferSelect;
