# 🏠 PROSync Local Solutions Guide

## Overview
This guide provides alternatives to cloud services, enabling PROSync to run completely self-hosted without external dependencies like Redis or Firebase.

---

## 1. In-Memory Caching (Replaces Redis)

### Option A: Node-Cache (Recommended)
A simple in-memory caching solution that works within a single Node.js process.

```bash
npm install node-cache
```

```typescript
// src/utils/memoryCache.ts
import NodeCache from 'node-cache';

// Create cache instance with 5 minute default TTL
const cache = new NodeCache({
    stdTTL: 300, // 5 minutes default
    checkperiod: 60, // Check for expired keys every 60 seconds
    useClones: false, // Better performance, but be careful with object mutations
    maxKeys: 10000 // Maximum number of keys (prevent memory leaks)
});

// Cache wrapper functions
export const cacheService = {
    // Get cached value
    get: <T>(key: string): T | undefined => {
        return cache.get<T>(key);
    },
    
    // Set cache value
    set: <T>(key: string, value: T, ttlSeconds?: number): boolean => {
        if (ttlSeconds) {
            return cache.set(key, value, ttlSeconds);
        }
        return cache.set(key, value);
    },
    
    // Delete cache key
    del: (key: string): number => {
        return cache.del(key);
    },
    
    // Clear all cache
    flush: (): void => {
        cache.flushAll();
    },
    
    // Get cache stats
    stats: () => cache.getStats(),
    
    // Check if key exists
    has: (key: string): boolean => {
        return cache.has(key);
    },
    
    // Get or set (fetch and cache pattern)
    getOrSet: async <T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttlSeconds: number = 300
    ): Promise<T> => {
        const cached = cache.get<T>(key);
        if (cached !== undefined) {
            return cached;
        }
        
        const fresh = await fetchFn();
        cache.set(key, fresh, ttlSeconds);
        return fresh;
    }
};

export default cacheService;
```

### Usage Examples

```typescript
// In your service files
import cacheService from '../utils/memoryCache';

// Cache employee list for 5 minutes
export const getEmployees = async () => {
    return cacheService.getOrSet(
        'employees:all',
        async () => await Employee.find({ isDeleted: false }),
        300 // 5 minutes
    );
};

// Cache dashboard stats for 1 minute
export const getDashboardStats = async (userId: string) => {
    return cacheService.getOrSet(
        `dashboard:${userId}`,
        async () => await computeDashboardStats(userId),
        60 // 1 minute
    );
};

// Invalidate cache when data changes
export const updateEmployee = async (id: string, data: any) => {
    const result = await Employee.findByIdAndUpdate(id, data);
    cacheService.del('employees:all'); // Clear cache
    return result;
};
```

### Option B: LRU Cache (For high-performance needs)

```bash
npm install lru-cache
```

```typescript
// src/utils/lruCache.ts
import { LRUCache } from 'lru-cache';

const cache = new LRUCache({
    max: 500, // Maximum number of items
    maxSize: 50 * 1024 * 1024, // 50MB max size
    sizeCalculation: (value) => JSON.stringify(value).length,
    ttl: 1000 * 60 * 5, // 5 minutes default TTL
    allowStale: false,
    updateAgeOnGet: true,
});

export default cache;
```

---

## 2. WebSocket-Only Notifications (Replaces Firebase FCM)

### Current Architecture
PROSync already has WebSocket support. We just need to remove Firebase dependencies and enhance WebSocket to handle all notification types.

### Step 1: Create Local Push Service

