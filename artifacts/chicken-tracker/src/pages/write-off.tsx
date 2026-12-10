import { useState } from "react";
import { X, Gift, RotateCcw } from "lucide-react";
import { useQueryClient } from "@workspace/api-client-react";

// ── Helpers ───────────────────────────────────────────────────────────────────
// The sale objects come from the generated API client, whose types don't know
// about the write-off fields yet, so we read them defensively.
export function getWrittenOff(sale: object): number {
  const v = (sale as { writtenOffUgx?: number | string | null }).writtenOffUgx;
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function getWriteOffReason(sale: object): string | null {
  const v = (sale as { writeOffReason?: string | null }).writeOffReason;
  return v && v.trim() ? v.trim() : null;
}

async function postJson(path: string, body: Record<string, unknown>) {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string })?.error ?? "Request failed");
  return data;
}

// ── Confirmation modal ────────────────────────────────────────────────────────
interface WriteOffModalProps {
  mode: "forgive" | "undo";
  title: string;
  description: string;
  /** API path without the /api prefix, e.g. /egg-sales/12/write-off */
  endpoint: string;
  onClose: () => void;
}

export function WriteOffModal({ mode, title, description, endpoint, onClose }: WriteOffModalProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await postJson(endpoint, mode === "forgive" ? { reason: reason.trim() || undefined } : {});
      // Refresh every list, card and balance on screen.
      await queryClient.invalidateQueries();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const isForgive = mode === "forgive";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2 font-bold text-lg">
            {isForgive ? <Gift className="w-5 h-5 text-primary" /> : <RotateCcw className="w-5 h-5 text-primary" />}
            {title}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{description}</p>

          {isForgive && (
            <div>
              <label className="block text-sm font-semibold mb-1.5">Reason (optional)</label>
              <textarea
                value={reason}
                onChange={e => setReason(e.target.value)}
                rows={2}
                placeholder="e.g. Customer could not pay, goodwill gesture"
                className="w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
              />
            </div>
          )}

          {isForgive && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2 text-xs">
              No money is added to your cash. The debt is simply removed from the customer's balance, and the sale stays
              on record as "written off". You can undo this later.
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">{error}</div>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={submit}
              className="flex-1 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {busy ? "Saving…" : isForgive ? "Forgive Debt" : "Undo Write-off"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
