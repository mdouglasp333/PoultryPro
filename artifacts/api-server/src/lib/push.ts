/**
 * Phone notifications (Web Push) for the farm.
 *
 * How it works:
 *  - Each phone that turns reminders on registers a push "subscription"
 *    (a URL at Google/Mozilla/Apple's push service) which we store.
 *  - To notify a phone we put the message in push_queue for that
 *    subscription and send an empty "wake up" push. The phone's service
 *    worker then calls GET /api/push/message, which hands over the next
 *    queued message for that phone.
 *  - A scheduler (every 15 min) creates the alerts — see farm-alerts.ts.
 *    push_alert_log makes sure each alert is only ever sent once.
 *
 * Sending pushes without a payload means we only need to sign a VAPID token
 * (ES256), which Node's crypto does natively — no extra npm packages.
 * The VAPID key pair is generated once and stored in the database.
 */
import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";
import * as alerts from "./farm-alerts";

export const TZ = "Africa/Kampala";
const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT || "https://poultrypro.site";

export type PushMessage = { title: string; body: string; tag?: string };
type Recipient = { id: number; endpoint: string };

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
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS push_queue (
      id              SERIAL PRIMARY KEY,
      subscription_id INTEGER NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
      title           TEXT NOT NULL,
      body            TEXT NOT NULL,
      tag             TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      delivered_at    TIMESTAMPTZ
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS push_queue_pending_idx
      ON push_queue (subscription_id, id) WHERE delivered_at IS NULL
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS push_alert_log (
      key        TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
    // ON CONFLICT keeps whichever key was saved first if two starts race.
    await db.execute(sql`
      INSERT INTO push_keys (id, public_key, private_jwk)
      VALUES (1, ${raw.toString("base64url")}, ${JSON.stringify(privateKey.export({ format: "jwk" }))})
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
async function sendPush(endpoint: string): Promise<number> {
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

// ── OneSignal (Kodular Android app) ───────────────────────────────────────────
// The Kodular app can't use web push, so its phones are stored in
// push_subscriptions with endpoint "onesignal:<subscription id>" and sent
// through OneSignal. Needs ONESIGNAL_APP_ID and ONESIGNAL_API_KEY on the server.
export const ONESIGNAL_PREFIX = "onesignal:";
export function oneSignalConfigured(): boolean {
  return !!(process.env.ONESIGNAL_APP_ID && process.env.ONESIGNAL_API_KEY);
}

/** Returns "ok", "gone" (unsubscribed/invalid — remove it) or "failed". */
async function sendOneSignal(subscriptionId: string, msg: PushMessage): Promise<"ok" | "gone" | "failed"> {
  if (!oneSignalConfigured()) return "failed";
  const res = await fetch("https://api.onesignal.com/notifications?c=push", {
    method: "POST",
    headers: {
      Authorization: `Key ${process.env.ONESIGNAL_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      app_id: process.env.ONESIGNAL_APP_ID,
      include_subscription_ids: [subscriptionId],
      headings: { en: msg.title },
      contents: { en: msg.body },
      ...(msg.tag ? { android_group: msg.tag } : {}),
      ttl: 12 * 60 * 60,
    }),
  });
  if (res.status === 400) return "gone";
  if (!res.ok) {
    logger.warn({ status: res.status }, "OneSignal rejected notification");
    return "failed";
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string; errors?: unknown };
  const errs = data.errors;
  const invalid =
    (errs && typeof errs === "object" && !Array.isArray(errs) &&
      Array.isArray((errs as { invalid_player_ids?: unknown }).invalid_player_ids) &&
      ((errs as { invalid_player_ids: string[] }).invalid_player_ids).includes(subscriptionId)) ||
    (Array.isArray(errs) && errs.some((e) => typeof e === "string" && /not subscribed/i.test(e)));
  if (invalid) return "gone";
  return data.id ? "ok" : "failed";
}