```typescript
// src/services/localPushService.ts
import WebSocketService from '../utils/webSocket';
import { createNotification } from './notificationService';
import logger from '../utils/logger';

/**
 * Local Push Service - WebSocket-only notifications
 * Replaces Firebase FCM with in-app WebSocket notifications
 */

interface NotificationPayload {
    title: string;
    body: string;
    type: 'task' | 'leave' | 'error' | 'system' | 'broadcast' | 'mention' | 'reminder';
    priority: 'high' | 'normal' | 'low';
    actionUrl?: string;
    metadata?: Record<string, any>;
}

/**
 * Send notification to a single user via WebSocket
 */
export const sendToUser = async (
    userId: string,
    payload: NotificationPayload
): Promise<boolean> => {
    try {
        // Save to database
        await createNotification({
            userId,
            type: payload.type,
            title: payload.title,
            message: payload.body,
            metadata: {
                ...payload.metadata,
                priority: payload.priority,
                actionUrl: payload.actionUrl
            }
        });
        
        // Send via WebSocket (real-time)
        await WebSocketService.sendNotificationToUser(userId, {
            type: 'notification',
            data: {
                title: payload.title,
                body: payload.body,
                notificationType: payload.type,
                priority: payload.priority,
                actionUrl: payload.actionUrl,
                timestamp: new Date().toISOString(),
                ...payload.metadata
            }
        });
        
        return true;
    } catch (error) {
        logger.error(`Failed to send notification to user ${userId}:`, error);
        return false;
    }
};

/**
 * Send notification to multiple users
 */
export const sendToUsers = async (
    userIds: string[],
    payload: NotificationPayload
): Promise<{ success: number; failed: number }> => {
    let success = 0;
    let failed = 0;
    
    // Use Promise.allSettled for better performance
    const results = await Promise.allSettled(
        userIds.map(userId => sendToUser(userId, payload))
    );
    
    results.forEach(result => {
        if (result.status === 'fulfilled' && result.value) {
            success++;
        } else {
            failed++;
        }
    });
    
    return { success, failed };
};

/**
 * Broadcast notification to all connected users
 */
export const broadcastToAll = async (
    payload: NotificationPayload
): Promise<void> => {
    try {
        await WebSocketService.broadcastNotification({
            type: 'broadcast_notification',
            data: {
                title: payload.title,
                body: payload.body,
                notificationType: payload.type,
                priority: payload.priority,
                actionUrl: payload.actionUrl,
                timestamp: new Date().toISOString(),
                ...payload.metadata
            }
        });
    } catch (error) {
        logger.error('Failed to broadcast notification:', error);
    }
};

/**
 * Send urgent notification (shows browser notification if permitted)
 */
export const sendUrgent = async (
    userId: string,
    title: string,
    body: string,
    actionUrl?: string
): Promise<boolean> => {
    return sendToUser(userId, {
        title: `🚨 ${title}`,
        body,
        type: 'system',
        priority: 'high',
        actionUrl,
        metadata: {
            urgent: true,
            showBrowserNotification: true,
            vibrate: true
        }
    });
};

export default {
    sendToUser,
    sendToUsers,
    broadcastToAll,
    sendUrgent
};
```

### Step 2: Enhance WebSocket Service

Add these methods to `src/utils/webSocket.ts`:

```typescript
// Add to WebSocketService class

/**
 * Send notification to specific user
 */
public async sendNotificationToUser(userId: string, notification: any): Promise<void> {
    const client = this.clients.get(userId) || this.masters.get(userId);
    
    if (client && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({
            type: 'notification',
            data: notification.data,
            timestamp: Date.now()
        }));
    }
}

/**
 * Broadcast notification to all connected users
 */
public async broadcastNotification(notification: any): Promise<void> {
    const message = JSON.stringify({
        type: 'broadcast_notification',
        data: notification.data,
        timestamp: Date.now()
    });
    
    // Send to all regular clients
    this.clients.forEach((client) => {
        if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(message);
        }
    });
    
    // Send to all admin/master clients
    this.masters.forEach((client) => {
        if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(message);
        }
    });
}
```

### Step 3: Frontend Browser Notifications

Add this to handle browser notifications on the frontend:

```javascript
// hooks/useWebSocketNotifications.js
import { useEffect } from 'react';
import { useSelector } from 'react-redux';

export const useWebSocketNotifications = () => {
    const user = useSelector(state => state.user.user);
    
    useEffect(() => {
        if (!user) return;
        
        // Request browser notification permission
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    }, [user]);
    
    const showBrowserNotification = (title, body, options = {}) => {
        if ('Notification' in window && Notification.permission === 'granted') {
            const notification = new Notification(title, {
                body,
                icon: '/favicon.ico',
                badge: '/badge-icon.png',
                tag: options.tag || 'prosync-notification',
                requireInteraction: options.urgent || false,
                ...options
            });
            
            notification.onclick = () => {
                window.focus();
                if (options.actionUrl) {
                    window.location.href = options.actionUrl;
                }
                notification.close();
            };
            
            // Auto-close after 5 seconds unless urgent
            if (!options.urgent) {
                setTimeout(() => notification.close(), 5000);
            }
        }
    };
    
    return { showBrowserNotification };
};
```

---

## 3. Local Database Alternatives

### Option A: SQLite (File-based, Zero Config)

**Pros:**
- Zero configuration, single file database
- Great for small to medium deployments (<100 concurrent users)
- Easy backups (just copy the file)
- No separate server needed

**Cons:**
- Not suitable for high concurrency
- Limited horizontal scaling
- Different query syntax than MongoDB

```bash
npm install better-sqlite3 @types/better-sqlite3
# OR
npm install sql.js  # Pure JS version (works in browser too)
```

### Option B: PostgreSQL (Production-Ready, Self-Hosted)

**Pros:**
- Production-grade performance
- Can be self-hosted on same server
- Full ACID compliance
- Excellent for complex queries
- Can use Prisma ORM for easy migration

**Cons:**
- Requires installation and setup
- More complex than SQLite

```bash
# Install PostgreSQL on Windows:
# Download from https://www.postgresql.org/download/windows/

# Install Prisma for TypeScript
npm install prisma @prisma/client
npx prisma init
```

### Option C: NeDB (MongoDB-Compatible, File-based)

**Pros:**
- MongoDB-like API (minimal code changes!)
- File-based, no server needed
- Easy migration from MongoDB
- Pure JavaScript

**Cons:**
- Not suitable for large datasets
- Limited query capabilities

```bash
npm install nedb @types/nedb
```

