import { pgTable, serial, integer, text, real, timestamp, unique } from "drizzle-orm/pg-core";
import { farmsTable } from "./farms";

export const balancesTable = pgTable("balances", {
  id: serial("id").primaryKey(),
  farmId: integer("farm_id").references(() => farmsTable.id).notNull(),
  fundSource: text("fund_source").notNull(),
  balanceUgx: real("balance_ugx").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("balances_farm_id_fund_source_key").on(t.farmId, t.fundSource)]);

export type Balance = typeof balancesTable.$inferSelect;
