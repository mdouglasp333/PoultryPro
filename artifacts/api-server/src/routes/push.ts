import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  getVapidKeys,
  dueVaccinationsFor,
  buildMessage,
  pushToUser,
} from "../lib/push";

const router: IRouter = Router();

/** userId → time a test was requested; the next message fetch shows test wording. */
const testRequests = new Map<number, number>();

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

/** Send a test notification to this user's phones right now. */
router.post("/push/test", async (req, res): Promise<void> => {
  testRequests.set(req.user!.id, Date.now());
  const delivered = await pushToUser(req.user!.id);
  res.json({ delivered });
});

export default router;

/**
 * Wording for the notification. Public, because the phone's service worker
 * can't send the app's login token; the push subscription endpoint (a long
 * unguessable URL only that phone and our server know) identifies the user.
 */
export const publicPushRouter: IRouter = Router();
publicPushRouter.get("/push/message", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const generic = {
    title: "Stephens Poultry Farm",
    body: "Open the app to check the vaccination calendar.",
  };
  const endpoint = typeof req.query.endpoint === "string" ? req.query.endpoint : "";
  let owner: { id: number; farmId: number | null } | null = null;
  if (endpoint) {
    const found = await db.execute<{ user_id: number; farm_id: number | null }>(sql`
      SELECT s.user_id, u.farm_id FROM push_subscriptions s
      JOIN users u ON u.id = s.user_id
      WHERE s.endpoint = ${endpoint}
    `);
    const row = found.rows[0];
    if (row) owner = { id: row.user_id, farmId: row.farm_id };
  } else if (req.user) {
    owner = { id: req.user.id, farmId: req.user.farmId };
  }
  if (!owner) { res.json(generic); return; }

  const message = buildMessage(await dueVaccinationsFor(owner.farmId));
  const testAt = testRequests.get(owner.id);
  if (testAt && Date.now() - testAt < 2 * 60_000) {
    testRequests.delete(owner.id);
    res.json(
      message
        ? { ...message, title: `✅ Test · ${message.title}` }
        : {
            title: "✅ Reminders are working",
            body: "Nothing is due right now. You'll be notified at 7am when a vaccination is due.",
          },
    );
    return;
  }
  res.json(message ?? generic);
});
