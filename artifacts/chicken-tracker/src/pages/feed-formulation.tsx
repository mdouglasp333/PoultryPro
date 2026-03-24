import { 
  useGetFeedFormulation, 
  useUpdateFeedFormulation,
  FeedIngredient
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save, AlertCircle } from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function FeedFormulationPage() {
  const { data: formulation, isLoading } = useGetFeedFormulation();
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
    const newIngredients = [...ingredients];
    const numValue = value === "" ? 0 : parseFloat(value);
    
    newIngredients[index] = {
      ...newIngredients[index],
      [field]: field === 'name' ? value : numValue
    };
    setIngredients(newIngredients);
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

  if (isLoading) return <Layout><div className="p-8 text-center">Loading formulation...</div></Layout>;

  const phases = ['preStarter', 'starter', 'grower', 'developer', 'preLayer', 'prePeak', 'layer1', 'layer2'] as const;
  const phaseLabels = ['Pre Starter', 'Starter', 'Grower', 'Developer', 'Pre Layer', 'Pre Peak', 'Layer 1', 'Layer 2'];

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
            
            {/* Totals Row */}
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
    </Layout>
  );
}
