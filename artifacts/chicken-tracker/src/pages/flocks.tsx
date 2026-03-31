import { useState } from "react";
import { Layout } from "@/components/layout";
import { useGetFlocks, useCreateFlock, useArchiveFlock } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useFlock } from "@/lib/flock-context";
import { useAuth } from "@/lib/auth";
import { Layers, Plus, X, Loader2, Archive, CheckCircle2, ArrowRightLeft, Flame, Egg } from "lucide-react";

export default function FlocksPage() {
  const { data: flocks = [], isLoading } = useGetFlocks();
  const { activeFlock, switchFlock, isSwitching } = useFlock();
  const { canAdmin } = useAuth();
  const queryClient = useQueryClient();

  const createMutation = useCreateFlock();
  const archiveMutation = useArchiveFlock();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [numberOfBirds, setNumberOfBirds] = useState("200");
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [birdType, setBirdType] = useState<"layer" | "broiler">("layer");
  const [createError, setCreateError] = useState("");

  const handleCreate = () => {
    setCreateError("");
    if (!name.trim()) { setCreateError("Flock name is required."); return; }
    if (!startDate) { setCreateError("Start date is required."); return; }

    createMutation.mutate(
      { name: name.trim(), numberOfBirds: parseInt(numberOfBirds, 10) || 200, startDate, birdType } as any,
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/flocks"] });
          queryClient.invalidateQueries({ queryKey: ["/api/active-flock"] });
          setShowCreate(false);
          setName(""); setNumberOfBirds("200"); setBirdType("layer");
          setStartDate(new Date().toISOString().split("T")[0]);
        },
        onError: (err) => setCreateError(err.message || "Failed to create flock."),
      }
    );
  };

  const handleArchive = (id: number) => {
    if (!confirm("Archive this flock? It won't be deleted, but will be marked inactive.")) return;
    archiveMutation.mutate(id);
  };

  return (
    <Layout>
      <div className="mb-8 border-b border-border pb-6 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
            <Layers className="w-8 h-8 text-muted-foreground" />
            Manage Flocks
          </h1>
          <p className="text-muted-foreground mt-2">Switch between flocks or create a new batch.</p>
        </div>
        {canAdmin && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-sm"
          >
            <Plus className="w-4 h-4" />
            New Flock
          </button>
        )}
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowCreate(false)} />
          <div className="relative bg-card rounded-2xl shadow-2xl border border-border w-full max-w-md p-6 z-10">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Layers className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold">New Flock</h2>
                <p className="text-xs text-muted-foreground">Start tracking a new batch of birds</p>
              </div>
              <button onClick={() => setShowCreate(false)} className="ml-auto p-1.5 rounded-lg hover:bg-muted text-muted-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Bird type selector */}
              <div>
                <label className="block text-sm font-semibold text-foreground mb-2">Bird Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {(["layer", "broiler"] as const).map(type => {
                    const isActive = birdType === type;
                    const Icon = type === "broiler" ? Flame : Egg;
                    const label = type === "broiler" ? "Broiler" : "Layer";
                    const sub = type === "broiler" ? "Meat birds · 6–8 weeks" : "Egg production · long cycle";
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setBirdType(type)}
                        className={`flex flex-col items-start gap-1 p-3 rounded-xl border-2 text-left transition-all ${
                          isActive
                            ? type === "broiler"
                              ? "border-orange-500 bg-orange-50 text-orange-700"
                              : "border-primary bg-primary/5 text-primary"
                            : "border-border hover:border-muted-foreground/40 text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4" />
                          <span className="font-semibold text-sm">{label}</span>
                        </div>
                        <span className="text-xs opacity-70">{sub}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Flock Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder={birdType === "broiler" ? "e.g. Broiler Batch Jan 2026" : "e.g. Flock B — Batch Jan 2026"}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Number of Birds</label>
                <input
                  type="number"
                  value={numberOfBirds}
                  onChange={e => setNumberOfBirds(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Start Date (Day 1)</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                />
              </div>

              {createError && (
                <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{createError}</p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowCreate(false)}
                  className="flex-1 py-2.5 border border-border rounded-xl text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreate}
                  disabled={createMutation.isPending}
                  className="flex-1 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {createMutation.isPending ? "Creating..." : "Create Flock"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Flocks list */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary/60" />
        </div>
      ) : flocks.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <Layers className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>No flocks found. Create one to get started.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {flocks.map(flock => {
            const isActive = activeFlock?.id === flock.id;
            return (
              <div
                key={flock.id}
                className={`bg-card rounded-2xl border shadow-sm p-5 flex items-center gap-4 transition-all ${
                  isActive ? "border-primary/30 shadow-primary/10" : "border-border"
                }`}
              >
                {(() => {
                  const bt = (flock as any).birdType ?? "layer";
                  const isBroiler = bt === "broiler";
                  return (
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      isBroiler ? "bg-orange-100" : isActive ? "bg-primary/10" : "bg-muted"
                    }`}>
                      {isBroiler
                        ? <Flame className={`w-5 h-5 ${isActive ? "text-orange-500" : "text-orange-400"}`} />
                        : <Egg className={`w-5 h-5 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                      }
                    </div>
                  );
                })()}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-foreground truncate">{flock.name}</h3>
                    {(() => {
                      const bt = (flock as any).birdType ?? "layer";
                      return (
                        <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold ${
                          bt === "broiler"
                            ? "bg-orange-50 text-orange-600"
                            : "bg-emerald-50 text-emerald-600"
                        }`}>
                          {bt === "broiler" ? <Flame className="w-3 h-3" /> : <Egg className="w-3 h-3" />}
                          {bt === "broiler" ? "Broiler" : "Layer"}
                        </span>
                      );
                    })()}
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        Active
                      </span>
                    )}
                    {!flock.isActive && (
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 font-semibold">
                        <Archive className="w-3 h-3" />
                        Archived
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {flock.numberOfBirds.toLocaleString()} birds · Started {new Date(flock.startDate).toLocaleDateString()}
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
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Layout>
  );
}
