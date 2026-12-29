import { ListBox, ScrollX } from "@/components/list-box";
import React, { useState } from "react";
import { Link } from "wouter";
import { formatFlockAge } from "@/lib/utils";
import { ProfitBreakdown } from "@/components/ProfitBreakdown";
import { FundLedger } from "@/components/FundLedger";
import {
  useGetDailyRecords,
  useDeleteDailyRecord,
  useUpdateDailyRecord,
  useGetExpenses,
  useDeleteExpense,
  useGetEggProduction,
  useGetSummary,
  useGetFeedFormulation,
  useGetEggSales,
  useDeleteEggSale,
  useUpdateEggSalePayment,
  useGetBirdSales,
  useDeleteBirdSale,
  useUpdateBirdSalePayment,
  useGetCustomerBalances,
  customFetch,
  type CustomerNetBalance,
} from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useFlock } from "@/lib/flock-context";
import { useQueryClient } from "@tanstack/react-query";
import BroilerReport from "./broiler-report";
import {
  Trash2,
  Calendar,
  TrendingUp,
  Wallet,
  Egg,
  BarChart3,
  Pencil,
  Lock,
  Save,
  X,
  FileDown,
  Package,
  ArrowDownCircle,
  ArrowUpCircle,
  ShoppingCart,
  Receipt,
  Drumstick,
  ChevronDown,
  ChevronRight,
  User,
  Banknote,
  AlertCircle,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import * as XLSX from "xlsx";
import { summarizeStock } from "@/lib/stock-summary";
import { expenseGroupOf, groupExpenses } from "@/lib/expense-categories";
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

type Tab = "daily" | "expenses" | "eggs" | "egg-sales" | "bird-sales" | "financial";

function fmt(n: number | null | undefined) {
  return Math.round(n ?? 0).toLocaleString();
}
function ugx(n: number | null | undefined) {
  return `UGX ${Math.round(n ?? 0).toLocaleString()}`;
}

function getFeedPhase(ageWeeks: number): string {
  // Must match summary.ts exactly
  if (ageWeeks <  1) return "Pre Starter"; // days 0–6    (1 week)
  if (ageWeeks <  7) return "Starter";     // days 7–48   (6 weeks)
  if (ageWeeks < 11) return "Grower";      // days 49–76  (4 weeks)
  if (ageWeeks < 18) return "Developer";   // days 77–125 (7 weeks)
  if (ageWeeks < 20) return "Pre Layer";   // days 126–139 (2 weeks)
  if (ageWeeks < 29) return "Pre Peak";    // days 140–202 (9 weeks)
  if (ageWeeks < 45) return "Layer 1";     // days 203–314 (16 weeks)
  return "Layer 2";                        // days 315+, from 45 weeks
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
  const [viewMode, setViewMode] = useState<"active" | "farm" | number>("active");
  const { canAdmin } = useAuth();
  const { flocks, activeFlock, isLoading: flockLoading } = useFlock();
  const activeFlockId = activeFlock?.id;
  const isBroilerFlock = activeFlock?.birdType === "broiler";

  const { data: records } = useGetDailyRecords();
  const { data: expenses } = useGetExpenses();
  const { data: production } = useGetEggProduction();
  const { data: summary } = useGetSummary();
  const { data: formulation } = useGetFeedFormulation();
  const { data: eggSales } = useGetEggSales();
  const deleteEggSale = useDeleteEggSale();
  const { data: birdSales } = useGetBirdSales();
  const deleteBirdSale = useDeleteBirdSale();
  const { data: inventory } = useQuery({
    queryKey: ["/api/inventory", activeFlockId],
    queryFn: () => customFetch<any[]>("/api/inventory"),
    enabled: !!activeFlockId && viewMode === "active",
  });
  const { data: scopedInventory } = useQuery({
    queryKey: ["/api/inventory", viewMode, activeFlockId],
    queryFn: () => customFetch<any[]>(`/api/inventory${scopeParam}`),
    enabled: viewMode !== "active",
    staleTime: 60_000,
  });
  const deleteRecord = useDeleteDailyRecord();
  const deleteExpense = useDeleteExpense();
  const queryClient = useQueryClient();

  // ── Scoped queries for non-active-flock views ────────────────────────────
  const scopeParam = viewMode === "farm" ? "?scope=farm" : typeof viewMode === "number" ? `?flockId=${viewMode}` : "";
  const { data: scopedRecords } = useQuery({
    queryKey: ["/api/daily-records", viewMode, activeFlockId],
    queryFn: () => customFetch<any[]>(`/api/daily-records${scopeParam}`),
    enabled: viewMode !== "active",
    staleTime: 60_000,
  });
  const { data: scopedExpenses } = useQuery({
    queryKey: ["/api/expenses", viewMode, activeFlockId],
    queryFn: () => customFetch<any[]>(`/api/expenses${scopeParam}`),
    enabled: viewMode !== "active",
    staleTime: 60_000,
  });
  const { data: scopedEggSales } = useQuery({
    queryKey: ["/api/egg-sales", viewMode, activeFlockId],
    queryFn: () => customFetch<any[]>(`/api/egg-sales${scopeParam}`),
    enabled: viewMode !== "active",
    staleTime: 60_000,
  });
  const { data: scopedBirdSales } = useQuery({
    queryKey: ["/api/bird-sales", viewMode, activeFlockId],
    queryFn: () => customFetch<any[]>(`/api/bird-sales${scopeParam}`),
    enabled: viewMode !== "active",
    staleTime: 60_000,
  });
  const { data: scopedProduction } = useQuery({
    queryKey: ["/api/egg-production", viewMode, activeFlockId],
    queryFn: () => customFetch<any[]>(`/api/egg-production${scopeParam}`),
    enabled: typeof viewMode === "number",
    staleTime: 60_000,
  });

  // ── Resolved display data ────────────────────────────────────────────────
  const isActiveFlock = viewMode === "active";
  const displayRecords  = isActiveFlock ? (records  ?? []) : (scopedRecords  ?? []);
  const displayExpenses = isActiveFlock ? (expenses ?? []) : (scopedExpenses ?? []);
  const displayEggSales = isActiveFlock ? (eggSales ?? []) : (scopedEggSales ?? []);
  const displayBirdSales = isActiveFlock ? (birdSales ?? []) : (scopedBirdSales ?? []);
  const displayInventory = isActiveFlock ? (inventory ?? []) : (scopedInventory ?? []);
  const displayProduction = isActiveFlock
    ? production
    : typeof viewMode === "number"
      ? (scopedProduction ?? [])
      : undefined;

  // Wait for flock type to be known before choosing which report to render
  if (flockLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-[60vh]">
          <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      </Layout>
    );
  }

  if (isBroilerFlock) {
    return (
      <Layout>
        <BroilerReport />
      </Layout>
    );
  }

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

  // Use the actual flock start date from the summary (accurate, no time-of-day drift)
  // Fall back to computing from flockAgeWeeks only if startDate isn't available yet
  const flockStartMs = (() => {
    if (summary?.flockStartDate) {
      // Parse as UTC midnight to avoid timezone shifts
      return new Date(summary.flockStartDate + "T00:00:00Z").getTime();
    }
    // Fallback: snap to midnight to avoid time-of-day drift
    const approx = new Date().getTime() - (summary?.flockAgeWeeks ?? 0) * 7 * 24 * 60 * 60 * 1000;
    const d = new Date(approx);
    d.setUTCHours(0, 0, 0, 0);
    return d.getTime();
  })();

  function feedCostForRecord(date: string, feedKg: number): number {
    const recordDate = new Date(date + "T00:00:00Z").getTime();
    const dayOffset = (recordDate - flockStartMs) / (1000 * 60 * 60 * 24);
    const weekOffset = Math.max(0, dayOffset / 7);
    const phase = getFeedPhase(weekOffset);
    const key = PHASE_KEYS[phase] ?? "starter";
    return feedKg * (phaseCostPerKg[key] ?? 0);
  }

  function phaseForRecord(date: string): string {
    const recordDate = new Date(date + "T00:00:00Z").getTime();
    const dayOffset = (recordDate - flockStartMs) / (1000 * 60 * 60 * 24);
    const weekOffset = Math.max(0, dayOffset / 7);
    return getFeedPhase(weekOffset);
  }

  function costPerKgForPhase(phase: string): number {
    const key = PHASE_KEYS[phase] ?? "starter";
    return phaseCostPerKg[key] ?? 0;
  }

  const sortedRecords = records
    ? [...records].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];

  const sortedExpenses = expenses
    ? [...expenses].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];

  const displaySortedRecords  = [...displayRecords].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const displaySortedExpenses = [...displayExpenses].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // ── Excel export (admin only) ──────────────────────────────────────────────
  function exportToExcel() {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Daily Records (oldest first)
    const dailyRows = [...(records ?? [])]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => {
        const fc = feedCostForRecord(r.date, r.feedConsumedKg ?? 0);
        return {
          "Date": r.date,
          "Feed Phase": phaseForRecord(r.date),
          "Feed (kg)": r.feedConsumedKg ?? 0,
          "Feed Cost (UGX)": Math.round(fc),
          "Eggs Collected": r.eggsCollected ?? 0,
          "Eggs Sold": r.eggsSold ?? 0,
          "Egg Revenue (UGX)": r.eggRevenueUgx ?? 0,
          "Birds Culled": r.birdsCulledSold ?? 0,
          "Cull Revenue (UGX)": r.cullRevenueUgx ?? 0,
          "Manure Revenue (UGX)": r.pooRevenueUgx ?? 0,
          "Bird Deaths": r.deadBirdsToday ?? 0,
          "Notes": r.notes ?? "",
        };
      });
    const wsDaily = XLSX.utils.json_to_sheet(dailyRows.length > 0 ? dailyRows : [{ "Date": "No records yet" }]);
    wsDaily["!cols"] = [
      { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 16 },
      { wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 18 }, { wch: 20 },
      { wch: 12 }, { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDaily, "Daily Records");

    // Sheet 2: Expenses
    const expenseRows = [...(expenses ?? [])]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => ({
        "Date": e.date,
        "Category": e.category,
        "Amount (UGX)": e.amountUgx ?? 0,
        "Notes": e.notes ?? "",
      }));
    const wsExp = XLSX.utils.json_to_sheet(expenseRows.length > 0 ? expenseRows : [{ "Date": "No expenses yet" }]);
    wsExp["!cols"] = [{ wch: 12 }, { wch: 20 }, { wch: 16 }, { wch: 35 }];
    XLSX.utils.book_append_sheet(wb, wsExp, "Expenses");

    // Sheet 3: Egg Production
    const eggRows = (production ?? [])
      .filter((p) => p.productionPct > 0)
      .map((p) => {
        const projected = Math.round(p.projectedEggs ?? 0);
        const actual = p.actualEggs ?? 0;
        return {
          "Week": p.week,
          "Lay Rate (%)": ((p.productionPct ?? 0) * 100).toFixed(1),
          "Projected Eggs": projected,
          "Actual Eggs": actual || "",
          "Trays (÷30)": actual > 0 ? Math.floor(actual / 30) : "",
          "Variance": actual > 0 ? actual - projected : "",
        };
      });
    const wsEggs = XLSX.utils.json_to_sheet(eggRows.length > 0 ? eggRows : [{ "Week": "No data yet" }]);
    wsEggs["!cols"] = [{ wch: 8 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, wsEggs, "Egg Production");

    // Sheet 4: Financial Summary
    const s = summary;
    const fmt2 = (n: number | null | undefined) => Math.round(n ?? 0);
    const financialRows = s ? [
      { "Metric": "Total Revenue (UGX)", "Value": fmt2(s.totalRevenue) },
      { "Metric": "Total Expenses (UGX)", "Value": fmt2(s.totalExpenses) },
      { "Metric": "Net Profit / Loss (UGX)", "Value": fmt2(s.netProfit) },
      { "Metric": "Feed Cost — ref (UGX)", "Value": fmt2(s.totalFeedCost) },
      { "Metric": "  ↳ Egg Sales Revenue (UGX)", "Value": fmt2(s.totalEggSalesRevenue) },
      { "Metric": "  ↳ Bird Sales Revenue (UGX)", "Value": fmt2(s.totalBirdSalesRevenue) },
      { "Metric": "  ↳ Legacy Egg Revenue (UGX)", "Value": fmt2(s.totalEggRevenue) },
      { "Metric": "  ↳ Cull Revenue (UGX)", "Value": fmt2(s.totalCullRevenue) },
      { "Metric": "  ↳ Manure Revenue (UGX)", "Value": fmt2(s.totalPooRevenue) },
      { "Metric": "Cost per Egg (UGX)", "Value": fmt2(s.costPerEgg) },
      { "Metric": "Break-even per Tray (UGX)", "Value": fmt2(s.breakEvenPricePerTray) },
      { "Metric": "Suggested Price per Tray (UGX)", "Value": fmt2(s.suggestedPricePerTray) },
      { "Metric": "Market Price per Tray (UGX)", "Value": fmt2(s.marketPricePerTray ?? 12000) },
      { "Metric": "Current Feed Phase", "Value": s.currentFeedPhase ?? "—" },
      { "Metric": "Flock Age", "Value": s.flockAgeWeeks != null ? formatFlockAge(Math.round(s.flockAgeWeeks * 7)) : "—" },
      { "Metric": "Live Birds", "Value": fmt2(s.currentLiveBirds) },
      { "Metric": "Mortality Rate (%)", "Value": ((s.mortalityRate ?? 0) * 100).toFixed(2) },
    ] : [{ "Metric": "No data", "Value": "" }];
    const wsFin = XLSX.utils.json_to_sheet(financialRows);
    wsFin["!cols"] = [{ wch: 35 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsFin, "Financial Summary");

    // Download
    const date = new Date().toISOString().split("T")[0];
    XLSX.writeFile(wb, `SPF_Report_${date}.xlsx`);
  }

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "daily", label: "Daily Records", icon: <Calendar className="w-4 h-4" /> },
    { id: "expenses", label: "Expenses", icon: <Wallet className="w-4 h-4" /> },
    { id: "eggs", label: "Egg Production", icon: <Egg className="w-4 h-4" /> },
    { id: "egg-sales", label: "Egg Sales", icon: <ShoppingCart className="w-4 h-4" /> },
    { id: "bird-sales", label: "Bird Sales", icon: <Drumstick className="w-4 h-4" /> },
    { id: "financial", label: "Financial", icon: <TrendingUp className="w-4 h-4" /> },
  ];

  return (
    <Layout>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Operational Summaries</h1>
          <p className="text-muted-foreground mt-1">Complete farm data history and financial analysis.</p>
        </div>
        {canAdmin && (
          <button
            onClick={exportToExcel}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-sm whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            Export Excel
          </button>
        )}
      </div>

      {/* Tab bar + Flock scope selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex gap-1 bg-muted/50 p-1 rounded-xl border border-border w-fit">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all hover:scale-[1.05] active:scale-[0.97] ${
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
        <div className="bg-card rounded-xl border border-border px-3 py-2 flex items-center gap-2 shadow-sm">
          <BarChart3 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">Viewing:</span>
          <select
            value={viewMode === "active" ? "active" : viewMode === "farm" ? "farm" : String(viewMode)}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "active") setViewMode("active");
              else if (v === "farm") setViewMode("farm");
              else setViewMode(Number(v));
            }}
            className="text-sm border border-border rounded-lg px-2 py-1 bg-background focus:ring-2 focus:ring-primary/20 outline-none"
          >
            <option value="active">Active Flock{activeFlock ? ` — ${activeFlock.name}` : ""}</option>
            {flocks.filter(f => !f.isActive).map(f => (
              <option key={f.id} value={String(f.id)}>{f.name} (archived)</option>
            ))}
            <option value="farm">All Flocks — Entire Farm</option>
          </select>
          {!isActiveFlock && (
            <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-semibold whitespace-nowrap">
              {viewMode === "farm" ? "All Flocks" : "Archived"}
            </span>
          )}
        </div>
      </div>

      {/* ── DAILY RECORDS TAB ── */}
      {tab === "daily" && (
        <DailyTab
          records={displaySortedRecords}
          feedCostForRecord={feedCostForRecord}
          phaseForRecord={phaseForRecord}
          costPerKgForPhase={costPerKgForPhase}
          currentFeedPhase={summary?.currentFeedPhase}
          flockAgeWeeks={summary?.flockAgeWeeks ?? 0}
          flockStartMs={flockStartMs}
          isActiveFlock={isActiveFlock}
          deleteRecord={(id) => {
            if (confirm("Delete this record?")) {
              deleteRecord.mutate({ id }, {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/egg-production"] });
                },
              });
            }
          }}
        />
      )}

      {/* ── EXPENSES TAB ── */}
      {tab === "expenses" && (
        <ExpensesTab
          expenses={displaySortedExpenses}
          inventory={displayInventory}
          isActiveFlock={isActiveFlock}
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
      {tab === "eggs" && (
        <EggsTab
          production={displayProduction}
          viewMode={viewMode}
        />
      )}

      {/* ── EGG SALES TAB ── */}
      {tab === "egg-sales" && (
        <EggSalesTab
          sales={displayEggSales}
          records={displayRecords}
          canAdmin={canAdmin && isActiveFlock}
          deleteSale={(id) => {
            if (confirm("Delete this sale record?")) {
              deleteEggSale.mutate(id, {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: ["/api/egg-sales"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
                },
              });
            }
          }}
        />
      )}

      {/* ── BIRD SALES TAB ── */}
      {tab === "bird-sales" && (
        <BirdSalesTab
          sales={displayBirdSales}
          canAdmin={canAdmin && isActiveFlock}
          deleteSale={(id) => {
            if (confirm("Delete this sale record?")) {
              deleteBirdSale.mutate(id, {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: ["/api/bird-sales"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
                },
              });
            }
          }}
        />
      )}

      {/* ── FINANCIAL TAB ── */}
      {tab === "financial" && (
        <FinancialTab
          summary={summary}
          records={sortedRecords}
          expenses={sortedExpenses}
          feedCostForRecord={feedCostForRecord}
          totalEggSalesRevenue={summary?.totalEggSalesRevenue ?? 0}
          totalBirdSalesRevenue={summary?.totalBirdSalesRevenue ?? 0}
          eggSales={eggSales ?? []}
          birdSales={birdSales ?? []}
          viewMode={viewMode}
          setViewMode={setViewMode}
        />
      )}
    </Layout>
  );
}

