import { useState, useEffect, useRef } from "react";
import { useCreateExpense, useGetExpenses, useUpdateExpense, useDeleteExpense } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Save, Pencil, Trash2, X, CirclePlus, CheckCircle, Loader2, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/lib/auth";
import { useOffline } from "@/lib/offline-context";

type AutoSaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

const CATEGORIES = [
  "Dewormers", "Disinfectants", "Electricity", "Galdus Layer",
  "KBC 30/35", "KLC 5", "Labor", "Limestone/Shells", "Maize Bran",
  "Maize Broken", "Other", "Soya Cake", "Sunflower Cake", "Transport",
  "Utilities", "Vaccinations", "Vitamins", "Water",
];

const expenseSchema = z.object({
  date: z.string().min(1, "Date is required"),
  category: z.string().min(1, "Category is required"),
  amountUgx: z.coerce.number().min(1, "Amount must be greater than 0"),
  notes: z.string().optional(),
});
type ExpenseFormValues = z.infer<typeof expenseSchema>;

const formatUGX = (v: number) =>
  new Intl.NumberFormat("en-UG", { style: "currency", currency: "UGX", maximumFractionDigits: 0 }).format(v);

export default function Expenses() {
  const createMutation = useCreateExpense();
  const updateMutation = useUpdateExpense();
  const deleteMutation = useDeleteExpense();
  const queryClient = useQueryClient();
  const { data: allExpenses } = useGetExpenses();
  const { user } = useAuth();
  const isUser = user?.role === "user";
  const { isOnline, queueMutation } = useOffline();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [saved, setSaved] = useState<"created" | "updated" | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>("idle");
  const userModifiedRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: { date: today, category: "", amountUgx: 0, notes: "" },
  });

  const watchedCategory = form.watch("category");
  const amount = form.watch("amountUgx");
  const allWatchedValues = form.watch();

  // Filter previous records to the same category (or show all for "user" role)
  const similarRecords = (allExpenses ?? [])
    .filter(e => isUser || e.category === watchedCategory)
    .sort((a, b) => b.date.localeCompare(a.date));

  const isEditing = editingId !== null;

  // Auto-save debounce — only fires in edit mode when user has changed something
  useEffect(() => {
    if (!isEditing || !userModifiedRef.current) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    setAutoSaveStatus("pending");
    autoSaveTimerRef.current = setTimeout(() => {
      form.handleSubmit(onSubmit)();
    }, 2000);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(allWatchedValues), isEditing]);

  const loadForEdit = (expense: { id: number; date: string; category: string; amountUgx: number; notes?: string | null }) => {
    setEditingId(expense.id);
    userModifiedRef.current = false;
    setAutoSaveStatus("idle");
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    form.reset({
      date: expense.date,
      category: expense.category,
      amountUgx: expense.amountUgx,
      notes: expense.notes ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditingId(null);
    userModifiedRef.current = false;
    setAutoSaveStatus("idle");
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    form.reset({ date: today, category: "", amountUgx: 0, notes: "" });
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
    queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
  };

  function onSubmit(data: ExpenseFormValues) {
    setAutoSaveStatus("saving");

    const handleQueuedCreate = async () => {
      await queueMutation({
        method: "POST",
        url: "/api/expenses",
        body: data,
        label: `Expense — ${data.category} (${format(new Date(data.date), "MMM d, yyyy")})`,
      });
      form.reset({ date: today, category: "", amountUgx: 0, notes: "" });
      setSaved("created");
      setAutoSaveStatus("saved");
      setTimeout(() => { setSaved(null); setAutoSaveStatus("idle"); }, 3000);
    };

    if (isEditing) {
      if (!isOnline) {
        setAutoSaveStatus("error");
        setTimeout(() => setAutoSaveStatus("idle"), 3000);
        return;
      }
      updateMutation.mutate(
        { id: editingId!, data },
        {
          onSuccess: () => {
            invalidate();
            setAutoSaveStatus("saved");
            userModifiedRef.current = false;
            setSaved("updated");
            setTimeout(() => { setSaved(null); setAutoSaveStatus("idle"); }, 3000);
          },
          onError: () => {
            setAutoSaveStatus("error");
            setTimeout(() => setAutoSaveStatus("idle"), 4000);
          },
        }
      );
    } else {
      if (!isOnline) {
        handleQueuedCreate();
        return;
      }
      createMutation.mutate(
        { data },
        {
          onSuccess: () => {
            invalidate();
            form.reset({ date: today, category: "", amountUgx: 0, notes: "" });
            setSaved("created");
            setAutoSaveStatus("saved");
            setTimeout(() => { setSaved(null); setAutoSaveStatus("idle"); }, 2500);
          },
          onError: () => {
            if (!navigator.onLine) {
              handleQueuedCreate();
            } else {
              setAutoSaveStatus("error");
              setTimeout(() => setAutoSaveStatus("idle"), 4000);
            }
          },
        }
      );
    }
  }

  const handleDelete = (id: number) => {
    if (deleteConfirm === id) {
      deleteMutation.mutate(
        { id },
        {
          onSuccess: () => {
            invalidate();
            setDeleteConfirm(null);
            if (editingId === id) cancelEdit();
          },
        }
      );
    } else {
      setDeleteConfirm(id);
      setTimeout(() => setDeleteConfirm(null), 3000);
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Layout>
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            {isUser ? "Expenses" : isEditing ? "Edit Expense" : "Record Expense"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {isUser
              ? "View all recorded farm expenses."
              : isEditing
              ? "Modify the selected record then save changes."
              : "Log a farm expense. Previous records for the selected category appear on the right."}
          </p>
        </div>
        {!isUser && isEditing && (
          <button
            onClick={cancelEdit}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground border border-border rounded-xl px-4 py-2 transition-colors"
          >
            <X className="w-4 h-4" /> Cancel Edit
          </button>
        )}
      </div>

      <div className={`grid grid-cols-1 gap-8 items-start ${!isUser ? "lg:grid-cols-5" : ""}`}>
        {/* ── Form (left) ── */}
        {!isUser && <div className="lg:col-span-2">
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            onChange={() => { userModifiedRef.current = true; }}
            className="space-y-5"
          >

            {/* Edit banner */}
            {isEditing && (
              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl px-4 py-2.5 text-sm font-medium">
                <Pencil className="w-4 h-4 flex-shrink-0" />
                Editing record #{editingId}
              </div>
            )}

            {/* Details */}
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
                    <option value="" disabled>— Select category —</option>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {form.formState.errors.category && (
                    <p className="text-destructive text-xs mt-1">{form.formState.errors.category.message}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Amount */}
            <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Amount</h2>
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
                <p className="text-sm text-muted-foreground mt-2">= {formatUGX(Number(amount))}</p>
              )}
            </div>

            {/* Notes */}
            <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Notes</h2>
              <textarea
                {...form.register("notes")}
                placeholder="Supplier, receipt number, quantity purchased, etc."
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background min-h-[80px] resize-none"
              />
            </div>

            {/* Submit */}
            <div className="flex items-center justify-between pt-1 gap-3">
              {/* Auto-save status (edit mode only) */}
              <div className="flex items-center gap-2 text-sm min-w-0">
                {isEditing && autoSaveStatus === "pending" && (
                  <span className="text-muted-foreground flex items-center gap-1.5 whitespace-nowrap">
                    <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" /> Saving in 2s…
                  </span>
                )}
                {isEditing && autoSaveStatus === "saving" && (
                  <span className="text-muted-foreground flex items-center gap-1.5 whitespace-nowrap">
                    <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" /> Saving…
                  </span>
                )}
                {isEditing && autoSaveStatus === "saved" && (
                  <span className="text-green-600 flex items-center gap-1.5 font-medium whitespace-nowrap">
                    <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" /> Auto-saved
                  </span>
                )}
                {isEditing && autoSaveStatus === "error" && (
                  <span className="text-destructive flex items-center gap-1.5 font-medium whitespace-nowrap">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> Save failed
                  </span>
                )}
                {!isEditing && saved === "created" && (
                  <span className="text-sm text-green-600 font-medium whitespace-nowrap">
                    ✓ Expense recorded
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={isPending}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0 text-sm flex-shrink-0 ${
                  isEditing
                    ? "bg-amber-500 hover:bg-amber-600 text-white"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                {isEditing ? <Pencil className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                {isPending ? "Saving…" : isEditing ? "Save Now" : "Record Expense"}
              </button>
            </div>
          </form>
        </div>}

        {/* ── Similar Records Panel (right) ── */}
        <div className={!isUser ? "lg:col-span-3" : ""}>
          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-base">{isUser ? "All Expense Records" : `Previous "${watchedCategory}" Records`}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {similarRecords.length === 0
                    ? "No records yet for this category"
                    : `${similarRecords.length} record${similarRecords.length !== 1 ? 's' : ''}${isUser ? "" : " — click any row to edit"}`}
                </p>
              </div>
              <span className="text-xs bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full">
                {formatUGX(similarRecords.reduce((s, e) => s + e.amountUgx, 0))} total
              </span>
            </div>

            {similarRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
                <CirclePlus className="w-8 h-8 opacity-30" />
                <p className="text-sm">No previous records for this category</p>
              </div>
            ) : (
              <div className="divide-y divide-border/50">
                {similarRecords.map((expense) => {
                  const isActive = editingId === expense.id;
                  const confirmDelete = deleteConfirm === expense.id;
                  return (
                    <div
                      key={expense.id}
                      className={`flex items-center gap-4 px-6 py-3.5 transition-colors group ${
                        isActive
                          ? "bg-amber-50 border-l-4 border-amber-400"
                          : isUser
                          ? "hover:bg-muted/10 border-l-4 border-transparent"
                          : "hover:bg-muted/30 cursor-pointer border-l-4 border-transparent"
                      }`}
                      onClick={() => !isUser && !isActive && loadForEdit(expense)}
                    >
                      {/* Date */}
                      <div className="w-20 flex-shrink-0">
                        <p className="text-xs font-semibold text-foreground">{format(new Date(expense.date), "MMM dd")}</p>
                        <p className="text-[10px] text-muted-foreground">{format(new Date(expense.date), "yyyy")}</p>
                      </div>

                      {/* Notes */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {formatUGX(expense.amountUgx)}
                        </p>
                        {expense.notes && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">{expense.notes}</p>
                        )}
                      </div>

                      {/* Actions */}
                      {!isUser && (
                        <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                          {isActive ? (
                            <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wide bg-amber-100 px-2 py-0.5 rounded-full">
                              Editing
                            </span>
                          ) : (
                            <button
                              onClick={() => loadForEdit(expense)}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors opacity-0 group-hover:opacity-100"
                              title="Edit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(expense.id)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              confirmDelete
                                ? "bg-red-100 text-red-600 opacity-100"
                                : "text-muted-foreground hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100"
                            }`}
                            title={confirmDelete ? "Click again to confirm delete" : "Delete"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDelete && (
                            <span className="text-[10px] text-red-500 font-semibold whitespace-nowrap">Confirm?</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
