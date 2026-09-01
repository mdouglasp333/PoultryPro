import { pgTable, serial, integer, real, text, timestamp } from "drizzle-orm/pg-core";
import { customersTable } from "./customers";
import { farmsTable } from "./farms";
import { flocksTable } from "./flock";

export const customerCreditsTable = pgTable("customer_credits", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").notNull().references(() => customersTable.id, { onDelete: "cascade" }),
  farmId: integer("farm_id").notNull().references(() => farmsTable.id, { onDelete: "cascade" }),
  flockId: integer("flock_id").notNull().references(() => flocksTable.id, { onDelete: "cascade" }),
  amountUgx: real("amount_ugx").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CustomerCredit = typeof customerCreditsTable.$inferSelect;
