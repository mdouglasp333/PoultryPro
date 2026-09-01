/* ─────────────────────────────────────────────────────────────
   Offline mutation queue — IndexedDB backed
   Stores mutations that failed because the device was offline.
   The OfflineProvider replays them when connectivity returns.
   ───────────────────────────────────────────────────────────── */

export interface QueuedMutation {
  id: string;
  timestamp: number;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  body: unknown;
  label: string;
  /** Context captured when the mutation was created; required for replay. */
  userId?: number;
  farmId?: number;
  flockId?: number;
}

const DB_NAME = 'spf-offline-db';
const STORE   = 'queue';
const VERSION = 2;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function run<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDB().then(
    db => new Promise<T>((resolve, reject) => {
      const tx  = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror   = () => reject(req.error);
    })
  );
}

export async function enqueue(
  item: Omit<QueuedMutation, 'id' | 'timestamp'>
): Promise<QueuedMutation> {
  const entry: QueuedMutation = {
    ...item,
    id:        crypto.randomUUID(),
    timestamp: Date.now(),
  };
  await run('readwrite', store => store.add(entry));
  return entry;
}

export async function getAll(): Promise<QueuedMutation[]> {
  return run<QueuedMutation[]>('readonly', store => store.getAll());
}

export async function remove(id: string): Promise<void> {
  return run<undefined>('readwrite', store => store.delete(id) as IDBRequest<undefined>);
}

export async function clearAll(): Promise<void> {
  return run<undefined>('readwrite', store => store.clear() as IDBRequest<undefined>);
}
