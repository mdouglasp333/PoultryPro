import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import session from "express-session";
import ConnectPgSimple from "connect-pg-simple";
import pinoHttp from "pino-http";
import path from "path";
import fs from "fs";
import router from "./routes";
import { logger } from "./lib/logger";
import { authMiddleware } from "./middlewares/authMiddleware";
import { SESSION_SECRET } from "./lib/auth";

const PgSession = ConnectPgSimple(session);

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
    store: new PgSession({
      conString: process.env.NEON_DATABASE_URL || process.env.DATABASE_URL,
      tableName: "session",
    }),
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

// ── Production static file serving ──────────────────────────────────────────
// When deployed (e.g. Render), serve the built React app from the same process.
// The STATIC_DIR env var points to the Vite build output.
if (process.env.NODE_ENV === "production") {
  const staticDir =
    process.env.STATIC_DIR ||
    path.resolve(process.cwd(), "artifacts/chicken-tracker/dist/public");

  if (fs.existsSync(staticDir)) {
    logger.info({ staticDir }, "Serving frontend static files");
    app.use(express.static(staticDir));
    // SPA catch-all: return index.html for any unmatched route so that
    // client-side routing (Wouter) works after a hard refresh.
    app.get("*", (_req, res) => {
      res.sendFile(path.join(staticDir, "index.html"));
    });
  } else {
    logger.warn({ staticDir }, "Static dir not found — frontend not served");
  }
}

export default app;
