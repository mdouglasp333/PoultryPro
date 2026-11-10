import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout";
import { customFetch } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useFlock } from "@/lib/flock-context";
import {
  Landmark, Plus, ChevronDown, ChevronUp, Trash2,
  TrendingDown, AlertCircle, CheckCircle2, X, Pencil,
} from "lucide-react";
import { format, parseISO, isAfter } from "date-fns";

// ── helpers ──────────────────────────────────────────────────────────────────
function fmt(n: number) {
  return new Intl.NumberFormat("en-UG", { maximumFractionDigits: 0 }).format(n);
}
function today() {
  return new Date().toISOString().slice(0, 10);
}

interface Loan {
  id: number; lender_name: string; principal_ugx: number; direction: string;
  interest_rate_pct: number; disbursed_date: string; due_date: string | null;
  notes: string | null; status: string;
  total_repaid_principal: number; total_repaid_interest: number;
}
interface Repayment {
  id: number; loan_id: number; date: string;
  principal_ugx: number; interest_ugx: number; notes: string | null;
}

// ── LoanForm ─────────────────────────────────────────────────────────────────
function LoanForm({ onClose, direction }: { onClose: () => void; direction: "received" | "given" }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    lenderName: "", principalUgx: "", interestRatePct: "",
    disbursedDate: today(), dueDate: "", notes: "",
  });
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: (body: object) =>
      customFetch("/api/loans", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/loans"] });
      qc.invalidateQueries({ queryKey: ["/api/balances"] });
      qc.invalidateQueries({ queryKey: ["/api/transactions"] });
      qc.invalidateQueries({ queryKey: ["/api/summary"] });
      onClose();
    },
    onError: (e: any) => setError(e?.message ?? "Failed to record loan."),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const principal = parseFloat(form.principalUgx);
    if (!form.lenderName.trim()) { setError("Lender name is required."); return; }
    if (isNaN(principal) || principal <= 0) { setError("Principal amount must be positive."); return; }
    mutation.mutate({
      lenderName: form.lenderName.trim(),
      principalUgx: principal,
      interestRatePct: parseFloat(form.interestRatePct) || 0,
      disbursedDate: form.disbursedDate,
      dueDate: form.dueDate || undefined,
      notes: form.notes || undefined,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-foreground">Record New Loan</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
           <label className="block text-sm font-medium text-muted-foreground mb-1">{direction === "given" ? "Borrower Name" : "Lender Name"}</label>
            <input
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              placeholder="e.g. Centenary Bank, John Mukasa"
              value={form.lenderName}
              onChange={e => setForm(f => ({ ...f, lenderName: e.target.value }))}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Principal (UGX)</label>
              <input
                type="number" min="1" step="1"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                placeholder="2,000,000"
                value={form.principalUgx}
                onChange={e => setForm(f => ({ ...f, principalUgx: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Interest Rate (%)</label>
              <input
                type="number" min="0" step="0.1"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                placeholder="5"
                value={form.interestRatePct}
                onChange={e => setForm(f => ({ ...f, interestRatePct: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Date Received</label>
              <input
                type="date"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                value={form.disbursedDate}
                onChange={e => setForm(f => ({ ...f, disbursedDate: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Due Date <span className="text-xs text-muted-foreground">(optional)</span></label>
              <input
                type="date"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                value={form.dueDate}
                onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Notes <span className="text-xs text-muted-foreground">(optional)</span></label>
            <input
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              placeholder="Purpose or terms"
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            />
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 border rounded-xl py-2 text-sm font-medium text-muted-foreground hover:bg-muted/50 transition">
              Cancel
            </button>
            <button type="submit" disabled={mutation.isPending}
              className="flex-1 bg-primary text-primary-foreground rounded-xl py-2 text-sm font-semibold hover:bg-primary/90 transition disabled:opacity-50">
              {mutation.isPending ? "Saving…" : (direction === "given" ? "Record Loan Given" : "Record Loan")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── EditLoanForm ──────────────────────────────────────────────────────────────
function EditLoanForm({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    lenderName: loan.lender_name,
    principalUgx: String(loan.principal_ugx),
    interestRatePct: String(loan.interest_rate_pct),
    disbursedDate: loan.disbursed_date,
    dueDate: loan.due_date ?? "",
    notes: loan.notes ?? "",
    status: loan.status,
  });
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: (body: object) =>
      customFetch(`/api/loans/${loan.id}`, { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/loans"] });
      qc.invalidateQueries({ queryKey: ["/api/balances"] });
      qc.invalidateQueries({ queryKey: ["/api/transactions"] });
      qc.invalidateQueries({ queryKey: ["/api/summary"] });
      onClose();
    },
    onError: (e: any) => setError(e?.message ?? "Failed to update loan."),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const principal = parseFloat(form.principalUgx);
    if (!form.lenderName.trim()) { setError("Lender name is required."); return; }
    if (isNaN(principal) || principal <= 0) { setError("Principal amount must be positive."); return; }
      mutation.mutate({
      lenderName: form.lenderName.trim(),
      principalUgx: principal,
      interestRatePct: parseFloat(form.interestRatePct) || 0,
      disbursedDate: form.disbursedDate,
      dueDate: form.dueDate || undefined,
      notes: form.notes || undefined,
      direction,
    });
      status: form.status,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-foreground">Edit Loan</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Lender Name</label>
            <input
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              value={form.lenderName}
              onChange={e => setForm(f => ({ ...f, lenderName: e.target.value }))}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Principal (UGX)</label>
              <input
                type="number" min="1" step="1"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                value={form.principalUgx}
                onChange={e => setForm(f => ({ ...f, principalUgx: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Interest Rate (%)</label>
              <input
                type="number" min="0" step="0.1"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                value={form.interestRatePct}
                onChange={e => setForm(f => ({ ...f, interestRatePct: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Date Received</label>
              <input
                type="date"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                value={form.disbursedDate}
                onChange={e => setForm(f => ({ ...f, disbursedDate: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">Due Date <span className="text-xs">(optional)</span></label>
              <input
                type="date"
                className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
                value={form.dueDate}
                onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Status</label>
            <select
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              value={form.status}
              onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
            >
              <option value="active">Active</option>
              <option value="repaid">Repaid</option>
              <option value="written_off">Written off</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Notes <span className="text-xs">(optional)</span></label>
            <input
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              placeholder="Purpose or terms"
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            />
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 border rounded-xl py-2 text-sm font-medium text-muted-foreground hover:bg-muted/50 transition">
              Cancel
            </button>
            <button type="submit" disabled={mutation.isPending}
              className="flex-1 bg-primary text-primary-foreground rounded-xl py-2 text-sm font-semibold hover:bg-primary/90 transition disabled:opacity-50">
              {mutation.isPending ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── RepaymentForm ─────────────────────────────────────────────────────────────
function RepaymentForm({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const qc = useQueryClient();
  const outstanding = loan.principal_ugx - loan.total_repaid_principal;

  function calcInterest(principalStr: string) {
    const p = parseFloat(principalStr) || 0;
    return String(Math.round(p * (loan.interest_rate_pct / 100)));
  }

  const defaultPrincipal = String(Math.max(0, Math.round(outstanding)));
  const [form, setForm] = useState({
    date: today(),
    principalUgx: defaultPrincipal,
    interestUgx: calcInterest(defaultPrincipal),
    notes: "",
  });
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: (body: object) =>
      customFetch(`/api/loans/${loan.id}/repayments`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/loans"] });
      qc.invalidateQueries({ queryKey: ["/api/balances"] });
      qc.invalidateQueries({ queryKey: ["/api/transactions"] });
      qc.invalidateQueries({ queryKey: ["/api/summary"] });
      qc.invalidateQueries({ queryKey: [`/api/loans/${loan.id}/repayments`] });
      onClose();
    },
    onError: (e: any) => setError(e?.message ?? "Failed to record repayment."),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const principal = parseFloat(form.principalUgx) || 0;
    const interest = parseFloat(form.interestUgx) || 0;
    if (principal + interest <= 0) { setError("Enter at least a principal or interest amount."); return; }
    mutation.mutate({
      date: form.date,
      principalUgx: principal,
      interestUgx: interest,
      notes: form.notes || undefined,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Record Repayment</h2>
            <p className="text-sm text-muted-foreground">{loan.lender_name}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Date</label>
            <input
              type="date"
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              value={form.date}
              onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Principal (UGX)</label>
            <input
              type="number" min="0" step="1"
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              value={form.principalUgx}
              onChange={e => setForm(f => ({ ...f, principalUgx: e.target.value, interestUgx: calcInterest(e.target.value) }))}
            />
            <p className="text-xs text-muted-foreground mt-1">Outstanding: UGX {fmt(Math.max(0, outstanding))}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">
              Interest (UGX)
              {loan.interest_rate_pct > 0 && (
                <span className="ml-2 text-xs font-normal text-primary/70">auto-calculated at {loan.interest_rate_pct}%</span>
              )}
            </label>
            <input
              type="number" min="0" step="1"
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              value={form.interestUgx}
              onChange={e => setForm(f => ({ ...f, interestUgx: e.target.value }))}
            />
          </div>
          {(() => {
            const p = parseFloat(form.principalUgx) || 0;
            const i = parseFloat(form.interestUgx) || 0;
            return (p + i) > 0 ? (
              <div className="bg-primary/5 rounded-xl px-3 py-2 text-sm flex justify-between">
                <span className="text-muted-foreground">Total payment</span>
                <span className="font-semibold text-primary">UGX {fmt(p + i)}</span>
              </div>
            ) : null;
          })()}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Notes <span className="text-xs">(optional)</span></label>
            <input
              className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-background"
              placeholder="Receipt number, etc."
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            />
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 border rounded-xl py-2 text-sm font-medium text-muted-foreground hover:bg-muted/50 transition">
              Cancel
            </button>
            <button type="submit" disabled={mutation.isPending}
              className="flex-1 bg-primary text-primary-foreground rounded-xl py-2 text-sm font-semibold hover:bg-primary/90 transition disabled:opacity-50">
              {mutation.isPending ? "Saving…" : "Record Repayment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── LoanCard ──────────────────────────────────────────────────────────────────
function LoanCard({ loan }: { loan: Loan }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showRepayForm, setShowRepayForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const outstanding = Math.max(0, loan.principal_ugx - loan.total_repaid_principal);
  const progressPct = Math.min(100, (loan.total_repaid_principal / loan.principal_ugx) * 100);
  const isOverdue = loan.due_date && loan.status === "active" && isAfter(new Date(), parseISO(loan.due_date));

  const { data: repayments = [] } = useQuery<Repayment[]>({
    queryKey: [`/api/loans/${loan.id}/repayments`],
    queryFn: () => customFetch(`/api/loans/${loan.id}/repayments`),
    enabled: expanded,
  });

  const deleteLoan = useMutation({
    mutationFn: () => customFetch(`/api/loans/${loan.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/loans"] });
      qc.invalidateQueries({ queryKey: ["/api/balances"] });
      qc.invalidateQueries({ queryKey: ["/api/transactions"] });
      qc.invalidateQueries({ queryKey: ["/api/summary"] });
    },
  });

  const deleteRepayment = useMutation({
    mutationFn: (repId: number) =>
      customFetch(`/api/loans/${loan.id}/repayments/${repId}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/loans"] });
      qc.invalidateQueries({ queryKey: [`/api/loans/${loan.id}/repayments`] });
      qc.invalidateQueries({ queryKey: ["/api/balances"] });
      qc.invalidateQueries({ queryKey: ["/api/transactions"] });
    },
  });

  const statusColors: Record<string, string> = {
    active: isOverdue
      ? "text-red-700 bg-red-50 dark:bg-red-950/40"
      : "text-blue-700 bg-blue-50 dark:bg-blue-950/40",
    repaid: "text-green-700 bg-green-50 dark:bg-green-950/40",
    written_off: "text-muted-foreground bg-muted",
  };
  const statusLabel: Record<string, string> = {
    active: isOverdue ? "Overdue" : "Active",
    repaid: "Repaid",
    written_off: "Written off",
  };

  return (
    <>
      {showRepayForm && <RepaymentForm loan={loan} onClose={() => setShowRepayForm(false)} />}
      {showEditForm && <EditLoanForm loan={loan} onClose={() => setShowEditForm(false)} />}

      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-border shadow-sm overflow-hidden">
        {/* Header — always visible, click to expand/collapse */}
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          className="w-full p-5 text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Landmark size={18} className="text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground truncate">{loan.lender_name}</p>
              <p className="text-xs text-muted-foreground">
                Received {format(parseISO(loan.disbursed_date), "dd MMM yyyy")}
                {loan.due_date && ` · Due ${format(parseISO(loan.due_date), "dd MMM yyyy")}`}
              </p>
            </div>
            <span className={`text-xs font-medium px-2 py-1 rounded-full flex-shrink-0 ${statusColors[loan.status] ?? statusColors.active}`}>
              {loan.status === "active" && isOverdue && <AlertCircle size={11} className="inline mr-1 -mt-0.5" />}
              {loan.status === "repaid" && <CheckCircle2 size={11} className="inline mr-1 -mt-0.5" />}
              {statusLabel[loan.status]}
            </span>
            {open ? <ChevronUp size={16} className="text-muted-foreground flex-shrink-0" /> : <ChevronDown size={16} className="text-muted-foreground flex-shrink-0" />}
          </div>
        </button>

        {/* Collapsible body */}
        {open && <div className="px-5 pb-5 border-t border-border pt-4">
          {/* Amounts */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-muted/40 rounded-xl p-3">
              <p className="text-xs text-muted-foreground">Principal</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">UGX {fmt(loan.principal_ugx)}</p>
            </div>
            <div className="bg-muted/40 rounded-xl p-3">
              <p className="text-xs text-muted-foreground">Repaid</p>
              <p className="text-sm font-semibold text-green-600 dark:text-green-400 mt-0.5">
                UGX {fmt(loan.total_repaid_principal + loan.total_repaid_interest)}
              </p>
            </div>
            <div className="bg-muted/40 rounded-xl p-3">
              <p className="text-xs text-muted-foreground">Outstanding</p>
              <p className={`text-sm font-semibold mt-0.5 ${outstanding > 0 ? "text-amber-600 dark:text-amber-400" : "text-green-600 dark:text-green-400"}`}>
                UGX {fmt(outstanding)}
              </p>
            </div>
          </div>

          {/* Progress bar */}
          {loan.status !== "repaid" && (
            <div className="mt-3">
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>{loan.interest_rate_pct > 0 ? `${loan.interest_rate_pct}% interest` : "No interest"}</span>
                <span>{Math.round(progressPct)}% repaid</span>
              </div>
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="mt-4 flex items-center gap-2">
            {loan.status === "active" && (
              <button
                onClick={() => setShowRepayForm(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-semibold rounded-xl hover:bg-primary/90 transition"
              >
                <TrendingDown size={13} /> Record Repayment
              </button>
            )}
            <button
              onClick={() => setExpanded(v => !v)}
              className="flex items-center gap-1 px-3 py-1.5 text-xs text-muted-foreground border rounded-xl hover:bg-muted/50 transition"
            >
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {expanded ? "Hide" : "View"} History
            </button>
            <button
              onClick={() => setShowEditForm(true)}
              className="flex items-center gap-1 px-3 py-1.5 text-xs text-muted-foreground border rounded-xl hover:bg-muted/50 transition"
            >
              <Pencil size={13} /> Edit
            </button>
            <div className="ml-auto">
              {confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Delete loan?</span>
                  <button
                    onClick={() => deleteLoan.mutate()}
                    className="text-xs text-red-600 font-semibold hover:underline"
                    disabled={deleteLoan.isPending}
                  >Confirm</button>
                  <button onClick={() => setConfirmDelete(false)} className="text-xs text-muted-foreground hover:underline">Cancel</button>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="text-muted-foreground hover:text-red-500 transition p-1">
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Repayment history */}
          {expanded && (
            <div className="mt-4 border-t border-border -mx-5 bg-muted/20">
              {repayments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No repayments recorded yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {repayments.map(r => (
                    <div key={r.id} className="flex items-center justify-between px-5 py-3 gap-3">
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {format(parseISO(r.date), "dd MMM yyyy")}
                        </p>
                        {r.notes && <p className="text-xs text-muted-foreground">{r.notes}</p>}
                      </div>
                      <div className="text-right text-xs">
                        {r.principal_ugx > 0 && <p>Principal: <span className="font-medium">UGX {fmt(r.principal_ugx)}</span></p>}
                        {r.interest_ugx > 0 && <p>Interest: <span className="font-medium">UGX {fmt(r.interest_ugx)}</span></p>}
                      </div>
                      <button
                        onClick={() => deleteRepayment.mutate(r.id)}
                        className="text-muted-foreground hover:text-red-500 transition p-1 flex-shrink-0"
                        disabled={deleteRepayment.isPending}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>}
      </div>
    </>
  );
}

// ── LoansPage ─────────────────────────────────────────────────────────────────
export default function LoansPage() {
    const [tab, setTab] = useState<"received" | "given">("received");
  const { activeFlock } = useFlock();
  const { user } = useAuth();
  const [showForm, setShowForm] = useState(false);

       const { data: loans = [], isLoading } = useQuery<Loan[]>({
    queryKey: ["/api/loans", activeFlock?.id, tab],
    queryFn: () => customFetch(`/api/loans?direction=${tab}`),                                 
    enabled: !!activeFlock?.id,
  });

  // Summary stats
  const totalBorrowed = loans.reduce((s, l) => s + l.principal_ugx, 0);
  const totalOutstanding = loans.reduce((s, l) => s + Math.max(0, l.principal_ugx - l.total_repaid_principal), 0);
  const totalRepaid = loans.reduce((s, l) => s + l.total_repaid_principal + l.total_repaid_interest, 0);
  const activeCount = loans.filter(l => l.status === "active").length;

  const canEdit = user?.role !== "user";

  return (
    <Layout>
            <div className="flex gap-2 mb-6">
        <button onClick={() => setTab("received")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${tab === "received" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}>
          Loans Received
        </button>
        <button onClick={() => setTab("given")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${tab === "given" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}>
          Loans Given Out
        </button>
      </div>
      {showForm && <LoanForm onClose={() => setShowForm(false)} direction={tab} />}

      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Loans</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Track borrowed funds and repayments</p>
          </div>
          {canEdit && (
            <button
              onClick={() => setShowForm(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-xl hover:bg-primary/90 transition shadow-sm"
            >
              <Plus size={16} /> New Loan
            </button>
          )}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-border p-4 shadow-sm">
            <p className="text-xs text-muted-foreground">Total Borrowed</p>
            <p className="text-lg font-bold text-foreground mt-1">UGX {fmt(totalBorrowed)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{loans.length} loan{loans.length !== 1 ? "s" : ""}</p>
          </div>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-border p-4 shadow-sm">
            <p className="text-xs text-muted-foreground">Outstanding</p>
            <p className={`text-lg font-bold mt-1 ${totalOutstanding > 0 ? "text-amber-600 dark:text-amber-400" : "text-green-600"}`}>
              UGX {fmt(totalOutstanding)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">{activeCount} active</p>
          </div>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-border p-4 shadow-sm">
            <p className="text-xs text-muted-foreground">Total Repaid</p>
            <p className="text-lg font-bold text-green-600 dark:text-green-400 mt-1">UGX {fmt(totalRepaid)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">principal + interest</p>
          </div>
        </div>

        {/* Loan list */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
        ) : loans.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground space-y-3">
            <Landmark size={40} className="mx-auto opacity-30" />
            <p className="text-sm">No loans recorded yet.</p>
            {canEdit && (
              <button onClick={() => setShowForm(true)}
                className="inline-flex items-center gap-1.5 text-sm text-primary font-medium hover:underline">
                <Plus size={14} /> Record your first loan
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {loans.map(loan => <LoanCard key={loan.id} loan={loan} />)}
          </div>
        )}
      </div>
    </Layout>
  );
}
