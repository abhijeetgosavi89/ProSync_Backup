import fs from "fs";
import WebSocketService from "../utils/webSocket";
const https = require("https");
const { WebSocketServer } = require("ws");

/**
 * 🌐 WebSocket Setup Module
 * Handles WSS (secure) and WS (fallback) initialization.
 */
export function setupWebSocket(
  server: any,
  credentials: { key?: string; cert?: string },
  app: any
) {
  const WS_PORT = 8443;

  if (credentials.key && credentials.cert) {
    // Create a minimal HTTPS server just for WebSocket (WSS)
    const wssHttpsServer = https.createServer(credentials as { key: string; cert: string });
    const wss = new WebSocketServer({ server: wssHttpsServer });
    WebSocketService.initialize(wss);
    app.locals.webSocketService = WebSocketService.getInstance();

    // Only allow the first instance in cluster mode to bind to the dedicated WSS port
    const isFirstInstance = !process.env.NODE_APP_INSTANCE || process.env.NODE_APP_INSTANCE === '0';

    if (isFirstInstance) {
      wssHttpsServer.listen(WS_PORT, () => {
        console.log(`🔒 WSS Server running on wss://localhost:${WS_PORT}`);
      });
    } else {
      console.log(`ℹ️ [WSS] Cluster instance ${process.env.NODE_APP_INSTANCE} skipping dedicated port 8443 bind`);
    }

    wssHttpsServer.on('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ WSS port ${WS_PORT} already in use, falling back to HTTP WS on main server`);
        // Fallback: attach WS to the main HTTP server
        const wssFallback = new WebSocketServer({ server });
        WebSocketService.initialize(wssFallback);
        app.locals.webSocketService = WebSocketService.getInstance();
      }
    });
  } else {
    // No certs available — attach WS to the main HTTP server
    const wss = new WebSocketServer({ server });
    WebSocketService.initialize(wss);
    app.locals.webSocketService = WebSocketService.getInstance();
    console.log('🌐 WS Server attached to HTTP server (no SSL certs for WSS)');
  }
}
