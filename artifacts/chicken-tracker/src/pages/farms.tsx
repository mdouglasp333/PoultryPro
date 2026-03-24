import { useState } from "react";
import { Layout } from "@/components/layout";
import { Building2, Plus, X, Loader2 } from "lucide-react";

interface Farm {
  id: number;
  name: string;
  slug: string;
  createdAt: string;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  return res;
}

export default function FarmsPage() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  // Fetch farms on mount
  useState(() => {
    apiFetch("/api/farms")
      .then(r => r.json())
      .then((data: Farm[]) => { setFarms(data); setIsLoading(false); })
      .catch(() => { setError("Failed to load farms."); setIsLoading(false); });
  });

  const handleCreate = async () => {
    setCreateError("");
    if (!newName.trim()) { setCreateError("Farm name is required."); return; }
    if (!newSlug.trim()) { setCreateError("Farm slug is required."); return; }

    setCreating(true);
    try {
      const res = await apiFetch("/api/farms", {
        method: "POST",
        body: JSON.stringify({ name: newName.trim(), slug: newSlug.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        setCreateError(data.error || "Failed to create farm.");
        return;
      }
      const farm: Farm = await res.json();
      setFarms(prev => [...prev, farm]);
      setShowCreate(false);
      setNewName(""); setNewSlug("");
    } catch {
      setCreateError("Network error.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Layout>
      <div className="mb-8 border-b border-border pb-6 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
            <Building2 className="w-8 h-8 text-muted-foreground" />
            Farm Management
          </h1>
          <p className="text-muted-foreground mt-2">Platform-level: manage all farms on the system.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-sm"
        >
          <Plus className="w-4 h-4" />
          New Farm
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowCreate(false)} />
          <div className="relative bg-card rounded-2xl shadow-2xl border border-border w-full max-w-md p-6 z-10">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold">New Farm</h2>
                <p className="text-xs text-muted-foreground">Create a new tenant farm</p>
              </div>
              <button onClick={() => setShowCreate(false)} className="ml-auto p-1.5 rounded-lg hover:bg-muted text-muted-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Farm Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="e.g. Nakato Poultry Farm"
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1.5">Slug (URL identifier)</label>
                <input
                  type="text"
                  value={newSlug}
                  onChange={e => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                  placeholder="e.g. nakato-farm"
                  className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background text-sm font-mono"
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
                  disabled={creating}
                  className="flex-1 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {creating ? "Creating..." : "Create Farm"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Farms list */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary/60" />
        </div>
      ) : error ? (
        <p className="text-center text-destructive py-10">{error}</p>
      ) : farms.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <Building2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>No farms found. Create one above.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {farms.map(farm => (
            <div key={farm.id} className="bg-card rounded-2xl border border-border shadow-sm p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center flex-shrink-0">
                <Building2 className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-foreground">{farm.name}</h3>
                <p className="text-sm text-muted-foreground font-mono mt-0.5">/{farm.slug}</p>
              </div>
              <div className="text-xs text-muted-foreground flex-shrink-0">
                ID #{farm.id}
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
