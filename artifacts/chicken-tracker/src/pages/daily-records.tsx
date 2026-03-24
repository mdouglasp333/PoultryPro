import { useState } from "react";
import { 
  useGetDailyRecords, 
  useCreateDailyRecord, 
  useDeleteDailyRecord,
  DailyRecord
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Calendar } from "lucide-react";
import { format } from "date-fns";

const recordSchema = z.object({
  date: z.string().min(1, "Date is required"),
  feedConsumedKg: z.coerce.number().min(0).default(0),
  eggsCollected: z.coerce.number().min(0).default(0),
  eggsSold: z.coerce.number().min(0).default(0),
  eggRevenueUgx: z.coerce.number().min(0).default(0),
  birdsCulledSold: z.coerce.number().min(0).default(0),
  cullRevenueUgx: z.coerce.number().min(0).default(0),
  deadBirdsToday: z.coerce.number().min(0).default(0),
  notes: z.string().optional(),
});

type RecordFormValues = z.infer<typeof recordSchema>;

export default function DailyRecords() {
  const { data: records, isLoading } = useGetDailyRecords();
  const createMutation = useCreateDailyRecord();
  const deleteMutation = useDeleteDailyRecord();
  const queryClient = useQueryClient();
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const form = useForm<RecordFormValues>({
    resolver: zodResolver(recordSchema),
    defaultValues: {
      date: new Date().toISOString().split('T')[0],
      feedConsumedKg: 0, eggsCollected: 0, eggsSold: 0, eggRevenueUgx: 0,
      birdsCulledSold: 0, cullRevenueUgx: 0, deadBirdsToday: 0, notes: ""
    }
  });

  const onSubmit = (data: RecordFormValues) => {
    createMutation.mutate(
      { data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          setIsDialogOpen(false);
          form.reset();
        }
      }
    );
  };

  const handleDelete = (id: number) => {
    if (confirm("Delete this record?")) {
      deleteMutation.mutate(
        { id },
        { onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
        }}
      );
    }
  };

  return (
    <Layout>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Daily Records</h1>
          <p className="text-muted-foreground mt-1">Log daily feed, egg collection, and mortality.</p>
        </div>
        <button 
          onClick={() => setIsDialogOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
        >
          <Plus className="w-5 h-5" />
          Add Record
        </button>
      </div>

      {isDialogOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-border flex justify-between items-center sticky top-0 bg-card z-10">
              <h2 className="text-xl font-bold font-display">New Daily Record</h2>
              <button onClick={() => setIsDialogOpen(false)} className="text-muted-foreground hover:text-foreground">✕</button>
            </div>
            <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-6">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium mb-2">Date</label>
                  <input type="date" {...form.register("date")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Feed Consumed (kg)</label>
                  <input type="number" step="0.1" {...form.register("feedConsumedKg")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 p-4 bg-muted/30 rounded-xl border border-border/50">
                <div>
                  <label className="block text-sm font-medium mb-2">Eggs Collected</label>
                  <input type="number" {...form.register("eggsCollected")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Eggs Sold</label>
                  <input type="number" {...form.register("eggsSold")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Egg Revenue (UGX)</label>
                  <input type="number" {...form.register("eggRevenueUgx")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 p-4 bg-destructive/5 rounded-xl border border-destructive/20">
                <div>
                  <label className="block text-sm font-medium text-destructive mb-2">Dead Birds Today</label>
                  <input type="number" {...form.register("deadBirdsToday")} className="w-full px-4 py-2 rounded-xl border border-destructive/30 focus:ring-2 focus:ring-destructive/20 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Birds Culled/Sold</label>
                  <input type="number" {...form.register("birdsCulledSold")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Cull Revenue (UGX)</label>
                  <input type="number" {...form.register("cullRevenueUgx")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Notes</label>
                <textarea {...form.register("notes")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none min-h-[100px]" />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <button type="button" onClick={() => setIsDialogOpen(false)} className="px-6 py-2 rounded-xl font-medium border border-border hover:bg-muted transition-colors">Cancel</button>
                <button type="submit" disabled={createMutation.isPending} className="px-6 py-2 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
                  {createMutation.isPending ? "Saving..." : "Save Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="table-container">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading records...</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th>Date</th>
                <th>Feed (kg)</th>
                <th>Eggs Coll.</th>
                <th>Revenue</th>
                <th>Mortality</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {records?.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((row) => (
                <tr key={row.id}>
                  <td className="font-medium">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground" />
                      {format(new Date(row.date), 'MMM dd, yyyy')}
                    </div>
                  </td>
                  <td>{row.feedConsumedKg}</td>
                  <td>{row.eggsCollected}</td>
                  <td className="text-primary font-medium">UGX {row.eggRevenueUgx?.toLocaleString()}</td>
                  <td>
                    {row.deadBirdsToday ? (
                      <span className="inline-flex items-center px-2 py-1 rounded-md bg-destructive/10 text-destructive text-xs font-bold">
                        {row.deadBirdsToday} dead
                      </span>
                    ) : "-"}
                  </td>
                  <td className="text-right">
                    <button 
                      onClick={() => handleDelete(row.id)}
                      className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {!records?.length && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground">No daily records found. Add one to get started.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
