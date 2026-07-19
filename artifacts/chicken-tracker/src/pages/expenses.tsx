import { useState, useEffect, useRef, useCallback } from "react";
import { useCreateExpense, useGetExpenses, useUpdateExpense, useDeleteExpense, customFetch, ApiError } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Save, Pencil, Trash2, X, CirclePlus, CheckCircle, Loader2, AlertCircle,
  Package, ArrowDownCircle, ArrowUpCircle, BarChart3, Heart, Banknote, Wallet, ChevronDown,
} from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/lib/auth";
import { useOffline } from "@/lib/offline-context";

function handleApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      window.dispatchEvent(new Event("spf:unauthorized"));
      return "Session expired — please log in again.";
    }
    if (err.status === 403) return "You do not have permission to perform this action.";
  }
  return "Failed to save. Please try again.";
}

type AutoSaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

const CATEGORIES = [
  "Dewormers", "Disinfectants", "Electricity", "Galdus Layer",
  "KBC 30/35", "KLC 5", "Labor", "Limestone/Shells", "Maize Bran",
  "Maize Broken", "Other", "Soya Cake", "Sunflower Cake",
  "Toxin Binder", "Transport", "Utilities", "Vaccinations", "Vitamins", "Water",
];

const INVENTORY_ITEMS = [
  "Maize Bran", "Maize Broken", "Soya Cake", "Sunflower Cake",
  "Galdus Layer", "KBC 30/35", "KLC 5", "Limestone/Shells",
  "Dewormers", "Disinfectants", "Toxin Binder", "Vaccinations", "Vitamins",
  "Water", "Other",
];

const UNITS = ["kg", "bags (50 kg)", "liters", "g", "units", "trays", "pieces"];

const expenseSchema = z.object({
  date: z.string().min(1, "Date is required"),
  category: z.string().min(1, "Category is required"),
  amountUgx: z.coerce.number().min(1, "Amount must be greater than 0"),
  notes: z.string().optional(),
});
type ExpenseFormValues = z.infer<typeof expenseSchema>;

const formatUGX = (v: number) =>
  new Intl.NumberFormat("en-UG", { style: "currency", currency: "UGX", maximumFractionDigits: 0 }).format(v);

interface InvEntry {
  id: number;
  type: "in" | "out";
  item: string;
  category: string;
  quantityKg: number;
  unit: string;
  costUgx?: number | null;
  date: string;
  notes?: string | null;
}

