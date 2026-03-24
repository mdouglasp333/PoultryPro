import React, { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { Platform } from "react-native";

export type UserRole = "superadmin" | "admin" | "manager" | "user";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  displayName: string | null;
  farmId: number | null;
  token: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  canEdit: boolean;
  canAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = "poultry_auth_token";
const USER_KEY = "poultry_auth_user";
const BASE_URL = process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
  : "";

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
    return;
  }
  return SecureStore.setItemAsync(key, value);
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.removeItem(key);
    return;
  }
  return SecureStore.deleteItemAsync(key);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const token = await secureGet(TOKEN_KEY);
        const userJson = await secureGet(USER_KEY);
        if (token && userJson) {
          const storedUser = JSON.parse(userJson) as AuthUser;
          setUser(storedUser);
          setAuthTokenGetter(() => token);
        }
      } catch {
        // ignore
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const login = async (username: string, password: string) => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "Login failed");
    }
    const data = await res.json() as AuthUser & { token: string };
    const authUser: AuthUser = {
      id: data.id,
      username: data.username,
      role: data.role,
      displayName: data.displayName,
      farmId: data.farmId,
      token: data.token,
    };
    await secureSet(TOKEN_KEY, data.token);
    await secureSet(USER_KEY, JSON.stringify(authUser));
    setAuthTokenGetter(() => data.token);
    setUser(authUser);
  };

  const logout = async () => {
    try {
      const token = await secureGet(TOKEN_KEY);
      if (token) {
        await fetch(`${BASE_URL}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {}
    await secureDelete(TOKEN_KEY);
    await secureDelete(USER_KEY);
    setAuthTokenGetter(null);
    setUser(null);
  };

  const canEdit = user?.role === "admin" || user?.role === "manager" || user?.role === "superadmin";
  const canAdmin = user?.role === "admin" || user?.role === "superadmin";

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user, login, logout, canEdit, canAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
