import { useEffect, useState } from "react";
import { customFetch } from "@workspace/api-client-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar,
} from "recharts";
import {
  Drumstick, Scale, Wheat, TrendingUp, CircleDollarSign,
  BarChart3, FileDown, Calendar, Receipt, ShoppingCart, Plus, Trash2, CheckCircle,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import * as XLSX from "xlsx";
import { useAuth } from "@/lib/auth";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
const fmt = (n: number | null | undefined, dec = 0) =>
  dec === 0 ? Math.round(n ?? 0).toLocaleString() : (n ?? 0).toFixed(dec);

interface SaleEntry {
  id: number;
  date: string;
  birdsQty: number;
  avgWeightKg: number;
  pricePerKgUgx: number;
  totalRevenueUgx: number;
  notes: string;
}

interface BroilerSummary {
  birdsStart: number;
  birdsAlive: number;
  totalDeaths: number;
  mortalityRate: number;
  totalFeedKg: number;
  totalFeedCostUgx: number;
  totalOtherExpensesUgx: number;
  totalCostUgx: number;
  estimatedRevenueUgx: number;
  totalActualRevenueUgx: number;
  hasSales: boolean;
  netProfitUgx: number;
  latestWeightG: number;
  targetWeightG: number;
  weightProgress: number;
  fcr: number;
  pricePerKgUgx: number;
  flockAgeDays: number;
  recordCount: number;
  flockName: string;
  startDate: string;
  weightHistory: Array<{
    date: string;
    weightG: number | null;
    feedKg: number;
    birdsAlive: number;
    deaths: number;
    feedCostUgx: number;
  }>;
  expenses: Array<{
    id: number;
    date: string;
    category: string;
    amountUgx: number;
    notes: string;
  }>;
  expensesByCategory: Record<string, number>;
  sales: SaleEntry[];
}

type Tab = "overview" | "records" | "expenses" | "revenue" | "financial";

function StatCard({ label, value, sub, icon: Icon, orange = false, green = false }: {
  label: string; value: string; sub?: string; icon: React.ElementType; orange?: boolean; green?: boolean;
}) {
  return (
    <div className={`rounded-2xl border p-4 ${orange ? "bg-orange-50 border-orange-200" : green ? "bg-emerald-50 border-emerald-200" : "bg-card border-border"}`}>
      <div className="flex items-center gap-2 mb-2">
        <Icon className={`w-4 h-4 ${orange ? "text-orange-500" : green ? "text-emerald-600" : "text-primary"}`} />
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{label}</span>
      </div>
      <p className={`text-2xl font-display font-bold ${orange ? "text-orange-700" : green ? "text-emerald-700" : "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

const WeightTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-xl shadow-lg p-3 text-sm">
      <p className="font-semibold mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: <strong>{p.value != null ? (p.name.includes("Feed") ? `${p.value.toFixed(2)} kg` : `${Math.round(p.value)} g`) : "—"}</strong>
        </p>
      ))}
    </div>
  );
};

export default function BroilerReport() {
  const [data, setData] = useState<BroilerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("overview");
  const { canAdmin } = useAuth();

  const [saleForm, setSaleForm] = useState({
    date: new Date().toISOString().split("T")[0],
    birdsQty: "",
    avgWeightKg: "",
    pricePerKgUgx: "",
    notes: "",
  });
  const [saleLoading, setSaleLoading] = useState(false);
  const [saleError, setSaleError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const reload = () => {
    setLoading(true);
    customFetch<BroilerSummary>("/api/broiler-summary")
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => { reload(); }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-20">
        <Drumstick className="w-12 h-12 mx-auto mb-3 text-orange-300" />
        <p className="text-muted-foreground">Could not load broiler report.</p>
      </div>
    );
  }

  const hasRecords = data.recordCount > 0;
  const expenses = data.expenses ?? [];
  const expensesByCategory = data.expensesByCategory ?? {};
  const totalOtherExpensesUgx = data.totalOtherExpensesUgx ?? 0;
  const totalCostUgx = data.totalCostUgx ?? data.totalFeedCostUgx;
  const sales = data.sales ?? [];
  const hasSales = data.hasSales ?? sales.length > 0;
  const totalActualRevenueUgx = data.totalActualRevenueUgx ?? 0;
  const netProfitUgx = data.netProfitUgx ?? (data.estimatedRevenueUgx - totalCostUgx);

  const chartData = data.weightHistory.map(r => ({
    date: format(parseISO(r.date), "d MMM"),
    "Weight (g)": r.weightG,
    "Target (g)": data.targetWeightG,
    "Feed (kg)": r.feedKg,
    "Deaths": r.deaths,
    "Feed Cost": r.feedCostUgx,
  }));

  const previewRevenue = (() => {
    const q = Number(saleForm.birdsQty);
    const w = Number(saleForm.avgWeightKg);
    const p = Number(saleForm.pricePerKgUgx);
    if (q > 0 && w > 0 && p > 0) return Math.round(q * w * p);
    return null;
  })();

  const submitSale = async () => {
    setSaleError("");
    const birdsQty = Number(saleForm.birdsQty);
    const avgWeightKg = Number(saleForm.avgWeightKg);
    const pricePerKgUgx = Number(saleForm.pricePerKgUgx);
    if (!saleForm.date || birdsQty <= 0 || avgWeightKg <= 0 || pricePerKgUgx <= 0) {
      setSaleError("Please fill in all required fields with valid positive values.");
      return;
    }
    setSaleLoading(true);
    try {
      await customFetch("/api/broiler-sales", {
        method: "POST",
        body: JSON.stringify({ date: saleForm.date, birdsQty, avgWeightKg, pricePerKgUgx, notes: saleForm.notes }),
      });
      setSaleForm({ date: new Date().toISOString().split("T")[0], birdsQty: "", avgWeightKg: "", pricePerKgUgx: "", notes: "" });
      reload();
    } catch {
      setSaleError("Failed to save sale. Please try again.");
    } finally {
      setSaleLoading(false);
    }
  };

  const deleteSale = async (id: number) => {
    setDeletingId(id);
    try {
      await customFetch(`/api/broiler-sales/${id}`, { method: "DELETE" });
      reload();
    } catch {
      // silent fail
    } finally {
      setDeletingId(null);
    }
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      ["Metric", "Value"],
      ["Flock Name", data.flockName],
      ["Start Date", data.startDate],
      ["Days Active", data.flockAgeDays],
      ["Birds Placed", data.birdsStart],
      ["Birds Alive", data.birdsAlive],
      ["Total Deaths", data.totalDeaths],
      ["Mortality Rate (%)", data.mortalityRate.toFixed(2)],
      ["Total Feed (kg)", data.totalFeedKg.toFixed(2)],
      ["Total Feed Cost (UGX)", data.totalFeedCostUgx],
      ["Other Expenses (UGX)", totalOtherExpensesUgx],
      ["Total Cost (UGX)", totalCostUgx],
      ["Latest Avg Weight (g)", data.latestWeightG],
      ["Target Weight (g)", data.targetWeightG],
      ["Weight Progress (%)", data.weightProgress],
      ["FCR", data.fcr.toFixed(2)],
      ["Price per kg (UGX)", data.pricePerKgUgx],
      ["Estimated Revenue (UGX)", data.estimatedRevenueUgx],
      hasSales ? ["Actual Revenue (UGX)", totalActualRevenueUgx] : [],
      ["Net Profit/Loss (UGX)", netProfitUgx],
    ].filter(r => r.length > 0);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Summary");

    const recordRows = [
      ["Date", "Birds Alive", "Deaths", "Feed (kg)", "Feed Cost (UGX)", "Avg Weight (g)"],
      ...data.weightHistory.map(r => [r.date, r.birdsAlive, r.deaths, r.feedKg, r.feedCostUgx, r.weightG ?? ""]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(recordRows), "Daily Records");

    if (expenses.length > 0) {
      const expenseRows = [
        ["Date", "Category", "Amount (UGX)", "Notes"],
        ...expenses.map(e => [e.date, e.category, e.amountUgx, e.notes]),
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expenseRows), "Expenses");
    }

    if (sales.length > 0) {
      const saleRows = [
        ["Date", "Birds Qty", "Avg Weight (kg)", "Price/kg (UGX)", "Total Revenue (UGX)", "Notes"],
        ...sales.map(s => [s.date, s.birdsQty, s.avgWeightKg, s.pricePerKgUgx, s.totalRevenueUgx, s.notes]),
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(saleRows), "Revenue");
    }

    XLSX.writeFile(wb, `Broiler_Report_${data.flockName}_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
  };

  const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: "overview", label: "Overview", icon: BarChart3 },
    { key: "records", label: "Records", icon: Calendar },
    { key: "expenses", label: "Expenses", icon: Receipt },
    { key: "revenue", label: "Revenue", icon: ShoppingCart },
    { key: "financial", label: "Financial", icon: CircleDollarSign },
  ];

  return (
    <div>
      {/* ── Header ── */}
      <div className="mb-8 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 border-b border-border pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 text-xs font-bold uppercase tracking-wide">
              <Drumstick className="w-3.5 h-3.5" /> Broiler Report
            </div>
            {hasSales && (
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">
                <CheckCircle className="w-3 h-3" /> Actual Revenue
              </div>
            )}
          </div>
          <h1 className="text-3xl font-display font-bold text-foreground">Farm Reports</h1>
          <p className="text-muted-foreground mt-1">
            {data.flockName} · Day {data.flockAgeDays} · {data.recordCount} record{data.recordCount !== 1 ? "s" : ""}
          </p>
        </div>
        {canAdmin && hasRecords && (
          <button
            onClick={exportExcel}
            className="flex items-center gap-2 px-4 py-2.5 bg-card border border-border rounded-xl text-sm font-semibold text-foreground hover:bg-muted transition-colors shadow-sm"
          >
            <FileDown className="w-4 h-4" />
            Export Excel
          </button>
        )}
      </div>

      {/* ── Tabs ── */}
      <div className="flex flex-wrap gap-1 p-1 bg-muted rounded-xl mb-6 w-fit">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
              tab === t.key
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* ── OVERVIEW TAB ── */}
      {tab === "overview" && (
        <div className="space-y-6">
          {!hasRecords && (
            <div className="flex items-start gap-4 px-5 py-4 rounded-2xl bg-orange-50 border border-orange-200 mb-4">
              <Drumstick className="w-5 h-5 text-orange-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-orange-700">No daily records yet. Enter data from the <strong>Broiler Records</strong> page to see charts here.</p>
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCard label="Birds Alive" value={data.birdsAlive.toLocaleString()} sub={`${data.totalDeaths} deaths · ${data.mortalityRate.toFixed(1)}% mortality`} icon={Drumstick} orange />
            <StatCard label="Latest Avg Weight" value={hasRecords ? `${Math.round(data.latestWeightG)} g` : "—"} sub={`Target: ${data.targetWeightG} g`} icon={Scale} />
            <StatCard label="FCR" value={hasRecords && data.fcr > 0 ? data.fcr.toFixed(2) : "—"} sub={data.fcr < 2 ? "Excellent" : data.fcr < 2.5 ? "Good" : "Needs attention"} icon={TrendingUp} />
            <StatCard label="Total Feed" value={hasRecords ? `${data.totalFeedKg.toFixed(1)} kg` : "—"} sub={`Cost: ${UGX(data.totalFeedCostUgx)}`} icon={Wheat} />
            {hasSales
              ? <StatCard label="Actual Revenue" value={UGX(totalActualRevenueUgx)} sub={`${sales.length} sale${sales.length !== 1 ? "s" : ""} recorded`} icon={ShoppingCart} green />
              : <StatCard label="Est. Revenue" value={hasRecords ? UGX(data.estimatedRevenueUgx) : "—"} sub={`At ${UGX(data.pricePerKgUgx)}/kg — add sales for actual`} icon={CircleDollarSign} orange={hasRecords} />
            }
            <StatCard label="Days Active" value={`${data.flockAgeDays}`} sub={`Since ${new Date(data.startDate).toLocaleDateString()}`} icon={Calendar} />
          </div>

          {hasRecords && chartData.some(d => d["Weight (g)"] != null) && (
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <h3 className="font-display font-bold text-foreground mb-1">Weight Gain Progress</h3>
              <p className="text-xs text-muted-foreground mb-5">Daily average live weight vs harvest target</p>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="g" width={55} />
                  <Tooltip content={<WeightTooltip />} />
                  <Line type="monotone" dataKey="Weight (g)" name="Weight (g)" stroke="hsl(25,95%,53%)" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                  <Line type="monotone" dataKey="Target (g)" name="Target (g)" stroke="hsl(var(--primary))" strokeWidth={1.5} strokeDasharray="5 3" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {hasRecords && (
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <h3 className="font-display font-bold text-foreground mb-1">Daily Mortality</h3>
              <p className="text-xs text-muted-foreground mb-5">Bird deaths recorded each day</p>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip formatter={(v: number) => [`${v} birds`, "Deaths"]} />
                  <Bar dataKey="Deaths" name="Deaths" fill="hsl(var(--destructive))" opacity={0.75} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* ── RECORDS TAB ── */}
      {tab === "records" && (
        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
          {!hasRecords ? (
            <div className="text-center py-16 text-muted-foreground">
              <Calendar className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>No records entered yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    {["Date", "Birds Alive", "Deaths", "Feed (kg)", "Feed Cost", "Avg Weight", "FCR"].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...data.weightHistory].reverse().map((r, i) => {
                    const dayFcr = r.birdsAlive > 0 && r.weightG
                      ? r.feedKg / (r.birdsAlive * (r.weightG / 1000))
                      : null;
                    return (
                      <tr key={r.date} className={`border-b border-border/50 hover:bg-muted/30 transition-colors ${i === 0 ? "bg-orange-50/40" : ""}`}>
                        <td className="px-4 py-3 font-medium text-foreground">
                          {format(parseISO(r.date), "d MMM yyyy")}
                          {i === 0 && <span className="ml-2 text-[10px] bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded-full font-semibold">Latest</span>}
                        </td>
                        <td className="px-4 py-3">{r.birdsAlive.toLocaleString()}</td>
                        <td className={`px-4 py-3 font-semibold ${r.deaths > 0 ? "text-destructive" : "text-muted-foreground"}`}>{r.deaths > 0 ? r.deaths : "—"}</td>
                        <td className="px-4 py-3">{r.feedKg.toFixed(2)}</td>
                        <td className="px-4 py-3">{UGX(r.feedCostUgx)}</td>
                        <td className="px-4 py-3 font-semibold text-orange-600">{r.weightG != null ? `${Math.round(r.weightG)} g` : "—"}</td>
                        <td className="px-4 py-3">
                          {dayFcr != null ? (
                            <span className={`font-semibold ${dayFcr < 2 ? "text-emerald-600" : dayFcr < 2.5 ? "text-amber-600" : "text-destructive"}`}>
                              {dayFcr.toFixed(2)}
                            </span>
                          ) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-muted/30 font-semibold text-foreground">
                    <td className="px-4 py-3">Totals / Latest</td>
                    <td className="px-4 py-3">{data.birdsAlive.toLocaleString()}</td>
                    <td className="px-4 py-3 text-destructive">{data.totalDeaths || "—"}</td>
                    <td className="px-4 py-3">{data.totalFeedKg.toFixed(2)}</td>
                    <td className="px-4 py-3">{UGX(data.totalFeedCostUgx)}</td>
                    <td className="px-4 py-3 text-orange-600">{data.latestWeightG ? `${Math.round(data.latestWeightG)} g` : "—"}</td>
                    <td className="px-4 py-3">{data.fcr > 0 ? data.fcr.toFixed(2) : "—"}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── EXPENSES TAB ── */}
      {tab === "expenses" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <StatCard label="Other Expenses" value={UGX(totalOtherExpensesUgx)} icon={Receipt} />
            <StatCard label="Feed Cost" value={UGX(data.totalFeedCostUgx)} icon={Wheat} />
            <StatCard label="Total Cost" value={UGX(totalCostUgx)} icon={CircleDollarSign} orange />
          </div>

          {Object.keys(expensesByCategory).length > 0 && (
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <h3 className="font-display font-bold text-foreground mb-4">Expenses by Category</h3>
              <div className="space-y-3">
                {Object.entries(expensesByCategory)
                  .sort((a, b) => b[1] - a[1])
                  .map(([cat, amt]) => {
                    const pct = totalOtherExpensesUgx > 0 ? (amt / totalOtherExpensesUgx) * 100 : 0;
                    return (
                      <div key={cat}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium text-foreground">{cat}</span>
                          <span className="font-semibold">{UGX(amt)} <span className="text-muted-foreground font-normal">({pct.toFixed(0)}%)</span></span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-orange-400 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border">
              <h3 className="font-display font-bold text-foreground">All Expense Entries</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{expenses.length} {expenses.length === 1 ? "entry" : "entries"} recorded</p>
            </div>
            {expenses.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-muted-foreground">
                <Receipt className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm">No expenses recorded yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Date</th>
                      <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Category</th>
                      <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Amount (UGX)</th>
                      <th className="px-4 py-3 text-left font-semibold text-muted-foreground hidden sm:table-cell">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.map(e => (
                      <tr key={e.id} className="border-b border-border/50 last:border-0 hover:bg-muted/20">
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{format(parseISO(e.date), "d MMM yyyy")}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700">{e.category}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">{e.amountUgx.toLocaleString()}</td>
                        <td className="px-4 py-3 text-muted-foreground text-xs hidden sm:table-cell">{e.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/30 border-t-2 border-border">
                      <td colSpan={2} className="px-4 py-3 font-bold text-foreground">Total</td>
                      <td className="px-4 py-3 text-right font-bold text-orange-700">{totalOtherExpensesUgx.toLocaleString()}</td>
                      <td className="hidden sm:table-cell" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── REVENUE TAB ── */}
      {tab === "revenue" && (
        <div className="space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <StatCard label="Total Actual Revenue" value={UGX(totalActualRevenueUgx)} icon={ShoppingCart} green={hasSales} />
            <StatCard label="Total Birds Sold" value={sales.reduce((s, r) => s + r.birdsQty, 0).toLocaleString()} icon={Drumstick} />
            <StatCard label="Est. Revenue" value={UGX(data.estimatedRevenueUgx)} sub="Based on current weight & price" icon={CircleDollarSign} />
          </div>

          {!hasSales && (
            <div className="flex items-start gap-3 px-5 py-4 rounded-2xl bg-blue-50 border border-blue-200">
              <ShoppingCart className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-blue-800">No bird sales recorded yet</p>
                <p className="text-xs text-blue-600 mt-0.5">Add sales below. Net profit will automatically switch from estimated to actual revenue once the first sale is recorded.</p>
              </div>
            </div>
          )}

          {/* Add sale form */}
          {canAdmin && (
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <h3 className="font-display font-bold text-foreground mb-4 flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                Record Bird Sale
              </h3>
              {saleError && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{saleError}</div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Date *</label>
                  <input
                    type="date"
                    value={saleForm.date}
                    onChange={e => setSaleForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Birds Sold (qty) *</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="e.g. 500"
                    value={saleForm.birdsQty}
                    onChange={e => setSaleForm(f => ({ ...f, birdsQty: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Avg Live Weight per Bird (kg) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0.1}
                    placeholder="e.g. 2.10"
                    value={saleForm.avgWeightKg}
                    onChange={e => setSaleForm(f => ({ ...f, avgWeightKg: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Price per kg Live Weight (UGX) *</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="e.g. 7000"
                    value={saleForm.pricePerKgUgx}
                    onChange={e => setSaleForm(f => ({ ...f, pricePerKgUgx: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400/30"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Notes (optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Sold to local market"
                    value={saleForm.notes}
                    onChange={e => setSaleForm(f => ({ ...f, notes: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400/30"
                  />
                </div>
              </div>

              {previewRevenue != null && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <span className="text-sm text-emerald-700 font-medium">Calculated Revenue</span>
                  <span className="text-lg font-display font-bold text-emerald-700">{UGX(previewRevenue)}</span>
                </div>
              )}

              <button
                onClick={submitSale}
                disabled={saleLoading}
                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {saleLoading ? "Saving…" : "Add Sale"}
              </button>
            </div>
          )}

          {/* Sales list */}
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border">
              <h3 className="font-display font-bold text-foreground">All Bird Sales</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{sales.length} sale{sales.length !== 1 ? "s" : ""} recorded</p>
            </div>
            {sales.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-muted-foreground">
                <ShoppingCart className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm">No sales recorded yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Date</th>
                      <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Birds Qty</th>
                      <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Avg Wt (kg)</th>
                      <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Price/kg</th>
                      <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Revenue (UGX)</th>
                      <th className="px-4 py-3 text-left font-semibold text-muted-foreground hidden sm:table-cell">Notes</th>
                      {canAdmin && <th className="px-4 py-3" />}
                    </tr>
                  </thead>
                  <tbody>
                    {[...sales].reverse().map(s => (
                      <tr key={s.id} className="border-b border-border/50 last:border-0 hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">{format(parseISO(s.date), "d MMM yyyy")}</td>
                        <td className="px-4 py-3 text-right">{s.birdsQty.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">{s.avgWeightKg.toFixed(2)}</td>
                        <td className="px-4 py-3 text-right">{s.pricePerKgUgx.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700">{s.totalRevenueUgx.toLocaleString()}</td>
                        <td className="px-4 py-3 text-muted-foreground text-xs hidden sm:table-cell">{s.notes}</td>
                        {canAdmin && (
                          <td className="px-4 py-3">
                            <button
                              onClick={() => deleteSale(s.id)}
                              disabled={deletingId === s.id}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-red-50 transition-colors disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/30 border-t-2 border-border">
                      <td className="px-4 py-3 font-bold text-foreground">Total</td>
                      <td className="px-4 py-3 text-right font-bold">{sales.reduce((s, r) => s + r.birdsQty, 0).toLocaleString()}</td>
                      <td colSpan={2} />
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">{totalActualRevenueUgx.toLocaleString()}</td>
                      <td className="hidden sm:table-cell" />
                      {canAdmin && <td />}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── FINANCIAL TAB ── */}
      {tab === "financial" && (
        <div className="space-y-5">
          {/* Net P&L banner */}
          <div className={`rounded-2xl border p-6 shadow-sm ${netProfitUgx >= 0 ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"}`}>
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className={`w-5 h-5 ${netProfitUgx >= 0 ? "text-emerald-600" : "text-red-600"}`} />
              <h3 className="font-display font-bold text-foreground">Net Profit / Loss</h3>
              <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${hasSales ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                {hasSales ? "Based on actual revenue" : "Based on estimated revenue"}
              </span>
            </div>
            <p className={`text-3xl font-display font-bold mb-1 ${netProfitUgx >= 0 ? "text-emerald-700" : "text-red-700"}`}>
              {netProfitUgx >= 0 ? "+" : ""}{UGX(netProfitUgx)}
            </p>
            <p className="text-xs text-muted-foreground">
              {hasSales ? "Actual revenue minus all costs (feed + other expenses)" : "Estimated revenue minus all costs — record sales in the Revenue tab for actual profit"}
            </p>
          </div>

          {/* P&L Statement */}
          <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
            <h3 className="font-display font-bold text-foreground mb-4 flex items-center gap-2">
              <CircleDollarSign className="w-5 h-5 text-primary" />
              Profit & Loss Statement
            </h3>
            <div className="space-y-2">
              {hasSales ? (
                <>
                  <div className="flex justify-between py-2.5 border-b border-border/50">
                    <span className="text-sm text-muted-foreground">Actual Revenue ({sales.length} sale{sales.length !== 1 ? "s" : ""})</span>
                    <span className="font-semibold text-emerald-600">{UGX(totalActualRevenueUgx)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <span className="text-xs text-muted-foreground italic pl-2">Est. Revenue (for reference)</span>
                    <span className="text-xs text-muted-foreground">{UGX(data.estimatedRevenueUgx)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between py-2.5 border-b border-border/50">
                    <span className="text-sm text-muted-foreground">Estimated Revenue</span>
                    <span className="font-semibold text-emerald-600">{hasRecords ? UGX(data.estimatedRevenueUgx) : "—"}</span>
                  </div>
                  {hasRecords && (
                    <p className="text-xs text-muted-foreground pb-2 border-b border-border/50 italic">
                      = {data.birdsAlive.toLocaleString()} birds × {(data.latestWeightG / 1000).toFixed(2)} kg × {UGX(data.pricePerKgUgx)}/kg
                    </p>
                  )}
                </>
              )}
              <div className="flex justify-between py-2.5 border-b border-border/50">
                <span className="text-sm text-muted-foreground">Feed Cost</span>
                <span className="font-semibold text-red-600">— {UGX(data.totalFeedCostUgx)}</span>
              </div>
              <div className="flex justify-between py-2.5 border-b border-border/50">
                <span className="text-sm text-muted-foreground">Other Expenses ({expenses.length} entries)</span>
                <span className="font-semibold text-red-600">— {UGX(totalOtherExpensesUgx)}</span>
              </div>
              <div className="flex justify-between py-2.5 border-b border-border/50">
                <span className="text-sm font-semibold text-foreground">Total Costs</span>
                <span className="font-bold text-foreground">{UGX(totalCostUgx)}</span>
              </div>
              <div className={`flex justify-between py-3 px-4 rounded-xl ${netProfitUgx >= 0 ? "bg-emerald-50" : "bg-red-50"}`}>
                <span className="font-bold text-foreground">Net Profit / Loss</span>
                <span className={`font-display font-bold text-lg ${netProfitUgx >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {netProfitUgx >= 0 ? "+" : ""}{UGX(netProfitUgx)}
                </span>
              </div>
            </div>
          </div>

          {/* Cost analysis */}
          <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
            <h3 className="font-display font-bold text-foreground mb-4 flex items-center gap-2">
              <Wheat className="w-5 h-5 text-primary" />
              Cost Analysis
            </h3>
            <div className="space-y-3">
              {[
                { label: "Total Feed Cost", value: data.totalFeedCostUgx },
                { label: "Feed Cost per Bird", value: data.birdsStart > 0 ? data.totalFeedCostUgx / data.birdsStart : 0 },
                { label: "Feed Cost per kg Produced", value: hasRecords && data.latestWeightG > 0 ? data.totalFeedCostUgx / (data.birdsAlive * (data.latestWeightG / 1000)) : 0 },
                { label: "Total Cost per Bird (all expenses)", value: data.birdsStart > 0 ? totalCostUgx / data.birdsStart : 0 },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
                  <span className="text-sm text-muted-foreground">{row.label}</span>
                  <span className="font-semibold text-foreground">{row.value ? UGX(row.value) : "—"}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Expenses by category */}
          {Object.keys(expensesByCategory).length > 0 && (
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <h3 className="font-display font-bold text-foreground mb-4 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-primary" />
                Other Expenses by Category
              </h3>
              <div className="space-y-3">
                {Object.entries(expensesByCategory)
                  .sort((a, b) => b[1] - a[1])
                  .map(([cat, amt]) => {
                    const pct = totalOtherExpensesUgx > 0 ? (amt / totalOtherExpensesUgx) * 100 : 0;
                    return (
                      <div key={cat}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium text-foreground">{cat}</span>
                          <span className="font-semibold">{UGX(amt)} <span className="text-muted-foreground font-normal">({pct.toFixed(0)}%)</span></span>
                        </div>
                        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-orange-400 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Feed cost chart */}
          {hasRecords && (
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <h3 className="font-display font-bold text-foreground mb-1">Daily Feed Cost</h3>
              <p className="text-xs text-muted-foreground mb-5">UGX spent on feed each day</p>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => [UGX(v), "Feed Cost"]} />
                  <Bar dataKey="Feed Cost" fill="hsl(25,95%,53%)" opacity={0.85} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
