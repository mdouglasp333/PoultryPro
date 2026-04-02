import { 
  useGetFeedFormulation, 
  useUpdateFeedFormulation,
  useGetFlock,
  useGetSummary,
  useApplyFeedFormulaPreset,
  customFetch,
  FeedIngredient
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Save, AlertCircle, FlaskConical, Bird, ChevronDown, Check } from "lucide-react";
import { useAuth } from "@/lib/auth";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;

// ── Preset labels (mirrors backend FORMULA_PRESETS) ──────────────────────────
const PRESETS: Record<string, { label: string; description: string; color: string }> = {
  klc5:  { label: 'Koudijs KLC5%',  description: 'KLC 5 concentrate · variable batch sizes',   color: '#2d6a4f' },
  klc10: { label: 'Koudijs KLC10%', description: 'KLC 10 concentrate · 500 g/bird/day batches', color: '#1d4ed8' },
  klc20: { label: 'Koudijs KLC20%', description: 'KLC 20 concentrate · 250 g/bird/day batches', color: '#7c3aed' },
};

// ── Feed intake per bird per day (kg) indexed by DISPLAY week number ─────────
// Display week w = backend ageWeek w-1 (for w≥2). Rates sourced from Excel.
const DISPLAY_WEEK_FEED_RATES: number[] = [
  0.011, // w=0  Pre Starter
  0.011, // w=1  (Pre Starter tail — not used in phase loop)
  0.019, // w=2  Starter
  0.026, // w=3
  0.032, // w=4
  0.038, // w=5
  0.043, // w=6
  0.048, // w=7  Grower
  0.052, // w=8
  0.055, // w=9
  0.059, // w=10
  0.062, // w=11 Developer
  0.065, // w=12
  0.068, // w=13
  0.071, // w=14
  0.075, // w=15
  0.080, // w=16
  0.086, // w=17
  0.095, // w=18 Pre Layer
  0.101, // w=19
  0.105, // w=20 Pre Peak
  0.108, // w=21
  0.110, // w=22
  0.112, // w=23
  0.114, // w=24
  0.116, // w=25
  0.118, // w=26
  0.120, // w=27
  0.122, // w=28
  0.123, // w=29 Layer 1
  0.124, // w=30
];
function getFeedPerBirdKg(displayWeek: number): number {
  if (displayWeek < DISPLAY_WEEK_FEED_RATES.length) return DISPLAY_WEEK_FEED_RATES[displayWeek];
  return 0.125; // Layer 1 week 31+ and all Layer 2
}

// Total feed consumed per bird across [startWeek, calcEndWeek)
function phaseFeedPerBird(startWeek: number, endWeek: number): number {
  let total = 0;
  for (let w = startWeek; w < endWeek; w++) total += getFeedPerBirdKg(w) * 7;
  return total;
}

