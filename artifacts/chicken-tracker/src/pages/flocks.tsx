import { useState } from "react";
import { Layout } from "@/components/layout";
import { useGetFlocks, useCreateFlock, useArchiveFlock, customFetch } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useFlock } from "@/lib/flock-context";
import { useAuth } from "@/lib/auth";
import { Layers, Plus, X, Loader2, Archive, CheckCircle2, ArrowRightLeft, Drumstick, Egg, ChevronRight, ArrowLeft, Trash2 } from "lucide-react";

type BirdType = "layer" | "broiler";
type LayerBreed = "isa_brown" | "lohmann_sandy";
type CreateStep = "choose-type" | "fill-details";

export default function FlocksPage() {
  const { data: flocks = [], isLoading } = useGetFlocks();
  const { activeFlock, switchFlock, isSwitching } = useFlock();
  const { canAdmin } = useAuth();
  const queryClient = useQueryClient();

  const createMutation = useCreateFlock();
  const archiveMutation = useArchiveFlock();

  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handlePermanentDelete = async (flock: { id: number; name: string }) => {
    if (!confirm(
      `⚠️ PERMANENTLY DELETE "${flock.name}"?\n\nThis will erase ALL records including daily entries, expenses, vaccinations, and sales. This cannot be undone.\n\nClick OK to confirm.`
    )) return;
    setDeletingId(flock.id);
    try {
      await customFetch(`/api/flocks/${flock.id}/permanent`, { method: "DELETE" });
      queryClient.invalidateQueries({ queryKey: ["/api/flocks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/active-flock"] });
    } catch {
      alert("Failed to delete flock. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const [showCreate, setShowCreate] = useState(false);
  const [createStep, setCreateStep] = useState<CreateStep>("choose-type");
  const [name, setName] = useState("");
  const [numberOfBirds, setNumberOfBirds] = useState("200");
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [birdType, setBirdType] = useState<BirdType | null>(null);
  const [breed, setBreed] = useState<LayerBreed>("isa_brown");
  const [createError, setCreateError] = useState("");

  const openCreate = () => {
    setCreateStep("choose-type");
    setBirdType(null);
    setBreed("isa_brown");
    setName("");
    setNumberOfBirds("200");
    setStartDate(new Date().toISOString().split("T")[0]);
    setCreateError("");
    setShowCreate(true);
  };

  const closeCreate = () => setShowCreate(false);

  const handleTypeSelect = (type: BirdType) => {
    setBirdType(type);
    setCreateStep("fill-details");
  };

  const handleCreate = () => {
    setCreateError("");
    if (!name.trim()) { setCreateError("Flock name is required."); return; }
    if (!startDate) { setCreateError("Start date is required."); return; }

    createMutation.mutate(
      { name: name.trim(), numberOfBirds: parseInt(numberOfBirds, 10) || 200, startDate, birdType: birdType!, breed: isBroiler ? undefined : breed },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/flocks"] });
          queryClient.invalidateQueries({ queryKey: ["/api/active-flock"] });
          closeCreate();
        },
        onError: (err) => setCreateError((err as Error).message || "Failed to create flock."),
      }
    );
  };

  const handleArchive = (id: number) => {
    if (!confirm("Archive this flock? It won't be deleted, but will be marked inactive.")) return;
    archiveMutation.mutate(id);
  };

  const isBroiler = birdType === "broiler";

  return (
    <Layout>
      <div className="mb-8 border-b border-border pb-6 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
            <Layers className="w-8 h-8 text-muted-foreground" />
            Manage Flocks
          </h1>
          <p className="text-muted-foreground mt-2">Switch between flocks or start a new batch.</p>
        </div>
        {canAdmin && (
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-sm"
          >
            <Plus className="w-4 h-4" />
            New Flock
          </button>
        )}
      </div>

      {/* ── Create modal ── */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeCreate} />
          <div className="relative bg-card rounded-2xl shadow-2xl border border-border w-full max-w-md z-10 overflow-hidden">

            {/* ── STEP 1: Choose bird type ── */}
            {createStep === "choose-type" && (
              <div>
                <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-border">
                  <div>
                    <h2 className="text-xl font-display font-bold text-foreground">New Flock</h2>
                    <p className="text-sm text-muted-foreground mt-0.5">What type of birds are you raising?</p>
                  </div>
                  <button onClick={closeCreate} className="p-2 rounded-xl hover:bg-muted text-muted-foreground transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 grid grid-cols-2 gap-4">
                  {/* Layer card */}
                  <button
                    type="button"
                    onClick={() => handleTypeSelect("layer")}
                    className="group flex flex-col items-center gap-4 p-6 rounded-2xl border-2 border-border hover:border-primary/50 hover:bg-primary/5 transition-all text-center cursor-pointer"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-emerald-100 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Egg className="w-9 h-9 text-emerald-600" />
                    </div>
                    <div>
                      <p className="font-bold text-foreground text-base">Layer</p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">Egg production · long-cycle birds</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                  </button>

                  {/* Broiler card */}
                  <button
                    type="button"
                    onClick={() => handleTypeSelect("broiler")}
                    className="group flex flex-col items-center gap-4 p-6 rounded-2xl border-2 border-border hover:border-orange-400 hover:bg-orange-50 transition-all text-center cursor-pointer"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-orange-100 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Drumstick className="w-9 h-9 text-orange-500" />
                    </div>
                    <div>
                      <p className="font-bold text-foreground text-base">Broiler</p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">Meat birds · 6–8 week cycle</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-orange-500 group-hover:translate-x-1 transition-all" />
                  </button>
                </div>
              </div>
            )}

            {/* ── STEP 2: Fill in flock details ── */}
            {createStep === "fill-details" && birdType && (
              <div>
                {/* Header with back button */}
                <div className={`px-6 pt-6 pb-4 border-b border-border ${isBroiler ? "bg-orange-50/60" : "bg-emerald-50/60"}`}>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setCreateStep("choose-type")}
                      className="p-1.5 rounded-lg hover:bg-white/80 text-muted-foreground transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isBroiler ? "bg-orange-100" : "bg-emerald-100"}`}>
                      {isBroiler
                        ? <Drumstick className="w-5 h-5 text-orange-500" />
                        : <Egg className="w-5 h-5 text-emerald-600" />
                      }
                    </div>
                    <div>
                      <h2 className="font-display font-bold text-foreground">
                        New {isBroiler ? "Broiler" : "Layer"} Flock
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {isBroiler ? "Meat birds · 6–8 week cycle" : "Egg production · long-cycle birds"}
                      </p>
                    </div>
                    <button onClick={closeCreate} className="ml-auto p-1.5 rounded-lg hover:bg-white/80 text-muted-foreground transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-foreground mb-1.5">Flock Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder={isBroiler ? "e.g. Broiler Batch Jan 2026" : "e.g. Flock B — Jan 2026"}
                      className={`w-full px-4 py-2.5 rounded-xl border focus:ring-2 outline-none bg-background text-sm transition-colors ${
                        isBroiler
                          ? "border-border focus:ring-orange-200 focus:border-orange-400"
                          : "border-border focus:ring-primary/20 focus:border-primary"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-foreground mb-1.5">Number of Birds</label>
                    <input
                      type="number"
                      value={numberOfBirds}
                      onChange={e => setNumberOfBirds(e.target.value)}
                      min="1"
                      className={`w-full px-4 py-2.5 rounded-xl border focus:ring-2 outline-none bg-background text-sm transition-colors ${
                        isBroiler
                          ? "border-border focus:ring-orange-200 focus:border-orange-400"
                          : "border-border focus:ring-primary/20 focus:border-primary"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-foreground mb-1.5">Start Date (Day 1)</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      className={`w-full px-4 py-2.5 rounded-xl border focus:ring-2 outline-none bg-background text-sm transition-colors ${
                        isBroiler
                          ? "border-border focus:ring-orange-200 focus:border-orange-400"
                          : "border-border focus:ring-primary/20 focus:border-primary"
                      }`}
                    />
                  </div>
                  {!isBroiler && (
                    <div>
                      <label className="block text-sm font-semibold text-foreground mb-1.5">Layer Breed</label>
                      <select
                        value={breed}
                        onChange={e => setBreed(e.target.value as LayerBreed)}
                        className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                      >
                        <option value="isa_brown">ISA Brown</option>
                        <option value="lohmann_sandy">LOHMANN Sandy</option>
                      </select>
                      <p className="text-xs text-muted-foreground mt-1">Dashboard and egg-production targets follow this breed.</p>
                    </div>
                  )}

                  {createError && (
                    <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{createError}</p>
                  )}

                  <div className="flex gap-3 pt-1">
                    <button
                      onClick={closeCreate}
                      className="flex-1 py-2.5 border border-border rounded-xl text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCreate}
                      disabled={createMutation.isPending}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-semibold shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 flex items-center justify-center gap-2 text-white ${
                        isBroiler
                          ? "bg-orange-500 hover:bg-orange-600"
                          : "bg-primary hover:bg-primary/90"
                      }`}
                    >
                      {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      {createMutation.isPending ? "Creating..." : `Create ${isBroiler ? "Broiler" : "Layer"} Flock`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Flocks list ── */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary/60" />
        </div>
      ) : flocks.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <Layers className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="mb-4">No flocks yet. Create one to get started.</p>
          {canAdmin && (
            <button onClick={openCreate} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm shadow-sm hover:shadow-md transition-all">
              <Plus className="w-4 h-4" /> New Flock
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {flocks.map(flock => {
            const isActive = activeFlock?.id === flock.id;
            const bt = (flock as any).birdType ?? "layer";
            const flockIsBroiler = bt === "broiler";
            return (
              <div
                key={flock.id}
                className={`bg-card rounded-2xl border shadow-sm p-5 flex items-center gap-4 transition-all ${
                  isActive
                    ? flockIsBroiler
                      ? "border-orange-300 shadow-orange-100"
                      : "border-primary/30 shadow-primary/10"
                    : "border-border"
                }`}
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  flockIsBroiler
                    ? isActive ? "bg-orange-100" : "bg-orange-50"
                    : isActive ? "bg-primary/10" : "bg-muted"
                }`}>
                  {flockIsBroiler
                    ? <Drumstick className={`w-5 h-5 ${isActive ? "text-orange-500" : "text-orange-400"}`} />
                    : <Egg className={`w-5 h-5 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                  }
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-foreground truncate">{flock.name}</h3>
                    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold ${
                      flockIsBroiler ? "bg-orange-50 text-orange-600" : "bg-emerald-50 text-emerald-600"
                    }`}>
                      {flockIsBroiler ? <Drumstick className="w-3 h-3" /> : <Egg className="w-3 h-3" />}
                      {flockIsBroiler ? "Broiler" : "Layer"}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    )}
                    {!flock.isActive && (
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 font-semibold">
                        <Archive className="w-3 h-3" /> Archived
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {flock.numberOfBirds.toLocaleString()} birds
                    {!flockIsBroiler && ` · ${(flock as any).breed === "lohmann_sandy" ? "LOHMANN Sandy" : "ISA Brown"}`}
                    {" · "}Started {new Date(flock.startDate).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {!isActive && flock.isActive && (
                    <button
                      onClick={() => switchFlock(flock.id)}
                      disabled={isSwitching}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Switch To
                    </button>
                  )}
                  {canAdmin && flock.isActive && (
                    <button
                      onClick={() => handleArchive(flock.id)}
                      disabled={archiveMutation.isPending}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border text-muted-foreground hover:text-destructive hover:border-destructive/30 hover:bg-destructive/5 transition-colors disabled:opacity-50"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Archive
                    </button>
                  )}
                  {canAdmin && !flock.isActive && (
                    <button
                      onClick={() => handlePermanentDelete({ id: flock.id, name: flock.name })}
                      disabled={deletingId === flock.id}
                      title="Permanently delete this flock and all its data"
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-destructive/30 text-destructive hover:bg-destructive hover:text-white transition-colors disabled:opacity-50"
                    >
                      {deletingId === flock.id
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Trash2 className="w-3.5 h-3.5" />
                      }
                      {deletingId === flock.id ? "Deleting..." : "Delete"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Layout>
  );
}
