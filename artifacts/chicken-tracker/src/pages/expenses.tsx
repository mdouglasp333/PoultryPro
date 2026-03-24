import { useState } from "react";
import { 
  useGetExpenses, 
  useCreateExpense, 
  useDeleteExpense,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, ReceiptText } from "lucide-react";
import { format } from "date-fns";

const CATEGORIES = [
  "Vaccinations", "Transport", "Labor", "Utilities", "Water", 
  "Electricity", "Disinfectants", "Vitamins", "Other", 
  "Galdus Layer", "KBC 30/35", "KLC 5", "Maize Broken", 
  "Maize Bran", "Soya Cake", "Sunflower Cake", "Limestone/Shells"
];

const expenseSchema = z.object({
  date: z.string().min(1, "Date is required"),
  category: z.string().min(1, "Category is required"),
  amountUgx: z.coerce.number().min(0, "Amount must be positive"),
  notes: z.string().optional(),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

export default function Expenses() {
  const { data: expenses, isLoading } = useGetExpenses();
  const createMutation = useCreateExpense();
  const deleteMutation = useDeleteExpense();
  const queryClient = useQueryClient();
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      date: new Date().toISOString().split('T')[0],
      category: CATEGORIES[0],
      amountUgx: 0,
      notes: ""
    }
  });

  const onSubmit = (data: ExpenseFormValues) => {
    createMutation.mutate(
      { data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          setIsDialogOpen(false);
          form.reset();
        }
      }
    );
  };

  const handleDelete = (id: number) => {
    if (confirm("Delete this expense?")) {
      deleteMutation.mutate(
        { id },
        { onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
        }}
      );
    }
  };

  const totalExpenses = expenses?.reduce((sum, exp) => sum + (exp.amountUgx || 0), 0) || 0;

  return (
    <Layout>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Other Expenses</h1>
          <p className="text-muted-foreground mt-1">Track operational costs and feed purchases.</p>
        </div>
        <div className="flex items-center gap-4 w-full md:w-auto">
          <div className="bg-card px-4 py-2 rounded-xl border border-border shadow-sm flex-1 md:flex-none">
            <p className="text-xs text-muted-foreground font-medium uppercase">Total Expenses</p>
            <p className="text-lg font-bold text-accent">UGX {totalExpenses.toLocaleString()}</p>
          </div>
          <button 
            onClick={() => setIsDialogOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-3 md:py-2 h-full bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg transition-all whitespace-nowrap"
          >
            <Plus className="w-5 h-5" />
            Add Expense
          </button>
        </div>
      </div>

      {isDialogOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-border flex justify-between items-center">
              <h2 className="text-xl font-bold font-display">New Expense</h2>
              <button onClick={() => setIsDialogOpen(false)} className="text-muted-foreground hover:text-foreground">✕</button>
            </div>
            <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-5">
              
              <div>
                <label className="block text-sm font-medium mb-2">Date</label>
                <input type="date" {...form.register("date")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Category</label>
                <select {...form.register("category")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-transparent">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Amount (UGX)</label>
                <input type="number" {...form.register("amountUgx")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none" />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Notes (Optional)</label>
                <input type="text" {...form.register("notes")} className="w-full px-4 py-2 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none" placeholder="Receipt #, details..." />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <button type="button" onClick={() => setIsDialogOpen(false)} className="px-6 py-2 rounded-xl font-medium border border-border hover:bg-muted transition-colors">Cancel</button>
                <button type="submit" disabled={createMutation.isPending} className="px-6 py-2 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
                  {createMutation.isPending ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="table-container">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading expenses...</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Amount (UGX)</th>
                <th>Notes</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {expenses?.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((row) => (
                <tr key={row.id}>
                  <td className="font-medium text-muted-foreground">
                    {format(new Date(row.date), 'MMM dd, yyyy')}
                  </td>
                  <td>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-secondary/30 text-secondary-foreground text-xs font-medium border border-secondary/50">
                      {row.category}
                    </span>
                  </td>
                  <td className="font-semibold text-foreground">
                    {row.amountUgx?.toLocaleString()}
                  </td>
                  <td className="text-muted-foreground text-sm max-w-xs truncate">{row.notes || "-"}</td>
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
              {!expenses?.length && (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <div className="flex flex-col items-center justify-center text-muted-foreground">
                      <ReceiptText className="w-12 h-12 mb-3 opacity-20" />
                      <p>No expenses recorded yet.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