// ── DAILY RECORDS TABLE ──────────────────────────────────────────────────────

const PHASE_ORDER = [
  "Pre Starter", "Starter", "Grower", "Developer",
  "Pre Layer", "Pre Peak", "Layer 1", "Layer 2",
];

const PHASE_COLORS: Record<string, string> = {
  "Pre Starter": "bg-violet-50 border-violet-200 text-violet-700",
  "Starter":     "bg-sky-50 border-sky-200 text-sky-700",
  "Grower":      "bg-emerald-50 border-emerald-200 text-emerald-700",
  "Developer":   "bg-teal-50 border-teal-200 text-teal-700",
  "Pre Layer":   "bg-amber-50 border-amber-200 text-amber-700",
  "Pre Peak":    "bg-orange-50 border-orange-200 text-orange-700",
  "Layer 1":     "bg-rose-50 border-rose-200 text-rose-700",
  "Layer 2":     "bg-pink-50 border-pink-200 text-pink-700",
};

const PHASE_BAR_COLORS: Record<string, string> = {
  "Pre Starter": "bg-violet-400",
  "Starter":     "bg-sky-400",
  "Grower":      "bg-emerald-400",
  "Developer":   "bg-teal-400",
  "Pre Layer":   "bg-amber-400",
  "Pre Peak":    "bg-orange-400",
  "Layer 1":     "bg-rose-400",
  "Layer 2":     "bg-pink-400",
};

// First day of each phase — must match getFeedPhase boundaries above
const PHASE_START_DAYS: Record<string, number> = {
  "Pre Starter": 0,    // week 0
  "Starter":     7,    // week 1
  "Grower":      49,   // week 7
  "Developer":   77,   // week 11
  "Pre Layer":   126,  // week 18
  "Pre Peak":    140,  // week 20
  "Layer 1":     203,  // week 29
  "Layer 2":     315,  // week 45
};

// Full calendar length of each completed phase
const PHASE_FULL_DAYS: Record<string, number> = {
  "Pre Starter": 7,    // days 0–6    (1 week)
  "Starter":     42,   // days 7–48   (6 weeks)
  "Grower":      28,   // days 49–76  (4 weeks)
  "Developer":   49,   // days 77–125 (7 weeks)
  "Pre Layer":   14,   // days 126–139 (2 weeks)
  "Pre Peak":    63,   // days 140–202 (9 weeks)
  "Layer 1":     112,  // days 203–314 (16 weeks)
  // "Layer 2" is ongoing — no fixed end
};

