import { pgTable, serial, integer, real, date, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { flocksTable } from "./flock";
import { customersTable } from "./customers";

export const birdSalesTable = pgTable("bird_sales", {
  id: serial("id").primaryKey(),
  flockId: integer("flock_id").notNull().references(() => flocksTable.id, { onDelete: "cascade" }),
  receiptNumber: text("receipt_number").notNull().unique("bird_sales_receipt_number_key"),
  buyerName: text("buyer_name").notNull(),
  customerId: integer("customer_id").references(() => customersTable.id, { onDelete: "set null" }),
  date: date("date").notNull(),
  birdsSold: integer("birds_sold").notNull(),
  pricePerBirdUgx: real("price_per_bird_ugx").notNull(),
  discountUgx: real("discount_ugx").notNull().default(0),
  totalUgx: real("total_ugx").notNull(),
  paymentStatus: text("payment_status").notNull().default("paid"),
  amountPaidUgx: real("amount_paid_ugx").notNull().default(0),
  cashTenderedUgx: real("cash_tendered_ugx"),
  changeGivenUgx: real("change_given_ugx"),
  notes: text("notes"),
  creditApplied: boolean("credit_applied").notNull().default(false),
  creditUsedUgx: real("credit_used_ugx"),
  writtenOffUgx: real("written_off_ugx").notNull().default(0),
  writeOffReason: text("write_off_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BirdSale = typeof birdSalesTable.$inferSelect;
