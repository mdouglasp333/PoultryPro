/**
 * Farm alerts sent as phone notifications (see push.ts for delivery).
 *
 *  - Production: egg collection well below the past week's average, or an
 *    unusual number of deaths. Checked once per daily record; today's record
 *    is only checked from 18:00 so part-day counts don't cause false alarms.
 *  - Missing record: at 19:00, if a flock in use has no record for today.
 *  - Feed low: from 07:00, if feed on hand covers 5 days or fewer.
 *  - Weekly summary: Monday from 07:00, last week's figures (managers only).
 *
 * Every alert is claimed in push_alert_log first, so it is sent only once.
 */
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { claimAlert, notifyFarm, releaseAlert } from "./push";

// Feed ingredients as named in the Inventory screen.
const FEED_ITEMS = [
  "Maize Bran", "Maize Broken", "Soya Cake", "Sunflower Cake",
  "Galdus Layer", "KBC 30/35", "KLC 5", "Limestone/Shells",
];
const UNIT_TO_KG: Record<string, number> = { "kg": 1, "bags (50 kg)": 50, "g": 0.001 };

const EGG_DROP_THRESHOLD = 0.8;   // alert below 80% of the 7-day average
const MIN_EGG_AVG = 20;           // ignore tiny numbers (e.g. point of lay)
const MIN_DEATHS = 3;             // never alert for fewer deaths than this
const DEATH_MULTIPLE = 3;         // …and only if 3× the usual daily deaths
const FEED_DAYS_WARNING = 5;

type Flock = { id: number; farm_id: number; name: string; bird_type: string };

// ── helpers ───────────────────────────────────────────────────────────────────
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const fmtDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const num = (n: number) => Math.round(n).toLocaleString("en-US");
const ugx = (n: number) => `UGX ${num(n)}`;
const toDateStr = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

async function activeFlocks(): Promise<Flock[]> {
  const res = await db.execute<Flock>(sql`
    SELECT id, farm_id, name, bird_type FROM flocks WHERE is_active = TRUE ORDER BY id
  `);
  return res.rows;
}

/** Only bother working out alerts when someone has notifications on. */
async function anyoneSubscribed(): Promise<boolean> {
  const res = await db.execute<{ n: number }>(sql`SELECT COUNT(*)::int AS n FROM push_subscriptions`);
  return Number(res.rows[0]?.n ?? 0) > 0;
}

type DayRecord = { date: string; eggs: number; dead: number; feed: number };

async function recentRecords(flock: Flock, from: string, to: string): Promise<DayRecord[]> {
  const res =
    flock.bird_type === "broiler"
      ? await db.execute<{ date: unknown; eggs: number; dead: number; feed: number }>(sql`
          SELECT date::text AS date, 0 AS eggs, COALESCE(dead_birds_today, 0) AS dead, COALESCE(feed_consumed_kg, 0) AS feed
          FROM broiler_daily_records
          WHERE flock_id = ${flock.id} AND date BETWEEN ${from}::date AND ${to}::date
          ORDER BY date`)
      : await db.execute<{ date: unknown; eggs: number; dead: number; feed: number }>(sql`
          SELECT date::text AS date, COALESCE(eggs_collected, 0) AS eggs, COALESCE(dead_birds_today, 0) AS dead,
                 COALESCE(feed_consumed_kg, 0) AS feed
          FROM daily_records
          WHERE flock_id = ${flock.id} AND date BETWEEN ${from}::date AND ${to}::date
          ORDER BY date`);
  return res.rows.map((r) => ({
    date: toDateStr(r.date),
    eggs: Number(r.eggs),
    dead: Number(r.dead),
    feed: Number(r.feed),
  }));
}

