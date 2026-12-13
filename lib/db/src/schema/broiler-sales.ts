import { pgTable, serial, integer, real, date, text, timestamp } from "drizzle-orm/pg-core";
import { flocksTable } from "./flock";

export const broilerSalesTable = pgTable("broiler_sales", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").notNull().references(() => flocksTable.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  buyerName: text("buyer_name"),
  birdsQty: integer("birds_qty").notNull(),
  avgWeightKg: real("avg_weight_kg").notNull(),
  pricePerKgUgx: integer("price_per_kg_ugx").notNull(),
  totalRevenueUgx: real("total_revenue_ugx").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BroilerSale = typeof broilerSalesTable.$inferSelect;
