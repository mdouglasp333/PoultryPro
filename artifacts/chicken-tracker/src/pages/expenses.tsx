import { useState } from "react";
import { useCreateExpense } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";

const CATEGORIES = [
  "Vaccinations",
  "Transport",
  "Labor",
  "Utilities",
  "Water",
  "Electricity",
  "Disinfectants",
  "Vitamins",
  "Other",
  "Galdus Layer",
  "KBC 30/35",
  "KLC 5",
  "Maize Broken",
  "Maize Bran",
  "Soya Cake",
  "Sunflower Cake",
  "Limestone/Shells",
];

const expenseSchema = z.object({
  date: z.string().min(1, "Date is required"),
  category: z.string().min(1, "Category is required"),
  amountUgx: z.coerce.number().min(1, "Amount must be greater than 0"),
  notes: z.string().optional(),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

export default function Expenses() {
  const createMutation = useCreateExpense();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);

  const today = new Date().toISOString().split("T")[0];

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      date: today,
      category: CATEGORIES[0],
      amountUgx: 0,
      notes: "",
    },
  });

  const onSubmit = (data: ExpenseFormValues) => {
    createMutation.mutate(
      { data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          form.reset({
            date: today,
            category: CATEGORIES[0],
            amountUgx: 0,
            notes: "",
          });
          setSaved(true);
          setTimeout(() => setSaved(false), 2500);
        },
      }
    );
  };

  const amount = form.watch("amountUgx");

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground">Record Expense</h1>
        <p className="text-muted-foreground mt-1">Log a farm expense. View all records in the Reports page.</p>
      </div>

      <div className="max-w-xl mx-auto">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

          {/* Date & Category */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium mb-2">Date</label>
                <input
                  type="date"
                  max={today}
                  {...form.register("date")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                />
                {form.formState.errors.date && (
                  <p className="text-destructive text-xs mt-1">{form.formState.errors.date.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Category</label>
                <select
                  {...form.register("category")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Amount */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Amount</h2>
            <div>
              <label className="block text-sm font-medium mb-2">Amount (UGX)</label>
              <input
                type="number"
                min="0"
                step="100"
                {...form.register("amountUgx")}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-lg font-semibold"
                placeholder="0"
              />
              {form.formState.errors.amountUgx && (
                <p className="text-destructive text-xs mt-1">{form.formState.errors.amountUgx.message}</p>
              )}
              {Number(amount) > 0 && (
                <p className="text-sm text-muted-foreground mt-2">
                  = UGX {Number(amount).toLocaleString()}
                </p>
              )}
            </div>
          </div>

          {/* Notes */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Notes</h2>
            <textarea
              {...form.register("notes")}
              placeholder="Supplier, receipt number, quantity purchased, etc."
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background min-h-[90px] resize-none"
            />
          </div>

          {/* Submit */}
          <div className="flex items-center justify-end gap-3 pt-2">
            {saved && (
              <span className="text-sm text-green-600 font-medium">
                ✓ Expense recorded successfully
              </span>
            )}
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0"
            >
              <Save className="w-4 h-4" />
              {createMutation.isPending ? "Saving..." : "Record Expense"}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
