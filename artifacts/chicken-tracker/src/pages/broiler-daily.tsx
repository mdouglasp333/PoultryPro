import { ListBox, ScrollX } from "@/components/list-box";
import { useState, useEffect, useCallback, useMemo } from "react";
import { Layout } from "@/components/layout";
import { useFlock } from "@/lib/flock-context";
import { useAuth } from "@/lib/auth";
import { customFetch } from "@workspace/api-client-react";
import { Scale, Drumstick, Save, ChevronLeft, ChevronRight, ArrowRight, Layers, ShoppingCart, Plus, Trash2 } from "lucide-react";

import { Link } from "wouter";
import type { BroilerDailyRecord } from "@workspace/api-zod";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
const G = (v: number) => `${Math.round(v)} g`;

function dayOfCycle(startDate: string, date: string) {
  const start = new Date(startDate);
  const d = new Date(date);
  return Math.floor((d.getTime() - start.getTime()) / 86400000) + 1;
}

function broilerPhase(day: number) {
  if (day <= 14) return { label: "Starter", color: "#f59e0b" };
  if (day <= 28) return { label: "Grower", color: "#10b981" };
  return { label: "Finisher", color: "#ef4444" };
}

export default function BroilerDailyPage() {
  const { activeFlock } = useFlock();
  const { user } = useAuth();
  const isUser = user?.role === "user";

  const [records, setRecords] = useState<BroilerDailyRecord[]>([]);
  // Use EAT (UTC+3) for today's date so the date picker aligns with the local calendar
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0]
  );

  // Auto-advance to the next day at EAT midnight
  useEffect(() => {
    const getTodayEAT = () =>
      new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
    const msUntilMidnightEAT = () => {
      const nowUtcMs = Date.now();
      const eatNow = new Date(nowUtcMs + 3 * 60 * 60 * 1000);
      return (
        Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate() + 1)
        - 3 * 60 * 60 * 1000
        - nowUtcMs
      );
    };
    let timer: ReturnType<typeof setTimeout>;
    const scheduleAdvance = (currentToday: string) => {
      timer = setTimeout(() => {
        const newToday = getTodayEAT();
        setSelectedDate(prev => (prev === currentToday ? newToday : prev));
        scheduleAdvance(newToday);
      }, msUntilMidnightEAT());
    };
    scheduleAdvance(getTodayEAT());
    return () => clearTimeout(timer);
  }, []);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [birdsAlive, setBirdsAlive] = useState("");
  const [deadToday, setDeadToday] = useState("");
  const [feedKg, setFeedKg] = useState("");
  const [avgWeightG, setAvgWeightG] = useState("");
  const [notes, setNotes] = useState("");

  // Bird sale state
  interface BroilerSale { id: number; date: string; birdsQty: number; avgWeightKg: number; pricePerKgUgx: number; totalRevenueUgx: number; notes: string; }
  const [daySales, setDaySales] = useState<BroilerSale[]>([]);
  const [saleQty, setSaleQty] = useState("");
  const [saleWeightKg, setSaleWeightKg] = useState("");
  const [salePricePerKg, setSalePricePerKg] = useState("");
  const [saleNotes, setSaleNotes] = useState("");
  const [saleSaving, setSaleSaving] = useState(false);
  const [saleSaved, setSaleSaved] = useState(false);
  const [saleError, setSaleError] = useState("");
  const [deletingSaleId, setDeletingSaleId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!activeFlock) return;
    try {
      const data = await customFetch<BroilerDailyRecord[]>("/api/broiler-records");
      setRecords(data);
    } catch {}
  }, [activeFlock]);

  useEffect(() => { load(); }, [load]);

  // Load sales for current flock (all, filtered by date in UI)
  const loadSales = useCallback(async () => {
    if (!activeFlock) return;
    try {
      const all = await customFetch<BroilerSale[]>("/api/broiler-sales");
      setDaySales(all);
    } catch {}
  }, [activeFlock]);

  useEffect(() => { loadSales(); }, [loadSales]);

  const handleSubmitSale = async () => {
    setSaleError("");
    const birdsQty = Number(saleQty);
    const avgWeightKg = Number(saleWeightKg);
    const pricePerKgUgx = Number(salePricePerKg);

    // Nothing entered — treat as no-op so daily records can be saved independently
    const nothingEntered =
      !saleQty.trim() && !saleWeightKg.trim() && !salePricePerKg.trim() && !saleNotes.trim();
    if (nothingEntered) {
      return;
    }

    // Partial entry — guide the user; leaving all sale fields empty is allowed
    if (birdsQty <= 0 || avgWeightKg <= 0 || pricePerKgUgx <= 0) {
      setSaleError(
        "To record a sale, enter birds sold, avg weight, and price (all positive). Leave all sale fields empty if you are only saving the daily record."
      );
      return;
    }
    setSaleSaving(true);
    try {
      await customFetch("/api/broiler-sales", {
        method: "POST",
        body: JSON.stringify({ date: selectedDate, birdsQty, avgWeightKg, pricePerKgUgx, notes: saleNotes }),
      });
      setSaleQty(""); setSaleWeightKg(""); setSalePricePerKg(""); setSaleNotes("");
      setSaleSaved(true);
      setTimeout(() => setSaleSaved(false), 2000);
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
    } catch {}
    finally { setDeletingSaleId(null); }
  };

  const currentRecord = useMemo(
    () => records.find(r => r.date === selectedDate),
    [records, selectedDate]
  );

  // Must be declared before the useEffect that references them
  const startBirds = activeFlock?.numberOfBirds ?? 0;

  const prevBirdsAlive = useMemo(() => {
    const prevRecord = [...records].filter(r => r.date < selectedDate).at(-1);
    return prevRecord?.birdsAlive ?? startBirds;
  }, [records, selectedDate, startBirds]);

  useEffect(() => {
    if (currentRecord) {
      setBirdsAlive(String(currentRecord.birdsAlive));
      setDeadToday(currentRecord.deadBirdsToday ? String(currentRecord.deadBirdsToday) : "");
      setFeedKg(String(currentRecord.feedConsumedKg ?? ""));
      setAvgWeightG(currentRecord.avgLiveWeightG ? String(currentRecord.avgLiveWeightG) : "");
      setNotes(currentRecord.notes ?? "");
    } else {
      // Pre-fill with previous day's birds alive (start count − cumulative deaths)
      // so the user always starts from an accurate live-bird baseline.
      setBirdsAlive(String(prevBirdsAlive));
      setDeadToday("");
      setFeedKg("");
      setAvgWeightG("");
      setNotes("");
    }
  }, [currentRecord, selectedDate, activeFlock, prevBirdsAlive]);

  const handleSave = async () => {
    if (!activeFlock) return;
    setSaving(true);
    try {
      const body = {
        date: selectedDate,
        birdsAlive: parseInt(birdsAlive) || 0,
        deadBirdsToday: parseInt(deadToday) || 0,
        feedConsumedKg: parseFloat(feedKg) || 0,
        avgLiveWeightG: avgWeightG ? parseFloat(avgWeightG) : undefined,
        notes: notes || undefined,
      };
      const row = await customFetch<BroilerDailyRecord>("/api/broiler-records", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setRecords(prev => {
        const idx = prev.findIndex(r => r.date === selectedDate);
        return idx >= 0 ? prev.map((r, i) => i === idx ? row : r) : [...prev, row].sort((a, b) => a.date.localeCompare(b.date));
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      alert("Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const shiftDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().split("T")[0]);
  };

  const targetWeightG = activeFlock?.targetHarvestWeightG ?? 2000;

  const cycleDay = activeFlock ? dayOfCycle(activeFlock.startDate, selectedDate) : 1;
  const phase = broilerPhase(cycleDay);

  if (!activeFlock) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Scale className="w-12 h-12 mb-4 opacity-30" />
          <p>No active flock selected.</p>
        </div>
      </Layout>
    );
  }

  if ((activeFlock as any).birdType !== "broiler") {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-20 text-center px-4">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 flex items-center justify-center mb-5">
            <Drumstick className="w-8 h-8 text-orange-500" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground mb-2">Broiler Records</h2>
          <p className="text-muted-foreground max-w-sm mb-6">
            The active flock <strong className="text-foreground">"{activeFlock.name}"</strong> is a{" "}
            <strong className="text-emerald-600">Layer</strong> flock. Switch to a broiler flock to use this module.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link href="/flocks">
              <button className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
                <Layers className="w-4 h-4" />
                Manage Flocks
                <ArrowRight className="w-4 h-4" />
              </button>
            </Link>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      {/* Header */}
      <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-2">
            <Drumstick className="w-8 h-8 text-orange-500" />
            Broiler Daily Records
          </h1>
          <p className="text-muted-foreground mt-1">{activeFlock.name} · Day {cycleDay} of cycle</p>
        </div>
        {!isUser && (
          <button
            onClick={handleSave}
            disabled={saving}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-medium shadow-md transition-all ${
              saved ? "bg-green-500 text-white" : "bg-primary text-primary-foreground hover:shadow-lg hover:-translate-y-0.5"
            } disabled:opacity-50`}
          >
            <Save className="w-5 h-5" />
            {saving ? "Saving…" : saved ? "Saved!" : "Save"}
          </button>
        )}
      </div>

      {/* Date picker */}
      <div className="flex items-center justify-between bg-card border border-border rounded-2xl px-4 py-3 mb-6 shadow-sm">
        <button onClick={() => shiftDate(-1)} className="p-2 rounded-xl hover:bg-muted transition-colors">
          <ChevronLeft className="w-5 h-5 text-muted-foreground" />
        </button>
        <div className="text-center">
          <div className="font-semibold text-foreground">
            {new Date(selectedDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </div>
          <div className="text-xs mt-0.5 font-semibold px-2 py-0.5 rounded-full inline-block" style={{ background: phase.color + "20", color: phase.color }}>
            Day {cycleDay} · {phase.label} phase
          </div>
        </div>
        <button onClick={() => shiftDate(1)} disabled={selectedDate >= new Date().toISOString().split("T")[0]} className="p-2 rounded-xl hover:bg-muted transition-colors disabled:opacity-30">
          <ChevronRight className="w-5 h-5 text-muted-foreground" />
        </button>
      </div>

      {/* Data entry */}
      <div className="bg-card border border-border rounded-2xl shadow-sm p-6">
        <h2 className="font-display font-bold text-lg mb-5 text-foreground">Today's Entry</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">
              Birds Alive
              <span className="text-xs text-muted-foreground font-normal ml-1.5">— auto-updated from deaths</span>
            </label>
            <input
              type="number"
              value={birdsAlive}
              onChange={e => setBirdsAlive(e.target.value)}
              disabled={isUser}
              placeholder={String(prevBirdsAlive)}
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm disabled:bg-muted/50"
            />
            {!isUser && !currentRecord && (
              <p className="text-xs text-muted-foreground mt-1">
                Prev. day: <span className="font-semibold">{prevBirdsAlive}</span> birds — updates automatically when deaths change
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Deaths Today</label>
            <input
              type="number"
              value={deadToday}
              onChange={e => {
                const deaths = e.target.value;
                setDeadToday(deaths);
                const d = parseInt(deaths) || 0;
                const newAlive = Math.max(0, prevBirdsAlive - d);
                setBirdsAlive(String(newAlive));
              }}
              disabled={isUser}
              placeholder="0"
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm disabled:bg-muted/50"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Feed Consumed (kg)</label>
            <input
              type="number"
              step="0.1"
              value={feedKg}
              onChange={e => setFeedKg(e.target.value)}
              disabled={isUser}
              placeholder="e.g. 45.5"
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm disabled:bg-muted/50"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">
              Avg Live Weight (g/bird)
              <span className="text-xs text-muted-foreground font-normal ml-1">— sample weighing</span>
            </label>
            <input
              type="number"
              step="1"
              value={avgWeightG}
              onChange={e => setAvgWeightG(e.target.value)}
              disabled={isUser}
              placeholder={`Target: ${targetWeightG}g`}
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm disabled:bg-muted/50"
            />
            {avgWeightG && targetWeightG > 0 && (
              <div className="mt-1.5">
                <div className="flex justify-between text-xs text-muted-foreground mb-0.5">
                  <span>Progress to target ({targetWeightG}g)</span>
                  <span>{Math.min(100, Math.round((parseFloat(avgWeightG) / targetWeightG) * 100))}%</span>
                </div>
                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{ width: `${Math.min(100, (parseFloat(avgWeightG) / targetWeightG) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-foreground mb-1.5">Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              disabled={isUser}
              rows={2}
              placeholder="Observations, medication, health alerts…"
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm resize-none disabled:bg-muted/50"
            />
          </div>
        </div>

      </div>

      {/* Bird Sale Section */}
      {!isUser && (() => {
        const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
        const salesToday = daySales.filter(s => s.date === selectedDate);
        const q = Number(saleQty), w = Number(saleWeightKg), p = Number(salePricePerKg);
        const previewRev = q > 0 && w > 0 && p > 0 ? Math.round(q * w * p) : null;
        return (
          <div className="mt-6 bg-card border border-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-emerald-600" />
                <h2 className="font-display font-bold text-lg text-foreground">Bird Sale</h2>
              </div>
              {salesToday.length > 0 && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">
                  {salesToday.length} sale{salesToday.length !== 1 ? "s" : ""} · {UGX(salesToday.reduce((s, r) => s + r.totalRevenueUgx, 0))}
                </span>
              )}
            </div>

            {saleError && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{saleError}</div>
            )}

            <p className="text-xs text-muted-foreground mb-3">
              Optional — leave blank if you are only saving the daily record. Fill in only when recording a sale for this day.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Birds Sold</label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 500"
                  value={saleQty}
                  onChange={e => setSaleQty(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400 outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Avg Live Weight (kg/bird)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  placeholder="e.g. 2.10"
                  value={saleWeightKg}
                  onChange={e => setSaleWeightKg(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400 outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Price per kg (UGX)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 7000"
                  value={salePricePerKg}
                  onChange={e => setSalePricePerKg(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400 outline-none bg-background text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-sm font-semibold text-foreground mb-1.5">Notes (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Sold to local market"
                  value={saleNotes}
                  onChange={e => setSaleNotes(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400 outline-none bg-background text-sm"
                />
              </div>
            </div>

            {previewRev != null && (
              <div className="mb-4 flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-sm text-emerald-700 font-medium">Revenue for this sale</span>
                <span className="font-display font-bold text-emerald-700 text-lg">{UGX(previewRev)}</span>
              </div>
            )}

            <button
              onClick={handleSubmitSale}
              disabled={saleSaving}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-sm ${
                saleSaved ? "bg-emerald-500 text-white" : "bg-[#08544a] hover:bg-[#0a6357] text-white"
              } disabled:opacity-50`}
            >
              <Plus className="w-4 h-4" />
              {saleSaving ? "Saving…" : saleSaved ? "Saved!" : "Record Sale"}
            </button>

            {salesToday.length > 0 && (
              <div className="mt-5 pt-5 border-t border-border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Sales recorded this day</p>
                <div className="space-y-2">
                  {salesToday.map(s => (
                    <div key={s.id} className="flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                      <div className="text-sm">
                        <span className="font-semibold text-foreground">{s.birdsQty.toLocaleString()} birds</span>
                        <span className="text-muted-foreground mx-1.5">·</span>
                        <span className="text-muted-foreground">{s.avgWeightKg.toFixed(2)} kg/bird</span>
                        <span className="text-muted-foreground mx-1.5">·</span>
                        <span className="text-muted-foreground">{UGX(s.pricePerKgUgx)}/kg</span>
                        {s.notes && <span className="text-muted-foreground ml-2 italic">— {s.notes}</span>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-emerald-700 text-sm">{UGX(s.totalRevenueUgx)}</span>
                        <button
                          onClick={() => handleDeleteSale(s.id)}
                          disabled={deletingSaleId === s.id}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-red-50 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Records history */}
      {records.length > 0 && (
        <div className="mt-6">
          <h2 className="font-display font-bold text-lg mb-3 text-foreground">Records History</h2>
          <div className="bg-card border border-border rounded-2xl shadow-sm overflow-auto">
            <ListBox id="broiler-daily-1" label="daily records"><table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Date</th>
                  <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Day</th>
                  <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Birds</th>
                  <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Deaths</th>
                  <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Feed (kg)</th>
                  <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Wt (g)</th>
                  <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Feed Cost</th>
                </tr>
              </thead>
              <tbody>
                {[...records].reverse().map(r => {
                  const day = activeFlock ? dayOfCycle(activeFlock.startDate, r.date) : "—";
                  const ph = broilerPhase(Number(day));
                  const isSelected = r.date === selectedDate;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedDate(r.date)}
                      className={`border-b border-border last:border-0 cursor-pointer transition-colors ${isSelected ? "bg-primary/5" : "hover:bg-muted/30"}`}
                    >
                      <td className="px-4 py-3">
                        <span className="font-medium">{new Date(r.date + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded-full" style={{ background: ph.color + "20", color: ph.color }}>
                          {day}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">{r.birdsAlive.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-red-600">{r.deadBirdsToday > 0 ? r.deadBirdsToday : "—"}</td>
                      <td className="px-4 py-3 text-right">{r.feedConsumedKg?.toFixed(1) ?? "—"}</td>
                      <td className="px-4 py-3 text-right">{r.avgLiveWeightG ? G(r.avgLiveWeightG) : "—"}</td>
                      <td className="px-4 py-3 text-right text-muted-foreground">{r.feedCostUgx ? UGX(r.feedCostUgx) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></ListBox>
          </div>
        </div>
      )}
    </Layout>
  );
}
