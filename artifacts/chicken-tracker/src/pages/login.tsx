import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { Eye, EyeOff, Loader2, AlertCircle, WifiOff } from "lucide-react";
import { APP_NAME, POULTRYPRO_LOGO, lastFarmOnThisPhone } from "@/lib/farm-branding";

// The farm this phone last signed in to, so people see their own farm here.
const lastFarm = lastFarmOnThisPhone();

async function gatherDebugInfo(): Promise<string> {
  const lines: string[] = [];
  lines.push(`online: ${navigator.onLine}`);
  lines.push(`origin: ${location.origin}`);
  lines.push(`path: ${location.pathname}`);

  // localStorage
  try {
    const ls = localStorage.getItem("spf_offline_auth");
    lines.push(`ls: ${ls ? "HAS DATA" : "empty"}`);
  } catch (e: any) {
    lines.push(`ls: ERROR ${e.message}`);
  }

  // IndexedDB
  try {
    const result = await new Promise<string>((resolve) => {
      const req = indexedDB.open("spf-auth-db", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("session")) {
          req.result.createObjectStore("session");
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("session")) { resolve("no store"); return; }
        const tx = db.transaction("session", "readonly");
        const r2 = tx.objectStore("session").get("auth");
        r2.onsuccess = () => resolve(r2.result ? "HAS DATA" : "empty");
        r2.onerror   = () => resolve("idb-read-err");
      };
      req.onerror = () => resolve(`idb-open-err: ${req.error?.message}`);
    });
    lines.push(`idb: ${result}`);
  } catch (e: any) {
    lines.push(`idb: ERROR ${e.message}`);
  }

  // SW cache
  if ("caches" in window) {
    try {
      const cache = await caches.open("spf-v6");
      const keys  = await cache.keys();
      const meKey = keys.find(k => k.url.includes("/api/auth/me"));
      lines.push(`sw-cache: ${meKey ? "HAS /api/auth/me" : `no me (${keys.length} entries)`}`);
    } catch (e: any) {
      lines.push(`sw-cache: ERROR ${e.message}`);
    }
  } else {
    lines.push("sw-cache: API not available");
  }

  // SW registration
  if ("serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
    lines.push(`sw-reg: ${reg ? `scope=${reg.scope}` : "none"}`);
  } else {
    lines.push("sw-reg: not supported");
  }

  return lines.join(" | ");
}

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername]     = useState("");
  const [password, setPassword]     = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError]           = useState("");
  const [loading, setLoading]       = useState(false);
  const [isOnline, setIsOnline]     = useState(navigator.onLine);
  const [debugInfo, setDebugInfo]   = useState<string | null>(null);

  useEffect(() => {
    const goOnline  = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setDebugInfo(null);
    setLoading(true);
    try {
      await login(username, password);
    } catch (err: any) {
      setError(err.message || "Login failed");
      // Always collect debug info on failure so we can diagnose
      const info = await gatherDebugInfo();
      setDebugInfo(info);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo / Header */}
        <div className="text-center mb-8">
          <div className="w-20 h-20 rounded-full overflow-hidden mx-auto mb-4 shadow-lg shadow-primary/20">
            <img src={lastFarm?.logo ?? POULTRYPRO_LOGO} alt={`${lastFarm?.name ?? APP_NAME} logo`} className="w-full h-full object-cover" />
          </div>
          <h1 className="text-2xl font-display font-bold text-foreground uppercase">{lastFarm?.name ?? APP_NAME}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {lastFarm ? `Farm management by ${APP_NAME}` : "Poultry farm management"}
          </p>
        </div>

        {/* Offline notice */}
        {!isOnline && (
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 mb-4 text-sm">
            <WifiOff className="w-4 h-4 flex-shrink-0 text-amber-600" />
            <span>
              <strong>You're offline.</strong> Sign in with your last-used credentials to continue.
            </span>
          </div>
        )}

        {/* Card */}
        <div className="bg-card border border-border rounded-2xl p-7 shadow-lg shadow-black/5">
          <h2 className="text-lg font-display font-semibold text-foreground mb-6">Sign In</h2>

          {error && (
            <div className="bg-destructive/10 text-destructive border border-destructive/20 rounded-xl px-4 py-3 mb-4 text-sm space-y-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
              {debugInfo && (
                <div className="text-[10px] font-mono text-destructive/70 break-all border-t border-destructive/20 pt-2">
                  {debugInfo}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                placeholder="Enter your username"
                autoComplete="username"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-2.5 pr-11 rounded-xl border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-background"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#08544a] hover:bg-[#0a6357] text-white rounded-xl font-medium shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:translate-y-0 flex items-center justify-center gap-2"
            >
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</> : "Sign In"}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">Contact your administrator if you need access.</p>
      </div>
    </div>
  );
}
