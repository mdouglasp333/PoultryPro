import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { and, eq, ne } from "drizzle-orm";
import { getUserByUsername, verifyPassword, createUser, hashPassword } from "../lib/auth";
import { invalidateUserCache, requireAuth, requireRole } from "../middlewares/authMiddleware";
import type { UserRole } from "../lib/auth";
import { loginBlockedFor, recordLoginFailure, recordLoginSuccess } from "../lib/login-limiter";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: "Username and password are required" });
    return;
  }

  const ip = req.ip ?? "unknown";
  const waitMs = loginBlockedFor(String(username), ip);
  if (waitMs > 0) {
    const minutes = Math.ceil(waitMs / 60_000);
    res.setHeader("Retry-After", String(Math.ceil(waitMs / 1000)));
    res.status(429).json({
      error: `Too many wrong passwords. For security, login is paused — try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    });
    return;
  }

  const user = await getUserByUsername(username);
  if (!user) {
    recordLoginFailure(String(username), ip);
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    recordLoginFailure(String(username), ip);
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  recordLoginSuccess(String(username));
  req.session.userId = user.id;
  req.session.save((err) => {
    if (err) {
      res.status(500).json({ error: "Session error" });
      return;
    }
    res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      displayName: user.displayName,
      farmId: user.farmId ?? null,
      token: req.session.id,
    });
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
    farmId: req.user!.farmId ?? null,
  });
});

// Admins only ever see and manage the accounts of their own farm.
router.get("/auth/users", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.json([]); return; }
  const rows = await db.select({
    id: usersTable.id,
    username: usersTable.username,
    role: usersTable.role,
    displayName: usersTable.displayName,
    createdAt: usersTable.createdAt,
  }).from(usersTable).where(eq(usersTable.farmId, farmId)).orderBy(usersTable.createdAt);
  res.json(rows);
});

/** Condition matching a user the current admin is allowed to change. */
function sameFarmUser(id: number, farmId: number) {
  return and(eq(usersTable.id, id), eq(usersTable.farmId, farmId), ne(usersTable.role, "superadmin"));
}

router.post("/auth/users", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const { username, password, role, displayName } = req.body;
  if (!username || !password || !role) {
    res.status(400).json({ error: "Username, password, and role are required" });
    return;
  }
  if (!["admin", "manager", "user"].includes(role)) {
    res.status(400).json({ error: "Role must be admin, manager, or user" });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }
  if (!req.user?.farmId) {
    res.status(400).json({ error: "No farm associated with this account" });
    return;
  }

  const existing = await getUserByUsername(username);
  if (existing) {
    res.status(409).json({ error: "Username already exists" });
    return;
  }

  // Assign the new user to the same farm as the admin creating them
  const user = await createUser(username, password, role as UserRole, displayName, req.user?.farmId ?? null);
  res.status(201).json({
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  });
});

router.put("/auth/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const id = parseInt(req.params.id);
  const farmId = req.user?.farmId;
  if (!farmId || isNaN(id)) { res.status(404).json({ error: "User not found" }); return; }
  const { role, displayName, password } = req.body;

  const updates: Record<string, any> = {};
  if (role) {
    if (!["admin", "manager", "user"].includes(role)) {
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

  const [updated] = await db.update(usersTable).set(updates).where(sameFarmUser(id, farmId)).returning({
    id: usersTable.id,
    username: usersTable.username,
    role: usersTable.role,
    displayName: usersTable.displayName,
  });

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  invalidateUserCache(updated.id);
  res.json(updated);
});

// Any authenticated user can change their own password
router.post("/auth/change-password", requireAuth, async (req, res): Promise<void> => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: "Current and new password are required" });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: "New password must be at least 6 characters" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.id));
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }

  const passwordHash = await hashPassword(newPassword);
  await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, req.user!.id));
  res.json({ success: true });
});

/** Change your own username (confirmed with your password). */
router.post("/auth/change-username", requireAuth, async (req, res): Promise<void> => {
  const { currentPassword, newUsername } = req.body ?? {};
  const wanted = typeof newUsername === "string" ? newUsername.trim() : "";
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(wanted)) {
    res.status(400).json({ error: "Username: 3–30 letters or numbers (dots, dashes and underscores allowed, no spaces)." });
    return;
  }
  if (typeof currentPassword !== "string" || !currentPassword) {
    res.status(400).json({ error: "Enter your current password to confirm." });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.id));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  // 400 (not 401) so a typo doesn't sign the person out of the app.
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    res.status(400).json({ error: "Current password is incorrect." });
    return;
  }
  if (wanted === user.username) { res.json({ success: true, username: wanted }); return; }
  const taken = await getUserByUsername(wanted);
  if (taken && taken.id !== user.id) {
    res.status(409).json({ error: "That username is already taken — choose another." });
    return;
  }
  try {
    await db.update(usersTable).set({ username: wanted }).where(eq(usersTable.id, user.id));
  } catch (err) {
    if (String((err as Error)?.message ?? err).includes("users_username_key")) {
      res.status(409).json({ error: "That username is already taken — choose another." });
      return;
    }
    throw err;
  }
  invalidateUserCache(user.id);
  res.json({ success: true, username: wanted });
});

router.delete("/auth/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const id = parseInt(req.params.id);
  if (req.user!.id === id) {
    res.status(400).json({ error: "Cannot delete your own account" });
    return;
  }
  const farmId = req.user?.farmId;
  if (!farmId || isNaN(id)) { res.status(404).json({ error: "User not found" }); return; }
  const deleted = await db.delete(usersTable).where(sameFarmUser(id, farmId)).returning({ id: usersTable.id });
  if (deleted.length === 0) { res.status(404).json({ error: "User not found" }); return; }
  invalidateUserCache(id);
  res.json({ success: true });
});

export default router;
