import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { farmsTable } from "./farms";

export const customersTable = pgTable("customers", {
  id: serial("id").primaryKey(),
  farmId: integer("farm_id").notNull().references(() => farmsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Customer = typeof customersTable.$inferSelect;
