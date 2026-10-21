/**
 * Farm branding (each farm's own name, logo, phone) and — for the owner farm's
 * admins only — creating and managing client farms on free trials.
 */
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { getUserByUsername, hashPassword } from "../lib/auth";
import { invalidateUserCache } from "../middlewares/authMiddleware";
import { deleteFarmEverything } from "../lib/farm-delete";
import {
  SALES_CONTACT, addDaysISO, getFarmStatus, invalidateFarmStatus, todayInKampala, toStatus,
} from "../lib/farm-plans";

const router: IRouter = Router();

const MAX_LOGO_CHARS = 300_000; // ~220 KB image; the app shrinks logos to 256 px before upload

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
}

function validLogo(v: unknown): string | null | undefined {
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  if (v.length > MAX_LOGO_CHARS) return undefined;
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) return undefined;
  return v;
}

// ── Branding: any signed-in member reads their farm; its admins edit it ─────────

router.get("/farm-branding", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(404).json({ error: "No farm" }); return; }
  const status = await getFarmStatus(farmId);
  if (!status) { res.status(404).json({ error: "Farm not found" }); return; }
  res.json({ ...status, contact: SALES_CONTACT, canManageClients: await canManageClients(req) });
});

router.put("/farm-branding", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId || req.user?.role !== "admin") { res.status(403).json({ error: "Only the farm's admin can change its branding." }); return; }
  const body = req.body ?? {};
  const name = cleanText(body.name, 60);
  if (body.name !== undefined && !name) { res.status(400).json({ error: "Farm name can't be empty." }); return; }
  const phone = body.phone === undefined ? undefined : cleanText(body.phone, 20);
  const logo = body.logo === undefined ? undefined : validLogo(body.logo);
  if (body.logo !== undefined && logo === undefined) {
    res.status(400).json({ error: "The logo must be a PNG, JPG or WEBP picture under 200 KB." });
    return;
  }
  await db.execute(sql`
    UPDATE farms SET
      name = COALESCE(${name}, name),
      phone = CASE WHEN ${phone === undefined} THEN phone ELSE ${phone ?? null} END,
      logo_data_url = CASE WHEN ${logo === undefined} THEN logo_data_url ELSE ${logo ?? null} END
    WHERE id = ${farmId}
  `);
  invalidateFarmStatus(farmId);
  const status = await getFarmStatus(farmId);
  res.json({ ...status, contact: SALES_CONTACT, canManageClients: await canManageClients(req) });
});

// ── Client farms: owner farm admins only ─────────────────────────────────────

/**
 * Who may manage client farms: admins of the owner farm — and, when
 * CLIENT_FARMS_USERNAMES is set (comma-separated), only those usernames.
 */
const CLIENT_FARMS_USERNAMES = (process.env.CLIENT_FARMS_USERNAMES ?? "")
  .split(",").map((u) => u.trim().toLowerCase()).filter(Boolean);

async function canManageClients(req: Request): Promise<boolean> {
  const farmId = req.user?.farmId;
  if (!farmId || req.user?.role !== "admin") return false;
  if (CLIENT_FARMS_USERNAMES.length > 0 && !CLIENT_FARMS_USERNAMES.includes(String(req.user.username).toLowerCase())) return false;
  const status = await getFarmStatus(farmId);
  return !!status?.isOwner;
}

async function requireOwner(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!(await canManageClients(req))) { res.status(403).json({ error: "Insufficient permissions" }); return; }
  next();
}

type ClientRow = {
  id: number; name: string; logo_data_url: string | null; phone: string | null; owner_name: string | null;
  plan: string; trial_ends_at: string | Date | null; is_owner: boolean; created_at: string | Date;
  has_logo: boolean; admin_username: string | null; users: number; flocks: number; birds: number; last_activity: string | Date | null;
};

