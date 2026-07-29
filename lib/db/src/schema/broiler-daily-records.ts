import { pgTable, serial, integer, real, date, text, timestamp, unique } from "drizzle-orm/pg-core";
import { flocksTable } from "./flock";

export const broilerDailyRecordsTable = pgTable(
  "broiler_daily_records",
  {
    id: serial("id").primaryKey(),
    flockId: integer("flock_id").notNull().references(() => flocksTable.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    birdsAlive: integer("birds_alive").notNull().default(0),
    deadBirdsToday: integer("dead_birds_today").notNull().default(0),
    feedConsumedKg: real("feed_consumed_kg").notNull().default(0),
    feedCostUgx: real("feed_cost_ugx").notNull().default(0),
    avgLiveWeightG: real("avg_live_weight_g").default(0),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("broiler_daily_records_flock_id_date_key").on(t.flockId, t.date)],
);

export type BroilerDailyRecord = typeof broilerDailyRecordsTable.$inferSelect;
