import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { getStoredToken } from "./lib/auth";
import { resyncPushSubscription } from "./lib/push-notifications";

// Wire the persisted Bearer token to every API client call.
// This makes all mutations work even when the session cookie has expired.
setAuthTokenGetter(getStoredToken);

createRoot(document.getElementById("root")!).render(<App />);

/* ── Number boxes: tapping a box that shows 0 selects it, so typing replaces the 0 ── */
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && (el.type === "number" || el.inputMode === "numeric" || el.inputMode === "decimal") && /^0(\.0+)?$/.test(el.value)) {
    setTimeout(() => { try { el.select(); } catch { /* some inputs can't be selected */ } }, 0);
  }
});

/* ── Splash screen dismiss (5 s minimum) ── */
const splash = document.getElementById("splash");
if (splash) {
  setTimeout(() => {
    splash.classList.add("hide");
    setTimeout(() => splash.remove(), 650);
  }, 3000);
}

/* ── Service Worker registration ── */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const swUrl  = `${import.meta.env.BASE_URL}sw.js`;
    const scope  = import.meta.env.BASE_URL;
    navigator.serviceWorker
      .register(swUrl, { scope })
      .then((reg) => {
        console.log("[SW] Registered, scope:", reg.scope);
        // Re-register vaccination reminders if they were on before.
        navigator.serviceWorker.ready.then(() => resyncPushSubscription());
      })
      .catch((err) => {
        console.warn("[SW] Registration failed:", err);
      });
  });
}
