/* ─────────────────────────────────────────────────────────────
   Offline context
   • Tracks navigator.onLine state
   • Exposes queueMutation() — saves a mutation to IndexedDB when offline
   • Auto-syncs the queue the moment connectivity is restored
   • Exposes pendingCount and isSyncing for UI indicators
   ───────────────────────────────────────────────────────────── */

import {
  createContext, useContext, useEffect, useState,
  useCallback, useRef, type ReactNode,
} from 'react';
import { enqueue, getAll, remove, type QueuedMutation } from './offline-queue';
import { getStoredToken } from './auth';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

interface OfflineContextValue {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  queueMutation: (item: Omit<QueuedMutation, 'id' | 'timestamp'>) => Promise<void>;
  syncNow: () => Promise<{ synced: number; failed: number }>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

async function replay(item: QueuedMutation): Promise<Response> {
  const token = await getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return fetch(`${BASE}${item.url}`, {
    method:      item.method,
    credentials: 'include',
    headers,
    body:        JSON.stringify(item.body),
  });
}

export function OfflineProvider({
  children,
  onSyncComplete,
}: {
  children: ReactNode;
  onSyncComplete?: (synced: number) => void;
}) {
  const [isOnline,     setIsOnline]     = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing,    setIsSyncing]    = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const lock = useRef(false);

  const refreshCount = useCallback(async () => {
    const items = await getAll();
    setPendingCount(items.length);
  }, []);

  /* Refresh count on mount */
  useEffect(() => { refreshCount(); }, [refreshCount]);

  const syncNow = useCallback(async () => {
    if (lock.current || !navigator.onLine) return { synced: 0, failed: 0 };
    lock.current = true;
    setIsSyncing(true);

    let synced = 0;
    let failed = 0;

    try {
      const items = await getAll();
      for (const item of items) {
        try {
          const res = await replay(item);
          if (res.ok) {
            await remove(item.id);
            synced++;
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      }
      await refreshCount();
      if (synced > 0) {
        setLastSyncedAt(new Date());
        onSyncComplete?.(synced);
      }
    } finally {
      setIsSyncing(false);
      lock.current = false;
    }

    return { synced, failed };
  }, [refreshCount, onSyncComplete]);

  /* React to online/offline events */
  useEffect(() => {
    const handleOnline  = () => { setIsOnline(true);  syncNow(); };
    const handleOffline = () => { setIsOnline(false); };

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
    await enqueue(item);
    await refreshCount();
  }, [refreshCount]);

  return (
    <OfflineContext.Provider
      value={{ isOnline, pendingCount, isSyncing, lastSyncedAt, queueMutation, syncNow }}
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
