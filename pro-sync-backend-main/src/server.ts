// ⏰ CRITICAL: Pin the process timezone BEFORE anything else runs.
//
// ProSync is an IST-only product, but large parts of the codebase compute day
// boundaries with plain `new Date(...)`, `setHours(0,0,0,0)` and
// `.toISOString().split('T')[0]`. Those all resolve against the *host* timezone,
// which is UTC on most deployment targets (Render, Docker, CI). On a UTC host
// "start of today" evaluated to 00:00 UTC = 05:30 IST, so the last 5½ hours of
// every Indian day fell into the next bucket — the off-by-one-day symptom seen
// on leave, attendance and reports.
//
// This must precede every other import: modules that capture dates at load time
// would otherwise bake in the wrong zone. Prefer `src/utils/istTime.ts` in new
// code; this line makes the existing untyped call sites correct in the meantime.
process.env.TZ = process.env.TZ || "Asia/Kolkata";

import dotenv from "dotenv";
// CRITICAL: Load environment variables BEFORE any other imports
dotenv.config();

// ✅ DNS FIX: Node.js DNS resolver fails to resolve MongoDB Atlas SRV records
// via the local router DNS (192.168.10.1). Override to use public DNS servers.
import dns from "dns";
dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);

// DEBUG: Global Error Handlers to catch startup crashes
import path from "path";
import fs from "fs";

const logCrash = (type: string, error: any) => {
  const crashLogPath = path.join(__dirname, '../logs/debug-crash.log');
  const timestamp = new Date().toISOString();
  const message = `[${timestamp}] ${type}: ${error?.stack || error}\n`;
  try {
    fs.appendFileSync(crashLogPath, message);
    console.error(message);
  } catch (e) {
    console.error("Failed to write to crash log:", e);
    console.error(message);
  }
};

