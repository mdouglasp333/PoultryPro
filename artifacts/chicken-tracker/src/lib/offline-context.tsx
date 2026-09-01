/* ─────────────────────────────────────────────────────────────
   Offline context
   • Tracks navigator.onLine state
   • Exposes queueMutation() — saves a mutation to IndexedDB when offline
   • Auto-syncs the queue the moment connectivity is restored
   • Exposes pendingCount, isSyncing, failedCount, and discardFailed for UI
   ───────────────────────────────────────────────────────────── */

import {
  createContext, useContext, useEffect, useState,
  useCallback, useRef, type ReactNode,
} from 'react';
import { enqueue, getAll, remove, clearAll, type QueuedMutation } from './offline-queue';
import { getStoredToken } from './auth';
import { useAuth } from './auth';
import { useFlock } from './flock-context';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

interface OfflineContextValue {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  failedCount: number;
  failedIds: string[];
  discardFailed: () => Promise<void>;
  discardAll: () => Promise<void>;
  queueMutation: (item: Omit<QueuedMutation, 'id' | 'timestamp'>) => Promise<void>;
  syncNow: () => Promise<{ synced: number; failed: number }>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

// Unwrap legacy body format: old items were queued as { data: { ... } }
// but the API expects the raw fields at the top level.
// We detect the wrapped format by checking whether 'date' is at the top
// level (correct format) or absent / nested inside a 'data' key (legacy format).
function unwrapBody(body: unknown): unknown {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return body;
  const obj = body as Record<string, unknown>;
  // Already in the correct format — has a date field at the top level.
  if ('date' in obj) return body;
  // Legacy wrapped format: { data: { date: "...", ... } } — unwrap it.
  if ('data' in obj && obj.data !== null && typeof obj.data === 'object') {
    return obj.data;
  }
  return body;
}

async function replay(item: QueuedMutation): Promise<Response> {
  const token = await getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return fetch(`${BASE}${item.url}`, {
    method:      item.method,
    credentials: 'include',
    headers,
    body:        JSON.stringify(unwrapBody(item.body)),
  });
}

export function OfflineProvider({
  children,
  onSyncComplete,
}: {
  children: ReactNode;
  onSyncComplete?: (synced: number) => void;
}) {
  const { user } = useAuth();
  const { activeFlock } = useFlock();
  const [isOnline,     setIsOnline]     = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing,    setIsSyncing]    = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [failedIds,    setFailedIds]    = useState<string[]>([]);
  const lock = useRef(false);

  const refreshCount = useCallback(async () => {
    const items = await getAll();
    setPendingCount(items.length);
  }, []);

  useEffect(() => { refreshCount(); }, [refreshCount]);

  const discardFailed = useCallback(async () => {
    for (const id of failedIds) {
      await remove(id);
    }
    setFailedIds([]);
    await refreshCount();
  }, [failedIds, refreshCount]);

  const discardAll = useCallback(async () => {
    await clearAll();
    setFailedIds([]);
    await refreshCount();
  }, [refreshCount]);

  const syncNow = useCallback(async () => {
    if (lock.current || !navigator.onLine) return { synced: 0, failed: 0 };
    lock.current = true;
    setIsSyncing(true);

    let synced = 0;
    let failed = 0;
    const newFailedIds: string[] = [];

    try {
      const items = await getAll();
      for (const item of items) {
        // Never guess a scope for legacy entries, and never replay an entry
        // into whichever flock happens to be active after a user switches.
        if (
          !item.userId || !item.farmId || !item.flockId ||
          item.userId !== user?.id ||
          item.farmId !== user?.farmId ||
          item.flockId !== activeFlock?.id
        ) {
          continue;
        }
        try {
          const res = await replay(item);
          if (res.ok) {
            await remove(item.id);
            synced++;
          } else {
            failed++;
            newFailedIds.push(item.id);
            console.warn(`[sync] Failed item ${item.id} — HTTP ${res.status}`, item.label);
          }
        } catch (err) {
          failed++;
          newFailedIds.push(item.id);
          console.warn(`[sync] Network error for item ${item.id}`, err);
        }
      }
      await refreshCount();
      if (synced > 0) {
        setLastSyncedAt(new Date());
        onSyncComplete?.(synced);
      }
      setFailedIds(newFailedIds);
    } finally {
      setIsSyncing(false);
      lock.current = false;
    }

    return { synced, failed };
  }, [refreshCount, onSyncComplete, user?.id, user?.farmId, activeFlock?.id]);

  useEffect(() => {
    const handleOnline  = () => { setIsOnline(true);  syncNow(); };
    const handleOffline = () => { setIsOnline(false); setFailedIds([]); };

    window.addEventListener('online',  handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online',  handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  const queueMutation = useCallback(async (
    item: Omit<QueuedMutation, 'id' | 'timestamp'>
  ) => {
    if (!user?.id || !user.farmId || !activeFlock?.id) {
      throw new Error("An active flock is required before an offline change can be saved.");
    }
    await enqueue({ ...item, userId: user.id, farmId: user.farmId, flockId: activeFlock.id });
    await refreshCount();
  }, [refreshCount, user?.id, user?.farmId, activeFlock?.id]);

  return (
    <OfflineContext.Provider
      value={{
        isOnline, pendingCount, isSyncing, lastSyncedAt,
        failedCount: failedIds.length, failedIds,
        discardFailed, discardAll, queueMutation, syncNow,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error('useOffline must be used within OfflineProvider');
  return ctx;
}
