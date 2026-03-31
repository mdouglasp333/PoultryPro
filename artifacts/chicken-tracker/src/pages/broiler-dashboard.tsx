import { useEffect, useState } from "react";
import { customFetch } from "@workspace/api-client-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar,
} from "recharts";
import {
  Scale, Wheat, Skull, TrendingUp, CircleDollarSign,
  Target, Syringe, CheckCircle2, Drumstick,
} from "lucide-react";

import { format, parseISO } from "date-fns";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
const KG = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(2)} kg` : `${Math.round(v)} g`;

interface BroilerSummary {
  birdsStart: number;
  birdsAlive: number;
  totalDeaths: number;
  mortalityRate: number;
  totalFeedKg: number;
  totalFeedCostUgx: number;
  latestWeightG: number;
  targetWeightG: number;
  weightProgress: number;
  fcr: number;
  pricePerKgUgx: number;
  estimatedRevenueUgx: number;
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

const UGACHICK_VACCINES = [
  { day: 1,  vaccine: "Marek's Disease (HVT)",           disease: "Marek's Disease",          route: "SC injection (hatchery)" },
  { day: 7,  vaccine: "ND + IB (LaSota + H120)",         disease: "Newcastle + Inf. Bronchitis", route: "Eye drop" },
  { day: 10, vaccine: "Gumboro (IBD) — S706",            disease: "Infectious Bursal Disease", route: "Drinking water" },
  { day: 14, vaccine: "ND + IB Booster",                 disease: "Newcastle + Inf. Bronchitis", route: "Drinking water" },
  { day: 18, vaccine: "Gumboro Booster",                 disease: "Infectious Bursal Disease", route: "Drinking water" },
  { day: 28, vaccine: "Newcastle Clone 30",              disease: "Newcastle Disease",          route: "Eye drop / drinking water" },
  { day: 35, vaccine: "ND LaSota Final Boost",           disease: "Newcastle Disease",          route: "Drinking water" },
];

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

  useEffect(() => {
    setLoading(true);
    customFetch<BroilerSummary>("/api/broiler-summary")
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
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
          label="Est. Harvest Revenue"
          value={hasRecords ? UGX(data.estimatedRevenueUgx) : "—"}
          sub={hasRecords ? `At ${UGX(data.pricePerKgUgx)}/kg live weight` : `Price: ${UGX(data.pricePerKgUgx)}/kg`}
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

      {/* ── Ugachick Vaccination Schedule ── */}
      <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Syringe className="w-4 h-4 text-blue-500" />
          <div>
            <h2 className="font-display font-bold text-foreground">Vaccination Schedule</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Ugachick Broiler Program 2023 — recommended protocol</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Day</th>
                <th className="text-left py-2 pr-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Vaccine</th>
                <th className="text-left py-2 pr-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide hidden sm:table-cell">Targets</th>
                <th className="text-left py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Route</th>
                <th className="py-2 pl-4"></th>
              </tr>
            </thead>
            <tbody>
              {UGACHICK_VACCINES.map((v) => {
                const isDone = data.flockAgeDays > v.day;
                const isDue = Math.abs(data.flockAgeDays - v.day) <= 1;
                return (
                  <tr
                    key={v.day}
                    className={`border-b border-border/50 last:border-0 ${isDue ? "bg-blue-50" : ""}`}
                  >
                    <td className="py-2.5 pr-4">
                      <span className={`font-bold ${isDue ? "text-blue-600" : "text-foreground"}`}>Day {v.day}</span>
                      {isDue && (
                        <span className="ml-2 text-xs bg-blue-500 text-white px-1.5 py-0.5 rounded-full">due</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-foreground">{v.vaccine}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground hidden sm:table-cell">{v.disease}</td>
                    <td className="py-2.5 text-muted-foreground text-xs">{v.route}</td>
                    <td className="py-2.5 pl-4">
                      {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-500 ml-auto" />}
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
    </div>
  );
}
