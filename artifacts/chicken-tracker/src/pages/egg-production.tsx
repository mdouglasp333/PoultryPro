import { 
  useGetEggProduction, 
  useUpdateEggProductionWeek
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useQueryClient } from "@tanstack/react-query";
import { Egg } from "lucide-react";

export default function EggProductionPage() {
  const { data: production, isLoading } = useGetEggProduction();
  const updateMutation = useUpdateEggProductionWeek();
  const queryClient = useQueryClient();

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

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <Egg className="w-8 h-8 text-secondary-foreground" /> 
          Egg Production Tracking
        </h1>
        <p className="text-muted-foreground mt-2">Log actual eggs collected per week against projected targets.</p>
      </div>

      <div className="table-container max-w-4xl">
        {isLoading ? (
          <div className="p-8 text-center">Loading production data...</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="w-20 text-center">Week</th>
                <th className="w-32 text-center">Expected Lay Rate</th>
                <th className="w-40 text-right">Projected Eggs</th>
                <th className="w-48 text-left pl-8">Actual Eggs</th>
                <th className="text-center">Variance</th>
              </tr>
            </thead>
            <tbody>
              {production?.filter(p => p.productionPct > 0).map((row) => {
                const variance = (row.actualEggs || 0) - row.projectedEggs;
                const isPositive = variance >= 0;
                
                return (
                  <tr key={row.week}>
                    <td className="text-center font-bold text-muted-foreground">{row.week}</td>
                    <td className="text-center">{(row.productionPct * 100).toFixed(1)}%</td>
                    <td className="text-right text-muted-foreground font-medium">
                      {Math.round(row.projectedEggs).toLocaleString()}
                    </td>
                    <td className="pl-8 py-2">
                      <input
                        type="number"
                        defaultValue={row.actualEggs || ''}
                        onBlur={(e) => handleUpdate(row.week, e.target.value)}
                        className="w-32 px-3 py-2 bg-background border border-border rounded-lg focus:ring-2 focus:ring-primary/20 outline-none shadow-inner font-semibold text-foreground"
                        placeholder="Log eggs..."
                      />
                    </td>
                    <td className="text-center">
                      {(row.actualEggs !== undefined && row.actualEggs > 0) ? (
                        <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-bold ${
                          isPositive ? 'bg-green-100 text-green-800' : 'bg-destructive/10 text-destructive'
                        }`}>
                          {isPositive ? '+' : ''}{Math.round(variance).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/30">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
