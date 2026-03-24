import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);

/* ── Splash screen dismiss (5 s minimum) ── */
const splash = document.getElementById("splash");
if (splash) {
  setTimeout(() => {
    splash.classList.add("hide");
    setTimeout(() => splash.remove(), 650);
  }, 5000);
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
      })
      .catch((err) => {
        console.warn("[SW] Registration failed:", err);
      });
  });
}
