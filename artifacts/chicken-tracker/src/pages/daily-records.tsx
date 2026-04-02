import { useEffect, useRef, useState } from "react";
import {
  useGetDailyRecords,
  useCreateDailyRecord,
  useGetFeedFormulation,
  useGetSummary,
  useGetFlock,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Save, ChevronLeft, ChevronRight, Flame, Zap, History, CheckCircle, Loader2, AlertCircle, WifiOff } from "lucide-react";
import { format, addDays, subDays, parseISO } from "date-fns";
import { useAuth } from "@/lib/auth";
import { useOffline } from "@/lib/offline-context";
import { playSuccess } from "@/lib/sounds";

type AutoSaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

const recordSchema = z.object({
  date: z.string().min(1, "Date is required"),
  feedConsumedKg: z.coerce.number().min(0).default(0),
  eggsCollected: z.coerce.number().min(0).default(0),
  eggsSold: z.coerce.number().min(0).default(0),
  eggRevenueUgx: z.coerce.number().min(0).default(0),
  birdsCulledSold: z.coerce.number().min(0).default(0),
  cullRevenueUgx: z.coerce.number().min(0).default(0),
  pooRevenueUgx: z.coerce.number().min(0).default(0),
  deadBirdsToday: z.coerce.number().min(0).default(0),
  notes: z.string().optional(),
});

type RecordFormValues = z.infer<typeof recordSchema>;

const emptyValues = (date: string): RecordFormValues => ({
  date,
  feedConsumedKg: 0,
  eggsCollected: 0,
  eggsSold: 0,
  eggRevenueUgx: 0,
  birdsCulledSold: 0,
  cullRevenueUgx: 0,
  pooRevenueUgx: 0,
  deadBirdsToday: 0,
  notes: "",
});

function getFeedPhase(ageWeeks: number): string {
  if (ageWeeks < 1)  return "Pre Starter"; // day 0–7
  if (ageWeeks < 6)  return "Starter";     // day 8–41
  if (ageWeeks < 10) return "Grower";      // day 42–69
  if (ageWeeks < 17) return "Developer";   // day 70–118
  if (ageWeeks < 19) return "Pre Layer";   // day 119–132
  if (ageWeeks < 28) return "Pre Peak";    // day 133–195
  if (ageWeeks < 45) return "Layer 1";     // day 196–314
  return "Layer 2";                        // day 315+
}

const PHASE_KEYS: Record<string, string> = {
  "Pre Starter": "preStarter",
  Starter: "starter",
  Grower: "grower",
  Developer: "developer",
  "Pre Layer": "preLayer",
  "Pre Peak": "prePeak",
  "Layer 1": "layer1",
  "Layer 2": "layer2",
};

/** Returns today's date string in EAT (UTC+3), e.g. "2026-04-02" */
function getTodayEAT(): string {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().split("T")[0];
}

/** Milliseconds until the next midnight in EAT */
function msUntilMidnightEAT(): number {
  const nowUtcMs = Date.now();
  const eatNow = new Date(nowUtcMs + 3 * 60 * 60 * 1000);
  const nextMidnightUtcMs =
    Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate() + 1)
    - 3 * 60 * 60 * 1000;
  return nextMidnightUtcMs - nowUtcMs;
}

