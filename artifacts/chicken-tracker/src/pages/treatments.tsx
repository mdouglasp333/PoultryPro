import { useEffect, useState } from "react";
import { Layout } from "@/components/layout";
import { AlertTriangle, CheckCircle2, Pill, Trash2, Pencil, X, ChevronDown, ChevronUp } from "lucide-react";

const MEDICINES = [
  { name: "Amprolium (Anticoccidial)", days: 7 },
  { name: "Oxytetracycline", days: 7 },
  { name: "Tylosin", days: 7 },
  { name: "Doxycycline", days: 7 },
  { name: "Enrofloxacin", days: 7 },
  { name: "Chlortetracycline", days: 7 },
  { name: "Ivermectin", days: 7 },
  { name: "Vitamin / Electrolyte Supplement", days: 0 },
  { name: "Other (enter withdrawal days manually)", days: null },
];

interface Treatment {
  id: number;
  medicine: string;
  treatmentDate: string;
  withdrawalDays: number;
  withdrawalEndDate: string;
  reason?: string | null;
  birdsTreated?: number | null;
  dose?: string | null;
  route?: string | null;
  costUgx?: number | null;
  notes?: string | null;
}

const today = () => new Date().toISOString().split("T")[0];

function formatDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const emptyForm = {
  medicine: "",
  withdrawalDays: "",
  treatmentDate: "",
  reason: "",
  birdsTreated: "",
  dose: "",
  route: "",
  notes: "",
};

