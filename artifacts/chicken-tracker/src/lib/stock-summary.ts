// Inventory stock levels per item — shared by the Expenses → Inventory tab
// and the Reports page so both show the same numbers and alerts.

export type StockEntry = {
  type: "in" | "out" | string;
  item: string;
  quantityKg: number;   // quantity in \`unit\` (despite the name)
  unit: string;
  costUgx?: number | null;
};

export type StockLine = {
  item: string;
  bought: number;
  used: number;
  remaining: number;
  costTotal: number;
  unit: string;
  pctUsed: number;
  // Bar fill for the stock-level bar: % of stock left (full = freshly stocked).
  // Out-of-stock items fill fully so the red colour is visible; low items keep
  // a minimum sliver so the amber colour always shows.
  barPct: number;
  out: boolean;   // nothing left
  low: boolean;   // 20% or less left
};

// Weight units we know how to convert to kg.
const TO_KG: Record<string, number> = {
  "kg": 1,
  "kgs": 1,
  "bags (50 kg)": 50,
  "g": 0.001,
  "grams": 0.001,
  "gram": 0.001,
};

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function summarizeStock(entries: StockEntry[]): StockLine[] {
  const items = Array.from(new Set(entries.map((e) => e.item)));
  return items
    .map((item) => {
      const rows = entries.filter((e) => e.item === item);

      // Always convert known weight units to kg so g / kg / bags mix correctly.
      // If every row uses a known weight unit, display as kg.
      const allWeight = rows.every((e) => TO_KG[(e.unit || "").toLowerCase()] !== undefined);
      const toKg = (e: StockEntry) => {
        const factor = TO_KG[(e.unit || "").toLowerCase()];
        return factor !== undefined ? e.quantityKg * factor : e.quantityKg;
      };

      const ins = rows.filter((e) => e.type === "in");
      const outs = rows.filter((e) => e.type === "out");

      const bought = round3(ins.reduce((s, e) => s + toKg(e), 0));
      const used = round3(outs.reduce((s, e) => s + toKg(e), 0));
      const remaining = Math.max(0, round3(bought - used));
      const out = bought > 0 && remaining <= 0;

      return {
        item,
        bought,
        used,
        remaining,
        costTotal: ins.reduce((s, e) => s + (e.costUgx ?? 0), 0),
        unit: allWeight ? "kg" : (rows[0]?.unit ?? "kg"),
        pctUsed: bought > 0 ? Math.min(100, (used / bought) * 100) : 0,
        barPct: out
          ? 100
          : bought > 0
            ? Math.max(6, Math.min(100, (remaining / bought) * 100))
            : 0,
        out,
        low: !out && bought > 0 && remaining <= bought * 0.2,
      };
    })
    .sort((a, b) => b.bought - a.bought);
}
