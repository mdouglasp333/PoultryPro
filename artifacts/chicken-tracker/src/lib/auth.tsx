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
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCache(user: AuthUser, passwordHash: string) {
  try {
    localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify({ user, passwordHash }));
  } catch {
    // storage full — ignore
  }
}

function clearCache() {
  localStorage.removeItem(OFFLINE_CACHE_KEY);
}

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  return res;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchMe = async () => {
    if (!navigator.onLine) {
      const cache = loadCache();
      if (cache) {
        setUser(cache.user);
      } else {
        setUser(null);
      }
      setIsLoading(false);
      return;
    }
    try {
      const res = await apiFetch("/api/auth/me");
      if (res.ok) {
        const data: AuthUser = await res.json();
        setUser(data);
      } else {
        setUser(null);
      }
    } catch {
      const cache = loadCache();
      if (cache) {
        setUser(cache.user);
      } else {
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchMe(); }, []);

  const login = async (username: string, password: string) => {
    if (!navigator.onLine) {
      const cache = loadCache();
      if (!cache) {
        throw new Error("You're offline. Please connect to the internet to sign in for the first time.");
      }
      if (cache.user.username.toLowerCase() !== username.toLowerCase()) {
        throw new Error("Incorrect username or password (offline mode).");
      }
      const hash = await hashPassword(password);
      if (hash !== cache.passwordHash) {
        throw new Error("Incorrect username or password (offline mode).");
      }
      setUser(cache.user);
      return;
    }

    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "Login failed");
    }
    const data: AuthUser = await res.json();
    const hash = await hashPassword(password);
    saveCache(data, hash);
    setUser(data);
  };

  const logout = async () => {
    if (navigator.onLine) {
      await apiFetch("/api/auth/logout", { method: "POST" });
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
