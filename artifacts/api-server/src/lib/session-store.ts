import session from "express-session";
import MemoryStore from "memorystore";

const MemorySessionStore = MemoryStore(session);

/**
 * Singleton in-memory session store.
 * Exported so the Bearer-token auth path can read sessions directly
 * without a database round-trip.
 */
export const sessionStore = new MemorySessionStore({
  checkPeriod: 86_400_000, // prune expired entries once per day
});
