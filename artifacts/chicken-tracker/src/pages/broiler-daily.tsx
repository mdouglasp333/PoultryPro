import { ListBox, ScrollX } from "@/components/list-box";
import { useState, useEffect, useCallback, useMemo } from "react";
import { Layout } from "@/components/layout";
import { useFlock } from "@/lib/flock-context";
import { useAuth } from "@/lib/auth";
import { customFetch } from "@workspace/api-client-react";
import { Scale, Drumstick, Save, ChevronLeft, ChevronRight, ArrowRight, Layers } from "lucide-react";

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

// Ugachick standard daily feed intake (g per bird per day, days 1-42)
const BROILER_DAILY_INTAKE: { day: number; g: number }[] = [
  { day:  1, g:  10 }, { day:  2, g:  12 }, { day:  3, g:  15 }, { day:  4, g:  18 }, { day:  5, g:  20 },
  { day:  6, g:  23 }, { day:  7, g:  25 }, { day:  8, g:  28 }, { day:  9, g:  32 }, { day: 10, g:  35 },
  { day: 11, g:  38 }, { day: 12, g:  40 }, { day: 13, g:  42 }, { day: 14, g:  45 },
  { day: 15, g:  50 }, { day: 16, g:  58 }, { day: 17, g:  65 }, { day: 18, g:  72 }, { day: 19, g:  79 },
  { day: 20, g:  85 }, { day: 21, g:  90 }, { day: 22, g:  95 }, { day: 23, g: 100 }, { day: 24, g: 105 },
  { day: 25, g: 108 }, { day: 26, g: 110 }, { day: 27, g: 112 }, { day: 28, g: 115 },
  { day: 29, g: 120 }, { day: 30, g: 125 }, { day: 31, g: 130 }, { day: 32, g: 133 }, { day: 33, g: 136 },
  { day: 34, g: 139 }, { day: 35, g: 141 }, { day: 36, g: 145 }, { day: 37, g: 148 }, { day: 38, g: 150 },
  { day: 39, g: 152 }, { day: 40, g: 154 }, { day: 41, g: 156 }, { day: 42, g: 158 },
];

function expectedFeedKg(cycleDay: number, birdsAlive: number): number | null {
  if (birdsAlive <= 0) return null;
  const entry = BROILER_DAILY_INTAKE.find(d => d.day === cycleDay);
  const gPerBird = entry ? entry.g : (cycleDay > 42 ? 158 : null);
  if (gPerBird == null) return null;
  // total kg for the flock that day
  return Math.round((birdsAlive * gPerBird) / 1000 * 10) / 10; // 1 decimal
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

  // Birds used for feed estimate: current form value, else previous day's alive, else start count
  const birdsForFeed = (() => {
    const fromForm = parseInt(birdsAlive, 10);
    if (Number.isFinite(fromForm) && fromForm > 0) return fromForm;
    return prevBirdsAlive || startBirds || 0;
  })();
  const expectedFeed = expectedFeedKg(cycleDay, birdsForFeed);
  const feedPlaceholder = expectedFeed != null ? String(expectedFeed) : "e.g. 45.5";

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
            <label className="block text-sm font-semibold text-foreground mb-1.5">
              Feed Consumed (kg)
              {expectedFeed != null && (
                <span className="text-xs text-muted-foreground font-normal ml-1.5">
                  — suggested {expectedFeed} kg for day {cycleDay}
                </span>
              )}
            </label>
            <input
              type="number"
              step="0.1"
              value={feedKg}
              onChange={e => setFeedKg(e.target.value)}
              disabled={isUser}
              placeholder={feedPlaceholder}
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm disabled:bg-muted/50"
            />
            {expectedFeed != null && !feedKg && !isUser && (
              <p className="text-xs text-muted-foreground mt-1">
                Standard requirement: {birdsForFeed.toLocaleString()} birds × day-{cycleDay} intake ≈ <button type="button" className="underline text-primary font-medium" onClick={() => setFeedKg(String(expectedFeed))}>{expectedFeed} kg</button>
              </p>
            )}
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

      {!isUser && (
        <div className="mt-6 flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className={`flex items-center gap-2 px-8 py-3 rounded-xl font-medium shadow-md transition-all ${
              saved ? "bg-green-500 text-white" : "bg-primary text-primary-foreground hover:shadow-lg hover:-translate-y-0.5"
            } disabled:opacity-50`}
          >
            <Save className="w-5 h-5" />
            {saving ? "Saving…" : saved ? "Saved!" : "Save"}
          </button>
        </div>
      )}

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
