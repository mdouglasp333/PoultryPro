import { useState, useEffect } from "react";
import { Link, useParams } from "wouter";
import { Layout } from "@/components/layout";
import {
  useGetCustomer,
  useUpdateCustomer,
  useGetCustomerBalance,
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
} from "lucide-react";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;

export default function CustomerProfile() {
  const { id } = useParams<{ id: string }>();
  const customerId = Number(id);

  const { data: customer, isLoading } = useGetCustomer(customerId);
  const { data: balance } = useGetCustomerBalance(customerId);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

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

  const handleSave = () => {
    setError("");
    if (!name.trim()) { setError("Name is required."); return; }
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

            {error && (
              <p className="text-sm text-destructive">{error}</p>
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
          </div>
        )}

        <div className="flex gap-3">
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
    </Layout>
  );
}
