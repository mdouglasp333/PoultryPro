import { useEffect, useState } from "react";
import { Link } from "wouter";
import { customFetch } from "@workspace/api-client-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, ReferenceLine, Legend,
} from "recharts";
import {
  Flame, Scale, Wheat, Skull, TrendingUp, CircleDollarSign,
  ClipboardList, ArrowRight, Target, Calendar,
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
    customFetch("/api/broiler-summary")
      .then(r => r.json())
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
        <Flame className="w-12 h-12 mx-auto mb-3 text-orange-300" />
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

  return (
    <div>
      {/* ── Header ── */}
      <div className="mb-8 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 text-xs font-bold uppercase tracking-wide">
              <Flame className="w-3.5 h-3.5" />
              Broiler Flock
            </div>
            <span className="text-xs text-muted-foreground">Day {data.flockAgeDays}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Farm Overview</h1>
          <p className="text-muted-foreground mt-1">
            {data.flockName} · Started {new Date(data.startDate).toLocaleDateString()}
          </p>
        </div>

        <Link href="/broiler">
          <button className="flex items-center gap-2 px-5 py-2.5 bg-orange-500 text-white rounded-xl font-semibold text-sm shadow-sm hover:bg-orange-600 hover:-translate-y-0.5 hover:shadow-md transition-all">
            <ClipboardList className="w-4 h-4" />
            Enter Today's Record
            <ArrowRight className="w-4 h-4" />
          </button>
        </Link>
      </div>

      {/* ── No records yet ── */}
      {!hasRecords && (
        <div className="mb-8 flex items-start gap-4 px-5 py-4 rounded-2xl bg-orange-50 border border-orange-200">
          <Flame className="w-5 h-5 text-orange-400 flex-shrink-0 mt-0.5" />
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
          icon={Flame}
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
        <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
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
    </div>
  );
}