export default function DailyRecords() {
  const [todayEAT, setTodayEAT] = useState(getTodayEAT);
  const [selectedDate, setSelectedDate] = useState(getTodayEAT);

  // Auto-advance to the next day at EAT midnight
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const scheduleAdvance = (currentToday: string) => {
      timer = setTimeout(() => {
        const newToday = getTodayEAT();
        setTodayEAT(newToday);
        setSelectedDate(prev => (prev === currentToday ? newToday : prev));
        scheduleAdvance(newToday);
      }, msUntilMidnightEAT());
    };
    scheduleAdvance(getTodayEAT());
    return () => clearTimeout(timer);
  }, []);

  const { user } = useAuth();
  const isUser = user?.role === "user";

  const { data: records } = useGetDailyRecords();
  const { data: formulation } = useGetFeedFormulation();
  const { data: summary } = useGetSummary();
  const { data: flock } = useGetFlock();
  const createMutation = useCreateDailyRecord();
  const queryClient = useQueryClient();
  const { isOnline, queueMutation } = useOffline();

  // Current prices from flock settings
  const currentPricePerEgg = (flock?.avgMarketEggPriceTray ?? 12000) / 30;
  const currentPricePerBird = flock?.expectedSalePriceSpentHen ?? 12000;

  const calcFeedCost = (date: string, feedKg: number): number => {
    if (!formulation?.ingredients || !summary) return 0;
    // Use the actual flock start date from summary (no time-of-day drift)
    const flockStartMs = summary.flockStartDate
      ? new Date(summary.flockStartDate + "T00:00:00Z").getTime()
      : (() => {
          const approx = new Date().getTime() - (summary.flockAgeWeeks ?? 0) * 7 * 24 * 60 * 60 * 1000;
          const d = new Date(approx); d.setUTCHours(0, 0, 0, 0); return d.getTime();
        })();
    const recordMs = new Date(date + "T00:00:00Z").getTime();
    const dayOffset = (recordMs - flockStartMs) / (1000 * 60 * 60 * 24);
    const weekOffset = Math.max(0, dayOffset / 7);
    const phase = getFeedPhase(weekOffset);
    const key = PHASE_KEYS[phase] ?? "starter";
    let totalQty = 0, totalCost = 0;
    for (const ing of formulation.ingredients) {
      const qty = (ing as any)[key] ?? 0;
      totalQty += qty;
      totalCost += qty * ing.pricePerKgUgx;
    }
    const costPerKg = totalQty > 0 ? totalCost / totalQty : 0;
    return feedKg * costPerKg;
  };

  const existing = records?.find((r) => r.date === selectedDate);
  const isPastDate = selectedDate < todayEAT;

  // For past records: use the stored price snapshot from the DB.
  // These were captured when the record was first saved, so they reflect
  // the exact prices that were in the system on that date.
  // Fall back to current prices if the snapshot hasn't been populated yet.
  const effectivePricePerEgg: number = isPastDate
    ? (existing?.snapshotEggPricePerEgg ?? currentPricePerEgg)
    : currentPricePerEgg;

  const effectivePricePerBird: number = isPastDate
    ? (existing?.snapshotCullPricePerBird ?? currentPricePerBird)
    : currentPricePerBird;

  // The snapshot feed cost per kg is stored on the record — use it for past records
  // to compute how feed entry changes would affect cost, based on that day's prices.
  const effectiveFeedCostPerKg: number | null = isPastDate
    ? (existing?.snapshotFeedCostPerKg ?? null)
    : null;

  const usingHistoricalPrices =
    isPastDate &&
    existing != null &&
    (Math.abs(effectivePricePerEgg - currentPricePerEgg) > 0.01 ||
     Math.abs(effectivePricePerBird - currentPricePerBird) > 0.01 ||
     effectiveFeedCostPerKg !== null);

  const form = useForm<RecordFormValues>({
    resolver: zodResolver(recordSchema),
    defaultValues: emptyValues(todayEAT),
  });

  useEffect(() => {
    if (existing) {
      const culled = existing.birdsCulledSold ?? 0;
      const sold = existing.eggsSold ?? 0;
      form.reset({
        date: existing.date,
        feedConsumedKg: existing.feedConsumedKg ?? 0,
        eggsCollected: existing.eggsCollected ?? 0,
        eggsSold: sold,
        // For today: recompute from quantities × current price so stale data is corrected.
        // For past records: load the stored revenue as-is (historical value is preserved).
        eggRevenueUgx: isPastDate
          ? (existing.eggRevenueUgx ?? 0)
          : Math.round(sold * currentPricePerEgg),
        birdsCulledSold: culled,
        cullRevenueUgx: isPastDate
          ? (existing.cullRevenueUgx ?? 0)
          : Math.round(culled * currentPricePerBird),
        pooRevenueUgx: existing.pooRevenueUgx ?? 0,
        deadBirdsToday: existing.deadBirdsToday ?? 0,
        notes: existing.notes ?? "",
      });
    } else {
      form.reset(emptyValues(selectedDate));
    }
    // Reset user-modified flag when switching records
    userModifiedRef.current = false;
    setAutoSaveStatus("idle");
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
  }, [selectedDate, existing?.id]);

  const eggsSoldVal = form.watch("eggsSold");
  const birdsCulledVal = form.watch("birdsCulledSold");
  const feedKgWatched = form.watch("feedConsumedKg");

  // Auto-calc egg revenue using the effective (historical or current) price
  useEffect(() => {
    const sold = Number(eggsSoldVal) || 0;
    form.setValue("eggRevenueUgx", Math.round(sold * effectivePricePerEgg), { shouldDirty: true });
  }, [eggsSoldVal, effectivePricePerEgg]);

  // Auto-calc cull revenue using the effective (historical or current) price
  useEffect(() => {
    const culled = Number(birdsCulledVal) || 0;
    form.setValue("cullRevenueUgx", Math.round(culled * effectivePricePerBird), { shouldDirty: true });
  }, [birdsCulledVal, effectivePricePerBird]);

  // Auto-save: debounce 2s after any user-driven change
  const allWatchedValues = form.watch();
  useEffect(() => {
    if (!userModifiedRef.current) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    setAutoSaveStatus("pending");
    autoSaveTimerRef.current = setTimeout(() => {
      form.handleSubmit(onSubmit)();
    }, 2000);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(allWatchedValues)]);

  // For past records: use snapshot cost/kg (prices locked to that date) × current form kg value.
  // For today: recompute live from current ingredient prices.
  const feedKgNum = Number(feedKgWatched) || 0;
  const estimatedFeedCost = isPastDate && effectiveFeedCostPerKg !== null
    ? feedKgNum * effectiveFeedCostPerKg
    : calcFeedCost(selectedDate, feedKgNum);

  const goToPrev = () => {
    setSelectedDate(format(subDays(parseISO(selectedDate), 1), "yyyy-MM-dd"));
  };

  const goToNext = () => {
    const next = format(addDays(parseISO(selectedDate), 1), "yyyy-MM-dd");
    if (next <= todayEAT) setSelectedDate(next);
  };

  const [saved, setSaved] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>("idle");
  const userModifiedRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isToday = selectedDate === todayEAT;
  const isFuture = selectedDate > todayEAT;
  const displayDate = format(parseISO(selectedDate), "EEEE, MMMM d, yyyy");

  const onSubmit = (data: RecordFormValues) => {
    setAutoSaveStatus("saving");

    const handleQueued = async () => {
      try {
        await queueMutation({
          method: "POST",
          url: "/api/daily-records",
          body: data,
          label: `Daily Record — ${format(parseISO(data.date), "MMM d, yyyy")}`,
        });
        setSaved(true);
        setAutoSaveStatus("saved");
        userModifiedRef.current = false;
        setTimeout(() => { setSaved(false); setAutoSaveStatus("idle"); }, 4000);
      } catch {
        setAutoSaveStatus("error");
        setTimeout(() => setAutoSaveStatus("idle"), 4000);
      }
    };

    if (!isOnline) {
      handleQueued();
      return;
    }

    createMutation.mutate(
      { data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          queryClient.invalidateQueries({ queryKey: ["/api/egg-production"] });
          playSuccess();
          setSaved(true);
          setAutoSaveStatus("saved");
          userModifiedRef.current = false;
          setTimeout(() => {
            setSaved(false);
            setAutoSaveStatus("idle");
          }, 3000);
        },
        onError: () => {
          if (!navigator.onLine) {
            handleQueued();
          } else {
            setAutoSaveStatus("error");
            setTimeout(() => setAutoSaveStatus("idle"), 4000);
          }
        },
      }
    );
  };

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground">Daily Records</h1>
        <p className="text-muted-foreground mt-1">
          {isPastDate
            ? "Editing a past record — revenue auto-calculates using the prices from that day."
            : "Enter or update data for today."}
        </p>
      </div>

      <div className="max-w-2xl mx-auto">
        {/* Date navigator */}
        <div className="flex items-center justify-between mb-6 bg-card border border-border rounded-2xl px-4 py-3 shadow-sm">
          <button onClick={goToPrev} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="text-center">
              <p className="font-display font-bold text-lg text-foreground">{displayDate}</p>
              <div className="flex gap-1 justify-center mt-0.5 flex-wrap">
                {isToday && <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded-full">Today</span>}
                {isPastDate && <span className="text-xs font-medium bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full flex items-center gap-1"><History className="w-2.5 h-2.5" /> Past record</span>}
                {existing && <span className="text-xs font-medium bg-green-500/10 text-green-600 px-2 py-0.5 rounded-full">Record exists</span>}
              </div>
            </div>
            <input
              type="date"
              value={selectedDate}
              max={todayEAT}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-sm border border-border rounded-lg px-3 py-1.5 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <button onClick={goToNext} disabled={isToday || isFuture} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Historical prices notice */}
        {usingHistoricalPrices && (
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 mb-5">
            <History className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-700">Using historical prices</p>
              <p className="text-xs text-amber-600 mt-0.5">
                Revenue auto-calculates at the prices recorded on this date
                {effectivePricePerEgg !== currentPricePerEgg
                  ? ` (egg: UGX ${Math.round(effectivePricePerEgg).toLocaleString()}/egg`
                  : ""}
                {effectivePricePerBird !== currentPricePerBird
                  ? `${effectivePricePerEgg !== currentPricePerEgg ? ", " : " ("}cull: UGX ${Math.round(effectivePricePerBird).toLocaleString()}/bird`
                  : ""}
                {(effectivePricePerEgg !== currentPricePerEgg || effectivePricePerBird !== currentPricePerBird) ? ")" : ""}.
                Current prices differ.
              </p>
            </div>
          </div>
        )}

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          onChange={() => { userModifiedRef.current = true; }}
          className="space-y-5"
        >

          {/* Feed */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Feed</h2>
            <div>
              <label className="block text-sm font-medium mb-2">Feed Consumed (kg)</label>
              <input
                type="number" step="0.1" min="0"
                {...form.register("feedConsumedKg")}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
              />
              {estimatedFeedCost > 0 && (
                <div className="mt-3 flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
                  <Flame className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <p className="text-sm text-amber-800">
                    Feed cost: <span className="font-semibold">UGX {Math.round(estimatedFeedCost).toLocaleString()}</span>
                    {isPastDate && effectiveFeedCostPerKg !== null
                      ? <span className="text-amber-600"> (UGX {Math.round(effectiveFeedCostPerKg).toLocaleString()}/kg — locked to this date's prices)</span>
                      : <span className="text-amber-600"> (auto from ingredient prices)</span>
                    }
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Eggs */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {isUser ? "Egg Collection" : "Egg Collection & Sales"}
              </h2>
              {!isUser && (
                <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-lg">
                  {isPastDate && usingHistoricalPrices && effectivePricePerEgg !== currentPricePerEgg
                    ? <span className="text-amber-600 font-medium">Historical: UGX {Math.round(effectivePricePerEgg).toLocaleString()}/egg</span>
                    : <>Price: UGX {Math.round(currentPricePerEgg).toLocaleString()}/egg · UGX {(flock?.avgMarketEggPriceTray ?? 12000).toLocaleString()}/tray</>
                  }
                </span>
              )}
            </div>
            <div className={`grid grid-cols-1 gap-4 ${isUser ? "sm:grid-cols-1" : "sm:grid-cols-3"}`}>
              <div>
                <label className="block text-sm font-medium mb-2">Eggs Collected</label>
                <input
                  type="number" min="0"
                  {...form.register("eggsCollected")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                />
              </div>
              {!isUser && (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-2">Eggs Sold</label>
                    <input
                      type="number" min="0"
                      {...form.register("eggsSold")}
                      className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2 flex items-center gap-1">
                      Revenue (UGX)
                      <Zap className="w-3.5 h-3.5 text-primary inline" />
                    </label>
                    <input
                      type="number" min="0"
                      {...form.register("eggRevenueUgx")}
                      className="w-full px-4 py-2.5 rounded-xl border border-primary/30 focus:ring-2 focus:ring-primary/20 outline-none bg-primary/5 font-medium"
                    />
                    {Number(eggsSoldVal) > 0 && (
                      <p className="text-xs text-primary mt-1">
                        Auto: {Number(eggsSoldVal)} × UGX {Math.round(effectivePricePerEgg).toLocaleString()}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Mortality & Culling */}
          <div className="bg-card border border-destructive/20 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-destructive/70">
                {isUser ? "Mortality" : "Mortality & Culling"}
              </h2>
              {!isUser && (
                <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-lg">
                  {isPastDate && usingHistoricalPrices && effectivePricePerBird !== currentPricePerBird
                    ? <span className="text-amber-600 font-medium">Historical: UGX {Math.round(effectivePricePerBird).toLocaleString()}/bird</span>
                    : <>Cull price: UGX {currentPricePerBird.toLocaleString()}/bird</>
                  }
                </span>
              )}
            </div>
            <div className={`grid grid-cols-1 gap-4 ${isUser ? "sm:grid-cols-1" : "sm:grid-cols-3"}`}>
              <div>
                <label className="block text-sm font-medium mb-2 text-destructive">Dead Birds Today</label>
                <input
                  type="number" min="0"
                  {...form.register("deadBirdsToday")}
                  className="w-full px-4 py-2.5 rounded-xl border border-destructive/30 focus:ring-2 focus:ring-destructive/20 outline-none bg-background"
                />
              </div>
              {!isUser && (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-2">Birds Culled/Sold</label>
                    <input
                      type="number" min="0"
                      {...form.register("birdsCulledSold")}
                      className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2 flex items-center gap-1">
                      Cull Revenue (UGX)
                      <Zap className="w-3.5 h-3.5 text-primary inline" />
                    </label>
                    <input
                      type="number" min="0"
                      {...form.register("cullRevenueUgx")}
                      className="w-full px-4 py-2.5 rounded-xl border border-primary/30 focus:ring-2 focus:ring-primary/20 outline-none bg-primary/5 font-medium"
                    />
                    {Number(birdsCulledVal) > 0 && (
                      <p className="text-xs text-primary mt-1">
                        Auto: {Number(birdsCulledVal)} × UGX {Math.round(effectivePricePerBird).toLocaleString()}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Manure Revenue — hidden for user role */}
          {!isUser && (
            <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Manure (Chicken Poo)</h2>
              <div>
                <label className="block text-sm font-medium mb-2 flex items-center gap-1">
                  Manure Revenue (UGX)
                </label>
                <input
                  type="number" min="0"
                  {...form.register("pooRevenueUgx")}
                  className="w-full px-4 py-2.5 rounded-xl border border-primary/30 focus:ring-2 focus:ring-primary/20 outline-none bg-primary/5 font-medium"
                  placeholder="0"
                />
                <p className="text-xs text-muted-foreground mt-1">Enter amount received from manure sales today</p>
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Notes</h2>
            <textarea
              {...form.register("notes")}
              placeholder="Observations, health issues, weather, etc."
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background min-h-[90px] resize-none"
            />
          </div>

          {/* Save */}
          <div className="flex items-center justify-between pt-2">
            {/* Auto-save status */}
            <div className="flex items-center gap-2 text-sm">
              {autoSaveStatus === "pending" && (
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving in 2s…
                </span>
              )}
              {autoSaveStatus === "saving" && (
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…
                </span>
              )}
              {autoSaveStatus === "saved" && (
                <span className="text-green-600 flex items-center gap-1.5 font-medium">
                  <CheckCircle className="w-3.5 h-3.5" /> Auto-saved
                </span>
              )}
              {autoSaveStatus === "error" && (
                <span className="text-destructive flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" /> Save failed — try again
                </span>
              )}
              {autoSaveStatus === "idle" && saved && (
                <span className="text-green-600 flex items-center gap-1.5 font-medium">
                  <CheckCircle className="w-3.5 h-3.5" /> Saved
                </span>
              )}
            </div>

            {/* Manual save button (fallback) */}
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0 text-sm"
            >
              <Save className="w-4 h-4" />
              {createMutation.isPending ? "Saving…" : existing ? "Save Now" : "Save Record"}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
