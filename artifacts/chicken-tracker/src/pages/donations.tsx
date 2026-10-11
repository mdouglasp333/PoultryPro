import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useFlock } from "@/lib/flock-context";
import {
  Heart, AlertCircle, Loader2, Pencil, Trash2, X, Save, ChevronDown, Wallet,
} from "lucide-react";
import { format } from "date-fns";

const formatUGX = (v: number) =>
  new Intl.NumberFormat("en-UG", { style: "currency", currency: "UGX", currencyDisplay: "code", maximumFractionDigits: 0 }).format(v);

function today() {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
}

export default function DonationsPage() {
  const { user } = useAuth();
  const isUser = user?.role === "user";
  const queryClient = useQueryClient();
  const { activeFlock } = useFlock();

  // ── Form state ────────────────────────────────────────────────────────────────
  const [donDate, setDonDate] = useState(today());
  const [donDonor, setDonDonor] = useState("");
  const [donAmount, setDonAmount] = useState("");
  const [donNotes, setDonNotes] = useState("");
  const [donSaving, setDonSaving] = useState(false);
  const [donSaved, setDonSaved] = useState(false);
  const [donError, setDonError] = useState("");
  const [donHistoryOpen, setDonHistoryOpen] = useState(false);

  // ── Edit state ────────────────────────────────────────────────────────────────
  const [editingDonId, setEditingDonId] = useState<number | null>(null);
  const [editDonDate, setEditDonDate] = useState("");
  const [editDonDonor, setEditDonDonor] = useState("");
  const [editDonAmount, setEditDonAmount] = useState("");
  const [editDonNotes, setEditDonNotes] = useState("");
  const [editDonSaving, setEditDonSaving] = useState(false);
  const [editDonError, setEditDonError] = useState("");
  const [deletingDonId, setDeletingDonId] = useState<number | null>(null);

  // ── Undo a wrong "from another flock" link ───────────────────────────────────
  const [unlinkId, setUnlinkId] = useState<number | null>(null);
  const [unlinkDonor, setUnlinkDonor] = useState("");
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const [unlinkMsg, setUnlinkMsg] = useState("");
  const startUnlink = (txId: number) => {
    setUnlinkId(txId);
    setUnlinkDonor(user?.displayName || user?.username || "");
    setUnlinkMsg("");
  };
  const confirmUnlink = async () => {
    if (!unlinkId || !unlinkDonor.trim()) { setUnlinkMsg("Enter who gave this money."); return; }
    setUnlinkBusy(true);
    try {
      const r = await customFetch<{ fromFlockName: string; removedDuplicate: boolean }>("/api/flock-transfers/unlink", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ donationTxId: unlinkId, donorName: unlinkDonor.trim() }),
      });
      setUnlinkId(null);
      setUnlinkMsg((r.removedDuplicate
        ? `Removed — it was a duplicate of the donation you'd already typed in, so the balance went down by that amount.`
        : `Fixed — now shown as a donation from ${unlinkDonor.trim()}.`)
        + ` In ${r.fromFlockName}'s expenses, the matching entry is now under "Other" — set its correct category, or delete it if it wasn't a real expense.`);
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/balances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/flock-transfers"] });
      refetchDonations();
    } catch (e: any) {
      setUnlinkMsg(e?.message || "Could not fix it. Please try again.");
    } finally {
      setUnlinkBusy(false);
    }
  };

  // ── Queries ───────────────────────────────────────────────────────────────────
  const { data: balances } = useQuery({
    queryKey: ["/api/balances", activeFlock?.id],
    queryFn: () => customFetch<{ cashAtHand: number; donationFund: number; combined: number }>("/api/balances"),
    staleTime: 30_000,
  });

  const { data: donationTxs = [], refetch: refetchDonations } = useQuery({
    queryKey: ["/api/transactions", "Donation", activeFlock?.id],
    queryFn: () => customFetch<any[]>("/api/transactions").then(all => all.filter((t: any) => t.type === "Donation")),
    staleTime: 15_000,
  });

  const donationFundBalance = balances?.donationFund ?? 0;

  // ── Handlers ──────────────────────────────────────────────────────────────────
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

  return (
    <Layout>
      {/* Page header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
            <Heart className="w-6 h-6 text-blue-500" /> Donations
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Record and manage donations to the farm</p>
        </div>
        {/* Donation fund balance pill */}
        <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900">
          <Wallet className="w-4 h-4 text-blue-600" />
          <div>
            <p className="text-xs text-muted-foreground leading-none">Donation Fund</p>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-400 mt-0.5">
              {balances ? formatUGX(donationFundBalance) : "—"}
            </p>
          </div>
        </div>
      </div>

      {isUser ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground gap-3">
          <Heart className="w-10 h-10 opacity-20" />
          <p className="text-sm">You don't have permission to record donations.</p>
        </div>
      ) : (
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
                      type="date" max={today()} value={donDate}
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
                    Donation Fund after: {formatUGX(donationFundBalance + (parseFloat(donAmount) || 0))}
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

          {unlinkMsg && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 text-blue-800 px-4 py-3 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span className="flex-1">{unlinkMsg}</span>
              <button type="button" onClick={() => setUnlinkMsg("")} className="p-0.5 rounded hover:bg-blue-100"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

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
                  <>
                  <p className="sm:hidden px-6 pt-2 text-[11px] text-muted-foreground">Swipe left or right to see the whole row →</p>
                  <div className="overflow-x-auto overscroll-x-contain max-w-full" style={{ WebkitOverflowScrolling: "touch" }}>
                  <div className="divide-y divide-border/50 min-w-[600px]">
                    {[...donationTxs].sort((a: any, b: any) => b.date.localeCompare(a.date)).map((tx: any) => (
                      editingDonId === tx.id ? (
                        <div key={tx.id} className="px-6 py-4 bg-blue-50/50 space-y-3">
                          {editDonError && (
                            <p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" />{editDonError}</p>
                          )}
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium mb-1">Date</label>
                              <input type="date" max={today()} value={editDonDate} onChange={e => setEditDonDate(e.target.value)}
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
                            <p className="text-xs text-muted-foreground truncate max-w-[160px]">{tx.notes}</p>
                          )}
                          <span className="text-sm font-semibold text-blue-700 whitespace-nowrap">
                            +{formatUGX(Number(tx.amount_ugx))}
                          </span>
                          {tx.reference_type === "flock_transfer" ? (
                            unlinkId === tx.id ? (
                              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                <input
                                  value={unlinkDonor}
                                  onChange={(e) => setUnlinkDonor(e.target.value)}
                                  placeholder="Who gave it?"
                                  className="w-32 px-2 py-1 text-xs rounded-lg border border-border bg-background"
                                />
                                <button type="button" onClick={confirmUnlink} disabled={unlinkBusy}
                                  className="px-2 py-1 text-xs font-semibold rounded-lg bg-primary text-primary-foreground disabled:opacity-50">
                                  {unlinkBusy ? "…" : "Save"}
                                </button>
                                <button type="button" onClick={() => setUnlinkId(null)} className="p-1 rounded-lg hover:bg-muted">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-end gap-0.5">
                                <span
                                  className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full whitespace-nowrap"
                                  title={`Recorded automatically from ${tx.category}'s expenses. Edit or delete it there.`}
                                >
                                  Automatic · from {tx.category}
                                </span>
                                {!isUser && (
                                  <button type="button" onClick={() => startUnlink(tx.id)}
                                    className="text-[10px] text-muted-foreground hover:text-primary underline">
                                    Not from a flock? Fix
                                  </button>
                                )}
                              </div>
                            )
                          ) : (<>
                          <button type="button" onClick={() => startEditDonation(tx)}
                            className="sm:opacity-0 sm:group-hover:opacity-100 p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all"
                            title="Edit donation">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => handleDonationDelete(tx.id)} disabled={deletingDonId === tx.id}
                            className="sm:opacity-0 sm:group-hover:opacity-100 p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all disabled:opacity-40"
                            title="Delete donation">
                            {deletingDonId === tx.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          </button>
                          </>)}
                        </div>
                      )
                    ))}
                  </div>
                  </div>
                  </>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
