import { pgTable, serial, integer, text, date, real, timestamp } from "drizzle-orm/pg-core";
import { flocksTable } from "./flock";

export const treatmentsTable = pgTable("treatments", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").notNull().references(() => flocksTable.id, { onDelete: "cascade" }),
  treatmentDate: date("treatment_date").notNull(),
  medicine: text("medicine").notNull(),
  reason: text("reason"),
  birdsTreated: integer("birds_treated"),
  dose: text("dose"),
  route: text("route"),
  withdrawalDays: integer("withdrawal_days").notNull().default(0),
  withdrawalEndDate: date("withdrawal_end_date").notNull(),
  costUgx: real("cost_ugx"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Treatment = typeof treatmentsTable.$inferSelect;
