import { pgTable, serial, integer, text, real, timestamp, unique } from "drizzle-orm/pg-core";
import { farmsTable } from "./farms";
import { flocksTable } from "./flock";

export const balancesTable = pgTable("balances", {
  id: serial("id").primaryKey(),
  farmId: integer("farm_id").references(() => farmsTable.id).notNull(),
  flockId: integer("flock_id").references(() => flocksTable.id, { onDelete: "cascade" }).notNull(),
  fundSource: text("fund_source").notNull(),
  balanceUgx: real("balance_ugx").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("balances_farm_id_flock_id_fund_source_key").on(t.farmId, t.flockId, t.fundSource)]);

export type Balance = typeof balancesTable.$inferSelect;
