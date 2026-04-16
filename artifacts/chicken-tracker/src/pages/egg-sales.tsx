import { useState, useRef } from "react";
import { Layout } from "@/components/layout";
import {
  useGetEggSales,
  useCreateEggSale,
  useDeleteEggSale,
  type EggSale,
  type CreateEggSaleInput,
} from "@workspace/api-client-react";
import {
  ShoppingCart,
  Plus,
  Printer,
  Trash2,
  X,
  Receipt,
  User,
  Calendar,
  Package,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
const today = () => new Date().toISOString().split("T")[0];

function formatDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-UG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// ── Print receipt ──────────────────────────────────────────────────────────────
function printReceipt(sale: EggSale) {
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
    .title { font-size: 16px; font-weight: bold; margin-bottom: 2px; }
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
    <div class="farm-logo">STEPHENS POULTRY FARM</div>
    <div class="subtitle">Egg Sales Receipt</div>
    <div class="receipt-num">${sale.receiptNumber}</div>
  </div>
  <div class="divider"></div>
  <div class="row"><span class="label">Date:</span><span class="value">${formatDate(sale.date)}</span></div>
  <div class="row"><span class="label">Buyer:</span><span class="value">${sale.buyerName}</span></div>
  <div class="divider"></div>
  <div class="row"><span class="label">Trays sold:</span><span class="value">${sale.traysSold ?? Math.ceil(sale.eggsSold / 30)}</span></div>
  <div class="row"><span class="label">Eggs (total):</span><span class="value">${sale.eggsSold.toLocaleString()}</span></div>
  <div class="row"><span class="label">Price / tray:</span><span class="value">${UGX(sale.pricePerTrayUgx)}</span></div>
  <div class="divider"></div>
  <div class="row total-row"><span>TOTAL</span><span>${UGX(sale.totalUgx)}</span></div>
  ${sale.notes ? `<div class="divider"></div><div class="row"><span class="label">Notes:</span><span>${sale.notes}</span></div>` : ""}
  <div class="divider"></div>
  <div class="footer">Thank you for your business!<br/>Stephens Poultry Farm · Uganda</div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=400,height=600");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.onload = () => { win.print(); win.onafterprint = () => win.close(); };
}

// ── Add Sale Modal ────────────────────────────────────────────────────────────
interface AddModalProps {
  onClose: () => void;
}
function AddSaleModal({ onClose }: AddModalProps) {
  const createMutation = useCreateEggSale();
  const [form, setForm] = useState<CreateEggSaleInput>({
    buyerName: "",
    date: today(),
    eggsSold: 0,
    traysSold: undefined,
    pricePerTrayUgx: 0,
    notes: "",
  });
  const [error, setError] = useState("");
  const [autoTrays, setAutoTrays] = useState(true);

  function set<K extends keyof CreateEggSaleInput>(k: K, v: CreateEggSaleInput[K]) {
    setForm(f => ({ ...f, [k]: v }));
  }

  const derivedTrays = autoTrays ? Math.ceil((form.eggsSold || 0) / 30) : form.traysSold ?? 0;
  const total = Math.round(derivedTrays * (form.pricePerTrayUgx || 0));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.buyerName.trim()) { setError("Buyer name is required."); return; }
    if (!form.eggsSold || form.eggsSold <= 0) { setError("Enter number of eggs sold."); return; }
    if (!form.pricePerTrayUgx || form.pricePerTrayUgx <= 0) { setError("Enter price per tray."); return; }
    try {
      await createMutation.mutateAsync({
        ...form,
        traysSold: derivedTrays,
        notes: form.notes || undefined,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save sale.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2 font-bold text-lg">
            <ShoppingCart className="w-5 h-5 text-primary" />
            Record Egg Sale
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">{error}</div>
          )}
          <div>
            <label className="block text-sm font-semibold mb-1.5">Buyer Name *</label>
            <input
              type="text"
              value={form.buyerName}
              onChange={e => set("buyerName", e.target.value)}
              placeholder="e.g. John Ssemakula"
              className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Purchase Date *</label>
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
              <label className="block text-sm font-semibold mb-1.5">Eggs Sold *</label>
              <input
                type="number"
                min={1}
                value={form.eggsSold || ""}
                onChange={e => set("eggsSold", Number(e.target.value))}
                placeholder="e.g. 900"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                Trays
                <button type="button" onClick={() => setAutoTrays(a => !a)} className="ml-2 text-xs text-primary underline">{autoTrays ? "(auto)" : "(manual)"}</button>
              </label>
              {autoTrays ? (
                <div className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-muted text-muted-foreground">
                  {derivedTrays} trays
                </div>
              ) : (
                <input
                  type="number"
                  min={1}
                  value={form.traysSold || ""}
                  onChange={e => set("traysSold", Number(e.target.value))}
                  placeholder="trays"
                  className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              )}
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Price per Tray (UGX) *</label>
            <input
              type="number"
              min={1}
              value={form.pricePerTrayUgx || ""}
              onChange={e => set("pricePerTrayUgx", Number(e.target.value))}
              placeholder="e.g. 13000"
              className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
              required
            />
          </div>
          {total > 0 && (
            <div className="bg-primary/10 border border-primary/20 rounded-xl px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-primary">Total Amount</span>
              <span className="text-lg font-bold text-primary">{UGX(total)}</span>
            </div>
          )}
          <div>
            <label className="block text-sm font-semibold mb-1.5">Notes (optional)</label>
            <textarea
              value={form.notes || ""}
              onChange={e => set("notes", e.target.value)}
              placeholder="e.g. Paid cash"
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
  sale: EggSale;
  canDelete: boolean;
}
function SaleCard({ sale, canDelete }: SaleCardProps) {
  const deleteMutation = useDeleteEggSale();
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-primary/5 border-b border-border">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-primary flex-shrink-0" />
          <span className="text-sm font-bold text-primary tracking-wide">{sale.receiptNumber}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => printReceipt(sale)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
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

      {/* Body */}
      <div className="px-5 py-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5">
            <User className="w-3 h-3" /> Buyer
          </div>
          <div className="text-sm font-semibold">{sale.buyerName}</div>
        </div>
        <div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5">
            <Calendar className="w-3 h-3" /> Date
          </div>
          <div className="text-sm font-semibold">{formatDate(sale.date)}</div>
        </div>
        <div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5">
            <Package className="w-3 h-3" /> Quantity
          </div>
          <div className="text-sm font-semibold">
            {sale.traysSold ?? Math.ceil(sale.eggsSold / 30)} trays
            <span className="text-xs text-muted-foreground ml-1">({sale.eggsSold.toLocaleString()} eggs)</span>
          </div>
        </div>
        <div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5">
            <TrendingUp className="w-3 h-3" /> Total
          </div>
          <div className="text-sm font-bold text-primary">{UGX(sale.totalUgx)}</div>
        </div>
        {sale.notes && (
          <div className="col-span-2 sm:col-span-4 text-xs text-muted-foreground italic border-t border-border/50 pt-2 mt-1">
            {sale.notes}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────
export default function EggSalesPage() {
  const { data: sales = [], isLoading } = useGetEggSales();
  const { user } = useAuth();
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState("");

  const isUser = user?.role === "user";
  const canDelete = user?.role === "admin" || user?.role === "manager" || user?.role === "superadmin";

  const filtered = sales.filter(s =>
    s.buyerName.toLowerCase().includes(search.toLowerCase()) ||
    s.receiptNumber.toLowerCase().includes(search.toLowerCase())
  );

  const totalRevenue = filtered.reduce((sum, s) => sum + s.totalUgx, 0);
  const totalTrays = filtered.reduce((sum, s) => sum + (s.traysSold ?? Math.ceil(s.eggsSold / 30)), 0);
  const totalEggs = filtered.reduce((sum, s) => sum + s.eggsSold, 0);

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ShoppingCart className="w-6 h-6 text-primary" />
              Egg Sales
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">Track buyers, generate and print receipts</p>
          </div>
          {!isUser && (
            <button
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              Record Sale
            </button>
          )}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
            <div className="text-xs text-muted-foreground mb-1">Total Revenue</div>
            <div className="text-lg font-bold text-primary">{UGX(totalRevenue)}</div>
          </div>
          <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
            <div className="text-xs text-muted-foreground mb-1">Trays Sold</div>
            <div className="text-lg font-bold">{totalTrays.toLocaleString()}</div>
          </div>
          <div className="bg-card border border-border rounded-2xl p-4 shadow-sm">
            <div className="text-xs text-muted-foreground mb-1">Eggs Sold</div>
            <div className="text-lg font-bold">{totalEggs.toLocaleString()}</div>
          </div>
        </div>

        {/* Search */}
        {sales.length > 0 && (
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by buyer name or receipt number…"
            className="w-full border border-border rounded-xl px-4 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        )}

        {/* Sales list */}
        {isLoading ? (
          <div className="text-center py-16 text-muted-foreground">Loading sales…</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <ShoppingCart className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p className="font-medium">No egg sales recorded yet</p>
            {!isUser && (
              <button
                onClick={() => setShowAdd(true)}
                className="mt-4 px-5 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold"
              >
                Record First Sale
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filtered.map(sale => (
              <SaleCard key={sale.id} sale={sale} canDelete={canDelete} />
            ))}
          </div>
        )}
      </div>

      {showAdd && <AddSaleModal onClose={() => setShowAdd(false)} />}
    </Layout>
  );
}
