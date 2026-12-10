import { useState, useEffect } from "react";
import { Link, useParams } from "wouter";
import { Layout } from "@/components/layout";
import {
  useGetCustomer,
  useUpdateCustomer,
  useGetCustomerBalance,
  useRefundCustomer,
  useWriteOffCustomerDebt,
  useReverseWriteOffCustomerDebt,
} from "@workspace/api-client-react";
import {
  ArrowLeft,
  User,
  Phone,
  Save,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  Loader2,
  ArrowDownLeft,
  X,
  MessageCircle,
  Ban,
  RotateCcw,
} from "lucide-react";
import { openWhatsApp, toWhatsAppNumber } from "@/lib/whatsapp";
import { farmName } from "@/lib/farm-branding";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;

// ── Give Change modal ─────────────────────────────────────────────────────────
function RefundModal({
  customerName,
  maxAmount,
  isPending,
  onClose,
  onSubmit,
}: {
  customerName: string;
  maxAmount: number;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (amount: number, note: string) => Promise<unknown>;
}) {
  const [amount, setAmount]   = useState("");
  const [note, setNote]       = useState("");
  const [error, setError]     = useState("");

  const handleSubmit = async () => {
    setError("");
    const parsed = Number(amount);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) { setError("Enter a positive whole UGX amount."); return; }
    if (parsed > maxAmount)                { setError(`Maximum you can return is ${UGX(maxAmount)}.`); return; }
    try {
      await onSubmit(parsed, note.trim() || "Change returned to customer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not return the credit. Please try again.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-background rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-bold text-base">Pay Out Credit as Change</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Return cash to {customerName} from their credit balance. No purchase is recorded.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Available balance */}
        <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 flex items-center justify-between">
          <span className="text-sm text-green-700 font-medium">Available to return</span>
          <span className="text-sm font-bold text-green-800">{UGX(maxAmount)}</span>
        </div>

        {/* Amount */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Amount to return (UGX)</label>
          <input
            type="number"
            min={1}
            step={1}
            max={maxAmount}
            value={amount}
            onChange={e => { setAmount(e.target.value); setError(""); }}
            placeholder="e.g. 5000"
            className="w-full px-3 py-2.5 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            autoFocus
          />
          <button type="button" onClick={() => { setAmount(String(Math.round(maxAmount))); setError(""); }}
            className="text-xs font-semibold text-primary hover:underline">
            Return full available balance
          </button>
        </div>

        {/* Optional note */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-muted-foreground">Note (optional)</label>
          <input
            type="text"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="e.g. Change from 100k advance"
            className="w-full px-3 py-2.5 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {/* Preview */}
        {Number(amount) > 0 && Number(amount) <= maxAmount && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs space-y-1">
            <div className="flex justify-between text-amber-800">
              <span>Cash going out of farm</span>
              <span className="font-bold">{UGX(Number(amount))}</span>
            </div>
            <div className="flex justify-between text-amber-700">
              <span>Remaining balance for {customerName}</span>
              <span className="font-semibold">{UGX(maxAmount - Number(amount))}</span>
            </div>
          </div>
        )}

        <div className="flex gap-3 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-semibold hover:bg-amber-600 disabled:opacity-60 transition-colors"
          >
            {isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Processing…</>
            ) : (
              <><ArrowDownLeft className="w-4 h-4" /> Return Cash</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Write off debt modal ──────────────────────────────────────────────────────
function WriteOffModal({
  customerName,
  maxAmount,
  isPending,
  onClose,
  onSubmit,
}: {
  customerName: string;
  maxAmount: number;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (amount: number | undefined, note: string) => Promise<unknown>;
}) {
  const [amount, setAmount] = useState(String(Math.round(maxAmount)));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    setError("");
    const parsed = Number(amount);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      setError("Enter a positive whole UGX amount.");
      return;
    }
    if (parsed > maxAmount) {
      setError(`Maximum outstanding is ${UGX(maxAmount)}.`);
      return;
    }
    try {
      await onSubmit(parsed, note.trim() || "Debt written off");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not write off the debt. Please try again.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-background rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-bold text-base">Write Off Debt</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Forgive outstanding balance for {customerName} on egg and bird sales.
              Cash and other farm balances are not changed.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex justify-between items-center">
          <span className="text-xs text-red-800 font-medium">Outstanding debt</span>
          <span className="text-sm font-bold text-red-700">{UGX(maxAmount)}</span>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-muted-foreground">Amount to write off (UGX)</label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={Math.round(maxAmount)}
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setError(""); }}
            className="w-full px-3 py-2.5 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            autoFocus
          />
          <button
            type="button"
            onClick={() => { setAmount(String(Math.round(maxAmount))); setError(""); }}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Write off full outstanding balance
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-muted-foreground">Reason / note (optional)</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Bad debt, customer left area"
            className="w-full px-3 py-2.5 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {Number(amount) > 0 && Number(amount) <= maxAmount && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs space-y-1">
            <div className="flex justify-between text-slate-800">
              <span>Debt forgiven (no cash received)</span>
              <span className="font-bold">{UGX(Number(amount))}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Remaining owed by {customerName}</span>
              <span className="font-semibold">{UGX(maxAmount - Number(amount))}</span>
            </div>
            <p className="text-slate-500 pt-1">
              Sale totals, egg/bird counts, and cash balances stay the same. Only the unpaid portion is closed.
            </p>
          </div>
        )}

        <div className="flex gap-3 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-800 text-white text-sm font-semibold hover:bg-slate-900 disabled:opacity-60 transition-colors"
          >
            {isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Writing off…</>
            ) : (
              <><Ban className="w-4 h-4" /> Confirm write-off</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CustomerProfile() {
  const { id } = useParams<{ id: string }>();
  const customerId = Number(id);

  const { data: customer, isLoading } = useGetCustomer(customerId);
  const { data: balance, refetch: refetchBalance } = useGetCustomerBalance(customerId);

  const [name, setName]           = useState("");
  const [phone, setPhone]         = useState("");
  const [saved, setSaved]         = useState(false);
  const [editError, setEditError] = useState("");
  const [showRefund, setShowRefund] = useState(false);
  const [refundDone, setRefundDone] = useState<number | null>(null);
  const [showWriteOff, setShowWriteOff] = useState(false);
  const [writeOffDone, setWriteOffDone] = useState<number | null>(null);
  const [reverseDone, setReverseDone] = useState<number | null>(null);

  useEffect(() => {
    if (customer) {
      setName(customer.name);
      setPhone(customer.phone ?? "");
    }
  }, [customer]);

  const { mutate: updateCustomer, isPending } = useUpdateCustomer({
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const { mutateAsync: refundCustomer, isPending: isRefunding } = useRefundCustomer({
    onSuccess: (data) => {
      setShowRefund(false);
      setRefundDone(data.refunded);
      refetchBalance();
      setTimeout(() => setRefundDone(null), 4000);
    },
  });

  const { mutateAsync: writeOffDebt, isPending: isWritingOff } = useWriteOffCustomerDebt({
    onSuccess: (data) => {
      setShowWriteOff(false);
      setWriteOffDone(data.writtenOff);
      refetchBalance();
      setTimeout(() => setWriteOffDone(null), 4000);
    },
  });

  const { mutateAsync: reverseWriteOff, isPending: isReversing } = useReverseWriteOffCustomerDebt({
    onSuccess: (data) => {
      setReverseDone(data.reversed);
      refetchBalance();
      setTimeout(() => setReverseDone(null), 4000);
    },
  });


  const handleSave = () => {
    setEditError("");
    if (!name.trim()) { setEditError("Name is required."); return; }
    updateCustomer({ id: customerId, name: name.trim(), phone: phone.trim() || undefined });
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[40vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (!customer) {
    return (
      <Layout>
        <div className="max-w-lg mx-auto px-4 py-10 text-center space-y-4">
          <p className="text-muted-foreground">Customer not found.</p>
          <Link href="/egg-sales" className="text-primary underline text-sm">← Back to Sales</Link>
        </div>
      </Layout>
    );
  }

  const netBalance = balance ? balance.netBalance : null;
  const amountOwed = netBalance !== null && netBalance < 0 ? Math.abs(netBalance) : 0;
  const writtenOffTotal = Number((balance as { writtenOff?: number } | undefined)?.writtenOff ?? 0);
  const savedPhone = customer.phone ?? "";
  const hasWhatsAppNumber = toWhatsAppNumber(savedPhone) !== null;

  const sendDebtReminder = () => {
    const firstName = customer.name.trim().split(/\s+/)[0] || customer.name;
    const text =
      `Hello ${firstName}, greetings from ${farmName()}. 🐔\n\n` +
      `This is a friendly reminder that your outstanding balance with us is *${UGX(amountOwed)}*.\n\n` +
      `Kindly clear it at your earliest convenience. If you have already paid, please ignore this message.\n\n` +
      `Thank you for your continued support!`;
    openWhatsApp(text, savedPhone);
  };

  return (
    <Layout>
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-6 space-y-6">

        <div className="flex items-center gap-3">
          <Link href="/egg-sales"
            className="flex items-center justify-center w-9 h-9 rounded-xl border border-border bg-background hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold leading-tight">Customer Profile</h1>
            <p className="text-xs text-muted-foreground">Update name &amp; contact details</p>
          </div>
        </div>

        {/* Refund success banner */}
        {refundDone !== null && (
          <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 flex items-center gap-2 text-sm text-green-700 font-medium">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            {UGX(refundDone)} returned to {customer.name} — balance updated.
          </div>
        )}

        {/* Write-off success banner */}
        {reverseDone !== null && (
          <div className="flex items-center gap-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 text-sm font-medium">
            <RotateCcw className="w-4 h-4 flex-shrink-0" />
            {UGX(reverseDone)} write-off reversed — debt restored to outstanding (cash unchanged).
          </div>
        )}
        {writeOffDone !== null && (
          <div className="rounded-xl bg-slate-100 border border-slate-300 px-4 py-3 flex items-center gap-2 text-sm text-slate-800 font-medium">
            <Ban className="w-4 h-4 flex-shrink-0" />
            {UGX(writeOffDone)} debt written off for {customer.name} — outstanding updated (cash unchanged).
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card shadow-sm p-6 space-y-5">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <User className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="font-bold text-base">{customer.name}</div>
              <div className="text-xs text-muted-foreground">ID #{customer.id}</div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-muted-foreground" /> Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={e => { setName(e.target.value); setSaved(false); }}
                placeholder="e.g. John Mukasa"
                className="w-full px-3 py-2.5 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={e => { setPhone(e.target.value); setSaved(false); }}
                placeholder="e.g. 0751 234 567"
                className="w-full px-3 py-2.5 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            {editError && (
              <p className="text-sm text-destructive">{editError}</p>
            )}

            <button
              onClick={handleSave}
              disabled={isPending || saved}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 transition-colors"
            >
              {saved ? (
                <><CheckCircle2 className="w-4 h-4" /> Saved!</>
              ) : isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
              ) : (
                <><Save className="w-4 h-4" /> Save Changes</>
              )}
            </button>

            {saved && (
              <p className="text-xs text-green-700 text-center">
                Name updated on all existing receipts automatically.
              </p>
            )}
          </div>
        </div>

        {balance && (
          <div className="rounded-2xl border border-border bg-card shadow-sm p-5 space-y-3">
            <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Account Balance</h2>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-muted/50 p-3 text-center">
                <div className="text-xs text-muted-foreground mb-1">Advance Paid</div>
                <div className="text-sm font-bold text-green-700">{UGX(balance.credit)}</div>
              </div>
              {(balance.creditUsed ?? 0) > 0 && (balance.outstanding ?? 0) === 0 ? (
                <div className="rounded-xl bg-teal-50 p-3 text-center">
                  <div className="text-xs text-muted-foreground mb-1">Credit Used</div>
                  <div className="text-sm font-bold text-teal-700">{UGX(balance.creditUsed ?? 0)}</div>
                </div>
              ) : (
                <div className="rounded-xl bg-muted/50 p-3 text-center">
                  <div className="text-xs text-muted-foreground mb-1">Outstanding</div>
                  <div className="text-sm font-bold text-red-700">{UGX(balance.outstanding)}</div>
                </div>
              )}
              <div className={`rounded-xl p-3 text-center ${netBalance !== null && netBalance >= 0 ? "bg-green-50" : "bg-red-50"}`}>
                <div className="text-xs text-muted-foreground mb-1">Available</div>
                <div className={`text-sm font-bold flex items-center justify-center gap-1 ${netBalance !== null && netBalance >= 0 ? "text-green-700" : "text-red-700"}`}>
                  {netBalance !== null && netBalance >= 0
                    ? <TrendingUp className="w-3 h-3" />
                    : <TrendingDown className="w-3 h-3" />}
                  {netBalance !== null ? UGX(Math.abs(netBalance)) : "—"}
                </div>
              </div>
            </div>
            {(balance.creditUsed ?? 0) > 0 && (balance.outstanding ?? 0) > 0 && (
              <div className="rounded-xl bg-teal-50 px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-teal-700 font-medium">Credit applied to purchases</span>
                <span className="text-teal-800 font-bold">{UGX(balance.creditUsed ?? 0)}</span>
              </div>
            )}
            {/* Credit payout is separate from a purchase. */}
            {netBalance !== null && netBalance > 0 && (
              <button
                onClick={() => setShowRefund(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-700 text-sm font-semibold hover:bg-amber-100 transition-colors"
              >
                <ArrowDownLeft className="w-4 h-4" />
                Pay Out Credit as Change (No Purchase)
              </button>
            )}
            {amountOwed > 0 && (
              <div className="space-y-1.5">
                <button
                  onClick={sendDebtReminder}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#25D366] text-white text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  <MessageCircle className="w-4 h-4" />
                  Remind on WhatsApp ({UGX(amountOwed)} owed)
                </button>
                <button
                  onClick={() => setShowWriteOff(true)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 text-sm font-semibold hover:bg-slate-100 transition-colors"
                >
                  <Ban className="w-4 h-4" />
                  Write Off Debt ({UGX(amountOwed)})
                </button>
                {!hasWhatsAppNumber && (
                  <p className="text-xs text-muted-foreground text-center">
                    No phone number saved — WhatsApp will ask you to pick the contact. Add their number above to send directly.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {writtenOffTotal > 0 && (
          <div className="space-y-2 pt-1">
            <button
              onClick={() => {
                if (!window.confirm(`Reverse ${UGX(writtenOffTotal)} of written-off debt for ${customer.name}? The amount will return to outstanding. Cash is not affected.`)) return;
                reverseWriteOff({ id: customerId });
              }}
              disabled={isReversing}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-sm font-semibold hover:bg-blue-100 transition-colors disabled:opacity-60"
            >
              {isReversing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
              Reverse Write-off ({UGX(writtenOffTotal)})
            </button>
            <p className="text-xs text-muted-foreground text-center">
              Restores the written-off amount as outstanding debt. Does not change cash collected.
            </p>
          </div>
        )}

        <div className="flex gap-3">
          <Link
            href="/report"
            className="flex-1 text-center py-2.5 rounded-xl border border-border bg-background text-sm font-medium hover:bg-muted transition-colors"
          >
            Customer Balances
          </Link>
          <Link
            href="/egg-sales"
            className="flex-1 text-center py-2.5 rounded-xl border border-border bg-background text-sm font-medium hover:bg-muted transition-colors"
          >
            Egg Sales
          </Link>
          <Link
            href="/bird-sales"
            className="flex-1 text-center py-2.5 rounded-xl border border-border bg-background text-sm font-medium hover:bg-muted transition-colors"
          >
            Bird Sales
          </Link>
        </div>

      </div>

      {showRefund && netBalance !== null && netBalance > 0 && (
        <RefundModal
          customerName={customer.name}
          maxAmount={netBalance}
          isPending={isRefunding}
          onClose={() => setShowRefund(false)}
          onSubmit={(amount, note) => refundCustomer({ id: customerId, amount, note })}
        />
      )}

      {showWriteOff && amountOwed > 0 && (
        <WriteOffModal
          customerName={customer.name}
          maxAmount={amountOwed}
          isPending={isWritingOff}
          onClose={() => setShowWriteOff(false)}
          onSubmit={(amount, note) =>
            writeOffDebt({ id: customerId, amount, note })
          }
        />
      )}
    </Layout>
  );
}
