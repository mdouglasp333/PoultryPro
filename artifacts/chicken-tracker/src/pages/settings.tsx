import { 
  useGetFlock, 
  useUpdateFlock,
  FlockInput
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Settings as SettingsIcon, Save, Download } from "lucide-react";
import { useEffect } from "react";

const flockSchema = z.object({
  name: z.string().min(1, "Required"),
  numberOfBirds: z.coerce.number().min(1),
  startDate: z.string().min(1),
  profitMarginPct: z.coerce.number().min(0).max(1),
  avgMarketEggPriceTray: z.coerce.number().min(0),
  expectedSalePriceSpentHen: z.coerce.number().min(0),
  endOfCycleWeek: z.coerce.number().min(1),
  floorSpaceSqm: z.coerce.number().optional(),
  feeders: z.coerce.number().optional(),
  drinkers: z.coerce.number().optional(),
  nestBoxes: z.coerce.number().optional(),
  pricePerKgLiveWeightUgx: z.coerce.number().min(0).optional(),
  targetHarvestWeightG: z.coerce.number().min(0).optional(),
  breed: z.enum(["isa_brown", "lohmann_sandy"]).optional(),
});

export default function Settings() {
  const { data: flock, isLoading } = useGetFlock();
  const updateMutation = useUpdateFlock();
  const queryClient = useQueryClient();

  const isBroiler = (flock as any)?.birdType === "broiler";

  const form = useForm<FlockInput>({
    resolver: zodResolver(flockSchema),
    defaultValues: {
      name: "", numberOfBirds: 0, startDate: "", profitMarginPct: 0.3,
      avgMarketEggPriceTray: 0, expectedSalePriceSpentHen: 0, endOfCycleWeek: 80,
      floorSpaceSqm: 0, feeders: 0, drinkers: 0, nestBoxes: 0,
      pricePerKgLiveWeightUgx: 7000, targetHarvestWeightG: 2000,
      breed: "isa_brown",
    }
  });

  useEffect(() => {
    if (flock) {
      form.reset({
        ...flock,
        startDate: flock.startDate ? new Date(flock.startDate).toISOString().split('T')[0] : "",
        pricePerKgLiveWeightUgx: (flock as any).pricePerKgLiveWeightUgx ?? 7000,
        targetHarvestWeightG: (flock as any).targetHarvestWeightG ?? 2000,
      } as any);
    }
  }, [flock, form]);

  const onSubmit = (data: FlockInput) => {
    updateMutation.mutate(
      { data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/flock"] });
          queryClient.invalidateQueries({ queryKey: ["/api/summary"] });
          queryClient.invalidateQueries({ queryKey: ["/api/flocks"] });
          queryClient.invalidateQueries({ queryKey: ["/api/active-flock"] });
          queryClient.invalidateQueries({ queryKey: ["/api/vaccination-schedule"] });
          alert("Settings updated successfully. Dashboard will recalculate.");
        }
      }
    );
  };

  if (isLoading) return <Layout><div className="p-8">Loading settings...</div></Layout>;

  return (
    <Layout>
      <div className="mb-8 border-b border-border pb-6 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
            <SettingsIcon className="w-8 h-8 text-muted-foreground" />
            Flock Configuration
          </h1>
          <p className="text-muted-foreground mt-2">These settings drive all projections and calculations.</p>
        </div>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-4xl space-y-8">
        
        {/* Core Config */}
        <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
          <h3 className="text-lg font-bold font-display mb-6 border-b border-border/50 pb-2">Core Parameters</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Field label="Flock Name">
              <input type="text" {...form.register("name")} className="input-styled" />
            </Field>
            <Field label="Initial Number of Birds">
              <input type="number" {...form.register("numberOfBirds")} className="input-styled" />
            </Field>
            <Field label="Start Date (Day 1)">
              <input type="date" {...form.register("startDate")} className="input-styled" />
            </Field>
            <Field label="End of Cycle (Weeks)">
              <input type="number" {...form.register("endOfCycleWeek")} className="input-styled" />
            </Field>
            {!isBroiler && (
              <Field label="Layer Breed">
                <select {...(form.register as any)("breed")} className="input-styled">
                  <option value="isa_brown">ISA Brown</option>
                  <option value="lohmann_sandy">LOHMANN Sandy</option>
                </select>
              </Field>
            )}
          </div>
        </div>

        {/* Financials */}
        <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
          <h3 className="text-lg font-bold font-display mb-6 border-b border-border/50 pb-2">Financial Targets</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Field label="Desired Profit Margin (Decimal e.g., 0.3 = 30%)">
              <input type="number" step="0.01" {...form.register("profitMarginPct")} className="input-styled" />
            </Field>
            {isBroiler ? (
              <>
                <Field label="Market Price per kg Live Weight (UGX)">
                  <input type="number" {...(form.register as any)("pricePerKgLiveWeightUgx")} className="input-styled" />
                </Field>
                <Field label="Target Harvest Weight (g)">
                  <input type="number" {...(form.register as any)("targetHarvestWeightG")} className="input-styled" />
                </Field>
              </>
            ) : (
              <>
                <Field label="Market Egg Price per Tray (UGX)">
                  <input type="number" {...form.register("avgMarketEggPriceTray")} className="input-styled" />
                </Field>
                <Field label="Expected Sale Price per Spent Hen (UGX)">
                  <input type="number" {...form.register("expectedSalePriceSpentHen")} className="input-styled" />
                </Field>
              </>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <button 
            type="submit"
            disabled={updateMutation.isPending}
            className="flex items-center gap-2 px-8 py-3 bg-primary text-primary-foreground rounded-xl font-bold shadow-lg shadow-primary/25 hover:shadow-xl hover:-translate-y-0.5 transition-all disabled:opacity-50 text-lg"
          >
            <Save className="w-5 h-5" />
            {updateMutation.isPending ? "Saving Changes..." : "Save Configuration"}
          </button>
        </div>

      </form>

      {/* Brand Assets */}
      <div className="max-w-4xl mt-8">
        <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
          <h3 className="text-lg font-bold font-display mb-1 border-b border-border/50 pb-2">Brand Assets</h3>
          <p className="text-sm text-muted-foreground mb-6 mt-3">Download the official farm logo for use on documents, labels, and marketing materials.</p>
          <div className="flex flex-col sm:flex-row gap-6">
            {/* Farm badge */}
            <div className="flex items-center gap-4 flex-1 p-4 rounded-xl border border-border bg-background/40">
              <img
                src={`${import.meta.env.BASE_URL}icons/icon-512.png`}
                alt="Stephens Poultry Farm Logo"
                className="w-20 h-20 rounded-full shadow-md border-2 border-border flex-shrink-0"
              />
              <div>
                <p className="font-semibold text-foreground">Farm Badge</p>
                <p className="text-xs text-muted-foreground mb-3">Stephens Poultry Farm circular seal</p>
                <a
                  href={`${import.meta.env.BASE_URL}icons/icon-512.png`}
                  download="StephensPoultryFarm-Logo.png"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl font-semibold text-xs shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download (PNG)
                </a>
              </div>
            </div>
            {/* PoultryPro logo */}
            <div className="flex items-center gap-4 flex-1 p-4 rounded-xl border border-border bg-background/40">
              <img
                src={`${import.meta.env.BASE_URL}images/poultrypro-logo.png`}
                alt="PoultryPro Logo"
                className="w-20 h-20 rounded-full shadow-md border-2 border-border flex-shrink-0"
              />
              <div>
                <p className="font-semibold text-foreground">PoultryPro Logo</p>
                <p className="text-xs text-muted-foreground mb-3">App brand mark — hen + growth chart icon</p>
                <a
                  href={`${import.meta.env.BASE_URL}images/poultrypro-logo.png`}
                  download="PoultryPro-Logo.png"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl font-semibold text-xs shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download (PNG)
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .input-styled {
          @apply w-full px-4 py-2.5 rounded-xl border border-border bg-background/50 focus:bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all;
        }
      `}</style>
    </Layout>
  );
}

function Field({ label, children }: { label: string, children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-foreground mb-2">{label}</label>
      {children}
    </div>
  );
}
