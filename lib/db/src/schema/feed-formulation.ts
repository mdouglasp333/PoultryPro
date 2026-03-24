import { pgTable, serial, text, real, timestamp, integer, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { flocksTable } from "./flock";

export const feedIngredientsTable = pgTable("feed_ingredients", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").references(() => flocksTable.id),
  name: text("name").notNull(),
  pricePerKgUgx: real("price_per_kg_ugx").notNull(),
  preStarter: real("pre_starter").default(0),
  starter: real("starter").default(0),
  grower: real("grower").default(0),
  developer: real("developer").default(0),
  preLayer: real("pre_layer").default(0),
  prePeak: real("pre_peak").default(0),
  layer1: real("layer1").default(0),
  layer2: real("layer2").default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  unique("feed_ingredients_name_flock_unique").on(table.name, table.flockId),
]);

export const insertFeedIngredientSchema = createInsertSchema(feedIngredientsTable).omit({ id: true, updatedAt: true, flockId: true });
export type InsertFeedIngredient = z.infer<typeof insertFeedIngredientSchema>;
export type FeedIngredient = typeof feedIngredientsTable.$inferSelect;
