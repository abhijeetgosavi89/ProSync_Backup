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

  // Use noServer: true so the same WebSocketServer handles connection events
  // from both the main HTTP/HTTPS server (port 8080) and dedicated WSS (port 8443).
  const wss = new WebSocketServer({ noServer: true });
  WebSocketService.initialize(wss);
  app.locals.webSocketService = WebSocketService.getInstance();

  // 1. Always attach upgrade listener to the main server (port 8080)
  server.on('upgrade', (request: any, socket: any, head: any) => {
    wss.handleUpgrade(request, socket, head, (ws: any) => {
      wss.emit('connection', ws, request);
    });
  });

  // 2. If SSL credentials exist, ALSO run the dedicated WSS server on port 8443
  if (credentials.key && credentials.cert) {
    const wssHttpsServer = https.createServer(credentials as { key: string; cert: string });

    wssHttpsServer.on('upgrade', (request: any, socket: any, head: any) => {
      wss.handleUpgrade(request, socket, head, (ws: any) => {
        wss.emit('connection', ws, request);
      });
    });

    const isFirstInstance = !process.env.NODE_APP_INSTANCE || process.env.NODE_APP_INSTANCE === '0';

    if (isFirstInstance) {
      wssHttpsServer.listen(WS_PORT, () => {
        console.log(`🔒 Dedicated WSS Server running on wss://localhost:${WS_PORT}`);
      });
    } else {
      console.log(`ℹ️ [WSS] Cluster instance ${process.env.NODE_APP_INSTANCE} skipping dedicated port ${WS_PORT} bind`);
    }

    wssHttpsServer.on('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        console.warn(`⚠️ WSS port ${WS_PORT} already in use, clients will connect via main server port`);
      } else {
        console.error(`❌ WSS server error:`, err);
      }
    });

    console.log(`🌐 WS Server attached to HTTP server (port 8080) and WSS server (port ${WS_PORT})`);
  } else {
    console.log('🌐 WS Server attached to HTTP server on port 8080 (no SSL certs for WSS)');
  }
}
