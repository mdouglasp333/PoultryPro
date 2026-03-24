import { useState } from "react";
import {
  useGetDailyRecords,
  useDeleteDailyRecord,
  useGetExpenses,
  useDeleteExpense,
  useGetEggProduction,
  useGetSummary,
  useGetFeedFormulation,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useQueryClient } from "@tanstack/react-query";
import {
  Trash2,
  Calendar,
  TrendingUp,
  Wallet,
  Egg,
  BarChart3,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

type Tab = "daily" | "expenses" | "eggs" | "financial";

function fmt(n: number | null | undefined) {
  return Math.round(n ?? 0).toLocaleString();
}
function ugx(n: number | null | undefined) {
  return `UGX ${Math.round(n ?? 0).toLocaleString()}`;
}

function getFeedPhase(ageWeeks: number): string {
  if (ageWeeks < 1) return "Pre Starter";
  if (ageWeeks < 8) return "Starter";
  if (ageWeeks < 12) return "Grower";
  if (ageWeeks < 16) return "Developer";
  if (ageWeeks < 18) return "Pre Layer";
  if (ageWeeks < 20) return "Pre Peak";
  if (ageWeeks < 40) return "Layer 1";
  return "Layer 2";
}

const PHASE_KEYS: Record<string, string> = {
  "Pre Starter": "preStarter",
  Starter: "starter",
  Grower: "grower",
  Developer: "developer",
  "Pre Layer": "preLayer",
  "Pre Peak": "prePeak",
  "Layer 1": "layer1",
  "Layer 2": "layer2",
};

export default function Report() {
  const [tab, setTab] = useState<Tab>("daily");

  const { data: records } = useGetDailyRecords();
  const { data: expenses } = useGetExpenses();
  const { data: production } = useGetEggProduction();
  const { data: summary } = useGetSummary();
  const { data: formulation } = useGetFeedFormulation();
  const deleteRecord = useDeleteDailyRecord();
  const deleteExpense = useDeleteExpense();
  const queryClient = useQueryClient();

  // --- Compute feed cost per day ---
  const phaseCostPerKg: Record<string, number> = {};
  if (formulation?.ingredients) {
    const phases = ["preStarter", "starter", "grower", "developer", "preLayer", "prePeak", "layer1", "layer2"];
    for (const phase of phases) {
      let totalQty = 0;
      let totalCost = 0;
      for (const ing of formulation.ingredients) {
        const qty = (ing as any)[phase] ?? 0;
        totalQty += qty;
        totalCost += qty * ing.pricePerKgUgx;
      }
      phaseCostPerKg[phase] = totalQty > 0 ? totalCost / totalQty : 0;
    }
  }

  const getFlockStartDate = () => summary ? null : null; // summary has flockAgeWeeks
  // We'll compute day offset from the daily record date vs flock start
  // We don't have flock start in summary, but we can infer from age and today's date
  const today = new Date();
  const flockAgeWeeks = summary?.flockAgeWeeks ?? 0;
  const flockStartMs = today.getTime() - flockAgeWeeks * 7 * 24 * 60 * 60 * 1000;

  function feedCostForRecord(date: string, feedKg: number): number {
    const recordDate = new Date(date).getTime();
    const dayOffset = (recordDate - flockStartMs) / (1000 * 60 * 60 * 24);
    const weekOffset = Math.max(0, dayOffset / 7);
    const phase = getFeedPhase(weekOffset);
    const key = PHASE_KEYS[phase] ?? "starter";
    return feedKg * (phaseCostPerKg[key] ?? 0);
  }

  const sortedRecords = records
    ? [...records].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];

  const sortedExpenses = expenses
    ? [...expenses].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "daily", label: "Daily Records", icon: <Calendar className="w-4 h-4" /> },
    { id: "expenses", label: "Expenses", icon: <Wallet className="w-4 h-4" /> },
    { id: "eggs", label: "Egg Production", icon: <Egg className="w-4 h-4" /> },
    { id: "financial", label: "Financial", icon: <TrendingUp className="w-4 h-4" /> },
  ];

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-3xl font-display font-bold text-foreground">Reports</h1>
        <p className="text-muted-foreground mt-1">Complete farm data history and financial analysis.</p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 bg-muted/50 p-1 rounded-xl mb-6 border border-border w-fit">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t.id
                ? "bg-card text-foreground shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* ── DAILY RECORDS TAB ── */}
      {tab === "daily" && (
        <DailyTab
          records={sortedRecords}
          feedCostForRecord={feedCostForRecord}
          deleteRecord={(id) => {
            if (confirm("Delete this record?")) {
              deleteRecord.mutate({ id }, {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
                },
              });
            }
          }}
        />
      )}

      {/* ── EXPENSES TAB ── */}
      {tab === "expenses" && (
        <ExpensesTab
          expenses={sortedExpenses}
          deleteExpense={(id) => {
            if (confirm("Delete this expense?")) {
              deleteExpense.mutate({ id }, {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
                },
              });
            }
          }}
        />
      )}

      {/* ── EGG PRODUCTION TAB ── */}
      {tab === "eggs" && <EggsTab production={production} />}

      {/* ── FINANCIAL TAB ── */}
      {tab === "financial" && (
        <FinancialTab
          summary={summary}
          records={sortedRecords}
          expenses={sortedExpenses}
          feedCostForRecord={feedCostForRecord}
        />
      )}
    </Layout>
  );
}

