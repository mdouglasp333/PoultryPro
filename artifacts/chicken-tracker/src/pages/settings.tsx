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

const SPF_LOGO = `${import.meta.env.BASE_URL}images/spf-logo.png`;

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
});

export default function Settings() {
  const { data: flock, isLoading } = useGetFlock();
  const updateMutation = useUpdateFlock();
  const queryClient = useQueryClient();

  const form = useForm<FlockInput>({
    resolver: zodResolver(flockSchema),
    defaultValues: {
      name: "", numberOfBirds: 0, startDate: "", profitMarginPct: 0.3,
      avgMarketEggPriceTray: 0, expectedSalePriceSpentHen: 0, endOfCycleWeek: 80,
      floorSpaceSqm: 0, feeders: 0, drinkers: 0, nestBoxes: 0
    }
  });

  useEffect(() => {
    if (flock) {
      form.reset({
        ...flock,
        startDate: flock.startDate ? new Date(flock.startDate).toISOString().split('T')[0] : ""
      });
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
          </div>
        </div>

        {/* Financials */}
        <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
          <h3 className="text-lg font-bold font-display mb-6 border-b border-border/50 pb-2">Financial Targets</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Field label="Desired Profit Margin (Decimal e.g., 0.3 = 30%)">
              <input type="number" step="0.01" {...form.register("profitMarginPct")} className="input-styled" />
            </Field>
            <Field label="Market Egg Price per Tray (UGX)">
              <input type="number" {...form.register("avgMarketEggPriceTray")} className="input-styled" />
            </Field>
            <Field label="Expected Sale Price per Spent Hen (UGX)">
              <input type="number" {...form.register("expectedSalePriceSpentHen")} className="input-styled" />
            </Field>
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

      {/* ── Farm Logo Download ── */}
      <div className="max-w-4xl mt-8">
        <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
          <h3 className="text-lg font-bold font-display mb-1">Farm Logo</h3>
          <p className="text-sm text-muted-foreground mb-5">Official Stephens Poultry Farm logo — use on documents, signage, or print materials.</p>
          <div className="flex items-center gap-6">
            <img
              src={SPF_LOGO}
              alt="Stephens Poultry Farm Logo"
              className="w-28 h-28 object-contain rounded-xl border border-border shadow-sm bg-white p-1"
            />
            <div className="flex flex-col gap-3">
              <p className="text-xs text-muted-foreground leading-relaxed">
                Circular emblem · Forest green &amp; gold · Est. 2026<br />
                Format: PNG · High resolution
              </p>
              <a
                href={SPF_LOGO}
                download="Stephens_Poultry_Farm_Logo.png"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium text-sm shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all w-fit"
              >
                <Download className="w-4 h-4" />
                Download Logo
              </a>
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