// ── 1. Production drop / unusual deaths ───────────────────────────────────────
export async function runProductionAlerts(today: string, hour: number): Promise<void> {
  if (!(await anyoneSubscribed())) return;
  for (const flock of await activeFlocks()) {
    const records = await recentRecords(flock, addDays(today, -10), today);
    const byDate = new Map(records.map((r) => [r.date, r]));

    // Check yesterday and the day before always; today only from 18:00.
    const candidates = [addDays(today, -2), addDays(today, -1)];
    if (hour >= 18) candidates.push(today);

    for (const day of candidates) {
      const rec = byDate.get(day);
      if (!rec) continue;
      const prior = records.filter((r) => r.date >= addDays(day, -7) && r.date < day);
      if (prior.length < 4) continue; // not enough history to compare

      const lines: string[] = [];
      let title = "";

      // Eggs (layers). 0 means "not filled in", so it's skipped.
      const eggDays = prior.filter((r) => r.eggs > 0);
      if (flock.bird_type !== "broiler" && rec.eggs > 0 && eggDays.length >= 4) {
        const avg = eggDays.reduce((s, r) => s + r.eggs, 0) / eggDays.length;
        if (avg >= MIN_EGG_AVG && rec.eggs < avg * EGG_DROP_THRESHOLD) {
          const pct = Math.round((1 - rec.eggs / avg) * 100);
          title = "📉 Egg production dropped";
          lines.push(`${num(rec.eggs)} eggs on ${fmtDate(day)} vs usual ~${num(avg)} (−${pct}%).`);
        }
      }

      // Deaths (all flocks)
      const avgDead = prior.reduce((s, r) => s + r.dead, 0) / prior.length;
      if (rec.dead >= MIN_DEATHS && rec.dead >= avgDead * DEATH_MULTIPLE) {
        title = title ? "⚠️ Egg drop and unusual deaths" : "⚠️ Unusual number of deaths";
        lines.push(
          `${num(rec.dead)} birds died on ${fmtDate(day)} (usual ~${avgDead < 1 ? avgDead.toFixed(1) : num(avgDead)}/day).`,
        );
      }

      if (!lines.length) continue;
      if (!(await claimAlert(`prod:${flock.id}:${day}`))) continue;
      lines.push("Check feed, water, lighting and signs of disease.");
      await notifyFarm(flock.farm_id, {
        title: `${title} — ${flock.name}`,
        body: lines.join("\n"),
        tag: `spf-production-${flock.id}`,
      });
    }
  }
}

// ── 2. Daily record not entered ───────────────────────────────────────────────
export async function runMissingRecordReminders(today: string): Promise<void> {
  if (!(await anyoneSubscribed())) return;
  for (const flock of await activeFlocks()) {
    const records = await recentRecords(flock, addDays(today, -14), today);
    if (records.length === 0) continue; // flock not being recorded at the moment
    if (records.some((r) => r.date === today)) continue;
    if (!(await claimAlert(`missing:${flock.id}:${today}`))) continue;
    const what = flock.bird_type === "broiler" ? "birds, feed and deaths" : "eggs, feed and deaths";
    await notifyFarm(flock.farm_id, {
      title: `📝 Today's record not entered — ${flock.name}`,
      body: `No daily record for today yet. Please log today's ${what} before you forget.`,
      tag: `spf-missing-${flock.id}`,
    });
  }
}

// ── 3. Feed running low ───────────────────────────────────────────────────────
export async function runFeedAlerts(today: string): Promise<void> {
  if (!(await anyoneSubscribed())) return;
  for (const flock of await activeFlocks()) {
    const inv = await db.execute<{ type: string; quantity_kg: number; unit: string; date: unknown }>(sql`
      SELECT type, quantity_kg, unit, date::text AS date FROM inventory_entries
      WHERE flock_id = ${flock.id} AND item IN (${sql.join(FEED_ITEMS.map((i) => sql`${i}`), sql`, `)})
    `);
    let boughtKg = 0;
    let usedKg = 0;
    let firstIn: string | null = null;
    let lastIn: string | null = null;
    for (const e of inv.rows) {
      const factor = UNIT_TO_KG[e.unit];
      if (factor === undefined) continue; // e.g. "units" — can't convert to kg
      const kg = Number(e.quantity_kg) * factor;
      const d = toDateStr(e.date);
      if (e.type === "in") {
        boughtKg += kg;
        if (!firstIn || d < firstIn) firstIn = d;
        if (!lastIn || d > lastIn) lastIn = d;
      } else {
        usedKg += kg;
      }
    }
    // Only for flocks whose feed stock is actually being tracked.
    if (!firstIn || !lastIn || lastIn < addDays(today, -90)) continue;

    // Feed eaten per the daily records since the first purchase. Use whichever
    // is larger — stock-outs or daily consumption — so it works whether or not
    // staff record stock-outs in Inventory.
    const recs = await recentRecords(flock, firstIn, today);
    const eatenKg = recs.reduce((s, r) => s + r.feed, 0);
    const onHandKg = boughtKg - Math.max(usedKg, eatenKg);

    const lastWeek = recs.filter((r) => r.date >= addDays(today, -7) && r.date < today && r.feed > 0);
    if (lastWeek.length < 3) continue;
    const perDay = lastWeek.reduce((s, r) => s + r.feed, 0) / lastWeek.length;
    if (perDay <= 0) continue;
    const daysLeft = onHandKg / perDay;
    if (daysLeft > FEED_DAYS_WARNING) continue;
    if (!(await claimAlert(`feed:${flock.id}:${today}`))) continue;

    const body =
      onHandKg <= 0
        ? `Your records show all the feed bought has been used (~${num(perDay)} kg/day). ` +
          "Buy feed now, or add the latest purchase under Expenses → Inventory if it's missing."
        : `About ${Math.max(1, Math.floor(daysLeft))} day${Math.floor(daysLeft) === 1 ? "" : "s"} left ` +
          `(~${num(onHandKg)} kg at ~${num(perDay)} kg/day). Time to buy feed.`;
    await notifyFarm(flock.farm_id, {
      title: `🌾 Feed running low — ${flock.name}`,
      body,
      tag: `spf-feed-${flock.id}`,
    });
  }
}

