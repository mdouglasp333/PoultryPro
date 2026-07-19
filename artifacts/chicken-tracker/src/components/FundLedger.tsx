import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  Banknote,
  ArrowUpCircle,
  ArrowDownCircle,
  Wallet,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  Receipt,
  Trash2,
  Search,
  ChevronLeft,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { customFetch } from "@workspace/api-client-react";

function ugx(n: number | null | undefined) {
  return `UGX ${Math.round(n ?? 0).toLocaleString()}`;
}

const SOURCE_LABELS: Record<string, string> = {
  cash_at_hand: "Cash at Hand",
  donation_fund: "Donation Fund",
};

const TYPE_COLORS: Record<string, string> = {
  Income: "bg-green-100 text-green-700",
  Expense: "bg-red-100 text-red-700",
  Donation: "bg-blue-100 text-blue-700",
};

const PAGE_SIZE = 20;

export function FundLedger() {
  const { canAdmin } = useAuth();
  const qc = useQueryClient();
  const todayStr = new Date().toISOString().split("T")[0];

  const { data: balances, isLoading: balLoading } = useQuery({
    queryKey: ["/api/balances"],
    queryFn: () => customFetch<{ cashAtHand: number; donationFund: number; combined: number }>("/api/balances"),
    staleTime: 10_000,
  });

  const { data: txRaw, isLoading: txLoading } = useQuery({
    queryKey: ["/api/transactions"],
    queryFn: () => customFetch<any[]>("/api/transactions"),
    staleTime: 10_000,
  });

  const allTx: any[] = Array.isArray(txRaw) ? txRaw : ((txRaw as any)?.rows ?? []);

  const [form, setForm] = useState({
    date: todayStr,
    type: "Income" as "Income" | "Expense" | "Donation",
    sourceOrDestination: "cash_at_hand" as "cash_at_hand" | "donation_fund",
    category: "",
    amountUgx: "",
    notes: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterSource, setFilterSource] = useState("all");
  const [page, setPage] = useState(1);

  const cashAtHand = balances?.cashAtHand ?? 0;
  const donationFund = balances?.donationFund ?? 0;
  const combined = balances?.combined ?? 0;

  const transactions = useMemo(() => {
    let list = allTx;
    if (filterType !== "all") list = list.filter((tx: any) => tx.type === filterType);
    if (filterSource !== "all") list = list.filter((tx: any) => tx.source_or_destination === filterSource);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((tx: any) =>
        tx.category?.toLowerCase().includes(q) ||
        tx.notes?.toLowerCase().includes(q) ||
        tx.type?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [allTx, filterType, filterSource, search]);

  const totalPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE));
  const pageStart = (page - 1) * PAGE_SIZE;
  const paginated = transactions.slice(pageStart, pageStart + PAGE_SIZE);

  function resetPage() { setPage(1); }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const amount = parseFloat(form.amountUgx);
    if (isNaN(amount) || amount <= 0) { setFormError("Enter a valid amount."); return; }
    if (!form.category.trim()) { setFormError("Category is required."); return; }

    const balance = form.sourceOrDestination === "cash_at_hand" ? cashAtHand : donationFund;
    if (form.type === "Expense" && amount > balance) {
      setFormError(`Insufficient balance. ${SOURCE_LABELS[form.sourceOrDestination]} has ${ugx(balance)}.`);
      return;
    }

    setSubmitting(true);
    try {
      await customFetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: form.date,
          type: form.type,
          sourceOrDestination: form.sourceOrDestination,
          category: form.category.trim(),
          amountUgx: amount,
          notes: form.notes.trim() || null,
        }),
      });
      setForm({ date: todayStr, type: "Income", sourceOrDestination: "cash_at_hand", category: "", amountUgx: "", notes: "" });
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ["/api/balances"] });
      qc.invalidateQueries({ queryKey: ["/api/transactions"] });
    } catch (err: any) {
      setFormError(err?.message ?? "Failed to save transaction.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this transaction? The balance will be reversed.")) return;
    setDeletingId(id);
    try {
      await customFetch(`/api/transactions/${id}`, { method: "DELETE" });
      qc.invalidateQueries({ queryKey: ["/api/balances"] });
      qc.invalidateQueries({ queryKey: ["/api/transactions"] });
    } catch {
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-2xl px-5 py-4 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Banknote className="w-4 h-4 text-green-600" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Cash at Hand</span>
          </div>
          {balLoading
            ? <div className="h-8 bg-muted animate-pulse rounded" />
            : <p className={`text-2xl font-display font-bold ${cashAtHand < 0 ? "text-destructive" : "text-green-700"}`}>{ugx(cashAtHand)}</p>
          }
          <p className="text-xs text-muted-foreground mt-1">Farm operations cash balance</p>
        </div>

        <div className="bg-card border border-border rounded-2xl px-5 py-4 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <ArrowUpCircle className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Donation Fund</span>
          </div>
          {balLoading
            ? <div className="h-8 bg-muted animate-pulse rounded" />
            : <p className={`text-2xl font-display font-bold ${donationFund < 0 ? "text-destructive" : "text-blue-700"}`}>{ugx(donationFund)}</p>
          }
          <p className="text-xs text-muted-foreground mt-1">External donor contributions</p>
        </div>

        <div className="bg-card border border-border rounded-2xl px-5 py-4 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Combined Balance</span>
          </div>
          {balLoading
            ? <div className="h-8 bg-muted animate-pulse rounded" />
            : <p className={`text-2xl font-display font-bold ${combined < 0 ? "text-destructive" : "text-primary"}`}>{ugx(combined)}</p>
          }
          <p className="text-xs text-muted-foreground mt-1">Total across all funds</p>
        </div>
      </div>

      {/* Log Transaction Form (admin only) */}
      {canAdmin && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          <button
            onClick={() => setShowForm(v => !v)}
            className="w-full flex items-center gap-2 px-5 py-4 text-left hover:bg-muted/40 transition-colors"
          >
            <ArrowDownCircle className="w-4 h-4 text-primary" />
            <span className="font-display font-bold text-sm">Log Transaction</span>
            {showForm ? <ChevronDown className="w-4 h-4 ml-auto text-muted-foreground" /> : <ChevronRight className="w-4 h-4 ml-auto text-muted-foreground" />}
          </button>
          {showForm && (
            <form onSubmit={handleSubmit} className="border-t border-border px-5 py-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Date</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Type</label>
                  <select
                    value={form.type}
                    onChange={e => {
                      const t = e.target.value as typeof form.type;
                      setForm(f => ({
                        ...f,
                        type: t,
                        sourceOrDestination: t === "Donation" ? "donation_fund" : "cash_at_hand",
                      }));
                    }}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                  >
                    <option value="Income">Income</option>
                    <option value="Expense">Expense</option>
                    <option value="Donation">Donation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">
                    {form.type === "Expense" ? "Deduct from" : "Credit to"}
                  </label>
                  <select
                    value={form.sourceOrDestination}
                    onChange={e => setForm(f => ({ ...f, sourceOrDestination: e.target.value as typeof f.sourceOrDestination }))}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                  >
                    <option value="cash_at_hand">Cash at Hand</option>
                    <option value="donation_fund">Donation Fund</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Amount (UGX)</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="0"
                    value={form.amountUgx}
                    onChange={e => setForm(f => ({ ...f, amountUgx: e.target.value }))}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Category</label>
                <input
                  type="text"
                  placeholder="e.g. Feed purchase, Donation received, Wages…"
                  value={form.category}
                  onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Notes <span className="font-normal text-muted-foreground">(optional)</span></label>
                <input
                  type="text"
                  placeholder="Any additional details…"
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                />
              </div>
              {formError && (
                <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  {formError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { setShowForm(false); setFormError(null); }}
                  className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors"
                >
                  {submitting ? "Saving…" : "Log Transaction"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Transaction History */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Receipt className="w-4 h-4 text-primary flex-shrink-0" />
            <h3 className="font-display font-bold text-base">Transaction History</h3>
            {!txLoading && (
              <span className="ml-auto text-xs bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full whitespace-nowrap">
                {transactions.length} entries
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search category or notes…"
                value={search}
                onChange={e => { setSearch(e.target.value); resetPage(); }}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </div>
            <select
              value={filterType}
              onChange={e => { setFilterType(e.target.value); resetPage(); }}
              className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background focus:ring-2 focus:ring-primary/20 outline-none"
            >
              <option value="all">All Types</option>
              <option value="Income">Income</option>
              <option value="Expense">Expense</option>
              <option value="Donation">Donation</option>
            </select>
            <select
              value={filterSource}
              onChange={e => { setFilterSource(e.target.value); resetPage(); }}
              className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background focus:ring-2 focus:ring-primary/20 outline-none"
            >
              <option value="all">All Funds</option>
              <option value="cash_at_hand">Cash at Hand</option>
              <option value="donation_fund">Donation Fund</option>
            </select>
          </div>
        </div>

        {txLoading ? (
          <div className="px-5 py-6 text-sm text-muted-foreground">Loading…</div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-muted-foreground">
            <Banknote className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-sm">No transactions recorded yet.</p>
            <p className="text-xs mt-0.5">Egg and bird sale payments are automatically credited to Cash at Hand.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    {["Date", "Type", "Category", "Source / Destination", "Amount (UGX)", "Notes", ...(canAdmin ? [""] : [])].map(h => (
                      <th key={h} className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((tx: any) => (
                    <tr key={tx.id} className={`border-b border-border/50 hover:bg-muted/20 transition-colors`}>
                      <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                        {format(parseISO(tx.date), "d MMM yyyy")}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TYPE_COLORS[tx.type] ?? "bg-muted text-muted-foreground"}`}>
                          {tx.type}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-foreground max-w-[160px] truncate">{tx.category}</td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${tx.source_or_destination === "cash_at_hand" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
                          {SOURCE_LABELS[tx.source_or_destination] ?? tx.source_or_destination}
                        </span>
                      </td>
                      <td className={`px-4 py-2.5 tabular-nums font-bold ${tx.type === "Expense" ? "text-red-600" : "text-green-700"}`}>
                        {tx.type === "Expense" ? "−" : "+"}{ugx(tx.amount_ugx)}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground text-xs max-w-[160px] truncate">{tx.notes ?? "—"}</td>
                      {canAdmin && (
                        <td className="px-4 py-2.5 text-right">
                          <button
                            onClick={() => handleDelete(tx.id)}
                            disabled={deletingId === tx.id}
                            className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded-lg hover:bg-destructive/10 disabled:opacity-40"
                            title="Delete and reverse balance"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <span className="text-xs text-muted-foreground">
                  Page {page} of {totalPages} ({transactions.length} total)
                </span>
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 transition-colors"
                >
                  Next <ChevronDown className="w-3.5 h-3.5 rotate-[-90deg]" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
