import { useEffect, useState } from "react";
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
import { Save, ChevronLeft, ChevronRight, Flame, Zap, Lock } from "lucide-react";
import { format, addDays, subDays, parseISO } from "date-fns";

const recordSchema = z.object({
  date: z.string().min(1, "Date is required"),
  feedConsumedKg: z.coerce.number().min(0).default(0),
  eggsCollected: z.coerce.number().min(0).default(0),
  eggsSold: z.coerce.number().min(0).default(0),
  eggRevenueUgx: z.coerce.number().min(0).default(0),
  birdsCulledSold: z.coerce.number().min(0).default(0),
  cullRevenueUgx: z.coerce.number().min(0).default(0),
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
  deadBirdsToday: 0,
  notes: "",
});

function getFeedPhase(ageWeeks: number): string {
  if (ageWeeks < 1) return "Pre Starter";
  if (ageWeeks < 8) return "Starter";
  if (ageWeeks < 12) return "Grower";
  if (ageWeeks < 16) return "Developer";
  if (ageWeeks < 18) return "Pre Layer";
  if (ageWeeks < 20) return "Pre Peak";
  if (ageWeeks < 40) return "Layer 1";
  return "Layer 2";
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

const inputCls = (locked: boolean) =>
  `w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors ${
    locked ? "bg-muted/50 text-muted-foreground cursor-not-allowed" : "bg-background"
  }`;

export default function DailyRecords() {
  const today = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(today);

  const { data: records } = useGetDailyRecords();
  const { data: formulation } = useGetFeedFormulation();
  const { data: summary } = useGetSummary();
  const { data: flock } = useGetFlock();
  const createMutation = useCreateDailyRecord();
  const queryClient = useQueryClient();

  const pricePerEgg = (flock?.avgMarketEggPriceTray ?? 12000) / 30;
  const pricePerBird = flock?.expectedSalePriceSpentHen ?? 12000;

  const calcFeedCost = (date: string, feedKg: number): number => {
    if (!formulation?.ingredients || !summary?.flockAgeWeeks) return 0;
    const todayMs = new Date().getTime();
    const flockStartMs = todayMs - summary.flockAgeWeeks * 7 * 24 * 60 * 60 * 1000;
    const recordMs = new Date(date).getTime();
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

  const form = useForm<RecordFormValues>({
    resolver: zodResolver(recordSchema),
    defaultValues: emptyValues(today),
  });

  useEffect(() => {
    if (existing) {
      const culled = existing.birdsCulledSold ?? 0;
      const sold = existing.eggsSold ?? 0;
      const isEditableRecord = existing.date === today;
      form.reset({
        date: existing.date,
        feedConsumedKg: existing.feedConsumedKg ?? 0,
        eggsCollected: existing.eggsCollected ?? 0,
        eggsSold: sold,
        // Recompute revenue from quantities so the field always matches reality
        eggRevenueUgx: isEditableRecord
          ? Math.round(sold * pricePerEgg)
          : (existing.eggRevenueUgx ?? 0),
        birdsCulledSold: culled,
        cullRevenueUgx: isEditableRecord
          ? Math.round(culled * pricePerBird)
          : (existing.cullRevenueUgx ?? 0),
        deadBirdsToday: existing.deadBirdsToday ?? 0,
        notes: existing.notes ?? "",
      });
    } else {
      form.reset(emptyValues(selectedDate));
    }
  }, [selectedDate, existing?.id, pricePerEgg, pricePerBird]);

  const eggsSoldVal = form.watch("eggsSold");
  const birdsCulledVal = form.watch("birdsCulledSold");
  const feedKgWatched = form.watch("feedConsumedKg");

  useEffect(() => {
    if (!isLocked) {
      const sold = Number(eggsSoldVal) || 0;
      form.setValue("eggRevenueUgx", Math.round(sold * pricePerEgg), { shouldDirty: true });
    }
  }, [eggsSoldVal, pricePerEgg]);

  useEffect(() => {
    if (!isLocked) {
      const culled = Number(birdsCulledVal) || 0;
      form.setValue("cullRevenueUgx", Math.round(culled * pricePerBird), { shouldDirty: true });
    }
  }, [birdsCulledVal, pricePerBird]);

  const estimatedFeedCost = calcFeedCost(selectedDate, Number(feedKgWatched) || 0);

  const goToPrev = () => {
    setSelectedDate(subDays(parseISO(selectedDate), 1).toISOString().split("T")[0]);
  };

  const goToNext = () => {
    const next = addDays(parseISO(selectedDate), 1).toISOString().split("T")[0];
    if (next <= today) setSelectedDate(next);
  };

  const [saved, setSaved] = useState(false);

  const isToday = selectedDate === today;
  const isFuture = selectedDate > today;
  const isLocked = !isToday; // Any date other than today is locked
  const displayDate = format(parseISO(selectedDate), "EEEE, MMMM d, yyyy");

  const onSubmit = (data: RecordFormValues) => {
    if (isLocked) return;
    createMutation.mutate(
      { data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/daily-records"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          setSaved(true);
          setTimeout(() => setSaved(false), 2500);
        },
      }
    );
  };

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground">Daily Records</h1>
        <p className="text-muted-foreground mt-1">
          {isLocked ? "Viewing a past record. Only today's record can be edited." : "Enter or update data for today."}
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
                {isToday && <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded-full">Today · Editable</span>}
                {isLocked && <span className="text-xs font-medium bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full flex items-center gap-1"><Lock className="w-2.5 h-2.5" /> Locked</span>}
                {existing && <span className="text-xs font-medium bg-green-500/10 text-green-600 px-2 py-0.5 rounded-full">Record exists</span>}
              </div>
            </div>
            <input
              type="date"
              value={selectedDate}
              max={today}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-sm border border-border rounded-lg px-3 py-1.5 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <button onClick={goToNext} disabled={isToday || isFuture} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Lock banner */}
        {isLocked && (
          <div className="flex items-start gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 mb-5">
            <Lock className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-600">Record locked</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Records from previous days are frozen and cannot be changed. Navigate to today to edit the current day's data.
              </p>
              <button
                onClick={() => setSelectedDate(today)}
                className="mt-2 text-xs font-semibold text-primary hover:underline"
              >
                → Go to today's record
              </button>
            </div>
          </div>
        )}

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

          {/* Feed */}
          <div className={`bg-card border rounded-2xl p-6 shadow-sm ${isLocked ? "border-slate-200 opacity-80" : "border-border"}`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Feed</h2>
              {isLocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Feed Consumed (kg)</label>
              <input
                type="number" step="0.1" min="0"
                disabled={isLocked}
                {...form.register("feedConsumedKg")}
                className={inputCls(isLocked)}
              />
              {!isLocked && estimatedFeedCost > 0 && (
                <div className="mt-3 flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
                  <Flame className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <p className="text-sm text-amber-800">
                    Estimated feed cost: <span className="font-semibold">UGX {Math.round(estimatedFeedCost).toLocaleString()}</span>
                    <span className="text-amber-600"> (auto from ingredient prices)</span>
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Eggs */}
          <div className={`bg-card border rounded-2xl p-6 shadow-sm ${isLocked ? "border-slate-200 opacity-80" : "border-border"}`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Egg Collection & Sales</h2>
              <div className="flex items-center gap-2">
                {!isLocked && (
                  <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-lg">
                    Price: UGX {Math.round(pricePerEgg).toLocaleString()}/egg · UGX {(flock?.avgMarketEggPriceTray ?? 12000).toLocaleString()}/tray
                  </span>
                )}
                {isLocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2">Eggs Collected</label>
                <input
                  type="number" min="0"
                  disabled={isLocked}
                  {...form.register("eggsCollected")}
                  className={inputCls(isLocked)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Eggs Sold</label>
                <input
                  type="number" min="0"
                  disabled={isLocked}
                  {...form.register("eggsSold")}
                  className={inputCls(isLocked)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2 flex items-center gap-1">
                  Revenue (UGX)
                  {!isLocked && <Zap className="w-3.5 h-3.5 text-primary inline" />}
                </label>
                <input
                  type="number" min="0"
                  disabled={isLocked}
                  {...form.register("eggRevenueUgx")}
                  className={`w-full px-4 py-2.5 rounded-xl border focus:ring-2 focus:ring-primary/20 outline-none font-medium transition-colors ${
                    isLocked ? "border-slate-200 bg-muted/50 text-muted-foreground cursor-not-allowed" : "border-primary/30 bg-primary/5"
                  }`}
                />
                {!isLocked && Number(eggsSoldVal) > 0 && (
                  <p className="text-xs text-primary mt-1">Auto: {Number(eggsSoldVal)} × UGX {Math.round(pricePerEgg).toLocaleString()}</p>
                )}
              </div>
            </div>
          </div>

          {/* Mortality & Culling */}
          <div className={`bg-card border rounded-2xl p-6 shadow-sm ${isLocked ? "border-slate-200 opacity-80" : "border-destructive/20"}`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className={`text-sm font-semibold uppercase tracking-wider ${isLocked ? "text-muted-foreground" : "text-destructive/70"}`}>Mortality & Culling</h2>
              <div className="flex items-center gap-2">
                {!isLocked && (
                  <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-lg">
                    Cull price: UGX {pricePerBird.toLocaleString()}/bird
                  </span>
                )}
                {isLocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={`block text-sm font-medium mb-2 ${isLocked ? "" : "text-destructive"}`}>Dead Birds Today</label>
                <input
                  type="number" min="0"
                  disabled={isLocked}
                  {...form.register("deadBirdsToday")}
                  className={isLocked ? inputCls(true) : "w-full px-4 py-2.5 rounded-xl border border-destructive/30 focus:ring-2 focus:ring-destructive/20 outline-none bg-background"}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Birds Culled/Sold</label>
                <input
                  type="number" min="0"
                  disabled={isLocked}
                  {...form.register("birdsCulledSold")}
                  className={inputCls(isLocked)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2 flex items-center gap-1">
                  Cull Revenue (UGX)
                  {!isLocked && <Zap className="w-3.5 h-3.5 text-primary inline" />}
                </label>
                <input
                  type="number" min="0"
                  disabled={isLocked}
                  {...form.register("cullRevenueUgx")}
                  className={`w-full px-4 py-2.5 rounded-xl border focus:ring-2 focus:ring-primary/20 outline-none font-medium transition-colors ${
                    isLocked ? "border-slate-200 bg-muted/50 text-muted-foreground cursor-not-allowed" : "border-primary/30 bg-primary/5"
                  }`}
                />
                {!isLocked && Number(birdsCulledVal) > 0 && (
                  <p className="text-xs text-primary mt-1">Auto: {Number(birdsCulledVal)} × UGX {pricePerBird.toLocaleString()}</p>
                )}
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className={`bg-card border rounded-2xl p-6 shadow-sm ${isLocked ? "border-slate-200 opacity-80" : "border-border"}`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Notes</h2>
              {isLocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
            </div>
            <textarea
              disabled={isLocked}
              {...form.register("notes")}
              placeholder="Observations, health issues, weather, etc."
              className={`w-full px-4 py-2.5 rounded-xl border outline-none min-h-[90px] resize-none transition-colors ${
                isLocked
                  ? "border-slate-200 bg-muted/50 text-muted-foreground cursor-not-allowed"
                  : "border-border focus:ring-2 focus:ring-primary/20 focus:border-primary bg-background"
              }`}
            />
          </div>

          {/* Save */}
          {!isLocked && (
            <div className="flex items-center justify-end gap-3 pt-2">
              {saved && <span className="text-sm text-green-600 font-medium">✓ Record saved successfully</span>}
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0"
              >
                <Save className="w-4 h-4" />
                {createMutation.isPending ? "Saving..." : existing ? "Update Record" : "Save Record"}
              </button>
            </div>
          )}
        </form>
      </div>
    </Layout>
  );
}
