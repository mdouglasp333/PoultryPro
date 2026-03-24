import { Request, Response, NextFunction } from "express";
import { db, usersTable, flocksTable } from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import type { UserRole } from "../lib/auth";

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
      session: any;
    }
  }
}

async function loadUserFromId(userId: number, req: Request): Promise<boolean> {
  const [row] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (row) {
    req.user = {
      id: row.id,
      username: row.username,
      role: row.role as UserRole,
      farmId: row.farmId ?? null,
      displayName: row.displayName,
    };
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
    db.execute(sql`SELECT sess FROM session WHERE sid = ${token} AND expire > NOW() LIMIT 1`)
      .then(async (result) => {
        const row = (result.rows as Array<{ sess: unknown }>)[0];
        if (row?.sess) {
          const sessionData = typeof row.sess === "string" ? JSON.parse(row.sess) : row.sess as Record<string, unknown>;
          const mobileUserId = sessionData.userId as number | undefined;
          const activeFlockId = sessionData.activeFlockId as number | undefined;
          if (mobileUserId) {
            await loadUserFromId(mobileUserId, req);
            if (activeFlockId) req.activeFlockId = activeFlockId;
          }
        }
        next();
      })
      .catch(() => next());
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
 * Sets req.activeFlockId from session or auto-selects the first active flock.
 * Superadmins have no farm so this is skipped.
 */
export async function resolveActiveFlock(req: Request, res: Response, next: NextFunction) {
  const farmId = req.user?.farmId;
  if (!farmId) {
    return next(); // superadmin or unauthenticated
  }

  // Use session value if already set
  const sessionFlockId = req.session?.activeFlockId;
  if (sessionFlockId) {
    req.activeFlockId = sessionFlockId;
    return next();
  }

  // Auto-select the first active flock for this farm
  try {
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
    // non-fatal — routes will handle missing activeFlockId
  }

  next();
}
