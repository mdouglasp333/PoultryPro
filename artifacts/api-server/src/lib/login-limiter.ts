/**
 * Stops password guessing on the login page.
 *
 *  - 5 wrong passwords for one username within 15 minutes → that username
 *    is locked for 15 minutes.
 *  - 20 failed logins from one network address within 15 minutes → that
 *    address is locked for 15 minutes (stops trying many usernames).
 *  - A successful login clears the username's count.
 *
 * Kept in memory: the app runs as a single server, and a restart simply
 * resets the counters, which is acceptable.
 */
const WINDOW_MS = 15 * 60_000;
const LOCK_MS = 15 * 60_000;
const MAX_PER_USER = 5;
const MAX_PER_IP = 20;

type Entry = { failures: number[]; lockedUntil: number };
const byUser = new Map<string, Entry>();
const byIp = new Map<string, Entry>();

function entry(map: Map<string, Entry>, key: string): Entry {
  let e = map.get(key);
  if (!e) { e = { failures: [], lockedUntil: 0 }; map.set(key, e); }
  return e;
}

const userKey = (username: string) => username.trim().toLowerCase();

/** Milliseconds until the user/IP may try again, or 0 if allowed. */
export function loginBlockedFor(username: string, ip: string): number {
  const now = Date.now();
  const u = byUser.get(userKey(username));
  const i = byIp.get(ip);
  return Math.max(0, (u?.lockedUntil ?? 0) - now, (i?.lockedUntil ?? 0) - now);
}

export function recordLoginFailure(username: string, ip: string): void {
  const now = Date.now();
  for (const [map, key, max] of [
    [byUser, userKey(username), MAX_PER_USER],
    [byIp, ip, MAX_PER_IP],
  ] as const) {
    const e = entry(map, key);
    e.failures = e.failures.filter((t) => now - t < WINDOW_MS);
    e.failures.push(now);
    if (e.failures.length >= max) {
      e.lockedUntil = now + LOCK_MS;
      e.failures = [];
    }
  }
}

export function recordLoginSuccess(username: string): void {
  byUser.delete(userKey(username));
}

/** Drop stale entries so memory doesn't grow. */
setInterval(() => {
  const now = Date.now();
  for (const map of [byUser, byIp]) {
    for (const [key, e] of map) {
      if (e.lockedUntil < now && e.failures.every((t) => now - t >= WINDOW_MS)) map.delete(key);
    }
  }
}, 30 * 60_000).unref();
