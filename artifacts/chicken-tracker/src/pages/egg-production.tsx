import { 
  useGetEggProduction, 
  useUpdateEggProductionWeek,
  useGetSummary,
  useGetDailyRecords,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Egg, TrendingUp, TrendingDown, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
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
  const isLohmannSandy = activeFlock?.breed === "lohmann_sandy";
  const projectionStartWeek = isLohmannSandy ? 19 : 18;
  const [logOpen, setLogOpen] = useState(false);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);

  if (isUser) return <Redirect to="/" />;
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

  const _cwDays = Math.round((summary?.flockAgeWeeks ?? 0) * 7);
  const currentWeek = Math.floor(_cwDays / 7);

  // Effective birds for computing actual lay rate before the standard curve.
  const effectiveBirds = isLohmannSandy
    ? (activeFlock?.numberOfBirds ?? 0)
    : (activeFlock?.numberOfBirds ?? 0) * 0.995;

  // Compute actual lay % for weeks that only have actual eggs.
  const actualLayPct = (actualEggs: number): number =>
    effectiveBirds > 0 ? (actualEggs / (effectiveBirds * 7)) * 100 : 0;

  // Start at the selected breed's first projection week; retain any earlier
  // rows only when the farm actually recorded eggs for them.
  const tableRows = (production ?? []).filter(row =>
    row.week >= projectionStartWeek || (row.actualEggs ?? 0) > 0
  );

  // Standard projected curve from the selected breed's first week.
  const chartData = (production ?? [])
    .filter(row => row.week >= projectionStartWeek || (row.actualEggs ?? 0) > 0)
    .map(row => ({
      week: row.week,
      projected: row.productionPct > 0 ? Math.round(row.projectedEggs) : null,
      actual: (row.actualEggs && row.actualEggs > 0) ? Math.round(row.actualEggs) : null,
    }));

  // Daily performance — navigable daily records
  const { data: dailyRecords = [] } = useGetDailyRecords();
  const todayEAT = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];

  // Sort all records newest-first; index 0 = most recent logged day
  const sortedDailyRecords = [...(dailyRecords as any[])]
    .filter(r => (r.eggsCollected ?? 0) > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  const clampedIndex = Math.min(selectedDayIndex, Math.max(sortedDailyRecords.length - 1, 0));
  const viewRecord   = sortedDailyRecords[clampedIndex] ?? null;

  const formatViewLabel = (date: string) => {
    if (date === todayEAT) return "Today";
    const d = new Date(date + "T00:00:00+03:00");
    return d.toLocaleDateString("en-UG", { weekday: "short", day: "numeric", month: "short" });
  };
  const viewLabel = viewRecord ? formatViewLabel(viewRecord.date) : null;

  const currentLiveBirds = summary?.currentLiveBirds ?? (activeFlock?.numberOfBirds ?? 0);
  const layRateBirds = isLohmannSandy
    ? (activeFlock?.numberOfBirds ?? 0)
    : currentLiveBirds;

  // Derive the production week for the viewed date so projected/day and target lay rate
  // reflect the flock's actual curve on that specific day.
  const flockStartDate = summary?.flockStartDate ?? null;
  const viewWeekIndex = (() => {
    if (!viewRecord || !flockStartDate) return null;
    const start = new Date(flockStartDate + "T00:00:00+03:00").getTime();
    const view  = new Date(viewRecord.date + "T00:00:00+03:00").getTime();
    return Math.max(0, Math.floor((view - start) / (7 * 86400000)));
  })();
  const viewWeekRow = viewWeekIndex != null
    ? (production ?? []).find(r => r.week === viewWeekIndex) ?? null
    : null;

  // For the current (partial) week the API stores projectedEggs as
  // productionPct × birds × daysElapsed, so dividing by 7 undershoots.
  // Use summary.projectedEggsPerDay for that week; its denominator follows
  // the selected breed standard (hens housed for LOHMANN Sandy).
  // For completed past weeks projectedEggs = productionPct × birds × 7, so ÷7 is correct.
  const projectedPerDay = (() => {
    if (!viewWeekRow) return summary?.projectedEggsPerDay ?? 0;
    if (viewWeekIndex === currentWeek) return summary?.projectedEggsPerDay ?? 0;
    return viewWeekRow.projectedEggs / 7;
  })();
  // productionPct is already the lay rate fraction for that week.
  const targetLayRate    = viewWeekRow
    ? viewWeekRow.productionPct * 100
    : (layRateBirds > 0 ? (projectedPerDay / layRateBirds) * 100 : null);

  const viewActual    = viewRecord?.eggsCollected ?? null;
  const actualLayRate = viewActual != null && layRateBirds > 0
    ? (viewActual / layRateBirds) * 100 : null;
  const dailyPerf     = viewActual != null && projectedPerDay > 0
    ? (viewActual / projectedPerDay) * 100 : null;

  // Summary stats — include all actual eggs regardless of week
  const allWithActual = (production ?? []).filter(r => (r.actualEggs ?? 0) > 0);
  const totalActual = allWithActual.reduce((s, r) => s + (r.actualEggs || 0), 0);
  const totalProjectedToDate = (production ?? [])
    .filter(r => r.week <= currentWeek && r.productionPct > 0)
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
        {projected?.value != null && <p className="text-muted-foreground">Projected: <span className="font-semibold text-primary">{projected.value?.toLocaleString()} eggs</span></p>}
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
          <p className="text-sm text-muted-foreground mt-1">
            Performance standard: {activeFlock?.breed === "lohmann_sandy" ? "LOHMANN Sandy" : "ISA Brown"}
          </p>
        <p className="text-muted-foreground mt-2">
          Log actual eggs collected per week against projected targets. Early laying (before Week {projectionStartWeek}) is captured with actual lay rate shown.
        </p>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-card rounded-2xl border border-border px-6 py-4 shadow-sm">
          <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-1">Total Actual Eggs</p>
          <p className="text-2xl font-display font-bold text-foreground">{totalActual.toLocaleString()}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{allWithActual.length} week{allWithActual.length !== 1 ? 's' : ''} logged</p>
        </div>
        <div className="bg-card rounded-2xl border border-border px-6 py-4 shadow-sm">
          <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-1">Projected to Date</p>
          <p className="text-2xl font-display font-bold text-primary">{Math.round(totalProjectedToDate).toLocaleString()}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Through Week {currentWeek} (Wks {projectionStartWeek}+)</p>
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

      {/* Daily Performance */}
      {projectedPerDay > 0 && (
        <div className="bg-card rounded-2xl border border-border shadow-sm p-5 mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-bold text-base">Daily Performance</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {viewLabel
                  ? `${viewLabel} — Week ${viewWeekIndex ?? currentWeek}`
                  : `Week ${currentWeek} — no daily records logged yet`}
              </p>
            </div>
            {dailyPerf != null && (
              <span className={`text-sm font-bold px-3 py-1 rounded-full ${
                dailyPerf >= 100 ? "bg-green-100 text-green-700" :
                dailyPerf >= 85  ? "bg-amber-100 text-amber-700" :
                                   "bg-red-100 text-red-600"
              }`}>
                {dailyPerf >= 100 ? "▲" : "▼"} {dailyPerf.toFixed(1)}% of target
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Projected today */}
            <div className="bg-primary/5 border border-primary/20 rounded-xl px-4 py-3">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mb-1">Projected / Day</p>
              <p className="text-xl font-display font-bold text-primary">
                {Math.round(projectedPerDay).toLocaleString()}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">eggs expected</p>
            </div>

            {/* Actual eggs for viewed day */}
            <div className={`border rounded-xl px-4 py-3 ${
              viewActual == null
                ? "bg-muted/20 border-border"
                : viewActual >= projectedPerDay
                  ? "bg-green-50 border-green-200"
                  : "bg-red-50 border-red-200"
            }`}>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mb-1">
                {viewLabel ?? "Actual"} Eggs
              </p>
              <p className={`text-xl font-display font-bold ${
                viewActual == null ? "text-muted-foreground" :
                viewActual >= projectedPerDay ? "text-green-700" : "text-red-600"
              }`}>
                {viewActual != null ? Math.round(viewActual).toLocaleString() : "—"}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {viewActual != null ? "eggs collected" : "no record logged"}
              </p>
            </div>

            {/* Target lay rate */}
            <div className="bg-muted/20 border border-border rounded-xl px-4 py-3">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mb-1">
                Target Lay Rate{isLohmannSandy ? " (H.H.)" : ""}
              </p>
              <p className="text-xl font-display font-bold text-foreground">
                {targetLayRate != null ? `${targetLayRate.toFixed(1)}%` : "—"}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {layRateBirds.toLocaleString()} {isLohmannSandy ? "hens housed" : "live birds"}
              </p>
            </div>

            {/* Actual lay rate */}
            <div className={`border rounded-xl px-4 py-3 ${
              actualLayRate == null
                ? "bg-muted/20 border-border"
                : actualLayRate >= (targetLayRate ?? 0)
                  ? "bg-green-50 border-green-200"
                  : "bg-amber-50 border-amber-200"
            }`}>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mb-1">
                Actual Lay Rate{isLohmannSandy ? " (H.H.)" : ""}
              </p>
              <p className={`text-xl font-display font-bold ${
                actualLayRate == null ? "text-muted-foreground" :
                actualLayRate >= (targetLayRate ?? 0) ? "text-green-700" : "text-amber-700"
              }`}>
                {actualLayRate != null ? `${actualLayRate.toFixed(1)}%` : "—"}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {actualLayRate != null
                  ? actualLayRate >= (targetLayRate ?? 0) ? "On or above target" : "Below target"
                  : "no record logged"}
              </p>
            </div>
          </div>

          {/* Progress bar */}
          {dailyPerf != null && (
            <div className="mt-4">
              <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                <span>0</span>
                <span>Target ({Math.round(projectedPerDay).toLocaleString()} eggs/day)</span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    dailyPerf >= 100 ? "bg-green-500" :
                    dailyPerf >= 85  ? "bg-amber-400" : "bg-red-500"
                  }`}
                  style={{ width: `${Math.min(dailyPerf, 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Day navigation — bottom right */}
          {sortedDailyRecords.length > 1 && (
            <div className="flex justify-end items-center gap-1 mt-3">
              {clampedIndex !== 0 && (
                <button
                  onClick={() => setSelectedDayIndex(0)}
                  className="px-2.5 py-1 text-[10px] font-medium rounded-lg border border-border hover:bg-muted transition-colors text-muted-foreground"
                  title="Jump to today"
                >
                  Today
                </button>
              )}
              <button
                onClick={() => setSelectedDayIndex(i => Math.max(0, i - 1))}
                disabled={clampedIndex === 0}
                className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title="Newer day"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[10px] text-muted-foreground tabular-nums w-14 text-center">
                {clampedIndex + 1} / {sortedDailyRecords.length}
              </span>
              <button
                onClick={() => setSelectedDayIndex(i => Math.min(sortedDailyRecords.length - 1, i + 1))}
                disabled={clampedIndex === sortedDailyRecords.length - 1}
                className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title="Older day"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Chart */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-6 mb-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-display font-bold text-lg">Expected vs Actual Egg Production</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Standard projection from Week {projectionStartWeek} — actual dots appear for any week with recorded eggs
            </p>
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
                  connectNulls={false}
                />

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

                {currentWeek > 0 && (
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
      </div>

      {/* Data table */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setLogOpen(o => !o)}
          className="w-full px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors"
        >
          <div className="text-left">
            <h2 className="font-display font-bold text-base">Weekly Log</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Enter actual egg counts as you collect them each week. Pre-laying weeks show actual lay rate when eggs are recorded.</p>
          </div>
          <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${logOpen ? "" : "-rotate-90"}`} />
        </button>
        {logOpen && (isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading production data...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/30 text-muted-foreground text-xs uppercase tracking-wide">
                  <th className="px-6 py-3 text-center font-medium">Week</th>
                  <th className="px-6 py-3 text-center font-medium">
                    {isLohmannSandy ? "Lay Rate per H.H." : "Lay Rate"}
                  </th>
                  <th className="px-6 py-3 text-right font-medium">Projected Eggs</th>
                  <th className="px-6 py-3 text-left font-medium">Actual Eggs</th>
                  <th className="px-6 py-3 text-center font-medium">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {tableRows.map((row) => {
                  const isPreLaying = row.productionPct === 0;
                  const hasActual = (row.actualEggs ?? 0) > 0;
                  const variance = hasActual && !isPreLaying
                    ? (row.actualEggs || 0) - row.projectedEggs
                    : null;
                  const isPositive = (variance ?? 0) >= 0;
                  const isCurrent = row.week === currentWeek;

                  // Lay rate display:
                  // - Standard weeks: selected-breed productionPct
                   // - Earlier weeks with actual eggs: actual rate from eggs / (birds × 7)
                   // - Earlier weeks with no eggs: "—"
                  let layRateDisplay: string;
                  if (!isPreLaying) {
                    layRateDisplay = `${(row.productionPct * 100).toFixed(1)}%`;
                  } else if (hasActual) {
                    layRateDisplay = `${actualLayPct(row.actualEggs || 0).toFixed(1)}%`;
                  } else {
                    layRateDisplay = "—";
                  }

                  return (
                    <tr
                      key={row.week}
                      className={`transition-colors ${
                        isCurrent
                          ? 'bg-primary/5 border-l-2 border-primary'
                          : isPreLaying
                          ? 'bg-amber-50/40 dark:bg-amber-950/10'
                          : 'hover:bg-muted/20'
                      }`}
                    >
                      <td className="px-6 py-2.5 text-center">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className={`font-bold ${isCurrent ? 'text-primary' : 'text-muted-foreground'}`}>
                            {row.week}{isCurrent ? ' ◀' : ''}
                          </span>
                          {isPreLaying && (
                            <span className="text-[9px] text-amber-600 font-medium uppercase tracking-wide">Pre-lay</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-2.5 text-center">
                        <span className={isPreLaying && hasActual ? 'text-amber-700 font-medium' : 'text-muted-foreground'}>
                          {layRateDisplay}
                        </span>
                        {isPreLaying && hasActual && (
                          <span className="block text-[9px] text-amber-500 uppercase tracking-wide">actual</span>
                        )}
                      </td>
                      <td className="px-6 py-2.5 text-right text-muted-foreground font-medium">
                        {isPreLaying ? (
                          <span className="text-muted-foreground/40">—</span>
                        ) : (
                          Math.round(row.projectedEggs).toLocaleString()
                        )}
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
                        {variance != null ? (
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
        ))}
      </div>
    </Layout>
  );
}