// ── Delivery ──────────────────────────────────────────────────────────────────
/** Queue a message for each phone and wake it. Returns phones reached. */
async function deliver(recipients: Recipient[], msg: PushMessage): Promise<number> {
  let delivered = 0;
  for (const r of recipients) {
    if (r.endpoint.startsWith(ONESIGNAL_PREFIX)) {
      try {
        const result = await sendOneSignal(r.endpoint.slice(ONESIGNAL_PREFIX.length), msg);
        if (result === "ok") delivered++;
        else if (result === "gone") await db.execute(sql`DELETE FROM push_subscriptions WHERE id = ${r.id}`);
      } catch (err) {
        logger.warn({ err }, "OneSignal send failed");
      }
      continue;
    }
    try {
      await db.execute(sql`
        INSERT INTO push_queue (subscription_id, title, body, tag)
        VALUES (${r.id}, ${msg.title}, ${msg.body}, ${msg.tag ?? null})
      `);
      const status = await sendPush(r.endpoint);
      if (status === 404 || status === 410) {
        await db.execute(sql`DELETE FROM push_subscriptions WHERE id = ${r.id}`);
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

export async function notifyUser(userId: number, msg: PushMessage): Promise<number> {
  const subs = await db.execute<Recipient>(
    sql`SELECT id, endpoint FROM push_subscriptions WHERE user_id = ${userId}`,
  );
  return deliver(subs.rows, msg);
}

/**
 * Notify everyone on a farm who has reminders on (plus the super-admin,
 * who has no farm and oversees all). managersOnly skips the 'user' role.
 */
export async function notifyFarm(
  farmId: number,
  msg: PushMessage,
  opts: { managersOnly?: boolean } = {},
): Promise<number> {
  const subs = await db.execute<Recipient>(sql`
    SELECT s.id, s.endpoint
    FROM push_subscriptions s
    JOIN users u ON u.id = s.user_id
    WHERE (u.farm_id = ${farmId} OR u.farm_id IS NULL)
      AND (${opts.managersOnly ? 1 : 0} = 0 OR u.role <> 'user')
  `);
  return deliver(subs.rows, msg);
}

/** Returns true the first time a key is claimed, false ever after. */
export async function claimAlert(key: string): Promise<boolean> {
  const res = await db.execute<{ key: string }>(sql`
    INSERT INTO push_alert_log (key) VALUES (${key})
    ON CONFLICT (key) DO NOTHING
    RETURNING key
  `);
  return res.rows.length > 0;
}

/** Undo a claim so the alert can be tried again later. */
export async function releaseAlert(key: string): Promise<void> {
  await db.execute(sql`DELETE FROM push_alert_log WHERE key = ${key}`);
}

/** Next undelivered message for the phone with this endpoint (marks it delivered). */
export async function popMessage(endpoint: string): Promise<PushMessage | null> {
  const res = await db.execute<{ title: string; body: string; tag: string | null }>(sql`
    UPDATE push_queue SET delivered_at = NOW()
    WHERE id = (
      SELECT q.id FROM push_queue q
      JOIN push_subscriptions s ON s.id = q.subscription_id
      WHERE s.endpoint = ${endpoint}
        AND q.delivered_at IS NULL
        AND q.created_at > NOW() - INTERVAL '2 days'
      ORDER BY q.id
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING title, body, tag
  `);
  const row = res.rows[0];
  return row ? { title: row.title, body: row.body, tag: row.tag ?? undefined } : null;
}

// ── Vaccinations ──────────────────────────────────────────────────────────────
export type DueVaccination = { flockName: string; vaccine: string; daysUntil: number };

/** Not-done vaccinations from 7 days overdue up to tomorrow (farmId null = all farms). */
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
      AND NOT (
        LOWER(BTRIM(v.vaccine)) = 'mycoplasma'
        AND EXISTS (SELECT 1 FROM farms fm WHERE fm.id = f.farm_id AND fm.is_owner = TRUE)
      )
      AND (f.start_date + (v.day_offset - 1)) BETWEEN (SELECT d FROM today) - 7 AND (SELECT d FROM today) + 1
    ORDER BY days_until, f.name
  `);
  return result.rows.map((r) => ({
    flockName: r.flock_name,
    vaccine: r.vaccine,
    daysUntil: Number(r.days_until),
  }));
}

export function buildMessage(items: DueVaccination[]): PushMessage | null {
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
  return { title, body: lines.join("\n"), tag: "spf-vaccination" };
}

// ── Scheduler ─────────────────────────────────────────────────────────────────
export function kampalaNow(): { date: string; hour: number; weekday: number } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday, 1 = Monday
  return { date, hour: Number(get("hour")) % 24, weekday };
}

/** Morning vaccination reminder, once per user per day. */
async function runVaccinationReminders(date: string): Promise<void> {
  const users = await db.execute<{ id: number; farm_id: number | null }>(sql`
    SELECT DISTINCT u.id, u.farm_id
    FROM users u JOIN push_subscriptions s ON s.user_id = u.id
  `);
  for (const u of users.rows) {
    const message = buildMessage(await dueVaccinationsFor(u.farm_id));
    if (!message) continue;
    if (!(await claimAlert(`vax:${u.id}:${date}`))) continue;
    await notifyUser(u.id, message);
  }
}

type Task = { name: string; run: () => Promise<void> };
let running = false;

export async function runScheduledAlerts(): Promise<void> {
  if (running) return;
  running = true;
  const { date, hour, weekday } = kampalaNow();
  const tasks: Task[] = [];
  if (hour >= 7) {
    tasks.push({ name: "vaccinations", run: () => runVaccinationReminders(date) });
    tasks.push({ name: "feed", run: () => alerts.runFeedAlerts(date) });
    if (weekday === 1) tasks.push({ name: "weekly summary", run: () => alerts.runWeeklySummary(date) });
    // Tuesday catch-up for a Monday the server slept through.
    if (weekday === 2) {
      const monday = new Date(`${date}T00:00:00Z`);
      monday.setUTCDate(monday.getUTCDate() - 1);
      const mondayDate = monday.toISOString().slice(0, 10);
      tasks.push({ name: "weekly summary (catch-up)", run: () => alerts.runWeeklySummary(mondayDate) });
    }
  }
  tasks.push({ name: "production", run: () => alerts.runProductionAlerts(date, hour) });
  if (hour >= 19) tasks.push({ name: "missing records", run: () => alerts.runMissingRecordReminders(date) });

  try {
    for (const t of tasks) {
      try {
        await t.run();
      } catch (err) {
        logger.warn({ err, task: t.name }, "Scheduled alert task failed");
      }
    }
    // Housekeeping: keep the tables small.
    await db.execute(sql`DELETE FROM push_queue WHERE created_at < NOW() - INTERVAL '7 days'`);
    await db.execute(sql`DELETE FROM push_alert_log WHERE created_at < NOW() - INTERVAL '120 days'`);
  } finally {
    running = false;
  }
}

export function startPushScheduler(): void {
  ensurePushTables()
    .then(() => getVapidKeys())
    .then(() => {
      setTimeout(() => void runScheduledAlerts(), 60_000);
      setInterval(() => void runScheduledAlerts(), 15 * 60_000);
      logger.info("Farm alert scheduler started");
    })
    .catch((err) => logger.warn({ err }, "Push notifications unavailable (non-fatal)"));
}
