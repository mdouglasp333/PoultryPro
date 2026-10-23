import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { CheckCircle2, X } from "lucide-react";

type Moved = { id: number; date: string; amountUgx: number; notes: string | null; category: string; was: string; flock: string };
const DISMISS_KEY = "pp-regrouped-notice-dismissed";

/** One-off note listing old "Other"/"Utilities" expenses that were sorted into the new categories. */
export function RegroupedNotice() {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; } });
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["/api/expenses-regrouped"],
    queryFn: () => customFetch<Moved[]>("/api/expenses-regrouped"),
    enabled: !hidden,
    staleTime: 5 * 60_000,
  });
  if (hidden || !data || data.length === 0) return null;

  const counts = new Map<string, number>();
  for (const m of data) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
  const dismiss = () => { setHidden(true); try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ } };

  return (
    <div className="mb-6 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3">
          <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold">Expense categories are now grouped (Feed, Health, Utilities…)</p>
            <p className="text-muted-foreground mt-0.5">
              {data.length} older “Other” / “Utilities” entr{data.length === 1 ? "y was" : "ies were"} moved to a better category, based on their notes:{" "}
              {[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} (${n})`).join(", ")}.
              {" "}If one looks wrong, edit it and pick the right category.
            </p>
            <button onClick={() => setOpen(o => !o)} className="mt-2 text-xs font-semibold text-primary hover:underline">
              {open ? "Hide the list" : "See what moved"}
            </button>
          </div>
        </div>
        <button onClick={dismiss} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
      </div>
      {open && (
        <div className="mt-3 max-h-72 overflow-y-auto rounded-xl border border-border divide-y divide-border text-xs">
          {data.map(m => (
            <div key={m.id} className="flex items-center gap-3 px-3 py-2">
              <span className="w-20 flex-shrink-0 text-muted-foreground">{m.date}</span>
              <span className="flex-1 min-w-0 truncate">{m.notes || "—"} <span className="text-muted-foreground">· {m.flock}</span></span>
              <span className="text-muted-foreground line-through">{m.was}</span>
              <span className="font-semibold">→ {m.category}</span>
              <span className="w-20 text-right tabular-nums">{m.amountUgx.toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
