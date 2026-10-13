/**
 * Farm branding + free-trial plans.
 *
 * Every farm on the server is its own tenant. The original farm (the lowest id)
 * is the "owner" farm: its admins manage the client farms (create trials,
 * extend, activate, pause). A client farm on an expired trial — or one the owner
 * paused — becomes view-only: its people can still sign in and read their
 * records, but nothing new can be saved until the owner activates it again.
 */
import type { Request, Response, NextFunction } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { TtlCache } from "./cache";

export const SALES_CONTACT = process.env.SALES_CONTACT ?? "0751 293 614";
export const TZ = "Africa/Kampala";

export type FarmPlan = "active" | "trial" | "paused";

export interface FarmStatus {
  id: number;
  name: string;
  logo: string | null;
  phone: string | null;
  ownerName: string | null;
  plan: FarmPlan;
  trialEndsAt: string | null; // YYYY-MM-DD, last day of the trial
  isOwner: boolean;
  daysLeft: number | null;    // trial only; 0 = last day
  readOnly: boolean;
  createdAt: string;
}

export async function ensureFarmPlanColumns(): Promise<void> {
  await db.execute(sql`ALTER TABLE farms ADD COLUMN IF NOT EXISTS logo_data_url TEXT`);
  await db.execute(sql`ALTER TABLE farms ADD COLUMN IF NOT EXISTS phone TEXT`);
  await db.execute(sql`ALTER TABLE farms ADD COLUMN IF NOT EXISTS owner_name TEXT`);
  await db.execute(sql`ALTER TABLE farms ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'active'`);
  await db.execute(sql`ALTER TABLE farms ADD COLUMN IF NOT EXISTS trial_ends_at DATE`);
  await db.execute(sql`ALTER TABLE farms ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT FALSE`);
  // The first farm ever created is the owner's own farm.
  await db.execute(sql`
    UPDATE farms SET is_owner = TRUE, plan = 'active'
    WHERE id = (SELECT MIN(id) FROM farms)
      AND NOT EXISTS (SELECT 1 FROM farms WHERE is_owner)
  `);
}

export function todayInKampala(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function addDaysISO(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

type FarmRow = {
  id: number; name: string; logo_data_url: string | null; phone: string | null; owner_name: string | null;
  plan: string; trial_ends_at: string | Date | null; is_owner: boolean; created_at: string | Date;
};

function isoDate(v: string | Date | null): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

export function toStatus(row: FarmRow, today = todayInKampala()): FarmStatus {
  const plan = (["active", "trial", "paused"].includes(row.plan) ? row.plan : "active") as FarmPlan;
  const trialEndsAt = isoDate(row.trial_ends_at);
  const isOwner = !!row.is_owner;
  let daysLeft: number | null = null;
  let readOnly = false;
  if (!isOwner) {
    if (plan === "paused") readOnly = true;
    if (plan === "trial") {
      daysLeft = trialEndsAt ? daysBetween(today, trialEndsAt) : 0;
      if (daysLeft < 0) readOnly = true;
    }
  }
  return {
    id: row.id,
    name: row.name,
    logo: row.logo_data_url,
    phone: row.phone,
    ownerName: row.owner_name,
    plan: isOwner ? "active" : plan,
    trialEndsAt,
    isOwner,
    daysLeft,
    readOnly,
    createdAt: (row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)),
  };
}

const statusCache = new TtlCache<FarmStatus>(60 * 1000);

export function invalidateFarmStatus(farmId: number): void {
  statusCache.delete(String(farmId));
}

export async function getFarmStatus(farmId: number): Promise<FarmStatus | null> {
  const cached = statusCache.get(String(farmId));
  if (cached) return cached;
  const res = await db.execute<FarmRow>(sql`
    SELECT id, name, logo_data_url, phone, owner_name, plan, trial_ends_at, is_owner, created_at
    FROM farms WHERE id = ${farmId}
  `);
  const row = res.rows[0];
  if (!row) return null;
  const status = toStatus(row);
  statusCache.set(String(farmId), status);
  return status;
}

/**
 * Blocks saving for farms whose trial has ended (or that the owner paused).
 * Reading stays allowed so farmers never lose sight of their records.
 */
export function farmAccessGuard(req: Request, res: Response, next: NextFunction): void {
  const isWrite = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
  const farmId = req.user?.farmId;
  if (!isWrite || !farmId || req.path.startsWith("/push")) return next();
  getFarmStatus(farmId)
    .then((status) => {
      if (status?.readOnly) {
        res.status(402).json({
          error: status.plan === "paused"
            ? `This farm's account is paused. WhatsApp ${SALES_CONTACT} to continue.`
            : `Your free trial has ended. You can still view your records — WhatsApp ${SALES_CONTACT} to continue adding new ones.`,
          code: "TRIAL_ENDED",
          contact: SALES_CONTACT,
        });
        return;
      }
      next();
    })
    .catch(() => next());
}
