import { pgTable, serial, integer, real, text, timestamp } from "drizzle-orm/pg-core";
import { farmsTable } from "./farms";
import { flocksTable } from "./flock";

export const loansTable = pgTable("loans", {
  id: serial("id").primaryKey(),
  farmId: integer("farm_id").notNull().references(() => farmsTable.id, { onDelete: "cascade" }),
  flockId: integer("flock_id").notNull().references(() => flocksTable.id, { onDelete: "cascade" }),
  lenderName: text("lender_name").notNull(),
  principalUgx: real("principal_ugx").notNull(),
  interestRatePct: real("interest_rate_pct").notNull().default(0),
  disbursedDate: text("disbursed_date").notNull(),
  dueDate: text("due_date"),
  notes: text("notes"),
  status: text("status").notNull().default("active"), // active | repaid | written_off
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loanRepaymentsTable = pgTable("loan_repayments", {
  id: serial("id").primaryKey(),
  loanId: integer("loan_id").notNull().references(() => loansTable.id, { onDelete: "cascade" }),
  farmId: integer("farm_id").notNull().references(() => farmsTable.id, { onDelete: "cascade" }),
  flockId: integer("flock_id").notNull().references(() => flocksTable.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  principalUgx: real("principal_ugx").notNull().default(0),
  interestUgx: real("interest_ugx").notNull().default(0),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
