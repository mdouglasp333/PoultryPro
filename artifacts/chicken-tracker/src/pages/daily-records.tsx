import { useEffect } from "react";
import {
  useGetDailyRecords,
  useCreateDailyRecord,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Save, ChevronLeft, ChevronRight } from "lucide-react";
import { format, addDays, subDays, parseISO } from "date-fns";
import { useState } from "react";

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

export default function DailyRecords() {
  const today = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(today);

  const { data: records } = useGetDailyRecords();
  const createMutation = useCreateDailyRecord();
  const queryClient = useQueryClient();

  const existing = records?.find((r) => r.date === selectedDate);

  const form = useForm<RecordFormValues>({
    resolver: zodResolver(recordSchema),
    defaultValues: emptyValues(today),
  });

  useEffect(() => {
    if (existing) {
      form.reset({
        date: existing.date,
        feedConsumedKg: existing.feedConsumedKg ?? 0,
        eggsCollected: existing.eggsCollected ?? 0,
        eggsSold: existing.eggsSold ?? 0,
        eggRevenueUgx: existing.eggRevenueUgx ?? 0,
        birdsCulledSold: existing.birdsCulledSold ?? 0,
        cullRevenueUgx: existing.cullRevenueUgx ?? 0,
        deadBirdsToday: existing.deadBirdsToday ?? 0,
        notes: existing.notes ?? "",
      });
    } else {
      form.reset(emptyValues(selectedDate));
    }
  }, [selectedDate, existing?.id]);

  const goToPrev = () => {
    const prev = subDays(parseISO(selectedDate), 1).toISOString().split("T")[0];
    setSelectedDate(prev);
  };

  const goToNext = () => {
    const next = addDays(parseISO(selectedDate), 1).toISOString().split("T")[0];
    if (next <= today) setSelectedDate(next);
  };

  const [saved, setSaved] = useState(false);

  const onSubmit = (data: RecordFormValues) => {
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

  const isToday = selectedDate === today;
  const isFuture = selectedDate > today;
  const displayDate = format(parseISO(selectedDate), "EEEE, MMMM d, yyyy");

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground">Daily Records</h1>
        <p className="text-muted-foreground mt-1">Enter or update data for a specific date.</p>
      </div>

      <div className="max-w-2xl mx-auto">
        {/* Date navigator */}
        <div className="flex items-center justify-between mb-6 bg-card border border-border rounded-2xl px-4 py-3 shadow-sm">
          <button
            onClick={goToPrev}
            className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="text-center">
              <p className="font-display font-bold text-lg text-foreground">{displayDate}</p>
              {isToday && (
                <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded-full">Today</span>
              )}
              {existing && (
                <span className="text-xs font-medium bg-green-500/10 text-green-600 px-2 py-0.5 rounded-full ml-1">
                  Record exists
                </span>
              )}
            </div>
            <input
              type="date"
              value={selectedDate}
              max={today}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-sm border border-border rounded-lg px-3 py-1.5 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <button
            onClick={goToNext}
            disabled={isToday || isFuture}
            className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

          {/* Feed */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="font-display font-semibold text-foreground mb-4 text-sm uppercase tracking-wider text-muted-foreground">
              Feed
            </h2>
            <div>
              <label className="block text-sm font-medium mb-2">Feed Consumed (kg)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                {...form.register("feedConsumedKg")}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
              />
            </div>
          </div>

          {/* Eggs */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="font-display font-semibold text-muted-foreground mb-4 text-sm uppercase tracking-wider">
              Egg Collection & Sales
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2">Eggs Collected</label>
                <input
                  type="number"
                  min="0"
                  {...form.register("eggsCollected")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Eggs Sold</label>
                <input
                  type="number"
                  min="0"
                  {...form.register("eggsSold")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Revenue (UGX)</label>
                <input
                  type="number"
                  min="0"
                  {...form.register("eggRevenueUgx")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                />
              </div>
            </div>
          </div>

          {/* Mortality */}
          <div className="bg-card border border-destructive/20 rounded-2xl p-6 shadow-sm">
            <h2 className="font-display font-semibold text-destructive/70 mb-4 text-sm uppercase tracking-wider">
              Mortality & Culling
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2 text-destructive">Dead Birds Today</label>
                <input
                  type="number"
                  min="0"
                  {...form.register("deadBirdsToday")}
                  className="w-full px-4 py-2.5 rounded-xl border border-destructive/30 focus:ring-2 focus:ring-destructive/20 outline-none bg-background"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Birds Culled/Sold</label>
                <input
                  type="number"
                  min="0"
                  {...form.register("birdsCulledSold")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Cull Revenue (UGX)</label>
                <input
                  type="number"
                  min="0"
                  {...form.register("cullRevenueUgx")}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 outline-none bg-background"
                />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="font-display font-semibold text-muted-foreground mb-4 text-sm uppercase tracking-wider">
              Notes
            </h2>
            <textarea
              {...form.register("notes")}
              placeholder="Observations, health issues, weather, etc."
              className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background min-h-[100px] resize-none"
            />
          </div>

          {/* Save */}
          <div className="flex items-center justify-end gap-3 pt-2">
            {saved && (
              <span className="text-sm text-green-600 font-medium animate-fade-in">
                ✓ Record saved successfully
              </span>
            )}
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0"
            >
              <Save className="w-4 h-4" />
              {createMutation.isPending ? "Saving..." : existing ? "Update Record" : "Save Record"}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
