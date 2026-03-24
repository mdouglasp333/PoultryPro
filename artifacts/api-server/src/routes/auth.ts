import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getUserByUsername, verifyPassword, createUser, hashPassword } from "../lib/auth";
import { requireAuth, requireRole } from "../middlewares/authMiddleware";
import type { UserRole } from "../lib/auth";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: "Username and password are required" });
    return;
  }

  const user = await getUserByUsername(username);
  if (!user) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  req.session.userId = user.id;
  res.json({
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  });
});

router.post("/auth/logout", (req, res): void => {
  req.session.destroy?.(() => {});
  res.json({ success: true });
});

router.get("/auth/me", requireAuth, (req, res): void => {
  res.json({
    id: req.user!.id,
    username: req.user!.username,
    role: req.user!.role,
    displayName: req.user!.displayName,
  });
});

router.get("/auth/users", requireAuth, requireRole("admin"), async (_req, res): Promise<void> => {
  const rows = await db.select({
    id: usersTable.id,
    username: usersTable.username,
    role: usersTable.role,
    displayName: usersTable.displayName,
    createdAt: usersTable.createdAt,
  }).from(usersTable).orderBy(usersTable.createdAt);
  res.json(rows);
});

router.post("/auth/users", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const { username, password, role, displayName } = req.body;
  if (!username || !password || !role) {
    res.status(400).json({ error: "Username, password, and role are required" });
    return;
  }
  if (!["admin", "manager", "viewer"].includes(role)) {
    res.status(400).json({ error: "Role must be admin, manager, or viewer" });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const existing = await getUserByUsername(username);
  if (existing) {
    res.status(409).json({ error: "Username already exists" });
    return;
  }

  const user = await createUser(username, password, role as UserRole, displayName);
  res.status(201).json({
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  });
});

router.put("/auth/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const id = parseInt(req.params.id);
  const { role, displayName, password } = req.body;

  const updates: Record<string, any> = {};
  if (role) {
    if (!["admin", "manager", "viewer"].includes(role)) {
      res.status(400).json({ error: "Invalid role" });
      return;
    }
    updates.role = role;
  }
  if (displayName !== undefined) updates.displayName = displayName;
  if (password) {
    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters" });
      return;
    }
    updates.passwordHash = await hashPassword(password);
  }

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  const [updated] = await db.update(usersTable).set(updates).where(eq(usersTable.id, id)).returning({
    id: usersTable.id,
    username: usersTable.username,
    role: usersTable.role,
    displayName: usersTable.displayName,
  });

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(updated);
});

router.delete("/auth/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const id = parseInt(req.params.id);
  if (req.user!.id === id) {
    res.status(400).json({ error: "Cannot delete your own account" });
    return;
  }
  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.json({ success: true });
});

export default router;
