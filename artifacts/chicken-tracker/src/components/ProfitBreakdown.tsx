import { useState, useMemo } from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

export interface DailyFinancial {
  date: string;
  revenue: number;
  expenses: number;
  profit: number;
}

type Period = "day" | "week" | "month" | "quarter" | "year";

const PERIODS: { key: Period; label: string }[] = [
  { key: "day",     label: "Daily"    },
  { key: "week",    label: "Weekly"   },
  { key: "month",   label: "Monthly"  },
  { key: "quarter", label: "Quarterly"},
  { key: "year",    label: "Yearly"   },
];

const UGX = (v: number) =>
  `UGX ${Math.round(Math.abs(v)).toLocaleString()}${v < 0 ? " (loss)" : ""}`;

const K = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)    return `${(v / 1_000).toFixed(0)}K`;
  return String(Math.round(v));
};

function getPeriodKey(date: string, period: Period): string {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth(); // 0-indexed
  switch (period) {
    case "day":
      return date;
    case "week": {
      // ISO week: find Monday of the week
      const day = d.getUTCDay(); // 0=Sun, 1=Mon...
      const diff = (day === 0 ? -6 : 1 - day);
      const mon = new Date(d);
      mon.setUTCDate(d.getUTCDate() + diff);
      return mon.toISOString().split("T")[0];
    }
    case "month":
      return `${y}-${String(m + 1).padStart(2, "0")}`;
    case "quarter":
      return `${y}-Q${Math.floor(m / 3) + 1}`;
    case "year":
      return String(y);
  }
}

function formatPeriodLabel(key: string, period: Period): string {
  switch (period) {
    case "day": {
      const d = new Date(key);
      return d.toLocaleDateString("en-UG", { day: "numeric", month: "short", timeZone: "UTC" });
    }
    case "week": {
      const d = new Date(key);
      return `Wk ${d.toLocaleDateString("en-UG", { day: "numeric", month: "short", timeZone: "UTC" })}`;
    }
    case "month": {
      const [y, m] = key.split("-");
      return new Date(Number(y), Number(m) - 1, 1)
        .toLocaleDateString("en-UG", { month: "short", year: "2-digit" });
    }
    case "quarter":
      return key.replace("-", " ");
    case "year":
      return key;
  }
}

function aggregate(data: DailyFinancial[], period: Period) {
  const map = new Map<string, { revenue: number; expenses: number }>();
  for (const row of data) {
    const key = getPeriodKey(row.date, period);
    const existing = map.get(key) ?? { revenue: 0, expenses: 0 };
    existing.revenue  += row.revenue;
    // expenses = only recorded expenses; feed cost is excluded (reference only)
    existing.expenses += row.expenses;
    map.set(key, existing);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, vals]) => ({
      key,
      label: formatPeriodLabel(key, period),
      revenue: vals.revenue,
      expenses: vals.expenses,
      profit: vals.revenue - vals.expenses,
    }));
}

interface Props {
  dailyFinancials: DailyFinancial[];
  flockType?: "layer" | "broiler";
  /** Pass the API's authoritative totals so KPI cards are always accurate */
  overrideTotals?: { revenue: number; expenses: number; profit: number };
}

