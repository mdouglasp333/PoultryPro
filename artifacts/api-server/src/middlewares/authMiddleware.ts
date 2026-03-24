import { Request, Response, NextFunction } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import type { UserRole } from "../lib/auth";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  displayName: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      session: any;
    }
  }
}

export function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  const userId = req.session?.userId;
  if (!userId) return next();

  db.select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1)
    .then(([row]) => {
      if (row) {
        req.user = {
          id: row.id,
          username: row.username,
          role: row.role as UserRole,
          displayName: row.displayName,
        };
      }
      next();
    })
    .catch(() => next());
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