export default function Expenses() {
  const createMutation = useCreateExpense();
  const updateMutation = useUpdateExpense();
  const deleteMutation = useDeleteExpense();
  const queryClient = useQueryClient();
  const { data: allExpenses } = useGetExpenses();
  const { user } = useAuth();
  const isUser = user?.role === "user";
  const { isOnline, queueMutation } = useOffline();

  const [activeTab, setActiveTab] = useState<"expenses" | "inventory" | "donations">("expenses");
  const [fundSource, setFundSource] = useState<"cash_at_hand" | "donation_fund">("cash_at_hand");

  // ── Donation form state ───────────────────────────────────────────────────────
  const today = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
  const [donDate, setDonDate] = useState(today);
  const [donDonor, setDonDonor] = useState("");
  const [donAmount, setDonAmount] = useState("");
  const [donNotes, setDonNotes] = useState("");
  const [donSaving, setDonSaving] = useState(false);
  const [donSaved, setDonSaved] = useState(false);
  const [donError, setDonError] = useState("");
  const [donHistoryOpen, setDonHistoryOpen] = useState(false);

  // ── Donation edit state ───────────────────────────────────────────────────────
  const [editingDonId, setEditingDonId] = useState<number | null>(null);
  const [editDonDate, setEditDonDate] = useState("");
  const [editDonDonor, setEditDonDonor] = useState("");
  const [editDonAmount, setEditDonAmount] = useState("");
  const [editDonNotes, setEditDonNotes] = useState("");
  const [editDonSaving, setEditDonSaving] = useState(false);
  const [editDonError, setEditDonError] = useState("");
  const [deletingDonId, setDeletingDonId] = useState<number | null>(null);

  function startEditDonation(tx: any) {
    setEditingDonId(tx.id);
    setEditDonDate(tx.date);
    setEditDonDonor(tx.category ?? "");
    setEditDonAmount(String(Number(tx.amount_ugx)));
    setEditDonNotes(tx.notes ?? "");
    setEditDonError("");
  }

  async function handleDonationDelete(id: number) {
    if (!confirm("Delete this donation? The balance will be reversed.")) return;
    setDeletingDonId(id);
    try {
      await customFetch(`/api/transactions/${id}`, { method: "DELETE" });
      refetchDonations();
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
    } catch {
    } finally {
      setDeletingDonId(null);
    }
  }

  async function handleDonationUpdate(id: number) {
    setEditDonError("");
    const amount = parseFloat(editDonAmount);
    if (isNaN(amount) || amount <= 0) { setEditDonError("Enter a valid amount."); return; }
    if (!editDonDonor.trim()) { setEditDonError("Donor / source is required."); return; }
    setEditDonSaving(true);
    try {
      await customFetch(`/api/transactions/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: editDonDate, category: editDonDonor.trim(), amountUgx: amount, notes: editDonNotes.trim() || null }),
      });
      setEditingDonId(null);
      refetchDonations();
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
    } catch {
      setEditDonError("Failed to save changes. Please try again.");
    } finally {
      setEditDonSaving(false);
    }
  }

  const { data: donationTxs = [], refetch: refetchDonations } = useQuery({
    queryKey: ["/api/transactions", "Donation"],
    queryFn: () => customFetch<any[]>("/api/transactions").then(all => all.filter((t: any) => t.type === "Donation")),
    staleTime: 15_000,
    enabled: activeTab === "donations",
  });

  async function handleDonationSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDonError("");
    const amount = parseFloat(donAmount);
    if (isNaN(amount) || amount <= 0) { setDonError("Enter a valid amount."); return; }
    if (!donDonor.trim()) { setDonError("Donor / source name is required."); return; }
    setDonSaving(true);
    try {
      await customFetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: donDate,
          type: "Donation",
          sourceOrDestination: "donation_fund",
          category: donDonor.trim(),
          amountUgx: amount,
          notes: donNotes.trim() || null,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      refetchDonations();
      setDonDonor(""); setDonAmount(""); setDonNotes("");
      setDonSaved(true);
      setTimeout(() => setDonSaved(false), 3000);
    } catch {
      setDonError("Failed to save donation. Please try again.");
    }
    setDonSaving(false);
  }

  // ── Expenses state ───────────────────────────────────────────────────────────
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saved, setSaved] = useState<"created" | "updated" | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>("idle");
  const [overdraftWarning, setOverdraftWarning] = useState<string | null>(null);
  const userModifiedRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: { date: today, category: "", amountUgx: 0, notes: "" },
  });

  const watchedCategory = form.watch("category");
  const amount = form.watch("amountUgx");
  const allWatchedValues = form.watch();

  const { data: balances } = useQuery({
    queryKey: ["/api/balances"],
    queryFn: () => customFetch<{ cashAtHand: number; donationFund: number; combined: number }>("/api/balances"),
    staleTime: 30_000,
  });
  const cashAtHand = balances?.cashAtHand ?? 0;
  const donationFundBalance = balances?.donationFund ?? 0;
  const selectedFundBalance = fundSource === "donation_fund" ? donationFundBalance : cashAtHand;
  const selectedFundLabel = fundSource === "donation_fund" ? "Donation Fund" : "Cash at Hand";
  const typedAmount = Number(amount) || 0;
  const wouldOverdraft = editingId === null && typedAmount > 0 && typedAmount > selectedFundBalance;

  const similarRecords = (allExpenses ?? [])
    .filter(e => isUser || e.category === watchedCategory)
    .sort((a, b) => b.date.localeCompare(a.date));

  const isEditing = editingId !== null;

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
    form.reset({ date: expense.date, category: expense.category, amountUgx: expense.amountUgx, notes: expense.notes ?? "" });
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
    queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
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
        { id: editingId!, data: { ...data, fundSource } as any },
        {
          onSuccess: () => {
            invalidate();
            setAutoSaveStatus("saved");
            userModifiedRef.current = false;
            setSaved("updated");
            setTimeout(() => { setSaved(null); setAutoSaveStatus("idle"); }, 3000);
          },
          onError: () => { setAutoSaveStatus("error"); setTimeout(() => setAutoSaveStatus("idle"), 4000); },
        }
      );
    } else {
      if (!isOnline) { handleQueuedCreate(); return; }
      createMutation.mutate(
        { data: { ...data, fundSource } as any },
        {
          onSuccess: (responseData) => {
            invalidate();
            form.reset({ date: today, category: "", amountUgx: 0, notes: "" });
            setSaved("created");
            setAutoSaveStatus("saved");
            const rd = responseData as unknown as { overdraft?: boolean; warning?: string };
            if (rd?.overdraft && rd?.warning) {
              setOverdraftWarning(rd.warning);
              setTimeout(() => setOverdraftWarning(null), 10000);
            }
            setTimeout(() => { setSaved(null); setAutoSaveStatus("idle"); }, 2500);
          },
          onError: () => {
            if (!navigator.onLine) { handleQueuedCreate(); }
            else { setAutoSaveStatus("error"); setTimeout(() => setAutoSaveStatus("idle"), 4000); }
          },
        }
      );
    }
  }

  const handleDelete = (id: number) => {
    if (deleteConfirm === id) {
      deleteMutation.mutate({ id }, {
        onSuccess: () => {
          invalidate();
          setDeleteConfirm(null);
          if (editingId === id) cancelEdit();
        },
      });
    } else {
      setDeleteConfirm(id);
      setTimeout(() => setDeleteConfirm(null), 3000);
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  // ── Inventory state ──────────────────────────────────────────────────────────
  const [invEntries, setInvEntries] = useState<InvEntry[]>([]);
  const [invLoading, setInvLoading] = useState(false);
  const [invType, setInvType] = useState<"in" | "out">("in");
  const [invItem, setInvItem] = useState("");
  const [invDate, setInvDate] = useState(today);
  const [invQty, setInvQty] = useState("");
  const [invUnit, setInvUnit] = useState("kg");
  const [invCost, setInvCost] = useState("");
  const [invNotes, setInvNotes] = useState("");
  const [invSaving, setInvSaving] = useState(false);
  const [invSaved, setInvSaved] = useState(false);
  const [invError, setInvError] = useState("");
  const [invDeleteConfirm, setInvDeleteConfirm] = useState<number | null>(null);
  const [invFilter, setInvFilter] = useState("All");

  const loadInventory = useCallback(async () => {
    setInvLoading(true);
    try {
      const data = await customFetch<InvEntry[]>("/api/inventory");
      setInvEntries(data);
    } catch {}
    setInvLoading(false);
  }, []);

  useEffect(() => { loadInventory(); }, [loadInventory]);

  const handleInvSubmit = async () => {
    setInvError("");
    if (!invItem) { setInvError("Please select an item."); return; }
    if (!invQty || isNaN(Number(invQty)) || Number(invQty) <= 0) { setInvError("Please enter a valid quantity."); return; }
    setInvSaving(true);
    try {
      await customFetch<InvEntry>("/api/inventory", {
        method: "POST",
        body: JSON.stringify({
          type: invType,
          item: invItem,
          category: invItem,
          quantityKg: Number(invQty),
          unit: invUnit,
          ...(invType === "in" && invCost ? { costUgx: Number(invCost) } : {}),
          date: invDate,
          ...(invNotes ? { notes: invNotes } : {}),
        }),
      });
      await loadInventory();
      setInvSaved(true);
      setInvQty("");
      setInvCost("");
      setInvNotes("");
      setTimeout(() => setInvSaved(false), 3000);
    } catch (err) {
      setInvError(handleApiError(err));
    }
    setInvSaving(false);
  };

  const handleInvDelete = async (id: number) => {
    if (invDeleteConfirm !== id) {
      setInvDeleteConfirm(id);
      setTimeout(() => setInvDeleteConfirm(null), 3000);
      return;
    }
    try {
      await customFetch(`/api/inventory/${id}`, { method: "DELETE" });
      setInvDeleteConfirm(null);
      await loadInventory();
    } catch (err) {
      handleApiError(err);
    }
  };

  // Stock summary aggregated by item
  const allItems = Array.from(new Set(invEntries.map(e => e.item)));
  const stockSummary = allItems.map(item => {
    const entries = invEntries.filter(e => e.item === item);
    const inEntries = entries.filter(e => e.type === "in");
    const outEntries = entries.filter(e => e.type === "out");
    const bought = inEntries.reduce((s, e) => s + e.quantityKg, 0);
    const used = outEntries.reduce((s, e) => s + e.quantityKg, 0);
    const remaining = Math.max(0, bought - used);
    const costTotal = inEntries.reduce((s, e) => s + (e.costUgx ?? 0), 0);
    const unit = entries[0]?.unit ?? "kg";
    const pctUsed = bought > 0 ? Math.min(100, (used / bought) * 100) : 0;
    return { item, bought, used, remaining, costTotal, unit, pctUsed };
  }).sort((a, b) => b.bought - a.bought);

  const filteredHistory = invFilter === "All"
    ? invEntries
    : invEntries.filter(e => e.item === invFilter);

  const historyItems = Array.from(new Set(invEntries.map(e => e.item)));

  return (
    <Layout>
      {/* ── Page header ── */}
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            {activeTab === "inventory" ? "Inventory" : isUser ? "Expenses" : isEditing ? "Edit Expense" : "Record Expense"}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {activeTab === "inventory"
              ? "Track stock-in and stock-out for feed ingredients and farm supplies."
              : isUser
              ? "View all recorded farm expenses."
              : isEditing
              ? "Modify the selected record then save changes."
              : "Log a farm expense. Previous records for the selected category appear on the right."}
          </p>
        </div>
        {activeTab === "expenses" && !isUser && isEditing && (
          <button
            onClick={cancelEdit}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground border border-border rounded-xl px-4 py-2 transition-colors"
          >
            <X className="w-4 h-4" /> Cancel Edit
          </button>
        )}
      </div>

      {/* ── Tab navigation ── */}
      <div className="flex gap-1 mb-8 bg-muted/40 rounded-xl p-1 w-fit border border-border">
        <button
          onClick={() => setActiveTab("expenses")}
          className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all ${
            activeTab === "expenses"
              ? "bg-white shadow-sm text-foreground border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <BarChart3 className="w-4 h-4" /> Expenses
        </button>
        <button
          onClick={() => setActiveTab("inventory")}
          className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all ${
            activeTab === "inventory"
              ? "bg-white shadow-sm text-foreground border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Package className="w-4 h-4" /> Inventory
          {stockSummary.some(s => s.remaining <= 0 && s.bought > 0) && (
            <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" title="Some items are out of stock" />
          )}
        </button>
        {!isUser && (
          <button
            onClick={() => setActiveTab("donations")}
            className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === "donations"
                ? "bg-white shadow-sm text-foreground border border-border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Heart className="w-4 h-4" /> Donations
          </button>
        )}
      </div>

      {/* ════════════════════════ EXPENSES TAB ════════════════════════ */}
      {activeTab === "expenses" && (
        <div className={`grid grid-cols-1 gap-8 items-start ${!isUser ? "lg:grid-cols-5" : ""}`}>
          {/* ── Form (left) ── */}
          {!isUser && <div className="lg:col-span-2">
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              onChange={() => { userModifiedRef.current = true; }}
              className="space-y-5"
            >
              {isEditing && (
                <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl px-4 py-2.5 text-sm font-medium">
                  <Pencil className="w-4 h-4 flex-shrink-0" />
                  Editing record #{editingId}
                </div>
              )}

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

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Deduct From</h2>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFundSource("cash_at_hand")}
                    className={`flex flex-col items-start gap-1 p-3 rounded-xl border-2 transition-all text-left ${
                      fundSource === "cash_at_hand"
                        ? "border-green-500 bg-green-50"
                        : "border-border hover:border-green-300 hover:bg-green-50/40"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Banknote className={`w-4 h-4 ${fundSource === "cash_at_hand" ? "text-green-600" : "text-muted-foreground"}`} />
                      <span className={`text-sm font-semibold ${fundSource === "cash_at_hand" ? "text-green-700" : "text-foreground"}`}>Cash at Hand</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{balances ? formatUGX(cashAtHand) : "—"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFundSource("donation_fund")}
                    className={`flex flex-col items-start gap-1 p-3 rounded-xl border-2 transition-all text-left ${
                      fundSource === "donation_fund"
                        ? "border-blue-500 bg-blue-50"
                        : "border-border hover:border-blue-300 hover:bg-blue-50/40"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Wallet className={`w-4 h-4 ${fundSource === "donation_fund" ? "text-blue-600" : "text-muted-foreground"}`} />
                      <span className={`text-sm font-semibold ${fundSource === "donation_fund" ? "text-blue-700" : "text-foreground"}`}>Donation Fund</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{balances ? formatUGX(donationFundBalance) : "—"}</span>
                  </button>
                </div>
              </div>

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Amount</h2>
                <label className="block text-sm font-medium mb-2">Amount (UGX)</label>
                <input
                  type="number" min="0" step="100"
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
                {balances !== undefined && (
                  <div className={`mt-3 flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg ${
                    wouldOverdraft
                      ? "bg-amber-50 border border-amber-200 text-amber-700"
                      : "bg-muted/50 text-muted-foreground"
                  }`}>
                    <AlertCircle className={`w-3.5 h-3.5 flex-shrink-0 ${wouldOverdraft ? "text-amber-500" : "opacity-0 w-0"}`} />
                    {wouldOverdraft
                      ? `This expense exceeds your ${selectedFundLabel} of ${formatUGX(selectedFundBalance)}`
                      : `${selectedFundLabel}: ${formatUGX(selectedFundBalance)}`
                    }
                  </div>
                )}
              </div>

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Notes</h2>
                <textarea
                  {...form.register("notes")}
                  placeholder="Supplier, receipt number, quantity purchased, etc."
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background min-h-[80px] resize-none"
                />
              </div>

              <div className="flex items-center justify-between pt-1 gap-3">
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
                    <span className="text-sm text-green-600 font-medium whitespace-nowrap">✓ Expense recorded</span>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0 text-sm flex-shrink-0 ${
                    isEditing ? "bg-amber-500 hover:bg-amber-600 text-white" : "bg-primary text-primary-foreground"
                  }`}
                >
                  {isEditing ? <Pencil className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  {isPending ? "Saving…" : isEditing ? "Save Now" : "Record Expense"}
                </button>
              </div>
            </form>

            {overdraftWarning && (
              <div className="mt-4 flex items-start gap-3 bg-amber-50 border border-amber-300 text-amber-800 rounded-xl px-4 py-3 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{overdraftWarning}</span>
              </div>
            )}
          </div>}

          {/* ── Records panel (right) ── */}
          <div className={!isUser ? "lg:col-span-3" : ""}>
            <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between">
                <div>
                  <h2 className="font-display font-bold text-base">
                    {isUser ? "All Expense Records" : `Previous "${watchedCategory}" Records`}
                  </h2>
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
                        <div className="w-20 flex-shrink-0">
                          <p className="text-xs font-semibold text-foreground">{format(new Date(expense.date), "MMM dd")}</p>
                          <p className="text-[10px] text-muted-foreground">{format(new Date(expense.date), "yyyy")}</p>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{formatUGX(expense.amountUgx)}</p>
                          {expense.notes && (
                            <p className="text-xs text-muted-foreground truncate mt-0.5">{expense.notes}</p>
                          )}
                        </div>
                        {!isUser && (
                          <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                            {isActive ? (
                              <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wide bg-amber-100 px-2 py-0.5 rounded-full">Editing</span>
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
      )}

      {/* ════════════════════════ INVENTORY TAB ════════════════════════ */}
      {activeTab === "inventory" && (
        <div className="space-y-8">

          {/* ── Stock Summary ── */}
          {stockSummary.length > 0 && (
            <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-border bg-muted/20">
                <h2 className="font-display font-bold text-base">Stock Summary</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Current stock levels for all tracked items</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/10">
                      <th className="text-left px-6 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Item</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bought</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Used</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Remaining</th>
                      <th className="text-right px-6 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {stockSummary.map(s => {
                      const low = s.pctUsed >= 80;
                      const out = s.remaining <= 0 && s.bought > 0;
                      return (
                        <tr key={s.item} className="hover:bg-muted/20 transition-colors">
                          <td className="px-6 py-3.5">
                            <div className="flex items-center gap-3">
                              <div>
                                <p className="font-semibold text-foreground">{s.item}</p>
                                <div className="mt-1.5 w-28 h-1.5 bg-muted rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${out ? "bg-red-500" : low ? "bg-amber-500" : "bg-emerald-500"}`}
                                    style={{ width: `${s.pctUsed}%` }}
                                  />
                                </div>
                              </div>
                              {out && <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">OUT</span>}
                              {!out && low && <span className="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">LOW</span>}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right text-muted-foreground">{s.bought.toLocaleString()} {s.unit}</td>
                          <td className="px-4 py-3.5 text-right text-muted-foreground">{s.used.toLocaleString()} {s.unit}</td>
                          <td className={`px-4 py-3.5 text-right font-bold ${out ? "text-red-600" : low ? "text-amber-600" : "text-emerald-600"}`}>
                            {s.remaining.toLocaleString()} {s.unit}
                          </td>
                          <td className="px-6 py-3.5 text-right text-muted-foreground">
                            {s.costTotal > 0 ? formatUGX(s.costTotal) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {stockSummary.length === 0 && !invLoading && (
            <div className="bg-card border border-border rounded-2xl p-12 flex flex-col items-center justify-center text-muted-foreground gap-3">
              <Package className="w-10 h-10 opacity-20" />
              <p className="text-sm font-medium">No inventory entries yet</p>
              <p className="text-xs">Log a stock-in entry below to start tracking your supplies.</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-8 items-start lg:grid-cols-5">
            {/* ── Log Entry Form ── */}
            {!isUser && (
              <div className="lg:col-span-2 space-y-5">
                {/* Type toggle */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-5">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Log Entry</h2>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setInvType("in")}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border transition-all ${
                        invType === "in"
                          ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                          : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                      }`}
                    >
                      <ArrowDownCircle className="w-4 h-4" /> Stock In
                    </button>
                    <button
                      onClick={() => setInvType("out")}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border transition-all ${
                        invType === "out"
                          ? "bg-red-50 border-red-300 text-red-700"
                          : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                      }`}
                    >
                      <ArrowUpCircle className="w-4 h-4" /> Stock Out
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Item</label>
                      <select
                        value={invItem}
                        onChange={e => setInvItem(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                      >
                        <option value="" disabled>— Select item —</option>
                        {INVENTORY_ITEMS.map(i => <option key={i} value={i}>{i}</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-2">Date</label>
                      <input
                        type="date"
                        value={invDate}
                        max={today}
                        onChange={e => setInvDate(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Quantity</label>
                      <input
                        type="number"
                        min="0.001"
                        step="0.1"
                        value={invQty}
                        onChange={e => setInvQty(e.target.value)}
                        placeholder="0"
                        className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-2">Unit</label>
                      <select
                        value={invUnit}
                        onChange={e => setInvUnit(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                      >
                        {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Notes <span className="text-muted-foreground font-normal">— optional</span></label>
                    <textarea
                      value={invNotes}
                      onChange={e => setInvNotes(e.target.value)}
                      placeholder={invType === "in" ? "Supplier, batch, receipt no…" : "Purpose, reason for use…"}
                      className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background min-h-[60px] resize-none text-sm"
                    />
                  </div>

                  {invError && (
                    <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/5 border border-destructive/20 rounded-xl px-4 py-3">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" /> {invError}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    {invSaved && (
                      <span className="text-sm text-green-600 font-medium flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4" /> Entry saved
                      </span>
                    )}
                    {!invSaved && <span />}
                    <button
                      onClick={handleInvSubmit}
                      disabled={invSaving}
                      className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0 text-sm ${
                        invType === "in"
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "bg-red-500 hover:bg-red-600 text-white"
                      }`}
                    >
                      {invSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : invType === "in" ? <ArrowDownCircle className="w-4 h-4" /> : <ArrowUpCircle className="w-4 h-4" />}
                      {invSaving ? "Saving…" : invType === "in" ? "Log Stock In" : "Log Stock Out"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── History ── */}
            <div className={!isUser ? "lg:col-span-3" : ""}>
              <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <h2 className="font-display font-bold text-base">Entry History</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">{invEntries.length} total entries</p>
                  </div>
                  {historyItems.length > 0 && (
                    <select
                      value={invFilter}
                      onChange={e => setInvFilter(e.target.value)}
                      className="text-xs px-3 py-1.5 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="All">All items</option>
                      {historyItems.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  )}
                </div>

                {invLoading ? (
                  <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-sm">Loading…</span>
                  </div>
                ) : filteredHistory.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
                    <Package className="w-8 h-8 opacity-30" />
                    <p className="text-sm">No entries yet</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/50">
                    {filteredHistory.map(entry => {
                      const isIn = entry.type === "in";
                      const confirmDel = invDeleteConfirm === entry.id;
                      return (
                        <div key={entry.id} className="flex items-center gap-4 px-6 py-3.5 group hover:bg-muted/20 transition-colors">
                          {/* Type indicator */}
                          <div className={`w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center ${isIn ? "bg-emerald-100" : "bg-red-100"}`}>
                            {isIn
                              ? <ArrowDownCircle className="w-4 h-4 text-emerald-600" />
                              : <ArrowUpCircle className="w-4 h-4 text-red-500" />}
                          </div>

                          {/* Date */}
                          <div className="w-16 flex-shrink-0">
                            <p className="text-xs font-semibold text-foreground">{format(new Date(entry.date), "MMM dd")}</p>
                            <p className="text-[10px] text-muted-foreground">{format(new Date(entry.date), "yyyy")}</p>
                          </div>

                          {/* Details */}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">{entry.item}</p>
                            <p className="text-xs text-muted-foreground">
                              <span className={`font-medium ${isIn ? "text-emerald-600" : "text-red-500"}`}>
                                {isIn ? "+" : "−"}{entry.quantityKg} {entry.unit}
                              </span>
                              {isIn && entry.costUgx ? ` · ${formatUGX(entry.costUgx)}` : ""}
                              {entry.notes ? ` · ${entry.notes}` : ""}
                            </p>
                          </div>

                          {/* Delete */}
                          {!isUser && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                onClick={() => handleInvDelete(entry.id)}
                                className={`p-1.5 rounded-lg transition-colors ${
                                  confirmDel
                                    ? "bg-red-100 text-red-600"
                                    : "text-muted-foreground hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100"
                                }`}
                                title={confirmDel ? "Click again to confirm" : "Delete entry"}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              {confirmDel && <span className="text-[10px] text-red-500 font-semibold">Confirm?</span>}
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
        </div>
      )}

      {/* ════════════════════════ DONATIONS TAB ════════════════════════ */}
      {activeTab === "donations" && !isUser && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
          {/* ── Form ── */}
          <div className="lg:col-span-2">
            <form onSubmit={handleDonationSubmit} className="space-y-5">
              {donSaved && (
                <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-700 rounded-xl px-4 py-2.5 text-sm font-medium">
                  <Heart className="w-4 h-4 flex-shrink-0" /> Donation recorded successfully!
                </div>
              )}
              {donError && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" /> {donError}
                </div>
              )}

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-5">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Donation Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium mb-2">Date</label>
                    <input
                      type="date" max={today} value={donDate}
                      onChange={e => setDonDate(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Donor / Source</label>
                    <input
                      type="text" value={donDonor}
                      onChange={e => setDonDonor(e.target.value)}
                      placeholder="Name or organisation"
                      className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Amount</h2>
                <label className="block text-sm font-medium mb-2">Amount (UGX)</label>
                <input
                  type="number" min="0" step="100" value={donAmount}
                  onChange={e => setDonAmount(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-lg font-semibold"
                  placeholder="0"
                />
                {parseFloat(donAmount) > 0 && (
                  <p className="text-sm text-muted-foreground mt-2">= {formatUGX(parseFloat(donAmount))}</p>
                )}
                {balances !== undefined && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-muted/50 text-muted-foreground">
                    <Wallet className="w-3.5 h-3.5 flex-shrink-0" />
                    Donation Fund after: {formatUGX((balances?.donationFund ?? 0) + (parseFloat(donAmount) || 0))}
                  </div>
                )}
              </div>

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Notes</h2>
                <textarea
                  value={donNotes}
                  onChange={e => setDonNotes(e.target.value)}
                  placeholder="Purpose, project, or any additional context…"
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background min-h-[80px] resize-none"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit" disabled={donSaving}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors shadow-sm disabled:opacity-60"
                >
                  {donSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Heart className="w-4 h-4" />}
                  {donSaving ? "Saving…" : "Record Donation"}
                </button>
              </div>
            </form>
          </div>

          {/* ── History ── */}
          <div className="lg:col-span-3">
            <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setDonHistoryOpen(o => !o)}
                className="w-full px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors"
              >
                <div className="text-left">
                  <h2 className="font-display font-bold text-base">Donation History</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">{donationTxs.length} total donation{donationTxs.length !== 1 ? "s" : ""}</p>
                </div>
                <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${donHistoryOpen ? "" : "-rotate-90"}`} />
              </button>
              {donHistoryOpen && (
                donationTxs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
                    <Heart className="w-8 h-8 opacity-30" />
                    <p className="text-sm">No donations recorded yet</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/50">
                    {[...donationTxs].sort((a: any, b: any) => b.date.localeCompare(a.date)).map((tx: any) => (
                      editingDonId === tx.id ? (
                        <div key={tx.id} className="px-6 py-4 bg-blue-50/50 space-y-3">
                          {editDonError && (
                            <p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" />{editDonError}</p>
                          )}
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium mb-1">Date</label>
                              <input type="date" max={today} value={editDonDate} onChange={e => setEditDonDate(e.target.value)}
                                className="w-full px-3 py-1.5 text-sm rounded-lg border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">Donor / Source</label>
                              <input type="text" value={editDonDonor} onChange={e => setEditDonDonor(e.target.value)} placeholder="Name or organisation"
                                className="w-full px-3 py-1.5 text-sm rounded-lg border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none" />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium mb-1">Amount (UGX)</label>
                              <input type="number" min="0" step="100" value={editDonAmount} onChange={e => setEditDonAmount(e.target.value)}
                                className="w-full px-3 py-1.5 text-sm rounded-lg border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none font-semibold" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">Notes</label>
                              <input type="text" value={editDonNotes} onChange={e => setEditDonNotes(e.target.value)} placeholder="Optional"
                                className="w-full px-3 py-1.5 text-sm rounded-lg border border-border bg-background focus:ring-2 focus:ring-primary/20 outline-none" />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditingDonId(null)}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border hover:bg-muted transition-colors">
                              <X className="w-3.5 h-3.5" /> Cancel
                            </button>
                            <button type="button" disabled={editDonSaving} onClick={() => handleDonationUpdate(tx.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors disabled:opacity-60">
                              {editDonSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                              {editDonSaving ? "Saving…" : "Save"}
                            </button>
                          </div>
                        </div>
                      ) : (
                      <div key={tx.id} className="flex items-center gap-4 px-6 py-3.5 hover:bg-muted/20 transition-colors group">
                        <div className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center bg-blue-100">
                          <Heart className="w-4 h-4 text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{tx.category ?? tx.source_or_destination ?? "—"}</p>
                          <p className="text-xs text-muted-foreground">{format(new Date(tx.date + "T00:00:00"), "d MMM yyyy")}</p>
                        </div>
                        {tx.notes && (
                          <p className="text-xs text-muted-foreground truncate max-w-[120px] hidden sm:block">{tx.notes}</p>
                        )}
                        <span className="text-sm font-semibold text-blue-700 whitespace-nowrap">
                          +{formatUGX(Number(tx.amount_ugx))}
                        </span>
                        <button type="button" onClick={() => startEditDonation(tx)}
                          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all"
                          title="Edit donation">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDonationDelete(tx.id)} disabled={deletingDonId === tx.id}
                          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all disabled:opacity-40"
                          title="Delete donation">
                          {deletingDonId === tx.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      )
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
