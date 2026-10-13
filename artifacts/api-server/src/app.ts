import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import session from "express-session";
import pinoHttp from "pino-http";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import router from "./routes";
import { logger } from "./lib/logger";
import { authMiddleware } from "./middlewares/authMiddleware";
import { SESSION_SECRET } from "./lib/auth";
import { sessionStore } from "./lib/session-store";

const app: Express = express();

app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(cors({ credentials: true, origin: true }));
app.use(cookieParser());
// 1 MB: farm logos are sent as small images inside the JSON body.
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    store: sessionStore,
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      sameSite: "lax",
    },
  })
);

// Digital Asset Links: lets the Android app (built with PWABuilder) open
// full-screen without a browser address bar. Must be public, before auth.
const ANDROID_ASSET_LINKS = [
  {
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: "com.onrender.stephens_poultry_farm_wh2i.twa",
      sha256_cert_fingerprints: [
        "AF:43:DF:FD:B9:20:28:29:25:1A:0C:09:37:7C:3A:0A:E3:04:23:E9:30:02:0C:2E:F2:97:44:9A:1C:5F:B1:B1",
      ],
    },
  },
];
app.get("/.well-known/assetlinks.json", (_req, res) => {
  res.json(ANDROID_ASSET_LINKS);
});

app.use(authMiddleware);
app.use("/api", router);

// ── Static file serving ─────────────────────────────────────────────────────
// Serve the built React app whenever the dist folder exists.
// Works in production (Render/Docker) and any environment where the
// frontend has been built. STATIC_DIR env var overrides the default path.
// Resolve relative to the compiled bundle so the path is correct in both
// Replit dev (artifacts/api-server/dist/) and Docker (/app/artifacts/api-server/dist/).
const _bundleDir = path.dirname(fileURLToPath(import.meta.url));
const staticDir =
  process.env.STATIC_DIR ||
  path.resolve(_bundleDir, "../../../artifacts/chicken-tracker/dist/public");

if (fs.existsSync(staticDir)) {
  logger.info({ staticDir }, "Serving frontend static files");

  // sw.js must never be cached — browsers byte-compare it to detect updates,
  // but only if the HTTP cache doesn't intercept first.
  app.get("/sw.js", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.sendFile(path.join(staticDir, "sw.js"));
  });

  // index.html: always fresh so the latest hashed bundle URL is used.
  // "__ORIGIN__" is replaced with this site's own address, so link previews
  // (WhatsApp, Facebook) get a full image URL whatever domain the app runs on.
  const indexPath = path.join(staticDir, "index.html");
  const sendIndex = (req: express.Request, res: express.Response) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    let html: string;
    try { html = fs.readFileSync(indexPath, "utf8"); } catch { res.sendFile(indexPath); return; }
    const host = req.get("host") ?? "";
    const local = /^(localhost|127\.|0\.0\.0\.0)/.test(host);
    const proto = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0] || (local ? req.protocol : "https");
    res.type("html").send(html.split("__ORIGIN__").join(`${proto}://${host}`));
  };
  app.get("/", sendIndex);
  app.get("/index.html", sendIndex);

  app.use(express.static(staticDir, { index: false }));

  // SPA catch-all: return index.html for any unmatched route so that
  // client-side routing (Wouter) works after a hard refresh.
  app.get("/{*path}", sendIndex);
} else {
  logger.warn({ staticDir }, "Static dir not found — frontend not served");
}

export default app;
