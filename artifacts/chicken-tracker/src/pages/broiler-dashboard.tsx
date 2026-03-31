import { useEffect, useState, useCallback } from "react";
import { customFetch } from "@workspace/api-client-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar,
} from "recharts";
import {
  Scale, Wheat, Skull, TrendingUp, CircleDollarSign,
  Target, Syringe, CheckCircle2, Drumstick, AlertTriangle, Clock, X,
  LayoutDashboard, Calendar,
} from "lucide-react";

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
  const [data, setData] = useState<BroilerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [vaccinations, setVaccinations] = useState<VaccinationEntry[]>([]);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "feed">("overview");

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
                    <p><span className="font-semibold text-foreground">{(todayKg / (birds / 1000)).toFixed(1)}</span> bags of 1 000 kg (approx)</p>
                    <p className="text-xs">Standard: Ugachick Broiler 2023</p>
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
                  <p className="text-xs text-muted-foreground mt-0.5">Based on {birds.toLocaleString()} live birds · Ugachick standard</p>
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

      {/* ── Vaccination Schedule (live, interactive) ── */}
      {(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const overdue = vaccinations.filter(v => !v.done && new Date(v.dueDate) < today);
        const dueSoon = vaccinations.filter(v => {
          if (v.done) return false;
          const d = new Date(v.dueDate);
          const diff = (d.getTime() - today.getTime()) / 86400000;
          return diff >= 0 && diff <= 3;
        });

        return (
          <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Syringe className="w-4 h-4 text-blue-500" />
                <div>
                  <h2 className="font-display font-bold text-foreground">Vaccination Schedule</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">Tap the checkbox to mark each vaccination as done or pending</p>
                </div>
              </div>
              <div className="text-xs text-muted-foreground">
                {vaccinations.filter(v => v.done).length}/{vaccinations.length} done
              </div>
            </div>

            {/* Reminder banners */}
            {overdue.length > 0 && (
              <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 mb-4">
                <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-red-700">
                    {overdue.length} vaccination{overdue.length > 1 ? "s" : ""} overdue!
                  </p>
                  <p className="text-xs text-red-600 mt-0.5">
                    {overdue.map(v => v.vaccine.split("(")[0].trim()).join(" · ")}
                  </p>
                </div>
              </div>
            )}
            {dueSoon.length > 0 && overdue.length === 0 && (
              <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 mb-4">
                <Clock className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <p className="text-sm font-semibold text-amber-700">
                  Upcoming: {dueSoon.map(v => `${v.ageLabel} — ${v.vaccine.split("(")[0].trim()}`).join("; ")}
                </p>
              </div>
            )}

            {vaccinations.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Loading vaccination schedule…</p>
            ) : (
              <div className="space-y-2">
                {vaccinations.map((v) => {
                  const dueD = new Date(v.dueDate);
                  const diffDays = Math.round((dueD.getTime() - today.getTime()) / 86400000);
                  const isOverdue = !v.done && dueD < today;
                  const isDueSoon = !v.done && diffDays >= 0 && diffDays <= 3;
                  const isToggling = togglingId === v.id;

                  return (
                    <div
                      key={v.id}
                      className={`flex items-start gap-3 p-3 rounded-xl border transition-colors ${
                        v.done
                          ? "bg-emerald-50/60 border-emerald-100"
                          : isOverdue
                            ? "bg-red-50 border-red-200"
                            : isDueSoon
                              ? "bg-amber-50 border-amber-200"
                              : "bg-card border-border/50"
                      }`}
                    >
                      {/* Toggle button */}
                      <button
                        onClick={() => toggleVaccination(v)}
                        disabled={isToggling}
                        className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border-2 transition-all ${
                          v.done
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : isOverdue
                              ? "border-red-400 hover:border-red-500"
                              : "border-border hover:border-blue-400"
                        } ${isToggling ? "opacity-50" : ""}`}
                        title={v.done ? "Mark as pending" : "Mark as done"}
                      >
                        {v.done && <CheckCircle2 className="w-3 h-3" />}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-0.5">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            isOverdue ? "bg-red-100 text-red-700" :
                            isDueSoon ? "bg-amber-100 text-amber-700" :
                            v.done ? "bg-emerald-100 text-emerald-700" :
                            "bg-muted text-muted-foreground"
                          }`}>
                            {v.ageLabel}
                          </span>
                          {isOverdue && <span className="text-xs font-bold text-red-600 flex items-center gap-1"><X className="w-3 h-3" />Overdue by {Math.abs(diffDays)}d</span>}
                          {isDueSoon && !isOverdue && <span className="text-xs font-bold text-amber-600 flex items-center gap-1"><Clock className="w-3 h-3" />{diffDays === 0 ? "Due today!" : `Due in ${diffDays}d`}</span>}
                          {v.done && <span className="text-xs text-emerald-600 font-semibold">✓ Done</span>}
                        </div>
                        <p className={`text-sm font-semibold leading-tight ${v.done ? "text-emerald-800 line-through opacity-70" : "text-foreground"}`}>
                          {v.vaccine}
                        </p>
                        <div className="flex flex-wrap gap-3 mt-1 text-xs text-muted-foreground">
                          <span>📅 {new Date(v.dueDate).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" })}</span>
                          <span>💉 {v.method}</span>
                        </div>
                        {v.notes && (
                          <p className="text-xs text-muted-foreground mt-1 italic leading-snug">{v.notes}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      </>} {/* end overview tab */}
    </div>
  );
}
