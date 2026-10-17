import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  getVapidKeys,
  dueVaccinationsFor,
  buildMessage,
  notifyUser,
  popMessage,
  ONESIGNAL_PREFIX,
  oneSignalConfigured,
} from "../lib/push";

const router: IRouter = Router();

/** Public key the phone needs to subscribe. */
router.get("/push/public-key", async (_req, res): Promise<void> => {
  const { publicKey } = await getVapidKeys();
  res.json({ publicKey });
});

/** Save (or move to this user) a phone's push subscription. */
router.post("/push/subscribe", async (req, res): Promise<void> => {
  const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : "";
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 2000) {
    res.status(400).json({ error: "Invalid subscription" });
    return;
  }
  await db.execute(sql`
    INSERT INTO push_subscriptions (user_id, endpoint)
    VALUES (${req.user!.id}, ${endpoint})
    ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id
  `);
  res.json({ ok: true });
});

router.post("/push/unsubscribe", async (req, res): Promise<void> => {
  const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : "";
  await db.execute(sql`
    DELETE FROM push_subscriptions WHERE endpoint = ${endpoint} AND user_id = ${req.user!.id}
  `);
  res.json({ ok: true });
});

// ── Kodular app phones (OneSignal) ───────────────────────────────────────────
const SUB_ID = /^[0-9a-fA-F-]{20,64}$/;

/** Turn alerts on/off for this Kodular-app phone and link it to whoever is signed in. */
router.post("/push/onesignal", async (req, res): Promise<void> => {
  const id = typeof req.body?.subscriptionId === "string" ? req.body.subscriptionId.trim() : "";
  if (!SUB_ID.test(id)) { res.status(400).json({ error: "Invalid subscription" }); return; }
  const endpoint = ONESIGNAL_PREFIX + id.toLowerCase();
  if (req.body?.optedIn === false) {
    await db.execute(sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint}`);
    res.json({ ok: true, on: false });
    return;
  }
  await db.execute(sql`
    INSERT INTO push_subscriptions (user_id, endpoint)
    VALUES (${req.user!.id}, ${endpoint})
    ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id
  `);
  res.json({ ok: true, on: true, configured: oneSignalConfigured() });
});

router.get("/push/onesignal/status", async (req, res): Promise<void> => {
  const id = typeof req.query.subscriptionId === "string" ? req.query.subscriptionId.trim() : "";
  if (!SUB_ID.test(id)) { res.json({ on: false, configured: oneSignalConfigured() }); return; }
  const found = await db.execute<{ id: number }>(sql`
    SELECT id FROM push_subscriptions
    WHERE endpoint = ${ONESIGNAL_PREFIX + id.toLowerCase()} AND user_id = ${req.user!.id}
  `);
  res.json({ on: found.rows.length > 0, configured: oneSignalConfigured() });
});

/** Send a test notification to this user's phones right now. */
router.post("/push/test", async (req, res): Promise<void> => {
  const delivered = await notifyUser(req.user!.id, {
    title: "✅ Farm alerts are working",
    body: "This phone will get alerts for vaccinations, egg drops, deaths, low feed and missed daily records.",
    tag: "spf-test",
  });
  res.json({ delivered });
});

export default router;

/**
 * Wording for the notification. Public, because the phone's service worker
 * can't send the app's login token; the push subscription endpoint (a long
 * unguessable URL only that phone and our server know) identifies the phone.
 */
export const publicPushRouter: IRouter = Router();
publicPushRouter.get("/push/message", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const generic = {
    title: "PoultryPro",
    body: "Open the app to see what's new.",
    tag: "spf-general",
  };
  const endpoint = typeof req.query.endpoint === "string" ? req.query.endpoint : "";

  if (endpoint) {
    const queued = await popMessage(endpoint);
    if (queued) { res.json(queued); return; }
    // Nothing queued (e.g. it expired) — fall back to live vaccination status.
    const found = await db.execute<{ farm_id: number | null }>(sql`
      SELECT u.farm_id FROM push_subscriptions s JOIN users u ON u.id = s.user_id
      WHERE s.endpoint = ${endpoint}
    `);
    if (found.rows[0]) {
      const vax = buildMessage(await dueVaccinationsFor(found.rows[0].farm_id));
      if (vax) { res.json(vax); return; }
    }
  }
  res.json(generic);
});
