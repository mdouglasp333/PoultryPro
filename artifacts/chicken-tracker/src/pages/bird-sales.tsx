import { useState, useEffect, useRef, useCallback } from "react";
import { customFetch } from "@workspace/api-client-react";
import { escapeHtml, farmName } from "@/lib/farm-branding";
import { Redirect, Link } from "wouter";
import { Layout } from "@/components/layout";
import {
  useGetBirdSales,
  useCreateBirdSale,
  useDeleteBirdSale,
  useUpdateBirdSalePayment,
  useSearchCustomers,
  useCreateCustomer,
  useUpdateCustomer,
  useGetCustomerBalance,
  useGetCustomer,
  useQueryClient,
  type BirdSale,
  type CreateBirdSaleInput,
  type Customer,
} from "@workspace/api-client-react";
import {
  Drumstick,
  Plus,
  Printer,
  MessageCircle,
  Trash2,
  X,
  Receipt,
  User,
  Calendar,
  Package,
  TrendingUp,
  CreditCard,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Banknote,
  ChevronDown,
  ChevronUp,
  Wallet,
  Search,
  UserPlus,
  Sparkles,
  Pencil,
  Check,
  Scale,
  ShoppingCart,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { shareReceiptImage } from "@/lib/receipt-image";
import { SaleChangeFields, validateChangeFields } from "@/components/sale-change-fields";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
const today = () => new Date().toISOString().split("T")[0];

function formatDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-UG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getBalance(sale: BirdSale) {
  if (sale.creditApplied) return 0;
  const writtenOff = Number((sale as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0);
  return Math.max(0, sale.totalUgx - (sale.amountPaidUgx ?? 0) - writtenOff);
}

function getCredit(sale: BirdSale) {
  return Math.max(0, (sale.amountPaidUgx ?? 0) + getCreditUsed(sale) - sale.totalUgx);
}

function getCreditUsed(sale: BirdSale) {
  return sale.creditApplied
    ? (sale.creditUsedUgx ?? Math.max(0, sale.totalUgx - (sale.amountPaidUgx ?? 0)))
    : 0;
}

function PaymentBadge({ sale }: { sale: BirdSale }) {
  const status = sale.paymentStatus ?? "paid";
  const balance = getBalance(sale);
  const credit = getCredit(sale);

  if (sale.creditApplied) {
    const cashPaid = sale.amountPaidUgx ?? 0;
    const creditUsed = getCreditUsed(sale);
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-100 text-teal-700 border border-teal-200">
        <Wallet className="w-3 h-3" />
        {cashPaid > 0
          ? `Credit ${UGX(creditUsed)} + Cash ${UGX(cashPaid)}${credit > 0 ? ` · ${UGX(credit)} new advance` : ""}`
          : `Paid via Credit · ${UGX(creditUsed)}`}
      </span>
    );
  }
  if (status === "overpaid") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 border border-blue-200">
        <Wallet className="w-3 h-3" /> Overpaid · {UGX(credit)} advance held
      </span>
    );
  }
  if (status === "written_off" || Number((sale as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0) > 0) {
    const written = Number((sale as { writtenOffUgx?: number | null }).writtenOffUgx ?? 0);
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
        Written off{written > 0 ? ` · ${UGX(written)}` : ""}{balance > 0 ? ` · ${UGX(balance)} still due` : ""}
      </span>
    );
  }
  if (status === "paid") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700 border border-green-200">
        <CheckCircle2 className="w-3 h-3" /> Fully Paid
      </span>
    );
  }
  if (status === "partial") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 border border-amber-200">
        <Clock className="w-3 h-3" /> Partial · Balance: {UGX(balance)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700 border border-red-200">
      <AlertTriangle className="w-3 h-3" /> Credit · Owes {UGX(balance)}
    </span>
  );
}

// ── Share receipt on WhatsApp ─────────────────────────────────────────────────
function receiptStatusLines(sale: BirdSale): string[] {
  const balance = getBalance(sale);
  const credit = getCredit(sale);
  const creditUsed = getCreditUsed(sale);
  const paid = sale.amountPaidUgx ?? 0;
  if (sale.creditApplied) {
    const out = ["Status: FULLY PAID ✅", `Credit used: ${UGX(creditUsed)}`];
    if (paid > 0) out.push(`Cash received: ${UGX(paid)}`);
    if (credit > 0) out.push(`Advance held for next purchase: ${UGX(credit)}`);
    return out;
  }
  if (sale.paymentStatus === "overpaid")
    return [`Amount paid: ${UGX(paid)}`, `Advance held for next purchase: ${UGX(credit)}`];
  if (sale.paymentStatus === "paid") return ["Status: FULLY PAID ✅"];
  if (sale.paymentStatus === "partial")
    return [`Amount paid: ${UGX(paid)}`, `*BALANCE DUE: ${UGX(balance)}*`];
  return ["Status: NOT YET PAID", `*BALANCE DUE: ${UGX(balance)}*`];
}

function shareReceiptOnWhatsApp(sale: BirdSale, phone?: string | null) {
  void shareReceiptImage({
    title: "Bird Sales Receipt",
    receiptNumber: sale.receiptNumber,
    date: formatDate(sale.date),
    buyer: sale.buyerName,
    lines: [
      ["Birds sold", sale.birdsSold.toLocaleString()],
      ["Price / bird", UGX(sale.pricePerBirdUgx)],
      ...((sale.discountUgx ?? 0) > 0
        ? [["Discount", `− ${UGX(sale.discountUgx)}`] as [string, string]]
        : []),
    ],
    total: sale.totalUgx,
    statusLines: receiptStatusLines(sale),
    notes: sale.notes,
  }, phone);
}

