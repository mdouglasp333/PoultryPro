import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type UserRole = "superadmin" | "admin" | "manager" | "user";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  displayName: string | null;
  farmId: number | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refetch: () => void;
  canEdit: boolean;
  canAdmin: boolean;
  isSuperAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const OFFLINE_CACHE_KEY = "spf_offline_auth";
const SW_CACHE_NAME = "spf-v2";

async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface OfflineCache {
  user: AuthUser;
  passwordHash: string;
}

function loadCache(): OfflineCache | null {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.user?.id || !parsed?.user?.username) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCache(user: AuthUser, passwordHash: string) {
  try {
    localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify({ user, passwordHash }));
  } catch {
    // storage full or unavailable
  }
}

function clearCache() {
  try {
    localStorage.removeItem(OFFLINE_CACHE_KEY);
  } catch { /* ignore */ }
}

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  return res;
}

/** Read the last good /api/auth/me response directly from the SW cache. */
async function readUserFromSWCache(): Promise<AuthUser | null> {
  if (!("caches" in window)) return null;
  try {
    const cache = await caches.open(SW_CACHE_NAME);
    // Try both with and without origin prefix
    const candidates = [
      `${location.origin}${BASE}/api/auth/me`,
      `${BASE}/api/auth/me`,
      "/api/auth/me",
    ];
    for (const url of candidates) {
      const res = await cache.match(url);
      if (res) {
        const data = await res.clone().json();
        if (data?.id && data?.username) return data as AuthUser;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Resolve the best available offline user from localStorage or SW cache. */
async function resolveOfflineUser(): Promise<AuthUser | null> {
  const ls = loadCache();
  if (ls) return ls.user;
  return readUserFromSWCache();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchMe = async () => {
    // Device reports offline — use best available cached identity
    if (!navigator.onLine) {
      setUser(await resolveOfflineUser());
      setIsLoading(false);
      return;
    }

    try {
      const res = await apiFetch("/api/auth/me");

      if (res.ok) {
        const data: AuthUser = await res.json();
        setUser(data);
        // Keep localStorage cache fresh; preserve stored password hash if any
        const existing = loadCache();
        saveCache(data, existing?.passwordHash ?? "");

      } else if (res.status === 401 || res.status === 403) {
        // Server explicitly rejected the session
        setUser(null);

      } else {
        // 503 from SW (offline) or unexpected server error — restore cached identity
        setUser(await resolveOfflineUser());
      }
    } catch {
      // Network totally unreachable (TypeError etc.)
      setUser(await resolveOfflineUser());
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchMe(); }, []);

  /**
   * Verify credentials offline.
   * Layer 1: localStorage (full hash check if hash exists).
   * Layer 2: SW cache of /api/auth/me (username match + stores hash for next time).
   */
  const verifyOffline = async (username: string, password: string): Promise<void> => {
    // --- Layer 1: localStorage ---
    const ls = loadCache();
    if (ls) {
      if (ls.user.username.toLowerCase() !== username.toLowerCase()) {
        throw new Error("Incorrect username or password.");
      }
      if (ls.passwordHash) {
        const hash = await hashPassword(password);
        if (hash !== ls.passwordHash) {
          throw new Error("Incorrect username or password.");
        }
      }
      // No hash stored yet (cache built from session) — username match is enough
      setUser(ls.user);
      return;
    }

    // --- Layer 2: SW cache ---
    const swUser = await readUserFromSWCache();
    if (swUser) {
      if (swUser.username.toLowerCase() !== username.toLowerCase()) {
        throw new Error("Incorrect username or password.");
      }
      // Store password hash now so future offline logins can verify fully
      const hash = await hashPassword(password);
      saveCache(swUser, hash);
      setUser(swUser);
      return;
    }

    // --- Nothing found ---
    throw new Error(
      "Offline access requires signing in at least once while connected. Please connect to the internet and sign in."
    );
  };

  const login = async (username: string, password: string) => {
    if (!navigator.onLine) {
      return verifyOffline(username, password);
    }

    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });

      if (res.ok) {
        const data: AuthUser = await res.json();
        const hash = await hashPassword(password);
        saveCache(data, hash);
        setUser(data);

      } else if (res.status === 400 || res.status === 401 || res.status === 403) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Incorrect username or password.");

      } else {
        // SW returned 503 (offline) or other non-auth error — try offline
        return verifyOffline(username, password);
      }

    } catch (err: any) {
      if (err instanceof TypeError || err?.name === "TypeError") {
        return verifyOffline(username, password);
      }
      throw err;
    }
  };

  const logout = async () => {
    if (navigator.onLine) {
      try {
        await apiFetch("/api/auth/logout", { method: "POST" });
      } catch {
        // network error — still clear local session
      }
    }
    clearCache();
    setUser(null);
  };

  const isSuperAdmin = user?.role === "superadmin";
  const canEdit = user?.role === "admin" || user?.role === "manager" || user?.role === "superadmin";
  const canAdmin = user?.role === "admin" || user?.role === "superadmin";

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user, login, logout, refetch: fetchMe, canEdit, canAdmin, isSuperAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
