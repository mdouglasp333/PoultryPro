import { pgTable, serial, date, real, text, timestamp, integer } from "drizzle-orm/pg-core";
import { flocksTable } from "./flock";

export const inventoryEntriesTable = pgTable("inventory_entries", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").references(() => flocksTable.id),
  type: text("type").notNull(), // 'in' | 'out'
  item: text("item").notNull(),
  category: text("category").notNull().default("Other"),
  quantityKg: real("quantity_kg").notNull(),
  unit: text("unit").notNull().default("kg"),
  costUgx: real("cost_ugx"),
  date: date("date").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type InventoryEntry = typeof inventoryEntriesTable.$inferSelect;
