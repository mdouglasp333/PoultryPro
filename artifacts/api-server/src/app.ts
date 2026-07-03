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
app.use(express.json());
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
  app.get("/", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(staticDir, "index.html"));
  });

  app.use(express.static(staticDir));

  // SPA catch-all: return index.html for any unmatched route so that
  // client-side routing (Wouter) works after a hard refresh.
  app.get("/{*path}", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(staticDir, "index.html"));
  });
} else {
  logger.warn({ staticDir }, "Static dir not found — frontend not served");
}

export default app;
