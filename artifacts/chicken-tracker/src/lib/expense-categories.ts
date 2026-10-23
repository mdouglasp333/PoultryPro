/**
 * Expense categories, in groups. You pick the item (e.g. "Soya Cake") when
 * recording; reports add items up into their group (e.g. "Feed").
 * Must stay in step with api-server/src/lib/expense-categories.ts.
 */

// Must match TRANSFER_CATEGORY on the server (lib/flock-transfers.ts).
export const TRANSFER_CATEGORY = "Donation to another flock";

export const EXPENSE_GROUPS: { group: string; items: string[] }[] = [
  { group: "Feed", items: [
    "Maize Bran", "Maize Broken", "Soya Cake", "Sunflower Cake", "Galdus Layer",
    "KBC 30/35", "KLC 5", "Limestone/Shells", "Toxin Binder", "Feed milling", "Other feed",
  ] },
  { group: "Health", items: ["Vaccinations", "Dewormers", "Vitamins", "Medicines", "Disinfectants", "Vet & health supplies"] },
  { group: "Labour", items: ["Labor"] },
  { group: "Utilities", items: ["Electricity", "Water", "Charcoal & heating"] },
  { group: "Birds", items: ["Chicks / birds purchase"] },
  { group: "Equipment & repairs", items: ["Feeders & drinkers", "Brooder equipment", "Tools & equipment", "Housing & repairs"] },
  { group: "Packaging & selling", items: ["Egg trays", "Market fees"] },
  { group: "Transport", items: ["Transport", "Fuel"] },
  { group: "Other", items: ["Other"] },
];

/** Every item you can choose, in group order (plus the flock-donation transfer). */
export const EXPENSE_CATEGORIES = [TRANSFER_CATEGORY, ...EXPENSE_GROUPS.flatMap(g => g.items)];

// Old names that are no longer offered but may be on past records.
const LEGACY: Record<string, string> = { "Utilities": "Utilities" };

const GROUP_OF = new Map<string, string>();
for (const g of EXPENSE_GROUPS) for (const i of g.items) GROUP_OF.set(i.toLowerCase(), g.group);

/** The report group an expense category belongs to ("Other" if unknown). */
export function expenseGroupOf(category: string | null | undefined): string {
  const c = (category ?? "").trim();
  if (c === TRANSFER_CATEGORY) return "Transfers";
  return LEGACY[c] ?? GROUP_OF.get(c.toLowerCase()) ?? "Other";
}

export type ExpenseGroupTotal = { group: string; total: number; items: { name: string; total: number }[] };

/** Expenses (transfers left out) added up by group then item, biggest first. */
export function groupExpenses(expenses: { category: string; amountUgx?: number | null }[]): ExpenseGroupTotal[] {
  const groups = new Map<string, Map<string, number>>();
  for (const e of expenses) {
    if (e.category === TRANSFER_CATEGORY) continue;
    const g = expenseGroupOf(e.category);
    const items = groups.get(g) ?? new Map<string, number>();
    items.set(e.category, (items.get(e.category) ?? 0) + (e.amountUgx ?? 0));
    groups.set(g, items);
  }
  return [...groups.entries()]
    .map(([group, items]) => ({
      group,
      total: [...items.values()].reduce((a, b) => a + b, 0),
      items: [...items.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => (a.group === "Other" ? 1 : 0) - (b.group === "Other" ? 1 : 0) || b.total - a.total);
}
