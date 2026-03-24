import { pgTable, serial, integer, text, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { flocksTable } from "./flock";

export const vaccinationsTable = pgTable("vaccinations", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").references(() => flocksTable.id),
  dayOffset: integer("day_offset").notNull(),
  ageLabel: text("age_label").notNull(),
  vaccine: text("vaccine").notNull(),
  method: text("method").notNull(),
  done: boolean("done").notNull().default(false),
  notes: text("notes"),
});

export const insertVaccinationSchema = createInsertSchema(vaccinationsTable).omit({ id: true, flockId: true });
export type InsertVaccination = z.infer<typeof insertVaccinationSchema>;
export type Vaccination = typeof vaccinationsTable.$inferSelect;
