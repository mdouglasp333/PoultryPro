import { useEffect, useState, useCallback } from "react";
import { customFetch } from "@workspace/api-client-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, LabelList,
} from "recharts";
import {
  Scale, Wheat, Skull, TrendingUp, CircleDollarSign,
  Target, Syringe, CheckCircle2, Circle, Drumstick, AlertTriangle, Clock, BellOff,
  LayoutDashboard, Calendar, Tag,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

import { format, parseISO, addDays } from "date-fns";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
const KG  = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(2)} kg` : `${Math.round(v)} g`;

// Ugachick standard daily feed intake (g per bird per day, days 1-42)
const BROILER_DAILY_INTAKE = [
  { day:  1, g:  10 }, { day:  2, g:  12 }, { day:  3, g:  15 }, { day:  4, g:  18 }, { day:  5, g:  20 },
  { day:  6, g:  23 }, { day:  7, g:  25 }, { day:  8, g:  28 }, { day:  9, g:  32 }, { day: 10, g:  35 },
  { day: 11, g:  38 }, { day: 12, g:  40 }, { day: 13, g:  42 }, { day: 14, g:  45 },
  { day: 15, g:  50 }, { day: 16, g:  58 }, { day: 17, g:  65 }, { day: 18, g:  72 }, { day: 19, g:  79 },
  { day: 20, g:  85 }, { day: 21, g:  90 }, { day: 22, g:  95 }, { day: 23, g: 100 }, { day: 24, g: 105 },
  { day: 25, g: 108 }, { day: 26, g: 110 }, { day: 27, g: 112 }, { day: 28, g: 115 },
  { day: 29, g: 120 }, { day: 30, g: 125 }, { day: 31, g: 130 }, { day: 32, g: 133 }, { day: 33, g: 136 },
  { day: 34, g: 139 }, { day: 35, g: 141 }, { day: 36, g: 145 }, { day: 37, g: 148 }, { day: 38, g: 150 },
  { day: 39, g: 152 }, { day: 40, g: 154 }, { day: 41, g: 156 }, { day: 42, g: 158 },
];

function phaseLabel(day: number) {
  if (day <= 14) return { label: "Starter",  color: "#f59e0b", bg: "#fef3c7" };
  if (day <= 28) return { label: "Grower",   color: "#10b981", bg: "#d1fae5" };
  return             { label: "Finisher", color: "#ef4444", bg: "#fee2e2" };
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
  latestWeightG: number;
  targetWeightG: number;
  weightProgress: number;
  fcr: number;
  pricePerKgUgx: number;
  profitMarginPct: number;
  costPerKgUgx: number;
  suggestedPricePerKgUgx: number;
  marketVsSuggestedDiff: number;
  estimatedRevenueUgx: number;
  totalActualRevenueUgx: number;
  hasSales: boolean;
  netProfitUgx: number;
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
}

const UGACHICK_WEIGHTS = [
  { week: 1, day: 7,  targetG: 175 },
  { week: 2, day: 14, targetG: 450 },
  { week: 3, day: 21, targetG: 870 },
  { week: 4, day: 28, targetG: 1340 },
  { week: 5, day: 35, targetG: 1840 },
  { week: 6, day: 42, targetG: 2320 },
  { week: 7, day: 49, targetG: 2750 },
  { week: 8, day: 56, targetG: 3150 },
];

interface VaccinationEntry {
  id: number;
  dayOffset: number;
  ageLabel: string;
  vaccine: string;
  method: string;
  done: boolean;
  notes: string | null;
  dueDate: string;
}

function KPICard({
  label, value, sub, icon: Icon, accent = false, warning = false,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  accent?: boolean;
  warning?: boolean;
}) {
  return (
    <div className={`bg-card rounded-2xl border p-4 flex flex-col gap-3 shadow-sm ${
      accent ? "border-orange-200 bg-orange-50/50" : "border-border"
    }`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</span>
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
          accent ? "bg-orange-100" : "bg-primary/10"
        }`}>
          <Icon className={`w-4 h-4 ${accent ? "text-orange-500" : "text-primary"}`} />
        </div>
      </div>
      <div>
        <p className={`text-2xl font-display font-bold ${warning ? "text-red-600" : "text-foreground"}`}>{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

const CustomWeightTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-xl shadow-lg p-3 text-sm">
      <p className="font-semibold text-foreground mb-2">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: p.color }} />
          {p.name}: <strong>{p.value != null ? `${Math.round(p.value)} g` : "—"}</strong>
        </p>
      ))}
    </div>
  );
};

const CustomFeedTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-xl shadow-lg p-3 text-sm">
      <p className="font-semibold text-foreground mb-2">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: <strong>{p.value != null ? `${p.value.toFixed(2)} kg` : "—"}</strong>
        </p>
      ))}
    </div>
  );
};

export default function BroilerDashboard() {
  const { user } = useAuth();
  const isUser = user?.role === "user";
  const [data, setData] = useState<BroilerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [vaccinations, setVaccinations] = useState<VaccinationEntry[]>([]);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "feed">("overview");
  const [selectedFormula, setSelectedFormula] = useState<"ugachick" | "koudijs" | "hendrix">(
    () => (localStorage.getItem("broiler_selected_formula") as "ugachick" | "koudijs" | "hendrix") ?? "ugachick"
  );

  const changeFormula = (f: "ugachick" | "koudijs" | "hendrix") => {
    setSelectedFormula(f);
    localStorage.setItem("broiler_selected_formula", f);
  };

  const formulaLabel = (f: string) =>
    f === "ugachick" ? "Ugachick" : f === "koudijs" ? "Koudijs" : "Hendrix";

  useEffect(() => {
    setLoading(true);
    Promise.all([
      customFetch<BroilerSummary>("/api/broiler-summary"),
      customFetch<VaccinationEntry[]>("/api/vaccination-schedule"),
    ])
      .then(([summary, vacc]) => {
        setData(summary);
        setVaccinations(Array.isArray(vacc) ? vacc : []);
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const toggleVaccination = useCallback(async (entry: VaccinationEntry) => {
    setTogglingId(entry.id);
    try {
      const updated = await customFetch<VaccinationEntry>("/api/vaccination-schedule", {
        method: "PUT",
        body: JSON.stringify({ id: entry.id, done: !entry.done }),
      });
      setVaccinations(prev => prev.map(v => v.id === entry.id ? { ...v, done: updated.done } : v));
    } catch {
      // silent fail — UI stays consistent
    } finally {
      setTogglingId(null);
    }
  }, []);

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
        <p className="text-muted-foreground">Could not load broiler summary.</p>
      </div>
    );
  }

  const hasRecords = data.recordCount > 0;

  const chartData = data.weightHistory.map(r => ({
    date: format(parseISO(r.date), "d MMM"),
    "Live Weight (g)": r.weightG ?? null,
    "Target (g)": data.targetWeightG,
    "Feed (kg)": r.feedKg,
  }));

  const currentWeek = Math.ceil(data.flockAgeDays / 7);

  return (
    <div>
      {/* ── Header ── */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 text-xs font-bold uppercase tracking-wide">
            <Drumstick className="w-3.5 h-3.5" />
            Broiler Flock
          </div>
          <span className="text-xs text-muted-foreground">Day {data.flockAgeDays}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Farm Overview</h1>
        <p className="text-muted-foreground mt-1">
          {data.flockName} · Started {new Date(data.startDate).toLocaleDateString()}
        </p>
      </div>

      {/* ── Tab strip ── */}
      <div className="flex gap-1 p-1 bg-muted rounded-xl mb-6 w-fit">
        {([
          { key: "overview", label: "Overview",   Icon: LayoutDashboard },
          { key: "feed",     label: "Daily Feed",  Icon: Wheat           },
        ] as const).map(({ key, label, Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
              activeTab === key
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
           DAILY FEED TAB
         ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "feed" && (() => {
        const day = data.flockAgeDays;
        const birds = data.birdsAlive;
        const todayEntry = BROILER_DAILY_INTAKE.find(d => d.day === day);
        const todayG  = todayEntry?.g ?? 0;
        const todayKg = (todayG / 1000) * birds;
        const startDate = new Date(data.startDate);

        // Next 7 days (including today)
        const upcoming = Array.from({ length: 7 }, (_, i) => {
          const cycleDay = day + i;
          const entry = BROILER_DAILY_INTAKE.find(d => d.day === cycleDay);
          const g = entry?.g ?? (cycleDay > 42 ? 158 : 0);
          const dateStr = format(addDays(startDate, cycleDay - 1), "d MMM");
          const ph = phaseLabel(cycleDay);
          return { cycleDay, dateStr, g, kg: (g / 1000) * birds, ph };
        });

        // Remaining kg per phase (today onwards)
        const phases = [
          { key: "Starter",  start: 1,  end: 14, color: "#f59e0b", bg: "#fef3c7" },
          { key: "Grower",   start: 15, end: 28, color: "#10b981", bg: "#d1fae5" },
          { key: "Finisher", start: 29, end: 42, color: "#ef4444", bg: "#fee2e2" },
        ].map(ph => {
          const remainStart = Math.max(ph.start, day);
          const remainEnd   = ph.end;
          const daysLeft    = Math.max(0, remainEnd - remainStart + 1);
          const totalKgLeft = BROILER_DAILY_INTAKE
            .filter(d => d.day >= remainStart && d.day <= remainEnd)
            .reduce((s, d) => s + (d.g / 1000) * birds, 0);
          const isDone = day > ph.end;
          const isActive = day >= ph.start && day <= ph.end;
          return { ...ph, daysLeft, totalKgLeft, isDone, isActive };
        });

        return (
          <div className="space-y-6">
            {/* Formula selector */}
            <div className="bg-card rounded-2xl border border-border shadow-sm p-4 flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-muted-foreground">Feed Formula:</span>
              <div className="flex rounded-xl overflow-hidden border border-border">
                {(["ugachick", "koudijs", "hendrix"] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => changeFormula(f)}
                    className={`px-4 py-1.5 text-xs font-bold capitalize transition-colors ${
                      selectedFormula === f
                        ? "bg-orange-500 text-white"
                        : "bg-card text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {formulaLabel(f)}
                  </button>
                ))}
              </div>
              <span className="text-xs text-muted-foreground">
                Selection also applies in Feed Formulation page
              </span>
            </div>

            {/* Today's feed card */}
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Wheat className="w-5 h-5 text-orange-500" />
                <span className="font-semibold text-orange-800">Today's Feed Requirement — Day {day}</span>
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded-full ml-1"
                  style={{ background: phaseLabel(day).bg, color: phaseLabel(day).color }}
                >
                  {phaseLabel(day).label}
                </span>
              </div>
              {todayG === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {day > 42 ? "Cycle beyond day 42 — use finisher ration (~158 g/bird/day)." : "No intake schedule available for this day."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-6 items-end">
                  <div>
                    <p className="text-4xl font-display font-bold text-orange-700">{todayKg.toFixed(1)} kg</p>
                    <p className="text-xs text-muted-foreground mt-1">total for {birds.toLocaleString()} live birds</p>
                  </div>
                  <div className="text-sm space-y-0.5 text-muted-foreground">
                    <p><span className="font-semibold text-foreground">{todayG} g</span> / bird today</p>
                    <p><span className="font-semibold text-foreground">{(todayKg / 50).toFixed(1)}</span> bags of 50 kg (approx)</p>
                    <p className="text-xs">Standard: {formulaLabel(selectedFormula)} Broiler</p>
                  </div>
                </div>
              )}
            </div>

            {/* Phase remaining summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {phases.map(ph => (
                <div
                  key={ph.key}
                  className={`rounded-2xl border p-4 shadow-sm ${ph.isActive ? "ring-2" : ""}`}
                  style={{
                    background: ph.bg,
                    borderColor: ph.isDone ? "#e5e7eb" : ph.color + "44",
                    ringColor: ph.color,
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full text-white" style={{ background: ph.color }}>
                      {ph.key}
                    </span>
                    {ph.isDone && <span className="text-xs text-emerald-600 font-bold">✓ Done</span>}
                    {ph.isActive && <span className="text-xs font-bold text-orange-600">◉ Active</span>}
                  </div>
                  <p className="text-xs text-muted-foreground mb-1">
                    Day {ph.start}–{ph.end}
                    {ph.isDone ? " · completed" : ` · ${ph.daysLeft} day${ph.daysLeft !== 1 ? "s" : ""} left`}
                  </p>
                  <p className="text-xl font-display font-bold text-foreground">
                    {ph.isDone ? "—" : `${Math.round(ph.totalKgLeft).toLocaleString()} kg`}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {ph.isDone ? "Phase complete" : `remaining for ${birds.toLocaleString()} birds`}
                  </p>
                </div>
              ))}
            </div>

            {/* 7-day schedule table */}
            <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center gap-2">
                <Calendar className="w-4 h-4 text-orange-500" />
                <div>
                  <h3 className="font-display font-bold text-foreground">7-Day Feed Schedule</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Based on {birds.toLocaleString()} live birds · {formulaLabel(selectedFormula)} standard</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Date</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Day</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Phase</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">g / bird</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Total kg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcoming.map((row, i) => (
                      <tr
                        key={row.cycleDay}
                        className={`border-b border-border/50 last:border-0 ${i === 0 ? "bg-orange-50" : ""}`}
                      >
                        <td className="px-4 py-2.5 text-muted-foreground">{row.dateStr}</td>
                        <td className="px-4 py-2.5 font-semibold text-foreground">
                          Day {row.cycleDay}
                          {i === 0 && <span className="ml-1.5 text-xs bg-orange-500 text-white px-1.5 py-0.5 rounded-full">today</span>}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className="text-xs font-semibold px-2 py-0.5 rounded-full"
                            style={{ background: row.ph.bg, color: row.ph.color }}
                          >
                            {row.ph.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium">{row.g} g</td>
                        <td className="px-4 py-2.5 text-right font-bold text-orange-700">{row.kg.toFixed(1)} kg</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="text-xs text-muted-foreground/60 italic text-center">
              Source: Ugachick Poultry Breeders Ltd — Broiler Production Guide 2023
            </p>
          </div>
        );
      })()}

      {/* ══════════════════════════════════════════════════════════════════════
           OVERVIEW TAB (existing content, wrapped in conditional)
         ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "overview" && <>

      {/* ── No records yet ── */}
      {!hasRecords && (
        <div className="mb-8 flex items-start gap-4 px-5 py-4 rounded-2xl bg-orange-50 border border-orange-200">
          <Drumstick className="w-5 h-5 text-orange-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-orange-800 text-sm">No daily records yet</p>
            <p className="text-xs text-orange-600 mt-0.5">
              Start entering daily weight, feed, and mortality data to see live metrics and charts here.
            </p>
          </div>
        </div>
      )}

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <KPICard
          label="Birds Alive"
          value={data.birdsAlive.toLocaleString()}
          sub={`of ${data.birdsStart.toLocaleString()} placed`}
          icon={Drumstick}
          accent
        />
        <KPICard
          label="Avg Live Weight"
          value={hasRecords ? KG(data.latestWeightG) : "—"}
          sub={hasRecords ? `Target: ${KG(data.targetWeightG)} · ${data.weightProgress}% progress` : `Target: ${KG(data.targetWeightG)}`}
          icon={Scale}
        />
        <KPICard
          label="FCR"
          value={hasRecords && data.fcr > 0 ? data.fcr.toFixed(2) : "—"}
          sub={hasRecords ? (data.fcr < 2 ? "Excellent" : data.fcr < 2.5 ? "Good" : "Needs attention") : "Feed conversion ratio"}
          icon={TrendingUp}
          warning={data.fcr >= 2.5}
        />
        <KPICard
          label="Total Feed Used"
          value={hasRecords ? `${data.totalFeedKg.toFixed(1)} kg` : "—"}
          sub={hasRecords ? `Cost: ${UGX(data.totalFeedCostUgx)}` : "No records yet"}
          icon={Wheat}
        />
        <KPICard
          label={data.hasSales ? "Actual Revenue" : "Est. Harvest Revenue"}
          value={data.hasSales ? UGX(data.totalActualRevenueUgx) : hasRecords ? UGX(data.estimatedRevenueUgx) : "—"}
          sub={data.hasSales ? `Actual sales · Net: ${UGX(data.netProfitUgx)}` : hasRecords ? `Estimated at ${UGX(data.pricePerKgUgx)}/kg` : `Price: ${UGX(data.pricePerKgUgx)}/kg`}
          icon={CircleDollarSign}
          accent={hasRecords}
        />
        <KPICard
          label="Mortality"
          value={hasRecords ? `${data.totalDeaths} birds` : "—"}
          sub={hasRecords ? `${data.mortalityRate.toFixed(1)}% mortality rate` : "No deaths recorded"}
          icon={Skull}
          warning={data.mortalityRate > 5}
        />
      </div>

      {/* ── Estimated / Actual Revenue Banner ── */}
      {hasRecords && (
        <div className={`rounded-2xl border p-5 mb-6 shadow-sm ${
          data.hasSales
            ? "bg-emerald-50 border-emerald-200"
            : "bg-gradient-to-r from-orange-50 to-amber-50 border-orange-200"
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${data.hasSales ? "bg-emerald-100" : "bg-orange-100"}`}>
                <CircleDollarSign className={`w-6 h-6 ${data.hasSales ? "text-emerald-600" : "text-orange-600"}`} />
              </div>
              <div>
                <p className={`text-xs font-semibold uppercase tracking-wide ${data.hasSales ? "text-emerald-700" : "text-orange-700"}`}>
                  {data.hasSales ? "Actual Harvest Revenue" : "Projected Harvest Revenue"}
                </p>
                <p className={`text-3xl font-display font-bold ${data.hasSales ? "text-emerald-800" : "text-orange-800"}`}>
                  {UGX(data.hasSales ? data.totalActualRevenueUgx : data.estimatedRevenueUgx)}
                </p>
              </div>
            </div>

            {/* Breakdown pills */}
            {!data.hasSales && (
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-3 py-1.5 rounded-full bg-white border border-orange-200 text-orange-800 font-semibold shadow-sm">
                  {data.birdsAlive.toLocaleString()} birds alive
                </span>
                <span className="px-3 py-1.5 rounded-full bg-white border border-orange-200 text-orange-800 font-semibold shadow-sm">
                  × {(data.targetWeightG / 1000).toFixed(2)} kg target
                </span>
                <span className="px-3 py-1.5 rounded-full bg-white border border-orange-200 text-orange-800 font-semibold shadow-sm">
                  × {UGX(data.pricePerKgUgx)}/kg
                </span>
              </div>
            )}
          </div>

          {/* Net P/L hint */}
          {hasRecords && (
            <div className={`mt-3 pt-3 border-t flex flex-wrap items-center gap-x-6 gap-y-1 text-xs ${
              data.hasSales ? "border-emerald-200/60 text-emerald-800" : "border-orange-200/60 text-orange-700"
            }`}>
              <span>
                <span className="font-semibold">Total Costs: </span>{UGX(data.totalCostUgx)}
              </span>
              <span>
                <span className="font-semibold">Net P/L: </span>
                <span className={data.netProfitUgx >= 0 ? "text-emerald-700 font-bold" : "text-red-600 font-bold"}>
                  {UGX(data.netProfitUgx)}
                </span>
              </span>
              {!data.hasSales && (
                <span className="text-orange-500 italic">
                  Projection assumes all {data.birdsAlive.toLocaleString()} birds reach {(data.targetWeightG / 1000).toFixed(2)} kg
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Pricing Strategy card (admin/manager only) ── */}
      {!isUser && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="bg-gradient-to-br from-zinc-900 to-slate-900 rounded-2xl p-6 text-white shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-white/70 font-medium uppercase tracking-wider text-sm flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-orange-400" /> Pricing Strategy
              </h3>
              <span className="text-white/50 text-[10px] bg-white/10 px-2 py-0.5 rounded-full font-medium">Per kg Live Weight</span>
            </div>

            {/* Suggested sell price */}
            <div>
              <p className="text-white/70 text-xs mb-1">
                Sell at minimum — {Math.round((data.profitMarginPct ?? 0.3) * 100)}% margin included
              </p>
              <p className="text-4xl font-display font-bold leading-none">
                {hasRecords ? UGX(data.suggestedPricePerKgUgx) : "—"}
              </p>
              <p className="text-white/60 text-xs mt-1">per kg live weight</p>
            </div>

            <div className="border-t border-white/20 pt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-white/70 text-xs">Break-even / kg</p>
                <p className="font-bold">{hasRecords ? UGX(data.costPerKgUgx) : "—"}</p>
                <p className="text-white/50 text-[10px]">minimum to not lose money</p>
              </div>
              <div>
                <p className="text-white/70 text-xs">Total Cost / kg</p>
                <p className="font-bold">{hasRecords ? UGX(data.costPerKgUgx) : "—"}</p>
                <p className="text-white/50 text-[10px]">feed + all recorded expenses</p>
              </div>
            </div>

            {/* Market price comparison */}
            <div className="bg-white/10 rounded-xl p-3 border border-white/20">
              <div className="flex justify-between items-center">
                <p className="text-white/80 text-xs font-medium uppercase tracking-wide">Your Price / kg</p>
                <p className="font-bold">{UGX(data.pricePerKgUgx)}</p>
              </div>
              {hasRecords && (
                <div className="flex items-center gap-1.5 mt-2">
                  {data.marketVsSuggestedDiff > 0 ? (
                    <>
                      <span className="text-green-300 font-bold">↑</span>
                      <span className="text-green-200 text-xs font-semibold">
                        {UGX(data.marketVsSuggestedDiff)} above minimum — healthy margin
                      </span>
                    </>
                  ) : data.marketVsSuggestedDiff < 0 ? (
                    <>
                      <span className="text-red-300 font-bold">↓</span>
                      <span className="text-red-200 text-xs font-semibold">
                        {UGX(Math.abs(data.marketVsSuggestedDiff))} below minimum — review costs
                      </span>
                    </>
                  ) : (
                    <span className="text-white/70 text-xs">Exactly at break-even</span>
                  )}
                </div>
              )}
              {!hasRecords && (
                <p className="text-white/50 text-xs mt-2">Add daily records to see pricing guidance</p>
              )}
            </div>
          </div>

          {/* Financial snapshot — col-span-2 */}
          <div className="bg-card rounded-2xl border border-border p-6 shadow-sm lg:col-span-2 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-foreground">Financial Snapshot</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {data.hasSales
                    ? "Actual revenue from recorded sales"
                    : `${data.birdsAlive.toLocaleString()} birds × ${(data.targetWeightG / 1000).toFixed(2)} kg target × ${UGX(data.pricePerKgUgx)}/kg`}
                </p>
              </div>
              {hasRecords && (
                <div className={`text-right`}>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Net Profit / Loss</p>
                  <p className={`text-2xl font-display font-bold ${data.netProfitUgx >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                    {UGX(data.netProfitUgx)}
                  </p>
                </div>
              )}
            </div>

            {hasRecords ? (() => {
              const revenue = data.hasSales ? data.totalActualRevenueUgx : data.estimatedRevenueUgx;
              const barData = [
                { name: "Feed Cost\n(ref.)", value: data.totalFeedCostUgx, color: "#94a3b8" },
                { name: "Expenses", value: data.totalOtherExpensesUgx, color: "#f97316" },
                { name: data.hasSales ? "Revenue" : "Est. @ Target", value: revenue, color: "#10b981" },
                { name: "Net P/L", value: data.netProfitUgx, color: data.netProfitUgx >= 0 ? "#059669" : "#ef4444" },
              ];
              const fmt = (v: number) => `${(v / 1000).toFixed(0)}K`;
              return (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={barData} margin={{ top: 20, right: 16, left: 0, bottom: 0 }} barSize={36}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      axisLine={false} tickLine={false}
                    />
                    <YAxis
                      tickFormatter={fmt}
                      tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                      axisLine={false} tickLine={false} width={40}
                    />
                    <Tooltip
                      formatter={(v: number) => [UGX(v), ""]}
                      contentStyle={{
                        background: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "0.75rem",
                        fontSize: 12,
                      }}
                      cursor={{ fill: "hsl(var(--muted))", radius: 6 }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {barData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} fillOpacity={0.85} />
                      ))}
                      <LabelList
                        dataKey="value"
                        position="top"
                        formatter={fmt}
                        style={{ fontSize: 11, fontWeight: 600, fill: "hsl(var(--foreground))" }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              );
            })() : (
              <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                Add daily records to see the financial snapshot
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Weight gain chart ── */}
      {hasRecords && chartData.some(d => d["Live Weight (g)"] != null) && (
        <div className="bg-card rounded-2xl border border-border p-6 shadow-sm mb-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display font-bold text-foreground">Weight Gain Progress</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Daily average live weight vs harvest target</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-orange-500 rounded inline-block" /> Live Weight
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-primary/40 rounded inline-block border-dashed border-t border-primary" /> Target
              </span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" unit="g" width={55} />
              <Tooltip content={<CustomWeightTooltip />} />
              <Line
                type="monotone"
                dataKey="Live Weight (g)"
                name="Live Weight (g)"
                stroke="hsl(25, 95%, 53%)"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "hsl(25, 95%, 53%)" }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="Target (g)"
                name="Target (g)"
                stroke="hsl(var(--primary))"
                strokeWidth={1.5}
                strokeDasharray="6 3"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Feed consumption chart ── */}
      {hasRecords && (
        <div className="bg-card rounded-2xl border border-border p-6 shadow-sm mb-6">
          <div className="mb-5">
            <h2 className="font-display font-bold text-foreground">Daily Feed Consumption</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Kilograms of feed consumed per day</p>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" unit=" kg" width={55} />
              <Tooltip content={<CustomFeedTooltip />} />
              <Bar dataKey="Feed (kg)" name="Feed (kg)" fill="hsl(25, 95%, 53%)" radius={[4, 4, 0, 0]} opacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Weight progress bar ── */}
      {hasRecords && data.latestWeightG > 0 && (
        <div className="bg-card rounded-2xl border border-border p-5 shadow-sm mb-6">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-orange-500" />
              <span className="font-semibold text-foreground text-sm">Harvest Weight Progress</span>
            </div>
            <span className="text-sm font-bold text-orange-600">{data.weightProgress}%</span>
          </div>
          <div className="w-full h-3 bg-orange-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-400 to-orange-500 rounded-full transition-all duration-700"
              style={{ width: `${Math.min(100, data.weightProgress)}%` }}
            />
          </div>
          <div className="flex justify-between mt-2 text-xs text-muted-foreground">
            <span>0 g</span>
            <span>Current: {KG(data.latestWeightG)}</span>
            <span>Target: {KG(data.targetWeightG)}</span>
          </div>
        </div>
      )}

      {/* ── Ugachick Expected Weight Per Week ── */}
      <div className="bg-card rounded-2xl border border-border p-6 shadow-sm mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Scale className="w-4 h-4 text-orange-500" />
          <div>
            <h2 className="font-display font-bold text-foreground">Ugachick Expected Body Weight</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Broiler Program 2023 — weekly growth targets</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Week</th>
                <th className="text-left py-2 pr-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Day</th>
                <th className="text-right py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Target Weight</th>
                <th className="text-right py-2 pl-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide hidden sm:table-cell">Weekly Gain</th>
                <th className="py-2 pl-4 hidden sm:table-cell"></th>
              </tr>
            </thead>
            <tbody>
              {UGACHICK_WEIGHTS.map((row, i) => {
                const prevWeight = i > 0 ? UGACHICK_WEIGHTS[i - 1].targetG : 40;
                const gain = row.targetG - prevWeight;
                const isCurrent = currentWeek === row.week;
                const isPast = currentWeek > row.week;
                return (
                  <tr
                    key={row.week}
                    className={`border-b border-border/50 last:border-0 ${isCurrent ? "bg-orange-50" : ""}`}
                  >
                    <td className="py-2.5 pr-4">
                      <span className={`font-semibold ${isCurrent ? "text-orange-600" : "text-foreground"}`}>
                        Week {row.week}
                      </span>
                      {isCurrent && (
                        <span className="ml-2 text-xs bg-orange-500 text-white px-1.5 py-0.5 rounded-full">current</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-muted-foreground">Day {row.day}</td>
                    <td className="py-2.5 text-right font-bold text-foreground">{row.targetG.toLocaleString()} g</td>
                    <td className="py-2.5 pl-4 text-right text-muted-foreground hidden sm:table-cell">+{gain.toLocaleString()} g</td>
                    <td className="py-2.5 pl-4 hidden sm:table-cell">
                      {isPast && <CheckCircle2 className="w-4 h-4 text-emerald-500 ml-auto" />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground/60 mt-3 italic">
          Source: Ugachick Poultry Breeders Ltd — Broiler Program 2023
        </p>
      </div>

      {/* ── Vaccination Schedule ── */}
      {(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const missed = vaccinations.filter(v => {
          if (v.done) return false;
          const d = new Date(v.dueDate); d.setHours(0, 0, 0, 0);
          return d < today;
        });
        const dueSoon = vaccinations.filter(v => {
          if (v.done) return false;
          const d = new Date(v.dueDate); d.setHours(0, 0, 0, 0);
          const diff = Math.ceil((d.getTime() - today.getTime()) / 86400000);
          return diff >= 0 && diff <= 7;
        });

        return (
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            {/* Header */}
            <div className="p-6 border-b border-border bg-muted/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Syringe className="text-primary w-5 h-5" />
                <h3 className="font-display font-bold text-lg">Vaccination Calendar</h3>
              </div>
              <span className="text-xs text-muted-foreground">
                {vaccinations.filter(v => v.done).length}/{vaccinations.length} done
              </span>
            </div>

            {/* Reminder banners */}
            {(missed.length > 0 || dueSoon.length > 0) && (
              <div className="px-6 py-4 flex flex-col gap-2">
                {missed.length > 0 && (
                  <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                    <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-red-700">
                        {missed.length} missed vaccination{missed.length > 1 ? "s" : ""}
                      </p>
                      <p className="text-xs text-red-600 mt-0.5">
                        {missed.map(v => v.vaccine).join(" · ")}
                      </p>
                    </div>
                  </div>
                )}
                {dueSoon.length > 0 && (
                  <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                    <Clock className="w-5 h-5 text-amber-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-amber-700">
                        {dueSoon.length} vaccination{dueSoon.length > 1 ? "s" : ""} due within 7 days
                      </p>
                      <p className="text-xs text-amber-600 mt-0.5">
                        {dueSoon.map(v => {
                          const d = new Date(v.dueDate); d.setHours(0, 0, 0, 0);
                          const diff = Math.ceil((d.getTime() - today.getTime()) / 86400000);
                          return `${v.vaccine} (${diff === 0 ? "today" : `in ${diff}d`})`;
                        }).join(" · ")}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/40 text-muted-foreground">
                    <th className="px-6 py-3 text-left font-medium">Age Label</th>
                    <th className="px-6 py-3 text-left font-medium">Due Date</th>
                    <th className="px-6 py-3 text-left font-medium">Vaccine</th>
                    <th className="px-6 py-3 text-left font-medium">Method</th>
                    <th className="px-6 py-3 text-center font-medium">Alert</th>
                    <th className="px-6 py-3 text-center font-medium">Done</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {vaccinations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">
                        No schedule found.
                      </td>
                    </tr>
                  ) : vaccinations.map(v => {
                    const due = new Date(v.dueDate); due.setHours(0, 0, 0, 0);
                    const daysUntil = Math.ceil((due.getTime() - today.getTime()) / 86400000);
                    const isMissed  = !v.done && daysUntil < 0;
                    const isDueSoon = !v.done && daysUntil >= 0 && daysUntil <= 7;
                    const isToggling = togglingId === v.id;
                    const rowClass = isMissed
                      ? "bg-red-50/60 hover:bg-red-50 transition-colors"
                      : isDueSoon
                      ? "bg-amber-50/60 hover:bg-amber-50 transition-colors"
                      : "hover:bg-muted/10 transition-colors";

                    return (
                      <tr key={v.id} className={rowClass}>
                        <td className="px-6 py-4 font-medium">{v.ageLabel}</td>
                        <td className="px-6 py-4">
                          {format(new Date(v.dueDate), "MMM dd, yyyy")}
                        </td>
                        <td className="px-6 py-4 max-w-xs truncate" title={v.vaccine}>{v.vaccine}</td>
                        <td className="px-6 py-4 text-muted-foreground">{v.method}</td>
                        <td className="px-6 py-4 text-center">
                          {v.done ? (
                            <span className="text-xs text-green-600 font-medium">✓ Done</span>
                          ) : isMissed ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-full">
                              <BellOff className="w-3 h-3" /> MISSED
                            </span>
                          ) : isDueSoon ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                              <Clock className="w-3 h-3" />
                              {daysUntil === 0 ? "TODAY" : `IN ${daysUntil}D`}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <button
                            onClick={() => toggleVaccination(v)}
                            disabled={isToggling}
                            title={v.done ? "Mark as pending" : "Mark as done"}
                            className={`inline-flex items-center justify-center p-1 rounded-full transition-transform ${isToggling ? "opacity-50" : "active:scale-95"}`}
                          >
                            {v.done ? (
                              <CheckCircle2 className="w-6 h-6 text-green-500" />
                            ) : (
                              <Circle className="w-6 h-6 text-muted-foreground/40 hover:text-primary" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      </>} {/* end overview tab */}
    </div>
  );
}
