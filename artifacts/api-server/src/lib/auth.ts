import bcrypt from "bcryptjs";
import { db, usersTable, farmsTable } from "@workspace/db";
import { and, eq, isNull, ne } from "drizzle-orm";
import { ensureDefaultFarmAndFlock } from "./seed";

const SESSION_SECRET = process.env.SESSION_SECRET || "farm-secret-change-in-prod-32chars!";

export { SESSION_SECRET };

export type UserRole = "superadmin" | "admin" | "manager" | "user";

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

export async function createUser(
  username: string,
  password: string,
  role: UserRole,
  displayName?: string,
  farmId?: number | null,
) {
  const passwordHash = await hashPassword(password);
  const [user] = await db
    .insert(usersTable)
    .values({ username, passwordHash, role, displayName: displayName ?? username, farmId: farmId ?? null })
    .returning();
  return user;
}

export async function ensureAdminExists() {
  await ensureDefaultFarmAndFlock();

  const rows = await db.select().from(usersTable).limit(1);
  if (rows.length === 0) {
    // Get the default farm
    const [farm] = await db.select().from(farmsTable).limit(1);
    await createUser("admin", "admin123", "admin", "Administrator", farm?.id ?? null);
    console.log("[auth] Default admin created: username=admin password=admin123 — CHANGE THIS IMMEDIATELY");
  } else {
    // Ensure existing users without farmId get assigned to the default farm
    const [farm] = await db.select().from(farmsTable).limit(1);
    if (farm) {
      // Superadmins are deliberately farm-less; never fold them into a farm.
      await db
        .update(usersTable)
        .set({ farmId: farm.id })
        .where(and(isNull(usersTable.farmId), ne(usersTable.role, "superadmin")));
    }
  }
}
