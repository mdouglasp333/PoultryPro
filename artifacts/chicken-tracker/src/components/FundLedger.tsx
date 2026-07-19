import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  Banknote,
  ArrowUpCircle,
  ArrowDownCircle,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  Receipt,
  Trash2,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { customFetch } from "@workspace/api-client-react";

function ugx(n: number | null | undefined) {
  return `UGX ${Math.round(n ?? 0).toLocaleString()}`;
}

const FUND_LABELS: Record<string, string> = {
  cash_at_hand: "Cash at Hand",
  donation_fund: "Donation Fund",
};

export function FundLedger() {
  const { canAdmin } = useAuth();
  const qc = useQueryClient();
  const todayStr = new Date().toISOString().split("T")[0];

  const { data: balances, isLoading: balLoading } = useQuery({
    queryKey: ["/api/fund-balances"],
    queryFn: () => customFetch<{ cashAtHand: number; donationFund: number }>("/api/fund-balances"),
    staleTime: 10_000,
  });

  const { data: txRaw, isLoading: txLoading } = useQuery({
    queryKey: ["/api/fund-transactions"],
    queryFn: () => customFetch<any[]>("/api/fund-transactions"),
    staleTime: 10_000,
  });

  const allTransactions: any[] = Array.isArray(txRaw) ? txRaw : ((txRaw as any)?.rows ?? []);

  const [form, setForm] = useState({
    date: todayStr,
    fund: "cash_at_hand",
    type: "credit",
    amountUgx: "",
    description: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [filterFund, setFilterFund] = useState<"all" | "cash_at_hand" | "donation_fund">("all");

  const cashAtHand = balances?.cashAtHand ?? 0;
  const donationFund = balances?.donationFund ?? 0;
  const totalFunds = cashAtHand + donationFund;

  const transactions = filterFund === "all"
    ? allTransactions
    : allTransactions.filter((tx: any) => tx.fund === filterFund);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const amount = parseFloat(form.amountUgx);
    if (isNaN(amount) || amount <= 0) { setFormError("Enter a valid amount."); return; }
    if (!form.description.trim()) { setFormError("Description is required."); return; }

    const balance = form.fund === "cash_at_hand" ? cashAtHand : donationFund;
    if (form.type === "debit" && amount > balance) {
      setFormError(`Insufficient balance. ${FUND_LABELS[form.fund]} has ${ugx(balance)}.`);
      return;
    }

    setSubmitting(true);
    try {
      await customFetch("/api/fund-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: form.date,
          fund: form.fund,
          type: form.type,
          amountUgx: amount,
          description: form.description.trim(),
          referenceType: "manual",
        }),
      });
      setForm({ date: todayStr, fund: "cash_at_hand", type: "credit", amountUgx: "", description: "" });
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ["/api/fund-balances"] });
      qc.invalidateQueries({ queryKey: ["/api/fund-transactions"] });
    } catch (err: any) {
      setFormError(err?.message ?? "Failed to save transaction.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this transaction?")) return;
    setDeletingId(id);
    try {
      await customFetch(`/api/fund-transactions/${id}`, { method: "DELETE" });
      qc.invalidateQueries({ queryKey: ["/api/fund-balances"] });
      qc.invalidateQueries({ queryKey: ["/api/fund-transactions"] });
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
            : <p className={`text-2xl font-display font-bold ${cashAtHand < 0 ? "text-destructive" : "text-green-700"}`}>
                {ugx(cashAtHand)}
              </p>
          }
          <p className="text-xs text-muted-foreground mt-1">Running balance from all cash in / out</p>
        </div>

        <div className="bg-card border border-border rounded-2xl px-5 py-4 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <ArrowUpCircle className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Donation Fund</span>
          </div>
          {balLoading
            ? <div className="h-8 bg-muted animate-pulse rounded" />
            : <p className={`text-2xl font-display font-bold ${donationFund < 0 ? "text-destructive" : "text-blue-700"}`}>
                {ugx(donationFund)}
              </p>
          }
          <p className="text-xs text-muted-foreground mt-1">Separate reserve fund balance</p>
        </div>

        <div className="bg-card border border-border rounded-2xl px-5 py-4 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Total Funds</span>
          </div>
          {balLoading
            ? <div className="h-8 bg-muted animate-pulse rounded" />
            : <p className={`text-2xl font-display font-bold ${totalFunds < 0 ? "text-destructive" : "text-primary"}`}>
                {ugx(totalFunds)}
              </p>
          }
          <p className="text-xs text-muted-foreground mt-1">Combined balance across all funds</p>
        </div>
      </div>

      {/* Manual Transaction Form (admin only) */}
      {canAdmin && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          <button
            onClick={() => setShowForm(v => !v)}
            className="w-full flex items-center gap-2 px-5 py-4 text-left hover:bg-muted/40 transition-colors"
          >
            <ArrowDownCircle className="w-4 h-4 text-primary" />
            <span className="font-display font-bold text-sm">Record Manual Transaction</span>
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
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Fund</label>
                  <select
                    value={form.fund}
                    onChange={e => setForm(f => ({ ...f, fund: e.target.value }))}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                  >
                    <option value="cash_at_hand">Cash at Hand</option>
                    <option value="donation_fund">Donation Fund</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Type</label>
                  <select
                    value={form.type}
                    onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                  >
                    <option value="credit">Credit (money in)</option>
                    <option value="debit">Debit (money out)</option>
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
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Donation received, Cash withdrawal…"
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                  required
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
                  {submitting ? "Saving…" : "Save Transaction"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Transaction History */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-5 border-b border-border flex flex-wrap items-center gap-2">
          <Receipt className="w-4 h-4 text-primary flex-shrink-0" />
          <h3 className="font-display font-bold text-base">Fund Transaction History</h3>
          <div className="ml-auto flex items-center gap-2">
            <select
              value={filterFund}
              onChange={e => setFilterFund(e.target.value as typeof filterFund)}
              className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background focus:ring-2 focus:ring-primary/20 outline-none"
            >
              <option value="all">All Funds</option>
              <option value="cash_at_hand">Cash at Hand</option>
              <option value="donation_fund">Donation Fund</option>
            </select>
            {!txLoading && (
              <span className="text-xs bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full whitespace-nowrap">
                {transactions.length} entries
              </span>
            )}
          </div>
        </div>
        {txLoading ? (
          <div className="px-5 py-6 text-sm text-muted-foreground">Loading…</div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-muted-foreground">
            <Banknote className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-sm">No transactions recorded yet.</p>
            <p className="text-xs mt-0.5">Sales payments are automatically credited to Cash at Hand.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[600px]">
              <thead>
                <tr className="bg-muted/40 border-b border-border">
                  {["Date", "Fund", "Type", "Amount", "Description", ...(canAdmin ? [""] : [])].map(h => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx: any) => (
                  <tr key={tx.id} className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${tx.type === "credit" ? "bg-green-50/20" : "bg-red-50/10"}`}>
                    <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                      {format(parseISO(tx.date), "MMM d, yyyy")}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${tx.fund === "cash_at_hand" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
                        {FUND_LABELS[tx.fund] ?? tx.fund}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {tx.type === "credit"
                        ? <span className="flex items-center gap-1 text-green-700 font-semibold"><ArrowDownCircle className="w-3.5 h-3.5" /> In</span>
                        : <span className="flex items-center gap-1 text-red-600 font-semibold"><ArrowUpCircle className="w-3.5 h-3.5" /> Out</span>
                      }
                    </td>
                    <td className={`px-4 py-2.5 tabular-nums font-bold ${tx.type === "credit" ? "text-green-700" : "text-red-600"}`}>
                      {tx.type === "credit" ? "+" : "−"}{ugx(tx.amount_ugx)}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground text-xs max-w-[200px] truncate">{tx.description}</td>
                    {canAdmin && (
                      <td className="px-4 py-2.5 text-right">
                        {(!tx.reference_type || tx.reference_type === "manual") && (
                          <button
                            onClick={() => handleDelete(tx.id)}
                            disabled={deletingId === tx.id}
                            className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded-lg hover:bg-destructive/10 disabled:opacity-40"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
