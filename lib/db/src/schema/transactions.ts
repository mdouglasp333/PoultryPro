import { pgTable, serial, integer, date, text, real, timestamp } from "drizzle-orm/pg-core";
import { farmsTable } from "./farms";
import { flocksTable } from "./flock";

export const transactionsTable = pgTable("transactions", {
  id: serial("id").primaryKey(),
  farmId: integer("farm_id").references(() => farmsTable.id).notNull(),
  flockId: integer("flock_id").references(() => flocksTable.id, { onDelete: "cascade" }).notNull(),
  date: date("date").notNull(),
  type: text("type").notNull(),
  sourceOrDestination: text("source_or_destination").notNull(),
  category: text("category").notNull(),
  amountUgx: real("amount_ugx").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Transaction = typeof transactionsTable.$inferSelect;
export type InsertTransaction = typeof transactionsTable.$inferInsert;
