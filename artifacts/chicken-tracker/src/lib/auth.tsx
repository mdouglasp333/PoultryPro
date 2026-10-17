import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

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
const SW_CACHE_NAME = "spf-v6";

// ─── IndexedDB auth cache ────────────────────────────────────────────────────
const IDB_NAME    = "spf-auth-db";
const IDB_STORE   = "session";
const IDB_VERSION = 1;
const IDB_KEY     = "auth";

interface OfflineCache {
  user: AuthUser;
  passwordHash: string;
  token?: string;   // Bearer token for cookie-independent auth
}

function openAuthDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

async function saveCache(user: AuthUser, passwordHash: string, token?: string): Promise<void> {
  const data: OfflineCache = { user, passwordHash, ...(token ? { token } : {}) };
  // Write to IndexedDB (primary)
  try {
    const db = await openAuthDB();
    await new Promise<void>((resolve, reject) => {
      const tx  = db.transaction(IDB_STORE, "readwrite");
      const req = tx.objectStore(IDB_STORE).put(data, IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror   = () => reject(req.error);
    });
  } catch { /* ignore */ }
  // Also write to localStorage as belt-and-suspenders backup
  try {
    localStorage.setItem("spf_offline_auth", JSON.stringify(data));
  } catch { /* ignore */ }
}

async function loadCache(): Promise<OfflineCache | null> {
  // Try IndexedDB first
  try {
    const db = await openAuthDB();
    const result = await new Promise<OfflineCache | null>((resolve) => {
      const tx  = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result as OfflineCache | undefined;
        resolve((val?.user?.id && val?.user?.username) ? val : null);
      };
      req.onerror = () => resolve(null);
    });
    if (result) return result;
  } catch { /* fall through */ }

  // Fallback: localStorage
  try {
    const raw = localStorage.getItem("spf_offline_auth");
    if (raw) {
      const parsed = JSON.parse(raw) as OfflineCache;
      if (parsed?.user?.id && parsed?.user?.username) return parsed;
    }
  } catch { /* ignore */ }

  return null;
}

async function clearCache(): Promise<void> {
  try {
    const db = await openAuthDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
    });
  } catch { /* ignore */ }
  try { localStorage.removeItem("spf_offline_auth"); } catch { /* ignore */ }
}

// ─── Service-worker cache fallback ──────────────────────────────────────────
async function readUserFromSWCache(): Promise<AuthUser | null> {
  if (!("caches" in window)) return null;
  try {
    const cache = await caches.open(SW_CACHE_NAME);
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
  } catch { /* ignore */ }
  return null;
}

// ─── Resolve best available offline identity ─────────────────────────────────
async function resolveOfflineUser(): Promise<AuthUser | null> {
  const cached = await loadCache();
  if (cached) return cached.user;
  return readUserFromSWCache();
}

// ─── Password hashing ────────────────────────────────────────────────────────
async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(password);
  const buf  = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ─── API fetch (attaches Bearer token from IDB when available) ───────────────
// We keep a module-level ref to the cached token so we don't hit IDB on every request
let _cachedToken: string | null | undefined = undefined; // undefined = not yet loaded

export async function getStoredToken(): Promise<string | null> {
  if (_cachedToken !== undefined) return _cachedToken;
  const cache = await loadCache();
  _cachedToken = cache?.token ?? null;
  return _cachedToken;
}

function setStoredTokenMemory(token: string | null) {
  _cachedToken = token;
}

async function apiFetch(path: string, options?: RequestInit) {
  const token = await getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(`${BASE}${path}`, {
    credentials: "include",
    ...options,
    headers,
  });
}