// ── Print receipt ──────────────────────────────────────────────────────────────
function printReceipt(sale: BirdSale) {
  const balance = getBalance(sale);
  const credit  = getCredit(sale);
  const creditUsed = getCreditUsed(sale);
  const cashPaid = sale.amountPaidUgx ?? 0;
  const changeLine = sale.cashTenderedUgx != null && sale.changeGivenUgx != null
    ? `<div class="divider"></div>
       <div class="row"><span>Cash tendered:</span><span>${UGX(sale.cashTenderedUgx ?? 0)}</span></div>
       <div class="row"><span>Change given:</span><span>− ${UGX(sale.changeGivenUgx)}</span></div>
       <div class="row" style="color:#16a34a;font-weight:bold"><span>Cash retained:</span><span>${UGX(cashPaid)}</span></div>`
    : "";
  const statusLine = sale.creditApplied
    ? `<div class="row" style="color:#0d9488;font-weight:bold"><span>Payment Status:</span><span>FULLY PAID</span></div>
       <div class="row" style="color:#0d9488"><span>Credit used:</span><span>${UGX(creditUsed)}</span></div>
        ${cashPaid > 0 ? `<div class="row" style="color:#16a34a"><span>Cash received:</span><span>${UGX(cashPaid)}</span></div>` : ""}
        ${credit > 0 ? `<div class="row" style="color:#1d4ed8;font-weight:bold"><span>NEW ADVANCE HELD:</span><span>${UGX(credit)}</span></div>` : ""}
       <div class="row" style="color:#0d9488;font-size:10px"><span></span><span>${cashPaid > 0 ? "Settled with credit + cash" : "Settled from advance payment"}</span></div>`
    : sale.paymentStatus === "paid"
    ? `<div class="row" style="color:#16a34a;font-weight:bold"><span>Payment Status:</span><span>FULLY PAID</span></div>`
    : sale.paymentStatus === "overpaid"
    ? `<div class="row" style="color:#16a34a;font-weight:bold"><span>Payment Status:</span><span>FULLY PAID</span></div>
       <div class="row" style="color:#2563eb;font-weight:bold"><span>ADVANCE BALANCE HELD:</span><span>${UGX(credit)}</span></div>
       <div class="row" style="color:#2563eb;font-size:10px"><span></span><span>Held as advance for next purchase</span></div>`
    : sale.paymentStatus === "partial"
    ? `<div class="row" style="color:#d97706;font-weight:bold"><span>Amount Paid:</span><span>${UGX(sale.amountPaidUgx ?? 0)}</span></div>
       <div class="row" style="color:#d97706;font-weight:bold"><span>BALANCE DUE:</span><span>${UGX(balance)}</span></div>`
    : `<div class="row" style="color:#dc2626;font-weight:bold"><span>Payment Status:</span><span>CREDIT (UNPAID)</span></div>
       <div class="row" style="color:#dc2626;font-weight:bold"><span>BALANCE DUE:</span><span>${UGX(balance)}</span></div>`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Receipt ${sale.receiptNumber}</title>
  <style>
    @media print { @page { size: 80mm auto; margin: 0; } }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Courier New', monospace; font-size: 12px; width: 80mm; padding: 8mm; color: #000; }
    .center { text-align: center; }
    .subtitle { font-size: 11px; color: #555; margin-bottom: 12px; }
    .divider { border-top: 1px dashed #000; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; margin-bottom: 4px; }
    .label { color: #555; }
    .value { font-weight: bold; }
    .total-row { font-size: 15px; font-weight: bold; margin-top: 4px; }
    .receipt-num { font-size: 11px; color: #777; margin-bottom: 10px; }
    .footer { margin-top: 12px; font-size: 10px; color: #777; text-align: center; }
    .farm-logo { font-size: 18px; font-weight: 900; letter-spacing: 1px; margin-bottom: 2px; }
  </style>
</head>
<body>
  <div class="center">
    <div class="farm-logo">${escapeHtml(farmName().toUpperCase())}</div>
    <div class="subtitle">Bird Sales Receipt</div>
    <div class="receipt-num">${sale.receiptNumber}</div>
  </div>
  <div class="divider"></div>
  <div class="row"><span class="label">Date:</span><span class="value">${formatDate(sale.date)}</span></div>
  <div class="row"><span class="label">Buyer:</span><span class="value">${sale.buyerName}</span></div>
  <div class="divider"></div>
  <div class="row"><span class="label">Birds sold:</span><span class="value">${sale.birdsSold.toLocaleString()}</span></div>
  <div class="row"><span class="label">Price / bird:</span><span class="value">${UGX(sale.pricePerBirdUgx)}</span></div>
  ${(sale.discountUgx ?? 0) > 0 ? `<div class="row"><span class="label">Subtotal:</span><span class="value">${UGX(Math.round(sale.birdsSold * sale.pricePerBirdUgx))}</span></div>
  <div class="row" style="color:#16a34a"><span class="label">Discount:</span><span class="value">− ${UGX(sale.discountUgx)}</span></div>` : ""}
  <div class="divider"></div>
  <div class="row total-row"><span>${(sale.discountUgx ?? 0) > 0 ? "NET TOTAL" : "TOTAL"}</span><span>${UGX(sale.totalUgx)}</span></div>
  <div class="divider"></div>
  ${statusLine}
  ${changeLine}
  ${sale.notes ? `<div class="divider"></div><div class="row"><span class="label">Notes:</span><span>${sale.notes}</span></div>` : ""}
  <div class="divider"></div>
  <div class="footer">Thank you for your business!<br/>${escapeHtml(farmName())} · Uganda</div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=400,height=600");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.onload = () => { win.print(); win.onafterprint = () => win.close(); };
}

// ── Record Payment Modal ───────────────────────────────────────────────────────
interface PaymentModalProps {
  sale: BirdSale;
  onClose: () => void;
}
function RecordPaymentModal({ sale, onClose }: PaymentModalProps) {
  const updateMutation = useUpdateBirdSalePayment();
  const balance = getBalance(sale);
  const [status, setStatus] = useState<"paid" | "partial" | "overpaid">("paid");
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [error, setError] = useState("");
  const [giveChange, setGiveChange] = useState(false);
  const [tendered, setTendered] = useState("");
  const [changeGiven, setChangeGiven] = useState("");

  const cumulativeTotal = (sale.amountPaidUgx ?? 0) + amountPaid;
  const newBalance = status === "paid" || status === "overpaid" ? 0 : Math.max(0, balance - amountPaid);
  const newCredit  = status === "overpaid" ? Math.max(0, cumulativeTotal - sale.totalUgx) : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if ((status === "partial" || status === "overpaid") && (!amountPaid || amountPaid <= 0)) {
      setError("Enter the amount being paid now.");
      return;
    }
    if (status === "partial" && cumulativeTotal >= sale.totalUgx) {
      setError("Amount meets or exceeds total — select 'Fully Paid' or 'Overpayment'.");
      return;
    }
    if (status === "overpaid" && cumulativeTotal <= sale.totalUgx) {
      setError("For overpayment the total paid must exceed the invoice. Use 'Fully Paid' instead.");
      return;
    }
    if (giveChange) {
      const changeError = validateChangeFields(tendered, changeGiven, balance);
      if (changeError) { setError(changeError); return; }
    }
    const netCash = Number(tendered) - Number(changeGiven);
    try {
      await updateMutation.mutateAsync({
        id: sale.id,
        paymentStatus: giveChange ? (netCash > balance ? "overpaid" : "paid") : status,
        amountPaidUgx: giveChange ? (sale.amountPaidUgx ?? 0) + netCash : status === "paid" ? sale.totalUgx : cumulativeTotal,
        ...(giveChange ? { cashTenderedUgx: Number(tendered), changeGivenUgx: Number(changeGiven) } : {}),
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update payment.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2 font-bold text-lg">
            <Banknote className="w-5 h-5 text-primary" />
            Record Payment
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <div className="bg-muted/40 rounded-xl p-3 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Buyer:</span><span className="font-semibold">{sale.buyerName}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Invoice total:</span><span className="font-semibold">{UGX(sale.totalUgx)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Already paid:</span><span className="font-semibold text-green-600">{UGX(sale.amountPaidUgx ?? 0)}</span></div>
            <div className="flex justify-between border-t border-border pt-1 mt-1"><span className="text-muted-foreground font-medium">Outstanding:</span><span className="font-bold text-red-600">{UGX(balance)}</span></div>
          </div>

          {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">{error}</div>}

          <div>
            <label className="block text-sm font-semibold mb-2">Payment type</label>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={() => setStatus("paid")}
                className={`py-2 rounded-xl text-xs font-semibold border transition-all ${status === "paid" ? "bg-green-600 text-white border-green-600" : "bg-background border-border hover:bg-muted"}`}>
                Fully Paid
              </button>
              <button type="button" onClick={() => { setStatus("partial"); setGiveChange(false); }}
                className={`py-2 rounded-xl text-xs font-semibold border transition-all ${status === "partial" ? "bg-amber-500 text-white border-amber-500" : "bg-background border-border hover:bg-muted"}`}>
                Partial
              </button>
              <button type="button" onClick={() => { setStatus("overpaid"); setGiveChange(false); }}
                className={`py-2 rounded-xl text-xs font-semibold border transition-all ${status === "overpaid" ? "bg-blue-600 text-white border-blue-600" : "bg-background border-border hover:bg-muted"}`}>
                Overpayment
              </button>
            </div>
          </div>

          {(status === "partial" || status === "overpaid") && (
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                {status === "overpaid" ? "Total amount received now (UGX)" : "Amount being paid now (UGX)"}
              </label>
              <input
                type="number"
                min={1}
                value={amountPaid || ""}
                onChange={e => setAmountPaid(Number(e.target.value))}
                placeholder={status === "overpaid" ? `More than ${Math.round(balance).toLocaleString()}` : `Up to ${Math.round(balance).toLocaleString()}`}
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {amountPaid > 0 && status === "partial" && (
                <div className="mt-2 text-sm text-amber-700 font-medium">
                  Remaining balance after payment: {UGX(newBalance)}
                </div>
              )}
              {amountPaid > 0 && status === "overpaid" && newCredit > 0 && (
                <div className="mt-2 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-sm text-blue-700 font-medium">
                  <Wallet className="w-3.5 h-3.5 inline mr-1" />
                  Advance balance: {UGX(newCredit)} — held for their next purchase
                </div>
              )}
            </div>
          )}

          {status === "paid" && (
            <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-700 font-medium">
              This will mark the sale as fully settled ({UGX(balance)} to collect).
            </div>
          )}
          {status === "paid" && balance > 0 && !sale.creditApplied && (
            <SaleChangeFields enabled={giveChange} onEnabledChange={setGiveChange}
              tendered={tendered} onTenderedChange={setTendered}
              changeGiven={changeGiven} onChangeGivenChange={setChangeGiven}
              amountToCollect={balance} />
          )}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted transition-colors">Cancel</button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="flex-1 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {updateMutation.isPending ? "Saving…" : "Record Payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Add Sale Modal ────────────────────────────────────────────────────────────
interface AddModalProps {
  onClose: () => void;
}
function AddSaleModal({ onClose }: AddModalProps) {
  const createMutation = useCreateBirdSale();
  const createCustomerMutation = useCreateCustomer();
  const updateCustomerMutation = useUpdateCustomer();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreateBirdSaleInput>({
    buyerName: "",
    date: today(),
    birdsSold: 0,
    pricePerBirdUgx: 0,
    discountUgx: 0,
    paymentStatus: "paid",
    amountPaidUgx: 0,
    notes: "",
  });
  const [error, setError] = useState("");

  // Customer search
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [creditApplied, setCreditApplied] = useState(false);
  const [giveChange, setGiveChange] = useState(false);
  const [tendered, setTendered] = useState("");
  const [changeGiven, setChangeGiven] = useState("");
  const [registering, setRegistering] = useState(false);
  const [registerPhone, setRegisterPhone] = useState("");
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const { data: suggestions = [] } = useSearchCustomers(debouncedQuery);
  const { data: customerBalance } = useGetCustomerBalance(selectedCustomer?.id ?? null);

  function set<K extends keyof CreateBirdSaleInput>(k: K, v: CreateBirdSaleInput[K]) {
    setForm(f => ({ ...f, [k]: v }));
  }

  function selectCustomer(c: Customer) {
    setSelectedCustomer(c);
    setGiveChange(false);
    setSearchQuery(c.name);
    set("buyerName", c.name);
    set("customerId", c.id);
    setShowSuggestions(false);
    setCreditApplied(false);
  }

  async function registerAndSelect() {
    const name = searchQuery.trim();
    if (!name || registering) return;
    setRegistering(true);
    setShowSuggestions(false);
    try {
      const newCustomer = await createCustomerMutation.mutateAsync({
        name,
        phone: registerPhone.trim() || undefined,
      });
      selectCustomer(newCustomer);
      setRegisterPhone("");
    } catch (err: any) {
      setError(err?.data?.error ?? err?.message ?? "Failed to register customer. Please try again.");
    } finally {
      setRegistering(false);
    }
  }

  const grossTotal = Math.round((form.birdsSold || 0) * (form.pricePerBirdUgx || 0));
  const total = Math.max(0, grossTotal - (form.discountUgx || 0));
  const balance = form.paymentStatus === "paid" ? 0
    : form.paymentStatus === "credit" ? total
    : Math.max(0, total - (form.amountPaidUgx || 0));

  const custCredit = customerBalance?.credit ?? 0;
  const custOutstanding = customerBalance?.outstanding ?? 0;
  const custNet = customerBalance?.netBalance ?? 0;
  const creditUsed = Math.min(Math.max(0, custNet), total);
  const expectedCashWithCredit = Math.max(0, total - creditUsed);
  const retainedWithChange = tendered !== "" && changeGiven !== "" ? Number(tendered) - Number(changeGiven) : null;
  const balanceAfterCreditPurchase = Math.max(0, custNet - creditUsed + Math.max(0, (retainedWithChange ?? expectedCashWithCredit) - expectedCashWithCredit));

  function applyCredit() {
    setGiveChange(false);
    const availableCredit = custNet;
    const netCash = Math.max(0, total - availableCredit);
    setCreditApplied(true);
    set("paymentStatus", "paid");
    set("amountPaidUgx", netCash);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.buyerName.trim()) { setError("Buyer name is required."); return; }
    if (!form.birdsSold || form.birdsSold <= 0) { setError("Enter number of birds sold."); return; }
    if (!form.pricePerBirdUgx || form.pricePerBirdUgx <= 0) { setError("Enter price per bird."); return; }
    if ((form.paymentStatus === "partial" || form.paymentStatus === "overpaid") && (!form.amountPaidUgx || form.amountPaidUgx <= 0) && !creditApplied) {
      setError("Enter the amount paid.");
      return;
    }
    if (form.paymentStatus === "partial" && (form.amountPaidUgx ?? 0) >= total && !creditApplied) {
      setError("Amount paid equals or exceeds total — select 'Fully Paid' or 'Overpayment'.");
      return;
    }
    if (form.paymentStatus === "overpaid" && (form.amountPaidUgx ?? 0) <= total) {
      setError("For overpayment the amount must exceed the invoice total.");
      return;
    }
    if (creditApplied && !giveChange && (form.amountPaidUgx ?? 0) !== expectedCashWithCredit) {
      setError(`With ${UGX(creditUsed)} credit applied, enter ${UGX(expectedCashWithCredit)} as cash received.`);
      return;
    }
    if (giveChange) {
      if (form.paymentStatus !== "paid") {
        setError("Give change requires a fully paid sale."); return;
      }
      const changeError = validateChangeFields(tendered, changeGiven, creditApplied ? expectedCashWithCredit : total);
      if (changeError) { setError(changeError); return; }
    }
    const netCash = Number(tendered) - Number(changeGiven);
    try {
      await createMutation.mutateAsync({
        ...form,
        ...(giveChange ? {
          paymentStatus: netCash > (creditApplied ? expectedCashWithCredit : total) ? "overpaid" : "paid",
          amountPaidUgx: netCash,
        } : {}),
        creditApplied: creditApplied || undefined,
        ...(giveChange ? { cashTenderedUgx: Number(tendered), changeGivenUgx: Number(changeGiven) } : {}),
        notes: form.notes || undefined,
      });
      if (selectedCustomer) {
        queryClient.removeQueries({ queryKey: ["/api/customers/balance", selectedCustomer.id] });
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save sale.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2 font-bold text-lg">
            <Drumstick className="w-5 h-5 text-primary" />
            Record Bird Sale
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">{error}</div>
          )}

          {/* ── Customer / Buyer Search ── */}
          <div ref={searchRef}>
            <label className="block text-sm font-semibold mb-1.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-primary" />
              Buyer Name *
              {selectedCustomer && (
                <span className="ml-auto text-xs font-normal text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                  Account #{selectedCustomer.id}
                </span>
              )}
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  set("buyerName", e.target.value);
                  if (selectedCustomer?.name !== e.target.value) {
                    setSelectedCustomer(null);
                    set("customerId", undefined);
                    setCreditApplied(false);
                  }
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                placeholder="Type to search or enter a new name…"
                className="w-full border border-border rounded-xl pl-9 pr-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                required
              />
              {showSuggestions && searchQuery.trim().length >= 1 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
                  {suggestions.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={() => selectCustomer(c)}
                      className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted flex items-center gap-2"
                    >
                      <User className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="font-medium">{c.name}</span>
                      {c.phone && <span className="text-muted-foreground text-xs ml-auto">{c.phone}</span>}
                    </button>
                  ))}
                  {!suggestions.some(c => c.name.toLowerCase() === searchQuery.trim().toLowerCase()) && (
                    <div className="border-t border-border px-3 py-2.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                        <UserPlus className="w-3.5 h-3.5 shrink-0" />
                        Register "<strong>{searchQuery.trim()}</strong>" as new customer
                      </div>
                      <input
                        type="tel"
                        value={registerPhone}
                        onChange={e => setRegisterPhone(e.target.value)}
                        placeholder="Phone number (optional)"
                        className="w-full border border-border rounded-lg px-2.5 py-1.5 text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary/30"
                      />
                      <button
                        type="button"
                        disabled={registering}
                        onMouseDown={registerAndSelect}
                        className="w-full py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-1 disabled:opacity-60"
                      >
                        <UserPlus className="w-3 h-3" />
                        {registering ? "Registering…" : "Register & Select"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Customer Balance Info */}
            {selectedCustomer && customerBalance && (
              <div className={`mt-2 rounded-xl px-3 py-2.5 text-sm border ${
                custNet > 0
                  ? "bg-blue-50 border-blue-200 text-blue-800"
                  : custNet < 0
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-green-50 border-green-200 text-green-800"
              }`}>
                {editingCustomer ? (
                  <div className="space-y-2">
                    <div className="font-semibold text-xs mb-1 flex items-center gap-1">
                      <Pencil className="w-3 h-3" /> Edit Customer Details
                    </div>
                    <input
                      type="text"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      placeholder="Customer name"
                      className="w-full border border-current/30 rounded-lg px-2.5 py-1.5 text-sm bg-white/60 focus:outline-none focus:ring-1 focus:ring-current/40"
                    />
                    <input
                      type="text"
                      value={editPhone}
                      onChange={e => setEditPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="w-full border border-current/30 rounded-lg px-2.5 py-1.5 text-sm bg-white/60 focus:outline-none focus:ring-1 focus:ring-current/40"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={editSaving || !editName.trim()}
                        onClick={async () => {
                          if (!selectedCustomer || !editName.trim()) return;
                          setEditSaving(true);
                          try {
                            const updated = await updateCustomerMutation.mutateAsync({
                              id: selectedCustomer.id,
                              name: editName.trim(),
                              phone: editPhone.trim() || undefined,
                            });
                            setSelectedCustomer(updated);
                            setSearchQuery(updated.name);
                            set("buyerName", updated.name);
                            setEditingCustomer(false);
                          } catch (err: any) {
                            setError(err?.data?.error ?? err?.message ?? "Failed to update customer");
                          } finally {
                            setEditSaving(false);
                          }
                        }}
                        className="flex-1 py-1.5 bg-current/20 rounded-lg text-xs font-semibold hover:bg-current/30 transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Check className="w-3 h-3" />
                        {editSaving ? "Saving…" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCustomer(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-current/10 hover:bg-current/20 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                <>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    {customerBalance.name}'s Account
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">
                      {custNet > 0 ? `${UGX(custNet)} available` : custNet < 0 ? `${UGX(-custNet)} owed` : "Settled ✓"}
                    </span>
                    <button
                      type="button"
                      title="Edit customer name"
                      onClick={() => {
                        setEditName(selectedCustomer.name);
                        setEditPhone(selectedCustomer.phone ?? "");
                        setEditingCustomer(true);
                      }}
                      className="p-1 rounded-md hover:bg-current/20 transition-colors opacity-60 hover:opacity-100"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                {custCredit > 0 && <div className="text-xs">Total advance paid: {UGX(custCredit)}</div>}
                {custNet > 0 && custNet < custCredit && <div className="text-xs text-blue-700 font-medium">Available credit: {UGX(custNet)}</div>}
                {custCredit > 0 && custNet <= 0 && <div className="text-xs text-muted-foreground">Credit fully used — no balance remaining</div>}
                {custOutstanding > 0 && <div className="text-xs">Outstanding from prev. sales: {UGX(custOutstanding)}</div>}
                {custNet > 0 && total > 0 && !creditApplied && (
                  <button
                    type="button"
                    onClick={applyCredit}
                    className="mt-2 w-full py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors flex items-center justify-center gap-1"
                  >
                    <Wallet className="w-3 h-3" />
                    Apply Credit — Net cash to collect: {UGX(Math.max(0, total - custNet))}
                  </button>
                )}
                {creditApplied && (
                  <div className="mt-1.5 text-xs font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Credit applied — {custNet >= total ? "no cash needed" : `collect ${UGX(Math.max(0, total - custNet))} in cash`}
                    <button type="button" onClick={() => { setCreditApplied(false); setGiveChange(false); set("amountPaidUgx", 0); set("paymentStatus", "paid"); }} className="ml-auto underline text-xs">undo</button>
                  </div>
                )}
                </>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">Sale Date *</label>
            <input
              type="date"
              value={form.date}
              onChange={e => set("date", e.target.value)}
              className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Birds Sold *</label>
              <input
                type="number"
                min={1}
                value={form.birdsSold || ""}
                onChange={e => set("birdsSold", Number(e.target.value))}
                placeholder="e.g. 50"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Price per Bird (UGX) *</label>
              <input
                type="number"
                min={1}
                value={form.pricePerBirdUgx || ""}
                onChange={e => set("pricePerBirdUgx", Number(e.target.value))}
                placeholder="e.g. 15000"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Discount (UGX)</label>
            <input
              type="number"
              min={0}
              value={form.discountUgx || ""}
              onChange={e => set("discountUgx", Number(e.target.value) || 0)}
              placeholder="0 — no discount"
              className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          {grossTotal > 0 && (
            <div className="bg-primary/10 border border-primary/20 rounded-xl px-4 py-3">
              {(form.discountUgx || 0) > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm text-primary/70">
                    <span>Subtotal</span><span>{UGX(grossTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-green-700 font-medium">
                    <span>Discount</span><span>− {UGX(form.discountUgx || 0)}</span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-primary border-t border-primary/20 pt-1.5">
                    <span className="text-sm">Net Total</span>
                    <span className="text-lg">{UGX(total)}</span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-primary">Invoice Total</span>
                  <span className="text-lg font-bold text-primary">{UGX(total)}</span>
                </div>
              )}
            </div>
          )}

          {/* Payment Section */}
          <div className="border border-border rounded-xl p-4 space-y-3">
              <label className="block text-sm font-semibold flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-primary" />
                Payment Method
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["paid", "partial", "credit", "overpaid"] as const).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      set("paymentStatus", s);
                      if (s !== "paid") setGiveChange(false);
                      if (s !== "paid") setCreditApplied(false);
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                      form.paymentStatus === s
                        ? s === "paid" ? "bg-green-600 text-white border-green-600"
                          : s === "partial" ? "bg-amber-500 text-white border-amber-500"
                          : s === "credit" ? "bg-red-600 text-white border-red-600"
                          : "bg-blue-600 text-white border-blue-600"
                        : "bg-background border-border hover:bg-muted"
                    }`}
                  >
                    {s === "paid" ? "Fully Paid" : s === "partial" ? "Partial" : s === "credit" ? "Credit" : "Overpayment"}
                  </button>
                ))}
              </div>
              {creditApplied && total > 0 && !giveChange && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-blue-700">
                    Cash Received After Credit (UGX)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={total}
                    value={form.amountPaidUgx ?? ""}
                    onChange={e => set("amountPaidUgx", Number(e.target.value))}
                    placeholder={Math.round(expectedCashWithCredit).toLocaleString()}
                    className="w-full border border-blue-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-300"
                  />
                  <div className="mt-1.5 text-xs text-blue-700">
                    Enter the cash actually received. Expected: {UGX(expectedCashWithCredit)}
                  </div>
                </div>
              )}
              {(form.paymentStatus === "partial" || form.paymentStatus === "overpaid") && total > 0 && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-muted-foreground">
                    {form.paymentStatus === "overpaid" ? "Total Amount Received (UGX)" : "Amount Paid Now (UGX)"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.amountPaidUgx || ""}
                    onChange={e => set("amountPaidUgx", Number(e.target.value))}
                    placeholder={form.paymentStatus === "overpaid" ? `More than ${Math.round(total).toLocaleString()}` : "Enter amount paid"}
                    className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  {(form.amountPaidUgx || 0) > 0 && form.paymentStatus === "partial" && (
                    <div className="mt-1.5 flex justify-between text-xs">
                      <span className="text-green-600 font-medium">Paid: {UGX(form.amountPaidUgx!)}</span>
                      <span className="text-amber-600 font-medium">Balance: {UGX(balance)}</span>
                    </div>
                  )}
                  {(form.amountPaidUgx || 0) > total && form.paymentStatus === "overpaid" && (
                    <div className="mt-1.5 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-xs text-blue-700 font-medium">
                      <Wallet className="w-3 h-3 inline mr-1" />
                      Advance balance: {UGX((form.amountPaidUgx ?? 0) - total)} — held for next purchase
                    </div>
                  )}
                </div>
              )}
              {form.paymentStatus === "credit" && total > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-700 font-medium">
                  Full amount of {UGX(total)} will be recorded as outstanding credit.
                </div>
              )}
              {form.paymentStatus === "paid" && total > 0 && !creditApplied && (
                <div className="bg-green-50 border border-green-200 rounded-xl px-3 py-2 text-xs text-green-700 font-medium">
                  Full amount of {UGX(total)} received in cash/mobile money.
                </div>
              )}
              {form.paymentStatus === "paid" && total > 0 && (
                <SaleChangeFields enabled={giveChange} onEnabledChange={setGiveChange}
                  tendered={tendered} onTenderedChange={setTendered}
                  changeGiven={changeGiven} onChangeGivenChange={setChangeGiven}
                  amountToCollect={creditApplied ? expectedCashWithCredit : total} />
              )}
          </div>
          {creditApplied && total > 0 && (
            <div className="border border-blue-200 bg-blue-50 rounded-xl p-4 text-sm text-blue-800 space-y-1">
              <div className="font-semibold flex items-center gap-1.5"><Wallet className="w-4 h-4" /> Credit Applied</div>
              <div>Invoice: {UGX(total)}</div>
              <div>Credit used: {UGX(creditUsed)}</div>
              <div className="font-bold">Cash {giveChange ? "retained" : "entered"}: {giveChange && retainedWithChange === null ? "—" : UGX(giveChange ? retainedWithChange! : form.amountPaidUgx ?? 0)}</div>
              <div className="text-xs">Required cash after credit: {UGX(expectedCashWithCredit)}</div>
              <div className={`pt-1 border-t border-blue-200 font-semibold ${balanceAfterCreditPurchase > 0 ? "text-blue-700" : "text-muted-foreground"}`}>
                Balance after purchase: {UGX(balanceAfterCreditPurchase)}
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold mb-1.5">Notes (optional)</label>
            <textarea
              value={form.notes || ""}
              onChange={e => set("notes", e.target.value)}
              placeholder="e.g. Collected from farm gate"
              rows={2}
              className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
            />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted transition-colors">
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="flex-1 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {createMutation.isPending ? "Saving…" : "Save & Generate Receipt"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Receipt Card ──────────────────────────────────────────────────────────────
interface SaleCardProps {
  sale: BirdSale;
  canDelete: boolean;
  canManage: boolean;
}
function SaleCard({ sale, canDelete, canManage }: SaleCardProps) {
  const deleteMutation = useDeleteBirdSale();
  const [confirming, setConfirming] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const { data: saleCustomer } = useGetCustomer(sale.customerId ?? null);
  const balance = getBalance(sale);
  const credit  = getCredit(sale);
  const isUnpaid = !["paid", "overpaid"].includes(sale.paymentStatus ?? "paid") && !sale.creditApplied;

  const cardBg = sale.creditApplied
    ? "border-teal-200 bg-teal-50/20"
    : sale.paymentStatus === "credit"
    ? "border-red-200 bg-red-50/30"
    : sale.paymentStatus === "partial"
    ? "border-amber-200 bg-amber-50/20"
    : sale.paymentStatus === "overpaid"
    ? "border-blue-200 bg-blue-50/20"
    : "border-border";

  return (
    <>
      <div className={`bg-card border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow ${cardBg}`}>
        <div className="flex items-center justify-between px-5 py-3.5 bg-primary/5 border-b border-border">
          <div className="flex items-center gap-2 flex-wrap">
            <Receipt className="w-4 h-4 text-primary flex-shrink-0" />
            <span className="text-sm font-bold text-primary tracking-wide">{sale.receiptNumber}</span>
            <PaymentBadge sale={sale} />
          </div>
          <div className="flex items-center gap-2">
            {isUnpaid && canManage && (
              <button
                onClick={() => setShowPayment(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <Banknote className="w-3.5 h-3.5" />
                Pay
              </button>
            )}
            <button
              onClick={() => printReceipt(sale)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              onClick={() => shareReceiptOnWhatsApp(sale, saleCustomer?.phone)}
              title="Share this receipt as a picture (WhatsApp etc.)"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#25D366] text-white rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </button>
            {canDelete && !confirming && (
              <button
                onClick={() => setConfirming(true)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-red-600 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            {confirming && (
              <div className="flex items-center gap-1">
                <span className="text-xs text-red-600 font-medium">Delete?</span>
                <button
                  onClick={() => { deleteMutation.mutate(sale.id); setConfirming(false); }}
                  className="px-2 py-1 bg-red-600 text-white rounded-lg text-xs font-bold"
                >Yes</button>
                <button onClick={() => setConfirming(false)} className="px-2 py-1 border border-border rounded-lg text-xs">No</button>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          <div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><User className="w-3 h-3" /> Buyer</div>
            {sale.customerId ? (
              <Link href={`/customers/${sale.customerId}`} className="text-sm font-semibold text-primary hover:underline">
                {sale.buyerName}
              </Link>
            ) : (
              <div className="text-sm font-semibold">{sale.buyerName}</div>
            )}
          </div>
          <div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Calendar className="w-3 h-3" /> Date</div>
            <div className="text-sm font-semibold">{formatDate(sale.date)}</div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Package className="w-3 h-3" /> Birds Sold</div>
            <div className="text-sm font-semibold">
              {sale.birdsSold.toLocaleString()} birds
              <span className="text-xs text-muted-foreground ml-1">@ {UGX(sale.pricePerBirdUgx)}/bird</span>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><TrendingUp className="w-3 h-3" /> Total</div>
            {(sale.discountUgx ?? 0) > 0 && (
              <div className="text-xs text-green-700 font-medium mb-0.5">Discount: − {UGX(sale.discountUgx)}</div>
            )}
            <div className="text-sm font-bold text-primary">{UGX(sale.totalUgx)}</div>
            {isUnpaid && (
              <div className="text-xs text-red-600 font-medium mt-0.5">Balance: {UGX(balance)}</div>
            )}
            {sale.paymentStatus === "overpaid" && credit > 0 && (
              <div className="text-xs text-blue-600 font-medium mt-0.5">Advance held: {UGX(credit)}</div>
            )}
          </div>
          {sale.notes && (
            <div className="col-span-2 sm:col-span-4 text-xs text-muted-foreground italic border-t border-border/50 pt-2 mt-1">
              {sale.notes}
            </div>
          )}
        </div>
      </div>
      {showPayment && <RecordPaymentModal sale={sale} onClose={() => setShowPayment(false)} />}
    </>
  );
}

// ── Debtors Board ─────────────────────────────────────────────────────────────
function DebtorsPanel({ sales, canManage }: { sales: BirdSale[]; canManage: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const debtors = sales.filter(s => (s.paymentStatus === "partial" || s.paymentStatus === "credit") && !s.creditApplied);
  const totalOutstanding = debtors.reduce((sum, s) => sum + getBalance(s), 0);
  const [payingId, setPayingId] = useState<number | null>(null);

  if (debtors.length === 0) return null;

  return (
    <div className="border-2 border-amber-300 bg-amber-50/40 rounded-2xl overflow-hidden">
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-amber-50/80 transition-colors"
      >
        <div className="flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
          <div className="text-left">
            <div className="font-bold text-amber-800">Outstanding Credit — {debtors.length} {debtors.length === 1 ? "debtor" : "debtors"}</div>
            <div className="text-sm text-amber-700">Total owed: <span className="font-bold">{UGX(totalOutstanding)}</span></div>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-4 h-4 text-amber-600" /> : <ChevronDown className="w-4 h-4 text-amber-600" />}
      </button>

      {expanded && (
        <div className="border-t border-amber-200">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-amber-100/60 text-amber-800 text-xs font-semibold">
                  <th className="px-4 py-2.5 text-left">Buyer</th>
                  <th className="px-4 py-2.5 text-left">Date</th>
                  <th className="px-4 py-2.5 text-left">Receipt</th>
                  <th className="px-4 py-2.5 text-right">Invoice</th>
                  <th className="px-4 py-2.5 text-right">Paid</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                  <th className="px-4 py-2.5 text-center">Status</th>
                  {canManage && <th className="px-4 py-2.5 text-center">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {debtors
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map(s => (
                    <tr key={s.id} className="hover:bg-amber-50/60">
                      <td className="px-4 py-3 font-semibold">{s.buyerName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(s.date)}</td>
                      <td className="px-4 py-3 text-xs font-mono text-primary">{s.receiptNumber}</td>
                      <td className="px-4 py-3 text-right">{UGX(s.totalUgx)}</td>
                      <td className="px-4 py-3 text-right text-green-700 font-medium">{UGX(s.amountPaidUgx ?? 0)}</td>
                      <td className="px-4 py-3 text-right font-bold text-red-700">{UGX(getBalance(s))}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.paymentStatus === "credit" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
                          {s.paymentStatus === "credit" ? "Unpaid" : "Partial"}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => setPayingId(s.id)}
                            className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
                          >
                            Record Pay
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {payingId !== null && (
        <RecordPaymentModal
          sale={sales.find(s => s.id === payingId)!}
          onClose={() => setPayingId(null)}
        />
      )}
    </div>
  );
}



// ── Sales per Kg (broiler-style weight-based sales) ────────────────────────────
interface BroilerSale {
  id: number;
  date: string;
  buyerName: string | null;
  birdsQty: number;
  avgWeightKg: number;
  pricePerKgUgx: number;
  totalRevenueUgx: number;
  notes: string | null;
}

function SalesPerKgTab({ showAdd, onClose }: { showAdd: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const isUser = user?.role === "user";
  const canDelete = user?.role === "admin" || user?.role === "manager" || user?.role === "superadmin";
  const createCustomerMutation = useCreateCustomer();

  const [sales, setSales] = useState<BroilerSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [saleQty, setSaleQty] = useState("");
  const [saleWeightKg, setSaleWeightKg] = useState("");
  const [salePricePerKg, setSalePricePerKg] = useState("");
  const [saleNotes, setSaleNotes] = useState("");
  const [saleBuyerName, setSaleBuyerName] = useState("");
  const [saleSaving, setSaleSaving] = useState(false);
  const [saleSaved, setSaleSaved] = useState(false);
  const [saleError, setSaleError] = useState("");
  const [deletingSaleId, setDeletingSaleId] = useState<number | null>(null);

  // Customer search / register (same pattern as Sales per Bird)
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [registering, setRegistering] = useState(false);
  const [registerPhone, setRegisterPhone] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const { data: suggestions = [] } = useSearchCustomers(debouncedQuery);

  function selectCustomer(c: Customer) {
    setSelectedCustomer(c);
    setSearchQuery(c.name);
    setSaleBuyerName(c.name);
    setShowSuggestions(false);
  }

  async function registerAndSelect() {
    const name = searchQuery.trim();
    if (!name || registering) return;
    setRegistering(true);
    setShowSuggestions(false);
    try {
      const newCustomer = await createCustomerMutation.mutateAsync({
        name,
        phone: registerPhone.trim() || undefined,
      });
      selectCustomer(newCustomer);
      setRegisterPhone("");
    } catch (err: any) {
      setSaleError(err?.data?.error ?? err?.message ?? "Failed to register customer. Please try again.");
    } finally {
      setRegistering(false);
    }
  }

  const loadSales = useCallback(async () => {
    try {
      const all = await customFetch<BroilerSale[]>("/api/broiler-sales");
      setSales(all);
    } catch {
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleSubmitSale = async () => {
    setSaleError("");
    const birdsQty = Number(saleQty);
    const avgWeightKg = Number(saleWeightKg);
    const pricePerKgUgx = Number(salePricePerKg);
    const buyer = (saleBuyerName || searchQuery).trim();

    if (!buyer) {
      setSaleError("Enter the buyer / customer name.");
      return;
    }
    if (birdsQty <= 0 || avgWeightKg <= 0 || pricePerKgUgx <= 0) {
      setSaleError("Enter birds sold, avg weight (kg/bird), and price per kg — all must be positive.");
      return;
    }
    setSaleSaving(true);
    try {
      await customFetch("/api/broiler-sales", {
        method: "POST",
        body: JSON.stringify({
          date,
          birdsQty,
          avgWeightKg,
          pricePerKgUgx,
          notes: saleNotes || undefined,
          buyerName: buyer,
        }),
      });
      setSaleQty("");
      setSaleWeightKg("");
      setSalePricePerKg("");
      setSaleNotes("");
      setSaleBuyerName("");
      setSearchQuery("");
      setSelectedCustomer(null);
      setRegisterPhone("");
      setSaleSaved(true);
      setTimeout(() => {
        setSaleSaved(false);
        onClose();
      }, 1200);
      await loadSales();
    } catch {
      setSaleError("Failed to save sale. Please try again.");
    } finally {
      setSaleSaving(false);
    }
  };

  const handleDeleteSale = async (id: number) => {
    setDeletingSaleId(id);
    try {
      await customFetch(`/api/broiler-sales/${id}`, { method: "DELETE" });
      await loadSales();
    } finally {
      setDeletingSaleId(null);
    }
  };

  const q = Number(saleQty);
  const w = Number(saleWeightKg);
  const p = Number(salePricePerKg);
  const previewRev = q > 0 && w > 0 && p > 0 ? Math.round(q * w * p) : null;
  const totalRevenue = sales.reduce((s, r) => s + r.totalRevenueUgx, 0);
  const totalBirds = sales.reduce((s, r) => s + r.birdsQty, 0);
  const totalKg = sales.reduce((s, r) => s + r.birdsQty * r.avgWeightKg, 0);

  const sorted = [...sales].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  return (
    <div className="space-y-6">
      {/* Summary cards — match Sales per Bird layout */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-muted-foreground mb-1">Invoice Total</div>
          <div className="text-lg font-bold text-primary">{UGX(totalRevenue)}</div>
        </div>
        <div className="bg-card border border-green-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-muted-foreground mb-1">Cash Collected</div>
          <div className="text-lg font-bold text-green-700">{UGX(totalRevenue)}</div>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-green-700 mb-1">Outstanding</div>
          <div className="text-lg font-bold text-green-700">None</div>
        </div>
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-muted-foreground mb-1">Birds Sold</div>
          <div className="text-lg font-bold">{totalBirds.toLocaleString()}</div>
          {totalKg > 0 && (
            <div className="text-xs text-muted-foreground mt-0.5">{totalKg.toFixed(1)} kg total</div>
          )}
        </div>
      </div>

      {/* Record Sale modal — same appearance as Sales per Bird */}
      {showAdd && !isUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-600" />
                <h2 className="font-display font-bold text-lg text-foreground">Record Sale (per kg)</h2>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {saleError && (
                <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{saleError}</div>
              )}

              {/* Buyer Name FIRST — search existing or register new */}
              <div ref={searchRef}>
                <label className="block text-sm font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-primary" />
                  Buyer Name *
                  {selectedCustomer && (
                    <span className="ml-auto text-xs font-normal text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                      Account #{selectedCustomer.id}
                    </span>
                  )}
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => {
                      setSearchQuery(e.target.value);
                      setSaleBuyerName(e.target.value);
                      if (selectedCustomer?.name !== e.target.value) {
                        setSelectedCustomer(null);
                      }
                      setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    placeholder="Type to search or enter a new name…"
                    className="w-full border border-border rounded-xl pl-9 pr-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  {showSuggestions && searchQuery.trim().length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
                      {suggestions.length > 0 ? (
                        <ul className="max-h-48 overflow-y-auto">
                          {suggestions.map(c => (
                            <li key={c.id}>
                              <button
                                type="button"
                                onMouseDown={() => selectCustomer(c)}
                                className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted/60 flex items-center justify-between gap-2"
                              >
                                <span className="font-medium truncate">{c.name}</span>
                                {c.phone && (
                                  <span className="text-xs text-muted-foreground flex-shrink-0">{c.phone}</span>
                                )}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="p-3 space-y-2">
                          <div className="text-xs text-muted-foreground">
                            No match — register <strong>{searchQuery.trim()}</strong> as new customer
                          </div>
                          <input
                            type="tel"
                            value={registerPhone}
                            onChange={e => setRegisterPhone(e.target.value)}
                            placeholder="Phone number (optional)"
                            className="w-full border border-border rounded-lg px-2.5 py-1.5 text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary/30"
                          />
                          <button
                            type="button"
                            disabled={registering}
                            onMouseDown={registerAndSelect}
                            className="w-full py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-1 disabled:opacity-60"
                          >
                            <UserPlus className="w-3 h-3" />
                            {registering ? "Registering…" : "Register & Select"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Date *</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Birds Sold *</label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 500"
                  value={saleQty}
                  onChange={(e) => setSaleQty(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Avg Live Weight (kg/bird) *</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  placeholder="e.g. 2.10"
                  value={saleWeightKg}
                  onChange={(e) => setSaleWeightKg(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Price per kg (UGX) *</label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 7000"
                  value={salePricePerKg}
                  onChange={(e) => setSalePricePerKg(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Notes (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Sold to local market"
                  value={saleNotes}
                  onChange={(e) => setSaleNotes(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none bg-background text-sm"
                />
              </div>

              {previewRev != null && (
                <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-sm text-emerald-700 font-medium">
                    Revenue for this sale ({q} × {w} kg × {UGX(p)}/kg)
                  </span>
                  <span className="font-display font-bold text-emerald-700 text-lg">{UGX(previewRev)}</span>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitSale}
                  disabled={saleSaving}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-sm ${
                    saleSaved ? "bg-emerald-500 text-white" : "bg-[#08544a] hover:bg-[#0a6357] text-white"
                  } disabled:opacity-50`}
                >
                  <Plus className="w-4 h-4" />
                  {saleSaving ? "Saving…" : saleSaved ? "Saved!" : "Record Sale"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sales list */}
      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="font-semibold text-foreground">Sales recorded (per kg)</h3>
        </div>
        {loading ? (
          <div className="p-8 text-center text-muted-foreground text-sm">Loading…</div>
        ) : sorted.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">
            <Scale className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium">No per-kg sales recorded yet</p>
            <p className="text-sm mt-1">Record live-bird sales by weight here.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {sorted.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-5 py-3.5 hover:bg-muted/30 transition-colors">
                <div className="text-sm min-w-0">
                  <div className="font-semibold text-foreground">
                    {s.buyerName ? s.buyerName : "—"} · {s.birdsQty.toLocaleString()} birds · {s.avgWeightKg.toFixed(2)} kg/bird
                  </div>
                  <div className="text-muted-foreground text-xs mt-0.5">
                    {formatDate(s.date)} · {UGX(s.pricePerKgUgx)}/kg
                    {s.notes && <span className="italic"> — {s.notes}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0 ml-3">
                  <span className="font-bold text-emerald-700 text-sm">{UGX(s.totalRevenueUgx)}</span>
                  {canDelete && (
                    <button
                      onClick={() => handleDeleteSale(s.id)}
                      disabled={deletingSaleId === s.id}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-red-50 transition-colors disabled:opacity-40"
                      title="Delete sale"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


// ── Main Page ──────────────────────────────────────────────────────────────────
export default function BirdSalesPage() {
  const { data: sales = [], isLoading } = useGetBirdSales();
  const { user } = useAuth();
  const [showAdd, setShowAdd] = useState(false);
  const [showAddKg, setShowAddKg] = useState(false);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "paid" | "partial" | "credit" | "overpaid">("all");
  const [expandedCustomers, setExpandedCustomers] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"per-bird" | "per-kg">("per-bird");

  const isUser = user?.role === "user";
  if (isUser) return <Redirect to="/" />;

  const canDelete = user?.role === "admin" || user?.role === "manager" || user?.role === "superadmin";
  const canManage = !isUser;

  const filtered = sales.filter(s => {
    const matchSearch = s.buyerName.toLowerCase().includes(search.toLowerCase()) ||
      s.receiptNumber.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === "all" || (s.paymentStatus ?? "paid") === filterStatus;
    return matchSearch && matchStatus;
  });

  const totalRevenue    = sales.reduce((sum, s) => sum + s.totalUgx, 0);
  // Bird Sales cash collected must only reflect bird-sale payments.
  // Farm-wide refunds (for example, an egg-sale refund) do not belong here.
  const totalCollected  = sales.reduce((sum, s) => sum + (s.amountPaidUgx ?? 0), 0);
  const totalOutstanding = sales.filter(s => (s.paymentStatus === "partial" || s.paymentStatus === "credit") && !s.creditApplied)
                                .reduce((sum, s) => sum + getBalance(s), 0);
  const totalCreditOnAcct = sales.filter(s => s.paymentStatus === "overpaid")
                                 .reduce((sum, s) => sum + getCredit(s), 0);
  const totalBirds  = sales.reduce((sum, s) => sum + s.birdsSold, 0);
  const debtorCount = sales.filter(s => (s.paymentStatus === "partial" || s.paymentStatus === "credit") && !s.creditApplied).length;

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Drumstick className="w-6 h-6 text-primary" />
              Bird Sales
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">Sell by bird or by weight — track buyers, payments, and revenue</p>
          </div>
          {!isUser && (
            <button
              onClick={() => activeTab === "per-bird" ? setShowAdd(true) : setShowAddKg(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#08544a] hover:bg-[#0a6357] text-white rounded-xl font-semibold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              Record Sale
            </button>
          )}
        </div>

        {/* Tabs: Sales per Bird | Sales per Kg */}
        <div className="flex gap-1 p-1 bg-muted/60 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab("per-bird")}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === "per-bird"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sales per Bird
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("per-kg")}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === "per-kg"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sales per Kg
          </button>
        </div>

        {activeTab === "per-kg" ? (
          <SalesPerKgTab showAdd={showAddKg} onClose={() => setShowAddKg(false)} />
        ) : (
        <>
        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
            <div className="text-xs text-muted-foreground mb-1">Invoice Total</div>
            <div className="text-lg font-bold text-primary">{UGX(totalRevenue)}</div>
          </div>
          <div className="bg-card border border-green-200 rounded-2xl p-4 shadow-sm">
            <div className="text-xs text-muted-foreground mb-1">Cash Collected</div>
            <div className="text-lg font-bold text-green-700">{UGX(totalCollected)}</div>
          </div>
          {totalOutstanding > 0 ? (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 shadow-sm">
              <div className="text-xs text-amber-700 mb-1 font-medium">Outstanding</div>
              <div className="text-lg font-bold text-red-700">{UGX(totalOutstanding)}</div>
              <div className="text-xs text-amber-600 mt-0.5">{debtorCount} {debtorCount === 1 ? "debtor" : "debtors"}</div>
            </div>
          ) : (
            <div className="bg-green-50 border border-green-200 rounded-2xl p-4 shadow-sm">
              <div className="text-xs text-green-700 mb-1">Outstanding</div>
              <div className="text-lg font-bold text-green-700">None</div>
            </div>
          )}
          {totalCreditOnAcct > 0 ? (
            <div className="bg-blue-50 border border-blue-300 rounded-2xl p-4 shadow-sm">
              <div className="text-xs text-blue-700 mb-1 font-medium">Credit on Account</div>
              <div className="text-lg font-bold text-blue-700">{UGX(totalCreditOnAcct)}</div>
              <div className="text-xs text-blue-600 mt-0.5">advance payments held</div>
            </div>
          ) : (
            <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
              <div className="text-xs text-muted-foreground mb-1">Birds Sold</div>
              <div className="text-lg font-bold">{totalBirds.toLocaleString()}</div>
            </div>
          )}
        </div>

        {/* Debtors board */}
        {sales.length > 0 && <DebtorsPanel sales={sales} canManage={canManage} />}

        {/* Filters */}
        {sales.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by buyer name or receipt…"
              className="flex-1 border border-border rounded-xl px-4 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="flex flex-wrap gap-2">
              {(["all", "paid", "partial", "credit", "overpaid"] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setFilterStatus(s)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    filterStatus === s
                      ? s === "overpaid" ? "bg-blue-600 text-white border-blue-600"
                        : "bg-primary text-primary-foreground border-primary"
                      : "bg-background border-border hover:bg-muted"
                  }`}
                >
                  {s === "all" ? "All" : s === "paid" ? "Paid" : s === "partial" ? "Partial" : s === "credit" ? "Credit" : "Overpaid"}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Sales list */}
        {isLoading ? (
          <div className="text-center py-16 text-muted-foreground">Loading sales…</div>
        ) : filtered.length === 0 && sales.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Drumstick className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p className="font-medium">No bird sales recorded yet</p>
            {!isUser && (
              <button
                onClick={() => setShowAdd(true)}
                className="mt-4 px-5 py-2 bg-[#08544a] hover:bg-[#0a6357] text-white rounded-xl text-sm font-semibold"
              >
                Record First Sale
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-10 text-muted-foreground">No sales match your filter.</div>
        ) : (
          <div className="flex flex-col gap-4">
            {(() => {
              const byCustomer: Record<string, typeof filtered> = {};
              for (const s of filtered) {
                const name = s.buyerName || "Unknown";
                if (!byCustomer[name]) byCustomer[name] = [];
                byCustomer[name].push(s);
              }
              const customerNames = Object.keys(byCustomer).sort((a, b) => {
                const latestA = [...byCustomer[a]].sort((x, y) => y.date.localeCompare(x.date))[0]?.date ?? "";
                const latestB = [...byCustomer[b]].sort((x, y) => y.date.localeCompare(x.date))[0]?.date ?? "";
                return latestB.localeCompare(latestA);
              });
              return customerNames.map(name => {
                const group = byCustomer[name];
                const isCollapsed = !expandedCustomers.has(name);
                const groupTotal = group.reduce((sum, s) => sum + s.totalUgx, 0);
                const groupOutstanding = group
                  .filter(s => s.paymentStatus === "partial" || s.paymentStatus === "credit")
                  .reduce((sum, s) => sum + getBalance(s), 0);
                const groupCustomerId = group[0]?.customerId;
                return (
                  <div key={name}>
                    <button
                      onClick={() => setExpandedCustomers(prev => {
                        const next = new Set(prev);
                        if (next.has(name)) next.delete(name); else next.add(name);
                        return next;
                      })}
                      className="w-full flex items-center justify-between px-4 py-3 bg-primary/5 hover:bg-primary/10 rounded-2xl border border-primary/20 transition-colors mb-2"
                    >
                      <div className="flex items-center gap-3 flex-wrap">
                        <User className="w-4 h-4 text-primary flex-shrink-0" />
                        {groupCustomerId ? (
                          <Link
                            href={`/customers/${groupCustomerId}`}
                            onClick={e => e.stopPropagation()}
                            className="font-bold text-sm text-primary hover:underline"
                          >{name}</Link>
                        ) : (
                          <span className="font-bold text-sm">{name}</span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {group.length} {group.length === 1 ? "receipt" : "receipts"} · {UGX(groupTotal)}
                        </span>
                        {groupOutstanding > 0 && (
                          <span className="text-xs bg-red-100 text-red-700 font-semibold px-2 py-0.5 rounded-full">
                            Owes {UGX(groupOutstanding)}
                          </span>
                        )}
                      </div>
                      {isCollapsed
                        ? <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        : <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                    </button>
                    {!isCollapsed && (
                      <div className="flex flex-col gap-3 pl-2">
                        {group.map(sale => (
                          <SaleCard key={sale.id} sale={sale} canDelete={canDelete} canManage={canManage} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        )}
        </>
        )}

      {showAdd && <AddSaleModal onClose={() => setShowAdd(false)} />}
      </div>
    </Layout>
  );
}
