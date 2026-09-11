import { index, json, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Shared Express sessions for autoscaled API instances.
 * The column names and types match connect-pg-simple's expected table shape.
 */
export const userSessionsTable = pgTable(
  "user_sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: json("sess").notNull(),
    expire: timestamp("expire", { precision: 6 }).notNull(),
  },
  (table) => [index("user_sessions_expire_idx").on(table.expire)],
);