function DailyTab({
  records,
  feedCostForRecord,
  phaseForRecord,
  costPerKgForPhase,
  currentFeedPhase,
  flockAgeWeeks,
  flockStartMs,
  isActiveFlock,
  deleteRecord,
}: {
  records: any[];
  feedCostForRecord: (date: string, kg: number) => number;
  phaseForRecord: (date: string) => string;
  costPerKgForPhase: (phase: string) => number;
  currentFeedPhase?: string;
  flockAgeWeeks: number;
  flockStartMs: number;
  isActiveFlock: boolean;
  deleteRecord: (id: number) => void;
}) {
  const todayStr = new Date().toISOString().split("T")[0];
  const updateRecord = useUpdateDailyRecord();
  const queryClient = useQueryClient();

  // Inline edit state — only today's record is editable
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, number | string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);

  const startEdit = (row: any) => {
    setEditingId(row.id);
    setEditDraft({
      feedConsumedKg: row.feedConsumedKg ?? 0,
      eggsCollected: row.eggsCollected ?? 0,
      eggsSold: row.eggsSold ?? 0,
      eggRevenueUgx: row.eggRevenueUgx ?? 0,
      birdsCulledSold: row.birdsCulledSold ?? 0,
      cullRevenueUgx: row.cullRevenueUgx ?? 0,
      pooRevenueUgx: row.pooRevenueUgx ?? 0,
      deadBirdsToday: row.deadBirdsToday ?? 0,
      notes: row.notes ?? "",
    });
  };

  const cancelEdit = () => { setEditingId(null); setEditDraft({}); };

  const saveEdit = (row: any) => {
    setSavingId(row.id);
    updateRecord.mutate(
      {
        id: row.id,
        data: {
          date: row.date,
          feedConsumedKg: Number(editDraft.feedConsumedKg),
          eggsCollected: Number(editDraft.eggsCollected),
          eggsSold: Number(editDraft.eggsSold),
          eggRevenueUgx: Number(editDraft.eggRevenueUgx),
          birdsCulledSold: Number(editDraft.birdsCulledSold),
          cullRevenueUgx: Number(editDraft.cullRevenueUgx),
          pooRevenueUgx: Number(editDraft.pooRevenueUgx),
          deadBirdsToday: Number(editDraft.deadBirdsToday),
          notes: String(editDraft.notes),
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          queryClient.invalidateQueries({ queryKey: ["/api/egg-production"] });
          setEditingId(null);
          setEditDraft({});
          setSavingId(null);
          setSavedId(row.id);
          setTimeout(() => setSavedId(null), 2000);
        },
        onError: () => setSavingId(null),
      }
    );
  };

  const n = (v: number | string) => Number(editDraft[v as string] ?? 0);
  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setEditDraft((d) => ({ ...d, [key]: e.target.value }));

  const inlineInput = (key: string, step = "1") => (
    <input
      type="number"
      step={step}
      min="0"
      value={editDraft[key] as number}
      onChange={set(key)}
      className="w-full px-2 py-1 text-sm rounded-lg border border-primary/40 bg-primary/5 focus:outline-none focus:ring-1 focus:ring-primary tabular-nums font-medium"
    />
  );

  // ── Build phase breakdown ──
  const phaseMap: Record<string, { kg: number; cost: number; records: number }> = {};
  for (const r of records) {
    const recordDateMs = new Date(r.date + "T00:00:00Z").getTime();
    if (recordDateMs < flockStartMs) continue; // skip records entered before placement date
    const phase = phaseForRecord(r.date);
    const kg = r.feedConsumedKg ?? 0;
    const cost = feedCostForRecord(r.date, kg);
    if (!phaseMap[phase]) phaseMap[phase] = { kg: 0, cost: 0, records: 0 };
    phaseMap[phase].kg += kg;
    phaseMap[phase].cost += cost;
    phaseMap[phase].records += 1;
  }
  // Always include the current active phase so the transition shows immediately
  if (currentFeedPhase && !phaseMap[currentFeedPhase]) {
    phaseMap[currentFeedPhase] = { kg: 0, cost: 0, records: 0 };
  }

  // Compute accurate calendar days per phase:
  //  - Completed past phases → use known fixed duration from PHASE_FULL_DAYS
  //  - Current active phase  → calendar days elapsed since phase start
  //  - Layer 2 (open-ended)  → calendar days elapsed since it started
  const todayDaysPassed = Math.round(flockAgeWeeks * 7);
  const phaseBreakdown = PHASE_ORDER
    .filter((p) => phaseMap[p])
    .map((p) => {
      const { kg, cost, records: rec } = phaseMap[p];
      const isCurrent = p === currentFeedPhase;
      let calendarDays: number;
      if (isCurrent || !(p in PHASE_FULL_DAYS)) {
        // Current phase or Layer 2: days elapsed since phase started
        const phaseStartDay = PHASE_START_DAYS[p] ?? 0;
        calendarDays = Math.max(1, todayDaysPassed - phaseStartDay + 1);
      } else {
        // Completed phase: use the known fixed duration
        calendarDays = PHASE_FULL_DAYS[p];
      }
      const avgKgPerDay = calendarDays > 0 ? kg / calendarDays : 0;
      return { phase: p, kg, cost, calendarDays, records: rec, avgKgPerDay, isCurrent };
    });
  const maxKg = Math.max(...phaseBreakdown.map((p) => p.kg), 1);

  const totalFeed = records.reduce((s, r) => s + (r.feedConsumedKg ?? 0), 0);
  const totalEggs = records.reduce((s, r) => s + (r.eggsCollected ?? 0), 0);
  const totalRevenue = records.reduce((s, r) => s + (r.eggRevenueUgx ?? 0) + (r.cullRevenueUgx ?? 0) + (r.pooRevenueUgx ?? 0), 0);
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

      {/* ── Feed by Stage Breakdown ── */}
      {phaseBreakdown.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm mb-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-base text-foreground">Feed Consumption by Stage</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Total feed and cost subtotalled per growth phase
              </p>
            </div>
            <span className="text-xs bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full">
              {phaseBreakdown.length} stage{phaseBreakdown.length !== 1 ? "s" : ""}
            </span>
          </div>
          <div className="space-y-3">
            {phaseBreakdown.map(({ phase, kg, cost, calendarDays, records: rec, avgKgPerDay, isCurrent }) => {
              const barPct = Math.round((kg / maxKg) * 100);
              const colorCls = PHASE_COLORS[phase] ?? "bg-muted border-border text-foreground";
              const barCls = PHASE_BAR_COLORS[phase] ?? "bg-primary";
              const costPerKg = costPerKgForPhase(phase);
              return (
                <div key={phase} className={`rounded-xl border px-4 py-3 ${colorCls} ${isCurrent ? "ring-2 ring-offset-1 ring-current" : ""}`}>
                  <div className="flex items-center justify-between mb-2 flex-wrap gap-y-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-sm font-bold">{phase}</span>
                      {isCurrent && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-current/10 border border-current/30">
                          Current Phase
                        </span>
                      )}
                      <span className="text-xs opacity-70">
                        {calendarDays} day{calendarDays !== 1 ? "s" : ""}
                        {rec !== calendarDays && (
                          <span className="ml-1 opacity-60">({rec} recorded)</span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-right flex-wrap justify-end">
                      <div>
                        <p className="text-xs opacity-60 uppercase tracking-wide font-medium">Total Feed</p>
                        <p className="font-display font-bold text-sm">{kg > 0 ? kg.toFixed(1) + " kg" : "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs opacity-60 uppercase tracking-wide font-medium">Avg/Day</p>
                        <p className="font-display font-bold text-sm">{avgKgPerDay > 0 ? avgKgPerDay.toFixed(2) + " kg" : "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs opacity-60 uppercase tracking-wide font-medium">Cost/kg</p>
                        <p className="font-display font-bold text-sm">{costPerKg > 0 ? ugx(Math.round(costPerKg)) : "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs opacity-60 uppercase tracking-wide font-medium">Subtotal</p>
                        <p className="font-display font-bold text-sm">{cost > 0 ? ugx(Math.round(cost)) : "—"}</p>
                      </div>
                    </div>
                  </div>
                  {/* Progress bar */}
                  <div className="h-1.5 w-full bg-black/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barCls}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center gap-4 mb-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-primary/20 border border-primary/40 inline-block" />
          Today — editable
        </span>
        <span className="flex items-center gap-1.5">
          <Lock className="w-3 h-3" />
          Past days — locked
        </span>
      </div>

      <div className="table-container">
        {records.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">No daily records yet.</div>
        ) : (
          <ListBox id="report-1" label="daily records"><table className="w-full text-sm">
            <thead>
              <tr>
                {["Date", "Feed (kg)", "Feed Cost", "Collected", "Manure Rev.", "Deaths", "Notes", ""].map((h) => (
                  <th key={h} className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {records.map((row) => {
                const isToday = row.date === todayStr;
                const isEditing = editingId === row.id;
                const isSaving = savingId === row.id;
                const wasSaved = savedId === row.id;
                const fc = feedCostForRecord(
                  row.date,
                  isEditing ? Number(editDraft.feedConsumedKg) : (row.feedConsumedKg ?? 0)
                );

                if (isEditing) {
                  return (
                    <tr key={row.id} className="bg-primary/5 border-l-4 border-primary">
                      <td className="px-3 py-2 font-semibold whitespace-nowrap text-primary">
                        <div className="flex flex-col">
                          <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{format(parseISO(row.date), "dd MMM yyyy")}</span>
                          <span className="text-[10px] font-bold uppercase tracking-wide text-primary/70 mt-0.5">Editing</span>
                        </div>
                      </td>
                      <td className="px-2 py-2 w-20">{inlineInput("feedConsumedKg", "0.1")}</td>
                      <td className="px-3 py-2 tabular-nums text-amber-700 font-medium text-xs">
                        {fc > 0 ? ugx(Math.round(fc)) : "—"}
                      </td>
                      <td className="px-2 py-2 w-20">{inlineInput("eggsCollected")}</td>
                      <td className="px-2 py-2 w-24">{inlineInput("pooRevenueUgx")}</td>
                      <td className="px-2 py-2 w-20">{inlineInput("deadBirdsToday")}</td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={editDraft.notes as string}
                          onChange={(e) => setEditDraft((d) => ({ ...d, notes: e.target.value }))}
                          className="w-full px-2 py-1 text-sm rounded-lg border border-primary/40 bg-primary/5 focus:outline-none focus:ring-1 focus:ring-primary"
                          placeholder="Notes..."
                        />
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => saveEdit(row)}
                            disabled={isSaving}
                            className="p-1.5 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                            title="Save changes"
                          >
                            <Save className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={row.id}
                    className={`transition-colors ${
                      isToday
                        ? "bg-primary/5 hover:bg-primary/10 border-l-4 border-primary/30"
                        : "hover:bg-muted/30 border-l-4 border-transparent"
                    }`}
                  >
                    <td className="px-3 py-3 font-medium whitespace-nowrap">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                          {format(parseISO(row.date), "dd MMM yyyy")}
                        </div>
                        {isToday && (
                          <span className="text-[10px] font-bold text-primary uppercase tracking-wide mt-0.5">Today</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.feedConsumedKg ?? 0}</td>
                    <td className="px-3 py-3 tabular-nums text-amber-700 font-medium">
                      {fc > 0 ? ugx(Math.round(fc)) : "—"}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.eggsCollected ?? 0}</td>
                    <td className="px-3 py-3 tabular-nums text-primary font-medium">
                      {(row.pooRevenueUgx ?? 0) > 0 ? ugx(row.pooRevenueUgx) : "—"}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {(row.deadBirdsToday ?? 0) > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-destructive/10 text-destructive text-xs font-bold">
                          {row.deadBirdsToday}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground max-w-[120px] truncate">{row.notes || "—"}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        {isActiveFlock && isToday ? (
                          <>
                            <button
                              onClick={() => startEdit(row)}
                              className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-colors"
                              title="Edit today's record"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => deleteRecord(row.id)}
                              className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <span title={isActiveFlock ? "Record locked — past day" : "View only"}>
                            <Lock className="w-3.5 h-3.5 text-slate-300" />
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></ListBox>
        )}
      </div>
    </div>
  );
}

// ── EXPENSES TABLE ───────────────────────────────────────────────────────────

function ExpensesTab({
  expenses,
  inventory,
  isActiveFlock,
  deleteExpense,
}: {
  expenses: any[];
  inventory: any[];
  isActiveFlock: boolean;
  deleteExpense: (id: number) => void;
}) {
  const total = expenses.reduce((s, e) => s + (e.amountUgx ?? 0), 0);

  const groupTotals = groupExpenses(expenses);
  const categoryData = groupTotals.map(g => ({ name: g.group, value: g.total }));

  // ── Inventory stock summary ──────────────────────────────────────────────────
  const stockSummary = summarizeStock(inventory);

  return (
    <div>
      {/* ── Inventory Stock Summary ── */}
      {stockSummary.length > 0 && (
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden mb-6">
          <div className="px-6 py-4 border-b border-border bg-muted/20 flex items-center gap-3">
            <Package className="w-4 h-4 text-muted-foreground" />
            <div>
              <h3 className="font-display font-bold text-base">Inventory Stock Summary</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {inventory.length} log entries · {stockSummary.length} items tracked
                {!isActiveFlock && " · Entire farm"}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <ListBox id="report-2" label="stock"><table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/10">
                  <th className="text-left px-6 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Item</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bought</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Used</th>
                  <th className="text-right px-6 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {stockSummary.map((s) => {
                  const { low, out } = s;
                  return (
                    <tr key={s.item} className="hover:bg-muted/20 transition-colors">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${out ? "bg-red-100" : low ? "bg-amber-100" : "bg-emerald-100"}`}>
                            {out
                              ? <ArrowUpCircle className="w-3.5 h-3.5 text-red-500" />
                              : <ArrowDownCircle className="w-3.5 h-3.5 text-emerald-600" />}
                          </div>
                          <div>
                            <p className="font-semibold text-foreground">{s.item}</p>
                            <div className="mt-1 w-24 h-1.5 bg-muted rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${out ? "bg-red-500" : low ? "bg-amber-500" : "bg-emerald-500"}`}
                                style={{ width: `${s.barPct}%` }}
                              />
                            </div>
                          </div>
                          {out && <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">OUT</span>}
                          {!out && low && <span className="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">LOW</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{s.bought.toLocaleString()} {s.unit}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{s.used.toLocaleString()} {s.unit}</td>
                      <td className={`px-6 py-3 text-right tabular-nums font-bold ${out ? "text-red-600" : low ? "text-amber-600" : "text-emerald-600"}`}>
                        {s.remaining.toLocaleString()} {s.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></ListBox>
          </div>
        </div>
      )}

      {/* Summary + Category chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-5">
        <div className="bg-card border border-border rounded-xl px-5 py-4 shadow-sm flex flex-col justify-center">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Total Expenses</p>
          <p className="font-display font-bold text-2xl text-foreground">{ugx(total)}</p>
          <p className="text-xs text-muted-foreground mt-1">{expenses.length} entries</p>
        </div>
        <div className="lg:col-span-2 bg-card border border-border rounded-xl p-5 shadow-sm">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">By Group</p>
          {categoryData.length === 0 ? (
            <p className="text-muted-foreground text-sm">No data yet.</p>
          ) : (
            <div style={{ height: Math.max(160, categoryData.length * 36) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" barSize={14} margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--foreground))", fontSize: 11 }} width={120} />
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
          <ListBox id="report-3" label="expenses"><table className="w-full text-sm">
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
                    <span className="block text-[10px] text-muted-foreground mt-0.5">{expenseGroupOf(row.category)}</span>
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{(row.amountUgx ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">{row.notes || "—"}</td>
                  <td className="px-4 py-3">
                    {isActiveFlock ? (
                      <button onClick={() => deleteExpense(row.id)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-slate-300" />
                    )}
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
          </table></ListBox>
        )}
      </div>
    </div>
  );
}

// ── EGG PRODUCTION TABLE ─────────────────────────────────────────────────────

function EggsTab({ production, viewMode }: { production: any[] | undefined; viewMode: "active" | "farm" | number }) {
  if (viewMode === "farm") {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center text-muted-foreground shadow-sm">
        <Egg className="w-10 h-10 mx-auto mb-3 text-muted-foreground/50" />
        <p className="font-semibold text-base text-foreground mb-1">Per-Flock View Only</p>
        <p className="text-sm">Egg production projections are calculated per-flock. Select a specific archived flock or the active flock to view weekly production data.</p>
      </div>
    );
  }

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
        <ListBox id="report-4" label="weeks"><table className="w-full text-sm">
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
        </table></ListBox>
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
  totalEggSalesRevenue,
  totalBirdSalesRevenue,
  eggSales,
  birdSales,
  viewMode,
  setViewMode,
}: {
  summary: any;
  records: any[];
  expenses: any[];
  feedCostForRecord: (date: string, kg: number) => number;
  totalEggSalesRevenue: number;
  totalBirdSalesRevenue: number;
  eggSales: any[];
  birdSales: any[];
  viewMode: "active" | "farm" | number;
  setViewMode: (v: "active" | "farm" | number) => void;
}) {
  const { activeFlock } = useFlock();
  const [profitBreakdownOpen, setProfitBreakdownOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const formatUGX = (v: number) =>
    new Intl.NumberFormat("en-UG", { style: "currency", currency: "UGX", currencyDisplay: "code", maximumFractionDigits: 0 }).format(v || 0);

  const { data: farmData, isLoading: farmLoading } = useQuery({
    queryKey: ["/api/farm-financial-summary"],
    queryFn: () => customFetch<any>("/api/farm-financial-summary"),
    enabled: viewMode !== "active",
  });
  const { data: fundBalances } = useQuery({
    queryKey: ["/api/balances", activeFlock?.id],
    queryFn: () => customFetch<{ cashAtHand: number; donationFund: number; combined: number }>("/api/balances"),
    enabled: viewMode === "active" && !!activeFlock?.id,
    staleTime: 30_000,
  });
  const { data: loansData = [] } = useQuery<any[]>({
    queryKey: ["/api/loans", activeFlock?.id],
    queryFn: () => customFetch("/api/loans"),
    enabled: viewMode === "active" && !!activeFlock?.id,
    staleTime: 30_000,
  });

  // ── Month range filter (active flock) ───────────────────────────────────
  // "" means open-ended: from the start of the flock / up to today.
  const [fromMonth, setFromMonth] = useState("");
  const [toMonth, setToMonth] = useState("");
  const [customFrom, setCustomFrom] = useState("");
const [customTo, setCustomTo] = useState("");
const [showCustom, setShowCustom] = useState(false);
  const thisMonth = format(new Date(Date.now() + 3 * 3600_000), "yyyy-MM"); // Kampala time
  const monthOptions = React.useMemo(() => {
    const startStr = (activeFlock as any)?.startDate || summary?.flockStartDate || `${Number(thisMonth.slice(0, 4)) - 1}${thisMonth.slice(4)}-01`;
    let y = Number(String(startStr).slice(0, 4)), m = Number(String(startStr).slice(5, 7));
    const out: string[] = [];
    const endY = Number(thisMonth.slice(0, 4)), endM = Number(thisMonth.slice(5, 7));
    while ((y < endY || (y === endY && m <= endM)) && out.length < 120) {
      out.push(`${y}-${String(m).padStart(2, "0")}`);
      m++; if (m > 12) { m = 1; y++; }
    }
    return out.reverse(); // newest first
  }, [(activeFlock as any)?.startDate, summary?.flockStartDate, thisMonth]);
  const monthLabel = (ym: string) => format(parseISO(`${ym}-01`), "MMM yyyy");
  const [loMonth, hiMonth] = fromMonth && toMonth && fromMonth > toMonth ? [toMonth, fromMonth] : [fromMonth, toMonth];
 const rangeFrom = customFrom || (loMonth ? `${loMonth}-01` : "");
const rangeTo = customTo || (hiMonth
  ? format(new Date(Date.UTC(Number(hiMonth.slice(0, 4)), Number(hiMonth.slice(5, 7)), 0)), "yyyy-MM-dd")
  : "");
  const ranged = !!(rangeFrom || rangeTo);
  const { data: periodSummary } = useQuery<any>({
    queryKey: ["/api/summary", "range", rangeFrom, rangeTo, activeFlock?.id],
    queryFn: () => {
      const q = new URLSearchParams();
      if (rangeFrom) q.set("from", rangeFrom);
      if (rangeTo) q.set("to", rangeTo);
      return customFetch<any>(`/api/summary?${q.toString()}`);
    },
    enabled: viewMode === "active" && ranged && !!activeFlock?.id,
    staleTime: 30_000,
  });
  const inPeriod = (d?: string | null) => !ranged || (!!d && (!rangeFrom || d >= rangeFrom) && (!rangeTo || d <= rangeTo));
  const setPreset = (p: "all" | "month" | "3m" | "year" | "custom") => {
  if (p === "custom") {
    setShowCustom(true);
    setFromMonth("");
    setToMonth("");
    return;
  }
  setShowCustom(false);
  if (p === "all") { setFromMonth(""); setToMonth(""); return; }
  if (p === "month") { setFromMonth(thisMonth); setToMonth(thisMonth); return; }
  if (p === "year") { setFromMonth(`${thisMonth.slice(0, 4)}-01`); setToMonth(thisMonth); return; }
  const d = new Date(Date.UTC(Number(thisMonth.slice(0, 4)), Number(thisMonth.slice(5, 7)) - 3, 1));
  setFromMonth(format(d, "yyyy-MM")); setToMonth(thisMonth);
};
  const periodText = !ranged
    ? "All time (whole flock)"
    : `${rangeFrom ? format(parseISO(rangeFrom), "d MMM yyyy") : "Flock start"} – ${rangeTo ? format(parseISO(rangeTo), "d MMM yyyy") : "today"}`;

  // ── Farm-wide overview ──────────────────────────────────────────────────
  if (viewMode === "farm") {
    if (farmLoading || !farmData) {
      return <div className="p-8 text-center text-muted-foreground">Loading farm data…</div>;
    }
    const { flocks: flockList, farmTotal } = farmData;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Farm Total Revenue", value: formatUGX(farmTotal.totalRevenue), color: "text-green-600" },
            { label: "Farm Total Expenses", value: formatUGX(farmTotal.totalExpenses), color: "text-destructive" },
            { label: "Farm Net Profit / Loss", value: formatUGX(farmTotal.netProfit), color: farmTotal.netProfit >= 0 ? "text-green-600" : "text-destructive" },
            { label: "Farm Total Cash at Hand", value: formatUGX(farmTotal.cashAtHand), color: farmTotal.cashAtHand >= 0 ? "text-green-600" : "text-destructive" },
          ].map(k => (
            <div key={k.label} className="bg-card border border-border rounded-xl px-4 py-4 shadow-sm">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{k.label}</p>
              <p className={`font-display font-bold text-xl ${k.color}`}>{k.value}</p>
            </div>
          ))}
        </div>
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="p-5 border-b border-border flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" />
            <h3 className="font-display font-bold text-base">Per-Flock Breakdown</h3>
          </div>
          <ListBox id="report-5" label="flocks"><table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/40">
                <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Flock</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Type</th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wide">Revenue</th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wide">Expenses</th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wide">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {flockList.map((f: any) => (
                <tr key={f.flockId} className="hover:bg-muted/20 transition-colors">
                  <td className="px-5 py-3 font-medium">
                    {f.flockName}
                    {!f.isActive && (
                      <span className="ml-2 text-xs text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">archived</span>
                    )}
                    {f.isActive && activeFlock?.id === f.flockId && (
                      <span className="ml-2 text-xs text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">active</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground capitalize">{f.birdType}</td>
                  <td className="px-5 py-3 text-right font-semibold text-green-600">{formatUGX(f.totalRevenue)}</td>
                  <td className="px-5 py-3 text-right font-semibold text-destructive">{formatUGX(f.totalExpenses)}</td>
                  <td className={`px-5 py-3 text-right font-bold ${f.netProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
                    {formatUGX(f.netProfit)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-muted/30 font-bold border-t-2 border-border">
                <td className="px-5 py-3" colSpan={2}>Farm Total ({flockList.length} flocks)</td>
                <td className="px-5 py-3 text-right text-green-600">{formatUGX(farmTotal.totalRevenue)}</td>
                <td className="px-5 py-3 text-right text-destructive">{formatUGX(farmTotal.totalExpenses)}</td>
                <td className={`px-5 py-3 text-right ${farmTotal.netProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
                  {formatUGX(farmTotal.netProfit)}
                </td>
              </tr>
            </tfoot>
          </table></ListBox>
        </div>
      </div>
    );
  }

  // ── Specific archived flock view ────────────────────────────────────────
  if (typeof viewMode === "number") {
    if (farmLoading || !farmData) {
      return <div className="p-8 text-center text-muted-foreground">Loading…</div>;
    }
    const flockData = farmData.flocks.find((f: any) => f.flockId === viewMode);
    if (!flockData) {
      return <div className="p-8 text-center text-muted-foreground">Flock not found.</div>;
    }
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: "Total Revenue", value: formatUGX(flockData.totalRevenue), color: "text-green-600" },
            { label: "Total Expenses", value: formatUGX(flockData.totalExpenses), color: "text-destructive" },
            { label: "Net Profit / Loss", value: formatUGX(flockData.netProfit), color: flockData.netProfit >= 0 ? "text-green-600" : "text-destructive" },
          ].map(k => (
            <div key={k.label} className="bg-card border border-border rounded-xl px-4 py-4 shadow-sm">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{k.label}</p>
              <p className={`font-display font-bold text-xl ${k.color}`}>{k.value}</p>
            </div>
          ))}
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-sm text-amber-800">
          <TrendingUp className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>This is a simplified summary for an archived flock (revenue from sales + expenses). Switch to this flock using the sidebar dropdown for full daily records, charts, and detailed analysis.</span>
        </div>
      </div>
    );
  }

  // ── Active flock detailed view ──────────────────────────────────────────
  if (!summary) return <div className="p-8 text-center text-muted-foreground">Loading financial data...</div>;

  // With a month range chosen, every total below comes from that period only.
  const s = ranged ? (periodSummary ?? { ...summary, __loading: true }) : summary;
  const allEggSales = eggSales, allBirdSales = birdSales; // overdue ageing always looks at everything
  eggSales = eggSales.filter(r => inPeriod(r.date));
  birdSales = birdSales.filter(r => inPeriod(r.date));
  // Expenses added up by group (Feed, Health…). Shown only when they add up to
  // the server's total, so the breakdown can never disagree with the total.
  const expenseGroups = groupExpenses(expenses.filter(e => inPeriod(e.date)));
  const expenseGroupsMatch = !s?.__loading && expenseGroups.length > 0 &&
    Math.abs(expenseGroups.reduce((a, g) => a + g.total, 0) - (s?.totalExpenses ?? 0)) < 1;

  const activeLoans = loansData.filter((l: any) => l.status === "active");
  const activeLoanBalance = activeLoans.reduce(
    (sum: number, l: any) => sum + Math.max(0, l.principal_ugx - l.total_repaid_principal), 0
  );
  const fmtUgx = (v: number) => new Intl.NumberFormat("en-UG", { style: "currency", currency: "UGX", currencyDisplay: "code", maximumFractionDigits: 0 }).format(v || 0);

  const eggInvoiceTotal = eggSales.reduce((acc, r) => acc + (r.totalUgx ?? 0), 0);
  const eggCollected    = eggSales.reduce((acc, r) => acc + (r.amountPaidUgx ?? 0), 0);
  const eggOutstanding  = eggSales
    .filter(r => (r.paymentStatus === "partial" || r.paymentStatus === "credit") && !r.creditApplied)
    .reduce((acc, r) => acc + Math.max(0, (r.totalUgx ?? 0) - (r.amountPaidUgx ?? 0) - Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0)), 0);

  const birdInvoiceTotal = birdSales.reduce((acc, r) => acc + (r.totalUgx ?? 0), 0);
  const birdCollected    = birdSales.reduce((acc, r) => acc + (r.amountPaidUgx ?? 0), 0);
  const birdOutstanding  = birdSales
    .filter(r => (r.paymentStatus === "partial" || r.paymentStatus === "credit") && !r.creditApplied)
    .reduce((acc, r) => acc + Math.max(0, (r.totalUgx ?? 0) - (r.amountPaidUgx ?? 0) - Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0)), 0);

  const totalOutstanding = eggOutstanding + birdOutstanding;
  const totalCollected   = eggCollected + birdCollected - (s?.totalRefunds ?? 0);

  const kpis = [
    { label: "Total Revenue",     value: formatUGX(s.totalRevenue),  color: "text-green-600" },
    { label: "Cash Collected",    value: formatUGX(totalCollected),   color: "text-green-600" },
    { label: "Outstanding Credit",value: totalOutstanding > 0 ? formatUGX(totalOutstanding) : "None", color: totalOutstanding > 0 ? "text-red-600" : "text-green-600" },
    { label: "Total Expenses",    value: formatUGX(s.totalExpenses),  color: "text-destructive" },
    { label: "Net Profit / Loss", value: formatUGX(s.netProfit),      color: s.netProfit >= 0 ? "text-green-600" : "text-destructive" },
    { label: "Feed Cost (ref)",   value: formatUGX(s.totalFeedCost),  color: "text-amber-600" },
    { label: "Cost per Egg",      value: formatUGX(s.costPerEgg),     color: "text-foreground" },
    { label: "Break-even / Tray", value: formatUGX(s.breakEvenPricePerTray), color: "text-foreground" },
  ];

  const periodFilter = (
    <div className="bg-card border border-border rounded-2xl shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-xs font-semibold text-muted-foreground uppercase tracking-wider gap-1">
          From
          <select
            value={fromMonth}
            onChange={e => setFromMonth(e.target.value)}
            className="normal-case tracking-normal text-sm font-medium text-foreground px-3 py-2 rounded-xl border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none"
          >
            <option value="">Flock start</option>
            {monthOptions.slice().reverse().map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs font-semibold text-muted-foreground uppercase tracking-wider gap-1">
          To
          <select
            value={toMonth}
            onChange={e => setToMonth(e.target.value)}
            className="normal-case tracking-normal text-sm font-medium text-foreground px-3 py-2 rounded-xl border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none"
          >
            <option value="">Today</option>
            {monthOptions.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {([["all", "All time"], ["month", "This month"], ["3m", "Last 3 months"], ["year", "This year"], ["custom", "Custom"]] as const).map(([k, label]) => {
  const active =
    (k === "all" && !ranged) ||
    (k === "month" && fromMonth === thisMonth && toMonth === thisMonth) ||
    (k === "custom" && showCustom);
            return (
              <button
                key={k}
                type="button"
                onClick={() => setPreset(k)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${active ? "bg-[#08544a] text-white border-[#08544a]" : "border-border text-foreground hover:bg-muted"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        {showCustom && (
  <div className="flex flex-wrap items-end gap-3">
    <label className="flex flex-col text-xs font-semibold text-muted-foreground uppercase tracking-wider gap-1">
      From date
      <input
        type="date"
        value={customFrom}
        onChange={(e) => setCustomFrom(e.target.value)}
        className="normal-case tracking-normal text-sm font-medium text-foreground px-3 py-2 rounded-xl border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none"
      />
    </label>
    <label className="flex flex-col text-xs font-semibold text-muted-foreground uppercase tracking-wider gap-1">
      To date
      <input
        type="date"
        value={customTo}
        onChange={(e) => setCustomTo(e.target.value)}
        className="normal-case tracking-normal text-sm font-medium text-foreground px-3 py-2 rounded-xl border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none"
      />
    </label>
    {(customFrom || customTo) && (
      <button
        type="button"
        onClick={() => { setCustomFrom(""); setCustomTo(""); }}
        className="px-3 py-2 rounded-xl text-xs font-semibold border border-border text-foreground hover:bg-muted"
      >
        Clear dates
      </button>
    )}
  </div>
)}
      </div>
      <p className="text-xs text-muted-foreground">
        Showing: <span className="font-semibold text-foreground">{periodText}</span>
        {ranged && " · Cash at hand, donation fund, loans and customer balances always show today's figures."}
      </p>
    </div>
  );

  if ((s as any).__loading) {
    return (
      <div className="space-y-6">
        {periodFilter}
        <div className="p-8 text-center text-muted-foreground">Loading figures for this period…</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {periodFilter}

      {/* KPI cards + fund balance cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {kpis.slice(0, 2).map((k) => (
          <div key={k.label} className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{k.label}</p>
            <p className={`font-display font-bold text-base ${k.color}`}>{k.value}</p>
          </div>
        ))}
        {/* Fund balance cards — positioned next to Cash Collected */}
        <div className="bg-card border border-green-200 rounded-xl px-4 py-3 shadow-sm">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Cash at Hand</p>
          <p className={`font-display font-bold text-base ${(fundBalances?.cashAtHand ?? 0) < 0 ? "text-destructive" : "text-green-700"}`}>
            {fmtUgx(fundBalances?.cashAtHand ?? 0)}
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Farm operations cash</p>
        </div>
        <div className="bg-card border border-blue-200 rounded-xl px-4 py-3 shadow-sm">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Donation Fund</p>
          <p className={`font-display font-bold text-base ${(fundBalances?.donationFund ?? 0) < 0 ? "text-destructive" : "text-blue-700"}`}>
            {fmtUgx(fundBalances?.donationFund ?? 0)}
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Available for expenses</p>
        </div>
        <div className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Combined Balance</p>
          <p className={`font-display font-bold text-base ${(fundBalances?.combined ?? 0) < 0 ? "text-destructive" : "text-primary"}`}>
            {fmtUgx(fundBalances?.combined ?? 0)}
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Total across all funds</p>
        </div>
        <div className="bg-card border border-amber-200 rounded-xl px-4 py-3 shadow-sm">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Active Loan Balance</p>
          <p className={`font-display font-bold text-base ${activeLoanBalance > 0 ? "text-amber-700" : "text-green-600"}`}>
            {activeLoanBalance > 0 ? fmtUgx(activeLoanBalance) : "None"}
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {activeLoans.length > 0 ? `${activeLoans.length} active loan${activeLoans.length !== 1 ? "s" : ""}` : "No outstanding loans"}
          </p>
        </div>
        {kpis.slice(2).map((k) => (
          <div key={k.label} className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{k.label}</p>
            <p className={`font-display font-bold text-base ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Profit & loss summary: income, expenses and the result */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-5 border-b border-border">
          <h3 className="font-display font-bold text-base">Profit &amp; Loss Summary</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Money in, money out, and what's left for this flock</p>
        </div>
        <ListBox id="report-6" label="details"><table className="w-full text-sm">
          <tbody className="divide-y divide-border">
            <tr className="bg-muted/40">
              <td colSpan={2} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Income</td>
            </tr>
            {eggSales.length > 0 && (
              <tr className="hover:bg-muted/20">
                <td className="px-5 py-3 font-medium flex items-center gap-1.5">
                  <ShoppingCart className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  Egg Sales — Invoice Total
                </td>
                <td className="px-5 py-3 text-right font-semibold text-green-600">{formatUGX(eggInvoiceTotal)}</td>
              </tr>
            )}
            {eggOutstanding > 0 && (
              <tr className="hover:bg-muted/20 bg-red-50/30">
                <td className="px-5 py-3 text-muted-foreground pl-9">
                  <span className="font-medium text-red-600">↳ Outstanding (not collected)</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">Amounts owed by buyers — not yet received</span>
                </td>
                <td className="px-5 py-3 text-right font-semibold text-red-600">{formatUGX(eggOutstanding)}</td>
              </tr>
            )}
            {s.totalEggRevenue > 0 && (
              <tr className="hover:bg-muted/20 bg-amber-50/30">
                <td className="px-5 py-3 text-muted-foreground">
                  <span className="font-medium text-amber-700">Legacy Egg Revenue (daily records)</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">Old-style egg revenue entries — counted in Total Revenue</span>
                </td>
                <td className="px-5 py-3 text-right font-semibold text-amber-600">{formatUGX(s.totalEggRevenue)}</td>
              </tr>
            )}
            {birdSales.length > 0 && (
              <tr className="hover:bg-muted/20">
                <td className="px-5 py-3 font-medium flex items-center gap-1.5">
                  <Drumstick className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  Bird Sales — Invoice Total
                </td>
                <td className="px-5 py-3 text-right font-semibold text-green-600">{formatUGX(birdInvoiceTotal)}</td>
              </tr>
            )}
            {birdOutstanding > 0 && (
              <tr className="hover:bg-muted/20 bg-red-50/30">
                <td className="px-5 py-3 text-muted-foreground pl-9">
                  <span className="font-medium text-red-600">↳ Outstanding (not collected)</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">Amounts owed by buyers — not yet received</span>
                </td>
                <td className="px-5 py-3 text-right font-semibold text-red-600">{formatUGX(birdOutstanding)}</td>
              </tr>
            )}
            {(eggSales.length > 0 || birdSales.length > 0) && (
              <tr className="hover:bg-muted/20 bg-green-50/30">
                <td className="px-5 py-3 text-muted-foreground pl-9">
                  <span className="font-medium text-green-700">↳ Net Cash Collected</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Cash actually received{(s?.totalRefunds ?? 0) > 0 ? `, after ${formatUGX(s.totalRefunds)} refunded` : ""}
                  </span>
                </td>
                <td className="px-5 py-3 text-right font-semibold text-green-700">{formatUGX(totalCollected)}</td>
              </tr>
            )}
            {s.totalCullRevenue > 0 && (
              <tr className="hover:bg-muted/20 bg-amber-50/30">
                <td className="px-5 py-3 text-muted-foreground">
                  <span className="font-medium text-amber-700">↳ Legacy Cull Revenue</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">From old daily records — bird sales are now tracked via Bird Sales page</span>
                </td>
                <td className="px-5 py-3 text-right font-semibold text-amber-600">{formatUGX(s.totalCullRevenue)}</td>
              </tr>
            )}
            <tr className="hover:bg-muted/20">
              <td className="px-5 py-3 font-medium">Manure Revenue</td>
              <td className="px-5 py-3 text-right font-semibold text-green-600">{formatUGX(s.totalPooRevenue ?? 0)}</td>
            </tr>
            <tr className="hover:bg-muted/20 font-semibold">
              <td className="px-5 py-3">Total Income</td>
              <td className="px-5 py-3 text-right text-green-700">{formatUGX(s.totalRevenue)}</td>
            </tr>
            <tr className="bg-muted/40">
              <td colSpan={2} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Expenses</td>
            </tr>
            {expenseGroupsMatch && expenseGroups.map(g => (
              <React.Fragment key={g.group}>
                <tr className="hover:bg-muted/20 cursor-pointer select-none" onClick={() => setOpenGroup(o => o === g.group ? null : g.group)}>
                  <td className="px-5 py-3 font-medium">
                    <span className="inline-block w-4 text-muted-foreground">{openGroup === g.group ? "▾" : "▸"}</span>{g.group}
                    <span className="ml-1.5 text-xs text-muted-foreground font-normal">
                      {s.totalExpenses > 0 ? `${Math.round((g.total / s.totalExpenses) * 100)}%` : ""}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-destructive/90">{formatUGX(g.total)}</td>
                </tr>
                {openGroup === g.group && g.items.map(it => (
                  <tr key={it.name} className="bg-muted/10">
                    <td className="px-5 py-2 pl-12 text-xs text-muted-foreground">{it.name}</td>
                    <td className="px-5 py-2 text-right text-xs text-muted-foreground">{formatUGX(it.total)}</td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
            <tr className="hover:bg-muted/20 font-semibold">
              <td className="px-5 py-3 font-medium">Total Expenses</td>
              <td className="px-5 py-3 text-right font-semibold text-destructive">{formatUGX(s.totalExpenses)}</td>
            </tr>
            <tr className="hover:bg-muted/20 bg-amber-50/50">
              <td className="px-5 py-3 text-muted-foreground">
                <span className="font-medium text-amber-700">↳ Feed Cost (reference)</span>
                <span className="block text-xs text-muted-foreground mt-0.5">Calculated from feed formulation — ingredients are already captured in expenses above</span>
              </td>
              <td className="px-5 py-3 text-right font-semibold text-amber-600">{formatUGX(s.totalFeedCost)}</td>
            </tr>
            <tr className="bg-muted/30 font-bold">
              <td className="px-5 py-3">Net Profit / Loss</td>
              <td className={`px-5 py-3 text-right ${s.netProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
                {formatUGX(s.netProfit)}
              </td>
            </tr>
          </tbody>
        </table></ListBox>
      </div>

      {/* Customer Account Balances */}
      <CustomerBalancesSection formatUGX={formatUGX} />

      {/* Overdue Receivables — Ageing Summary */}
      <AgeingSummarySection eggSales={allEggSales} birdSales={allBirdSales} formatUGX={formatUGX} />

      {/* Profit trend chart — collapsible */}
      {(s as any)?.dailyFinancials?.length > 0 && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setProfitBreakdownOpen(o => !o)}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors text-left"
          >
            <span className="font-display font-bold text-base">Profit Breakdown</span>
            <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${profitBreakdownOpen ? "" : "-rotate-90"}`} />
          </button>
          {profitBreakdownOpen && (
            <div className="border-t border-border">
              <ProfitBreakdown
                dailyFinancials={(s as any).dailyFinancials}
                flockType="layer"
                overrideTotals={{
                  revenue: s.totalRevenue,
                  expenses: s.totalOtherExpenses,
                  profit: s.netProfit,
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Fund Ledger */}
      <div className="w-full max-w-full min-w-0"><FundLedger /></div>
    </div>
  );
}

// ── Customer Account Balances Section ─────────────────────────────────────────
function CustomerBalancesSection({ formatUGX }: { formatUGX: (v: number) => string }) {
  const { data: balances = [], isLoading } = useGetCustomerBalances();

  const credits     = balances.filter((b: CustomerNetBalance) => b.netBalance > 0);
  const outstanding = balances.filter((b: CustomerNetBalance) => b.netBalance < 0);
  const totalNetCredit = credits.reduce((s: number, b: CustomerNetBalance) => s + b.netBalance, 0);

  if (!isLoading && balances.length === 0) return null;

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
      <div className="p-5 border-b border-border flex flex-wrap items-center gap-2">
        <Wallet className="w-4 h-4 text-blue-600 flex-shrink-0" />
        <h3 className="font-display font-bold text-base">Customer Account Balances</h3>
        {!isLoading && credits.length > 0 && (
          <span className="ml-auto text-sm text-blue-700 font-medium">
            Total net credit on account:&nbsp;
            <span className="font-bold">{formatUGX(totalNetCredit)}</span>
          </span>
        )}
        {!isLoading && credits.length > 0 && (
          <p className="w-full text-xs text-muted-foreground">
            A customer can take available credit as cash change later, without making another purchase. Use “Give Change” on their account below.
          </p>
        )}
        {!isLoading && outstanding.length > 0 && credits.length === 0 && (
          <span className="ml-auto text-sm text-red-600 font-medium">
            {outstanding.length} {outstanding.length === 1 ? "account" : "accounts"} with outstanding balance
          </span>
        )}
      </div>
      {isLoading ? (
        <div className="px-5 py-4 text-sm text-muted-foreground">Loading balances…</div>
      ) : (
        <div className="overflow-x-auto">
          <ListBox id="report-7" label="customers"><table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/30 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                <th className="px-5 py-2.5 text-left">Customer</th>
                <th className="px-5 py-2.5 text-right">Total Overpaid</th>
                <th className="px-5 py-2.5 text-right">Total Owed</th>
                <th className="px-5 py-2.5 text-right">Net Balance</th>
                <th className="px-5 py-2.5 text-right">Credit payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {balances.map((b: CustomerNetBalance) => (
                <tr key={b.customerId} className="hover:bg-muted/20">
                  <td className="px-5 py-3 font-semibold">{b.name}</td>
                  <td className="px-5 py-3 text-right text-green-700">{formatUGX(b.credit)}</td>
                  <td className="px-5 py-3 text-right text-amber-700">{formatUGX(b.outstanding)}</td>
                  <td className={`px-5 py-3 text-right font-bold ${b.netBalance > 0 ? "text-blue-700" : b.netBalance < 0 ? "text-red-600" : "text-muted-foreground"}`}>
                    {b.netBalance > 0 ? `+${formatUGX(b.netBalance)}` : b.netBalance < 0 ? `-${formatUGX(Math.abs(b.netBalance))}` : formatUGX(0)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {b.netBalance > 0 && (
                      <Link href={`/customers/${b.customerId}`}
                        className="inline-flex whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">
                        Give Change
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            {credits.length > 0 && (
              <tfoot>
                <tr className="bg-muted/30 font-bold border-t border-border">
                  <td className="px-5 py-3" colSpan={3}>Total Net Credit on Account</td>
                  <td className="px-5 py-3 text-right text-blue-700">+{formatUGX(totalNetCredit)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table></ListBox>
        </div>
      )}
    </div>
  );
}

// ── OVERDUE RECEIVABLES — AGEING SUMMARY ─────────────────────────────────────

function AgeingSummarySection({
  eggSales,
  birdSales,
  formatUGX,
}: {
  eggSales: any[];
  birdSales: any[];
  formatUGX: (v: number) => string;
}) {
  const todayMs = new Date().setHours(0, 0, 0, 0);

  // Collect all outstanding sale lines (partial / credit, not paid via credit balance)
  const overdue: { buyer: string; owed: number; date: string; kind: "egg" | "bird" }[] = [];
  for (const s of [...eggSales, ...birdSales]) {
    if (s.creditApplied) continue;
    const owed = Math.max(0, (s.totalUgx ?? 0) - (s.amountPaidUgx ?? 0) - Number((s as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
    if (owed <= 0) continue;
    overdue.push({
      buyer: s.buyerName ?? "Unknown",
      owed,
      date: s.date,
      kind: eggSales.includes(s) ? "egg" : "bird",
    });
  }

  if (overdue.length === 0) return null;

  // Group by buyer and bucket by age
  type BuyerRow = { buyer: string; bucket0_7: number; bucket8_30: number; bucket31plus: number; total: number; oldest: string };
  const byBuyer: Record<string, BuyerRow> = {};
  for (const line of overdue) {
    const saleMs   = new Date(line.date + "T00:00:00").setHours(0, 0, 0, 0);
    const days     = Math.floor((todayMs - saleMs) / 86_400_000);
    if (!byBuyer[line.buyer]) {
      byBuyer[line.buyer] = { buyer: line.buyer, bucket0_7: 0, bucket8_30: 0, bucket31plus: 0, total: 0, oldest: line.date };
    }
    const row = byBuyer[line.buyer];
    if (days <= 7)       row.bucket0_7   += line.owed;
    else if (days <= 30) row.bucket8_30  += line.owed;
    else                 row.bucket31plus += line.owed;
    row.total += line.owed;
    if (line.date < row.oldest) row.oldest = line.date;
  }

  const rows = Object.values(byBuyer).sort((a, b) => b.total - a.total);
  const grandTotal = rows.reduce((s, r) => s + r.total, 0);

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
      <div className="p-5 border-b border-border flex flex-wrap items-center gap-2">
        <span className="text-base">⏱</span>
        <h3 className="font-display font-bold text-base">Overdue Receivables — Ageing</h3>
        <span className="ml-auto text-sm text-red-600 font-semibold">
          Total outstanding: {formatUGX(grandTotal)}
        </span>
      </div>
      <div className="overflow-x-auto">
        <ListBox id="report-8" label="overdue accounts"><table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/30 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <th className="px-5 py-2.5 text-left">Customer</th>
              <th className="px-5 py-2.5 text-right">≤ 7 days</th>
              <th className="px-5 py-2.5 text-right">8 – 30 days</th>
              <th className="px-5 py-2.5 text-right">31 + days</th>
              <th className="px-5 py-2.5 text-right">Total Owed</th>
              <th className="px-5 py-2.5 text-right">Oldest Invoice</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const oldestDays = Math.floor((todayMs - new Date(r.oldest + "T00:00:00").setHours(0, 0, 0, 0)) / 86_400_000);
              const urgency    = oldestDays > 30 ? "text-red-600" : oldestDays > 7 ? "text-orange-600" : "text-amber-600";
              return (
                <tr key={r.buyer} className="hover:bg-muted/20">
                  <td className="px-5 py-3 font-semibold">{r.buyer}</td>
                  <td className="px-5 py-3 text-right text-amber-600">
                    {r.bucket0_7   > 0 ? formatUGX(r.bucket0_7)   : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-5 py-3 text-right text-orange-600">
                    {r.bucket8_30  > 0 ? formatUGX(r.bucket8_30)  : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-5 py-3 text-right text-red-600">
                    {r.bucket31plus > 0 ? formatUGX(r.bucket31plus) : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-5 py-3 text-right font-bold text-red-700">{formatUGX(r.total)}</td>
                  <td className={`px-5 py-3 text-right text-xs font-medium ${urgency}`}>
                    {format(parseISO(r.oldest), "dd MMM yyyy")}
                    <span className="ml-1 text-muted-foreground font-normal">({oldestDays}d ago)</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-muted/30 font-bold border-t border-border">
              <td className="px-5 py-3">Total</td>
              <td className="px-5 py-3 text-right text-amber-600">
                {rows.reduce((s, r) => s + r.bucket0_7,    0) > 0 ? formatUGX(rows.reduce((s, r) => s + r.bucket0_7,    0)) : "—"}
              </td>
              <td className="px-5 py-3 text-right text-orange-600">
                {rows.reduce((s, r) => s + r.bucket8_30,   0) > 0 ? formatUGX(rows.reduce((s, r) => s + r.bucket8_30,   0)) : "—"}
              </td>
              <td className="px-5 py-3 text-right text-red-600">
                {rows.reduce((s, r) => s + r.bucket31plus, 0) > 0 ? formatUGX(rows.reduce((s, r) => s + r.bucket31plus, 0)) : "—"}
              </td>
              <td className="px-5 py-3 text-right text-red-700">{formatUGX(grandTotal)}</td>
              <td />
            </tr>
          </tfoot>
        </table></ListBox>
      </div>
    </div>
  );
}

// ── SHARED PAY MODAL ──────────────────────────────────────────────────────────

function PayModal({
  sale,
  onClose,
  onSubmit,
  isPending,
}: {
  sale: any;
  onClose: () => void;
  onSubmit: (status: string, amount: number) => void;
  isPending: boolean;
}) {
  const balance = Math.max(0, (sale.totalUgx ?? 0) - (sale.amountPaidUgx ?? 0) - Number((sale as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
  const [status, setStatus] = useState<"paid" | "partial" | "overpaid">("paid");
  const [amount, setAmount] = useState(0);
  const [err, setErr] = useState("");

  const cumulative = (sale.amountPaidUgx ?? 0) + amount;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if ((status === "partial" || status === "overpaid") && amount <= 0) {
      setErr("Enter the amount being paid now."); return;
    }
    if (status === "partial" && cumulative >= sale.totalUgx) {
      setErr("Amount meets or exceeds total — select 'Fully Paid' or 'Overpayment'."); return;
    }
    if (status === "overpaid" && cumulative <= sale.totalUgx) {
      setErr("For overpayment the total paid must exceed the invoice. Use 'Fully Paid' instead."); return;
    }
    onSubmit(status, status === "paid" ? sale.totalUgx : cumulative);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2 font-bold text-lg">
            <Banknote className="w-5 h-5 text-primary" /> Record Payment
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <div className="bg-muted/40 rounded-xl p-3 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Buyer:</span><span className="font-semibold">{sale.buyerName}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Receipt #:</span><span className="font-mono text-xs">{sale.receiptNumber}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Invoice total:</span><span className="font-semibold">{ugx(sale.totalUgx)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Already paid:</span><span className="font-semibold text-green-600">{ugx(sale.amountPaidUgx ?? 0)}</span></div>
            <div className="flex justify-between border-t border-border pt-1 mt-1">
              <span className="text-muted-foreground font-medium">Outstanding:</span>
              <span className="font-bold text-red-600">{ugx(balance)}</span>
            </div>
          </div>

          {err && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">{err}</div>}

          <div>
            <label className="block text-sm font-semibold mb-2">Payment type</label>
            <div className="grid grid-cols-3 gap-2">
              {(["paid", "partial", "overpaid"] as const).map((s) => (
                <button key={s} type="button" onClick={() => setStatus(s)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                    status === s
                      ? s === "paid" ? "bg-green-600 text-white border-green-600"
                        : s === "partial" ? "bg-amber-500 text-white border-amber-500"
                        : "bg-blue-600 text-white border-blue-600"
                      : "bg-background border-border hover:bg-muted"
                  }`}>
                  {s === "paid" ? "Fully Paid" : s === "partial" ? "Partial" : "Overpayment"}
                </button>
              ))}
            </div>
          </div>

          {(status === "partial" || status === "overpaid") && (
            <div>
              <label className="block text-sm font-semibold mb-1.5">Amount being paid now (UGX)</label>
              <input
                type="number" min={1}
                value={amount || ""}
                onChange={e => setAmount(Number(e.target.value))}
                placeholder={`Up to ${Math.round(balance).toLocaleString()}`}
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {amount > 0 && status === "partial" && (
                <p className="mt-2 text-sm text-amber-700 font-medium">
                  Remaining after this payment: {ugx(Math.max(0, balance - amount))}
                </p>
              )}
            </div>
          )}

          <button type="submit" disabled={isPending}
            className="w-full py-2.5 rounded-xl font-semibold text-sm bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors">
            {isPending ? "Saving…" : "Save Payment"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ── EGG SALES TAB ─────────────────────────────────────────────────────────────

function EggSalesTab({
  sales,
  records,
  canAdmin,
  deleteSale,
}: {
  sales: any[];
  records: any[];
  canAdmin: boolean;
  deleteSale: (id: number) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [payingSale, setPayingSale] = useState<any | null>(null);
  const [debtOpen, setDebtOpen] = useState(false);
  const toggleCustomer = (name: string) =>
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });

  const payMutation = useUpdateEggSalePayment();
  const qc = useQueryClient();

  const sorted = [...sales].sort((a, b) => b.date.localeCompare(a.date));

  const totalRevenue     = sales.reduce((s, r) => s + (r.totalUgx ?? 0), 0);
  const totalCollected   = sales.reduce((s, r) => s + (r.amountPaidUgx ?? r.totalUgx ?? 0), 0);
  const totalOutstanding = sales
    .filter(r => (r.paymentStatus === "partial" || r.paymentStatus === "credit") && !r.creditApplied)
    .reduce((s, r) => s + Math.max(0, (r.totalUgx ?? 0) - (r.amountPaidUgx ?? 0) - Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0)), 0);
  const totalEggs        = sales.reduce((s, r) => s + (r.eggsSold ?? 0), 0);
  const totalTrays       = sales.reduce((s, r) => s + (r.traysSold ?? 0), 0);
  const debtors          = sales.filter(r => (r.paymentStatus === "partial" || r.paymentStatus === "credit") && !r.creditApplied);
  const debtorCount      = debtors.length;

  const totalEggsCollected   = records.reduce((s, r) => s + (r.eggsCollected ?? 0), 0);
  const totalEggsBroken      = records.reduce((s, r) => s + (r.brokenEggs ?? 0), 0);
  const regularEggsSold      = sales.filter(r => !r.isBrokenEggsSale).reduce((s, r) => s + (r.eggsSold ?? 0), 0);
  const brokenEggsSold       = sales.filter(r => r.isBrokenEggsSale).reduce((s, r) => s + (r.eggsSold ?? 0), 0);
  const availableForSale     = Math.max(0, totalEggsCollected - totalEggsBroken - regularEggsSold);
  const brokenAvailable      = Math.max(0, totalEggsBroken - brokenEggsSold);
  const availEmpty = availableForSale === 0;

  function payBadge(sale: any) {
    const st = sale.paymentStatus ?? "paid";
    if (sale.creditApplied) return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-700">Paid via Credit</span>;
    if (st === "paid") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">Paid</span>;
    if (st === "partial") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">Partial</span>;
    if (st === "overpaid") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">Credit on Acct</span>;
    return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">Credit</span>;
  }

  return (
    <div className="space-y-5">
      {/* Available for Sale banners */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className={`flex items-center gap-4 rounded-2xl border px-5 py-4 shadow-sm ${availEmpty ? "bg-amber-50 border-amber-300" : "bg-green-50 border-green-300"}`}>
          <div className={`flex items-center justify-center w-11 h-11 rounded-xl flex-shrink-0 ${availEmpty ? "bg-amber-100" : "bg-green-100"}`}>
            <Package className={`w-5 h-5 ${availEmpty ? "text-amber-600" : "text-green-700"}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className={`text-xs font-semibold uppercase tracking-wider mb-0.5 ${availEmpty ? "text-amber-700" : "text-green-700"}`}>
              Regular Eggs Available
            </div>
            <div className={`text-2xl font-bold ${availEmpty ? "text-amber-700" : "text-green-800"}`}>
              {availableForSale.toLocaleString()} eggs
              <span className={`text-sm font-medium ml-2 ${availEmpty ? "text-amber-600" : "text-green-600"}`}>
                ({parseFloat((availableForSale / 30).toFixed(1))} trays)
              </span>
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Active flock · {totalEggsCollected.toLocaleString()} collected − {totalEggsBroken.toLocaleString()} broken − {regularEggsSold.toLocaleString()} sold
            </div>
          </div>
        </div>
        <div className={`flex items-center gap-4 rounded-2xl border px-5 py-4 shadow-sm ${brokenAvailable === 0 ? "bg-muted/40 border-border" : "bg-amber-50 border-amber-300"}`}>
          <div className={`flex items-center justify-center w-11 h-11 rounded-xl flex-shrink-0 ${brokenAvailable === 0 ? "bg-muted" : "bg-amber-100"}`}>
            <Package className={`w-5 h-5 ${brokenAvailable === 0 ? "text-muted-foreground" : "text-amber-600"}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className={`text-xs font-semibold uppercase tracking-wider mb-0.5 ${brokenAvailable === 0 ? "text-muted-foreground" : "text-amber-700"}`}>
              Broken Eggs Available
            </div>
            <div className={`text-2xl font-bold ${brokenAvailable === 0 ? "text-muted-foreground" : "text-amber-700"}`}>
              {brokenAvailable.toLocaleString()} eggs
              <span className={`text-sm font-medium ml-2 ${brokenAvailable === 0 ? "text-muted-foreground" : "text-amber-600"}`}>
                ({parseFloat((brokenAvailable / 30).toFixed(1))} trays)
              </span>
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Active flock · {totalEggsBroken.toLocaleString()} broken − {brokenEggsSold.toLocaleString()} sold
            </div>
          </div>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: "Transactions", value: fmt(sales.length), cls: "" },
          { label: "Eggs Sold", value: fmt(totalEggs), cls: "" },
          { label: "Trays Sold", value: fmt(totalTrays), cls: "" },
          { label: "Invoice Total", value: ugx(totalRevenue), cls: "" },
          { label: "Collected", value: ugx(totalCollected), cls: "border-green-200 text-green-700" },
        ].map((s) => (
          <div key={s.label} className={`bg-card border rounded-xl px-4 py-3 shadow-sm ${s.cls || "border-border"}`}>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{s.label}</p>
            <p className={`font-display font-bold text-base ${s.cls ? "" : "text-foreground"}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Outstanding credit card — expandable debtor list */}
      {totalOutstanding > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl overflow-hidden shadow-sm">
          <button
            className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-amber-100/60 transition-colors"
            onClick={() => setDebtOpen(o => !o)}
          >
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Outstanding Balance</p>
              <p className="font-display font-bold text-lg text-red-700">{ugx(totalOutstanding)}</p>
              <p className="text-xs text-amber-600">{debtorCount} outstanding receipt{debtorCount !== 1 ? "s" : ""} — click to {debtOpen ? "hide" : "view"} details</p>
            </div>
            {debtOpen ? <ChevronDown className="w-4 h-4 text-amber-600" /> : <ChevronRight className="w-4 h-4 text-amber-600" />}
          </button>
          {debtOpen && (
            <div className="border-t border-amber-200 divide-y divide-amber-100">
              {debtors.map((s: any) => {
                const bal = Math.max(0, (s.totalUgx ?? 0) - (s.amountPaidUgx ?? 0) - Number((s as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
                return (
                  <div key={s.id} className="flex items-center gap-3 px-5 py-3 bg-white/60">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{s.buyerName}</p>
                      <p className="text-xs text-muted-foreground font-mono">{s.receiptNumber} · {format(parseISO(s.date), "MMM d, yyyy")}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold text-red-700">{ugx(bal)}</p>
                      <p className="text-xs text-muted-foreground">{s.paymentStatus === "partial" ? "partial" : "unpaid"}</p>
                    </div>
                    <button
                      onClick={() => setPayingSale(s)}
                      className="ml-2 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors flex-shrink-0"
                    >
                      <Banknote className="w-3 h-3" /> Pay
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-10 text-center text-muted-foreground">
          <Receipt className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No egg sales recorded yet.</p>
          <p className="text-sm mt-1">Record sales from the Egg Sales page.</p>
        </div>
      ) : (() => {
        // ── Group by customer ──────────────────────────────────────────────
        const byCustomer: Record<string, { sales: any[]; total: number; collected: number; outstanding: number; eggs: number; trays: number; latestDate: string }> = {};
        for (const s of sorted) {
          const name = s.buyerName ?? "Unknown";
          if (!byCustomer[name]) byCustomer[name] = { sales: [], total: 0, collected: 0, outstanding: 0, eggs: 0, trays: 0, latestDate: s.date };
          const g = byCustomer[name];
          g.sales.push(s);
          g.total     += s.totalUgx ?? 0;
          g.collected += s.creditApplied ? (s.totalUgx ?? 0) : (s.amountPaidUgx ?? s.totalUgx ?? 0);
          g.outstanding += s.creditApplied ? 0 : Math.max(0, (s.totalUgx ?? 0) - (s.amountPaidUgx ?? 0) - Number((s as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
          g.eggs  += s.eggsSold  ?? 0;
          g.trays += s.traysSold ?? 0;
          if (s.date > g.latestDate) g.latestDate = s.date;
        }
        // Sort groups: outstanding first, then by latest sale date desc
        const groups = Object.entries(byCustomer).sort(([, a], [, b]) => {
          if (b.outstanding !== a.outstanding) return b.outstanding - a.outstanding;
          return b.latestDate.localeCompare(a.latestDate);
        });
        const cols = 11 + (canAdmin ? 1 : 0);

        return (
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
            <div className="p-5 border-b border-border flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-primary" />
              <h3 className="font-display font-bold text-base">Egg Sales History</h3>
              <span className="text-xs text-muted-foreground ml-1">— {groups.length} customer{groups.length !== 1 ? "s" : ""}</span>
              <span className="ml-auto text-xs bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full">
                {sorted.length} sale{sorted.length !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="overflow-x-auto">
              <ListBox id="report-9" label="egg sales"><table className="w-full text-sm min-w-[800px]">
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    {["Date", "Receipt #", "Type", "Eggs", "Trays", "Price/Tray", "Total", "Paid", "Balance", "Status", ...(canAdmin ? [""] : [])].map((h) => (
                      <th key={h} className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map(([customerName, g]) => {
                    const isOpen = expanded.has(customerName);
                    const hasDebt = g.outstanding > 0;
                    return (
                      <React.Fragment key={customerName}>
                        {/* ── Customer header row ── */}
                        <tr
                          onClick={() => toggleCustomer(customerName)}
                          className={`cursor-pointer select-none border-t-2 ${hasDebt ? "border-amber-200 bg-amber-50/60 hover:bg-amber-100/60" : "border-border bg-muted/30 hover:bg-muted/50"} transition-colors`}
                        >
                          <td className="px-3 py-2.5" colSpan={cols}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-muted-foreground flex-shrink-0">
                                {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                              </span>
                              <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                              <span className="font-bold text-sm text-foreground">{customerName}</span>
                              <span className="text-xs text-muted-foreground">
                                {g.sales.length} receipt{g.sales.length !== 1 ? "s" : ""} · {fmt(g.eggs)} eggs · {fmt(g.trays)} trays
                              </span>
                              <span className="ml-auto flex items-center gap-3 flex-shrink-0 text-xs tabular-nums">
                                <span className="text-muted-foreground">Invoice: <span className="font-semibold text-foreground">{ugx(g.total)}</span></span>
                                <span className="text-green-700">Paid: <span className="font-semibold">{ugx(g.collected)}</span></span>
                                {hasDebt && <span className="text-red-600 font-bold bg-red-50 px-2 py-0.5 rounded-full border border-red-200">Owes {ugx(g.outstanding)}</span>}
                              </span>
                            </div>
                          </td>
                        </tr>

                        {/* ── Individual receipts ── */}
                        {isOpen && g.sales.map((sale: any) => {
                          const bal = sale.creditApplied ? 0 : Math.max(0, (sale.totalUgx ?? 0) - (sale.amountPaidUgx ?? 0) - Number((sale as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
                          return (
                            <tr key={sale.id} className={`border-t border-border/50 hover:bg-muted/20 transition-colors ${sale.creditApplied ? "bg-teal-50/20" : sale.paymentStatus === "credit" ? "bg-red-50/20" : sale.paymentStatus === "partial" ? "bg-amber-50/10" : sale.paymentStatus === "overpaid" ? "bg-blue-50/20" : ""}`}>
                              <td className="pl-9 pr-3 py-2.5 font-medium whitespace-nowrap text-sm">{format(parseISO(sale.date), "MMM d, yyyy")}</td>
                              <td className="px-3 py-2.5 text-muted-foreground font-mono text-xs">{sale.receiptNumber}</td>
                              <td className="px-3 py-2.5">
                                {sale.isBrokenEggsSale
                                  ? <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">Broken</span>
                                  : <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">Regular</span>}
                              </td>
                              <td className="px-3 py-2.5 tabular-nums text-right">{fmt(sale.eggsSold)}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right">{fmt(sale.traysSold)}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right">{ugx(sale.pricePerTrayUgx)}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right font-bold">{ugx(sale.totalUgx)}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right text-green-700 font-medium">{ugx(sale.creditApplied ? sale.totalUgx : (sale.amountPaidUgx ?? sale.totalUgx))}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right font-bold text-red-700">{bal > 0 ? ugx(bal) : "—"}</td>
                              <td className="px-3 py-2.5">{payBadge(sale)}</td>
                              {canAdmin && (
                                <td className="px-3 py-2.5 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {(sale.paymentStatus === "credit" || sale.paymentStatus === "partial") && !sale.creditApplied && (
                                      <button
                                        onClick={() => setPayingSale(sale)}
                                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
                                        title="Record Payment"
                                      >
                                        <Banknote className="w-3.5 h-3.5" /> Pay
                                      </button>
                                    )}
                                    <button onClick={() => deleteSale(sale.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded-lg hover:bg-destructive/10" title="Delete">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/30 font-bold border-t-2 border-border">
                    <td className="px-3 py-3" colSpan={3}>Farm Total</td>
                    <td className="px-3 py-3 text-right tabular-nums">{fmt(totalEggs)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{fmt(totalTrays)}</td>
                    <td className="px-3 py-3" />
                    <td className="px-3 py-3 text-right font-bold">{ugx(totalRevenue)}</td>
                    <td className="px-3 py-3 text-right text-green-700">{ugx(totalCollected)}</td>
                    <td className="px-3 py-3 text-right text-red-700">{totalOutstanding > 0 ? ugx(totalOutstanding) : "—"}</td>
                    <td className="px-3 py-3" />{canAdmin && <td />}
                  </tr>
                </tfoot>
              </table></ListBox>
            </div>
          </div>
        );
      })()}

      {payingSale && (
        <PayModal
          sale={payingSale}
          onClose={() => setPayingSale(null)}
          isPending={payMutation.isPending}
          onSubmit={async (status, amount) => {
            await payMutation.mutateAsync({ id: payingSale.id, paymentStatus: status as any, amountPaidUgx: amount });
            qc.invalidateQueries({ queryKey: ["/api/egg-sales"] });
            setPayingSale(null);
          }}
        />
      )}
    </div>
  );
}

// ── BIRD SALES TAB ────────────────────────────────────────────────────────────

function BirdSalesTab({
  sales,
  canAdmin,
  deleteSale,
}: {
  sales: any[];
  canAdmin: boolean;
  deleteSale: (id: number) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [payingSale, setPayingSale] = useState<any | null>(null);
  const [debtOpen, setDebtOpen] = useState(false);
  const toggleCustomer = (name: string) =>
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });

  const payMutation = useUpdateBirdSalePayment();
  const qc = useQueryClient();

  const sorted = [...sales].sort((a, b) => b.date.localeCompare(a.date));

  const totalRevenue     = sales.reduce((s, r) => s + (r.totalUgx ?? 0), 0);
  const totalCollected   = sales.reduce((s, r) => s + (r.amountPaidUgx ?? r.totalUgx ?? 0), 0);
  const totalOutstanding = sales
    .filter(r => (r.paymentStatus === "partial" || r.paymentStatus === "credit") && !r.creditApplied)
    .reduce((s, r) => s + Math.max(0, (r.totalUgx ?? 0) - (r.amountPaidUgx ?? 0) - Number((r as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0)), 0);
  const totalBirds       = sales.reduce((s, r) => s + (r.birdsSold ?? 0), 0);
  const debtors          = sales.filter(r => (r.paymentStatus === "partial" || r.paymentStatus === "credit") && !r.creditApplied);
  const debtorCount      = debtors.length;

  function payBadge(sale: any) {
    const st = sale.paymentStatus ?? "paid";
    if (sale.creditApplied) return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-700">Paid via Credit</span>;
    if (st === "paid") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">Paid</span>;
    if (st === "partial") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">Partial</span>;
    if (st === "overpaid") return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">Credit on Acct</span>;
    return <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">Credit</span>;
  }

  return (
    <div className="space-y-5">
      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Transactions", value: fmt(sales.length), cls: "" },
          { label: "Birds Sold", value: fmt(totalBirds), cls: "" },
          { label: "Invoice Total", value: ugx(totalRevenue), cls: "" },
          { label: "Collected", value: ugx(totalCollected), cls: "border-green-200 text-green-700" },
        ].map((s) => (
          <div key={s.label} className={`bg-card border rounded-xl px-4 py-3 shadow-sm ${s.cls || "border-border"}`}>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{s.label}</p>
            <p className={`font-display font-bold text-base ${s.cls ? "" : "text-foreground"}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Outstanding credit card — expandable debtor list */}
      {totalOutstanding > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl overflow-hidden shadow-sm">
          <button
            className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-amber-100/60 transition-colors"
            onClick={() => setDebtOpen(o => !o)}
          >
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Outstanding Balance</p>
              <p className="font-display font-bold text-lg text-red-700">{ugx(totalOutstanding)}</p>
              <p className="text-xs text-amber-600">{debtorCount} outstanding receipt{debtorCount !== 1 ? "s" : ""} — click to {debtOpen ? "hide" : "view"} details</p>
            </div>
            {debtOpen ? <ChevronDown className="w-4 h-4 text-amber-600" /> : <ChevronRight className="w-4 h-4 text-amber-600" />}
          </button>
          {debtOpen && (
            <div className="border-t border-amber-200 divide-y divide-amber-100">
              {debtors.map((s: any) => {
                const bal = Math.max(0, (s.totalUgx ?? 0) - (s.amountPaidUgx ?? 0) - Number((s as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
                return (
                  <div key={s.id} className="flex items-center gap-3 px-5 py-3 bg-white/60">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{s.buyerName}</p>
                      <p className="text-xs text-muted-foreground font-mono">{s.receiptNumber} · {format(parseISO(s.date), "MMM d, yyyy")}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold text-red-700">{ugx(bal)}</p>
                      <p className="text-xs text-muted-foreground">{s.paymentStatus === "partial" ? "partial" : "unpaid"}</p>
                    </div>
                    <button
                      onClick={() => setPayingSale(s)}
                      className="ml-2 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors flex-shrink-0"
                    >
                      <Banknote className="w-3 h-3" /> Pay
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-10 text-center text-muted-foreground">
          <Drumstick className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No bird sales recorded yet.</p>
          <p className="text-sm mt-1">Record sales from the Bird Sales page.</p>
        </div>
      ) : (() => {
        // ── Group by customer ──────────────────────────────────────────────
        const byCustomer: Record<string, { sales: any[]; total: number; collected: number; outstanding: number; birds: number; latestDate: string }> = {};
        for (const s of sorted) {
          const name = s.buyerName ?? "Unknown";
          if (!byCustomer[name]) byCustomer[name] = { sales: [], total: 0, collected: 0, outstanding: 0, birds: 0, latestDate: s.date };
          const g = byCustomer[name];
          g.sales.push(s);
          g.total       += s.totalUgx ?? 0;
          g.collected   += s.creditApplied ? (s.totalUgx ?? 0) : (s.amountPaidUgx ?? s.totalUgx ?? 0);
          g.outstanding += s.creditApplied ? 0 : Math.max(0, (s.totalUgx ?? 0) - (s.amountPaidUgx ?? 0) - Number((s as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
          g.birds       += s.birdsSold ?? 0;
          if (s.date > g.latestDate) g.latestDate = s.date;
        }
        // Sort groups: outstanding first, then by latest sale date desc
        const groups = Object.entries(byCustomer).sort(([, a], [, b]) => {
          if (b.outstanding !== a.outstanding) return b.outstanding - a.outstanding;
          return b.latestDate.localeCompare(a.latestDate);
        });
        const cols = 9 + (canAdmin ? 1 : 0);

        return (
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
            <div className="p-5 border-b border-border flex items-center gap-2">
              <Drumstick className="w-5 h-5 text-primary" />
              <h3 className="font-display font-bold text-base">Bird Sales History</h3>
              <span className="text-xs text-muted-foreground ml-1">— {groups.length} customer{groups.length !== 1 ? "s" : ""}</span>
              <span className="ml-auto text-xs bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full">
                {sorted.length} sale{sorted.length !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="overflow-x-auto">
              <ListBox id="report-10" label="bird sales"><table className="w-full text-sm min-w-[750px]">
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    {["Date", "Receipt #", "Birds", "Price/Bird", "Total", "Paid", "Balance", "Status", ...(canAdmin ? [""] : [])].map((h) => (
                      <th key={h} className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map(([customerName, g]) => {
                    const isOpen = expanded.has(customerName);
                    const hasDebt = g.outstanding > 0;
                    return (
                      <React.Fragment key={customerName}>
                        {/* ── Customer header row ── */}
                        <tr
                          onClick={() => toggleCustomer(customerName)}
                          className={`cursor-pointer select-none border-t-2 ${hasDebt ? "border-amber-200 bg-amber-50/60 hover:bg-amber-100/60" : "border-border bg-muted/30 hover:bg-muted/50"} transition-colors`}
                        >
                          <td className="px-3 py-2.5" colSpan={cols}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-muted-foreground flex-shrink-0">
                                {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                              </span>
                              <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                              <span className="font-bold text-sm text-foreground">{customerName}</span>
                              <span className="text-xs text-muted-foreground">
                                {g.sales.length} receipt{g.sales.length !== 1 ? "s" : ""} · {fmt(g.birds)} bird{g.birds !== 1 ? "s" : ""}
                              </span>
                              <span className="ml-auto flex items-center gap-3 flex-shrink-0 text-xs tabular-nums">
                                <span className="text-muted-foreground">Invoice: <span className="font-semibold text-foreground">{ugx(g.total)}</span></span>
                                <span className="text-green-700">Paid: <span className="font-semibold">{ugx(g.collected)}</span></span>
                                {hasDebt && <span className="text-red-600 font-bold bg-red-50 px-2 py-0.5 rounded-full border border-red-200">Owes {ugx(g.outstanding)}</span>}
                              </span>
                            </div>
                          </td>
                        </tr>

                        {/* ── Individual receipts ── */}
                        {isOpen && g.sales.map((sale: any) => {
                          const bal = sale.creditApplied ? 0 : Math.max(0, (sale.totalUgx ?? 0) - (sale.amountPaidUgx ?? 0) - Number((sale as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0));
                          return (
                            <tr key={sale.id} className={`border-t border-border/50 hover:bg-muted/20 transition-colors ${sale.creditApplied ? "bg-teal-50/20" : sale.paymentStatus === "credit" ? "bg-red-50/20" : sale.paymentStatus === "partial" ? "bg-amber-50/10" : sale.paymentStatus === "overpaid" ? "bg-blue-50/20" : ""}`}>
                              <td className="pl-9 pr-3 py-2.5 font-medium whitespace-nowrap text-sm">{format(parseISO(sale.date), "MMM d, yyyy")}</td>
                              <td className="px-3 py-2.5 text-muted-foreground font-mono text-xs">{sale.receiptNumber}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right">{fmt(sale.birdsSold)}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right">{ugx(sale.pricePerBirdUgx)}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right font-bold">{ugx(sale.totalUgx)}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right text-green-700 font-medium">{ugx(sale.creditApplied ? sale.totalUgx : (sale.amountPaidUgx ?? sale.totalUgx))}</td>
                              <td className="px-3 py-2.5 tabular-nums text-right font-bold text-red-700">{bal > 0 ? ugx(bal) : "—"}</td>
                              <td className="px-3 py-2.5">{payBadge(sale)}</td>
                              {canAdmin && (
                                <td className="px-3 py-2.5 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {(sale.paymentStatus === "credit" || sale.paymentStatus === "partial") && !sale.creditApplied && (
                                      <button
                                        onClick={() => setPayingSale(sale)}
                                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
                                        title="Record Payment"
                                      >
                                        <Banknote className="w-3.5 h-3.5" /> Pay
                                      </button>
                                    )}
                                    <button onClick={() => deleteSale(sale.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded-lg hover:bg-destructive/10" title="Delete">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/30 font-bold border-t-2 border-border">
                    <td className="px-3 py-3" colSpan={2}>Farm Total</td>
                    <td className="px-3 py-3 text-right tabular-nums">{fmt(totalBirds)}</td>
                    <td className="px-3 py-3" />
                    <td className="px-3 py-3 text-right font-bold">{ugx(totalRevenue)}</td>
                    <td className="px-3 py-3 text-right text-green-700">{ugx(totalCollected)}</td>
                    <td className="px-3 py-3 text-right text-red-700">{totalOutstanding > 0 ? ugx(totalOutstanding) : "—"}</td>
                    <td className="px-3 py-3" />{canAdmin && <td />}
                  </tr>
                </tfoot>
              </table></ListBox>
            </div>
          </div>
        );
      })()}

      {payingSale && (
        <PayModal
          sale={payingSale}
          onClose={() => setPayingSale(null)}
          isPending={payMutation.isPending}
          onSubmit={async (status, amount) => {
            await payMutation.mutateAsync({ id: payingSale.id, paymentStatus: status as any, amountPaidUgx: amount });
            qc.invalidateQueries({ queryKey: ["/api/bird-sales"] });
            setPayingSale(null);
          }}
        />
      )}
    </div>
  );
}
