import { Server as WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import { getAllUserWorklog } from '../services/userService';
import logger from './logger';

interface Client {
  ws: WebSocket;
  ip: string;
  userId: string;
  isAlive: boolean;
}

interface EditingTask {
  userId: string;
  taskId: string;
  timestamp: number;
}

class WebSocketService {
  private wss: WebSocketServer;
  private clients: Map<string, Client>;   // key = connectionId (userId_timestamp_rand)
  private masters: Map<string, Client>;   // key = connectionId
  private editingTasks: Map<string, EditingTask>;
  private static readonly MAX_CLIENTS = 1000;
  private static readonly EDIT_TIMEOUT = 30 * 60 * 1000;
  private static readonly HEARTBEAT_INTERVAL = 30 * 1000; // 30 seconds
  private heartbeatTimer: NodeJS.Timeout | null = null;

  static instance: WebSocketService;

  static initialize(wss: WebSocketServer) {
    if (!WebSocketService.instance) {
      WebSocketService.instance = new WebSocketService(wss);
    }
    return WebSocketService.instance;
  }

  static async broadcastToAll(): Promise<void> {
    const instance = WebSocketService.getInstance();
    await instance.broadcastCompleteDataToAll();
  }

  // ✅ Static wrapper for live employee hours refresh
  static async refreshEmployeeHours(): Promise<void> {
    try {
      const instance = WebSocketService.getInstance();
      await instance.refreshEmployeeHoursForAll();
    } catch (error) {
      logger.error('Error refreshing employee hours:', error);
    }
  }

  // ✅ NEW: Static wrapper for schedule refresh
  static async broadcastScheduleRefresh(): Promise<void> {
    const instance = WebSocketService.getInstance();
    await instance.broadcastScheduleRefresh();
  }

  // ✅ NEW: Static wrapper for live task event broadcast (pushes full task data)
  static async broadcastTaskEvent(
    eventType: 'task_created' | 'task_updated' | 'task_deleted' | 'task_completed',
    taskData: any,
    triggeredByUserId?: string
  ): Promise<void> {
    try {
      const instance = WebSocketService.getInstance();
      await instance.broadcastTaskEvent(eventType, taskData, triggeredByUserId);
    } catch (error) {
      logger.error('Error broadcasting task event:', error);
    }
  }

  // ✅ NEW: Send real-time notification to specific user
  static async sendNotification(userId: string, notification: any): Promise<void> {
    try {
      const instance = WebSocketService.getInstance();
      await instance.sendNotificationToUser(userId, notification);
    } catch (error) {
      logger.error('Error sending notification:', error);
    }
  }

  static async broadcastOnlineUsers(): Promise<void> {
    try {
      const instance = WebSocketService.getInstance();
      await instance.broadcastOnlineUserList();
    } catch (error) {
      logger.error('Error broadcasting online users:', error);
    }
  }

  // ✅ NEW: Notify user of new login (replaces broadcastMessage from server.ts)
  static async notifyUserLogin(userId: string): Promise<void> {
    try {
      const instance = WebSocketService.getInstance();
      await instance.sendToSpecificClient(userId, {
        message: "Another user has logged in with your user ID"
      });
    } catch (error) {
      logger.error('Error notifying user login:', error);
    }
  }

  static getInstance() {
    if (!this.instance) {
      throw new Error('WebSocketService not initialized. Call initialize() first.');
    }
    return WebSocketService.instance;
  }

  private instanceId: string;

  private constructor(wss: WebSocketServer) {
    this.wss = wss;
    this.clients = new Map();
    this.masters = new Map();
    this.editingTasks = new Map();
    this.instanceId = Math.random().toString(36).substring(7); // Simple random ID for this process

    logger.info(`🔌 WebSocketService initialized on process ${process.pid} with instanceId: ${this.instanceId}`);

    setInterval(() => this.cleanupStaleEditingSessions(), 5 * 60 * 1000);

    // ✅ Start listening for cross-process events
    this.setupChangeStream();
    this.startPubSubPollingFallback();

    // ✅ Start heartbeat to detect dead connections
    this.startHeartbeat();

    this.wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
      if (this.clients.size + this.masters.size >= WebSocketService.MAX_CLIENTS) {
        ws.close(1008, 'Server overloaded. Try again later.');
        return;
      }

      const ip = req.socket.remoteAddress || '';
      let userId = '';
      // Generate unique connection ID for multi-tab support
      let connectionId = `anon_${Date.now()}_${Math.random().toString(36).substring(7)}`;

      // Mark connection as alive on pong response
      (ws as any).__isAlive = true;
      ws.on('pong', () => {
        (ws as any).__isAlive = true;
      });

      ws.on('message', async (message: string) => {
        if (message.length > 1e6) {
          ws.close(1009, 'Message too large.');
          return;
        }

        try {
          const parsedMessage = JSON.parse(message);

          // ✅ Handle application-level ping from frontend
          if (parsedMessage.action === 'ping') {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
            }
            return;
          }

          const incomingUserId = parsedMessage.userId;

          if (!incomingUserId) throw new Error('Missing userId in message.');

          // Registration is idempotent per socket.
          //
          // Previously EVERY message carrying a userId minted a fresh
          // connectionId and inserted another map entry, while only the newest
          // key was ever deleted on close. Action messages carry a userId too
          // (e.g. LiveEmpHours sends { action: 'refresh_employee_hours',
          // userId }), so each click permanently added a duplicate entry for the
          // SAME socket — leaking memory, inflating the online-user count, and
          // making that client receive every subsequent broadcast once per
          // duplicate.
          const isFirstRegistration = !userId;
          const identityChanged = userId !== incomingUserId;

          if (isFirstRegistration || identityChanged) {
            // Drop the previous entry for this socket before re-keying.
            if (!isFirstRegistration) {
              this.clients.delete(connectionId);
              this.masters.delete(connectionId);
            }

            userId = incomingUserId;
            connectionId = `${userId}_${Date.now()}_${Math.random().toString(36).substring(7)}`;

            const clientEntry: Client = { ws, ip, userId, isAlive: true };
            if (userId.startsWith('Super-Prosync')) {
              this.masters.set(connectionId, clientEntry);
            } else {
              this.clients.set(connectionId, clientEntry);
            }

            // ✅ Broadcast online users immediately after identifying the user
            await WebSocketService.broadcastOnlineUsers();

            // Send the initial worklog/editing snapshot to THIS connection only.
            // Previously a full `broadcastCompleteDataToAll()` ran on every new
            // connection: one getAllUserWorklog() aggregation fanned out to all N
            // clients, so N users reloading a page caused N aggregations and N²
            // sends. It also fired before the client had identified itself, so
            // anonymous sockets triggered a full worklog dump to everyone.
            await this.sendCompleteDataToClient(ws);
          }

          // ✅ Handle different actions
          if (parsedMessage.action === 'edit_start' && parsedMessage.taskId) {
            await this.handleEditStart(parsedMessage.taskId, userId);
          } else if (parsedMessage.action === 'edit_complete' && parsedMessage.taskId) {
            await this.handleEditComplete(parsedMessage.taskId, userId);
          } else if (parsedMessage.action === 'refresh_employee_hours') {
            await this.handleRefreshEmployeeHours(userId, ws);
          } else if (parsedMessage.action === 'refresh_data') {
            await this.handleRefreshData(parsedMessage.dataType, userId, ws);
          }
        } catch (error) {
          logger.error('Error parsing message:', error);
        }
      });

      ws.on('close', async () => {
        // Remove only this specific connection (not all tabs for the user)
        this.clients.delete(connectionId);
        this.masters.delete(connectionId);
        if (userId) {
          await this.clearUserEditingTasks(userId);
          await WebSocketService.broadcastOnlineUsers();
        }
      });

      ws.on('error', (error) => {
        logger.error(`WebSocket error for user ${userId}:`, error);
      });

      // Initial data is now sent per-connection once the client identifies
      // itself (see the `message` handler above), not broadcast to everyone here.
    });
  }

  /**
   * Send the worklog + editing-task snapshot to a single socket.
   *
   * Split out of broadcastCompleteDataToAll so connect/refresh paths don't have
   * to fan out to the whole fleet just to bootstrap one client.
   */
  private async sendCompleteDataToClient(ws: WebSocket): Promise<void> {
    try {
      if (ws.readyState !== WebSocket.OPEN) return;

      const worklogData = await getAllUserWorklog();
      ws.send(JSON.stringify({
        type: 'full_update',
        data: {
          worklog: worklogData,
          editingTasks: Array.from(this.editingTasks.values()),
        },
        timestamp: Date.now()
      }));
    } catch (error) {
      // Never rethrow: this runs inside a ws event handler, and an unhandled
      // rejection here would take down the process.
      logger.error('Error sending initial data to client:', error);
    }
  }

  // ✅ Heartbeat: Ping all clients every 30s, terminate unresponsive ones
  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      const allClients = new Map([...this.clients, ...this.masters]);
      let pruned = 0;

      allClients.forEach((client, connId) => {
        if (!(client.ws as any).__isAlive) {
          // Didn't respond to last ping — connection is dead
          logger.warn(`💀 Connection ${connId} (user: ${client.userId}) failed heartbeat — terminating`);
          client.ws.terminate();
          this.clients.delete(connId);
          this.masters.delete(connId);
          pruned++;
          return;
        }
        // Mark as not-alive, wait for next pong to re-mark
        (client.ws as any).__isAlive = false;
        try {
          client.ws.ping();
        } catch (err) {
          // ping() can throw if socket is already closing
          logger.warn(`⚠️ Ping failed for ${connId}, removing`);
          this.clients.delete(connId);
          this.masters.delete(connId);
          pruned++;
        }
      });

      if (pruned > 0) {
        logger.info(`🧹 Heartbeat: pruned ${pruned} dead connection(s). Active: ${this.clients.size + this.masters.size}`);
        WebSocketService.broadcastOnlineUsers().catch(() => {});
      }
    }, WebSocketService.HEARTBEAT_INTERVAL);
  }

  private changeStreamRef: any = null;         // Track active stream to prevent zombie accumulation
  private changeStreamResumeToken: any = null; // Persist resume token across reconnections
  private changeStreamRetryCount: number = 0;  // Backoff counter
  private changeStreamRetryTimer: any = null;  // Active retry timer ref
  // Circuit breaker: stop retrying after this many consecutive failures (M0 free tier limitation)
  private static readonly MAX_CHANGE_STREAM_RETRIES = 8;
  // After hitting the circuit breaker, wait this long before trying again (10 minutes)
  private static readonly CHANGE_STREAM_COOLDOWN_MS = 10 * 60 * 1000;

  // ✅ FIXED: Robust Change Stream setup — no zombie accumulation, uses resume tokens
  private setupChangeStream() {
    // Cancel any pending retry timer
    if (this.changeStreamRetryTimer) {
      clearTimeout(this.changeStreamRetryTimer);
      this.changeStreamRetryTimer = null;
    }

    // Gracefully close any existing stream before creating a new one
    // This is the key fix that prevents zombie stream accumulation
    if (this.changeStreamRef) {
      try {
        this.changeStreamRef.close();
        logger.info(`🔌 [PID:${process.pid}] Closed previous Change Stream before reconnect`);
      } catch (_) { /* ignore close errors */ }
      this.changeStreamRef = null;
    }

    import('../models/PubSubEvent.model').then((module) => {
      const PubSubEvent = module.default;

      logger.info(`📡 [PID:${process.pid}][Instance:${this.instanceId}] Initializing PubSub Change Stream...`);

      // Build watch options — use resume token if we have one to avoid missing events
      const watchOptions: any = { fullDocument: 'updateLookup' };
      if (this.changeStreamResumeToken) {
        watchOptions.resumeAfter = this.changeStreamResumeToken;
        logger.info(`📡 [PID:${process.pid}] Resuming Change Stream from token`);
      }

      const changeStream = PubSubEvent.watch(
        [{ $match: { operationType: 'insert' } }],
        watchOptions
      );

      this.changeStreamRef = changeStream;
      this.changeStreamRetryCount = 0; // Reset backoff on successful open

      changeStream.on('change', (change: any) => {
        try {
          // Persist resume token so we can pick up exactly where we left off on reconnect
          if (change._id) {
            this.changeStreamResumeToken = change._id;
          }

          const doc = change.fullDocument;
          if (!doc) return;

          // Ignore events originating from this exact process instance
          if (doc.senderId === this.instanceId) return;

          if (doc.type === 'task_event') {
            const { eventType, taskData, triggeredByUserId } = doc.payload;
            logger.info(`📡 [CROSS-PROCESS][PID:${process.pid}] Received ${eventType} from instance ${doc.senderId} → broadcasting to ${this.clients.size + this.masters.size} local clients`);
            this.broadcastTaskEvent(eventType, taskData, triggeredByUserId, true);
          }
          else if (doc.type === 'schedule_refresh') {
            logger.info(`🔄 [CROSS-PROCESS][PID:${process.pid}] schedule_refresh from ${doc.senderId}`);
            this.broadcastScheduleRefresh(true);
          }
          else if (doc.type === 'employee_hours_refresh') {
            logger.info(`🔄 [CROSS-PROCESS][PID:${process.pid}] employee_hours_refresh from ${doc.senderId}`);
            this.refreshEmployeeHoursForAll(true);
          }
        } catch (err) {
          logger.error(`[PID:${process.pid}] Error processing Change Stream event:`, err);
        }
      });

      changeStream.on('error', (error: any) => {
        logger.error(`❌ [PID:${process.pid}] Change Stream error:`, error?.message || error);
        this.changeStreamRef = null;
        this.changeStreamRetryCount += 1;

        // Circuit breaker: Atlas M0 free tier drops change streams frequently.
        // After MAX_CHANGE_STREAM_RETRIES consecutive failures, enter cooldown to stop
        // hammering Atlas with rapid reconnects (each attempt consumes a connection slot).
        if (this.changeStreamRetryCount >= WebSocketService.MAX_CHANGE_STREAM_RETRIES) {
          logger.warn(`⚠️ [PID:${process.pid}] Change Stream circuit breaker OPEN after ${this.changeStreamRetryCount} failures. Cooling down for ${WebSocketService.CHANGE_STREAM_COOLDOWN_MS / 60000} min. Real-time sync will use polling fallback.`);
          this.changeStreamRetryCount = 0; // Reset counter for next cycle
          this.changeStreamRetryTimer = setTimeout(() => {
            logger.info(`🔄 [PID:${process.pid}] Change Stream cooldown complete — attempting reconnect`);
            this.setupChangeStream();
          }, WebSocketService.CHANGE_STREAM_COOLDOWN_MS);
          return;
        }

        // Exponential backoff: 2s, 4s, 8s, 16s, 32s, capped at 60s
        const delay = Math.min(2000 * Math.pow(2, this.changeStreamRetryCount - 1), 60000);
        logger.info(`🔄 [PID:${process.pid}] Reconnecting Change Stream in ${delay / 1000}s (attempt ${this.changeStreamRetryCount}/${WebSocketService.MAX_CHANGE_STREAM_RETRIES})`);

        this.changeStreamRetryTimer = setTimeout(() => {
          this.setupChangeStream();
        }, delay);
      });

      changeStream.on('close', () => {
        logger.warn(`🔌 [PID:${process.pid}] Change Stream closed`);
        this.changeStreamRef = null;
        // On close (not error), do a single reconnect attempt after 5s
        // but only if not already in a retry cycle
        if (!this.changeStreamRetryTimer && this.changeStreamRetryCount < WebSocketService.MAX_CHANGE_STREAM_RETRIES) {
          this.changeStreamRetryTimer = setTimeout(() => {
            this.changeStreamRetryTimer = null;
            this.setupChangeStream();
          }, 5000);
        }
      });

      logger.info(`✅ [PID:${process.pid}] Change Stream connected (instance: ${this.instanceId})`);

    }).catch(err => {
      logger.error(`[PID:${process.pid}] Failed to load PubSubEvent model:`, err);

      // Retry loading model with backoff
      const delay = Math.min(1000 * Math.pow(2, this.changeStreamRetryCount), 30000);
      this.changeStreamRetryCount += 1;
      this.changeStreamRetryTimer = setTimeout(() => this.setupChangeStream(), delay);
    });
  }

  // ✅ Handle refresh employee hours action
  private async handleRefreshEmployeeHours(userId: string, requestingWs: WebSocket): Promise<void> {
    try {
      logger.info(`Handling refresh_employee_hours request from user: ${userId}`);

      // Get fresh employee hours data
      const freshWorklogData = await getAllUserWorklog();

      // Send updated data specifically to the requesting client
      const message = JSON.stringify({
        type: 'employee_hours_update',
        data: freshWorklogData,
        timestamp: Date.now()
      });

      if (requestingWs.readyState === WebSocket.OPEN) {
        requestingWs.send(message);
        logger.info(`Sent fresh employee hours data to user: ${userId}`);
      }

      // Also broadcast to all clients to keep everyone in sync
      await this.broadcastCompleteDataToAll();

    } catch (error) {
      logger.error('Error handling refresh employee hours:', error);

      // Send error message to requesting client
      if (requestingWs.readyState === WebSocket.OPEN) {
        requestingWs.send(JSON.stringify({
          type: 'error',
          message: 'Failed to refresh employee hours',
          timestamp: Date.now()
        }));
      }
    }
  }

  // ✅ Handle general refresh data action
  private async handleRefreshData(dataType: string, userId: string, requestingWs: WebSocket): Promise<void> {
    try {
      logger.info(`Handling refresh_data request for ${dataType} from user: ${userId}`);

      switch (dataType) {
        case 'employee_hours':
        case 'worklog':
          await this.handleRefreshEmployeeHours(userId, requestingWs);
          break;

        case 'tasks':
        case 'all':
        default:
          // Refresh all data
          await this.broadcastCompleteDataToAll();
          break;
      }

    } catch (error) {
      logger.error('Error handling refresh data:', error);

      if (requestingWs.readyState === WebSocket.OPEN) {
        requestingWs.send(JSON.stringify({
          type: 'error',
          message: `Failed to refresh ${dataType} data`,
          timestamp: Date.now()
        }));
      }
    }
  }

  public async broadcastCompleteDataToAll(): Promise<void> {
    try {
      const worklogData = await getAllUserWorklog();
      const editingTasksData = Array.from(this.editingTasks.values());

      const message = JSON.stringify({
        type: 'full_update',
        data: { worklog: worklogData, editingTasks: editingTasksData },
        timestamp: Date.now()
      });

      await this.sendToAllClients(message);
    } catch (error) {
      logger.error('Error broadcasting complete data:', error);
      // Do not rethrow here. This method is called from multiple async/event
      // contexts (cron, ws handlers, timers). Rethrowing on transient DB/DNS
      // faults can trigger unhandled rejections and crash the process.
      return;
    }
  }

  // ✅ Enhanced sendToAllClients — accepts a pre-serialized JSON string
  private async sendToAllClients(message: string): Promise<void> {
    const allClients = new Map([...this.clients, ...this.masters]);

    const sendPromises = Array.from(allClients.entries()).map(([clientId, client]) => {
      return new Promise<void>((resolve) => {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(message, (err) => {
            if (err) logger.error(`Error sending to client ${clientId}:`, err);
            resolve();
          });
        } else {
          logger.warn(`WebSocket not open for client ${clientId}`);
          resolve();
        }
      });
    });

    try {
      await Promise.allSettled(sendPromises);
      logger.info(`Sent data to ${allClients.size} clients`);
    } catch (err) {
      logger.error('Error broadcasting message to clients:', err);
    }
  }

  // ✅ Send message to specific client (finds ALL connections for a userId — multi-tab safe)
  private async sendToSpecificClient(userId: string, data: any): Promise<void> {
    try {
      const message = JSON.stringify(data);
      let sent = 0;

      // Search across both clients and masters maps for all connections belonging to this userId
      const allClients = new Map([...this.clients, ...this.masters]);
      allClients.forEach((client, connId) => {
        if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(message);
          sent++;
        }
      });

      if (sent > 0) {
        console.log(`Sent message to ${sent} connection(s) for user ${userId}`);
      } else {
        logger.warn(`Client ${userId} not found or not connected`);
      }
    } catch (error) {
      logger.error(`Error sending to client ${userId}:`, error);
    }
  }

  // ✅ Public method to refresh employee hours (can be called externally)
  public async refreshEmployeeHoursForAll(fromPubSub: boolean = false): Promise<void> {
    try {
      const freshWorklogData = await getAllUserWorklog();

      const message = JSON.stringify({
        type: 'employee_hours_update',
        data: freshWorklogData,
        timestamp: Date.now()
      });

      await this.sendToAllClients(message);
      logger.info('Refreshed employee hours for all clients');

      // Publish to other processes via MongoDB if local
      if (!fromPubSub) {
        import('../models/PubSubEvent.model').then((module) => {
          module.default.create({
            type: 'employee_hours_refresh',
            payload: {},
            senderId: this.instanceId
          }).catch(err => {
            logger.error('❌ Failed to publish employee_hours_refresh to PubSub:', err);
          });
        });
      }

    } catch (error) {
      logger.error('Error refreshing employee hours for all:', error);
    }
  }

  // ✅ NEW: Send notification to specific user (for real-time notifications)
  public async sendNotificationToUser(userId: string, notification: any): Promise<void> {
    try {
      // ⚠️ `clients`/`masters` are keyed by connectionId (`${userId}_${ts}_${rand}`),
      // NOT by userId — see the connection handler. A direct `.get(userId)` therefore
      // never matched, so EVERY real-time notification silently logged
      // "not connected, stored in DB only" and was never delivered. Iterate and
      // compare `client.userId` instead, the way sendToSpecificClient already does.
      // Iterating also delivers to all of a user's open tabs rather than just one.
      const message = JSON.stringify({
        type: 'notification',
        data: notification,
        timestamp: Date.now()
      });

      let sent = 0;
      const allClients = new Map([...this.clients, ...this.masters]);
      allClients.forEach((client) => {
        if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(message);
          sent++;
        }
      });

      if (sent > 0) {
        logger.info(`✅ Sent real-time notification to ${sent} connection(s) for user ${userId}: ${notification.title}`);
      } else {
        logger.info(`User ${userId} not connected, notification stored in DB only`);
      }
    } catch (error) {
      logger.error(`Error sending notification to ${userId}:`, error);
    }
  }

  // ✅ NEW: Broadcast list of online users (extracts unique userIds from composite connection keys)
  public async broadcastOnlineUserList(): Promise<void> {
    try {
      const onlineUserIds = new Set<string>();
      this.clients.forEach(client => onlineUserIds.add(client.userId));
      this.masters.forEach(client => onlineUserIds.add(client.userId));
      const allOnline = Array.from(onlineUserIds);

      const message = JSON.stringify({
        type: 'online_users',
        data: allOnline,
        timestamp: Date.now()
      });

      await this.sendToAllClients(message);
    } catch (error) {
      logger.error('Error broadcasting online user list:', error);
    }
  }

  private async clearUserEditingTasks(userId: string): Promise<void> {
    let tasksReleased = false;
    this.editingTasks.forEach((editInfo, taskId) => {
      if (editInfo.userId === userId) {
        this.editingTasks.delete(taskId);
        tasksReleased = true;
      }
    });

    if (tasksReleased) {
      await this.broadcastCompleteDataToAll();
    }
  }

  private async handleEditStart(taskId: string, userId: string): Promise<void> {
    const existingEdit = this.getTaskEditStatus(taskId);

    if (existingEdit) {
      // Task is already being edited - don't allow new edit
      return;
    }

    this.editingTasks.set(taskId, {
      userId,
      taskId,
      timestamp: Date.now()
    });

    await this.broadcastCompleteDataToAll();
  }

  private async handleEditComplete(taskId: string, userId: string): Promise<void> {
    const editInfo = this.editingTasks.get(taskId);

    if (editInfo && editInfo.userId === userId) {
      this.editingTasks.delete(taskId);
      await this.broadcastCompleteDataToAll();
    }
  }

  private cleanupStaleEditingSessions(): void {
    const now = Date.now();
    const staleTaskIds: string[] = [];

    this.editingTasks.forEach((editInfo, taskId) => {
      if (now - editInfo.timestamp > WebSocketService.EDIT_TIMEOUT) {
        staleTaskIds.push(taskId);
      }
    });

    if (staleTaskIds.length > 0) {
      staleTaskIds.forEach(taskId => this.editingTasks.delete(taskId));
      this.broadcastCompleteDataToAll().catch(console.error);
    }
  }

  // ✅ Polling fallback for cross-process PubSub events when Change Stream is unavailable
  private lastProcessedPubSubId: any = null;
  private pubSubPollTimer: NodeJS.Timeout | null = null;

  private startPubSubPollingFallback(): void {
    if (this.pubSubPollTimer) return;

    this.pubSubPollTimer = setInterval(async () => {
      // If change stream is healthy and active, skip polling
      if (this.changeStreamRef) return;

      try {
        const module = await import('../models/PubSubEvent.model');
        const PubSubEvent = module.default;

        const query: any = {
          senderId: { $ne: this.instanceId }
        };
        if (this.lastProcessedPubSubId) {
          query._id = { $gt: this.lastProcessedPubSubId };
        } else {
          // Initialize lastProcessedPubSubId to current latest to avoid processing stale past events
          const latest = await PubSubEvent.findOne().sort({ _id: -1 }).select('_id').lean();
          if (latest) {
            this.lastProcessedPubSubId = latest._id;
            return;
          }
        }

        const events = await PubSubEvent.find(query).sort({ _id: 1 }).limit(20).lean();
        for (const doc of events) {
          this.lastProcessedPubSubId = doc._id;

          if (doc.type === 'task_event') {
            const { eventType, taskData, triggeredByUserId } = (doc as any).payload || {};
            if (eventType && taskData) {
              logger.info(`📡 [POLL-FALLBACK][PID:${process.pid}] Processing ${eventType} for task ${taskData._id}`);
              this.broadcastTaskEvent(eventType, taskData, triggeredByUserId, true);
            }
          } else if (doc.type === 'schedule_refresh') {
            this.broadcastScheduleRefresh(true);
          } else if (doc.type === 'employee_hours_refresh') {
            this.refreshEmployeeHoursForAll(true);
          }
        }
      } catch (err: any) {
        // Non-fatal, retry next cycle
      }
    }, 1500); // Poll every 1.5 seconds when Change Stream is inactive
  }

  // ✅ NEW: Broadcast schedule refresh signal
  public async broadcastScheduleRefresh(fromPubSub: boolean = false): Promise<void> {
    try {
      const message = JSON.stringify({
        type: 'refresh_schedule',
        timestamp: Date.now()
      });
      await this.sendToAllClients(message);
      logger.info('🔄 Broadcasted schedule refresh signal to all clients');

      // Publish to other processes via MongoDB if local
      if (!fromPubSub) {
        import('../models/PubSubEvent.model').then((module) => {
          module.default.create({
            type: 'schedule_refresh',
            payload: {},
            senderId: this.instanceId
          }).catch(err => {
            logger.error('❌ Failed to publish schedule_refresh to PubSub:', err);
          });
        });
      }
    } catch (error) {
      logger.error('Error broadcasting schedule refresh:', error);
    }
  }

  // ✅ LIVE TASK EVENT BROADCAST (broadcasts to ALL connected clients for real-time dashboard sync)
  public async broadcastTaskEvent(
    eventType: 'task_created' | 'task_updated' | 'task_deleted' | 'task_completed',
    taskData: any,
    triggeredByUserId?: string,
    fromPubSub: boolean = false
  ): Promise<void> {
    try {
      if (!taskData) return;

      const message = JSON.stringify({
        type: eventType,
        data: taskData,
        triggeredBy: triggeredByUserId || null,
        timestamp: Date.now()
      });

      // 🎯 Broadcast to ALL connected clients so every user viewing the Task Schedule,
      // Gantt View, Employee View, or Calendar View sees the update in real-time.
      await this.sendToAllClients(message);
      logger.info(`📡 Broadcasted ${eventType} to all ${this.clients.size + this.masters.size} client(s) (Task: ${taskData._id || 'N/A'})`);

      if (!fromPubSub) {
        // Publish to other cluster instances via MongoDB PubSub
        import('../models/PubSubEvent.model').then((module) => {
          module.default.create({
            type: 'task_event',
            payload: { eventType, taskData, triggeredByUserId },
            senderId: this.instanceId
          }).catch(err => {
            logger.error(`❌ Failed to publish ${eventType} to PubSub:`, err);
          });
        }).catch(err => {
          logger.error('Failed to import PubSubEvent model for broadcast:', err);
        });
      }
    } catch (error) {
      logger.error(`Error broadcasting ${eventType}:`, error);
    }
  }

  private getTaskEditStatus(taskId: string): EditingTask | null {
    return this.editingTasks.get(taskId) || null;
  }
}

export default WebSocketService;