// ── DAILY RECORDS TABLE ──────────────────────────────────────────────────────

function DailyTab({
  records,
  feedCostForRecord,
  deleteRecord,
}: {
  records: any[];
  feedCostForRecord: (date: string, kg: number) => number;
  deleteRecord: (id: number) => void;
}) {
  const totalFeed = records.reduce((s, r) => s + (r.feedConsumedKg ?? 0), 0);
  const totalEggs = records.reduce((s, r) => s + (r.eggsCollected ?? 0), 0);
  const totalRevenue = records.reduce((s, r) => s + (r.eggRevenueUgx ?? 0) + (r.cullRevenueUgx ?? 0), 0);
  const totalDead = records.reduce((s, r) => s + (r.deadBirdsToday ?? 0), 0);
  const totalFeedCost = records.reduce((s, r) => s + feedCostForRecord(r.date, r.feedConsumedKg ?? 0), 0);

  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
        {[
          { label: "Total Feed", value: `${totalFeed.toFixed(1)} kg` },
          { label: "Feed Cost", value: ugx(totalFeedCost) },
          { label: "Eggs Collected", value: fmt(totalEggs) },
          { label: "Revenue", value: ugx(totalRevenue) },
          { label: "Bird Deaths", value: fmt(totalDead) },
        ].map((s) => (
          <div key={s.label} className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{s.label}</p>
            <p className="font-display font-bold text-base text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="table-container">
        {records.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">No daily records yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr>
                {["Date", "Feed (kg)", "Feed Cost", "Collected", "Sold", "Egg Rev.", "Culled", "Cull Rev.", "Deaths", "Notes", ""].map((h) => (
                  <th key={h} className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {records.map((row) => {
                const fc = feedCostForRecord(row.date, row.feedConsumedKg ?? 0);
                return (
                  <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-3 font-medium whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                        {format(parseISO(row.date), "dd MMM yyyy")}
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.feedConsumedKg ?? 0}</td>
                    <td className="px-3 py-3 tabular-nums text-amber-700 font-medium">
                      {fc > 0 ? ugx(Math.round(fc)) : "—"}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.eggsCollected ?? 0}</td>
                    <td className="px-3 py-3 tabular-nums">{row.eggsSold ?? 0}</td>
                    <td className="px-3 py-3 tabular-nums text-primary font-medium">
                      {(row.eggRevenueUgx ?? 0) > 0 ? ugx(row.eggRevenueUgx) : "—"}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.birdsCulledSold ?? 0}</td>
                    <td className="px-3 py-3 tabular-nums text-primary font-medium">
                      {(row.cullRevenueUgx ?? 0) > 0 ? ugx(row.cullRevenueUgx) : "—"}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {(row.deadBirdsToday ?? 0) > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-destructive/10 text-destructive text-xs font-bold">
                          {row.deadBirdsToday}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground max-w-[140px] truncate">{row.notes || "—"}</td>
                    <td className="px-3 py-3">
                      <button onClick={() => deleteRecord(row.id)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ── EXPENSES TABLE ───────────────────────────────────────────────────────────

function ExpensesTab({
  expenses,
  deleteExpense,
}: {
  expenses: any[];
  deleteExpense: (id: number) => void;
}) {
  const total = expenses.reduce((s, e) => s + (e.amountUgx ?? 0), 0);

  const byCategory: Record<string, number> = {};
  for (const e of expenses) {
    byCategory[e.category] = (byCategory[e.category] ?? 0) + (e.amountUgx ?? 0);
  }
  const categoryData = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value }));

  return (
    <div>
      {/* Summary + Category chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-5">
        <div className="bg-card border border-border rounded-xl px-5 py-4 shadow-sm flex flex-col justify-center">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Total Expenses</p>
          <p className="font-display font-bold text-2xl text-foreground">{ugx(total)}</p>
          <p className="text-xs text-muted-foreground mt-1">{expenses.length} entries</p>
        </div>
        <div className="lg:col-span-2 bg-card border border-border rounded-xl p-5 shadow-sm">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">By Category</p>
          {categoryData.length === 0 ? (
            <p className="text-muted-foreground text-sm">No data yet.</p>
          ) : (
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" barSize={10}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--foreground))", fontSize: 11 }} width={100} />
                  <Tooltip formatter={(v: number) => ugx(v)} contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }} />
                  <Bar dataKey="value" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="table-container">
        {expenses.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">No expenses recorded yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr>
                {["Date", "Category", "Amount (UGX)", "Notes", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {expenses.map((row) => (
                <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    {format(parseISO(row.date), "dd MMM yyyy")}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-secondary/30 text-secondary-foreground text-xs font-medium border border-secondary/50">
                      {row.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{(row.amountUgx ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">{row.notes || "—"}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => deleteExpense(row.id)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-muted/30 font-bold border-t-2 border-border">
                <td className="px-4 py-3" colSpan={2}>Total</td>
                <td className="px-4 py-3 tabular-nums">{total.toLocaleString()}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  );
}

// ── EGG PRODUCTION TABLE ─────────────────────────────────────────────────────

function EggsTab({ production }: { production: any[] | undefined }) {
  const rows = production?.filter((p) => p.productionPct > 0) ?? [];
  const totalProjected = rows.reduce((s, r) => s + Math.round(r.projectedEggs), 0);
  const totalActual = rows.reduce((s, r) => s + (r.actualEggs ?? 0), 0);
  const totalTrays = Math.floor(totalActual / 30);

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 mb-5">
        {[
          { label: "Total Projected", value: fmt(totalProjected) + " eggs" },
          { label: "Total Actual", value: fmt(totalActual) + " eggs" },
          { label: "Trays (30 eggs)", value: fmt(totalTrays) },
        ].map((s) => (
          <div key={s.label} className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{s.label}</p>
            <p className="font-display font-bold text-lg text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Chart */}
      {rows.some((r) => r.actualEggs > 0) && (
        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm mb-5">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Projected vs Actual</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.filter((r) => r.actualEggs > 0)}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} label={{ value: "Week", position: "insideBottom", offset: -2, fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }} />
                <Legend />
                <Bar dataKey="projectedEggs" name="Projected" fill="hsl(var(--muted-foreground)/0.3)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actualEggs" name="Actual" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="table-container max-w-3xl">
        <table className="w-full text-sm">
          <thead>
            <tr>
              {["Week", "Lay Rate", "Projected Eggs", "Actual Eggs", "Trays", "Variance"].map((h) => (
                <th key={h} className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const variance = (row.actualEggs ?? 0) - Math.round(row.projectedEggs);
              const hasActual = (row.actualEggs ?? 0) > 0;
              return (
                <tr key={row.week} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-bold text-muted-foreground">{row.week}</td>
                  <td className="px-4 py-3">{(row.productionPct * 100).toFixed(1)}%</td>
                  <td className="px-4 py-3 tabular-nums">{Math.round(row.projectedEggs).toLocaleString()}</td>
                  <td className="px-4 py-3 tabular-nums font-semibold">{hasActual ? fmt(row.actualEggs) : "—"}</td>
                  <td className="px-4 py-3 tabular-nums">{hasActual ? Math.floor((row.actualEggs ?? 0) / 30) : "—"}</td>
                  <td className="px-4 py-3">
                    {hasActual ? (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${variance >= 0 ? "bg-green-100 text-green-800" : "bg-destructive/10 text-destructive"}`}>
                        {variance >= 0 ? "+" : ""}{variance.toLocaleString()}
                      </span>
                    ) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── FINANCIAL SUMMARY ────────────────────────────────────────────────────────

function FinancialTab({
  summary,
  records,
  expenses,
  feedCostForRecord,
}: {
  summary: any;
  records: any[];
  expenses: any[];
  feedCostForRecord: (date: string, kg: number) => number;
}) {
  if (!summary) return <div className="p-8 text-center text-muted-foreground">Loading financial data...</div>;

  const s = summary;
  const formatUGX = (v: number) =>
    new Intl.NumberFormat("en-UG", { style: "currency", currency: "UGX", maximumFractionDigits: 0 }).format(v || 0);

  // Build monthly feed cost from records
  const monthlyCosts: Record<string, { feedCost: number; revenue: number; otherExpenses: number }> = {};
  for (const r of records) {
    const month = r.date.substring(0, 7); // "YYYY-MM"
    if (!monthlyCosts[month]) monthlyCosts[month] = { feedCost: 0, revenue: 0, otherExpenses: 0 };
    monthlyCosts[month].feedCost += feedCostForRecord(r.date, r.feedConsumedKg ?? 0);
    monthlyCosts[month].revenue += (r.eggRevenueUgx ?? 0) + (r.cullRevenueUgx ?? 0);
  }
  for (const e of expenses) {
    const month = e.date.substring(0, 7);
    if (!monthlyCosts[month]) monthlyCosts[month] = { feedCost: 0, revenue: 0, otherExpenses: 0 };
    monthlyCosts[month].otherExpenses += e.amountUgx ?? 0;
  }

  const monthlyData = Object.entries(monthlyCosts)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, data]) => ({
      month: format(parseISO(month + "-01"), "MMM yyyy"),
      feedCost: Math.round(data.feedCost),
      otherExpenses: Math.round(data.otherExpenses),
      revenue: Math.round(data.revenue),
      profit: Math.round(data.revenue - data.feedCost - data.otherExpenses),
    }));

  const kpis = [
    { label: "Total Revenue", value: formatUGX(s.totalRevenue), color: "text-green-600" },
    { label: "Feed Cost", value: formatUGX(s.totalFeedCost), color: "text-amber-600" },
    { label: "Other Expenses", value: formatUGX(s.totalOtherExpenses), color: "text-orange-600" },
    { label: "Total Expenses", value: formatUGX(s.totalExpenses), color: "text-destructive" },
    { label: "Net Profit / Loss", value: formatUGX(s.netProfit), color: s.netProfit >= 0 ? "text-green-600" : "text-destructive" },
    { label: "Cost per Egg", value: formatUGX(s.costPerEgg), color: "text-foreground" },
    { label: "Break-even / Tray", value: formatUGX(s.breakEvenPricePerTray), color: "text-foreground" },
    { label: "Suggested / Tray", value: formatUGX(s.suggestedPricePerTray), color: "text-primary" },
  ];

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{k.label}</p>
            <p className={`font-display font-bold text-base ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Monthly breakdown chart */}
      {monthlyData.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-5 h-5 text-primary" />
            <h3 className="font-display font-bold text-lg">Monthly Breakdown</h3>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  formatter={(v: number) => formatUGX(v)}
                  contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }}
                />
                <Legend />
                <Bar dataKey="feedCost" name="Feed Cost" stackId="exp" fill="hsl(var(--accent))" radius={[0, 0, 0, 0]} />
                <Bar dataKey="otherExpenses" name="Other Expenses" stackId="exp" fill="hsl(var(--destructive)/0.6)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="revenue" name="Revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Expense breakdown table */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-5 border-b border-border">
          <h3 className="font-display font-bold text-base">Expense Breakdown</h3>
        </div>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-border">
            <tr className="hover:bg-muted/20">
              <td className="px-5 py-3 font-medium">Feed Cost (calculated)</td>
              <td className="px-5 py-3 text-right font-semibold text-amber-700">{formatUGX(s.totalFeedCost)}</td>
            </tr>
            <tr className="hover:bg-muted/20">
              <td className="px-5 py-3 font-medium">Other Expenses</td>
              <td className="px-5 py-3 text-right font-semibold">{formatUGX(s.totalOtherExpenses)}</td>
            </tr>
            <tr className="bg-muted/30 font-bold">
              <td className="px-5 py-3">Total Expenses</td>
              <td className="px-5 py-3 text-right text-destructive">{formatUGX(s.totalExpenses)}</td>
            </tr>
            <tr className="hover:bg-muted/20">
              <td className="px-5 py-3 font-medium">Egg Revenue</td>
              <td className="px-5 py-3 text-right font-semibold text-green-600">{formatUGX(s.totalEggRevenue)}</td>
            </tr>
            <tr className="hover:bg-muted/20">
              <td className="px-5 py-3 font-medium">Cull Revenue</td>
              <td className="px-5 py-3 text-right font-semibold text-green-600">{formatUGX(s.totalCullRevenue)}</td>
            </tr>
            <tr className="bg-muted/30 font-bold">
              <td className="px-5 py-3">Net Profit / Loss</td>
              <td className={`px-5 py-3 text-right ${s.netProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
                {formatUGX(s.netProfit)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
