/**
 * One-time tidy-up when expense categories were grouped (Feed, Health, …):
 * past "Other" and "Utilities" expenses are moved to the new item that fits
 * their notes (e.g. "Charcoal" → "Charcoal & heating", "Feeders" →
 * "Feeders & drinkers"). Entries whose notes match nothing stay as they are.
 *
 * Runs once per database (recorded in app_migrations). The old category is
 * kept in expenses.category_before_regroup so any move can be checked or undone.
 * The matching fund-ledger line (transactions, reference_type 'expense') is
 * renamed too so the ledger and the expense list agree.
 */
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const KEY = "expense-regroup-2026-10";

// First match wins, so more specific rules come first.
export const RECATEGORY_RULES: { to: string; re: RegExp }[] = [
  { to: "Egg trays",               re: /egg\s*-?\s*tray|trays? (of|for) eggs/i },
  { to: "Chicks / birds purchase", re: /\bchicks?\b(?!\s*(mash|feeds?|marsh|starter|feeders?|drinkers?|guard))|day[\s-]*old|point[\s-]*of[\s-]*lay|\bpullets?\b|\bkuroiler|birds? (bought|purchase)|buy(ing)? birds/i },
  { to: "Feeders & drinkers",      re: /feeders?|drinkers?|nipple|water(ing)? trough|feed(ing)? trough|\btrays?\b/i },
  { to: "Brooder equipment",       re: /brooder|brooding|heater|heat lamp|\bbulbs?\b|thermometer|chick guard/i },
  { to: "Vaccinations",            re: /vaccin|newcastle|gumboro|fowl\s*pox|lasota|marek/i },
  { to: "Dewormers",               re: /deworm|piperazine|levamisole|albendazole/i },
  { to: "Vitamins",                re: /vitamin|multivit|electrolyte|glucose|amino/i },
  { to: "Vet & health supplies",   re: /syringe|needle|gloves?|cotton wool|\bvet\b|veterinar/i },
  { to: "Medicines",               re: /anti[\s-]*cocci|coccid|antibiotic|medicine|\bdrugs?\b|tetracycline|oxytet|amprol|tylosin|enrofl|sulpha|treatment/i },
  { to: "Disinfectants",           re: /disinfect|\bjik\b|bleach|virkon|dettol|foot\s*bath/i },
  { to: "Charcoal & heating",      re: /charcoal|firewood|paraffin|kerosene|\bgas\b/i },
  { to: "Tools & equipment",       re: /scales?\b|weigh|wheel\s*barrow|spray(er| pump)|bucket|basin|jerry\s*can|tarpaulin|\bpanga|\bhoe\b|\btools?\b/i },
  { to: "Housing & repairs",       re: /repair|nails?\b|iron sheet|timber|cement|wire mesh|chicken wire|construct|roof|padlock|paint|\bpoles?\b|bricks?|welding|fix(ing)?\b/i },
  { to: "Labor",                   re: /wages?|salary|worker|labou?r|casual|helper|attendant/i },
  { to: "Fuel",                    re: /\bfuel|petrol|diesel/i },
  { to: "Transport",               re: /transport|boda|delivery|\btaxi|fare\b|carriage|lorry/i },
  { to: "Feed milling",            re: /milling|\bmill\b|grind/i },
  { to: "Other feed",              re: /silver\s*fish|mukene|fish\s*meal|premix|concentrate|\bmash\b|\bfeeds?\b/i },
  { to: "Electricity",             re: /electric|\byaka\b|umeme|power\b/i },
  { to: "Water",                   re: /water|nwsc|borehole/i },
  { to: "Market fees",             re: /market|\bdues\b|\btax\b|levy|licen[cs]e/i },
];

export function recategorize(category: string, notes: string | null): string | null {
  const text = (notes ?? "").trim();
  if (text) for (const r of RECATEGORY_RULES) if (r.re.test(text)) return r.to;
  return null;
}

export async function regroupLegacyExpenses(): Promise<void> {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS app_migrations (key TEXT PRIMARY KEY, done_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), details TEXT)`);
  await db.execute(sql`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS category_before_regroup TEXT`);
  const done = await db.execute(sql`SELECT 1 FROM app_migrations WHERE key = ${KEY}`);
  if (done.rows.length) return;

  const rows = (await db.execute<{ id: number; category: string; notes: string | null }>(sql`
    SELECT id, category, notes FROM expenses WHERE category IN ('Other', 'Utilities')
  `)).rows;

  const moves = rows
    .map((r) => ({ id: Number(r.id), from: r.category, to: recategorize(r.category, r.notes) }))
    .filter((m): m is { id: number; from: string; to: string } => !!m.to && m.to !== m.from);

  await db.transaction(async (tx) => {
    for (const m of moves) {
      await tx.execute(sql`UPDATE expenses SET category_before_regroup = category, category = ${m.to} WHERE id = ${m.id}`);
      await tx.execute(sql`
        UPDATE transactions SET category = ${m.to}
        WHERE reference_type = 'expense' AND reference_id = ${m.id} AND category = ${m.from}
      `);
    }
    const counts: Record<string, number> = {};
    for (const m of moves) counts[m.to] = (counts[m.to] ?? 0) + 1;
    await tx.execute(sql`
      INSERT INTO app_migrations (key, details) VALUES (${KEY}, ${JSON.stringify({ checked: rows.length, moved: moves.length, counts })})
      ON CONFLICT (key) DO NOTHING
    `);
  });
  console.log(`[expense-regroup] Checked ${rows.length} Other/Utilities expenses, moved ${moves.length}.`);
}