process.on('uncaughtException', (error) => {
  logCrash('UNCAUGHT_EXCEPTION', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logCrash('UNHANDLED_REJECTION', reason);
});

import express, { Request, Response, NextFunction } from "express";
import compression from "compression";
const cors = require("cors");
const http = require("http");
const https = require("https");
import requestIp from "request-ip";
import logger from "./utils/logger";
import requestLoggerMiddleware from "./middleware/requestLogger";
import { seedDefaultWorkTypes } from "./services/workTypeService";

// ─── Modular imports ───
import { connectToDb } from "./config/db";
import { validateEnv } from "./config/envValidator";
import { setupWebSocket } from "./config/websocket";
import { initializeCronJobs } from "./cron/index";
import { registerRoutes } from "./router/index";
import inlineRoutes from "./router/inlineRoutes";


// ═══════════════════════════════════════════════════════════════
// 1. VALIDATE ENVIRONMENT
// ═══════════════════════════════════════════════════════════════
const env = validateEnv();

// ═══════════════════════════════════════════════════════════════
// 2. SSL CERTIFICATE LOADING
// ═══════════════════════════════════════════════════════════════
let credentials: { key?: string; cert?: string } = {};
try {
  const sslKeyPath = process.env.SSL_KEY_PATH || "/etc/letsencrypt/live/prosync.stepron.com/privkey.pem";
  const sslCertPath = process.env.SSL_CERT_PATH || "/etc/letsencrypt/live/prosync.stepron.com/fullchain.pem";

  console.log(`🔍 [SSL DEBUG] Checking Key: ${sslKeyPath} (Exists: ${fs.existsSync(sslKeyPath)})`);
  console.log(`🔍 [SSL DEBUG] Checking Cert: ${sslCertPath} (Exists: ${fs.existsSync(sslCertPath)})`);

  if (fs.existsSync(sslKeyPath) && fs.existsSync(sslCertPath)) {
    credentials = {
      key: fs.readFileSync(sslKeyPath, "utf8"),
      cert: fs.readFileSync(sslCertPath, "utf8"),
    };
    console.log(`✅ [SSL SUCCESS] Certificates loaded from: ${sslCertPath}`);
  } else {
    console.warn("⚠️ [SSL FALLBACK] Let's Encrypt files not found. Checking local certs...");
    const possibleKeys = [
      "./certificates/localhost+3-key.pem",
      path.resolve(__dirname, "../certificates/localhost+3-key.pem"),
      path.resolve(__dirname, "../../step-track-main/certificates/localhost+3-key.pem"),
      path.resolve(process.cwd(), "certificates/localhost+3-key.pem"),
      path.resolve(process.cwd(), "../step-track-main/certificates/localhost+3-key.pem"),
      path.resolve(process.cwd(), "step-track-main/certificates/localhost+3-key.pem")
    ];
    const possibleCerts = [
      "./certificates/localhost+3.pem",
      path.resolve(__dirname, "../certificates/localhost+3.pem"),
      path.resolve(__dirname, "../../step-track-main/certificates/localhost+3.pem"),
      path.resolve(process.cwd(), "certificates/localhost+3.pem"),
      path.resolve(process.cwd(), "../step-track-main/certificates/localhost+3.pem"),
      path.resolve(process.cwd(), "step-track-main/certificates/localhost+3.pem")
    ];
    const foundKey = possibleKeys.find(p => fs.existsSync(p));
    const foundCert = possibleCerts.find(p => fs.existsSync(p));
    if (foundKey && foundCert) {
      credentials = {
        key: fs.readFileSync(foundKey, "utf8"),
        cert: fs.readFileSync(foundCert, "utf8"),
      };
      console.log(`✅ Local development SSL certificates loaded from: ${foundKey}`);
    } else {
      console.warn("⚠️ SSL Certificates not found. HTTPS will be disabled.");
    }
  }
} catch (error) {
  console.error("❌ Error loading SSL certificates:", error);
}

// ═══════════════════════════════════════════════════════════════
// 3. EXPRESS APP & SERVER CREATION
// ═══════════════════════════════════════════════════════════════
const app = express();
const forceHttp = process.env.FORCE_HTTP === 'true';
const server = (credentials.key && credentials.cert && !forceHttp)
  ? https.createServer(credentials as { key: string; cert: string }, app)
  : http.createServer(app);
console.log((credentials.key && !forceHttp) ? "🔒 Running with HTTPS" : "🌐 Running with HTTP");

// Ensure directories exist
const directories = ["logs", "logs/pm2", "logs/pm2/archive", "uploads/templates", "uploads/resumes", "uploads/forum", "uploads/inventory"];
directories.forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// ═══════════════════════════════════════════════════════════════
// 4. MIDDLEWARE
// ═══════════════════════════════════════════════════════════════
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.set("trust proxy", true);
app.use(requestIp.mw());
app.use(cors({ origin: "*", methods: "GET, POST, PUT, DELETE, PATCH" }));
app.options('*', cors());
app.use(requestLoggerMiddleware);
app.use(compression());

// Serve forum file uploads as static assets
app.use("/uploads/forum", express.static("uploads/forum"));
// Inventory attachments are NOT served statically — see GET /inventory/assets/:id/attachments/:attId/download.

// ═══════════════════════════════════════════════════════════════
// 5. GRACEFUL SHUTDOWN
// ═══════════════════════════════════════════════════════════════
// The chart renderer keeps a headless Chromium alive between renders; without
// closing it here, restarts leak a browser process each time.
const shutdown = async (signal: string) => {
  logger.info(`Received ${signal}, shutting down gracefully`);
  try {
    const { closeChartBrowser } = await import("./services/chartRenderService");
    await closeChartBrowser();
  } catch {
    /* nothing to close */
  }
  process.exit(0);
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

// ═══════════════════════════════════════════════════════════════
// 6. WEBSOCKET SETUP
// ═══════════════════════════════════════════════════════════════
setupWebSocket(server, credentials, app);

// ═══════════════════════════════════════════════════════════════
// 7. REGISTER ALL ROUTES
// ═══════════════════════════════════════════════════════════════

// ─── Agent Telemetry Catch-All (must be FIRST) ───
// The local dev-tools agent (python-httpx) periodically hits various
// /v1/agents/* endpoints (heartbeat, metrics, logs/upload, etc.).
// Registered before all other routes so they match first.
app.use('/api/v1/agents', (_req, res) => {
  res.status(200).json({ status: "ok" });
});
app.use('/v1/agents', (_req, res) => {
  res.status(200).json({ status: "ok" });
});

// Inline routes (login, leave, training projects, jobs, feedback, reports)
app.use(inlineRoutes);

// Modular routes (all routers from dedicated files)
registerRoutes(app);

// Catch-all route for undefined routes
app.all("*", (req, res) => {
  res.status(404).json({ message: "Bad request" });
});

// Global error handler
app.use((error: any, req: Request, res: Response, next: NextFunction) => {
  console.error("🔥 GLOBAL HANDLER CAUGHT ERROR:", error);
  if (error.stack) console.error(error.stack);

  logger.error("Unhandled Error", {
    error: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.status(500).json(
    process.env.NODE_ENV === "production"
      ? { error: "Internal Server Error" }
      : { error: error.message, stack: error.stack }
  );
});

// ═══════════════════════════════════════════════════════════════
// 8. START SERVER
// ═══════════════════════════════════════════════════════════════
const port = process.env.PORT || 8080;

connectToDb().then(() => {
  seedDefaultWorkTypes();
  initializeCronJobs(); // All cron jobs from cron/index.ts

  server.listen(port, () => {
    console.log("=================================================");
    console.log("🚀 PROSYNC BACKEND V2 — MODULAR ARCHITECTURE 🚀");
    const protocol = (credentials.key && !forceHttp) ? "https" : "http";
    console.log(`Server is running at ${protocol}://localhost:${port}`);
    console.log("=================================================");
    logger.info("Server started", {
      port: port,
      timestamp: new Date().toISOString(),
      pid: process.pid,
    });
  });

  server.on("error", (error: any) => {
    logger.error("Server startup error", {
      error: error.message,
      code: error.code,
      stack: error.stack,
      timestamp: new Date().toISOString(),
    });
    if (error.code === "EADDRINUSE") {
      console.error(`❌ Port ${port} is already in use`);
      process.exit(1);
    }
  });
});