router.get("/client-farms", requireOwner, async (_req, res): Promise<void> => {
  const rows = await db.execute<ClientRow>(sql`
    SELECT f.id, f.name, NULL::text AS logo_data_url, (f.logo_data_url IS NOT NULL) AS has_logo, f.phone, f.owner_name, f.plan, f.trial_ends_at, f.is_owner, f.created_at,
      (SELECT u.username FROM users u WHERE u.farm_id = f.id AND u.role = 'admin' ORDER BY u.id LIMIT 1) AS admin_username,
      (SELECT COUNT(*)::int FROM users u WHERE u.farm_id = f.id) AS users,
      (SELECT COUNT(*)::int FROM flocks fl WHERE fl.farm_id = f.id AND fl.is_active) AS flocks,
      (SELECT COALESCE(SUM(fl.number_of_birds), 0)::int FROM flocks fl WHERE fl.farm_id = f.id AND fl.is_active) AS birds,
      GREATEST(
        (SELECT MAX(d.date) FROM daily_records d JOIN flocks fl ON fl.id = d.flock_id WHERE fl.farm_id = f.id),
        (SELECT MAX(b.date) FROM broiler_daily_records b JOIN flocks fl ON fl.id = b.flock_id WHERE fl.farm_id = f.id)
      ) AS last_activity
    FROM farms f
    WHERE NOT f.is_owner
    ORDER BY f.created_at DESC
  `);
  const today = todayInKampala();
  res.json(rows.rows.map((r) => ({
    ...toStatus(r, today),
    hasLogo: !!r.has_logo,
    adminUsername: r.admin_username,
    users: Number(r.users),
    flocks: Number(r.flocks),
    birds: Number(r.birds),
    lastActivity: r.last_activity ? (r.last_activity instanceof Date ? r.last_activity.toISOString() : String(r.last_activity)).slice(0, 10) : null,
  })));
});

router.post("/client-farms", requireOwner, async (req, res): Promise<void> => {
  const body = req.body ?? {};
  const farmName = cleanText(body.farmName, 60);
  const ownerName = cleanText(body.ownerName, 60);
  const phone = cleanText(body.phone, 20);
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const trialDays = Math.round(Number(body.trialDays ?? 30));
  const logo = body.logo === undefined || body.logo === null || body.logo === "" ? null : validLogo(body.logo);
  if (logo === undefined) {
    res.status(400).json({ error: "The logo must be a PNG, JPG or WEBP picture under 200 KB." });
    return;
  }

  if (!farmName) { res.status(400).json({ error: "Enter the farm's name." }); return; }
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) {
    res.status(400).json({ error: "Username: 3–30 letters or numbers (dots, dashes and underscores allowed, no spaces)." });
    return;
  }
  if (password.length < 6) { res.status(400).json({ error: "Password must be at least 6 characters." }); return; }
  if (!Number.isFinite(trialDays) || trialDays < 1 || trialDays > 180) {
    res.status(400).json({ error: "Trial length must be between 1 and 180 days." });
    return;
  }
  if (await getUserByUsername(username)) { res.status(409).json({ error: "That username is already taken — choose another." }); return; }

  const slugBase = farmName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "farm";
  const slug = `${slugBase}-${Math.random().toString(36).slice(2, 7)}`;
  const trialEndsAt = addDaysISO(todayInKampala(), trialDays - 1);
  const passwordHash = await hashPassword(password);

  try {
    const created = await db.transaction(async (tx) => {
      const f = await tx.execute<{ id: number }>(sql`
        INSERT INTO farms (name, slug, phone, owner_name, logo_data_url, plan, trial_ends_at, is_owner)
        VALUES (${farmName}, ${slug}, ${phone}, ${ownerName}, ${logo}, 'trial', ${trialEndsAt}::date, FALSE)
        RETURNING id
      `);
      const farmId = Number(f.rows[0].id);
      await tx.execute(sql`
        INSERT INTO users (username, password_hash, role, display_name, farm_id)
        VALUES (${username}, ${passwordHash}, 'admin', ${ownerName ?? username}, ${farmId})
      `);
      return farmId;
    });
    res.status(201).json({ id: created, farmName, username, trialEndsAt });
  } catch (err) {
    const msg = String((err as Error)?.message ?? err);
    if (msg.includes("users_username_key")) { res.status(409).json({ error: "That username is already taken — choose another." }); return; }
    console.error("[client-farms] create failed:", err);
    res.status(500).json({ error: "Could not create the farm." });
  }
});

