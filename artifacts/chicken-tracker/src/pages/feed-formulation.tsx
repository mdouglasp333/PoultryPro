import { ListBox, ScrollX } from "@/components/list-box";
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
const PRESETS: Record<string, { label: string; description: string; color: string; brand?: string }> = {
  hendrix5:  { label: 'Hendrix 5%',  description: 'Layer Conc 5% · 1000 kg batch',  color: '#d97706', brand: 'Hendrix' },
  hendrix10: { label: 'Hendrix 10%', description: 'Layer Conc 10% · 1000 kg batch', color: '#b45309', brand: 'Hendrix' },
  hendrix20: { label: 'Hendrix 20%', description: 'Layer Conc 20% · 250 kg batch',  color: '#92400e', brand: 'Hendrix' },
  klc5:      { label: 'Koudijs KLC5%',  description: 'KLC 5 concentrate · variable batch sizes',   color: '#2d6a4f', brand: 'Koudijs' },
  klc10:     { label: 'Koudijs KLC10%', description: 'KLC 10 concentrate · 500 g/bird/day batches', color: '#1d4ed8', brand: 'Koudijs' },
  klc20:     { label: 'Koudijs KLC20%', description: 'KLC 20 concentrate · 250 g/bird/day batches', color: '#7c3aed', brand: 'Koudijs' },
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

// Koudijs / De Heus pellets (complete feed) — from recommended feeding program
// Performance programme intake totals
const KOUDIJS_PELLET_PHASES = [
  { key: "preStarter", label: "Pre-Starter", days: "0 – 7 Days",  dayStart: 0,  dayEnd: 7,  totalGPerBird: 150,  gPerDay: null, color: "#8B5CF6", bg: "rgba(139,92,246,0.07)", pillBg: "#EDE9FE", pillText: "#4C1D95" },
  { key: "starter",    label: "Starter",     days: "8 – 14 Days", dayStart: 8,  dayEnd: 14, totalGPerBird: 500,  gPerDay: null, color: "#F59E0B", bg: "rgba(251,191,36,0.07)", pillBg: "#FEF3C7", pillText: "#92400E" },
  { key: "grower",     label: "Grower",      days: "15 – 28 Days",dayStart: 15, dayEnd: 28, totalGPerBird: 1500, gPerDay: null, color: "#3B82F6", bg: "rgba(59,130,246,0.06)", pillBg: "#EFF6FF", pillText: "#1E40AF" },
  { key: "finisher",   label: "Finisher",    days: "29 Days – Slaughter", dayStart: 29, dayEnd: 42, totalGPerBird: 200 * 14, gPerDay: 200, color: "#10B981", bg: "rgba(16,185,129,0.06)", pillBg: "#ECFDF5", pillText: "#064E3B" },
];
const KOUDIJS_PELLET_INGREDIENTS = ["Galdus Pre-Starter", "De Heus Starter Grumble", "De Heus Grower Pellet", "De Heus Finisher Pellet"];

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
  const flockId = flock?.id ?? flock?.flockId;
  const storageKey = `${STORAGE_KEY}:${flockId ?? "none"}`;
  const [selectedFormula, setSelectedFormula] = useState<BroilerFormulaKey>(
    () => (localStorage.getItem(`broiler_selected_formula:${flockId ?? "none"}`) as BroilerFormulaKey) ?? "ugachick"
  );

  const changeFormula = (f: BroilerFormulaKey) => {
    setSelectedFormula(f);
    localStorage.setItem(`broiler_selected_formula:${flockId ?? "none"}`, f);
  };
  const [koudijsVariant, setKoudijsVariant] = useState<"broken" | "pellets">(
    () => (localStorage.getItem(`broiler_koudijs_variant:${flockId ?? "none"}`) as "broken" | "pellets") ?? "broken"
  );
  const changeKoudijsVariant = (v: "broken" | "pellets") => {
    setKoudijsVariant(v);
    localStorage.setItem(`broiler_koudijs_variant:${flockId ?? "none"}`, v);
  };
  const [flockAgeDays, setFlockAgeDays] = useState(0);

  // Fetch live bird count directly from the broiler summary (birdsAlive = start − deaths)
  const { data: broilerSummary } = useQuery({
    queryKey: ["broiler-summary", flockId],
    queryFn: () => customFetch<{ birdsAlive: number }>("/api/broiler-summary"),
    staleTime: 30_000,
  });

  // Ingredient prices in UGX per kg — stored SEPARATELY per formula so
  // Ugachick / Koudijs / Hendrix prices never cross-contaminate each other.
  type FormulaPriceBook = Record<string, Record<string, string>>;

  const emptyPriceBook = (): FormulaPriceBook => ({
    ugachick: {},
    koudijs: { ...KOUDIJS_DEFAULT_PRICES },
    hendrix: {},
    koudijs_pellets: {},
  });

  const priceKey = selectedFormula === "koudijs" && koudijsVariant === "pellets" ? "koudijs_pellets" : selectedFormula;

  const loadPriceBook = (): FormulaPriceBook => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (!stored) return emptyPriceBook();
      const parsed = JSON.parse(stored);
      // New format: { ugachick: {...}, koudijs: {...}, hendrix: {...} }
      if (parsed && typeof parsed === "object" && ("ugachick" in parsed || "koudijs" in parsed || "hendrix" in parsed)) {
        return {
          ugachick: { ...(parsed.ugachick ?? {}) },
          koudijs: { ...KOUDIJS_DEFAULT_PRICES, ...(parsed.koudijs ?? {}) },
          hendrix: { ...(parsed.hendrix ?? {}) },
        };
      }
      // Legacy flat format: one shared map — migrate into current formula only
      // so other formulas start clean.
      const current =
        (localStorage.getItem(`broiler_selected_formula:${flockId ?? "none"}`) as BroilerFormulaKey) || "ugachick";
      const book = emptyPriceBook();
      if (parsed && typeof parsed === "object") {
        book[current] = { ...(current === "koudijs" ? KOUDIJS_DEFAULT_PRICES : {}), ...parsed };
      }
      try { localStorage.setItem(storageKey, JSON.stringify(book)); } catch {}
      return book;
    } catch {
      return emptyPriceBook();
    }
  };

  const [priceBook, setPriceBook] = useState<FormulaPriceBook>(() => loadPriceBook());

  // Active price map for the currently selected formula only
  const ingredientPrices = priceBook[priceKey] ?? {};

  const updatePrice = (ingredient: string, value: string) => {
    setPriceBook(prev => {
      const next: FormulaPriceBook = {
        ...prev,
        [priceKey]: {
          ...(prev[priceKey] ?? {}),
          [ingredient]: value,
        },
      };
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
      // Persist to server so other devices see the prices
      customFetch("/api/broiler-prices", { method: "PUT", body: JSON.stringify(next) }).catch(() => {});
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

  // Reload price book when flock (storage key) changes
  useEffect(() => {
    setPriceBook(loadPriceBook());
  }, [storageKey]);
  // Load shared prices from server (overrides localStorage when available)
  useEffect(() => {
    let cancelled = false;
    customFetch<Record<string, Record<string, string>>>("/api/broiler-prices")
      .then(serverBook => {
        if (cancelled || !serverBook) return;
        setPriceBook(prev => {
          const merged = { ...emptyPriceBook(), ...prev };
          for (const key of Object.keys(serverBook)) {
            if (serverBook[key] && Object.keys(serverBook[key]).length > 0) {
              merged[key] = { ...(merged[key] ?? {}), ...serverBook[key] };
            }
          }
          try { localStorage.setItem(storageKey, JSON.stringify(merged)); } catch {}
          return merged;
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [flockId]);


  const startingBirds = flock?.numberOfBirds || 0;
  // birdsAlive from broiler summary = start − total recorded deaths (server-computed)
  const currentBirds  = broilerSummary?.birdsAlive ?? startingBirds;

  // Dynamic phases — 4 stages, days aligned to the selected formula
  const activePhases = (() => {
    if (selectedFormula === "koudijs" && koudijsVariant === "pellets") {
      return KOUDIJS_PELLET_PHASES.map(p => ({
        key: p.key, label: p.label, days: p.days, dayStart: p.dayStart, dayEnd: p.dayEnd,
        durationDays: p.dayEnd - p.dayStart + 1, totalGPerBirdFixed: p.totalGPerBird,
        color: p.color, bg: p.bg, pillBg: p.pillBg, pillText: p.pillText,
        cpTarget: p.key === "preStarter" ? 23 : p.key === "starter" ? 22 : p.key === "grower" ? 20 : 18,
        meTarget: 3100, avgFeedGPerBirdDay: p.gPerDay ?? 0,
      }));
    }
          if (selectedFormula === "koudijs") {
      // Broken / KBC: Pre-Starter 0-7, Starter 8-17, Grower 18-32, Finisher 33-end
      return [
        { key: "preStarter", label: "Pre-Starter", days: "0 – 7 Days",  dayStart: 0,  dayEnd: 7,  durationDays: 8,  color: "#8B5CF6", bg: "rgba(139,92,246,0.07)", pillBg: "#EDE9FE", pillText: "#4C1D95", cpTarget: 23, meTarget: 3000, avgFeedGPerBirdDay: 19 },
        { key: "starter",    label: "Starter",     days: "8 – 17 Days", dayStart: 8,  dayEnd: 17, durationDays: 10, color: "#F59E0B", bg: "rgba(251,191,36,0.07)", pillBg: "#FEF3C7", pillText: "#92400E", cpTarget: 22, meTarget: 3050, avgFeedGPerBirdDay: 40 },
        { key: "grower",     label: "Grower",      days: "18 – 32 Days",dayStart: 18, dayEnd: 32, durationDays: 15, color: "#3B82F6", bg: "rgba(59,130,246,0.06)", pillBg: "#EFF6FF", pillText: "#1E40AF", cpTarget: 20, meTarget: 3150, avgFeedGPerBirdDay: 90 },
        { key: "finisher",   label: "Finisher",    days: "33 Days – End", dayStart: 33, dayEnd: 42, durationDays: 10, color: "#10B981", bg: "rgba(16,185,129,0.06)", pillBg: "#ECFDF5", pillText: "#064E3B", cpTarget: 18, meTarget: 3200, avgFeedGPerBirdDay: 140 },
      ];
    }
    // Ugachick / Hendrix: Pre-starter 1-7, Starter 8-14, Grower 15-28, Finisher 29-42
    return [
      { key: "preStarter", label: "Pre-Starter", days: "Day 1 – 7",  dayStart: 1,  dayEnd: 7,  durationDays: 7,  color: "#8B5CF6", bg: "rgba(139,92,246,0.07)", pillBg: "#EDE9FE", pillText: "#4C1D95", cpTarget: 23, meTarget: 3000, avgFeedGPerBirdDay: 18 },
      { key: "starter",    label: "Starter",     days: "Day 8 – 14", dayStart: 8,  dayEnd: 14, durationDays: 7,  color: "#F59E0B", bg: "rgba(251,191,36,0.07)", pillBg: "#FEF3C7", pillText: "#92400E", cpTarget: 22, meTarget: 3050, avgFeedGPerBirdDay: 40 },
      { key: "grower",     label: "Grower",      days: "Day 15 – 28",dayStart: 15, dayEnd: 28, durationDays: 14, color: "#3B82F6", bg: "rgba(59,130,246,0.06)", pillBg: "#EFF6FF", pillText: "#1E40AF", cpTarget: 20, meTarget: 3150, avgFeedGPerBirdDay: 90 },
      { key: "finisher",   label: "Finisher",    days: "Day 29 – 42",dayStart: 29, dayEnd: 42, durationDays: 14, color: "#10B981", bg: "rgba(16,185,129,0.06)", pillBg: "#ECFDF5", pillText: "#064E3B", cpTarget: 18, meTarget: 3200, avgFeedGPerBirdDay: 140 },
    ];
  })();

  const phaseReqs = activePhases.map(ph => {
    const isDone     = flockAgeDays > ph.dayEnd;
    const inPhaseNow = flockAgeDays >= ph.dayStart && flockAgeDays <= ph.dayEnd;
    const birdsForPhase  = isDone ? startingBirds : currentBirds;
    const totalGPerBird = (ph as any).totalGPerBirdFixed != null
      ? (ph as any).totalGPerBirdFixed
      : BROILER_DAILY_INTAKE
          .filter(d => d.day >= ph.dayStart && d.day <= ph.dayEnd)
          .reduce((s, d) => s + d.g, 0);
    const totalKgFlock = (totalGPerBird / 1000) * birdsForPhase;
    const todayGrams = inPhaseNow
      ? (BROILER_DAILY_INTAKE.find(d => d.day === flockAgeDays)?.g ?? ph.avgFeedGPerBirdDay)
      : null;
    return { ...ph, totalGPerBird, totalKgFlock, inPhaseNow, isDone, todayGrams, birdsForPhase };
  });

  const grandTotalKg = phaseReqs.reduce((s, r) => s + r.totalKgFlock, 0);

  // Estimated cost per phase from ingredient prices (same logic as formula table)
  // Always use activePhases so Pre-Starter is included
  const cardPhaseCosts = activePhases.map(ph => {
    const req = phaseReqs.find(r => r.key === ph.key)!;

    // Koudijs Pellets — complete feeds
    if (selectedFormula === "koudijs" && koudijsVariant === "pellets") {
      const ing = ph.key === "preStarter" ? "Galdus Pre-Starter"
                : ph.key === "starter" ? "De Heus Starter Grumble"
                : ph.key === "grower" ? "De Heus Grower Pellet"
                : "De Heus Finisher Pellet";
      const price = Number(ingredientPrices[ing]) || 0;
      const totalPhaseCost = price * req.totalKgFlock;
      return { key: ph.key, costPerKg: price, totalPhaseCost, hasPrices: price > 0 };
    }

    // Koudijs Broken / KBC
    if (selectedFormula === "koudijs") {
      if (ph.key === "preStarter") {
        // Pre-starter is Galdus only at 134 g/bird
        const galdusPrice = Number(ingredientPrices["Galdus Pre-Starter"]) || 0;
        const totalKg = (134 / 1000) * req.birdsForPhase;
        const totalPhaseCost = galdusPrice * totalKg;
        return { key: ph.key, costPerKg: galdusPrice, totalPhaseCost, hasPrices: galdusPrice > 0 };
      }
      const bagTotal = KOUDIJS_BAG_TOTALS[ph.key];
      const rows = KOUDIJS_FORMULA[ph.key] ?? [];
      if (!bagTotal) {
        return { key: ph.key, costPerKg: 0, totalPhaseCost: 0, hasPrices: false };
      }
      const costPerBag = rows.reduce((sum, r) => {
        if (r.kg == null) return sum;
        const price = Number(ingredientPrices[r.ingredient]) || 0;
        return sum + r.kg * price;
      }, 0);
      const costPerKg = costPerBag / bagTotal;
      const totalPhaseCost = costPerKg * req.totalKgFlock;
      const hasPrices = rows.some(r => r.kg != null && Number(ingredientPrices[r.ingredient]) > 0);
      return { key: ph.key, costPerKg, totalPhaseCost, hasPrices };
    }

    // Ugachick / Hendrix — use starter mix cost for pre-starter if no dedicated mix
    const formulaKey = ph.key === "preStarter" ? "starter" : ph.key;
    const formula = BROILER_FORMULAS[formulaKey];
    if (!formula) {
      return { key: ph.key, costPerKg: 0, totalPhaseCost: 0, hasPrices: false };
    }
    const costPer100kg = formula.reduce((sum, row) => {
      const kg = row[selectedFormula as "ugachick" | "hendrix"] ?? 0;
      const price = Number(ingredientPrices[row.ingredient]) || 0;
      return sum + (kg * price);
    }, 0);
    const costPerKg = costPer100kg / 100;
    const totalPhaseCost = costPerKg * req.totalKgFlock;
    const hasPrices = formula.some(row => Number(ingredientPrices[row.ingredient]) > 0);
    return { key: ph.key, costPerKg, totalPhaseCost, hasPrices };
  });
  const cardGrandCost = cardPhaseCosts.reduce((s, p) => s + p.totalPhaseCost, 0);
  const cardAnyPriced = cardPhaseCosts.some(p => p.hasPrices);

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
          <div className="flex flex-col items-end gap-2">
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
            {selectedFormula === "koudijs" && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Koudijs type:</span>
                <div className="flex rounded-lg overflow-hidden border border-border text-xs">
                  <button
                    onClick={() => changeKoudijsVariant("broken")}
                    className={`px-3 py-1 font-semibold ${koudijsVariant === "broken" ? "bg-violet-600 text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}
                  >
                    Broken / KBC
                  </button>
                  <button
                    onClick={() => changeKoudijsVariant("pellets")}
                    className={`px-3 py-1 font-semibold ${koudijsVariant === "pellets" ? "bg-violet-600 text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}
                  >
                    Pellets (De Heus)
                  </button>
                </div>
              </div>
            )}
            <span className="text-xs text-muted-foreground">Prices saved per formula · shared across devices</span>
          </div>
        </div>

        {/* Phase requirement cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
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
              {(() => {
                const cost = cardPhaseCosts.find(x => x.key === ph.key);
                if (!cost || !cost.hasPrices || cost.totalPhaseCost <= 0) return null;
                return (
                  <div className="mt-3 pt-3 border-t border-border/50">
                    <p className="text-xs text-muted-foreground">Est. phase cost</p>
                    <p className="text-lg font-display font-bold text-amber-700">{UGX(cost.totalPhaseCost)}</p>
                    <p className="text-xs text-muted-foreground">{UGX(cost.costPerKg)}/kg mix</p>
                  </div>
                );
              })()}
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
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-orange-800">Total Feed for Full Cycle (Day 1–42)</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {startingBirds !== currentBirds
                ? `Completed phases: ${startingBirds.toLocaleString()} birds (start) · Active/future: ${currentBirds.toLocaleString()} birds (live)`
                : `Based on ${currentBirds.toLocaleString()} birds`}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-6">
            <div className="text-right">
              <p className="text-2xl font-display font-bold text-orange-700">{Math.round(grandTotalKg).toLocaleString()} kg</p>
              <p className="text-xs text-muted-foreground">{currentBirds > 0 ? (grandTotalKg / currentBirds).toFixed(2) : "—"} kg/bird (live)</p>
            </div>
            {cardAnyPriced && cardGrandCost > 0 && (
              <div className="text-right border-l border-orange-200 pl-6">
                <p className="text-xs font-semibold text-amber-800 mb-0.5">Est. total feed cost</p>
                <p className="text-2xl font-display font-bold text-amber-700">{UGX(cardGrandCost)}</p>
                <p className="text-xs text-muted-foreground">
                  {currentBirds > 0 ? `${UGX(cardGrandCost / currentBirds)}/bird (live)` : ""}
                  {" · enter ingredient prices below"}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Unified formula + cost table */}
        {(() => {
          const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;

          // ── Koudijs-specific table ──────────────────────────────────────────
          if (selectedFormula === "koudijs" && koudijsVariant === "pellets") {
            const pelletIngs = KOUDIJS_PELLET_INGREDIENTS;
            return (
              <div className="space-y-6">
                <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-2xl px-5 py-4">
                  <span className="text-emerald-600 text-lg mt-0.5">🌾</span>
                  <div>
                    <p className="text-sm font-bold text-emerald-800">Koudijs Pellets — De Heus Complete Feed</p>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      Performance programme. These are complete feeds (no mixing). Enter the price per kg for each product.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-border shadow-sm">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-border bg-muted/30">
                        <th className="text-left px-4 py-3 font-bold text-foreground">Feed Product</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Phase / Days</th>
                        <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Intake per bird</th>
                        <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Price / kg (UGX)</th>
                        <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Est. phase cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {KOUDIJS_PELLET_PHASES.map((ph, i) => {
                        const ing = pelletIngs[i];
                        const price = Number(ingredientPrices[ing]) || 0;
                        const req = phaseReqs.find(r => r.key === ph.key);
                        const totalKg = req?.totalKgFlock ?? 0;
                        const phaseCost = price * totalKg;
                        return (
                          <tr key={ph.key} className="border-b border-border/40 hover:bg-muted/20">
                            <td className="px-4 py-3 font-semibold text-foreground">{ing}</td>
                            <td className="px-4 py-3">
                              <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: ph.pillBg, color: ph.pillText }}>
                                {ph.label}
                              </span>
                              <span className="text-xs text-muted-foreground ml-2">{ph.days}</span>
                            </td>
                            <td className="px-4 py-3 text-right font-medium">{ph.totalGPerBird.toLocaleString()} g</td>
                            <td className="px-4 py-3 text-right">
                              <input
                                type="number" min={0} placeholder="0"
                                value={ingredientPrices[ing] ?? ""}
                                onChange={e => updatePrice(ing, e.target.value)}
                                className="w-28 px-2 py-1 border border-border rounded-lg text-sm outline-none text-center focus:border-amber-400 bg-background"
                              />
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-amber-700">
                              {phaseCost > 0 ? `UGX ${Math.round(phaseCost).toLocaleString()}` : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          }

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
                  <ScrollX><table className="w-full min-w-[600px] border-collapse text-sm">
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
                              const hasBg = kg != null || note != null;
                              return (
                                <td key={ph.key} className="px-3 py-2.5 text-center border-x" style={{ background: hasBg ? ph.bg : 'transparent', borderColor: `${ph.color}22` }}>
                                  {note ? (
                                    <div className="text-xs font-semibold text-violet-700">{note}</div>
                                  ) : kg != null ? (
                                    <div className="font-bold text-foreground">{kg} kg</div>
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
                            {ph.bagTotal ? ph.bagTotal + " Kg" : "—"}
                          </td>
                        ))}
                      </tr>
                      <tr className="border-t border-border/60 bg-muted/20">
                        <td className="sticky left-0 z-10 px-4 py-2 text-xs font-medium text-muted-foreground bg-muted/20" style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                          Total feed for flock
                        </td>
                        <td className="px-3 py-2 text-center" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                        {KOUDIJS_PHASES.map(ph => {
                          if (ph.key === "preStarter") {
                            const totalKg = (134 / 1000) * startingBirds;
                            return (
                              <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-semibold text-muted-foreground" style={{ borderColor: `${ph.color}22` }}>
                                <div>{totalKg.toFixed(1)} kg</div>
                                <div className="text-violet-500 text-[10px] mt-0.5">{startingBirds.toLocaleString()} birds × 134 g</div>
                              </td>
                            );
                          }
                          const req = phaseReqs.find(r => r.key === ph.key);
                          const totalKg = req?.totalKgFlock ?? null;
                          return (
                            <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-semibold text-muted-foreground" style={{ borderColor: `${ph.color}22` }}>
                              {totalKg != null && totalKg > 0 ? `${Math.round(totalKg).toLocaleString()} kg` : "—"}
                            </td>
                          );
                        })}
                      </tr>
                      {/* Cost per kg of Koudijs mix */}
                      <tr className="border-t border-border/60 bg-amber-50/40">
                        <td className="sticky left-0 z-10 px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-50/40" style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                          Cost / kg of mix
                        </td>
                        <td className="px-3 py-2 text-center text-xs text-muted-foreground" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                        {koudijsBagCosts.map(ph => (
                          <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-semibold text-amber-800" style={{ borderColor: `${ph.color}22` }}>
                            {ph.costPerKg != null && ph.costPerKg > 0 ? UGX(ph.costPerKg) : "—"}
                          </td>
                        ))}
                      </tr>
                      {/* Estimated phase cost for Koudijs */}
                      <tr className="border-t border-amber-200 bg-amber-50/70">
                        <td className="sticky left-0 z-10 px-4 py-3 text-sm font-bold text-amber-900 bg-amber-50/70" style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}>
                          Est. phase cost
                        </td>
                        <td className="px-3 py-3 text-center text-xs text-muted-foreground" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                        {KOUDIJS_PHASES.map(ph => {
                          const bag = koudijsBagCosts.find(b => b.key === ph.key);
                          if (ph.key === "preStarter") {
                            // Pre-starter: 134 g/bird of Galdus
                            const galdusPrice = Number(ingredientPrices["Galdus Pre-Starter"]) || 0;
                            const totalKg = (134 / 1000) * startingBirds;
                            const cost = galdusPrice * totalKg;
                            return (
                              <td key={ph.key} className="px-3 py-3 text-center border-x font-display font-bold text-amber-700" style={{ borderColor: `${ph.color}22` }}>
                                {cost > 0 ? UGX(cost) : "—"}
                              </td>
                            );
                          }
                          const req = phaseReqs.find(r => r.key === ph.key);
                          const costPerKg = bag?.costPerKg ?? 0;
                          const totalKg = req?.totalKgFlock ?? 0;
                          const cost = costPerKg * totalKg;
                          return (
                            <td key={ph.key} className="px-3 py-3 text-center border-x font-display font-bold text-amber-700" style={{ borderColor: `${ph.color}22` }}>
                              {cost > 0 ? UGX(cost) : "—"}
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  </table></ScrollX>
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
                <ScrollX><table className="w-full min-w-[700px] border-collapse text-sm">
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
                            return (
                              <td
                                key={ph.key}
                                className="px-3 py-2.5 text-center border-x"
                                style={{ background: kgPer100 > 0 ? ph.bg : 'transparent', borderColor: `${ph.color}22` }}
                              >
                                <div className="font-bold text-foreground text-sm">{kgPer100 > 0 ? `${kgPer100.toFixed(1)} kg` : "—"}</div>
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
                        </td>
                      ))}
                    </tr>
                    {/* Cost per kg of mixed feed */}
                    <tr className="border-t border-border/60 bg-amber-50/40">
                      <td
                        className="sticky left-0 z-10 px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-50/40"
                        style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                      >
                        Cost / kg of mix
                      </td>
                      <td className="px-3 py-2 text-center text-xs text-muted-foreground" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                      {phaseCosts.map(ph => (
                        <td key={ph.key} className="px-3 py-2 text-center border-x text-xs font-semibold text-amber-800" style={{ borderColor: `${ph.color}22` }}>
                          {ph.costPerKg > 0 ? UGX(ph.costPerKg) : "—"}
                        </td>
                      ))}
                    </tr>
                    {/* Estimated phase cost */}
                    <tr className="border-t border-amber-200 bg-amber-50/70">
                      <td
                        className="sticky left-0 z-10 px-4 py-3 text-sm font-bold text-amber-900 bg-amber-50/70"
                        style={{ boxShadow: '1px 0 0 0 hsl(var(--border))' }}
                      >
                        Est. phase cost
                      </td>
                      <td className="px-3 py-3 text-center text-xs text-muted-foreground" style={{ background: 'hsl(var(--muted) / 0.25)' }}>—</td>
                      {phaseCosts.map(ph => (
                        <td key={ph.key} className="px-3 py-3 text-center border-x font-display font-bold text-amber-700" style={{ borderColor: `${ph.color}22` }}>
                          {ph.totalPhaseCost > 0 ? UGX(ph.totalPhaseCost) : "—"}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table></ScrollX>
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

        {/* ── Total Feed Requirements by Growth Stage (non-pellet formulas) ── */}
        {!(selectedFormula === "koudijs" && koudijsVariant === "pellets") && (
          <div className="mt-10">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="text-xl font-display font-bold text-foreground">
                  Total Feed Requirements by Growth Stage
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Exact ingredient amounts needed for {currentBirds.toLocaleString()} live birds, by phase.
                </p>
              </div>
              <div className="flex-shrink-0 bg-orange-50 border border-orange-200 rounded-xl px-4 py-2.5 text-right">
                <p className="text-xs font-medium text-orange-700 uppercase tracking-wide">Live Birds</p>
                <p className="text-2xl font-extrabold text-orange-700">{currentBirds.toLocaleString()}</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-border shadow-sm">
              <table className="w-full min-w-[700px] text-sm border-collapse">
                <thead>
                  <tr className="border-b-2 border-border bg-muted/30">
                    <th className="sticky left-0 z-10 bg-muted/30 text-left px-4 py-3 font-bold text-foreground">Growth Stage</th>
                    <th className="text-center px-3 py-3 font-semibold text-muted-foreground">Days</th>
                    <th className="text-center px-3 py-3 font-semibold text-muted-foreground">Total Feed (kg)</th>
                    {selectedFormula === "koudijs" ? (
                      KOUDIJS_INGREDIENTS.map(ing => (
                        <th key={ing} className="text-center px-3 py-3 font-semibold text-muted-foreground text-xs">{ing}<br/><span className="font-normal">(kg)</span></th>
                      ))
                    ) : (
                      BROILER_INGREDIENTS.map(ing => (
                        <th key={ing} className="text-center px-3 py-3 font-semibold text-muted-foreground text-xs">{ing}<br/><span className="font-normal">(kg)</span></th>
                      ))
                    )}
                  </tr>
                </thead>
                <tbody>
                  {phaseReqs.map(ph => {
                    const totalKg = ph.totalKgFlock;
                    return (
                      <tr key={ph.key} className="border-b border-border/50">
                        <td className="sticky left-0 z-10 bg-card px-4 py-3 font-semibold">
                          <span className="inline-block w-2 h-2 rounded-full mr-2" style={{ background: ph.color }} />
                          {ph.label}
                        </td>
                        <td className="text-center px-3 py-3 text-muted-foreground text-xs">{ph.days}</td>
                        <td className="text-center px-3 py-3 font-bold" style={{ color: ph.color }}>
                          {Math.round(totalKg).toLocaleString()}
                        </td>
                        {selectedFormula === "koudijs" ? (
                          KOUDIJS_INGREDIENTS.map(ing => {
                            const bagTotal = KOUDIJS_BAG_TOTALS[ph.key] || 0;
                            const row = KOUDIJS_FORMULA[ph.key]?.find(r => r.ingredient === ing);
                            const kgInBag = row?.kg ?? 0;
                            const kgNeeded = bagTotal > 0 ? (kgInBag / bagTotal) * totalKg : 0;
                            return (
                              <td key={ing} className="text-center px-3 py-3 font-medium">
                                {kgNeeded > 0 ? Math.round(kgNeeded).toLocaleString() : "—"}
                              </td>
                            );
                          })
                        ) : (
                          BROILER_INGREDIENTS.map(ing => {
                            const formulaKey = ph.key === "preStarter" ? "starter" : ph.key;
                            const row = BROILER_FORMULAS[formulaKey]?.find(r => r.ingredient === ing);
                            const pct = row ? (row[selectedFormula as "ugachick" | "hendrix"] ?? 0) / 100 : 0;
                            const kgNeeded = pct * totalKg;
                            return (
                              <td key={ing} className="text-center px-3 py-3 font-medium">
                                {kgNeeded > 0 ? Math.round(kgNeeded).toLocaleString() : "—"}
                              </td>
                            );
                          })
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/30 border-t-2 border-border font-bold">
                    <td className="sticky left-0 z-10 bg-muted/30 px-4 py-3">Total</td>
                    <td className="text-center px-3 py-3">—</td>
                    <td className="text-center px-3 py-3 text-orange-700">
                      {Math.round(phaseReqs.reduce((s, p) => s + p.totalKgFlock, 0)).toLocaleString()} kg
                    </td>
                    {(selectedFormula === "koudijs" ? KOUDIJS_INGREDIENTS : BROILER_INGREDIENTS).map(ing => {
                      const total = phaseReqs.reduce((sum, ph) => {
                        const totalKg = ph.totalKgFlock;
                        if (selectedFormula === "koudijs") {
                          const bagTotal = KOUDIJS_BAG_TOTALS[ph.key] || 0;
                          const row = KOUDIJS_FORMULA[ph.key]?.find(r => r.ingredient === ing);
                          const kgInBag = row?.kg ?? 0;
                          return sum + (bagTotal > 0 ? (kgInBag / bagTotal) * totalKg : 0);
                        } else {
                          const formulaKey = ph.key === "preStarter" ? "starter" : ph.key;
                          const row = BROILER_FORMULAS[formulaKey]?.find(r => r.ingredient === ing);
                          const pct = row ? (row[selectedFormula as "ugachick" | "hendrix"] ?? 0) / 100 : 0;
                          return sum + pct * totalKg;
                        }
                      }, 0);
                      return (
                        <td key={ing} className="text-center px-3 py-3">
                          {total > 0 ? Math.round(total).toLocaleString() : "—"}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Ingredient amounts are scaled from the mix formula to the total feed required for {currentBirds.toLocaleString()} live birds.
            </p>
          </div>
        )}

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
  const isHendrix = activePreset.startsWith('hendrix');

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
    const parsed = field === 'name' ? value : (value === "" ? 0 : parseFloat(value));
    updated[index] = { ...updated[index], [field]: parsed };
    // Hendrix: keep linked columns in sync (starter↔grower, preLayer↔prePeak)
    if (isHendrix && field !== 'name') {
      if (field === 'starter') updated[index] = { ...updated[index], grower: parsed as number };
      if (field === 'preLayer') updated[index] = { ...updated[index], prePeak: parsed as number };
    }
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

  // For Hendrix: 5 phases matching the Hendrix chart exactly.
  // For Koudijs: original 8 phases.
  const phases: PhaseKey[] = isHendrix
    ? ['starter', 'developer', 'preLayer', 'layer1', 'layer2']
    : ['preStarter', 'starter', 'grower', 'developer', 'preLayer', 'prePeak', 'layer1', 'layer2'];

  // ── Live birds (auto-updates from summary) ───────────────────────────────
  const liveBirds     = summary?.currentLiveBirds ?? flock?.numberOfBirds ?? 0;
  const initialBirds  = flock?.numberOfBirds ?? 0;
  const deaths        = initialBirds - liveBirds;
  const endOfCycleWeek = flock?.endOfCycleWeek ?? 80;

  // ── Phase definitions ─────────────────────────────────────────────────────
  const PHASE_DEFS = useMemo<PhaseDef[]>(() => isHendrix ? [
    // Hendrix 5 phases — matches the chart columns exactly
    { key: 'starter',   label: 'Chick',   startWeek:  0, endWeek:  8, calcEndWeek:  8, group: 'chick'      },
    { key: 'developer', label: 'Grower',  startWeek:  8, endWeek: 17, calcEndWeek: 17, group: 'growth'     },
    { key: 'preLayer',  label: 'Pre-lay', startWeek: 17, endWeek: 20, calcEndWeek: 20, group: 'prelay'     },
    { key: 'layer1',    label: 'Layer 1', startWeek: 20, endWeek: 40, calcEndWeek: 40, group: 'production' },
    { key: 'layer2',    label: 'Layer 2', startWeek: 40, endWeek: endOfCycleWeek, calcEndWeek: endOfCycleWeek + 1, group: 'production' },
  ] : [
    // Koudijs / custom: original 8 phases
    { key: 'preStarter', label: 'Pre Starter', startWeek:  0, endWeek:  1, calcEndWeek:  1,                           group: 'chick'      },
    { key: 'starter',    label: 'Starter',     startWeek:  2, endWeek:  6, calcEndWeek:  7,                           group: 'chick'      },
    { key: 'grower',     label: 'Grower',      startWeek:  7, endWeek: 10, calcEndWeek: 11,                           group: 'growth'     },
    { key: 'developer',  label: 'Developer',   startWeek: 11, endWeek: 17, calcEndWeek: 18,                           group: 'growth'     },
    { key: 'preLayer',   label: 'Pre Layer',   startWeek: 18, endWeek: 19, calcEndWeek: 20,                           group: 'prelay'     },
    { key: 'prePeak',    label: 'Pre Peak',    startWeek: 20, endWeek: 28, calcEndWeek: 29,                           group: 'production' },
    { key: 'layer1',     label: 'Layer 1',     startWeek: 29, endWeek: 45, calcEndWeek: 46,                           group: 'production' },
    { key: 'layer2',     label: 'Layer 2',     startWeek: 46, endWeek: endOfCycleWeek, calcEndWeek: endOfCycleWeek + 1, group: 'production' },
  ], [isHendrix, endOfCycleWeek]);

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
                    {/* Hendrix group */}
                    <div className="px-4 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-widest text-amber-700 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                      Hendrix
                    </div>
                    {Object.entries(PRESETS).filter(([, p]) => p.brand === 'Hendrix').map(([key, preset]) => (
                      <button
                        key={key}
                        onClick={() => key === activePreset ? setPresetOpen(false) : handleApplyPreset(key)}
                        className="w-full flex items-start gap-3 px-4 py-2.5 hover:bg-amber-50 transition-colors text-left"
                      >
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1" style={{ background: preset.color }} />
                        <div className="flex-1">
                          <div className="font-semibold text-sm text-foreground">{preset.label}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">{preset.description}</div>
                        </div>
                        {key === activePreset && <Check className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: preset.color }} />}
                      </button>
                    ))}
                    {/* Koudijs group */}
                    <div className="px-4 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-widest text-green-700 flex items-center gap-1.5 border-t border-border mt-1">
                      <span className="w-2 h-2 rounded-full bg-green-600 inline-block" />
                      Koudijs
                    </div>
                    {Object.entries(PRESETS).filter(([, p]) => p.brand === 'Koudijs').map(([key, preset]) => (
                      <button
                        key={key}
                        onClick={() => key === activePreset ? setPresetOpen(false) : handleApplyPreset(key)}
                        className="w-full flex items-start gap-3 px-4 py-2.5 hover:bg-muted/60 transition-colors text-left"
                      >
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1" style={{ background: preset.color }} />
                        <div className="flex-1">
                          <div className="font-semibold text-sm text-foreground">{preset.label}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">{preset.description}</div>
                        </div>
                        {key === activePreset && <Check className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: preset.color }} />}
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
              className="flex items-center gap-2 px-6 py-2.5 bg-[#08544a] hover:bg-[#0a6357] text-white rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50"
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
            <ScrollX><table className="w-full min-w-[1000px] border-collapse text-sm">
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

              </tbody>
            </table></ScrollX>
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
            <ListBox id="feed-formulation-4" label="requirements"><table className="w-full min-w-[900px] text-sm border-collapse">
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
                  <th
                    className="sticky top-0 z-[24] px-3 py-3.5 text-center font-bold whitespace-nowrap"
                    style={{ background: '#f8f8f6', borderTop: '3px solid #d97706', color: '#92400e', boxShadow: '0 3px 8px -2px rgba(0,0,0,0.12)' }}
                  >
                    Phase Cost
                    <div className="text-xs font-normal opacity-60">(UGX)</div>
                  </th>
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
                            colSpan={4 + ingredients.length}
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

                        {/* Phase Cost column — always visible */}
                        {(() => {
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
                              ) : (
                                <span className="text-xs text-muted-foreground/50">Set prices</span>
                              )}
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
            </table></ListBox>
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
