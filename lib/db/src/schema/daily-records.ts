import { pgTable, serial, date, real, text, timestamp, integer, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { flocksTable } from "./flock";

export const dailyRecordsTable = pgTable("daily_records", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").references(() => flocksTable.id),
  date: date("date").notNull(),
  feedConsumedKg: real("feed_consumed_kg").default(0),
  eggsCollected: real("eggs_collected").default(0),
  eggsSold: real("eggs_sold").default(0),
  eggRevenueUgx: real("egg_revenue_ugx").default(0),
  birdsCulledSold: real("birds_culled_sold").default(0),
  cullRevenueUgx: real("cull_revenue_ugx").default(0),
  pooRevenueUgx: real("poo_revenue_ugx").default(0),
  deadBirdsToday: real("dead_birds_today").default(0),
  brokenEggs: real("broken_eggs").default(0),
  feedCostUgx: real("feed_cost_ugx"),
  snapshotEggPricePerEgg: real("snapshot_egg_price_per_egg"),
  snapshotCullPricePerBird: real("snapshot_cull_price_per_bird"),
  snapshotFeedCostPerKg: real("snapshot_feed_cost_per_kg"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  unique("daily_records_date_flock_id_key").on(table.flockId, table.date),
]);

export const insertDailyRecordSchema = createInsertSchema(dailyRecordsTable).omit({ id: true, createdAt: true, updatedAt: true, flockId: true });
export type InsertDailyRecord = z.infer<typeof insertDailyRecordSchema>;
export type DailyRecord = typeof dailyRecordsTable.$inferSelect;
