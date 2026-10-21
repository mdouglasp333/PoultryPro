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
import { customFetch, setOfflineMutationHandler } from '@workspace/api-client-react';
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
      // Replay in the order the changes were made (ids are random).
      const items = (await getAll()).sort((a, b) => a.timestamp - b.timestamp);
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
          // Still can't reach the server: keep everything queued and try later.
          console.warn(`[sync] Server not reachable yet — will retry`, err);
          break;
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

  // ── Any create/edit/delete that can't reach the server is saved for later ──
  useEffect(() => {
    if (!user?.id || !user.farmId || !activeFlock?.id) { setOfflineMutationHandler(null); return; }
    const scope = { userId: user.id, farmId: user.farmId, flockId: activeFlock.id };
    setOfflineMutationHandler(async ({ method, url, body }) => {
      const path = url.split('?')[0];
      const what = path.replace(/^\/api\//, '').split('/')[0].replace(/-/g, ' ');
      await enqueue({
        method: method as QueuedMutation['method'],
        url, body,
        label: `${method === 'DELETE' ? 'Delete' : method === 'POST' ? 'New' : 'Update'} ${what}`,
        ...scope,
      });
      await refreshCount();
      setIsOnline(false);
      window.dispatchEvent(new CustomEvent('spf:saved-offline'));
      if (method === 'DELETE') return null;
      // Stand-in reply until the real one arrives on sync.
      const b = (body && typeof body === 'object' && !Array.isArray(body)) ? body as Record<string, unknown> : {};
      const num = (k: string) => Number(b[k]) || 0;
      let totalUgx: number | undefined;
      if (path === '/api/egg-sales') totalUgx = Math.max(0, Math.round((num('eggsSold') / 30) * num('pricePerTrayUgx')) - num('discountUgx'));
      if (path === '/api/bird-sales') totalUgx = Math.max(0, Math.round(num('birdsSold') * num('pricePerBirdUgx')) - num('discountUgx'));
      return {
        ...b, id: -Date.now(), receiptNumber: 'PENDING-SYNC', offline: true,
        ...(totalUgx !== undefined ? { totalUgx, amountPaidUgx: num('amountPaidUgx'), paymentStatus: b.paymentStatus ?? 'paid' } : {}),
      };
    });
    return () => setOfflineMutationHandler(null);
  }, [user?.id, user?.farmId, activeFlock?.id, refreshCount]);

  // ── Retry queued changes regularly (the network may come back without an
  //    "online" event, e.g. after Wi-Fi that blocked the server) ──
  useEffect(() => {
    if (pendingCount === 0) return;
    const tryNow = () => {
      if (!navigator.onLine) return;
      syncNow().then(({ synced }) => { if (synced > 0) setIsOnline(true); }).catch(() => {});
    };
    const every = setInterval(tryNow, 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible') tryNow(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', onVisible); };
  }, [pendingCount, syncNow]);

  // ── Keep a copy of every page's data on the phone while online ──
  // The service worker stores each answer, so the pages still open offline.
  useEffect(() => {
    if (!isOnline || !user?.id || !activeFlock?.id) return;
    const warm = async () => {
      const paths = [
        '/api/summary', '/api/daily-records', '/api/expenses', '/api/egg-sales', '/api/bird-sales',
        '/api/egg-production', '/api/egg-stock', '/api/feed-formulation', '/api/flock', '/api/flocks',
        '/api/active-flock', '/api/vaccination-schedule', '/api/inventory', '/api/balances',
        '/api/transactions', '/api/loans', '/api/customers', '/api/customers/balances',
        '/api/flock-transfers', '/api/farm-financial-summary', '/api/farm-branding', '/api/auth/me',
        ...(activeFlock.birdType === 'broiler' ? ['/api/broiler-records', '/api/broiler-summary', '/api/broiler-sales'] : []),
      ];
      for (const p of paths) {
        try { await customFetch(p); } catch { /* not available for this role/flock — fine */ }
      }
    };
    const t = setTimeout(warm, 4000);
    const every = setInterval(warm, 15 * 60 * 1000);
    return () => { clearTimeout(t); clearInterval(every); };
  }, [isOnline, user?.id, activeFlock?.id, activeFlock?.birdType]);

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
