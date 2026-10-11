import { ListBox, ScrollX } from "@/components/list-box";
import { useState, useEffect, useRef } from "react";
import { formatFlockAge, getFlockWeeks } from "@/lib/utils";
import { 
  useGetSummary, 
  useGetVaccinationSchedule,
  useUpdateVaccinationEntry,
  useGetFeedFormulation,
  useGetDailyRecords,
  useGetEggSales,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { playAlert, playWarning, playAlertAuto, playWarningAuto } from "@/lib/sounds";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Legend, Area, AreaChart, Cell, LabelList,
} from "recharts";
import { 
  Wallet, Egg, Bird, AlertTriangle, CalendarDays, CheckCircle2, Circle, BellRing, BellOff,
  Wheat, Scale, CircleDollarSign, LayoutDashboard, Package, Lightbulb
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useAuth } from "@/lib/auth";
import { PushReminderBar } from "@/components/push-reminder-bar";
import { useFlock } from "@/lib/flock-context";
import { getLayerLightingSchedule } from "@/lib/layer-lighting";
import BroilerDashboard from "./broiler-dashboard";

function layerFeedPerBird(ageWeeks: number): number {
  if (ageWeeks < 1)  return 0.011;
  if (ageWeeks < 2)  return 0.019;
  if (ageWeeks < 3)  return 0.026;
  if (ageWeeks < 4)  return 0.032;
  if (ageWeeks < 5)  return 0.038;
  if (ageWeeks < 6)  return 0.043;
  if (ageWeeks < 7)  return 0.048;
  if (ageWeeks < 8)  return 0.052;
  if (ageWeeks < 9)  return 0.055;
  if (ageWeeks < 10) return 0.059;
  if (ageWeeks < 11) return 0.062;
  if (ageWeeks < 12) return 0.065;
  if (ageWeeks < 13) return 0.068;
  if (ageWeeks < 14) return 0.071;
  if (ageWeeks < 15) return 0.075;
  if (ageWeeks < 16) return 0.080;
  if (ageWeeks < 17) return 0.086;
  if (ageWeeks < 18) return 0.095;
  if (ageWeeks < 19) return 0.101;
  if (ageWeeks < 20) return 0.105;
  if (ageWeeks < 21) return 0.108;
  if (ageWeeks < 22) return 0.110;
  if (ageWeeks < 23) return 0.112;
  if (ageWeeks < 24) return 0.114;
  if (ageWeeks < 25) return 0.116;
  if (ageWeeks < 26) return 0.118;
  if (ageWeeks < 27) return 0.120;
  if (ageWeeks < 28) return 0.122;
  if (ageWeeks < 29) return 0.123;
  if (ageWeeks < 30) return 0.124;
  return 0.125;
}

// ── Koudijs 8-phase system ────────────────────────────────────────────────────
// Boundaries match formula startWeek values → phase transitions align with
// the age display (e.g. Pre Peak shows only after display reads "20 weeks").
function koudijsFeedPhase(ageWeeks: number): string {
  if (ageWeeks <  1) return "Pre Starter"; // days 0–6 (first 7 days)
  if (ageWeeks <  7) return "Starter";     // display weeks 1–6
  if (ageWeeks < 11) return "Grower";      // display weeks 7–10
  if (ageWeeks < 18) return "Developer";   // display weeks 11–17
  if (ageWeeks < 20) return "Pre Layer";   // display weeks 18–19
  if (ageWeeks < 29) return "Pre Peak";    // display weeks 20–28
  if (ageWeeks < 46) return "Layer 1";     // display weeks 29–45
  return "Layer 2";                        // display weeks 46+
}

// ── Hendrix 5-phase system ────────────────────────────────────────────────────
function hendrixFeedPhase(ageWeeks: number): string {
  if (ageWeeks <  8) return "Chick";    // display weeks 0–7
  if (ageWeeks < 17) return "Grower";   // display weeks 8–16
  if (ageWeeks < 20) return "Pre-lay";  // display weeks 17–19
  if (ageWeeks < 40) return "Layer 1";  // display weeks 20–39
  return "Layer 2";                     // display weeks 40+
}

// Keep layerFeedPhase as the legacy alias (used elsewhere in file)
const layerFeedPhase = koudijsFeedPhase;