export default function TreatmentsPage() {
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [active, setActive] = useState<any>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });

  async function load() {
    try {
      const [tRes, sRes] = await Promise.all([
        fetch("/api/treatments", { credentials: "include" }),
        fetch("/api/treatments/active-status", { credentials: "include" }),
      ]);
      if (tRes.ok) setTreatments(await tRes.json());
      if (sRes.ok) setActive(await sRes.json());
    } catch {
      setError("Could not load treatment records.");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function onMedicineChange(name: string) {
    const preset = MEDICINES.find((m) => m.name === name);
    setForm((f) => ({
      ...f,
      medicine: name,
      withdrawalDays: preset?.days != null ? String(preset.days) : f.withdrawalDays,
    }));
  }

  function withdrawalEndDate() {
    if (!form.treatmentDate) return "";
    const d = new Date(form.treatmentDate + "T00:00:00");
    d.setDate(d.getDate() + Number(form.withdrawalDays || 0));
    return d.toISOString().split("T")[0];
  }

  function startEdit(t: Treatment) {
    setEditingId(t.id);
    setForm({
      medicine: t.medicine,
      withdrawalDays: String(t.withdrawalDays),
      treatmentDate: t.treatmentDate,
      reason: t.reason ?? "",
      birdsTreated: t.birdsTreated ? String(t.birdsTreated) : "",
      dose: t.dose ?? "",
      route: t.route ?? "",
      notes: t.notes ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.medicine) {
      setError("Choose or enter a medicine.");
      return;
    }
    if (!form.treatmentDate) {
      setError("Choose the treatment date.");
      return;
    }
    setSaving(true);
    try {
      const url = editingId ? `/api/treatments/${editingId}` : "/api/treatments";
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          treatmentDate: form.treatmentDate,
          medicine: form.medicine,
          reason: form.reason || undefined,
          birdsTreated: form.birdsTreated ? Number(form.birdsTreated) : undefined,
          dose: form.dose || undefined,
          route: form.route || undefined,
          withdrawalDays: Number(form.withdrawalDays || 0),
          notes: form.notes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save treatment.");
        return;
      }
      setEditingId(null);
      setForm({ ...emptyForm });
      await load();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number) {
    if (!confirm("Delete this treatment record?")) return;
    await fetch(`/api/treatments/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (editingId === id) cancelEdit();
    await load();
  }

  const medicineInList = MEDICINES.some((m) => m.name === form.medicine);

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <Pill className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold">Treatment Records</h1>
            <p className="text-sm text-muted-foreground">
              Record medicines and withdrawal periods for the active flock.
            </p>
          </div>
        </div>

        {active?.active && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Withdrawal period active: {active.medicine}
              </p>
              <p className="text-sm">
                Egg sales should be restricted until {formatDate(active.withdrawalEndDate)}
                {active.daysRemaining === 1 ? " (1 day left)" : ` (${active.daysRemaining} days left)`}.
              </p>
            </div>
          </div>
        )}

        <form
          onSubmit={submit}
          className="bg-card border border-border rounded-2xl p-5 space-y-4"
        >
          {editingId && (
            <div className="flex items-center justify-between bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-2.5 text-sm">
              <span>Editing an existing treatment record.</span>
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex items-center gap-1 font-semibold hover:underline"
              >
                <X className="w-4 h-4" /> Cancel
              </button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Medicine *</label>
              <select
                value={form.medicine}
                onChange={(e) => onMedicineChange(e.target.value)}
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background text-muted-foreground"
              >
                <option value="">Select medicine</option>
                {!medicineInList && form.medicine && (
                  <option value={form.medicine}>{form.medicine}</option>
                )}
                {MEDICINES.map((m) => (
                  <option key={m.name} value={m.name}>{m.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                Egg withdrawal days *
              </label>
              <input
                type="number"
                min={0}
                value={form.withdrawalDays}
                onChange={(e) => setForm((f) => ({ ...f, withdrawalDays: e.target.value }))}
                placeholder="e.g. 7"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background placeholder:text-muted-foreground/60"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Treatment date *</label>
              <input
                type="date"
                value={form.treatmentDate}
                onChange={(e) => setForm((f) => ({ ...f, treatmentDate: e.target.value }))}
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Withdrawal ends</label>
              <input
                type="date"
                value={withdrawalEndDate()}
                readOnly
                placeholder="Select a treatment date"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-muted placeholder:text-muted-foreground/60"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Reason / diagnosis</label>
              <input
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="e.g. Coccidiosis"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background placeholder:text-muted-foreground/60"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Birds treated</label>
              <input
                type="number"
                min={0}
                value={form.birdsTreated}
                onChange={(e) => setForm((f) => ({ ...f, birdsTreated: e.target.value }))}
                placeholder="e.g. 200"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background placeholder:text-muted-foreground/60"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Dose</label>
              <input
                value={form.dose}
                onChange={(e) => setForm((f) => ({ ...f, dose: e.target.value }))}
                placeholder="e.g. 1 ml per litre"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background placeholder:text-muted-foreground/60"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">How given</label>
              <input
                value={form.route}
                onChange={(e) => setForm((f) => ({ ...f, route: e.target.value }))}
                placeholder="e.g. Drinking water"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background placeholder:text-muted-foreground/60"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold mb-1.5">Notes</label>
              <input
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="e.g. Follow up in 3 days"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background placeholder:text-muted-foreground/60"
              />
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-sm">
            Withdrawal days are auto-filled from standard guidance. Always confirm the
            exact medicine label or your veterinarian’s instruction before selling eggs.
            Record the medicine cost under Expenses.
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {saving
              ? "Saving…"
              : editingId
                ? "Update Treatment Record"
                : "Save Treatment Record"}
          </button>
        </form>

        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <button
            onClick={() => setShowHistory((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-muted/50 transition-colors"
          >
            <span className="font-semibold">
              Treatment history ({treatments.length})
            </span>
            {showHistory ? (
              <ChevronUp className="w-5 h-5 text-muted-foreground" />
            ) : (
              <ChevronDown className="w-5 h-5 text-muted-foreground" />
            )}
          </button>

          {showHistory && (
            <div className="px-5 pb-5">
              {treatments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No treatment records yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground border-b border-border">
                        <th className="py-2 pr-3 font-semibold">Date</th>
                        <th className="py-2 pr-3 font-semibold">Medicine</th>
                        <th className="py-2 pr-3 font-semibold">Withdrawal ends</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {treatments.map((t) => {
                        const isActive = t.withdrawalEndDate >= today();
                        return (
                          <tr key={t.id} className="border-b border-border/60 last:border-0">
                            <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(t.treatmentDate)}</td>
                            <td className="py-2.5 pr-3">{t.medicine}</td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(t.withdrawalEndDate)}</td>
                            <td className="py-2.5 pr-3">
                              {isActive ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                                  <AlertTriangle className="w-3 h-3" /> Active
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                                  <CheckCircle2 className="w-3 h-3" /> Completed
                                </span>
                              )}
                            </td>
                            <td className="py-2.5">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  onClick={() => startEdit(t)}
                                  className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors"
                                  aria-label="Edit treatment"
                                  title="Edit"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => remove(t.id)}
                                  className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                                  aria-label="Delete treatment"
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
