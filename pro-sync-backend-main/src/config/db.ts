import mongoose from "mongoose";
import logger from "../utils/logger";
import { seedSystemRoles } from "../utils/seedRoles";
import { seedCalculationSettings } from "../services/calculationSettingsService";

let _dbRetryCount = 0;
const MAX_DB_RETRIES = 10;

export const connectToDb = async () => {
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  try {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    if (!dbUri) throw new Error("Database URI is missing from environment variables");
    await mongoose.connect(dbUri, {
      // M0 FREE TIER OPTIMIZED: 6 PM2 workers × 5 pool = 30 max connections.
      // Atlas M0 allows 500 connections but throttles operations when burst traffic
      // exhausts per-process resources — keep pool small to avoid SSL alert 80 errors.
      maxPoolSize: 5,
      // Only keep 1 idle connection per worker — release idle connections aggressively
      // so other workers/processes can use the pool.
      minPoolSize: 1,
      // Server selection timeout — how long to wait for a server to become available.
      serverSelectionTimeoutMS: 15000,
      // Socket timeout — heavy aggregations (logsheet, reports) need more time.
      socketTimeoutMS: 60000,
      // Explicit connect timeout.
      connectTimeoutMS: 20000,
      // Aggressively recycle idle connections every 15s — frees connections for other
      // workers and prevents Atlas from seeing too many open connections at once.
      maxIdleTimeMS: 15000,
      // Slower heartbeat = fewer monitoring connections, less Atlas load.
      heartbeatFrequencyMS: 60000,
      // Wait time to acquire a connection from the pool before failing.
      waitQueueTimeoutMS: 10000,
    });
    _dbRetryCount = 0; // Reset on success
    console.log("Connected to database");
    seedSystemRoles();
    seedCalculationSettings();
  } catch (error) {
    _dbRetryCount++;
    if (_dbRetryCount > MAX_DB_RETRIES) {
      console.error(`Database connection failed after ${MAX_DB_RETRIES} attempts. Giving up.`, error);
      process.exit(1);
    }
    const delay = Math.min(1000 * Math.pow(2, _dbRetryCount), 30000);
    console.error(`Database connection failed (attempt ${_dbRetryCount}/${MAX_DB_RETRIES}). Retrying in ${delay / 1000}s...`, error);
    setTimeout(connectToDb, delay);
  }
};

// Reconnect automatically if the connection drops at runtime (e.g. network blip, firewall reset).
// The startup retry loop only runs once at boot; this handles mid-run disconnections.
mongoose.connection.on("disconnected", () => {
  console.warn("MongoDB disconnected. Attempting reconnect in 3s...");
  setTimeout(() => {
    _dbRetryCount = 0;
    connectToDb();
  }, 3000);
});

mongoose.connection.on("error", (err) => {
  console.error("MongoDB connection error:", err.message);
});
