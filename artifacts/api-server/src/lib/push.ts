/**
 * Vaccination reminders as phone notifications (Web Push).
 *
 * How it works:
 *  - Each phone that turns reminders on registers a push "subscription"
 *    (a URL at Google/Mozilla/Apple's push service) which we store.
 *  - Every morning from 07:00 Kampala time the scheduler checks each
 *    subscription's user for vaccinations that are overdue, due today or
 *    due tomorrow, and sends one empty "wake up" push.
 *  - The phone's service worker then calls GET /api/push/message to get
 *    the wording and shows the notification.
 *
 * Sending pushes without a payload means we only need to sign a VAPID token
 * (ES256), which Node's crypto does natively — no extra npm packages.
 * The VAPID key pair is generated once and stored in the database.
 */
import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";

const TZ = "Africa/Kampala";
const SEND_FROM_HOUR = 7; // local time
const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT || "https://stephens-poultry-farm-wh2i.onrender.com";

// ── Tables ────────────────────────────────────────────────────────────────────
export async function ensurePushTables(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS push_keys (
      id          INTEGER PRIMARY KEY DEFAULT 1,
      public_key  TEXT NOT NULL,
      private_jwk TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id             SERIAL PRIMARY KEY,
      user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint       TEXT NOT NULL UNIQUE,
      last_sent_date DATE,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

// ── VAPID keys ────────────────────────────────────────────────────────────────
type VapidKeys = { publicKey: string; privateKey: crypto.KeyObject };
let vapidCache: VapidKeys | null = null;

export async function getVapidKeys(): Promise<VapidKeys> {
  if (vapidCache) return vapidCache;
  const existing = await db.execute<{ public_key: string; private_jwk: string }>(
    sql`SELECT public_key, private_jwk FROM push_keys WHERE id = 1`,
  );
  let row = existing.rows[0];
  if (!row) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const pubJwk = publicKey.export({ format: "jwk" });
    const raw = Buffer.concat([
      Buffer.from([0x04]),
      Buffer.from(pubJwk.x!, "base64url"),
      Buffer.from(pubJwk.y!, "base64url"),
    ]);
    const candidate = {
      public_key: raw.toString("base64url"),
      private_jwk: JSON.stringify(privateKey.export({ format: "jwk" })),
    };
    // ON CONFLICT keeps whichever key was saved first if two starts race.
    await db.execute(sql`
      INSERT INTO push_keys (id, public_key, private_jwk)
      VALUES (1, ${candidate.public_key}, ${candidate.private_jwk})
      ON CONFLICT (id) DO NOTHING
    `);
    const saved = await db.execute<{ public_key: string; private_jwk: string }>(
      sql`SELECT public_key, private_jwk FROM push_keys WHERE id = 1`,
    );
    row = saved.rows[0];
    logger.info("Generated push notification keys");
  }
  vapidCache = {
    publicKey: row.public_key,
    privateKey: crypto.createPrivateKey({ key: JSON.parse(row.private_jwk), format: "jwk" }),
  };
  return vapidCache;
}

function vapidJwt(audience: string, privateKey: crypto.KeyObject): string {
  const header = Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })).toString("base64url");
  const claims = Buffer.from(
    JSON.stringify({
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
      sub: VAPID_SUBJECT,
    }),
  ).toString("base64url");
  const unsigned = `${header}.${claims}`;
  const signature = crypto
    .sign("sha256", Buffer.from(unsigned), { key: privateKey, dsaEncoding: "ieee-p1363" })
    .toString("base64url");
  return `${unsigned}.${signature}`;
}