const fmt = (n: number) =>
  n >= 1000
    ? n.toLocaleString("en-UG", { maximumFractionDigits: 0 })
    : n.toLocaleString("en-UG", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

type PhaseKey = 'preStarter' | 'starter' | 'grower' | 'developer' | 'preLayer' | 'prePeak' | 'layer1' | 'layer2';
type StageGroup = 'chick' | 'growth' | 'prelay' | 'production';

interface PhaseDef {
  key:         PhaseKey;
  label:       string;
  startWeek:   number;
  endWeek:     number;   // inclusive display end week (shown in label)
  calcEndWeek: number;   // exclusive upper bound for feed calculation
  group:       StageGroup;
}

// ── Visual theme per stage group ─────────────────────────────────────────────
const GROUP_THEME: Record<StageGroup, {
  label:       string;
  rowBg:       string;   // inline style bg colour
  borderColor: string;   // left border accent
  pillBg:      string;   // badge bg
  pillText:    string;   // badge text
  pillBorder:  string;   // badge border
  feedColor:   string;   // total feed cell colour
}> = {
  chick: {
    label:       'Chick Phase',
    rowBg:       'rgba(251,191,36,0.07)',
    borderColor: '#F59E0B',
    pillBg:      '#FEF3C7',
    pillText:    '#92400E',
    pillBorder:  '#FCD34D',
    feedColor:   '#D97706',
  },
  growth: {
    label:       'Growth Phase',
    rowBg:       'rgba(59,130,246,0.06)',
    borderColor: '#3B82F6',
    pillBg:      '#EFF6FF',
    pillText:    '#1E40AF',
    pillBorder:  '#93C5FD',
    feedColor:   '#2563EB',
  },
  prelay: {
    label:       'Pre-Lay Phase',
    rowBg:       'rgba(139,92,246,0.06)',
    borderColor: '#8B5CF6',
    pillBg:      '#F5F3FF',
    pillText:    '#5B21B6',
    pillBorder:  '#C4B5FD',
    feedColor:   '#7C3AED',
  },
  production: {
    label:       'Production Phase',
    rowBg:       'rgba(61,107,80,0.07)',
    borderColor: '#3d6b50',
    pillBg:      '#ECFDF5',
    pillText:    '#064E3B',
    pillBorder:  '#6EE7B7',
    feedColor:   '#3d6b50',
  },
};

// Unique accent colour per ingredient row/column (cycles if more than 8)
const ING_COLORS = [
  '#E11D48', // rose
  '#D97706', // amber
  '#059669', // emerald
  '#2563EB', // blue
  '#7C3AED', // violet
  '#0891B2', // cyan
  '#DB2777', // pink
  '#65A30D', // lime
];

// ── Broiler Feed Data ─────────────────────────────────────────────────────────
const BROILER_PHASES = [
  {
    key: "starter",
    label: "Starter",
    days: "Day 1 – 14",
    dayStart: 1,
    dayEnd: 14,
    durationDays: 14,
    cpTarget: 22,
    meTarget: 3050,
    avgFeedGPerBirdDay: 30,  // grams per bird per day (average)
    color: "#F59E0B",
    bg: "rgba(251,191,36,0.07)",
    pillBg: "#FEF3C7",
    pillText: "#92400E",
  },
  {
    key: "grower",
    label: "Grower",
    days: "Day 15 – 28",
    dayStart: 15,
    dayEnd: 28,
    durationDays: 14,
    cpTarget: 20,
    meTarget: 3150,
    avgFeedGPerBirdDay: 90,
    color: "#3B82F6",
    bg: "rgba(59,130,246,0.06)",
    pillBg: "#EFF6FF",
    pillText: "#1E40AF",
  },
  {
    key: "finisher",
    label: "Finisher",
    days: "Day 29 – 42",
    dayStart: 29,
    dayEnd: 42,
    durationDays: 14,
    cpTarget: 18,
    meTarget: 3200,
    avgFeedGPerBirdDay: 150,
    color: "#10B981",
    bg: "rgba(16,185,129,0.06)",
    pillBg: "#ECFDF5",
    pillText: "#064E3B",
  },
];

// Ugachick/Koudijs/Hendrix standard broiler rations (per 100 kg mix)
const BROILER_FORMULAS: Record<string, Array<{ ingredient: string; ugachick: number; koudijs: number; hendrix: number }>> = {
  starter: [
    { ingredient: "Whole Maize",          ugachick: 60.0, koudijs: 58.0, hendrix: 57.0 },
    { ingredient: "Soya Bean Meal (48%)", ugachick: 28.0, koudijs: 26.0, hendrix: 25.0 },
    { ingredient: "Fishmeal (65% CP)",    ugachick:  5.0, koudijs:  6.0, hendrix:  7.0 },
    { ingredient: "Wheat Bran",           ugachick:  3.0, koudijs:  3.5, hendrix:  3.0 },
    { ingredient: "Concentrate Premix",   ugachick:  2.0, koudijs:  4.0, hendrix:  5.0 },
    { ingredient: "Limestone",            ugachick:  1.0, koudijs:  1.0, hendrix:  1.5 },
    { ingredient: "Dicalcium Phosphate",  ugachick:  0.5, koudijs:  1.0, hendrix:  1.0 },
    { ingredient: "Salt",                 ugachick:  0.3, koudijs:  0.3, hendrix:  0.3 },
    { ingredient: "DL-Methionine",        ugachick:  0.2, koudijs:  0.2, hendrix:  0.2 },
  ],
  grower: [
    { ingredient: "Whole Maize",          ugachick: 63.0, koudijs: 61.0, hendrix: 60.0 },
    { ingredient: "Soya Bean Meal (48%)", ugachick: 24.0, koudijs: 22.0, hendrix: 21.0 },
    { ingredient: "Fishmeal (65% CP)",    ugachick:  3.0, koudijs:  4.0, hendrix:  5.0 },
    { ingredient: "Wheat Bran",           ugachick:  6.0, koudijs:  7.0, hendrix:  7.5 },
    { ingredient: "Concentrate Premix",   ugachick:  2.0, koudijs:  3.5, hendrix:  4.0 },
    { ingredient: "Limestone",            ugachick:  1.0, koudijs:  1.0, hendrix:  1.0 },
    { ingredient: "Dicalcium Phosphate",  ugachick:  0.5, koudijs:  1.0, hendrix:  1.0 },
    { ingredient: "Salt",                 ugachick:  0.3, koudijs:  0.3, hendrix:  0.3 },
    { ingredient: "DL-Methionine",        ugachick:  0.2, koudijs:  0.2, hendrix:  0.2 },
  ],
  finisher: [
    { ingredient: "Whole Maize",          ugachick: 65.0, koudijs: 63.5, hendrix: 62.0 },
    { ingredient: "Soya Bean Meal (48%)", ugachick: 21.0, koudijs: 19.0, hendrix: 19.5 },
    { ingredient: "Fishmeal (65% CP)",    ugachick:  2.0, koudijs:  3.0, hendrix:  3.5 },
    { ingredient: "Wheat Bran",           ugachick:  8.0, koudijs:  9.0, hendrix:  9.0 },
    { ingredient: "Concentrate Premix",   ugachick:  2.0, koudijs:  3.0, hendrix:  3.5 },
    { ingredient: "Limestone",            ugachick:  1.0, koudijs:  1.0, hendrix:  1.0 },
    { ingredient: "Dicalcium Phosphate",  ugachick:  0.5, koudijs:  1.0, hendrix:  1.0 },
    { ingredient: "Salt",                 ugachick:  0.3, koudijs:  0.3, hendrix:  0.3 },
    { ingredient: "DL-Methionine",        ugachick:  0.2, koudijs:  0.2, hendrix:  0.2 },
  ],
};

// ── Koudijs KBC30/35 Broken formula (per bag) ───────────────────────────────
const KOUDIJS_PHASES = [
  { key: "preStarter", label: "Pre-Starter",  days: "0 – 7 Days",  color: "#8B5CF6", bg: "rgba(139,92,246,0.07)", pillBg: "#EDE9FE", pillText: "#4C1D95" },
  { key: "starter",    label: "Starter",       days: "8 – 17 Days", color: "#F59E0B", bg: "rgba(251,191,36,0.07)", pillBg: "#FEF3C7", pillText: "#92400E" },
  { key: "grower",     label: "Grower",        days: "18 – 32 Days",color: "#3B82F6", bg: "rgba(59,130,246,0.06)", pillBg: "#EFF6FF", pillText: "#1E40AF" },
  { key: "finisher",   label: "Finisher",      days: "33 Days–End", color: "#10B981", bg: "rgba(16,185,129,0.06)", pillBg: "#ECFDF5", pillText: "#064E3B" },
];
const KOUDIJS_FORMULA: Record<string, { ingredient: string; kg: number | null; note?: string; gPerBird?: number }[]> = {
  preStarter: [
    { ingredient: "Galdus Pre-Starter", kg: null, note: "134 g / bird", gPerBird: 134 },
    { ingredient: "KBC 30",             kg: null },
    { ingredient: "Broken Maize",       kg: null },
    { ingredient: "Bran",               kg: null },
  ],
  starter: [
    { ingredient: "Galdus Pre-Starter", kg: null },
    { ingredient: "KBC 30",             kg: 50 },
    { ingredient: "Broken Maize",       kg: 100 },
    { ingredient: "Bran",               kg: null },
  ],
  grower: [
    { ingredient: "Galdus Pre-Starter", kg: null },
    { ingredient: "KBC 30",             kg: 50 },
    { ingredient: "Broken Maize",       kg: 120 },
    { ingredient: "Bran",               kg: null },
  ],
  finisher: [
    { ingredient: "Galdus Pre-Starter", kg: null },
    { ingredient: "KBC 30",             kg: 50 },
    { ingredient: "Broken Maize",       kg: 135 },
    { ingredient: "Bran",               kg: null },
  ],
};
const KOUDIJS_INGREDIENTS = ["Galdus Pre-Starter", "KBC 30", "Broken Maize"];
const KOUDIJS_DEFAULT_PRICES: Record<string, string> = { "Galdus Pre-Starter": "4400" };
const KOUDIJS_BAG_TOTALS: Record<string, number | null> = { preStarter: null, starter: 150, grower: 170, finisher: 185 };
// ─────────────────────────────────────────────────────────────────────────────

// Ugachick daily broiler feed intake schedule (g/bird/day)
const BROILER_DAILY_INTAKE = [
  { day: 1, g: 10 }, { day: 2, g: 12 }, { day: 3, g: 15 }, { day: 4, g: 18 }, { day: 5, g: 20 },
  { day: 6, g: 23 }, { day: 7, g: 25 }, { day: 8, g: 28 }, { day: 9, g: 32 }, { day: 10, g: 35 },
  { day: 11, g: 38 }, { day: 12, g: 40 }, { day: 13, g: 42 }, { day: 14, g: 45 },
  { day: 15, g: 50 }, { day: 16, g: 58 }, { day: 17, g: 65 }, { day: 18, g: 72 }, { day: 19, g: 79 },
  { day: 20, g: 85 }, { day: 21, g: 90 }, { day: 22, g: 95 }, { day: 23, g: 100 }, { day: 24, g: 105 },
  { day: 25, g: 108 }, { day: 26, g: 110 }, { day: 27, g: 112 }, { day: 28, g: 115 },
  { day: 29, g: 120 }, { day: 30, g: 125 }, { day: 31, g: 130 }, { day: 32, g: 133 }, { day: 33, g: 136 },
  { day: 34, g: 139 }, { day: 35, g: 141 }, { day: 36, g: 145 }, { day: 37, g: 148 }, { day: 38, g: 150 },
  { day: 39, g: 152 }, { day: 40, g: 154 }, { day: 41, g: 156 }, { day: 42, g: 158 },
];

type BroilerFormulaKey = "ugachick" | "koudijs" | "hendrix";

// All unique ingredients shared across broiler phases
const BROILER_INGREDIENTS = [
  "Whole Maize",
  "Soya Bean Meal (48%)",
  "Fishmeal (65% CP)",
  "Wheat Bran",
  "Concentrate Premix",
  "Limestone",
  "Dicalcium Phosphate",
  "Salt",
  "DL-Methionine",
];

const STORAGE_KEY = "broiler_ingredient_prices";

function BroilerFeedFormulationView({ flock }: { flock: any }) {
  const [selectedFormula, setSelectedFormula] = useState<BroilerFormulaKey>(
    () => (localStorage.getItem("broiler_selected_formula") as BroilerFormulaKey) ?? "ugachick"
  );

  const changeFormula = (f: BroilerFormulaKey) => {
    setSelectedFormula(f);
    localStorage.setItem("broiler_selected_formula", f);
  };
  const [flockAgeDays, setFlockAgeDays] = useState(0);

  // Fetch live bird count directly from the broiler summary (birdsAlive = start − deaths)
  const { data: broilerSummary } = useQuery({
    queryKey: ["broiler-summary"],
    queryFn: () => customFetch<{ birdsAlive: number }>("/api/broiler-summary"),
    staleTime: 30_000,
  });

  // Ingredient prices in UGX per kg — persisted to localStorage
  const [ingredientPrices, setIngredientPrices] = useState<Record<string, string>>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const base = stored ? JSON.parse(stored) : {};
      // Seed Koudijs default prices if not already set by the user
      const merged = { ...KOUDIJS_DEFAULT_PRICES, ...base };
      return merged;
    } catch {}
    return { ...KOUDIJS_DEFAULT_PRICES };
  });

  const updatePrice = (ingredient: string, value: string) => {
    setIngredientPrices(prev => {
      const next = { ...prev, [ingredient]: value };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (!flock?.startDate) return;
    const start = new Date(flock.startDate);
    const today = new Date();
    start.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    setFlockAgeDays(Math.max(0, Math.floor((today.getTime() - start.getTime()) / 86400000)));
  }, [flock?.startDate]);

  const startingBirds = flock?.numberOfBirds || 0;
  // birdsAlive from broiler summary = start − total recorded deaths (server-computed)
  const currentBirds  = broilerSummary?.birdsAlive ?? startingBirds;

  const phaseReqs = BROILER_PHASES.map(ph => {
    const isDone     = flockAgeDays > ph.dayEnd;
    const inPhaseNow = flockAgeDays >= ph.dayStart && flockAgeDays <= ph.dayEnd;
    // Completed phases are frozen to the starting-flock count so historical
    // feed estimates don't shift when birds are later lost or sold.
    const birdsForPhase  = isDone ? startingBirds : currentBirds;
    const totalGPerBird = BROILER_DAILY_INTAKE
      .filter(d => d.day >= ph.dayStart && d.day <= ph.dayEnd)
      .reduce((s, d) => s + d.g, 0);
    const totalKgFlock = (totalGPerBird / 1000) * birdsForPhase;
    const todayGrams = inPhaseNow
      ? (BROILER_DAILY_INTAKE.find(d => d.day === flockAgeDays)?.g ?? ph.avgFeedGPerBirdDay)
      : null;
    return { ...ph, totalGPerBird, totalKgFlock, inPhaseNow, isDone, todayGrams, birdsForPhase };
  });

  const grandTotalKg = phaseReqs.reduce((s, r) => s + r.totalKgFlock, 0);

  return (
    <Layout>
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 text-xs font-bold uppercase tracking-wide">
                🍗 Broiler
              </span>
              <span className="text-xs text-muted-foreground">Day {flockAgeDays}</span>
            </div>
            <h1 className="text-3xl font-display font-bold text-foreground">Broiler Feed Formulation</h1>
            <p className="text-muted-foreground mt-1">
              Standard Ugachick / Koudijs / Hendrix broiler rations — {currentBirds.toLocaleString()} live birds
            </p>
          </div>
          {/* Formula selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Formula standard:</span>
            <div className="flex rounded-xl overflow-hidden border border-border">
              {(["ugachick", "koudijs", "hendrix"] as BroilerFormulaKey[]).map(f => (
                <button
                  key={f}
                  onClick={() => changeFormula(f)}
                  className={`px-3.5 py-1.5 text-xs font-bold capitalize transition-colors ${selectedFormula === f ? "bg-orange-500 text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}
                >
                  {f === "ugachick" ? "Ugachick" : f === "koudijs" ? "Koudijs" : "Hendrix"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Phase requirement cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {phaseReqs.map(ph => (
            <div
              key={ph.key}
              className={`rounded-2xl border p-5 shadow-sm transition-all ${ph.inPhaseNow ? "ring-2 ring-orange-400 border-orange-300" : "border-border"}`}
              style={{ background: ph.bg }}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ background: ph.pillBg, color: ph.pillText }}>
                  {ph.label}
                </span>
                {ph.inPhaseNow && <span className="text-xs font-bold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-full">◉ Active</span>}
                {ph.isDone && <span className="text-xs text-emerald-600 font-bold">✓ Done</span>}
              </div>
              <p className="text-xs text-muted-foreground mb-2">{ph.days} · {ph.durationDays} days</p>
              <p className="text-2xl font-display font-bold text-foreground mb-0.5">
                {ph.totalKgFlock > 0 ? `${Math.round(ph.totalKgFlock).toLocaleString()} kg` : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                for {ph.birdsForPhase.toLocaleString()} birds
                {ph.isDone && startingBirds !== currentBirds && (
                  <span className="ml-1 text-amber-600">(locked at start)</span>
                )}
              </p>
              {ph.todayGrams != null && (
                <div className="mt-3 pt-3 border-t border-border/50">
                  <p className="text-xs font-semibold text-orange-700">Today (Day {flockAgeDays}): {ph.todayGrams}g/bird = {Math.round((ph.todayGrams / 1000) * ph.birdsForPhase).toLocaleString()} kg total</p>
                </div>
              )}
              <div className="mt-3 space-y-0.5 text-xs text-muted-foreground">
                <div className="flex justify-between"><span>Target CP</span><span className="font-semibold">{ph.cpTarget}%</span></div>
                <div className="flex justify-between"><span>ME Target</span><span className="font-semibold">{ph.meTarget} kcal/kg</span></div>
                <div className="flex justify-between"><span>Per bird (phase)</span><span className="font-semibold">{(ph.totalGPerBird / 1000).toFixed(2)} kg</span></div>
              </div>
            </div>
          ))}
        </div>

        {/* Grand total */}
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 mb-8 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-orange-800">Total Feed for Full Cycle (Day 1–42)</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {startingBirds !== currentBirds
                ? `Completed phases: ${startingBirds.toLocaleString()} birds (start) · Active/future: ${currentBirds.toLocaleString()} birds (live)`
                : `Based on ${currentBirds.toLocaleString()} birds`}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-display font-bold text-orange-700">{Math.round(grandTotalKg).toLocaleString()} kg</p>
            <p className="text-xs text-muted-foreground">{currentBirds > 0 ? (grandTotalKg / currentBirds).toFixed(2) : "—"} kg/bird (live)</p>
          </div>
        </div>

        {/* Unified formula + cost table */}
        {(() => {
          const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;

          // ── Koudijs-specific table ──────────────────────────────────────────
          if (selectedFormula === "koudijs") {
            const ingList = ["Galdus Pre-Starter", "KBC 30", "Broken Maize", "Bran"];
            const anyPricedK = KOUDIJS_INGREDIENTS.some(ing => Number(ingredientPrices[ing]) > 0);
            const ingColors = ["#8B5CF6", "#F59E0B", "#F97316", "#6B7280"];

            // Cost per bag (for phases that have a bag total)
            const koudijsBagCosts = KOUDIJS_PHASES.map(ph => {
              const bagTotal = KOUDIJS_BAG_TOTALS[ph.key];
              if (!bagTotal) return { ...ph, bagTotal: null, costPerBag: null, costPerKg: null };
              const rows = KOUDIJS_FORMULA[ph.key];
              const costPerBag = rows.reduce((sum, r) => {
                if (r.kg == null) return sum;
                const price = Number(ingredientPrices[r.ingredient]) || 0;
                return sum + r.kg * price;
              }, 0);
              const costPerKg = costPerBag / bagTotal;
              return { ...ph, bagTotal, costPerBag, costPerKg };
            });

            return (
              <>
                {/* Pre-Starter callout */}
                <div className="flex items-start gap-3 bg-violet-50 border border-violet-200 rounded-2xl px-5 py-4 mb-6">
                  <span className="text-violet-500 text-lg mt-0.5">💊</span>
                  <div>
                    <p className="text-sm font-bold text-violet-800">Pre-Starter (Day 0 – 7)</p>
                    <p className="text-xs text-violet-700 mt-0.5">
                      Use <span className="font-semibold">Galdus Pre-Starter</span> at <span className="font-semibold">134 g / bird</span> for the first 7 days.
                      Switch to Starter mix (KBC 30 + Broken Maize) from Day 8.
                    </p>
                  </div>
                </div>

                {/* Koudijs formula table */}
                <div className="overflow-x-auto rounded-2xl border border-border shadow-sm mb-6">
                  <table className="w-full min-w-[600px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b-2 border-border">
                        <th className="sticky left-0 z-[35] bg-card text-left px-4 py-3 font-bold text-foreground" style={{ boxShadow: '1px 0 6px 0 hsl(var(--border))' }}>
                          Ingredients
                        </th>
                        <th className="px-3 py-3 text-center font-semibold text-muted-foreground whitespace-nowrap" style={{ background: 'hsl(var(--muted))', minWidth: 100 }}>
                          Price / kg<br /><span className="font-normal text-xs">(UGX)</span>
                        </th>
                        {KOUDIJS_PHASES.map(ph => (
                          <th
                            key={ph.key}
                            className="text-center text-xs font-bold uppercase tracking-wide px-3 py-3 border-x"
                            style={{ background: ph.pillBg, color: ph.pillText, borderColor: `${ph.color}40`, borderBottomWidth: 3, borderBottomColor: ph.color, minWidth: 110 }}
                          >
                            <span className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ background: ph.color }} />
                            {ph.label}
                            <div className="text-xs font-normal opacity-70 normal-case tracking-normal mt-0.5">{ph.days}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {ingList.map((ing, i) => {
                        const ingColor = ingColors[i];
                        const pricePerKg = Number(ingredientPrices[ing]) || 0;
                        const isEven = i % 2 === 0;
                        const rowBg = isEven ? 'hsl(var(--card))' : 'hsl(var(--muted) / 0.18)';
                        return (
                          <tr key={ing} className="border-b border-border/40 hover:brightness-95">
                            <td className="sticky left-0 z-10 px-4 py-3 font-semibold text-foreground" style={{ background: rowBg, borderLeft: `4px solid ${ingColor}`, boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                              <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: ingColor }} />
                                {ing}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-center" style={{ background: 'hsl(var(--muted) / 0.25)' }}>
                              {KOUDIJS_INGREDIENTS.includes(ing) ? (
                                <input
                                  type="number" min={0} placeholder="0"
                                  value={ingredientPrices[ing] ?? ""}
                                  onChange={e => updatePrice(ing, e.target.value)}
                                  className="w-28 px-2 py-1 border border-border rounded-lg text-sm outline-none text-center focus:border-amber-400 bg-background"
                                />
                              ) : <span className="text-muted-foreground">—</span>}
                            </td>
                            {KOUDIJS_PHASES.map(ph => {
                              const row = KOUDIJS_FORMULA[ph.key]?.find(r => r.ingredient === ing);
                              const kg = row?.kg ?? null;
                              const note = row?.note ?? null;
                              const gPerBird = row?.gPerBird ?? null;
                              const cost = kg != null && pricePerKg > 0 ? kg * pricePerKg : null;
                              const costPerBird = gPerBird != null && pricePerKg > 0
                                ? (gPerBird / 1000) * pricePerKg : null;
                              const hasBg = kg != null || gPerBird != null;
                              return (
                                <td key={ph.key} className="px-3 py-2.5 text-center border-x" style={{ background: hasBg ? ph.bg : 'transparent', borderColor: `${ph.color}22` }}>
                                  {note ? (
                                    <>
                                      <div className="text-xs font-semibold text-violet-700">{note}</div>
                                      {costPerBird != null && (
                                        <div className="text-xs mt-0.5 text-violet-500 font-medium">{UGX(costPerBird)}/bird</div>
                                      )}
                                    </>
                                  ) : kg != null ? (
                                    <>
                                      <div className="font-bold text-foreground">{kg} kg</div>
                                      {cost != null && <div className="text-xs mt-0.5" style={{ color: ph.color }}>{UGX(cost)}</div>}
                                    </>
                                  ) : (
                                    <span className="text-muted-foreground/40 text-xs">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-muted/30 border-t-2 border-border font-bold">
                        <td className="sticky left-0 z-10 px-4 py-3 font-bold text-foreground bg-muted/30" style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                          TOTAL (per bag)
                        </td>
                        <td className="px-3 py-3 text-center text-muted-foreground" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                        {koudijsBagCosts.map(ph => (
                          <td key={ph.key} className="px-3 py-3 text-center border-x font-bold" style={{ color: ph.color, borderColor: `${ph.color}22` }}>
                            {ph.bagTotal ? (
                              <>
                                <div>{ph.bagTotal} Kg</div>
                                {anyPricedK && ph.costPerBag! > 0 && (
                                  <div className="text-xs font-normal text-amber-700 mt-0.5">{UGX(ph.costPerBag!)}/bag</div>
                                )}
                              </>
                            ) : "—"}
                          </td>
                        ))}
                      </tr>
                      {anyPricedK && (
                        <tr className="border-t border-border/60" style={{ background: 'rgba(251,191,36,0.06)' }}>
                          <td className="sticky left-0 z-10 px-4 py-2.5 text-sm font-semibold text-amber-800 bg-amber-50/60 italic" style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                            Cost / kg of mix
                          </td>
                          <td className="px-3 py-2.5 text-center" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                          {koudijsBagCosts.map(ph => (
                            <td key={ph.key} className="px-3 py-2.5 text-center border-x text-xs font-medium text-amber-600 italic" style={{ borderColor: `${ph.color}22` }}>
                              {ph.costPerKg ? UGX(ph.costPerKg) : "—"}
                            </td>
                          ))}
                        </tr>
                      )}
                      <tr className="border-t border-border/60 bg-muted/20">
                        <td className="sticky left-0 z-10 px-4 py-2 text-xs font-medium text-muted-foreground bg-muted/20" style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                          Total feed for flock
                        </td>
                        <td className="px-3 py-2 text-center" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                        {KOUDIJS_PHASES.map(ph => {
                          // Pre-starter: Galdus at 134 g/bird × starting birds
                          if (ph.key === "preStarter") {
                            const totalKg = (134 / 1000) * startingBirds;
                            const priceGaldus = Number(ingredientPrices["Galdus Pre-Starter"]) || 0;
                            const totalCost = priceGaldus > 0 ? totalKg * priceGaldus : null;
                            return (
                              <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-semibold text-muted-foreground" style={{ borderColor: `${ph.color}22` }}>
                                <div>{totalKg.toFixed(1)} kg</div>
                                <div className="text-violet-500 text-[10px] mt-0.5">{startingBirds.toLocaleString()} birds × 134 g</div>
                                {totalCost != null && <div className="text-amber-600 font-bold mt-0.5">{UGX(totalCost)}</div>}
                              </td>
                            );
                          }
                          const req = phaseReqs.find(r => r.key === ph.key);
                          const bc = koudijsBagCosts.find(b => b.key === ph.key);
                          const totalKg = req?.totalKgFlock ?? null;
                          const totalCost = bc?.costPerKg && totalKg ? bc.costPerKg * totalKg : null;
                          return (
                            <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-semibold text-muted-foreground" style={{ borderColor: `${ph.color}22` }}>
                              {totalKg != null && totalKg > 0 ? (
                                <>
                                  <div>{Math.round(totalKg).toLocaleString()} kg</div>
                                  {totalCost && <div className="text-amber-600 font-bold">{UGX(totalCost)}</div>}
                                </>
                              ) : "—"}
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            );
          }

          // ── Ugachick / Hendrix table (unchanged) ───────────────────────────
          const anyPriced = BROILER_INGREDIENTS.some(ing => Number(ingredientPrices[ing]) > 0);
          const allPriced = BROILER_INGREDIENTS.every(ing => Number(ingredientPrices[ing]) > 0);

          const phaseCosts = BROILER_PHASES.map(ph => {
            const formula = BROILER_FORMULAS[ph.key];
            const costPer100kg = formula.reduce((sum, row) => {
              const kg = row[selectedFormula];
              const price = Number(ingredientPrices[row.ingredient]) || 0;
              return sum + (kg * price);
            }, 0);
            const costPerKg = costPer100kg / 100;
            const req = phaseReqs.find(r => r.key === ph.key)!;
            const totalPhaseCost = costPerKg * req.totalKgFlock;
            return { ...ph, costPer100kg, costPerKg, totalPhaseCost, totalKgFlock: req.totalKgFlock };
          });

          const grandTotalFeedCost = phaseCosts.reduce((s, p) => s + p.totalPhaseCost, 0);

          return (
            <>
              {/* Grand total cost banner when all prices entered */}
              {allPriced && grandTotalFeedCost > 0 && (
                <div className="flex items-center justify-between px-5 py-4 rounded-2xl bg-amber-50 border border-amber-200">
                  <div>
                    <p className="text-sm font-bold text-amber-800">Estimated Total Feed Cost (Full Cycle)</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {selectedFormula === "ugachick" ? "Ugachick" : selectedFormula === "koudijs" ? "Koudijs" : "Hendrix"} formula · {Math.round(grandTotalKg).toLocaleString()} kg total feed
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-display font-bold text-amber-700">{UGX(grandTotalFeedCost)}</p>
                    <p className="text-xs text-muted-foreground">{currentBirds > 0 ? `${UGX(grandTotalFeedCost / currentBirds)}/bird (live)` : ""}</p>
                  </div>
                </div>
              )}

              {/* Single unified table */}
              <div className="overflow-x-auto rounded-2xl border border-border shadow-sm">
                <table className="w-full min-w-[700px] border-collapse text-sm">
                  <thead>
                    {/* Group header row */}
                    <tr>
                      <th
                        colSpan={2}
                        className="sticky left-0 z-[35] bg-card border-b border-border px-4 py-2 text-left text-xs font-semibold text-muted-foreground"
                        style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                      />
                      {BROILER_PHASES.map(ph => (
                        <th
                          key={ph.key}
                          className="text-center text-xs font-bold uppercase tracking-widest px-3 py-2 border-b border-x"
                          style={{ background: ph.pillBg, color: ph.pillText, borderColor: ph.pillBg, zIndex: 24 }}
                        >
                          <span className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ background: ph.color }} />
                          {ph.label}
                          <div className="text-xs font-normal opacity-70 normal-case tracking-normal">{ph.days}</div>
                        </th>
                      ))}
                    </tr>
                    {/* Column header row */}
                    <tr className="border-b-2 border-border">
                      <th
                        className="sticky left-0 z-[35] bg-card text-left px-4 py-3 font-bold text-foreground"
                        style={{ boxShadow: '1px 0 6px 0 hsl(var(--border))' }}
                      >
                        Ingredient
                      </th>
                      <th
                        className="z-[24] px-3 py-3 text-center font-semibold text-muted-foreground whitespace-nowrap"
                        style={{ background: 'hsl(var(--muted))', boxShadow: '0 3px 8px -2px rgba(0,0,0,0.12)' }}
                      >
                        Price / kg<br /><span className="font-normal text-xs">(UGX)</span>
                      </th>
                      {BROILER_PHASES.map(ph => (
                        <th
                          key={ph.key}
                          className="z-[24] px-3 py-3 text-center font-bold whitespace-nowrap border-x"
                          style={{
                            background: ph.pillBg,
                            color: ph.pillText,
                            borderColor: `${ph.color}40`,
                            borderBottomWidth: '3px',
                            borderBottomColor: ph.color,
                            boxShadow: '0 3px 8px -2px rgba(0,0,0,0.12)',
                          }}
                        >
                          kg / 100 kg mix
                          <div className="text-xs font-normal opacity-60">
                            {selectedFormula === "ugachick" ? "Ugachick" : selectedFormula === "koudijs" ? "Koudijs" : "Hendrix"}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {BROILER_INGREDIENTS.map((ing, i) => {
                      const ingColor = ING_COLORS[i % ING_COLORS.length];
                      const pricePerKg = Number(ingredientPrices[ing]) || 0;
                      const isEven = i % 2 === 0;
                      const rowBaseBg = isEven ? 'hsl(var(--card))' : 'hsl(var(--muted) / 0.18)';
                      return (
                        <tr key={ing} className="border-b border-border/40 transition-colors hover:brightness-95">
                          <td
                            className="sticky left-0 z-10 px-4 py-3 font-semibold text-foreground"
                            style={{
                              background: rowBaseBg,
                              borderLeft: `4px solid ${ingColor}`,
                              boxShadow: '1px 0 0 0 hsl(var(--border))',
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: ingColor }} />
                              {ing}
                            </div>
                          </td>
                          <td
                            className="px-3 py-3 text-center"
                            style={{ background: 'hsl(var(--muted) / 0.25)' }}
                          >
                            <input
                              type="number"
                              min={0}
                              placeholder="0"
                              value={ingredientPrices[ing] ?? ""}
                              onChange={e => updatePrice(ing, e.target.value)}
                              className="w-28 px-2 py-1 border border-border rounded-lg text-sm outline-none text-center focus:border-amber-400 bg-background"
                            />
                          </td>
                          {BROILER_PHASES.map(ph => {
                            const row = BROILER_FORMULAS[ph.key].find(r => r.ingredient === ing);
                            const kgPer100 = row ? row[selectedFormula] : 0;
                            const cost = pricePerKg > 0 && kgPer100 > 0 ? kgPer100 * pricePerKg : null;
                            return (
                              <td
                                key={ph.key}
                                className="px-3 py-2.5 text-center border-x"
                                style={{ background: kgPer100 > 0 ? ph.bg : 'transparent', borderColor: `${ph.color}22` }}
                              >
                                <div className="font-bold text-foreground text-sm">{kgPer100 > 0 ? `${kgPer100.toFixed(1)} kg` : "—"}</div>
                                {cost !== null && (
                                  <div className="text-xs mt-0.5" style={{ color: ph.color }}>{UGX(cost)}</div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    {/* Total kg/100kg row */}
                    <tr className="bg-muted/30 border-t-2 border-border font-bold">
                      <td
                        className="sticky left-0 z-10 px-4 py-3 font-bold text-foreground bg-muted/30"
                        style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                      >
                        Total (kg / 100 kg)
                      </td>
                      <td className="px-3 py-3 text-center text-muted-foreground" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                      {BROILER_PHASES.map(ph => {
                        const total = BROILER_FORMULAS[ph.key].reduce((s, r) => s + r[selectedFormula], 0);
                        return (
                          <td key={ph.key} className="px-3 py-3 text-center border-x font-bold" style={{ color: ph.color, borderColor: `${ph.color}22` }}>
                            {total.toFixed(1)} kg
                          </td>
                        );
                      })}
                    </tr>
                    {/* Cost per 100kg row */}
                    {anyPriced && (
                      <tr className="border-t border-border/60" style={{ background: 'rgba(251,191,36,0.06)' }}>
                        <td
                          className="sticky left-0 z-10 px-4 py-2.5 text-sm font-semibold text-amber-800 bg-amber-50/60"
                          style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                        >
                          Cost / 100 kg batch
                        </td>
                        <td className="px-3 py-2.5 text-center" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                        {phaseCosts.map(ph => (
                          <td key={ph.key} className="px-3 py-2.5 text-center border-x font-bold text-amber-700 text-sm" style={{ borderColor: `${ph.color}22` }}>
                            {ph.costPer100kg > 0 ? UGX(ph.costPer100kg) : "—"}
                          </td>
                        ))}
                      </tr>
                    )}
                    {/* Cost per kg of feed */}
                    {anyPriced && (
                      <tr className="border-t border-border/40" style={{ background: 'rgba(251,191,36,0.04)' }}>
                        <td
                          className="sticky left-0 z-10 px-4 py-2 text-xs font-medium text-amber-700 bg-amber-50/40 italic"
                          style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                        >
                          Cost / kg of feed
                        </td>
                        <td className="px-3 py-2 text-center" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                        {phaseCosts.map(ph => (
                          <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-medium text-amber-600 italic" style={{ borderColor: `${ph.color}22` }}>
                            {ph.costPerKg > 0 ? UGX(ph.costPerKg) : "—"}
                          </td>
                        ))}
                      </tr>
                    )}
                    {/* Flock total kg row */}
                    <tr className="border-t border-border/60 bg-muted/20">
                      <td
                        className="sticky left-0 z-10 px-4 py-2 text-xs font-medium text-muted-foreground bg-muted/20"
                        style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                      >
                        Total feed for flock (per-phase counts)
                      </td>
                      <td className="px-3 py-2 text-center" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                      {phaseCosts.map(ph => (
                        <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-semibold text-muted-foreground" style={{ borderColor: `${ph.color}22` }}>
                          {Math.round(ph.totalKgFlock).toLocaleString()} kg
                          {ph.totalPhaseCost > 0 && <div className="text-amber-600 font-bold">{UGX(ph.totalPhaseCost)}</div>}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          );
        })()}

        {/* Daily intake reference table */}
        <div className="mt-8 bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-border">
            <h3 className="font-display font-bold text-foreground">Daily Feed Intake Schedule</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Ugachick standard — grams per bird per day</p>
          </div>
          <div className="overflow-x-auto p-4">
            <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
              {BROILER_DAILY_INTAKE.map(d => {
                const isToday = d.day === flockAgeDays;
                const isPast = d.day < flockAgeDays;
                const phase = BROILER_PHASES.find(p => d.day >= p.dayStart && d.day <= p.dayEnd);
                return (
                  <div
                    key={d.day}
                    className={`rounded-lg text-center p-1.5 text-xs border transition-all ${
                      isToday
                        ? "border-orange-400 bg-orange-100 shadow-sm"
                        : isPast
                          ? "border-border/40 bg-muted/40"
                          : "border-border bg-card"
                    }`}
                    style={isToday ? {} : phase ? { borderLeftColor: phase.color, borderLeftWidth: 2 } : {}}
                  >
                    <p className="font-bold text-muted-foreground" style={{ fontSize: "10px" }}>D{d.day}</p>
                    <p className={`font-bold mt-0.5 ${isToday ? "text-orange-700" : isPast ? "text-muted-foreground/60" : "text-foreground"}`}>
                      {d.g}g
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="px-6 pb-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
            {BROILER_PHASES.map(ph => (
              <span key={ph.key} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: ph.color }} />
                {ph.label} ({ph.days})
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs text-muted-foreground/60 italic mt-4 text-center">
          Sources: Ugachick Poultry Breeders Ltd · Koudijs Animal Nutrition EA · Hendrix Genetics — Broiler Production Guide 2023
        </p>
      </div>
    </Layout>
  );
}

export default function FeedFormulationPage() {
  const { data: formulation, isLoading } = useGetFeedFormulation();
  const { data: flock }                  = useGetFlock();
  const { data: summary }                = useGetSummary();
  const updateMutation                   = useUpdateFeedFormulation();
  const applyPresetMutation              = useApplyFeedFormulaPreset();
  const queryClient                      = useQueryClient();
  const { user }                         = useAuth();
  const isUser = user?.role === "user";

  const [ingredients, setIngredients] = useState<FeedIngredient[]>([]);
  const [hoveredIng, setHoveredIng]   = useState<number | null>(null);
  const [presetOpen, setPresetOpen]   = useState(false);
  const [confirmPreset, setConfirmPreset] = useState<string | null>(null);
  const onIngEnter = useCallback((i: number) => setHoveredIng(i), []);
  const onIngLeave = useCallback(() => setHoveredIng(null), []);

  const activePreset = flock?.feedFormulaPreset ?? 'klc5';

  const handleApplyPreset = (presetKey: string) => {
    setPresetOpen(false);
    setConfirmPreset(presetKey);
  };

  const confirmApplyPreset = () => {
    if (!confirmPreset) return;
    applyPresetMutation.mutate(confirmPreset, {
      onSuccess: () => {
        setConfirmPreset(null);
        queryClient.invalidateQueries({ queryKey: ["/api/feed-formulation"] });
        queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
      },
      onError: () => alert("Failed to apply preset. Please try again."),
    });
  };

  useEffect(() => {
    if (formulation?.ingredients) setIngredients(formulation.ingredients);
  }, [formulation]);

  const handleChange = (index: number, field: keyof FeedIngredient, value: string) => {
    const updated = [...ingredients];
    updated[index] = {
      ...updated[index],
      [field]: field === 'name' ? value : (value === "" ? 0 : parseFloat(value))
    };
    setIngredients(updated);
  };

  const handleSave = () => {
    updateMutation.mutate(
      { data: { ingredients } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/feed-formulation"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          alert("Feed formulation saved successfully!");
        }
      }
    );
  };

  const phases: PhaseKey[] = ['preStarter', 'starter', 'grower', 'developer', 'preLayer', 'prePeak', 'layer1', 'layer2'];
  const phaseLabels = ['Pre Starter', 'Starter', 'Grower', 'Developer', 'Pre Layer', 'Pre Peak', 'Layer 1', 'Layer 2'];

  // ── Live birds (auto-updates from summary) ───────────────────────────────
  const liveBirds     = summary?.currentLiveBirds ?? flock?.numberOfBirds ?? 0;
  const initialBirds  = flock?.numberOfBirds ?? 0;
  const deaths        = initialBirds - liveBirds;
  const endOfCycleWeek = flock?.endOfCycleWeek ?? 80;

  // ── Phase definitions ─────────────────────────────────────────────────────
  // endWeek  = inclusive display label (shown in column header)
  // calcEndWeek = exclusive upper bound for feed loop (phaseFeedPerBird uses < calcEndWeek)
  // Pre-Starter Wk 0–1 = 7 days (week 0 only); all others use inclusive endWeek range.
  const PHASE_DEFS = useMemo<PhaseDef[]>(() => [
    { key: 'preStarter', label: 'Pre Starter', startWeek:  0, endWeek:  1, calcEndWeek:  1,                  group: 'chick'      },
    { key: 'starter',    label: 'Starter',     startWeek:  2, endWeek:  6, calcEndWeek:  7,                  group: 'chick'      },
    { key: 'grower',     label: 'Grower',      startWeek:  7, endWeek: 10, calcEndWeek: 11,                  group: 'growth'     },
    { key: 'developer',  label: 'Developer',   startWeek: 11, endWeek: 17, calcEndWeek: 18,                  group: 'growth'     },
    { key: 'preLayer',   label: 'Pre Layer',   startWeek: 18, endWeek: 19, calcEndWeek: 20,                  group: 'prelay'     },
    { key: 'prePeak',    label: 'Pre Peak',    startWeek: 20, endWeek: 28, calcEndWeek: 29,                  group: 'production' },
    { key: 'layer1',     label: 'Layer 1',     startWeek: 29, endWeek: 45, calcEndWeek: 46,                  group: 'production' },
    { key: 'layer2',     label: 'Layer 2',     startWeek: 46, endWeek: endOfCycleWeek, calcEndWeek: endOfCycleWeek + 1, group: 'production' },
  ], [endOfCycleWeek]);

  // ── Requirements calculation ──────────────────────────────────────────────
  const reqRows = useMemo(() => {
    return PHASE_DEFS.map((phase) => {
      const feedPerBird   = phaseFeedPerBird(phase.startWeek, phase.calcEndWeek);
      const totalFeedKg   = feedPerBird * liveBirds;
      const weeksDuration = phase.calcEndWeek - phase.startWeek;
      const mixTotal      = ingredients.reduce((s, ing) => s + (ing[phase.key] ?? 0), 0);
      const ingBreakdown  = ingredients.map((ing) => ({
        name:  ing.name,
        kg:    mixTotal > 0 ? ((ing[phase.key] ?? 0) / mixTotal) * totalFeedKg : 0,
        inMix: ing[phase.key] ?? 0,
      }));
      return { phase, weeksDuration, totalFeedKg, ingBreakdown, mixTotal };
    });
  }, [PHASE_DEFS, ingredients, liveBirds]);

  const grandTotalFeed = reqRows.reduce((s, r) => s + r.totalFeedKg, 0);
  const grandIngTotals = ingredients.map((_, i) => reqRows.reduce((s, r) => s + r.ingBreakdown[i].kg, 0));

  if (isLoading) return <Layout><div className="p-8 text-center">Loading formulation...</div></Layout>;

  const isBroiler = (flock as any)?.birdType === "broiler";
  if (isBroiler) return <BroilerFeedFormulationView flock={flock as any} />;

  return (
    <Layout>
      {/* ── Preset confirmation dialog ────────────────────────────────────── */}
      {confirmPreset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card rounded-2xl shadow-2xl border border-border max-w-md w-full p-6">
            <h3 className="text-lg font-bold font-display mb-2">Switch Formula?</h3>
            <p className="text-sm text-muted-foreground mb-1">
              You are switching to <strong>{PRESETS[confirmPreset]?.label}</strong>.
            </p>
            <p className="text-sm text-muted-foreground mb-5">
              This will replace the ingredient list with the preset. Your ingredient <strong>prices</strong> will be preserved where ingredient names match, and new ingredients will start at UGX 0. Past daily records are not affected.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmPreset(null)}
                className="px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmApplyPreset}
                disabled={applyPresetMutation.isPending}
                style={{ background: PRESETS[confirmPreset]?.color ?? '#2d6a4f' }}
                className="px-5 py-2 rounded-xl text-white text-sm font-bold shadow-md disabled:opacity-50 transition-opacity"
              >
                {applyPresetMutation.isPending ? "Applying…" : "Yes, Switch Formula"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Page header ───────────────────────────────────────────────────── */}
      <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Feed Formulation</h1>
          <p className="text-muted-foreground mt-1">Define ingredient mixtures for each growth phase (kg per mix).</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* ── Formula preset dropdown ── */}
          {!isUser && (
            <div className="relative">
              <button
                onClick={() => setPresetOpen(o => !o)}
                className="flex items-center gap-2 px-4 py-2.5 bg-card border border-border rounded-xl text-sm font-semibold hover:bg-muted transition-colors shadow-sm min-w-[200px]"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ background: PRESETS[activePreset]?.color ?? '#2d6a4f' }}
                />
                <span className="flex-1 text-left">
                  {PRESETS[activePreset]?.label ?? 'Custom Formula'}
                </span>
                <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${presetOpen ? 'rotate-180' : ''}`} />
              </button>

              {presetOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setPresetOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 z-40 bg-card border border-border rounded-xl shadow-xl overflow-hidden min-w-[280px]">
                    <div className="px-4 py-2.5 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Choose Feed Formula
                    </div>
                    {Object.entries(PRESETS).map(([key, preset]) => (
                      <button
                        key={key}
                        onClick={() => key === activePreset ? setPresetOpen(false) : handleApplyPreset(key)}
                        className="w-full flex items-start gap-3 px-4 py-3 hover:bg-muted/60 transition-colors text-left"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1"
                          style={{ background: preset.color }}
                        />
                        <div className="flex-1">
                          <div className="font-semibold text-sm text-foreground">{preset.label}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">{preset.description}</div>
                        </div>
                        {key === activePreset && (
                          <Check className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: preset.color }} />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {!isUser && (
            <button 
              onClick={handleSave}
              disabled={updateMutation.isPending}
              className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              <Save className="w-5 h-5" />
              {updateMutation.isPending ? "Saving..." : "Save Formulation"}
            </button>
          )}
        </div>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/20 text-amber-800 rounded-xl p-4 mb-6 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <p className="text-sm">
          <strong>Active formula:</strong> {PRESETS[activePreset]?.label ?? 'Custom'}. Switching formulas updates ingredient ratios instantly — past daily records are unaffected. Prices are preserved for shared ingredient names.
        </p>
      </div>

      {/* ── Mix formula table ─────────────────────────────────────────────── */}
      {(() => {
        // Map each phase key → its group theme (safe to do inline since PHASE_DEFS is stable)
        const phaseTheme = (key: PhaseKey) => GROUP_THEME[PHASE_DEFS.find(p => p.key === key)!.group];

        // Build group spans for the top header row: [{ group, label, count }]
        type GroupSpan = { group: StageGroup; label: string; count: number };
        const groupSpans = phases.reduce<GroupSpan[]>((acc, key) => {
          const g = PHASE_DEFS.find(p => p.key === key)!.group;
          if (acc.length > 0 && acc[acc.length - 1].group === g) {
            acc[acc.length - 1].count++;
          } else {
            acc.push({ group: g, label: GROUP_THEME[g].label, count: 1 });
          }
          return acc;
        }, []);

        return (
          <div className="overflow-x-auto rounded-2xl border border-border shadow-sm">
            <table className="w-full min-w-[1000px] border-collapse text-sm">
              <thead>
                {/* ── Group header row – sticky at top ── */}
                <tr>
                  {/* Corner cell: sticky left AND top */}
                  <th
                    colSpan={2}
                    className="sticky left-0 top-0 z-[35] bg-card border-b border-border px-4 py-2 text-left text-xs font-semibold text-muted-foreground"
                    style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                  />
                  {groupSpans.map(({ group, label, count }) => {
                    const t = GROUP_THEME[group];
                    return (
                      <th
                        key={group}
                        colSpan={count}
                        className="top-0 sticky text-center text-xs font-bold uppercase tracking-widest px-2 py-2 border-b border-x"
                        style={{
                          background: t.pillBg,
                          color: t.pillText,
                          borderColor: t.pillBorder,
                          zIndex: 24,
                        }}
                      >
                        <span
                          className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                          style={{ background: t.borderColor }}
                        />
                        {label}
                      </th>
                    );
                  })}
                </tr>

                {/* ── Column header row – sticky below group row (~38 px) ── */}
                <tr className="border-b-2 border-border">
                  <th
                    className="sticky left-0 top-[38px] z-[35] bg-card text-left px-4 py-3 font-bold text-foreground"
                    style={{ boxShadow: '1px 0 6px 0 hsl(var(--border))' }}
                  >
                    Ingredient
                  </th>
                  <th
                    className="sticky top-[38px] z-[24] px-3 py-3 text-center font-semibold text-muted-foreground whitespace-nowrap"
                    style={{ background: 'hsl(var(--muted))', boxShadow: '0 3px 8px -2px rgba(0,0,0,0.12)' }}
                  >
                    Price / kg<br /><span className="font-normal text-xs">(UGX)</span>
                  </th>
                  {PHASE_DEFS.map(p => {
                    const t = GROUP_THEME[p.group];
                    return (
                      <th
                        key={p.key}
                        className="sticky top-[38px] z-[24] px-3 py-3 text-center font-bold whitespace-nowrap border-x"
                        style={{
                          background: t.pillBg,
                          color: t.pillText,
                          borderColor: `${t.pillBorder}88`,
                          borderBottomWidth: '3px',
                          borderBottomColor: t.borderColor,
                          boxShadow: '0 3px 8px -2px rgba(0,0,0,0.12)',
                        }}
                      >
                        {p.label}
                        <div className="text-xs font-normal opacity-70">Wk {p.startWeek}–{p.endWeek}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {ingredients.map((ing, i) => {
                  const ingColor  = ING_COLORS[i % ING_COLORS.length];
                  const isHovered = hoveredIng === i;
                  const isEven    = i % 2 === 0;
                  const rowBaseBg = isEven ? 'hsl(var(--card))' : 'hsl(var(--muted) / 0.18)';
                  const rowBg     = isHovered ? `${ingColor}14` : rowBaseBg;
                  return (
                    <tr
                      key={ing.name}
                      className="border-b border-border/40 transition-colors"
                      style={{ background: rowBg }}
                      onMouseEnter={() => onIngEnter(i)}
                      onMouseLeave={onIngLeave}
                    >
                      {/* Sticky ingredient name cell with unique left-border colour */}
                      <td
                        className="sticky left-0 z-10 px-4 py-3 font-semibold text-foreground transition-colors"
                        style={{
                          background: rowBg,
                          borderLeft: `4px solid ${ingColor}`,
                          boxShadow: '1px 0 0 0 hsl(var(--border))',
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ background: ingColor }}
                          />
                          {ing.name}
                        </div>
                      </td>

                      {/* Price cell */}
                      <td
                        className="px-3 py-3 text-center transition-colors"
                        style={{ background: isHovered ? `${ingColor}0d` : 'hsl(var(--muted) / 0.25)' }}
                      >
                        <input
                          type="number"
                          value={ing.pricePerKgUgx || ''}
                          onChange={(e) => handleChange(i, 'pricePerKgUgx', e.target.value)}
                          disabled={isUser}
                          className={`w-24 px-2 py-1 border border-border rounded text-sm outline-none text-center ${isUser ? "opacity-60 cursor-not-allowed bg-muted" : "focus:border-primary bg-background"}`}
                        />
                      </td>

                      {/* Phase cells */}
                      {phases.map(phase => {
                        const t    = phaseTheme(phase);
                        const val  = ing[phase] ?? 0;
                        const cost = val > 0 && (ing.pricePerKgUgx || 0) > 0
                          ? val * (ing.pricePerKgUgx || 0) : null;
                        return (
                          <td
                            key={phase}
                            className="px-2 py-2 text-center border-x transition-colors"
                            style={{
                              background: val > 0
                                ? isHovered ? `${ingColor}18` : t.rowBg
                                : isHovered ? `${ingColor}0a` : 'transparent',
                              borderColor: `${t.pillBorder}44`,
                            }}
                          >
                            <input
                              type="number"
                              value={val || ''}
                              onChange={(e) => handleChange(i, phase, e.target.value)}
                              disabled={isUser}
                              className={`w-16 px-2 py-1 text-center border rounded text-sm outline-none transition-colors font-medium ${
                                isUser
                                  ? "opacity-60 cursor-not-allowed bg-muted border-transparent"
                                  : val > 0
                                    ? "border-transparent focus:border-current"
                                    : "border-transparent hover:border-border focus:border-primary"
                              }`}
                              style={val > 0 ? { color: ingColor, fontWeight: 600 } : {}}
                              placeholder="—"
                            />
                            {cost !== null && (
                              <div className="text-[10px] text-amber-700 font-medium mt-0.5 leading-tight">
                                {UGX(cost)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {/* Totals row */}
                <tr className="border-t-2 border-border font-bold">
                  <td
                    className="sticky left-0 z-10 bg-muted/95 px-4 py-4 text-foreground"
                    style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                  >
                    Total Mix Size
                    <div className="text-xs font-normal text-muted-foreground">kg per batch</div>
                  </td>
                  <td className="bg-muted/40" />
                  {phases.map(phase => {
                    const t = phaseTheme(phase);
                    const total = ingredients.reduce((s, ing) => s + (ing[phase] || 0), 0);
                    return (
                      <td
                        key={phase}
                        className="px-3 py-4 text-center border-x text-base"
                        style={{
                          background: t.pillBg,
                          color: t.feedColor,
                          borderColor: `${t.pillBorder}88`,
                        }}
                      >
                        {total > 0 ? total : <span className="text-muted-foreground/40 text-sm font-normal">—</span>}
                      </td>
                    );
                  })}
                </tr>

                {/* Total Cost / batch row */}
                {ingredients.some(ing => (ing.pricePerKgUgx || 0) > 0) && (() => {
                  const anyPrice = ingredients.some(ing => (ing.pricePerKgUgx || 0) > 0);
                  if (!anyPrice) return null;
                  return (
                    <>
                      <tr className="border-t border-border/60" style={{ background: 'rgba(251,191,36,0.07)' }}>
                        <td className="sticky left-0 z-10 px-4 py-3 font-semibold text-amber-800" style={{ background: 'rgba(251,191,36,0.10)', boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                          Total Cost / batch
                          <div className="text-xs font-normal text-amber-700/70">at current prices</div>
                        </td>
                        <td style={{ background: 'rgba(251,191,36,0.05)' }} />
                        {phases.map(phase => {
                          const t = phaseTheme(phase);
                          const batchCost = ingredients.reduce((s, ing) =>
                            s + ((ing[phase] || 0) * (ing.pricePerKgUgx || 0)), 0);
                          return (
                            <td key={phase} className="px-3 py-3 text-center border-x font-bold text-amber-700"
                              style={{ borderColor: `${t.pillBorder}44` }}>
                              {batchCost > 0
                                ? UGX(batchCost)
                                : <span className="text-muted-foreground/30 font-normal text-xs">—</span>}
                            </td>
                          );
                        })}
                      </tr>
                      <tr className="border-t border-border/40" style={{ background: 'rgba(251,191,36,0.04)' }}>
                        <td className="sticky left-0 z-10 px-4 py-2 text-xs font-medium text-amber-700 italic" style={{ background: 'rgba(251,191,36,0.06)', boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                          Cost / kg of feed
                        </td>
                        <td style={{ background: 'rgba(251,191,36,0.03)' }} />
                        {phases.map(phase => {
                          const t = phaseTheme(phase);
                          const batchSize = ingredients.reduce((s, ing) => s + (ing[phase] || 0), 0);
                          const batchCost = ingredients.reduce((s, ing) =>
                            s + ((ing[phase] || 0) * (ing.pricePerKgUgx || 0)), 0);
                          const cpk = batchSize > 0 ? batchCost / batchSize : 0;
                          return (
                            <td key={phase} className="px-3 py-2 text-center border-x text-xs font-medium text-amber-600 italic"
                              style={{ borderColor: `${t.pillBorder}44` }}>
                              {cpk > 0 ? UGX(cpk) : <span className="text-muted-foreground/30">—</span>}
                            </td>
                          );
                        })}
                      </tr>
                    </>
                  );
                })()}
              </tbody>
            </table>
          </div>
        );
      })()}

      {/* ── Feed Requirements by Growth Stage ────────────────────────────── */}
      <div className="mt-14">

        {/* Section header */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-start gap-3">
            <FlaskConical className="w-6 h-6 text-primary mt-1 flex-shrink-0" />
            <div>
              <h2 className="text-xl font-display font-bold text-foreground">
                Total Feed Requirements by Growth Stage
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Full-cycle feed and ingredient projections based on live bird count.
                Updates automatically as birds are recorded.
              </p>
            </div>
          </div>

          {/* Live birds badge */}
          <div className="flex-shrink-0 bg-primary/8 border border-primary/20 rounded-xl px-4 py-2.5 text-right min-w-[140px]">
            <div className="flex items-center justify-end gap-1.5 mb-0.5">
              <Bird className="w-3.5 h-3.5 text-primary" />
              <span className="text-xs font-medium text-primary uppercase tracking-wide">Live Birds</span>
            </div>
            <div className="text-2xl font-extrabold text-primary">{liveBirds.toLocaleString()}</div>
            {deaths > 0 && (
              <div className="text-xs text-muted-foreground mt-0.5">
                {deaths} lost · {initialBirds.toLocaleString()} initial
              </div>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-2 mb-4">
          {(Object.entries(GROUP_THEME) as [StageGroup, typeof GROUP_THEME[StageGroup]][]).map(([key, t]) => (
            <span
              key={key}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border"
              style={{ background: t.pillBg, color: t.pillText, borderColor: t.pillBorder }}
            >
              <span className="w-2 h-2 rounded-full inline-block" style={{ background: t.borderColor }} />
              {t.label}
            </span>
          ))}
        </div>

        {liveBirds === 0 ? (
          <div className="bg-muted/40 border border-border rounded-xl p-6 text-center text-muted-foreground text-sm">
            Configure your flock in Settings to see feed requirement projections.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border shadow-sm">
            <table className="w-full min-w-[900px] text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-border">
                  {/* Sticky corner: left + top */}
                  <th
                    className="sticky left-0 top-0 z-[35] text-left px-4 py-3.5 font-bold text-foreground border-b-2 border-border"
                    style={{ background: '#f8f8f6', boxShadow: '1px 0 6px 0 hsl(var(--border))' }}
                  >
                    Growth Stage
                  </th>
                  <th
                    className="sticky top-0 z-[24] px-3 py-3.5 text-center font-bold text-foreground whitespace-nowrap"
                    style={{ background: '#f8f8f6', boxShadow: '0 3px 8px -2px rgba(0,0,0,0.10)' }}
                  >
                    Duration
                  </th>
                  <th
                    className="sticky top-0 z-[24] px-4 py-3.5 text-center font-bold text-foreground whitespace-nowrap"
                    style={{ background: '#f8f8f6', boxShadow: '0 3px 8px -2px rgba(0,0,0,0.10)' }}
                  >
                    Total Feed (kg)
                  </th>
                  {ingredients.some(ing => (ing.pricePerKgUgx || 0) > 0) && (
                    <th
                      className="sticky top-0 z-[24] px-3 py-3.5 text-center font-bold whitespace-nowrap"
                      style={{ background: '#f8f8f6', borderTop: '3px solid #d97706', color: '#92400e', boxShadow: '0 3px 8px -2px rgba(0,0,0,0.12)' }}
                    >
                      Phase Cost
                      <div className="text-xs font-normal opacity-60">(UGX)</div>
                    </th>
                  )}
                  {ingredients.map((ing, ii) => {
                    const ingColor = ING_COLORS[ii % ING_COLORS.length];
                    return (
                      <th
                        key={ing.name}
                        className="sticky top-0 z-[24] px-3 py-3 text-center font-semibold whitespace-nowrap"
                        style={{
                          borderTop: `3px solid ${ingColor}`,
                          background: '#f8f8f6',
                          color: ingColor,
                          boxShadow: '0 3px 8px -2px rgba(0,0,0,0.12)',
                        }}
                      >
                        <div className="flex items-center justify-center gap-1.5 mb-0.5">
                          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: ingColor }} />
                          {ing.name}
                        </div>
                        <div className="text-xs font-normal opacity-60">(kg)</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {reqRows.map((row, ri) => {
                  const theme = GROUP_THEME[row.phase.group];
                  const isFirstInGroup = ri === 0 || reqRows[ri - 1].phase.group !== row.phase.group;
                  return (
                    <>
                      {/* Group separator label row */}
                      {isFirstInGroup && (
                        <tr key={`sep-${row.phase.group}`}>
                          <td
                            colSpan={3 + ingredients.length}
                            className="px-4 py-1.5 text-xs font-bold uppercase tracking-widest border-b border-t"
                            style={{
                              background: theme.pillBg,
                              color: theme.pillText,
                              borderColor: theme.pillBorder,
                            }}
                          >
                            <span
                              className="inline-block w-2 h-2 rounded-full mr-2"
                              style={{ background: theme.borderColor }}
                            />
                            {theme.label}
                          </td>
                        </tr>
                      )}

                      {/* Data row */}
                      <tr
                        key={row.phase.key}
                        className="border-b transition-all hover:brightness-95"
                        style={{
                          background: theme.rowBg,
                          borderColor: `${theme.borderColor}22`,
                          borderLeftWidth: '4px',
                          borderLeftColor: theme.borderColor,
                          borderLeftStyle: 'solid',
                        }}
                      >
                        {/* Stage name */}
                        <td
                          className="sticky left-0 z-10 px-4 py-3.5 font-semibold"
                          style={{ background: theme.rowBg, borderLeftWidth: '4px', borderLeftColor: theme.borderColor, borderLeftStyle: 'solid' }}
                        >
                          <div>{row.phase.label}</div>
                          <div className="text-xs font-normal mt-0.5" style={{ color: theme.pillText }}>
                            Wk {row.phase.startWeek}–{row.phase.endWeek}
                          </div>
                        </td>

                        {/* Duration */}
                        <td className="px-3 py-3.5 text-center">
                          <span className="font-semibold text-foreground">{row.weeksDuration}</span>
                          <span className="text-muted-foreground"> wks</span>
                          <div className="text-xs text-muted-foreground">{row.weeksDuration * 7} days</div>
                        </td>

                        {/* Total feed */}
                        <td className="px-4 py-3.5 text-center">
                          <span className="font-extrabold text-base" style={{ color: theme.feedColor }}>
                            {fmt(row.totalFeedKg)}
                          </span>
                          <div className="text-xs text-muted-foreground">kg</div>
                        </td>

                        {/* Phase Cost column */}
                        {ingredients.some(ing => (ing.pricePerKgUgx || 0) > 0) && (() => {
                          const batchCost = ingredients.reduce((s, ing) =>
                            s + ((ing[row.phase.key] || 0) * (ing.pricePerKgUgx || 0)), 0);
                          const batchSize = row.mixTotal;
                          const cpk = batchSize > 0 ? batchCost / batchSize : 0;
                          const phaseTotalCost = cpk * row.totalFeedKg;
                          return (
                            <td className="px-3 py-3.5 text-center" style={{ background: 'rgba(251,191,36,0.06)' }}>
                              {phaseTotalCost > 0 ? (
                                <>
                                  <div className="font-bold text-amber-700">{UGX(phaseTotalCost)}</div>
                                  <div className="text-[10px] text-amber-600/70 mt-0.5">{UGX(cpk)}/kg</div>
                                </>
                              ) : <span className="text-muted-foreground/30">—</span>}
                            </td>
                          );
                        })()}

                        {/* Per-ingredient */}
                        {row.ingBreakdown.map((ing, ii) => {
                          const ingColor  = ING_COLORS[ii % ING_COLORS.length];
                          const ingPrice  = ingredients[ii]?.pricePerKgUgx || 0;
                          const ingCost   = ingPrice > 0 && ing.kg > 0 ? ing.kg * ingPrice : null;
                          return (
                            <td
                              key={ing.name}
                              className="px-3 py-3 text-center"
                              style={{ background: ii % 2 === 0 ? `${ingColor}07` : 'transparent' }}
                            >
                              {ing.inMix === 0 ? (
                                <span className="text-muted-foreground/30 text-base">—</span>
                              ) : (
                                <>
                                  <span className="font-semibold" style={{ color: ingColor }}>{fmt(ing.kg)}</span>
                                  <div className="text-xs text-muted-foreground">kg</div>
                                  {ingCost !== null && (
                                    <div className="text-[10px] text-amber-700 font-medium mt-0.5">{UGX(ingCost)}</div>
                                  )}
                                </>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </>
                  );
                })}

                {/* Grand total row */}
                <tr className="border-t-2 border-border" style={{ background: 'rgba(61,107,80,0.06)' }}>
                  <td
                    className="sticky left-0 z-10 px-4 py-4 font-black text-foreground text-sm border-l-4 border-primary"
                    style={{ background: 'rgba(61,107,80,0.06)' }}
                  >
                    FULL CYCLE TOTAL
                    <div className="text-xs font-normal text-muted-foreground mt-0.5">
                      Wk 0 – Wk {endOfCycleWeek} · {liveBirds.toLocaleString()} live birds
                    </div>
                  </td>
                  <td className="px-3 py-4 text-center">
                    <span className="font-bold text-foreground">{endOfCycleWeek}</span>
                    <span className="text-muted-foreground"> wks</span>
                    <div className="text-xs text-muted-foreground">{endOfCycleWeek * 7} days</div>
                  </td>
                  <td className="px-4 py-4 text-center">
                    <span className="text-primary text-xl font-black">{fmt(grandTotalFeed)}</span>
                    <div className="text-xs text-muted-foreground font-normal">kg total</div>
                  </td>
                  {/* Grand total cost */}
                  {ingredients.some(ing => (ing.pricePerKgUgx || 0) > 0) && (() => {
                    const grandTotalCost = reqRows.reduce((sum, row) => {
                      const batchCost = ingredients.reduce((s, ing) =>
                        s + ((ing[row.phase.key] || 0) * (ing.pricePerKgUgx || 0)), 0);
                      const cpk = row.mixTotal > 0 ? batchCost / row.mixTotal : 0;
                      return sum + cpk * row.totalFeedKg;
                    }, 0);
                    return (
                      <td className="px-3 py-4 text-center" style={{ background: 'rgba(251,191,36,0.10)' }}>
                        <div className="font-black text-amber-800 text-base">{UGX(grandTotalCost)}</div>
                        <div className="text-xs text-amber-700/60 font-normal">full cycle</div>
                      </td>
                    );
                  })()}
                  {grandIngTotals.map((kg, i) => {
                    const ingColor  = ING_COLORS[i % ING_COLORS.length];
                    const ingPrice  = ingredients[i]?.pricePerKgUgx || 0;
                    const ingCost   = ingPrice > 0 && kg > 0 ? kg * ingPrice : null;
                    return (
                      <td
                        key={i}
                        className="px-3 py-4 text-center font-bold"
                        style={{ background: i % 2 === 0 ? `${ingColor}07` : 'transparent' }}
                      >
                        <span style={{ color: ingColor }}>{fmt(kg)}</span>
                        <div className="text-xs font-normal opacity-60" style={{ color: ingColor }}>kg</div>
                        {ingCost !== null && (
                          <div className="text-[10px] text-amber-700 font-semibold mt-0.5">{UGX(ingCost)}</div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-muted-foreground mt-3 pl-1">
          * Feed intake ramps from 11 g/bird/day (Pre Starter) to 110 g/bird/day (Layer) following industry
          standard weekly curves. Ingredient totals are proportional to the mix formula above.
          Figures auto-update when daily mortality records change.
        </p>
      </div>

      <style>{`
        .input-styled {
          @apply w-full px-4 py-2.5 rounded-xl border border-border bg-background/50 focus:bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all;
        }
      `}</style>
    </Layout>
  );
}
