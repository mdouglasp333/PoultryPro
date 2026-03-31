import { 
  useGetFeedFormulation, 
  useUpdateFeedFormulation,
  useGetFlock,
  useGetSummary,
  useApplyFeedFormulaPreset,
  FeedIngredient
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save, AlertCircle, FlaskConical, Bird, ChevronDown, Check } from "lucide-react";
import { useAuth } from "@/lib/auth";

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
                        const t   = phaseTheme(phase);
                        const val = ing[phase] ?? 0;
                        return (
                          <td
                            key={phase}
                            className="px-2 py-3 text-center border-x transition-colors"
                            style={{
                              background: val > 0
                                ? isHovered
                                  ? `${ingColor}18`
                                  : t.rowBg
                                : isHovered
                                  ? `${ingColor}0a`
                                  : 'transparent',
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
                          <span
                            className="font-extrabold text-base"
                            style={{ color: theme.feedColor }}
                          >
                            {fmt(row.totalFeedKg)}
                          </span>
                        </td>

                        {/* Per-ingredient */}
                        {row.ingBreakdown.map((ing, ii) => {
                          const ingColor = ING_COLORS[ii % ING_COLORS.length];
                          return (
                            <td
                              key={ing.name}
                              className="px-3 py-3.5 text-center"
                              style={{ background: ii % 2 === 0 ? `${ingColor}07` : 'transparent' }}
                            >
                              {ing.inMix === 0 ? (
                                <span className="text-muted-foreground/30 text-base">—</span>
                              ) : (
                                <span className="font-semibold" style={{ color: ingColor }}>{fmt(ing.kg)}</span>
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
                  {grandIngTotals.map((kg, i) => {
                    const ingColor = ING_COLORS[i % ING_COLORS.length];
                    return (
                      <td
                        key={i}
                        className="px-3 py-4 text-center font-bold"
                        style={{ background: i % 2 === 0 ? `${ingColor}07` : 'transparent' }}
                      >
                        <span style={{ color: ingColor }}>{fmt(kg)}</span>
                        <div className="text-xs font-normal opacity-60" style={{ color: ingColor }}>kg</div>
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