type PhaseMeta = { color: string; bg: string; border: string; feedType: string };

const KOUDIJS_PHASE_META: Record<string, PhaseMeta> = {
  "Pre Starter": { color: "text-slate-700",  bg: "bg-slate-100",  border: "border-slate-200",  feedType: "Pre-Starter Mash"  },
  "Starter":     { color: "text-amber-700",  bg: "bg-amber-50",   border: "border-amber-200",  feedType: "Starter Mash"      },
  "Grower":      { color: "text-green-700",  bg: "bg-green-50",   border: "border-green-200",  feedType: "Grower Mash"       },
  "Developer":   { color: "text-blue-700",   bg: "bg-blue-50",    border: "border-blue-200",   feedType: "Developer Mash"    },
  "Pre Layer":   { color: "text-purple-700", bg: "bg-purple-50",  border: "border-purple-200", feedType: "Pre-Layer Ration"  },
  "Pre Peak":    { color: "text-pink-700",   bg: "bg-pink-50",    border: "border-pink-200",   feedType: "Pre-Peak Ration"   },
  "Layer 1":     { color: "text-emerald-700",bg: "bg-emerald-50", border: "border-emerald-200",feedType: "Layer Mash 1"      },
  "Layer 2":     { color: "text-teal-700",   bg: "bg-teal-50",    border: "border-teal-200",   feedType: "Layer Mash 2"      },
};

const HENDRIX_PHASE_META: Record<string, PhaseMeta> = {
  "Chick":   { color: "text-amber-700",  bg: "bg-amber-50",   border: "border-amber-200",  feedType: "Chick Mash"       },
  "Grower":  { color: "text-green-700",  bg: "bg-green-50",   border: "border-green-200",  feedType: "Grower Mash"      },
  "Pre-lay": { color: "text-purple-700", bg: "bg-purple-50",  border: "border-purple-200", feedType: "Pre-Layer Ration" },
  "Layer 1": { color: "text-emerald-700",bg: "bg-emerald-50", border: "border-emerald-200",feedType: "Layer Ration 1"   },
  "Layer 2": { color: "text-teal-700",   bg: "bg-teal-50",    border: "border-teal-200",   feedType: "Layer Ration 2"   },
};