// ─── Auth Provider ────────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]           = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const fetchingRef               = useRef(false);

  const fetchMe = async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    if (!navigator.onLine) {
      setUser(await resolveOfflineUser());
      setIsLoading(false);
      fetchingRef.current = false;
      return;
    }

    try {
      // First attempt: cookie session (normal browser auth)
      let res = await apiFetch("/api/auth/me");

      // If cookie session missing/expired, retry with Bearer token from IDB
      if ((res.status === 401 || res.status === 403)) {
        const stored = await loadCache();
        if (stored?.token) {
          const retry = await fetch(`${BASE}/api/auth/me`, {
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${stored.token}`,
            },
          });
          if (retry.ok) res = retry;
        }
      }

      if (res.ok) {
        const data: AuthUser = await res.json();
        setUser(data);
        // Refresh the cached user profile (keep existing hash + token)
        const existing = await loadCache();
        await saveCache(data, existing?.passwordHash ?? "", existing?.token);
      } else if (res.status === 401 || res.status === 403) {
        // Both cookie and Bearer token rejected — treat as logged out
        setUser(null);
      } else {
        // SW returned 503 or other network-level error — use offline cache
        setUser(await resolveOfflineUser());
      }
    } catch {
      setUser(await resolveOfflineUser());
    } finally {
      setIsLoading(false);
      fetchingRef.current = false;
    }
  };

  useEffect(() => { fetchMe(); }, []);

  // If any API query returns 401, immediately clear the user so the login
  // page is shown instead of a blank / broken screen.
  useEffect(() => {
    const handle = () => setUser(null);
    window.addEventListener("spf:unauthorized", handle);
    return () => window.removeEventListener("spf:unauthorized", handle);
  }, []);

  const verifyOffline = async (username: string, password: string): Promise<void> => {
    // Layer 1: IndexedDB / localStorage
    const cached = await loadCache();
    if (cached) {
      if (cached.user.username.toLowerCase() !== username.toLowerCase()) {
        throw new Error("Incorrect username or password.");
      }
      if (cached.passwordHash) {
        const hash = await hashPassword(password);
        if (hash !== cached.passwordHash) throw new Error("Incorrect username or password.");
      }
      setUser(cached.user);
      return;
    }

    // Layer 2: SW cache (no password verification possible — accept any credentials for stored user)
    const swUser = await readUserFromSWCache();
    if (swUser) {
      if (swUser.username.toLowerCase() !== username.toLowerCase()) {
        throw new Error("Incorrect username or password.");
      }
      const hash = await hashPassword(password);
      await saveCache(swUser, hash);
      setStoredTokenMemory(null);
      setUser(swUser);
      return;
    }

    // No saved sign-in on this phone, so we need the server. Say why it failed.
    throw new Error(
      navigator.onLine
        ? "Can't reach the PoultryPro server right now. It may be starting up — wait a minute and try again. " +
          "If it keeps happening, this Wi-Fi may be blocking the app: try mobile data."
        : "You're offline. Connect to the internet and try again. " +
          "(After your first sign-in, PoultryPro also works offline on this phone.)"
    );
  };

  const login = async (username: string, password: string) => {
    if (!navigator.onLine) return verifyOffline(username, password);

    try {
      const res = await fetch(`${BASE}/api/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (res.ok) {
        const data = await res.json() as AuthUser & { token?: string };
        const token = data.token ?? undefined;
        const hash  = await hashPassword(password);
        await saveCache(data, hash, token);
        setStoredTokenMemory(token ?? null);
        setUser(data);
      } else if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 429) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as any).error || "Incorrect username or password.");
      } else {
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
      try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch { /* ignore */ }
    }
    await clearCache();
    setStoredTokenMemory(null);
    setUser(null);
  };

  const isSuperAdmin = user?.role === "superadmin";
  const canEdit   = ["admin","manager","superadmin"].includes(user?.role ?? "");
  const canAdmin  = ["admin","superadmin"].includes(user?.role ?? "");

  return (
    <AuthContext.Provider value={{
      user, isLoading, isAuthenticated: !!user,
      login, logout, refetch: fetchMe,
      canEdit, canAdmin, isSuperAdmin,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
