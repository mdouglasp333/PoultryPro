import { pgTable, serial, integer, date, text, real, timestamp } from "drizzle-orm/pg-core";
import { farmsTable } from "./farms";
import { flocksTable } from "./flock";

export const fundTransactionsTable = pgTable("fund_transactions", {
  id: serial("id").primaryKey(),
  farmId: integer("farm_id").references(() => farmsTable.id).notNull(),
  flockId: integer("flock_id").references(() => flocksTable.id, { onDelete: "cascade" }).notNull(),
  date: date("date").notNull(),
  fund: text("fund").notNull(),
  type: text("type").notNull(),
  amountUgx: real("amount_ugx").notNull(),
  description: text("description").notNull(),
  referenceType: text("reference_type"),
  referenceId: integer("reference_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type FundTransaction = typeof fundTransactionsTable.$inferSelect;
export type InsertFundTransaction = typeof fundTransactionsTable.$inferInsert;
