import { 
  useGetFeedFormulation, 
  useUpdateFeedFormulation,
  useGetFlock,
  FeedIngredient
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useState, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save, AlertCircle, FlaskConical } from "lucide-react";
import { useAuth } from "@/lib/auth";

// ── Feed intake per bird per day (kg) — mirrors summary.ts ──────────────────
function getFeedPerBirdKg(ageWeeks: number): number {
  if (ageWeeks < 1)  return 0.011;
  if (ageWeeks < 2)  return 0.019;
  if (ageWeeks < 3)  return 0.026;
  if (ageWeeks < 4)  return 0.032;
  if (ageWeeks < 5)  return 0.038;
  if (ageWeeks < 6)  return 0.043;
  if (ageWeeks < 7)  return 0.049;
  if (ageWeeks < 8)  return 0.053;
  if (ageWeeks < 12) return 0.060;
  if (ageWeeks < 16) return 0.075;
  if (ageWeeks < 18) return 0.090;
  if (ageWeeks < 20) return 0.100;
  return 0.110;
}

// Total feed consumed per bird across [startWeek, endWeek) in kg
function phaseFeedPerBird(startWeek: number, endWeek: number): number {
  let total = 0;
  for (let w = startWeek; w < endWeek; w++) {
    total += getFeedPerBirdKg(w) * 7;
  }
  return total;
}

