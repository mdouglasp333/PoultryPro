import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const SESSION_SECRET = process.env.SESSION_SECRET || "farm-secret-change-in-prod-32chars!";

export { SESSION_SECRET };

export type UserRole = "admin" | "manager" | "viewer";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function getUserByUsername(username: string) {
  const rows = await db.select().from(usersTable).where(eq(usersTable.username, username)).limit(1);
  return rows[0] ?? null;
}

export async function createUser(username: string, password: string, role: UserRole, displayName?: string) {
  const passwordHash = await hashPassword(password);
  const [user] = await db.insert(usersTable).values({ username, passwordHash, role, displayName: displayName ?? username }).returning();
  return user;
}

export async function ensureAdminExists() {
  const rows = await db.select().from(usersTable).limit(1);
  if (rows.length === 0) {
    await createUser("admin", "admin123", "admin", "Administrator");
    console.log("[auth] Default admin created: username=admin password=admin123 — CHANGE THIS IMMEDIATELY");
  }
}