// ── 4. Monday summary (managers and admins) ──────────────────────────────────
// `today` is the Monday the summary belongs to. On Tuesday the scheduler calls
// this again with Monday's date as a catch-up, in case the server was asleep or
// no phone could be reached on Monday — the alert key stops a second copy.
export async function runWeeklySummary(today: string): Promise<void> {
  if (!(await anyoneSubscribed())) return;
  const from = addDays(today, -7); // last Monday
  const to = addDays(today, -1);   // Sunday
  const farms = await db.execute<{ farm_id: number }>(sql`
    SELECT DISTINCT farm_id FROM flocks WHERE is_active = TRUE
  `);

  for (const { farm_id: farmId } of farms.rows) {
    if (!(await claimAlert(`weekly:${farmId}:${today}`))) continue;
    const r = await db.execute<{
      eggs: number; deaths: number; sales: number; expenses: number; owed: number; layer_flocks: number;
    }>(sql`
      WITH fl AS (SELECT id, bird_type FROM flocks WHERE farm_id = ${farmId})
      SELECT
        (SELECT COALESCE(SUM(eggs_collected), 0) FROM daily_records
           WHERE flock_id IN (SELECT id FROM fl) AND date BETWEEN ${from}::date AND ${to}::date) AS eggs,
        (SELECT COALESCE(SUM(dead_birds_today), 0) FROM daily_records
           WHERE flock_id IN (SELECT id FROM fl) AND date BETWEEN ${from}::date AND ${to}::date)
        + (SELECT COALESCE(SUM(dead_birds_today), 0) FROM broiler_daily_records
           WHERE flock_id IN (SELECT id FROM fl) AND date BETWEEN ${from}::date AND ${to}::date) AS deaths,
        (SELECT COALESCE(SUM(total_ugx), 0) FROM egg_sales
           WHERE flock_id IN (SELECT id FROM fl) AND date BETWEEN ${from}::date AND ${to}::date)
        + (SELECT COALESCE(SUM(total_ugx), 0) FROM bird_sales
           WHERE flock_id IN (SELECT id FROM fl) AND date BETWEEN ${from}::date AND ${to}::date)
        + (SELECT COALESCE(SUM(total_revenue_ugx), 0) FROM broiler_sales
           WHERE flock_id IN (SELECT id FROM fl) AND date BETWEEN ${from}::date AND ${to}::date) AS sales,
        (SELECT COALESCE(SUM(amount_ugx), 0) FROM expenses
           WHERE flock_id IN (SELECT id FROM fl) AND date BETWEEN ${from}::date AND ${to}::date
             AND category <> 'Donation to another flock') AS expenses,
        (SELECT COALESCE(SUM(total_ugx - amount_paid_ugx - COALESCE(written_off_ugx, 0)), 0) FROM (
           SELECT total_ugx, amount_paid_ugx, credit_applied, written_off_ugx FROM egg_sales WHERE flock_id IN (SELECT id FROM fl)
           UNION ALL
           SELECT total_ugx, amount_paid_ugx, credit_applied, written_off_ugx FROM bird_sales WHERE flock_id IN (SELECT id FROM fl)
         ) s WHERE total_ugx > (amount_paid_ugx + COALESCE(written_off_ugx, 0)) AND (credit_applied IS NULL OR credit_applied = FALSE)) AS owed,
        (SELECT COUNT(*) FROM fl WHERE bird_type <> 'broiler') AS layer_flocks
    `);
    const t = r.rows[0];
    if (!t) continue;
    const eggs = Number(t.eggs);
    const lines: string[] = [];
    if (Number(t.layer_flocks) > 0) lines.push(`Eggs: ${num(eggs)} (~${num(eggs / 7)}/day)`);
    lines.push(`Sales: ${ugx(Number(t.sales))}`);
    lines.push(`Expenses: ${ugx(Number(t.expenses))}`);
    // Feed purchases are recorded under Expenses, so this is the full picture.
    const profit = Number(t.sales) - Number(t.expenses);
    lines.push(profit >= 0 ? `Profit: ${ugx(profit)} ✅` : `Loss: ${ugx(-profit)} 🔻`);
    lines.push(`Deaths: ${num(Number(t.deaths))}`);
    if (Number(t.owed) > 0) lines.push(`Customers owe you: ${ugx(Number(t.owed))}`);

    const delivered = await notifyFarm(
      farmId,
      {
        title: `📊 Last week: ${fmtDate(from)} – ${fmtDate(to)}`,
        body: lines.join("\n"),
        tag: "spf-weekly-summary",
      },
      { managersOnly: true },
    );
    // Nobody received it (no manager phone signed up yet, or the push service
    // refused) — release the key so the next check tries again.
    if (delivered === 0) await releaseAlert(`weekly:${farmId}:${today}`);
  }
}
