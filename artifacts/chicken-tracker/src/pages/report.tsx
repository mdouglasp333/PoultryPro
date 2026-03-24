import {
  useGetDailyRecords,
  useDeleteDailyRecord,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2, Calendar, FileText } from "lucide-react";
import { format, parseISO } from "date-fns";

function fmt(n: number | null | undefined) {
  return (n ?? 0).toLocaleString();
}

export default function Report() {
  const { data: records, isLoading } = useGetDailyRecords();
  const deleteMutation = useDeleteDailyRecord();
  const queryClient = useQueryClient();

  const sorted = records
    ? [...records].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      )
    : [];

  const totalFeed = sorted.reduce((s, r) => s + (r.feedConsumedKg ?? 0), 0);
  const totalEggs = sorted.reduce((s, r) => s + (r.eggsCollected ?? 0), 0);
  const totalRevenue = sorted.reduce(
    (s, r) => s + (r.eggRevenueUgx ?? 0) + (r.cullRevenueUgx ?? 0),
    0
  );
  const totalDead = sorted.reduce((s, r) => s + (r.deadBirdsToday ?? 0), 0);

  const handleDelete = (id: number) => {
    if (confirm("Delete this daily record? This cannot be undone.")) {
      deleteMutation.mutate(
        { id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
            queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          },
        }
      );
    }
  };

  return (
    <Layout>
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            Daily Records Report
          </h1>
          <p className="text-muted-foreground mt-1">
            Full history of all recorded days.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-card border border-border rounded-xl px-4 py-2 shadow-sm">
          <FileText className="w-4 h-4" />
          {sorted.length} {sorted.length === 1 ? "record" : "records"}
        </div>
      </div>

      {/* Summary strip */}
      {sorted.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total Feed Used", value: `${totalFeed.toFixed(1)} kg` },
            { label: "Total Eggs Collected", value: fmt(totalEggs) },
            { label: "Total Revenue", value: `UGX ${fmt(totalRevenue)}` },
            { label: "Total Bird Deaths", value: fmt(totalDead) },
          ].map((s) => (
            <div
              key={s.label}
              className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm"
            >
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">
                {s.label}
              </p>
              <p className="font-display font-bold text-lg text-foreground">
                {s.value}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="table-container">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">
            Loading records...
          </div>
        ) : sorted.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">No records yet.</p>
            <p className="text-sm mt-1">
              Go to Daily Records to add your first entry.
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Date</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Feed (kg)</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Collected</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Sold</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Egg Rev.</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Culled</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Cull Rev.</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Deaths</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Notes</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sorted.map((row) => (
                <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                      {format(parseISO(row.date), "dd MMM yyyy")}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.feedConsumedKg ?? 0}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.eggsCollected ?? 0}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.eggsSold ?? 0}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-primary font-medium">
                    {(row.eggRevenueUgx ?? 0) > 0 ? `UGX ${fmt(row.eggRevenueUgx)}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.birdsCulledSold ?? 0}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-primary font-medium">
                    {(row.cullRevenueUgx ?? 0) > 0 ? `UGX ${fmt(row.cullRevenueUgx)}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {(row.deadBirdsToday ?? 0) > 0 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-destructive/10 text-destructive text-xs font-bold">
                        {row.deadBirdsToday}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground max-w-[180px] truncate">
                    {row.notes || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleDelete(row.id)}
                      className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                      title="Delete record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
