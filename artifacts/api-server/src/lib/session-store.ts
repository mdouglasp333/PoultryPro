import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "@workspace/db";

const PgSessionStore = connectPgSimple(session);

/**
 * Shared PostgreSQL session store.
 * Exported so the Bearer-token auth path can read sessions directly
 * and so browser/mobile sessions survive autoscale instance changes.
 */
export const sessionStore = new PgSessionStore({
  pool,
  tableName: "user_sessions",
  createTableIfMissing: false,
});
