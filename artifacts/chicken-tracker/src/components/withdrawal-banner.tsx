import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { AlertTriangle } from "lucide-react";

export function WithdrawalBanner() {
  const [location] = useLocation();
  const [status, setStatus] = useState<any>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/treatments/active-status", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [location]);

  if (!status?.active || !location.startsWith("/egg-sales")) return null;

  return (
    <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-2xl p-4 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="font-semibold">
          Withdrawal period active: {status.medicine}
        </p>
        <p className="text-sm">
          Egg sales for this flock should be restricted until{" "}
          {new Date(status.withdrawalEndDate + "T00:00:00").toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })}
          . Sales can still be recorded, but use caution.
        </p>
      </div>
      <Link
        href="/treatments"
        className="text-sm font-semibold px-3 py-1.5 bg-red-600 text-white rounded-full whitespace-nowrap"
      >
        View treatments
      </Link>
    </div>
  );
}
