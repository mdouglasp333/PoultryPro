import { Request, Response, NextFunction } from "express";
import { db, usersTable, flocksTable } from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";
import type { UserRole } from "../lib/auth";
import { TtlCache } from "../lib/cache";
import { sessionStore } from "../lib/session-store";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  farmId: number | null;
  displayName: string | null;
}

declare module "express-session" {
  interface SessionData {
    userId: number | undefined;
    activeFlockId: number | undefined;
  }
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      activeFlockId?: number;
    }
  }
}

/** Cache user rows by userId — 5 minute TTL */
const userCache = new TtlCache<AuthUser>(5 * 60 * 1000);

/** Cache bearer-token sessions — 5 minute TTL */
const bearerCache = new TtlCache<{ userId: number; activeFlockId?: number }>(5 * 60 * 1000);

/** Export so other modules can invalidate the user cache (e.g. after role change). */
export function invalidateUserCache(userId: number) {
  userCache.delete(String(userId));
}

async function loadUserFromId(userId: number, req: Request): Promise<boolean> {
  const cached = userCache.get(String(userId));
  if (cached) {
    req.user = cached;
    return true;
  }
  const [row] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (row) {
    const user: AuthUser = {
      id: row.id,
      username: row.username,
      role: row.role as UserRole,
      farmId: row.farmId ?? null,
      displayName: row.displayName,
    };
    userCache.set(String(userId), user);
    req.user = user;
    return true;
  }
  return false;
}

export function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  // Check session first
  const userId = req.session?.userId;
  if (userId) {
    loadUserFromId(userId, req).then(() => next()).catch(() => next());
    return;
  }

  // Check for Bearer token (mobile clients)
  const authHeader = req.headers["authorization"];
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);

    // Check bearer cache first (avoids sessionStore.get on every mobile request)
    const cached = bearerCache.get(token);
    if (cached) {
      loadUserFromId(cached.userId, req).then(() => {
        if (cached.activeFlockId) req.activeFlockId = cached.activeFlockId;
        next();
      }).catch(() => next());
      return;
    }

    // Read from the in-memory session store
    sessionStore.get(token, async (err, sessionData) => {
      if (!err && sessionData) {
        const mobileUserId = (sessionData as any).userId as number | undefined;
        const activeFlockId = (sessionData as any).activeFlockId as number | undefined;
        if (mobileUserId) {
          bearerCache.set(token, { userId: mobileUserId, activeFlockId });
          await loadUserFromId(mobileUserId, req);
          if (activeFlockId) req.activeFlockId = activeFlockId;
        }
      }
      next();
    });
    return;
  }

  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: "Insufficient permissions" });
      return;
    }
    next();
  };
}

/** Resolves the active flock for the current user's farm.
 * A session/bearer supplied flock id is never trusted until it is confirmed to
 * be an active flock in that farm. Invalid selections are discarded before
 * falling back to the farm's oldest active flock.
 * Superadmins have no farm so this is skipped.
 */
export async function resolveActiveFlock(req: Request, res: Response, next: NextFunction) {
  const farmId = req.user?.farmId;
  if (!farmId) {
    return next(); // superadmin or unauthenticated
  }

  try {
    // Session takes precedence for browser clients. For bearer clients,
    // authMiddleware places its session selection on req.activeFlockId.
    const requestedFlockId = req.session?.activeFlockId ?? req.activeFlockId;
    const requestedId = Number(requestedFlockId);
    if (Number.isInteger(requestedId) && requestedId > 0) {
      const [requestedFlock] = await db
        .select({ id: flocksTable.id })
        .from(flocksTable)
        .where(and(
          eq(flocksTable.id, requestedId),
          eq(flocksTable.farmId, farmId),
          eq(flocksTable.isActive, true),
        ))
        .limit(1);

      if (requestedFlock) {
        req.activeFlockId = requestedFlock.id;
        return next();
      }
    }

    // Do not retain a stale, inactive, or cross-farm selection.
    req.activeFlockId = undefined;
    if (req.session?.activeFlockId !== undefined) {
      delete req.session.activeFlockId;
    }

    // Auto-select the first active flock for this farm.
    const [flock] = await db
      .select()
      .from(flocksTable)
      .where(and(eq(flocksTable.farmId, farmId), eq(flocksTable.isActive, true)))
      .orderBy(asc(flocksTable.id))
      .limit(1);

    if (flock) {
      req.session.activeFlockId = flock.id;
      req.activeFlockId = flock.id;
    }
  } catch {
    // Fail closed: routes requiring flock ownership must reject an absent id.
    req.activeFlockId = undefined;
  }

  next();
}