// Merged for fallback lookups
const LAYER_PHASE_META: Record<string, PhaseMeta> = { ...KOUDIJS_PHASE_META, ...HENDRIX_PHASE_META };

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetSummary();
  const { data: vaccines, isLoading: loadingVaccines } = useGetVaccinationSchedule();
  const { data: formulation } = useGetFeedFormulation();
  const updateVaccine = useUpdateVaccinationEntry();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeFlock, isLoading: flockLoading } = useFlock();
  const isUser = user?.role === "user";
  const isBroilerFlock = activeFlock?.birdType === "broiler";
  const [activeTab, setActiveTab] = useState<"overview" | "feed">("overview");
  const { data: dailyRecords = [] } = useGetDailyRecords();
  const { data: eggSalesData = [] } = useGetEggSales();

  const handleToggleVaccine = (id: number, currentStatus: boolean) => {
    updateVaccine.mutate(
      { data: { id, done: !currentStatus } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/vaccination-schedule"] }) }
    );
  };

  // Play a sound when vaccination reminders are present — once per session
  const vacSoundRef = useRef(false);
  useEffect(() => {
    if (loadingVaccines || loadingSummary || !vaccines) return;
    if (vacSoundRef.current) return;
    if (sessionStorage.getItem("spf-vax-sound")) return;

    const today = new Date(); today.setHours(0, 0, 0, 0);

    const missed = vaccines.filter(v =>
      !v.done && v.dueDate && (() => { const d = new Date(v.dueDate!); d.setHours(0,0,0,0); return d < today; })()
    );
    const soon = vaccines.filter(v => {
      if (v.done || !v.dueDate) return false;
      const due = new Date(v.dueDate); due.setHours(0,0,0,0);
      const diff = Math.ceil((due.getTime() - today.getTime()) / 86400000);
      return diff >= 0 && diff <= 7;
    });

    const ncdDate = summary?.nextNcdIbDate ? (() => { const d = new Date(summary.nextNcdIbDate!); d.setHours(0,0,0,0); return d; })() : null;
    const dewormDate = summary?.nextDewormingDate ? (() => { const d = new Date(summary.nextDewormingDate!); d.setHours(0,0,0,0); return d; })() : null;
    const ncdDays = ncdDate ? Math.ceil((ncdDate.getTime() - today.getTime()) / 86400000) : null;
    const dewormDays = dewormDate ? Math.ceil((dewormDate.getTime() - today.getTime()) / 86400000) : null;

    const isOverdue = missed.length > 0 || (ncdDays !== null && ncdDays <= 0) || (dewormDays !== null && dewormDays <= 0);
    const isDueSoon = soon.length > 0 || (ncdDays !== null && ncdDays <= 14) || (dewormDays !== null && dewormDays <= 14);

    if (isOverdue) {
      playAlertAuto();
      sessionStorage.setItem("spf-vax-sound", "1");
    } else if (isDueSoon) {
      playWarningAuto();
      sessionStorage.setItem("spf-vax-sound", "1");
    }
    // Note: do NOT set the key when neither condition is true — allows future
    // loads to try again if the vaccination status later becomes overdue.
    vacSoundRef.current = true;
  }, [vaccines, loadingVaccines, loadingSummary, summary]);

  // Wait for flock type to be known before choosing which dashboard to render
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
        <BroilerDashboard />
      </Layout>
    );
  }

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
    totalCullRevenue: 0, totalPooRevenue: 0, totalRevenue: 0, netProfit: 0,
    costPerEgg: 0, suggestedPricePerEgg: 0, suggestedPricePerTray: 0,
    breakEvenPricePerTray: 0, mortalityRate: 0, currentLiveBirds: 0,
    flockAgeWeeks: 0, currentFeedPhase: "Pre Starter", dailyFeedRequirementKg: 0,
    projectedEggsPerDay: 0
  };

  const formatUGX = (val: number) => new Intl.NumberFormat('en-UG', { style: 'currency', currency: 'UGX', currencyDisplay: 'code', maximumFractionDigits: 0 }).format(val || 0);
  const formatNum = (val: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(val || 0);

  const _totalWeeks = data.flockAgeWeeks || 0;
  const totalDays   = Math.round(_totalWeeks * 7);
  const ageWeeks    = getFlockWeeks(totalDays);
  const ageDays     = totalDays % 7;
  const ageLabel    = formatFlockAge(totalDays);
  const lightingSchedule = getLayerLightingSchedule(activeFlock?.breed, totalDays);

  const financialData = [
    { name: 'Revenue', value: data.totalRevenue, fill: 'hsl(var(--primary))' },
    { name: 'Expenses', value: data.totalExpenses, fill: 'hsl(var(--accent))' },
    { name: 'Profit', value: data.netProfit, fill: data.netProfit >= 0 ? 'hsl(var(--primary))' : 'hsl(var(--destructive))' },
  ];

  return (
    <Layout>
      <div className="mb-8 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Farm Overview</h1>
          <p className="text-muted-foreground mt-2">{ageLabel} • {data.currentFeedPhase || "N/A"} Phase</p>
        </div>
        <div className="bg-card px-5 py-3 rounded-2xl shadow-md border border-green-200 flex items-center gap-4 relative overflow-hidden"
          style={{ boxShadow: '0 0 0 1px #bbf7d0, 0 4px 20px rgba(34,197,94,0.12)' }}>
          {/* Animated background pulse */}
          <div className="absolute inset-0 bg-gradient-to-r from-green-50/60 to-emerald-50/40 animate-pulse" style={{ animationDuration: '2.5s' }} />
          
          {/* Bird icon with heartbeat scale */}
          <div className="relative w-12 h-12 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0"
            style={{ animation: 'heartbeat 1.4s ease-in-out infinite' }}>
            <Bird className="text-green-600 w-6 h-6" style={{ animation: 'birdBounce 1.4s ease-in-out infinite' }} />
          </div>

          <div className="relative">
            {/* LIVE dot */}
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
              </span>
              <p className="text-[10px] text-green-600 font-bold uppercase tracking-widest">Live Birds</p>
            </div>
            <p className="text-2xl font-display font-bold text-green-700 leading-none">{formatNum(data.currentLiveBirds || 0)}</p>
          </div>

          <style>{`
            @keyframes heartbeat {
              0%, 100% { transform: scale(1); }
              14% { transform: scale(1.12); }
              28% { transform: scale(1); }
              42% { transform: scale(1.08); }
              56% { transform: scale(1); }
            }
            @keyframes birdBounce {
              0%, 100% { transform: translateY(0); }
              40% { transform: translateY(-2px); }
              60% { transform: translateY(0px); }
            }
          `}</style>
        </div>
      </div>

      {/* Tab strip */}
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

      {/* ══ OVERVIEW TAB ══════════════════════════════════════════════════════ */}
      {activeTab === "overview" && (<>

      {/* KPI Grid — hidden entirely for user role */}
      {!isUser && (() => {
        const totalEggsCollected  = dailyRecords.reduce((s, r) => s + (r.eggsCollected ?? 0), 0);
        const totalEggsBroken     = dailyRecords.reduce((s, r) => s + (r.brokenEggs ?? 0), 0);
        const regularEggsSold     = eggSalesData.filter((s: any) => !s.isBrokenEggsSale).reduce((s: number, r: any) => s + (r.eggsSold ?? 0), 0);
        const avail               = Math.max(0, totalEggsCollected - totalEggsBroken - regularEggsSold);
        const availEmpty = avail === 0;
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <MetricCard
              title="Total Revenue"
              value={formatUGX(data.totalRevenue)}
              icon={CircleDollarSign}
              subtitle="All invoiced sales incl. outstanding"
            />
            <MetricCard
              title="Total Expenses"
              value={formatUGX(data.totalExpenses)}
              icon={Wallet}
              subtitle={`Feed cost (ref): ${formatUGX(data.totalFeedCost)}`}
            />
            {/* Combined Eggs card */}
            <div className="bg-card rounded-2xl p-6 border border-border shadow-sm shadow-black/5 hover:shadow-md hover:scale-[1.03] active:scale-[0.98] transition-all duration-200">
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 rounded-xl bg-primary/10 text-primary">
                  <Egg className="w-6 h-6" />
                </div>
              </div>
              <div>
                <h4 className="text-muted-foreground text-sm font-medium">Total Eggs</h4>
                <p className="text-2xl font-bold font-display mt-1 text-foreground">{formatNum(data.totalActualEggs)}</p>
                <div className={`mt-2 text-xs font-semibold ${availEmpty ? "text-amber-600" : "text-green-700"}`}>
                  {avail.toLocaleString()} eggs available for sale
                  <span className="font-normal text-muted-foreground ml-1">({parseFloat((avail / 30).toFixed(1))} trays)</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Projected: {formatNum(Math.round(data.totalProjectedEggs || 0))}
                </p>
              </div>
            </div>
            <MetricCard
              title="Mortality Rate"
              value={`${formatNum((data.mortalityRate || 0) * 100)}%`}
              icon={AlertTriangle}
              trend={(data.mortalityRate || 0) > 0.05 ? "negative" : "neutral"}
              subtitle="Target < 5%"
            />
          </div>
        );
      })()}

      {/* Today at a Glance */}
      {(() => {
        const isLohmannSandy = activeFlock?.breed === "lohmann_sandy";
        // Expected bird weight (g) by week — exact values from Excel Feed Calculator sheet
        const weightByWeek: Record<number, number> = {
          0:60.5,1:60.5,2:120,3:175,4:245,5:341,6:440,7:541,8:630,9:720,
          10:810,11:901,12:1000,13:1095,14:1181,15:1265,16:1350,17:1425,
          18:1475,19:1535,20:1605,21:1660,22:1715,23:1745,24:1765,25:1780,
          26:1795,27:1805,28:1815,29:1825,30:1835,31:1845,32:1850,33:1858,
          34:1860,35:1863,36:1870,37:1870,38:1873,39:1873,40:1875,41:1880,
          42:1883,43:1883,44:1883,45:1885,46:1890,47:1890,48:1890,49:1890,
          50:1890,51:1895,52:1900,53:1900,54:1900,55:1905,56:1905,57:1910,
          58:1910,59:1910,60:1915,61:1915,62:1915,63:1915,64:1915,65:1915,
          66:1925,67:1925,68:1925,69:1925,70:1925,71:1930,72:1930,73:1930,
          74:1935,75:1935,76:1940,77:1940,78:1940,79:1940,80:1940,
        };
        const wKey = Math.min(ageWeeks, isLohmannSandy ? 100 : 80);
        const birdWeight = isLohmannSandy
          ? (data.expectedBodyWeightG ?? null)
          : (weightByWeek[wKey] ?? weightByWeek[80]);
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
            label: `Bird Weight — Week ${wKey}`,
            value: birdWeight == null
              ? "—"
              : birdWeight >= 1000
                ? `${(birdWeight / 1000).toFixed(3)} kg`
                : `${birdWeight} g`,
            sub: isLohmannSandy ? "LOHMANN Sandy guide average" : "Standard layer target",
            color: "text-green-600",
            bg: "bg-green-50",
            border: "border-green-200",
          },
          {
            icon: Lightbulb,
            label: "Lighting Schedule",
            value: `${lightingSchedule.targetHours} hrs/day`,
            sub: lightingSchedule.instruction,
            color: "text-sky-700",
            bg: "bg-sky-50",
            border: "border-sky-200",
          },
        ];

        return (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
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

      {!isUser && <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Pricing Strategy Card */}
        <div className="bg-gradient-to-br from-sidebar to-sidebar/80 rounded-2xl p-6 text-sidebar-foreground shadow-lg shadow-black/20 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sidebar-foreground/80 font-medium uppercase tracking-wider text-sm">Pricing Strategy</h3>
            <span className="text-sidebar-foreground/60 text-[10px] bg-sidebar-foreground/10 px-2 py-0.5 rounded-full font-medium">Full Cycle Projection</span>
          </div>

          {/* Suggested price — the main guidance number */}
          <div>
            <p className="text-sidebar-foreground/70 text-xs mb-1">
              Sell at minimum — {formatNum((data.profitMarginPct ?? 0.3) * 100)}% margin included
            </p>
            <p className="text-4xl font-display font-bold leading-none">{formatUGX(data.suggestedPricePerTray)}</p>
            <p className="text-sidebar-foreground/60 text-xs mt-1">per tray (30 eggs)</p>
          </div>

          <div className="border-t border-sidebar-foreground/20 pt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="text-sidebar-foreground/70 text-xs">Break-even / Tray</p>
              <p className="font-bold">{formatUGX(data.breakEvenPricePerTray)}</p>
              <p className="text-sidebar-foreground/50 text-[10px]">minimum to not lose money</p>
            </div>
            <div>
              <p className="text-sidebar-foreground/70 text-xs">Cost / Egg</p>
              <p className="font-bold">{formatUGX(data.costPerEgg)}</p>
              <p className="text-sidebar-foreground/50 text-[10px]">expenses ÷ projected cycle eggs</p>
            </div>
          </div>

          {/* Market comparison */}
          <div className="bg-sidebar-foreground/10 rounded-xl p-3 border border-sidebar-foreground/20">
            <div className="flex justify-between items-center">
              <p className="text-sidebar-foreground/80 text-xs font-medium uppercase tracking-wide">Market Price / Tray</p>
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

        {/* Financial Snapshot */}
        <div className="bg-card rounded-2xl p-6 border border-border shadow-sm lg:col-span-2 flex flex-col gap-4">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-display font-bold text-lg text-foreground">Financial Snapshot</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Revenue from eggs, culls & manure vs. all expenses</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Net Profit / Loss</p>
              <p className={`text-2xl font-display font-bold ${data.netProfit >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {formatUGX(data.netProfit)}
              </p>
            </div>
          </div>

          {(() => {
            const snapshotData = [
              { name: "Revenue", value: data.totalRevenue, color: "#10b981" },
              { name: "Expenses", value: data.totalExpenses, color: "#f97316" },
              { name: "Net P/L", value: data.netProfit, color: data.netProfit >= 0 ? "#059669" : "#ef4444" },
            ];
            const fmt = (v: number) => `${(v / 1000).toFixed(0)}K`;
            return (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={snapshotData} margin={{ top: 20, right: 16, left: 0, bottom: 0 }} barSize={48}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    axisLine={false} tickLine={false}
                    tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  />
                  <YAxis
                    axisLine={false} tickLine={false} width={44}
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    tickFormatter={fmt}
                  />
                  <Tooltip
                    formatter={(v: any) => [formatUGX(Number(v)), ""]}
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "0.75rem",
                      fontSize: 12,
                    }}
                    cursor={{ fill: "hsl(var(--muted))", radius: 6 }}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {snapshotData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} fillOpacity={0.85} />
                    ))}
                    <LabelList
                      dataKey="value"
                      position="top"
                      formatter={(v: any) => fmt(Number(v))}
                      style={{ fontSize: 11, fontWeight: 600, fill: "hsl(var(--foreground))" }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            );
          })()}
        </div>
      </div>}

      {/* Vaccination Schedule */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border bg-muted/20 flex items-center gap-3">
          <CalendarDays className="text-primary w-6 h-6" />
          <h3 className="font-display font-bold text-lg">Vaccination Calendar</h3>
        </div>
        <PushReminderBar />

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
                <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <button
                    onClick={() => playAlert()}
                    title="Tap to hear alert"
                    className="flex-shrink-0 p-1 rounded-lg hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
                  >
                    <BellRing className="w-5 h-5 text-red-500 animate-bounce" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-red-700">
                      {missed.length} missed vaccination{missed.length > 1 ? 's' : ''}
                    </p>
                    <p className="text-xs text-red-600 mt-0.5">{missed.map(v => v.vaccine).join(' · ')}</p>
                  </div>
                </div>
              )}
              {soon.length > 0 && (
                <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                  <button
                    onClick={() => playWarning()}
                    title="Tap to hear reminder"
                    className="flex-shrink-0 p-1 rounded-lg hover:bg-amber-100 active:scale-95 transition-all cursor-pointer"
                  >
                    <BellRing className="w-5 h-5 text-amber-500" />
                  </button>
                  <div className="flex-1 min-w-0">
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
                <div className={`flex items-center gap-3 rounded-xl px-4 py-3 border ${ncdDays <= 0 ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
                  <button
                    onClick={() => ncdDays <= 0 ? playAlert() : playWarning()}
                    title="Tap to hear reminder"
                    className={`flex-shrink-0 p-1 rounded-lg active:scale-95 transition-all cursor-pointer ${ncdDays <= 0 ? 'hover:bg-red-100' : 'hover:bg-amber-100'}`}
                  >
                    <BellRing className={`w-5 h-5 ${ncdDays <= 0 ? 'text-red-500 animate-bounce' : 'text-amber-500'}`} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold ${ncdDays <= 0 ? 'text-red-700' : 'text-amber-700'}`}>
                      Newcastle + Infectious Bronchitis — {ncdDays <= 0 ? 'due today!' : ncdDays === 1 ? 'due tomorrow' : `due in ${ncdDays} days`}
                    </p>
                    <p className={`text-xs mt-0.5 ${ncdDays <= 0 ? 'text-red-600' : 'text-amber-600'}`}>
                      Per vaccination schedule · Next dose: {format(ncdDate, 'MMM dd, yyyy')} · Coarse Spray / Drinking Water
                    </p>
                  </div>
                </div>
              )}
              {dewormSoon && dewormDays !== null && dewormDate && (
                <div className={`flex items-center gap-3 rounded-xl px-4 py-3 border ${dewormDays <= 0 ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
                  <button
                    onClick={() => dewormDays <= 0 ? playAlert() : playWarning()}
                    title="Tap to hear reminder"
                    className={`flex-shrink-0 p-1 rounded-lg active:scale-95 transition-all cursor-pointer ${dewormDays <= 0 ? 'hover:bg-red-100' : 'hover:bg-amber-100'}`}
                  >
                    <BellRing className={`w-5 h-5 ${dewormDays <= 0 ? 'text-red-500 animate-bounce' : 'text-amber-500'}`} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold ${dewormDays <= 0 ? 'text-red-700' : 'text-amber-700'}`}>
                      Deworming — {dewormDays <= 0 ? 'due today!' : dewormDays === 1 ? 'due tomorrow' : `due in ${dewormDays} days`}
                    </p>
                    <p className={`text-xs mt-0.5 ${dewormDays <= 0 ? 'text-red-600' : 'text-amber-600'}`}>
                      Per vaccination schedule · Next dose: {format(dewormDate, 'MMM dd, yyyy')} · Oral / Drinking Water
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        <div className="overflow-x-auto">
          <ListBox id="dashboard-1" label="vaccinations"><table className="w-full text-sm">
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
                        onClick={() => !isUser && handleToggleVaccine(v.id, v.done)}
                        disabled={isUser}
                        title={isUser ? "Only managers and admins can update vaccinations" : undefined}
                        className={`inline-flex items-center justify-center p-1 rounded-full transition-transform ${isUser ? "opacity-40 cursor-not-allowed" : "active:scale-95"}`}
                      >
                        {v.done ? (
                          <CheckCircle2 className="w-6 h-6 text-green-500" />
                        ) : (
                          <Circle className={`w-6 h-6 ${isUser ? "text-muted-foreground/30" : "text-muted-foreground/40 hover:text-primary"}`} />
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
          </table></ListBox>
        </div>
      </div>

      </>)} {/* end overview tab */}

      {/* ══ DAILY FEED TAB ══════════════════════════════════════════════════ */}
      {activeTab === "feed" && (() => {
        const birds = data.currentLiveBirds || 0;
        const todayWeeks = _totalWeeks;

        // ── Pick phase system based on active formula preset ──────────────────
        const preset = activeFlock?.feedFormulaPreset ?? "klc5";
        const isHendrix = preset.startsWith("hendrix");
        const phaseFunc = isHendrix ? hendrixFeedPhase : koudijsFeedPhase;
        const phaseMeta_ = isHendrix ? HENDRIX_PHASE_META : KOUDIJS_PHASE_META;

        const todayPhase = data.currentFeedPhase || phaseFunc(todayWeeks);
        const todayGPerBird = layerFeedPerBird(todayWeeks) * 1000;
        const todayKg = data.dailyFeedRequirementKg || 0;
        const phaseMeta = phaseMeta_[todayPhase] ?? Object.values(phaseMeta_)[1];

        const upcoming = Array.from({ length: 7 }, (_, i) => {
          const dayN = totalDays + i;
          const weeksN = dayN / 7;
          const phase = phaseFunc(weeksN);
          const gPerBird = layerFeedPerBird(weeksN) * 1000;
          const totalKg = layerFeedPerBird(weeksN) * birds;
          const dateObj = new Date();
          dateObj.setDate(dateObj.getDate() + i);
          const dateStr = format(dateObj, "d MMM");
          const feedType = (phaseMeta_[phase] ?? Object.values(phaseMeta_)[1]).feedType;
          return { dayN, weeksN, phase, gPerBird, totalKg, dateStr, feedType };
        });

        // Phase progress list — boundaries match formula startWeek/endWeek values
        const koudijsPhases = [
          { label: "Pre Starter", startW: 0,  endW: 1  },
          { label: "Starter",     startW: 1,  endW: 7  },
          { label: "Grower",      startW: 7,  endW: 11 },
          { label: "Developer",   startW: 11, endW: 18 },
          { label: "Pre Layer",   startW: 18, endW: 20 },
          { label: "Pre Peak",    startW: 20, endW: 29 },
          { label: "Layer 1",     startW: 29, endW: 46 },
          { label: "Layer 2",     startW: 46, endW: 80 },
        ];
        const hendrixPhases = [
          { label: "Chick",    startW: 0,  endW: 8  },
          { label: "Grower",   startW: 8,  endW: 17 },
          { label: "Pre-lay",  startW: 17, endW: 20 },
          { label: "Layer 1",  startW: 20, endW: 40 },
          { label: "Layer 2",  startW: 40, endW: 80 },
        ];
        const phases = (isHendrix ? hendrixPhases : koudijsPhases).map(ph => {
          const isDone    = todayWeeks >= ph.endW;
          const isActive  = todayWeeks >= ph.startW && todayWeeks < ph.endW;
          const weeksLeft = Math.max(0, ph.endW - Math.max(todayWeeks, ph.startW));
          const meta = phaseMeta_[ph.label] ?? Object.values(phaseMeta_)[0];
          return { ...ph, isDone, isActive, weeksLeft, meta };
        });

        return (
          <div className="space-y-6">
            {/* Today's feed card */}
            <div className={`${phaseMeta.bg} border ${phaseMeta.border} rounded-2xl p-5`}>
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <Wheat className={`w-5 h-5 ${phaseMeta.color}`} />
                <span className={`font-semibold ${phaseMeta.color}`}>
                  Today's Feed Requirement — {ageLabel}
                </span>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${phaseMeta.bg} ${phaseMeta.color} border ${phaseMeta.border}`}>
                  {todayPhase}
                </span>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full bg-white/60 ${phaseMeta.color} border ${phaseMeta.border}`}>
                  {phaseMeta.feedType}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white/70 rounded-xl p-3 text-center">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1">g / bird / day</p>
                  <p className={`text-2xl font-display font-bold ${phaseMeta.color}`}>{todayGPerBird.toFixed(0)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">grams</p>
                </div>
                <div className="bg-white/70 rounded-xl p-3 text-center">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1">Total Today</p>
                  <p className={`text-2xl font-display font-bold ${phaseMeta.color}`}>{todayKg.toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">kg for {birds.toLocaleString()} birds</p>
                </div>
                <div className="bg-white/70 rounded-xl p-3 text-center">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1">Bags (50kg)</p>
                  <p className={`text-2xl font-display font-bold ${phaseMeta.color}`}>{(todayKg / 50).toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">bags of 50 kg</p>
                </div>
              </div>
            </div>

            {/* 7-day schedule */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
              <div className="p-5 border-b border-border flex items-center gap-2">
                <Wheat className="w-5 h-5 text-primary" />
                <h3 className="font-display font-bold text-base">7-Day Feed Schedule</h3>
              </div>
              <div className="overflow-x-auto">
                <ListBox id="dashboard-2" label="feed schedule"><table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/40">
                      {["Date", "Day", "Phase", "Feed Type", "g/bird", "Total (kg)", "Bags (50kg)"].map(h => (
                        <th key={h} className={`px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide ${h === "Date" || h === "Phase" || h === "Feed Type" ? "text-left" : "text-right"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {upcoming.map((row, i) => {
                      const m = phaseMeta_[row.phase] ?? Object.values(phaseMeta_)[1];
                      return (
                        <tr key={row.dayN} className={i === 0 ? `${m.bg}` : "hover:bg-muted/20 transition-colors"}>
                          <td className="px-4 py-3 font-medium text-foreground">
                            {row.dateStr}{i === 0 && <span className="ml-2 text-xs font-bold text-primary">Today</span>}
                          </td>
                          <td className="px-4 py-3 text-right text-muted-foreground">{row.dayN + 1}</td>
                          <td className="px-4 py-3 text-left">
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${m.bg} ${m.color} border ${m.border}`}>{row.phase}</span>
                          </td>
                          <td className="px-4 py-3 text-left">
                            <span className="text-xs text-muted-foreground font-medium">{row.feedType}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-medium">{row.gPerBird.toFixed(0)} g</td>
                          <td className="px-4 py-3 text-right font-semibold">{row.totalKg.toFixed(1)} kg</td>
                          <td className="px-4 py-3 text-right text-muted-foreground">{(row.totalKg / 50).toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table></ListBox>
              </div>
            </div>

            {/* Phase progress */}
            <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
              <h3 className="font-display font-bold text-base mb-4">Feed Phase Progress</h3>
              <div className="space-y-3">
                {phases.map(ph => (
                  <div key={ph.label}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${ph.meta.bg} ${ph.meta.color} border ${ph.meta.border}`}>{ph.label}</span>
                        {ph.isActive && <span className="text-xs font-semibold text-primary animate-pulse">● Active</span>}
                        {ph.isDone  && <span className="text-xs text-muted-foreground">✓ Complete</span>}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {ph.isDone ? "Done" : ph.isActive ? `${ph.weeksLeft.toFixed(1)} wks left` : `${(ph.endW - ph.startW)} wks total`}
                      </span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${ph.isDone ? "bg-green-400" : ph.isActive ? "bg-primary" : "bg-muted-foreground/20"}`}
                        style={{ width: ph.isDone ? "100%" : ph.isActive ? `${Math.min(100, ((todayWeeks - ph.startW) / (ph.endW - ph.startW)) * 100).toFixed(0)}%` : "0%" }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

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
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm shadow-black/5 hover:shadow-md hover:scale-[1.03] active:scale-[0.98] transition-all duration-200">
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