export function ProfitBreakdown({ dailyFinancials, flockType = "layer", overrideTotals }: Props) {
  const [period, setPeriod] = useState<Period>("week");

  const rows = useMemo(() => aggregate(dailyFinancials, period), [dailyFinancials, period]);

  const computedTotals = useMemo(() => {
    const t = rows.reduce(
      (acc, r) => ({ revenue: acc.revenue + r.revenue, expenses: acc.expenses + r.expenses }),
      { revenue: 0, expenses: 0 }
    );
    return { ...t, profit: t.revenue - t.expenses };
  }, [rows]);

  // Use authoritative API totals for KPI cards if provided; fall back to aggregated
  const totals = overrideTotals ?? computedTotals;

  if (!dailyFinancials || dailyFinancials.length === 0) {
    return (
      <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
        <h3 className="font-display font-bold text-lg text-foreground mb-2">Profit Breakdown</h3>
        <div className="flex items-center justify-center h-28 text-muted-foreground text-sm">
          No financial records yet — add daily records to see profit trends
        </div>
      </div>
    );
  }

  const isBroiler = flockType === "broiler";
  const note = isBroiler
    ? "Sale revenue minus recorded expenses only — feed cost is reference only and not counted here"
    : "Revenue from eggs, culls & manure minus recorded expenses only — feed cost is reference only and not counted here";

  return (
    <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h3 className="font-display font-bold text-lg text-foreground">Profit Breakdown</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{note}</p>
        </div>
        {/* Period selector */}
        <div className="flex items-center gap-1 bg-muted/60 rounded-xl p-1 self-start sm:self-auto">
          {PERIODS.map(p => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                period === p.key
                  ? "bg-card shadow text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        {[
          { label: "Total Revenue", value: totals.revenue, color: "text-emerald-600" },
          { label: "Total Expenses", value: totals.expenses, color: "text-orange-500" },
          { label: "Net Profit / Loss", value: totals.profit, color: totals.profit >= 0 ? "text-emerald-700" : "text-red-600" },
        ].map(kpi => (
          <div key={kpi.label} className="bg-muted/30 rounded-xl p-3 text-center">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mb-1">{kpi.label}</p>
            <p className={`text-base font-bold ${kpi.color} leading-tight`}>{K(kpi.value)}</p>
            <p className="text-[9px] text-muted-foreground mt-0.5">{UGX(kpi.value)}</p>
          </div>
        ))}
      </div>

      {/* Area Chart */}
      {rows.length > 0 && (
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={rows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#059669" stopOpacity={0.18} />
                <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#10b981" stopOpacity={0.14} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#f97316" stopOpacity={0.14} />
                <stop offset="95%" stopColor="#f97316" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false} tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              tickFormatter={K}
              tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false} tickLine={false}
              width={42}
            />
            <Tooltip
              contentStyle={{
                background: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "0.75rem",
                fontSize: 12,
              }}
              formatter={(val: number, name: string) => [UGX(val), name]}
              labelStyle={{ fontWeight: 600, marginBottom: 4 }}
            />
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
            />
            <Area type="monotone" dataKey="revenue"  name="Revenue"  stroke="#10b981" strokeWidth={2} fill="url(#revenueGrad)" dot={false} />
            <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#f97316" strokeWidth={2} fill="url(#expenseGrad)" dot={false} />
            <Area type="monotone" dataKey="profit"   name="Profit"   stroke="#059669" strokeWidth={2.5} fill="url(#profitGrad)" strokeDasharray={totals.profit < 0 ? "6 3" : undefined} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      )}

      {/* Table */}
      {rows.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="px-4 py-2.5 text-left font-semibold text-muted-foreground text-xs uppercase tracking-wide">Period</th>
                <th className="px-4 py-2.5 text-right font-semibold text-muted-foreground text-xs uppercase tracking-wide">Revenue</th>
                <th className="px-4 py-2.5 text-right font-semibold text-muted-foreground text-xs uppercase tracking-wide">Expenses</th>
                <th className="px-4 py-2.5 text-right font-semibold text-muted-foreground text-xs uppercase tracking-wide">Profit / Loss</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((row, i) => {
                const isProfit = row.profit >= 0;
                return (
                  <tr key={row.key} className={`border-b border-border/50 ${i % 2 === 0 ? "" : "bg-muted/20"} hover:bg-muted/30 transition-colors`}>
                    <td className="px-4 py-2.5 font-medium text-foreground">{row.label}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-700 font-medium">{K(row.revenue)}</td>
                    <td className="px-4 py-2.5 text-right text-orange-600">{K(row.expenses)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`flex items-center justify-end gap-1 font-semibold ${isProfit ? "text-emerald-700" : "text-red-600"}`}>
                        {isProfit
                          ? <TrendingUp className="w-3 h-3" />
                          : row.profit === 0 ? <Minus className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {K(row.profit)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/40 font-bold">
                <td className="px-4 py-3 text-foreground text-sm">Total</td>
                <td className="px-4 py-3 text-right text-emerald-700">{K(totals.revenue)}</td>
                <td className="px-4 py-3 text-right text-orange-600">{K(totals.expenses)}</td>
                <td className="px-4 py-3 text-right">
                  <span className={`flex items-center justify-end gap-1 ${totals.profit >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                    {totals.profit >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                    {K(totals.profit)}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
