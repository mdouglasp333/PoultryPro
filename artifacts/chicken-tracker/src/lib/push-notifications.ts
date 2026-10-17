// Phone notifications for vaccination reminders (see api-server/src/lib/push.ts).
import { customFetch } from "@workspace/api-client-react";

const ENABLED_KEY = "spf-push-enabled";

export type PushState = "unsupported" | "blocked" | "off" | "on";

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  return customFetch<T>(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// ── Kodular app (Android WebViewer) ──────────────────────────────────────────
// The WebViewer has no web push, so the Kodular app uses OneSignal instead.
// The page and the app talk through the WebViewer's shared "WebViewString":
//   page → app:  "pp:enable-alerts" | "pp:disable-alerts"
//   app → page:  "pp:sub:<OneSignal subscription id>:<true|false>"
type KodularBridge = { getWebViewString(): string; setWebViewString(v: string): void };

function kodular(): KodularBridge | null {
  const ai = typeof window !== "undefined" ? (window as unknown as { AppInventor?: KodularBridge }).AppInventor : undefined;
  return ai && typeof ai.getWebViewString === "function" && typeof ai.setWebViewString === "function" ? ai : null;
}

export function isKodularApp(): boolean {
  return kodular() !== null;
}

function readAppSub(): { id: string; optedIn: boolean } | null {
  try {
    const v = kodular()?.getWebViewString() ?? "";
    const m = /^pp:sub:([0-9a-fA-F-]{20,64}):(true|false)$/i.exec(v.trim());
    return m ? { id: m[1], optedIn: m[2].toLowerCase() === "true" } : null;
  } catch {
    return null;
  }
}

/** Wait for the app to report its subscription (after the permission prompt). */
async function waitForAppSub(want: boolean, ms = 30000): Promise<{ id: string; optedIn: boolean } | null> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const s = readAppSub();
    if (s && s.optedIn === want) return s;
    await new Promise((r) => setTimeout(r, 500));
  }
  return readAppSub();
}

async function appGetState(): Promise<PushState> {
  // Ask the app to report its current subscription, then check with the server.
  const s = readAppSub() ?? (await waitForAppSub(true, 3000));
  if (!s || !s.optedIn) return "off";
  try {
    const { on } = await api<{ on: boolean }>(`/api/push/onesignal/status?subscriptionId=${encodeURIComponent(s.id)}`);
    if (!on) await api("/api/push/onesignal", { subscriptionId: s.id, optedIn: true });
    return "on";
  } catch {
    return "off";
  }
}

async function appEnable(): Promise<PushState> {
  kodular()!.setWebViewString("pp:enable-alerts");
  const s = await waitForAppSub(true);
  if (!s || !s.optedIn) {
    throw new Error(
      "Alerts weren't turned on. If your phone asked, tap Allow — or allow notifications for PoultryPro in your phone's Settings, then try again.",
    );
  }
  try {
    await api("/api/push/onesignal", { subscriptionId: s.id, optedIn: true });
  } catch {
    throw new Error("Could not save alerts. Please try again.");
  }
  try { localStorage.setItem(ENABLED_KEY, "1"); } catch { /* ignore */ }
  return "on";
}

async function appDisable(): Promise<PushState> {
  const s = readAppSub();
  if (s) await api("/api/push/onesignal", { subscriptionId: s.id, optedIn: false }).catch(() => undefined);
  kodular()!.setWebViewString("pp:disable-alerts");
  try { localStorage.removeItem(ENABLED_KEY); } catch { /* ignore */ }
  return "off";
}

export async function getPushState(): Promise<PushState> {
  if (isKodularApp()) return appGetState();
  if (!isPushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Ask permission, subscribe this phone and tell the server. */
export async function enablePush(): Promise<PushState> {
  if (isKodularApp()) return appEnable();
  if (!isPushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";

  const reg = await navigator.serviceWorker.ready;
  let publicKey: string;
  try {
    ({ publicKey } = await api<{ publicKey: string }>("/api/push/public-key"));
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(publicKey) as BufferSource,
    });
  }
  try {
    await api("/api/push/subscribe", { endpoint: sub.endpoint });
  } catch {
    throw new Error("Could not save reminders. Please try again.");
  }
  try { localStorage.setItem(ENABLED_KEY, "1"); } catch { /* ignore */ }
  return "on";
}

export async function disablePush(): Promise<PushState> {
  if (isKodularApp()) return appDisable();
  if (!isPushSupported()) return "unsupported";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api("/api/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  }
  try { localStorage.removeItem(ENABLED_KEY); } catch { /* ignore */ }
  return "off";
}

/** Ask the server to send a test notification to this user's phones. */
export async function sendTestPush(): Promise<number> {
  try {
    const { delivered } = await api<{ delivered: number }>("/api/push/test", {});
    return delivered;
  } catch {
    throw new Error("Could not send a test notification.");
  }
}

/**
 * Called on app start. If reminders were turned on before but the
 * subscription was lost (e.g. after "hard refresh" re-installs the service
 * worker) or another person logged in on this phone, quietly re-register.
 */
export async function resyncPushSubscription(): Promise<void> {
  try {
    if (isKodularApp()) {
      // Re-link this phone to whoever is signed in now.
      const sub = readAppSub() ?? (await waitForAppSub(true, 5000));
      if (sub?.optedIn) await api("/api/push/onesignal", { subscriptionId: sub.id, optedIn: true });
      return;
    }
    if (!isPushSupported() || Notification.permission !== "granted") return;
    if (localStorage.getItem(ENABLED_KEY) !== "1") return;
    await enablePush();
  } catch {
    /* not logged in yet or offline — try again next start */
  }
}
