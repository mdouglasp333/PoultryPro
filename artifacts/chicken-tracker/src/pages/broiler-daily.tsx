import { useState, useEffect, useCallback, useMemo } from "react";
import { Layout } from "@/components/layout";
import { useFlock } from "@/lib/flock-context";
import { useAuth } from "@/lib/auth";
import { customFetch } from "@workspace/api-client-react";
import { Scale, Flame, Wheat, Skull, Save, ChevronLeft, ChevronRight, TrendingUp, AlertCircle, ArrowRight, Layers } from "lucide-react";
import { Link } from "wouter";
import type { BroilerDailyRecord } from "@workspace/api-zod";

const UGX = (v: number) => `UGX ${Math.round(v).toLocaleString()}`;
const KG = (v: number) => `${v.toFixed(2)} kg`;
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
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [birdsAlive, setBirdsAlive] = useState("");
  const [deadToday, setDeadToday] = useState("0");
  const [feedKg, setFeedKg] = useState("");
  const [avgWeightG, setAvgWeightG] = useState("");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    if (!activeFlock) return;
    try {
      const data = await customFetch<BroilerDailyRecord[]>("/api/broiler-records");
      setRecords(data);
    } catch {}
  }, [activeFlock]);

  useEffect(() => { load(); }, [load]);

  const currentRecord = useMemo(
    () => records.find(r => r.date === selectedDate),
    [records, selectedDate]
  );

  useEffect(() => {
    if (currentRecord) {
      setBirdsAlive(String(currentRecord.birdsAlive));
      setDeadToday(String(currentRecord.deadBirdsToday));
      setFeedKg(String(currentRecord.feedConsumedKg ?? ""));
      setAvgWeightG(currentRecord.avgLiveWeightG ? String(currentRecord.avgLiveWeightG) : "");
      setNotes(currentRecord.notes ?? "");
    } else {
      setBirdsAlive(activeFlock ? String(activeFlock.numberOfBirds) : "");
      setDeadToday("0");
      setFeedKg("");
      setAvgWeightG("");
      setNotes("");
    }
  }, [currentRecord, selectedDate, activeFlock]);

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

  // Analytics
  const totalFeed = records.reduce((s, r) => s + (r.feedConsumedKg ?? 0), 0);
  const totalCost = records.reduce((s, r) => s + (r.feedCostUgx ?? 0), 0);
  const totalDeaths = records.reduce((s, r) => s + (r.deadBirdsToday ?? 0), 0);
  const latestWeight = [...records].reverse().find(r => r.avgLiveWeightG)?.avgLiveWeightG ?? 0;
  const startBirds = activeFlock?.numberOfBirds ?? 0;
  const currentBirds = records.length > 0 ? (records[records.length - 1]?.birdsAlive ?? startBirds) : startBirds;
  const mortalityPct = startBirds > 0 ? (totalDeaths / startBirds) * 100 : 0;
  const totalLiveWeightKg = (currentBirds * latestWeight) / 1000;
  const weightGainedKg = latestWeight > 0 ? totalLiveWeightKg - (startBirds * 40 / 1000) : 0;
  const fcr = weightGainedKg > 0 ? totalFeed / weightGainedKg : 0;
  const targetWeightG = activeFlock?.targetHarvestWeightG ?? 2000;
  const pricePerKg = activeFlock?.pricePerKgLiveWeightUgx ?? 7000;
  const projectedRevenue = (currentBirds * latestWeight / 1000) * pricePerKg;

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
          <div className="w-16 h-16 rounded-2xl bg-amber-50 flex items-center justify-center mb-5">
            <Flame className="w-8 h-8 text-amber-500" />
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
            <Flame className="w-8 h-8 text-orange-500" />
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

      {/* Analytics summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Total Feed Used", value: KG(totalFeed), icon: Wheat, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "FCR (cumulative)", value: fcr > 0 ? fcr.toFixed(2) : "—", icon: TrendingUp, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Avg Live Weight", value: latestWeight ? G(latestWeight) : "—", icon: Scale, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Mortality", value: `${totalDeaths} birds (${mortalityPct.toFixed(1)}%)`, icon: Skull, color: "text-red-600", bg: "bg-red-50" },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className={`rounded-2xl border border-border ${bg} p-4 flex flex-col gap-1`}>
            <div className={`flex items-center gap-2 ${color}`}>
              <Icon className="w-4 h-4" />
              <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
            </div>
            <p className="text-xl font-bold text-foreground">{value}</p>
          </div>
        ))}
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
            <label className="block text-sm font-semibold text-foreground mb-1.5">Birds Alive</label>
            <input
              type="number"
              value={birdsAlive}
              onChange={e => setBirdsAlive(e.target.value)}
              disabled={isUser}
              placeholder={String(startBirds)}
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm disabled:bg-muted/50"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Deaths Today</label>
            <input
              type="number"
              value={deadToday}
              onChange={e => setDeadToday(e.target.value)}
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

        {/* Projected revenue */}
        {latestWeight > 0 && (
          <div className="mt-5 pt-4 border-t border-border flex flex-wrap gap-6 text-sm">
            <div>
              <span className="text-muted-foreground">Projected Harvest Revenue</span>
              <p className="text-lg font-bold text-emerald-600">{UGX(projectedRevenue)}</p>
              <p className="text-xs text-muted-foreground">{currentBirds} birds × {G(latestWeight)} × {UGX(pricePerKg)}/kg</p>
            </div>
            <div>
              <span className="text-muted-foreground">Total Feed Cost</span>
              <p className="text-lg font-bold text-red-600">{UGX(totalCost)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Projected Profit</span>
              <p className={`text-lg font-bold ${projectedRevenue - totalCost >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {UGX(projectedRevenue - totalCost)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Records history */}
      {records.length > 0 && (
        <div className="mt-6">
          <h2 className="font-display font-bold text-lg mb-3 text-foreground">Records History</h2>
          <div className="bg-card border border-border rounded-2xl shadow-sm overflow-auto">
            <table className="w-full text-sm">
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
            </table>
          </div>
        </div>
      )}
    </Layout>
  );
}