```typescript
// Example: Drop-in replacement for MongoDB
import Datastore from 'nedb';

const employees = new Datastore({ filename: './data/employees.db', autoload: true });
const tasks = new Datastore({ filename: './data/tasks.db', autoload: true });

// Same query syntax as MongoDB!
employees.find({ department: 'Engineering' }, (err, docs) => {
    console.log(docs);
});
```

### Option D: LokiJS (In-Memory with Persistence)

**Pros:**
- Super fast (in-memory)
- Auto-saves to disk
- MongoDB-like API
- Great for caching + persistence

```bash
npm install lokijs @types/lokijs
```

---

## 4. Remove Firebase - Step by Step

### Files to Modify:

1. **`src/config/firebaseAdmin.ts`** - Can be deleted or made optional
2. **`src/services/pushService.ts`** - Replace FCM calls with WebSocket
3. **`src/controller/notification.controller.ts`** - Remove FCM references
4. **`src/services/taskServices.ts`** - Use local push service
5. **`src/services/leaveServices.ts`** - Use local push service
6. **`src/server.ts`** - Make Firebase initialization optional

### Environment Variables to Remove:
```env
# Remove these if not using Firebase:
FIREBASE_PROJECT_ID
FIREBASE_PRIVATE_KEY
FIREBASE_CLIENT_EMAIL
```

### Make Firebase Optional

```typescript
// src/config/firebaseAdmin.ts - Modified
import admin from 'firebase-admin';

let messaging: admin.messaging.Messaging | null = null;
let firebaseEnabled = false;

try {
    if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PRIVATE_KEY) {
        admin.initializeApp({
            credential: admin.credential.cert({
                projectId: process.env.FIREBASE_PROJECT_ID,
                privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            }),
        });
        messaging = admin.messaging();
        firebaseEnabled = true;
        console.log('✅ Firebase Admin initialized (optional)');
    } else {
        console.log('ℹ️ Firebase not configured - using WebSocket-only notifications');
    }
} catch (error) {
    console.log('ℹ️ Firebase initialization skipped - using WebSocket-only notifications');
}

export { messaging, firebaseEnabled };
export default admin;
```

---

## 5. Recommended Stack for Self-Hosted Deployment

### Minimal Setup (Single Server, <50 Users)
| Component | Solution |
|-----------|----------|
| Database | MongoDB (existing) or SQLite |
| Caching | Node-Cache (in-memory) |
| Push Notifications | WebSocket + Browser Notifications |
| File Storage | Local disk + static serve |
| Email | SMTP (Gmail, SendGrid, Mailgun) |

### Production Setup (Single Server, 50-500 Users)
| Component | Solution |
|-----------|----------|
| Database | MongoDB Community (self-hosted) |
| Caching | Node-Cache with LRU eviction |
| Push Notifications | WebSocket + Web Push API |
| File Storage | Local disk with CDN proxy |
| Email | Transactional email service |
| Process Manager | PM2 with clustering |

### Enterprise Setup (Multiple Servers)
| Component | Solution |
|-----------|----------|
| Database | MongoDB Replica Set OR PostgreSQL |
| Caching | Redis (if available) OR distributed node-cache |
| Push Notifications | WebSocket cluster with sticky sessions |
| File Storage | MinIO (S3-compatible, self-hosted) |
| Email | Self-hosted mail server OR external service |
| Load Balancer | Nginx |

---

## 6. Quick Migration Commands

```bash
# Install local alternatives
npm install node-cache lru-cache

# Remove Firebase (optional)
npm uninstall firebase-admin

# Add Web Push support (browser notifications)
npm install web-push
npx web-push generate-vapid-keys  # Generate keys for VAPID

# For SQLite (if replacing MongoDB)
npm install better-sqlite3
```

---

## 7. Performance Tips Without Redis

1. **Use MongoDB Caching Features**
   - Enable MongoDB query cache
   - Use indexes effectively
   - Consider MongoDB in-memory storage engine for hot data

2. **Implement Request Deduplication**
   ```typescript
   // Prevent duplicate API calls
   const pendingRequests = new Map();
   
   export const deduplicatedFetch = async (key: string, fetchFn: () => Promise<any>) => {
       if (pendingRequests.has(key)) {
           return pendingRequests.get(key);
       }
       
       const promise = fetchFn().finally(() => {
           pendingRequests.delete(key);
       });
       
       pendingRequests.set(key, promise);
       return promise;
   };
   ```

3. **Use HTTP Caching Headers**
   ```typescript
   // Add cache headers for static data
   app.use('/api/static-data', (req, res, next) => {
       res.set('Cache-Control', 'public, max-age=300'); // 5 minutes
       next();
   });
   ```

---

## Summary

✅ **No Redis Required** - Use `node-cache` for in-memory caching
✅ **No Firebase Required** - Use WebSocket + Browser Notification API
✅ **MongoDB Can Stay** - Or migrate to SQLite/PostgreSQL if needed
✅ **All Self-Hosted** - Everything runs on your server

The existing WebSocket infrastructure in PROSync is already capable of handling real-time notifications. The main change is to ensure all push notifications go through WebSocket rather than Firebase FCM.

