import session from "express-session";
import connectPgSimple from "connect-pg-simple";

const PgStore = connectPgSimple(session);

/**
 * PostgreSQL-backed session store.
 * Sessions survive server restarts — users stay logged in.
 */
export const sessionStore = new PgStore({
  conString: process.env.DATABASE_URL,
  tableName: "session",
  pruneSessionInterval: 60 * 60, // prune expired sessions every hour
  errorLog: (err) => console.error("[session-store]", err),
}) as any;
