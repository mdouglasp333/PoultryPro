import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);

const splash = document.getElementById("splash");
if (splash) {
  setTimeout(() => {
    splash.classList.add("hide");
    setTimeout(() => splash.remove(), 650);
  }, 5000);
}
