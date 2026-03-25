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
const SW_CACHE_NAME = "spf-v2";

// ─── IndexedDB auth cache ───────────────────────────────────────────────────
const IDB_NAME    = "spf-auth-db";
const IDB_STORE   = "session";
const IDB_VERSION = 1;
const IDB_KEY     = "auth";

interface OfflineCache {
  user: AuthUser;
  passwordHash: string;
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

async function saveCache(user: AuthUser, passwordHash: string): Promise<void> {
  const data: OfflineCache = { user, passwordHash };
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

// ─── Service-worker cache fallback ─────────────────────────────────────────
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

// ─── Resolve best available offline identity ────────────────────────────────
async function resolveOfflineUser(): Promise<AuthUser | null> {
  const cached = await loadCache();
  if (cached) return cached.user;
  return readUserFromSWCache();
}

// ─── Password hashing ───────────────────────────────────────────────────────
async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(password);
  const buf  = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ─── API fetch ──────────────────────────────────────────────────────────────
async function apiFetch(path: string, options?: RequestInit) {
  return fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
}

// ─── Auth Provider ──────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]       = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchMe = async () => {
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
        const existing = await loadCache();
        await saveCache(data, existing?.passwordHash ?? "");
      } else if (res.status === 401 || res.status === 403) {
        setUser(null);
      } else {
        // SW returned 503 or other network-level error
        setUser(await resolveOfflineUser());
      }
    } catch {
      setUser(await resolveOfflineUser());
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchMe(); }, []);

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

    // Layer 2: SW cache
    const swUser = await readUserFromSWCache();
    if (swUser) {
      if (swUser.username.toLowerCase() !== username.toLowerCase()) {
        throw new Error("Incorrect username or password.");
      }
      const hash = await hashPassword(password);
      await saveCache(swUser, hash);
      setUser(swUser);
      return;
    }

    throw new Error(
      "Offline access not available. Please open the app while connected to the internet first."
    );
  };

  const login = async (username: string, password: string) => {
    if (!navigator.onLine) return verifyOffline(username, password);

    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        const data: AuthUser = await res.json();
        const hash = await hashPassword(password);
        await saveCache(data, hash);
        setUser(data);
      } else if (res.status === 400 || res.status === 401 || res.status === 403) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Incorrect username or password.");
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