/** Send an empty push. Returns the HTTP status from the push service. */
export async function sendPush(endpoint: string): Promise<number> {
  const { publicKey, privateKey } = await getVapidKeys();
  const jwt = vapidJwt(new URL(endpoint).origin, privateKey);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${publicKey}`,
      TTL: String(12 * 60 * 60),
      Urgency: "high",
      "Content-Length": "0",
    },
  });
  return res.status;
}

/** Push to every subscription of one user; drops subscriptions that are gone. */
export async function pushToUser(userId: number): Promise<number> {
  const subs = await db.execute<{ id: number; endpoint: string }>(
    sql`SELECT id, endpoint FROM push_subscriptions WHERE user_id = ${userId}`,
  );
  let delivered = 0;
  for (const sub of subs.rows) {
    try {
      const status = await sendPush(sub.endpoint);
      if (status === 404 || status === 410) {
        await db.execute(sql`DELETE FROM push_subscriptions WHERE id = ${sub.id}`);
      } else if (status >= 200 && status < 300) {
        delivered++;
      } else {
        logger.warn({ status }, "Push service rejected notification");
      }
    } catch (err) {
      logger.warn({ err }, "Push send failed");
    }
  }
  return delivered;
}

// ── What is due ───────────────────────────────────────────────────────────────
export type DueVaccination = { flockName: string; vaccine: string; daysUntil: number };

/** Not-done vaccinations from 7 days overdue up to tomorrow, for the user's farm. */
export async function dueVaccinationsFor(farmId: number | null): Promise<DueVaccination[]> {
  const result = await db.execute<{ flock_name: string; vaccine: string; days_until: number }>(sql`
    WITH today AS (SELECT (NOW() AT TIME ZONE ${TZ})::date AS d)
    SELECT f.name AS flock_name,
           v.vaccine,
           ((f.start_date + (v.day_offset - 1)) - (SELECT d FROM today))::int AS days_until
    FROM vaccinations v
    JOIN flocks f ON f.id = v.flock_id
    WHERE v.done = FALSE
      AND f.is_active = TRUE
      AND (${farmId}::int IS NULL OR f.farm_id = ${farmId}::int)
      AND (f.start_date + (v.day_offset - 1)) BETWEEN (SELECT d FROM today) - 7 AND (SELECT d FROM today) + 1
    ORDER BY days_until, f.name
  `);
  return result.rows.map((r) => ({
    flockName: r.flock_name,
    vaccine: r.vaccine,
    daysUntil: Number(r.days_until),
  }));
}

export function buildMessage(items: DueVaccination[]): { title: string; body: string } | null {
  if (items.length === 0) return null;
  const overdue = items.filter((i) => i.daysUntil < 0);
  const today = items.filter((i) => i.daysUntil === 0);
  const tomorrow = items.filter((i) => i.daysUntil === 1);
  const flocks = new Set(items.map((i) => i.flockName));
  const label = (i: DueVaccination) => (flocks.size > 1 ? `${i.vaccine} (${i.flockName})` : i.vaccine);

  const title = overdue.length
    ? "⚠️ Vaccination overdue"
    : today.length
      ? "💉 Vaccination due today"
      : "💉 Vaccination due tomorrow";
  const lines: string[] = [];
  if (overdue.length) lines.push(`Overdue: ${overdue.map(label).join(", ")}`);
  if (today.length) lines.push(`Today: ${today.map(label).join(", ")}`);
  if (tomorrow.length) lines.push(`Tomorrow: ${tomorrow.map(label).join(", ")}`);
  return { title, body: lines.join("\n") };
}

// ── Daily scheduler ───────────────────────────────────────────────────────────
function kampalaNow(): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) % 24 };
}

let running = false;
export async function runDailyReminders(): Promise<void> {
  if (running) return;
  const { date, hour } = kampalaNow();
  if (hour < SEND_FROM_HOUR) return;
  running = true;
  try {
    const pending = await db.execute<{ user_id: number; farm_id: number | null }>(sql`
      SELECT DISTINCT s.user_id, u.farm_id
      FROM push_subscriptions s
      JOIN users u ON u.id = s.user_id
      WHERE s.last_sent_date IS NULL OR s.last_sent_date < ${date}::date
    `);
    for (const row of pending.rows) {
      const message = buildMessage(await dueVaccinationsFor(row.farm_id));
      if (message) {
        const n = await pushToUser(row.user_id);
        logger.info({ userId: row.user_id, delivered: n }, "Sent vaccination reminder");
      }
      await db.execute(sql`
        UPDATE push_subscriptions SET last_sent_date = ${date}::date WHERE user_id = ${row.user_id}
      `);
    }
  } catch (err) {
    logger.warn({ err }, "Daily vaccination reminders failed");
  } finally {
    running = false;
  }
}

export function startPushScheduler(): void {
  ensurePushTables()
    .then(() => getVapidKeys())
    .then(() => {
      setTimeout(() => void runDailyReminders(), 60_000);
      setInterval(() => void runDailyReminders(), 15 * 60_000);
      logger.info("Vaccination reminder scheduler started");
    })
    .catch((err) => logger.warn({ err }, "Push notifications unavailable (non-fatal)"));
}
