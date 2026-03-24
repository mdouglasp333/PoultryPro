import { 
  useGetSummary, 
  useGetVaccinationSchedule,
  useUpdateVaccinationEntry
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Legend, Area, AreaChart
} from "recharts";
import { 
  TrendingUp, Wallet, Egg, Bird, AlertTriangle, CalendarDays, CheckCircle2, Circle, BellRing, BellOff,
  Wheat, Scale
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetSummary();
  const { data: vaccines, isLoading: loadingVaccines } = useGetVaccinationSchedule();
  const updateVaccine = useUpdateVaccinationEntry();
  const queryClient = useQueryClient();

  const handleToggleVaccine = (id: number, currentStatus: boolean) => {
    updateVaccine.mutate(
      { data: { id, done: !currentStatus } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/vaccination-schedule"] }) }
    );
  };

  if (loadingSummary || loadingVaccines) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-[60vh]">
          <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      </Layout>
    );
  }

  // Fallback data if API returns empty
  const data = summary || {
    totalFeedCost: 0, totalOtherExpenses: 0, totalExpenses: 0,
    totalProjectedEggs: 0, totalActualEggs: 0, totalEggRevenue: 0,
    totalCullRevenue: 0, totalRevenue: 0, netProfit: 0,
    costPerEgg: 0, suggestedPricePerEgg: 0, suggestedPricePerTray: 0,
    breakEvenPricePerTray: 0, mortalityRate: 0, currentLiveBirds: 0,
    flockAgeWeeks: 0, currentFeedPhase: "Pre Starter", dailyFeedRequirementKg: 0,
    projectedEggsPerDay: 0
  };

  const formatUGX = (val: number) => new Intl.NumberFormat('en-UG', { style: 'currency', currency: 'UGX', maximumFractionDigits: 0 }).format(val || 0);
  const formatNum = (val: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(val || 0);

  const financialData = [
    { name: 'Revenue', value: data.totalRevenue, fill: 'hsl(var(--primary))' },
    { name: 'Expenses', value: data.totalExpenses, fill: 'hsl(var(--accent))' },
    { name: 'Profit', value: data.netProfit, fill: data.netProfit >= 0 ? 'hsl(var(--primary))' : 'hsl(var(--destructive))' },
  ];

  return (
    <Layout>
      <div className="mb-8 flex justify-between items-end">
        <div>
          <h1 className="text-4xl font-display font-bold text-foreground">Farm Overview</h1>
          <p className="text-muted-foreground mt-2">Week {formatNum(data.flockAgeWeeks || 0)} • {data.currentFeedPhase || "N/A"} Phase</p>
        </div>
        <div className="bg-card px-4 py-2 rounded-xl shadow-sm border border-border flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Bird className="text-primary w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground font-medium uppercase">Live Birds</p>
            <p className="text-xl font-bold text-foreground leading-none">{formatNum(data.currentLiveBirds || 0)}</p>
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <MetricCard 
          title="Net Profit" 
          value={formatUGX(data.netProfit)} 
          icon={TrendingUp} 
          trend={data.netProfit >= 0 ? "positive" : "negative"}
          subtitle="Total balance to date"
        />
        <MetricCard 
          title="Total Expenses" 
          value={formatUGX(data.totalExpenses)} 
          icon={Wallet} 
          subtitle={`Feed cost (ref): ${formatUGX(data.totalFeedCost)}`}
        />
        <MetricCard 
          title="Total Eggs" 
          value={formatNum(data.totalActualEggs)} 
          icon={Egg} 
          subtitle={`Projected: ${formatNum(data.totalProjectedEggs)}`}
        />
        <MetricCard 
          title="Mortality Rate" 
          value={`${formatNum((data.mortalityRate || 0) * 100)}%`} 
          icon={AlertTriangle} 
          trend={(data.mortalityRate || 0) > 0.05 ? "negative" : "neutral"}
          subtitle="Target < 5%"
        />
      </div>

      {/* Today at a Glance */}
      {(() => {
        // Expected bird weight (g) by week for layer hens (Lohmann/ISA Brown standard targets)
        const weightTargets: [number, number][] = [
          [0, 40], [1, 120], [2, 180], [3, 260], [4, 340], [5, 450],
          [6, 570], [7, 680], [8, 800], [10, 1030], [12, 1200],
          [14, 1350], [16, 1450], [18, 1550], [20, 1600], [24, 1720],
          [28, 1750], [32, 1780], [80, 1800],
        ];
        const weeks = data.flockAgeWeeks || 0;
        let birdWeight = 0;
        for (let i = 0; i < weightTargets.length - 1; i++) {
          const [w0, g0] = weightTargets[i];
          const [w1, g1] = weightTargets[i + 1];
          if (weeks >= w0 && weeks <= w1) {
            const t = (weeks - w0) / (w1 - w0);
            birdWeight = Math.round(g0 + t * (g1 - g0));
            break;
          }
        }

        const glanceStats = [
          {
            icon: Wheat,
            label: "Daily Feed Required",
            value: `${(data.dailyFeedRequirementKg || 0).toFixed(1)} kg`,
            sub: `${((data.dailyFeedRequirementKg || 0) / (data.currentLiveBirds || 1) * 1000).toFixed(0)} g/bird/day`,
            color: "text-amber-600",
            bg: "bg-amber-50",
            border: "border-amber-200",
          },
          {
            icon: Egg,
            label: "Expected Eggs / Day",
            value: `${Math.round(data.projectedEggsPerDay || 0)} eggs`,
            sub: `≈ ${((data.projectedEggsPerDay || 0) / 30).toFixed(1)} trays/day`,
            color: "text-orange-500",
            bg: "bg-orange-50",
            border: "border-orange-200",
          },
          {
            icon: Scale,
            label: `Bird Weight — Week ${Math.floor(weeks)}`,
            value: birdWeight >= 1000 ? `${(birdWeight / 1000).toFixed(2)} kg` : `${birdWeight} g`,
            sub: "Standard layer target",
            color: "text-green-600",
            bg: "bg-green-50",
            border: "border-green-200",
          },
        ];

        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            {glanceStats.map(({ icon: Icon, label, value, sub, color, bg, border }) => (
              <div key={label} className={`flex items-center gap-4 rounded-2xl border ${border} ${bg} px-6 py-4 shadow-sm`}>
                <div className={`w-12 h-12 rounded-xl ${bg} border ${border} flex items-center justify-center flex-shrink-0 shadow-inner`}>
                  <Icon className={`w-6 h-6 ${color}`} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{label}</p>
                  <p className={`text-2xl font-display font-bold leading-tight ${color}`}>{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Pricing Strategy Card */}
        <div className="bg-gradient-to-br from-primary to-primary/80 rounded-2xl p-6 text-primary-foreground shadow-lg shadow-primary/20 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-primary-foreground/80 font-medium uppercase tracking-wider text-sm">Pricing Strategy</h3>
            <span className="text-primary-foreground/60 text-[10px] bg-primary-foreground/10 px-2 py-0.5 rounded-full font-medium">Full Cycle Projection</span>
          </div>

          {/* Suggested price — the main guidance number */}
          <div>
            <p className="text-primary-foreground/70 text-xs mb-1">
              Sell at minimum — {formatNum((data.profitMarginPct ?? 0.3) * 100)}% margin included
            </p>
            <p className="text-4xl font-display font-bold leading-none">{formatUGX(data.suggestedPricePerTray)}</p>
            <p className="text-primary-foreground/60 text-xs mt-1">per tray (30 eggs)</p>
          </div>

          <div className="border-t border-primary-foreground/20 pt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="text-primary-foreground/70 text-xs">Break-even / Tray</p>
              <p className="font-bold">{formatUGX(data.breakEvenPricePerTray)}</p>
              <p className="text-primary-foreground/50 text-[10px]">minimum to not lose money</p>
            </div>
            <div>
              <p className="text-primary-foreground/70 text-xs">Projected Cost / Egg</p>
              <p className="font-bold">{formatUGX(data.costPerEgg)}</p>
              <p className="text-primary-foreground/50 text-[10px]">across full 80-week cycle</p>
            </div>
          </div>

          {/* Market comparison */}
          <div className="bg-primary-foreground/10 rounded-xl p-3 border border-primary-foreground/20">
            <div className="flex justify-between items-center">
              <p className="text-primary-foreground/80 text-xs font-medium uppercase tracking-wide">Market Price / Tray</p>
              <p className="font-bold">{formatUGX(data.marketPricePerTray)}</p>
            </div>
            <div className="flex items-center gap-1.5 mt-2">
              {(data.marketVsSuggestedDiff ?? 0) > 0 ? (
                <>
                  <span className="text-green-300 font-bold">↑</span>
                  <span className="text-green-200 text-xs font-semibold">
                    {formatUGX(data.marketVsSuggestedDiff)} above your minimum — strong margin
                  </span>
                </>
              ) : (
                <>
                  <span className="text-red-300 font-bold">↓</span>
                  <span className="text-red-200 text-xs font-semibold">
                    {formatUGX(Math.abs(data.marketVsSuggestedDiff ?? 0))} below minimum — review costs
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Financial Chart */}
        <div className="bg-card rounded-2xl p-6 border border-border shadow-sm lg:col-span-2">
          <h3 className="font-display font-bold text-lg mb-6">Financial Overview</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financialData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))'}} tickFormatter={(val) => `UGX ${val/1000}k`} />
                <Tooltip 
                  cursor={{fill: 'hsl(var(--muted)/0.5)'}}
                  contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)'}}
                  formatter={(val: number) => formatUGX(val)}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={60} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Vaccination Schedule */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border bg-muted/20 flex items-center gap-3">
          <CalendarDays className="text-primary w-6 h-6" />
          <h3 className="font-display font-bold text-lg">Vaccination Calendar</h3>
        </div>

        {/* Reminder banners */}
        {(() => {
          const today = new Date(); today.setHours(0,0,0,0);

          // One-time vaccine reminders (missed or due within 7 days)
          const missed = vaccines?.filter(v => !v.done && v.dueDate && (() => { const d = new Date(v.dueDate!); d.setHours(0,0,0,0); return d < today; })()) ?? [];
          const soon = vaccines?.filter(v => {
            if (v.done || !v.dueDate) return false;
            const due = new Date(v.dueDate); due.setHours(0,0,0,0);
            const diff = Math.ceil((due.getTime() - today.getTime()) / 86400000);
            return diff >= 0 && diff <= 7;
          }) ?? [];

          // Recurring reminder helpers
          const ncdDate = data.nextNcdIbDate ? (() => { const d = new Date(data.nextNcdIbDate!); d.setHours(0,0,0,0); return d; })() : null;
          const dewormDate = data.nextDewormingDate ? (() => { const d = new Date(data.nextDewormingDate!); d.setHours(0,0,0,0); return d; })() : null;
          const ncdDays = ncdDate ? Math.ceil((ncdDate.getTime() - today.getTime()) / 86400000) : null;
          const dewormDays = dewormDate ? Math.ceil((dewormDate.getTime() - today.getTime()) / 86400000) : null;
          const ncdSoon = ncdDays !== null && ncdDays <= 14;
          const dewormSoon = dewormDays !== null && dewormDays <= 14;

          if (missed.length === 0 && soon.length === 0 && !ncdSoon && !dewormSoon) return null;

          return (
            <div className="px-6 py-4 flex flex-col gap-2">
              {missed.length > 0 && (
                <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <BellOff className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-red-700">
                      {missed.length} missed vaccination{missed.length > 1 ? 's' : ''}
                    </p>
                    <p className="text-xs text-red-600 mt-0.5">{missed.map(v => v.vaccine).join(' · ')}</p>
                  </div>
                </div>
              )}
              {soon.length > 0 && (
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                  <BellRing className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-amber-700">
                      {soon.length} vaccination{soon.length > 1 ? 's' : ''} due within 7 days
                    </p>
                    <p className="text-xs text-amber-600 mt-0.5">
                      {soon.map(v => {
                        const due = new Date(v.dueDate!); due.setHours(0,0,0,0);
                        const diff = Math.ceil((due.getTime() - today.getTime()) / 86400000);
                        return `${v.vaccine} (${diff === 0 ? 'today' : `in ${diff}d`})`;
                      }).join(' · ')}
                    </p>
                  </div>
                </div>
              )}
              {ncdSoon && ncdDays !== null && ncdDate && (
                <div className={`flex items-start gap-3 rounded-xl px-4 py-3 border ${ncdDays <= 0 ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
                  <BellRing className={`w-5 h-5 mt-0.5 flex-shrink-0 ${ncdDays <= 0 ? 'text-red-500' : 'text-amber-500'}`} />
                  <div>
                    <p className={`text-sm font-semibold ${ncdDays <= 0 ? 'text-red-700' : 'text-amber-700'}`}>
                      Newcastle + Infectious Bronchitis — {ncdDays <= 0 ? 'due today!' : ncdDays === 1 ? 'due tomorrow' : `due in ${ncdDays} days`}
                    </p>
                    <p className={`text-xs mt-0.5 ${ncdDays <= 0 ? 'text-red-600' : 'text-amber-600'}`}>
                      Recurring every 8 weeks · Next dose: {format(ncdDate, 'MMM dd, yyyy')} · Coarse Spray / Drinking Water
                    </p>
                  </div>
                </div>
              )}
              {dewormSoon && dewormDays !== null && dewormDate && (
                <div className={`flex items-start gap-3 rounded-xl px-4 py-3 border ${dewormDays <= 0 ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
                  <BellRing className={`w-5 h-5 mt-0.5 flex-shrink-0 ${dewormDays <= 0 ? 'text-red-500' : 'text-amber-500'}`} />
                  <div>
                    <p className={`text-sm font-semibold ${dewormDays <= 0 ? 'text-red-700' : 'text-amber-700'}`}>
                      Deworming — {dewormDays <= 0 ? 'due today!' : dewormDays === 1 ? 'due tomorrow' : `due in ${dewormDays} days`}
                    </p>
                    <p className={`text-xs mt-0.5 ${dewormDays <= 0 ? 'text-red-600' : 'text-amber-600'}`}>
                      Recurring every 3 months · Next dose: {format(dewormDate, 'MMM dd, yyyy')} · Oral / Drinking Water
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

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
              {vaccines?.map((v) => {
                const today = new Date(); today.setHours(0,0,0,0);
                const due = v.dueDate ? new Date(v.dueDate) : null;
                if (due) due.setHours(0,0,0,0);
                const daysUntil = due ? Math.ceil((due.getTime() - today.getTime()) / 86400000) : null;
                const isMissed = !v.done && daysUntil !== null && daysUntil < 0;
                const isDueSoon = !v.done && daysUntil !== null && daysUntil >= 0 && daysUntil <= 7;
                const rowClass = isMissed
                  ? "bg-red-50/60 hover:bg-red-50 transition-colors"
                  : isDueSoon
                  ? "bg-amber-50/60 hover:bg-amber-50 transition-colors"
                  : "hover:bg-muted/10 transition-colors";
                return (
                  <tr key={v.id} className={rowClass}>
                    <td className="px-6 py-4 font-medium">{v.ageLabel}</td>
                    <td className="px-6 py-4">
                      {v.dueDate ? format(new Date(v.dueDate), 'MMM dd, yyyy') : '-'}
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
                          <BellRing className="w-3 h-3" />
                          {daysUntil === 0 ? 'TODAY' : `IN ${daysUntil}D`}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button 
                        onClick={() => handleToggleVaccine(v.id, v.done)}
                        className="inline-flex items-center justify-center p-1 rounded-full transition-transform active:scale-95"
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
              {!vaccines?.length && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">No schedule found. Check flock settings.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}

function MetricCard({ title, value, icon: Icon, trend, subtitle }: any) {
  const valueColor =
    trend === "positive"
      ? "text-green-600"
      : trend === "negative"
      ? "text-destructive"
      : "text-foreground";
  const iconBg =
    trend === "positive"
      ? "bg-green-100 text-green-600"
      : trend === "negative"
      ? "bg-destructive/10 text-destructive"
      : "bg-primary/10 text-primary";
  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm shadow-black/5 hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-4">
        <div className={`p-3 rounded-xl ${iconBg}`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
      <div>
        <h4 className="text-muted-foreground text-sm font-medium">{title}</h4>
        <p className={`text-2xl font-bold font-display mt-1 ${valueColor}`}>{value}</p>
        {subtitle && <p className="text-xs text-muted-foreground mt-2">{subtitle}</p>}
      </div>
    </div>
  );
}
