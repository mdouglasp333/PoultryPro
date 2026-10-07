import { useEffect, useState } from "react";
import { BellRing, CheckCircle2, Loader2 } from "lucide-react";
import {
  type PushState,
  getPushState,
  enablePush,
  disablePush,
  sendTestPush,
} from "@/lib/push-notifications";

/** Slim bar under the Vaccination Calendar header to turn on phone reminders. */
export function PushReminderBar() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getPushState().then(setState).catch(() => setState("unsupported"));
  }, []);

  if (!state || state === "unsupported") return null;

  const run = async (action: () => Promise<PushState | void>, done?: string) => {
    setBusy(true);
    setMessage("");
    try {
      const next = await action();
      if (next) setState(next);
      if (done) setMessage(done);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (state === "blocked") {
    return (
      <div className="px-6 py-3 border-b border-border bg-muted/30 text-xs text-muted-foreground">
        Notifications are blocked for this app. To get vaccination reminders, allow notifications
        for it in your phone's settings, then reopen the app.
      </div>
    );
  }

  if (state === "off") {
    return (
      <div className="px-6 py-3 border-b border-border bg-primary/5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
        <div className="flex items-start gap-2 flex-1 text-sm">
          <BellRing className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
          <span>
            Get phone alerts for vaccinations, egg drops, unusual deaths, low feed and missed daily records — even when the app is closed.
          </span>
        </div>
        <button
          disabled={busy}
          onClick={() => run(enablePush, "Alerts are on. Tap “Send test” to check.")}
          className="flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BellRing className="w-3.5 h-3.5" />}
          Turn on alerts
        </button>
        {message && <p className="text-xs text-muted-foreground sm:basis-full">{message}</p>}
      </div>
    );
  }

  return (
    <div className="px-6 py-2.5 border-b border-border bg-green-50/60 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
      <span className="flex items-center gap-1.5 text-green-800 font-medium">
        <CheckCircle2 className="w-3.5 h-3.5" /> Farm alerts are on for this phone
      </span>
      <button
        disabled={busy}
        onClick={() =>
          run(async () => {
            const n = await sendTestPush();
            if (n === 0) throw new Error("Test not delivered. Try turning reminders off and on again.");
          }, "Test sent — it should arrive in a few seconds.")
        }
        className="text-primary font-semibold hover:underline disabled:opacity-60"
      >
        Send test
      </button>
      <button
        disabled={busy}
        onClick={() => run(disablePush, "Alerts turned off for this phone.")}
        className="text-muted-foreground hover:underline disabled:opacity-60"
      >
        Turn off
      </button>
      {busy && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
      {message && <span className="text-muted-foreground basis-full">{message}</span>}
    </div>
  );
}
