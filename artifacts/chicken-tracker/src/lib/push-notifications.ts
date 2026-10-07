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

export async function getPushState(): Promise<PushState> {
  if (!isPushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Ask permission, subscribe this phone and tell the server. */
export async function enablePush(): Promise<PushState> {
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
    if (!isPushSupported() || Notification.permission !== "granted") return;
    if (localStorage.getItem(ENABLED_KEY) !== "1") return;
    await enablePush();
  } catch {
    /* not logged in yet or offline — try again next start */
  }
}
