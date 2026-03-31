import { 
  useGetEggProduction, 
  useUpdateEggProductionWeek,
  useGetSummary,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useQueryClient } from "@tanstack/react-query";
import { Egg, TrendingUp, TrendingDown, Target } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useFlock } from "@/lib/flock-context";
import { Redirect } from "wouter";
import {
  ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ReferenceLine,
} from "recharts";

export default function EggProductionPage() {
  const { data: production, isLoading } = useGetEggProduction();
  const { data: summary } = useGetSummary();
  const updateMutation = useUpdateEggProductionWeek();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeFlock } = useFlock();
  const isUser = user?.role === "user";

  if (isUser) return <Redirect to="/" />;
  // Egg production is not relevant for broiler flocks
  if (activeFlock?.birdType === "broiler") return <Redirect to="/" />;

  const handleUpdate = (week: number, value: string) => {
    const actualEggs = value === "" ? 0 : parseInt(value, 10);
    updateMutation.mutate(
      { data: { week, actualEggs } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/egg-production"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
        }
      }
    );
  };

  // Build chart data — only weeks with production (18+)
  const layingWeeks = production?.filter(p => p.productionPct > 0) ?? [];
  const _cwDays = Math.round((summary?.flockAgeWeeks ?? 0) * 7);
  const currentWeek = _cwDays === 0 ? 0 : Math.floor((_cwDays - 1) / 7) + 1;

  const chartData = layingWeeks.map(row => ({
    week: row.week,
    projected: Math.round(row.projectedEggs),
    actual: (row.actualEggs && row.actualEggs > 0) ? Math.round(row.actualEggs) : null,
  }));

  // Summary stats
  const weeksWithActual = layingWeeks.filter(r => r.actualEggs && r.actualEggs > 0);
  const totalActual = weeksWithActual.reduce((s, r) => s + (r.actualEggs || 0), 0);
  const totalProjectedToDate = layingWeeks
    .filter(r => r.week <= currentWeek)
    .reduce((s, r) => s + r.projectedEggs, 0);
  const performancePct = totalProjectedToDate > 0
    ? (totalActual / totalProjectedToDate) * 100
    : null;

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    const projected = payload.find((p: any) => p.dataKey === "projected");
    const actual = payload.find((p: any) => p.dataKey === "actual");
    return (
      <div className="bg-white border border-border rounded-xl shadow-lg px-4 py-3 text-sm">
        <p className="font-bold text-foreground mb-1">Week {label}</p>
        {projected && <p className="text-muted-foreground">Projected: <span className="font-semibold text-primary">{projected.value?.toLocaleString()} eggs</span></p>}
        {actual?.value != null && <p className="text-muted-foreground">Actual: <span className="font-semibold text-orange-500">{actual.value?.toLocaleString()} eggs</span></p>}
        {actual?.value != null && projected?.value != null && (
          <p className={`mt-1 font-semibold ${actual.value >= projected.value ? 'text-green-600' : 'text-red-500'}`}>
            {actual.value >= projected.value ? '▲' : '▼'} {Math.abs(actual.value - projected.value).toLocaleString()} {actual.value >= projected.value ? 'above' : 'below'} target
          </p>
        )}
      </div>
    );
  };

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <Egg className="w-8 h-8 text-secondary-foreground" />
          Egg Production Tracker
        </h1>
        <p className="text-muted-foreground mt-2">Log actual eggs collected per week against projected targets.</p>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-card rounded-2xl border border-border px-6 py-4 shadow-sm">
          <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-1">Total Actual Eggs</p>
          <p className="text-2xl font-display font-bold text-foreground">{totalActual.toLocaleString()}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{weeksWithActual.length} week{weeksWithActual.length !== 1 ? 's' : ''} logged</p>
        </div>
        <div className="bg-card rounded-2xl border border-border px-6 py-4 shadow-sm">
          <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-1">Projected to Date</p>
          <p className="text-2xl font-display font-bold text-primary">{Math.round(totalProjectedToDate).toLocaleString()}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Through Week {currentWeek}</p>
        </div>
        <div className="bg-card rounded-2xl border border-border px-6 py-4 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Performance</p>
            {performancePct != null && (
              performancePct >= 100
                ? <TrendingUp className="w-4 h-4 text-green-500" />
                : <TrendingDown className="w-4 h-4 text-red-500" />
            )}
          </div>
          <p className={`text-2xl font-display font-bold ${performancePct == null ? 'text-muted-foreground' : performancePct >= 100 ? 'text-green-600' : 'text-red-500'}`}>
            {performancePct != null ? `${performancePct.toFixed(1)}%` : '—'}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Actual vs projected</p>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-6 mb-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-display font-bold text-lg">Expected vs Actual Egg Production</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Weekly egg counts across the full laying cycle (Weeks 18–80)</p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="w-6 h-0.5 bg-primary/50 inline-block border-dashed border-t-2 border-primary/40" />
              Projected
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-orange-400 inline-block" />
              Actual
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="h-72 flex items-center justify-center text-muted-foreground">Loading chart...</div>
        ) : chartData.length === 0 ? (
          <div className="h-72 flex items-center justify-center text-muted-foreground">No production data available.</div>
        ) : (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="projectedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="week"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  tickFormatter={(v) => `W${v}`}
                  interval={4}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  tickFormatter={(v) => v.toLocaleString()}
                  width={60}
                />
                <Tooltip content={<CustomTooltip />} />

                {/* Projected shaded area */}
                <Area
                  type="monotone"
                  dataKey="projected"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  strokeDasharray="6 3"
                  fill="url(#projectedGrad)"
                  dot={false}
                  name="Projected"
                  activeDot={{ r: 4, fill: 'hsl(var(--primary))' }}
                />

                {/* Actual solid line */}
                <Line
                  type="monotone"
                  dataKey="actual"
                  stroke="#f97316"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#f97316', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                  name="Actual"
                  connectNulls={false}
                />

                {/* Current week reference line */}
                {currentWeek >= 18 && currentWeek <= 80 && (
                  <ReferenceLine
                    x={currentWeek}
                    stroke="#6b7280"
                    strokeDasharray="4 3"
                    strokeWidth={1.5}
                    label={{ value: `Wk ${currentWeek} ▶`, position: 'top', fontSize: 10, fill: '#6b7280' }}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        {currentWeek < 18 && (
          <div className="mt-4 flex items-center gap-2 text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <Target className="w-4 h-4 flex-shrink-0" />
            Flock is currently at Week {currentWeek} — laying begins around Week 18. The chart shows the full projected production curve for planning.
          </div>
        )}
      </div>

      {/* Data table */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-border bg-muted/20">
          <h2 className="font-display font-bold text-base">Weekly Log</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Enter actual egg counts as you collect them each week</p>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading production data...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/30 text-muted-foreground text-xs uppercase tracking-wide">
                  <th className="px-6 py-3 text-center font-medium">Week</th>
                  <th className="px-6 py-3 text-center font-medium">Lay Rate</th>
                  <th className="px-6 py-3 text-right font-medium">Projected Eggs</th>
                  <th className="px-6 py-3 text-left font-medium">Actual Eggs</th>
                  <th className="px-6 py-3 text-center font-medium">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {production?.filter(p => p.productionPct > 0).map((row) => {
                  const variance = (row.actualEggs || 0) - row.projectedEggs;
                  const hasActual = row.actualEggs !== undefined && row.actualEggs > 0;
                  const isPositive = variance >= 0;
                  const isCurrent = row.week === currentWeek;

                  return (
                    <tr key={row.week} className={`transition-colors ${isCurrent ? 'bg-primary/5 border-l-2 border-primary' : 'hover:bg-muted/20'}`}>
                      <td className="px-6 py-2.5 text-center">
                        <span className={`font-bold ${isCurrent ? 'text-primary' : 'text-muted-foreground'}`}>
                          {row.week}{isCurrent ? ' ◀' : ''}
                        </span>
                      </td>
                      <td className="px-6 py-2.5 text-center text-muted-foreground">{(row.productionPct * 100).toFixed(1)}%</td>
                      <td className="px-6 py-2.5 text-right text-muted-foreground font-medium">
                        {Math.round(row.projectedEggs).toLocaleString()}
                      </td>
                      <td className="px-6 py-2.5">
                        {isUser ? (
                          <span className="font-semibold text-foreground text-sm">
                            {row.actualEggs ? row.actualEggs.toLocaleString() : <span className="text-muted-foreground/40">—</span>}
                          </span>
                        ) : (
                          <input
                            type="number"
                            defaultValue={row.actualEggs || ''}
                            onBlur={(e) => handleUpdate(row.week, e.target.value)}
                            className="w-32 px-3 py-1.5 bg-background border border-border rounded-lg focus:ring-2 focus:ring-primary/20 outline-none shadow-inner font-semibold text-foreground text-sm"
                            placeholder="Log eggs…"
                          />
                        )}
                      </td>
                      <td className="px-6 py-2.5 text-center">
                        {hasActual ? (
                          <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold ${
                            isPositive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'
                          }`}>
                            {isPositive ? '+' : ''}{Math.round(variance).toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-muted-foreground/30 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}