router.patch("/client-farms/:id", requireOwner, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const found = await db.execute<{ id: number; plan: string; trial_ends_at: string | Date | null }>(sql`
    SELECT id, plan, trial_ends_at FROM farms WHERE id = ${isNaN(id) ? -1 : id} AND NOT is_owner
  `);
  const farm = found.rows[0];
  if (!farm) { res.status(404).json({ error: "Farm not found" }); return; }

  const body = req.body ?? {};
  const today = todayInKampala();
  const action = String(body.action ?? "");
  if (action === "extend") {
    const days = Math.round(Number(body.days ?? 0));
    if (!Number.isFinite(days) || days < 1 || days > 365) { res.status(400).json({ error: "Days must be between 1 and 365." }); return; }
    const current = farm.trial_ends_at ? (farm.trial_ends_at instanceof Date ? farm.trial_ends_at.toISOString() : String(farm.trial_ends_at)).slice(0, 10) : null;
    // Extend from the trial's end, or from today if it already ran out.
    const base = current && current >= today ? current : addDaysISO(today, -1);
    await db.execute(sql`UPDATE farms SET plan = 'trial', trial_ends_at = ${addDaysISO(base, days)}::date WHERE id = ${farm.id}`);
  } else if (action === "activate") {
    await db.execute(sql`UPDATE farms SET plan = 'active' WHERE id = ${farm.id}`);
  } else if (action === "pause") {
    await db.execute(sql`UPDATE farms SET plan = 'paused' WHERE id = ${farm.id}`);
  } else if (action === "details") {
    const name = cleanText(body.farmName, 60);
    if (body.farmName !== undefined && !name) { res.status(400).json({ error: "Farm name can't be empty." }); return; }
    const logo = body.logo === undefined ? undefined : validLogo(body.logo);
    if (body.logo !== undefined && logo === undefined) {
      res.status(400).json({ error: "The logo must be a PNG, JPG or WEBP picture under 200 KB." });
      return;
    }
    await db.execute(sql`
      UPDATE farms SET
        logo_data_url = CASE WHEN ${logo === undefined} THEN logo_data_url ELSE ${logo ?? null} END,
        name = COALESCE(${name}, name),
        owner_name = COALESCE(${cleanText(body.ownerName, 60)}, owner_name),
        phone = COALESCE(${cleanText(body.phone, 20)}, phone)
      WHERE id = ${farm.id}
    `);
  } else {
    res.status(400).json({ error: "Unknown action" });
    return;
  }
  invalidateFarmStatus(farm.id);
  res.json({ ok: true });
});

/** A client farm's logo as an image (for the owner's list). */
router.get("/client-farms/:id/logo", requireOwner, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const r = await db.execute<{ logo_data_url: string | null }>(sql`
    SELECT logo_data_url FROM farms WHERE id = ${isNaN(id) ? -1 : id} AND NOT is_owner
  `);
  const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(r.rows[0]?.logo_data_url ?? "");
  if (!m) { res.status(404).json({ error: "No logo" }); return; }
  res.setHeader("Content-Type", m[1]);
  res.setHeader("Cache-Control", "private, max-age=300");
  res.send(Buffer.from(m[2], "base64"));
});

router.post("/client-farms/:id/reset-password", requireOwner, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (password.length < 6) { res.status(400).json({ error: "Password must be at least 6 characters." }); return; }
  const passwordHash = await hashPassword(password);
  const updated = await db.execute<{ id: number; username: string }>(sql`
    UPDATE users SET password_hash = ${passwordHash}, updated_at = NOW()
    WHERE id = (
      SELECT u.id FROM users u JOIN farms f ON f.id = u.farm_id
      WHERE u.farm_id = ${isNaN(id) ? -1 : id} AND u.role = 'admin' AND NOT f.is_owner
      ORDER BY u.id LIMIT 1
    )
    RETURNING id, username
  `);
  const row = updated.rows[0];
  if (!row) { res.status(404).json({ error: "No admin account found for that farm." }); return; }
  res.json({ ok: true, username: row.username });
});

/**
 * Permanently delete a client farm and everything in it: flocks, records,
 * sales, customers, logins, alert subscriptions and sessions.
 * The caller must send the farm's exact name as `confirmName`.
 */
router.delete("/client-farms/:id", requireOwner, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  const found = await db.execute<{ id: number; name: string }>(sql`
    SELECT id, name FROM farms WHERE id = ${isNaN(id) ? -1 : id} AND NOT is_owner
  `);
  const farm = found.rows[0];
  if (!farm) { res.status(404).json({ error: "Farm not found" }); return; }
  if (req.user?.farmId === farm.id) { res.status(400).json({ error: "You can't delete your own farm." }); return; }
  const confirmName = typeof req.body?.confirmName === "string" ? req.body.confirmName.trim() : "";
  if (confirmName.toLowerCase() !== farm.name.trim().toLowerCase()) {
    res.status(400).json({ error: "Type the farm's name exactly to confirm." });
    return;
  }

  try {
    const userIds = await deleteFarmEverything(farm.id);
    userIds.forEach((u) => invalidateUserCache(u));
    invalidateFarmStatus(farm.id);
    res.json({ ok: true, deleted: farm.name });
  } catch (err) {
    console.error("[client-farms] delete failed:", err);
    res.status(500).json({ error: "Could not delete the farm. Nothing was removed." });
  }
});

export default router;
