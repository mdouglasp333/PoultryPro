import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  Banknote,
  ChevronDown,
  ChevronLeft,
  Receipt,
  Trash2,
  Search,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useFlock } from "@/lib/flock-context";
import { customFetch } from "@workspace/api-client-react";

function ugx(n: number | null | undefined) {
  return new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency: "UGX",
    currencyDisplay: "code",
    maximumFractionDigits: 0,
  }).format(n ?? 0);
}

const SOURCE_LABELS: Record<string, string> = {
  cash_at_hand: "Cash at Hand",
  donation_fund: "Donation Fund",
};

const TYPE_COLORS: Record<string, string> = {
  Income:   "bg-green-100 text-green-700",
  Expense:  "bg-red-100 text-red-700",
  Donation: "bg-blue-100 text-blue-700",
};

const PAGE_SIZE = 20;

export function FundLedger() {
  const { user } = useAuth();
  const { activeFlock } = useFlock();
  const canAdmin = user?.role === "admin" || user?.role === "manager";
  const qc = useQueryClient();

  const { data: allTx = [], isLoading: txLoading } = useQuery({
    queryKey: ["/api/transactions", activeFlock?.id],
    queryFn: () => customFetch<any[]>("/api/transactions"),
    enabled: !!activeFlock?.id,
    staleTime: 15_000,
  });

  const [open, setOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterSource, setFilterSource] = useState("all");
  const [page, setPage] = useState(1);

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
    <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm w-full max-w-full min-w-0">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex flex-wrap items-center gap-2 p-4 hover:bg-muted/30 transition-colors text-left"
      >
        <Receipt className="w-4 h-4 text-primary flex-shrink-0" />
        <h3 className="font-display font-bold text-base">Transaction History</h3>
        {!txLoading && (
          <span className="text-xs bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full whitespace-nowrap">
            {transactions.length} entries
          </span>
        )}
        <ChevronDown className={`w-4 h-4 text-muted-foreground ml-auto flex-shrink-0 transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>

      {open && (
        <>
          <div className="px-4 pb-3 pt-1 border-t border-border flex flex-wrap gap-2">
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
          <p className="sm:hidden px-4 pt-2 text-[11px] text-muted-foreground">Swipe left or right to see all columns →</p>
          <div className="overflow-x-auto overscroll-x-contain max-w-full" style={{ WebkitOverflowScrolling: "touch" }}>
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="bg-muted/40 border-b border-border">
                  {["Date", "Type", "Category", "Source / Destination", "Amount (UGX)", "Notes", ...(canAdmin ? [""] : [])].map(h => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginated.map((tx: any) => (
                  <tr key={tx.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                      {format(parseISO(tx.date), "d MMM yyyy")}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TYPE_COLORS[tx.type] ?? "bg-muted text-muted-foreground"}`}>
                        {tx.type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-foreground max-w-[200px] truncate" title={tx.category}>{tx.category}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${tx.source_or_destination === "cash_at_hand" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
                        {SOURCE_LABELS[tx.source_or_destination] ?? tx.source_or_destination}
                      </span>
                    </td>
                    <td className={`px-4 py-2.5 tabular-nums font-bold ${tx.type === "Expense" ? "text-red-600" : "text-green-700"}`}>
                      {tx.type === "Expense" ? "−" : "+"}{ugx(tx.amount_ugx)}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground text-xs max-w-[220px] truncate" title={tx.notes ?? ""}>{tx.notes ?? "—"}</td>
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
        </>
      )}
    </div>
  );
}