const fmt = (n: number) =>
  n >= 1000
    ? n.toLocaleString("en-UG", { maximumFractionDigits: 0 })
    : n.toLocaleString("en-UG", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

type PhaseKey = 'preStarter' | 'starter' | 'grower' | 'developer' | 'preLayer' | 'prePeak' | 'layer1' | 'layer2';

interface PhaseDef {
  key:       PhaseKey;
  label:     string;
  startWeek: number;
  endWeek:   number;
}

export default function FeedFormulationPage() {
  const { data: formulation, isLoading } = useGetFeedFormulation();
  const { data: flock } = useGetFlock();
  const updateMutation = useUpdateFeedFormulation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isUser = user?.role === "user";

  const [ingredients, setIngredients] = useState<FeedIngredient[]>([]);

  useEffect(() => {
    if (formulation?.ingredients) {
      setIngredients(formulation.ingredients);
    }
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

  // ── Requirements table data ─────────────────────────────────────────────────
  const endOfCycleWeek = flock?.endOfCycleWeek ?? 80;
  const numberOfBirds  = flock?.numberOfBirds  ?? 0;

  const PHASE_DEFS = useMemo<PhaseDef[]>(() => [
    { key: 'preStarter', label: 'Pre Starter', startWeek:  0, endWeek:  1 },
    { key: 'starter',    label: 'Starter',     startWeek:  1, endWeek:  6 },
    { key: 'grower',     label: 'Grower',      startWeek:  6, endWeek: 10 },
    { key: 'developer',  label: 'Developer',   startWeek: 10, endWeek: 17 },
    { key: 'preLayer',   label: 'Pre Layer',   startWeek: 17, endWeek: 19 },
    { key: 'prePeak',    label: 'Pre Peak',    startWeek: 19, endWeek: 28 },
    { key: 'layer1',     label: 'Layer 1',     startWeek: 28, endWeek: 45 },
    { key: 'layer2',     label: 'Layer 2',     startWeek: 45, endWeek: endOfCycleWeek },
  ], [endOfCycleWeek]);

  // For each phase: { totalFeedKg, ingredients: { name, kg }[] }
  const reqRows = useMemo(() => {
    return PHASE_DEFS.map((phase) => {
      const feedPerBird  = phaseFeedPerBird(phase.startWeek, phase.endWeek);
      const totalFeedKg  = feedPerBird * numberOfBirds;
      const weeksDuration = phase.endWeek - phase.startWeek;
      const daysDuration  = weeksDuration * 7;

      // Mix total for this phase (sum of all ingredient amounts)
      const mixTotal = ingredients.reduce((sum, ing) => sum + (ing[phase.key] ?? 0), 0);

      // Per-ingredient totals
      const ingBreakdown = ingredients.map((ing) => {
        const fraction = mixTotal > 0 ? (ing[phase.key] ?? 0) / mixTotal : 0;
        return {
          name:  ing.name,
          kg:    fraction * totalFeedKg,
          inMix: ing[phase.key] ?? 0,
        };
      });

      return {
        phase,
        weeksDuration,
        daysDuration,
        totalFeedKg,
        ingBreakdown,
        mixTotal,
      };
    });
  }, [PHASE_DEFS, ingredients, numberOfBirds]);

  // Grand totals
  const grandTotalFeed = reqRows.reduce((s, r) => s + r.totalFeedKg, 0);
  const grandIngTotals = ingredients.map((_, i) =>
    reqRows.reduce((s, r) => s + r.ingBreakdown[i].kg, 0)
  );

  if (isLoading) return <Layout><div className="p-8 text-center">Loading formulation...</div></Layout>;

  return (
    <Layout>
      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Feed Formulation</h1>
          <p className="text-muted-foreground mt-1">Define ingredient mixtures for each growth phase (kg per mix).</p>
        </div>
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

      <div className="bg-amber-500/10 border border-amber-500/20 text-amber-800 rounded-xl p-4 mb-6 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <p className="text-sm">
          <strong>Note:</strong> Changes to ingredient prices or mixture ratios will immediately recalculate projected feed costs across the entire dashboard based on your current flock size.
        </p>
      </div>

      {/* ── Formulation mix table ─────────────────────────────────────────── */}
      <div className="table-container overflow-x-auto">
        <table className="w-full min-w-[1000px]">
          <thead>
            <tr>
              <th className="sticky left-0 bg-muted/95 backdrop-blur-md z-10 shadow-[1px_0_0_0_hsl(var(--border))]">Ingredient</th>
              <th>Price/kg (UGX)</th>
              {phaseLabels.map(label => <th key={label} className="text-center">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {ingredients.map((ing, i) => (
              <tr key={ing.name}>
                <td className="sticky left-0 bg-card z-10 shadow-[1px_0_0_0_hsl(var(--border))] font-medium">
                  {ing.name}
                </td>
                <td>
                  <input 
                    type="number" 
                    value={ing.pricePerKgUgx || ''} 
                    onChange={(e) => handleChange(i, 'pricePerKgUgx', e.target.value)}
                    disabled={isUser}
                    className={`w-24 px-2 py-1 border border-border rounded text-sm outline-none ${isUser ? "opacity-60 cursor-not-allowed bg-muted" : "focus:border-primary"}`}
                  />
                </td>
                {phases.map(phase => (
                  <td key={phase} className="text-center">
                    <input 
                      type="number" 
                      value={ing[phase] || ''} 
                      onChange={(e) => handleChange(i, phase, e.target.value)}
                      disabled={isUser}
                      className={`w-16 px-2 py-1 text-center border border-transparent rounded text-sm outline-none transition-colors ${isUser ? "opacity-60 cursor-not-allowed bg-muted" : "hover:border-border focus:border-primary focus:bg-primary/5"}`}
                      placeholder="-"
                    />
                  </td>
                ))}
              </tr>
            ))}
            
            {/* Mix totals row */}
            <tr className="bg-muted/30 font-bold border-t-2 border-border">
              <td className="sticky left-0 bg-muted/95 z-10 shadow-[1px_0_0_0_hsl(var(--border))] py-4">Total Mix Size (kg)</td>
              <td></td>
              {phases.map(phase => {
                const total = ingredients.reduce((sum, ing) => sum + (ing[phase] || 0), 0);
                return <td key={phase} className="text-center py-4">{total}</td>;
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* ── Feed Requirements by Growth Stage ────────────────────────────── */}
      <div className="mt-12">
        <div className="flex items-start gap-3 mb-2">
          <FlaskConical className="w-6 h-6 text-primary mt-1 flex-shrink-0" />
          <div>
            <h2 className="text-xl font-display font-bold text-foreground">Total Feed Requirements by Growth Stage</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Projected total feed and ingredient quantities for the full cycle based on{" "}
              <span className="font-semibold text-foreground">{numberOfBirds.toLocaleString()} birds</span>.
              Ingredient totals are proportional to the mix formula above.
            </p>
          </div>
        </div>

        {numberOfBirds === 0 ? (
          <div className="mt-4 bg-muted/40 border border-border rounded-xl p-6 text-center text-muted-foreground text-sm">
            Configure your flock in Settings to see feed requirement projections.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border shadow-sm">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="bg-muted/60 border-b border-border">
                  <th className="sticky left-0 bg-muted/95 backdrop-blur-md z-10 text-left px-4 py-3 font-semibold text-foreground">
                    Growth Stage
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-foreground whitespace-nowrap">Duration</th>
                  <th className="px-3 py-3 text-center font-semibold text-primary whitespace-nowrap">Total Feed (kg)</th>
                  {ingredients.map(ing => (
                    <th key={ing.name} className="px-3 py-3 text-center font-semibold text-foreground whitespace-nowrap">
                      {ing.name} (kg)
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reqRows.map((row, ri) => {
                  const isLayerPhase = row.phase.key === 'layer1' || row.phase.key === 'layer2';
                  return (
                    <tr
                      key={row.phase.key}
                      className={[
                        ri % 2 === 0 ? "bg-card" : "bg-muted/20",
                        isLayerPhase ? "border-l-2 border-l-primary/40" : "",
                        "border-b border-border/50 hover:bg-primary/5 transition-colors",
                      ].join(" ")}
                    >
                      {/* Stage name */}
                      <td className={`sticky left-0 z-10 px-4 py-3 font-medium ${ri % 2 === 0 ? "bg-card" : "bg-muted/20"}`}>
                        <div className="flex items-center gap-2">
                          {isLayerPhase && (
                            <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block flex-shrink-0" />
                          )}
                          {row.phase.label}
                        </div>
                        <div className="text-xs text-muted-foreground font-normal">
                          Wk {row.phase.startWeek}–{row.phase.endWeek}
                        </div>
                      </td>

                      {/* Duration */}
                      <td className="px-3 py-3 text-center text-muted-foreground">
                        <span className="font-medium text-foreground">{row.weeksDuration}</span> wks
                        <div className="text-xs text-muted-foreground">{row.daysDuration} days</div>
                      </td>

                      {/* Total feed */}
                      <td className="px-3 py-3 text-center">
                        <span className="font-bold text-primary text-base">{fmt(row.totalFeedKg)}</span>
                      </td>

                      {/* Per-ingredient */}
                      {row.ingBreakdown.map((ing) => (
                        <td key={ing.name} className="px-3 py-3 text-center text-foreground">
                          {ing.inMix === 0 ? (
                            <span className="text-muted-foreground/40">—</span>
                          ) : (
                            <span className="font-medium">{fmt(ing.kg)}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}

                {/* Grand total row */}
                <tr className="bg-primary/8 border-t-2 border-primary/30 font-bold">
                  <td className="sticky left-0 bg-primary/8 z-10 px-4 py-4 text-foreground">
                    FULL CYCLE TOTAL
                    <div className="text-xs font-normal text-muted-foreground">Wk 0 – Wk {endOfCycleWeek}</div>
                  </td>
                  <td className="px-3 py-4 text-center text-muted-foreground">
                    <span className="font-medium text-foreground">{endOfCycleWeek}</span> wks
                    <div className="text-xs">{endOfCycleWeek * 7} days</div>
                  </td>
                  <td className="px-3 py-4 text-center">
                    <span className="text-primary text-lg font-extrabold">{fmt(grandTotalFeed)}</span>
                  </td>
                  {grandIngTotals.map((kg, i) => (
                    <td key={i} className="px-3 py-4 text-center font-bold text-foreground">
                      {fmt(kg)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-muted-foreground mt-3 pl-1">
          * Feed intake curve: Pre-Starter 11g/bird/day → Layer 110g/bird/day, ramping weekly per industry standard.
          Ingredient totals assume no mortality and mix formula as defined above.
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
