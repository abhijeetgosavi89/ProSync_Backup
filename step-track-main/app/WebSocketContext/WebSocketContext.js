// WebSocketContext.js — Live real-time updates via WebSocket
// Handles: task events (create/update/delete), worklog, notifications, online users
// Uses queryClient.setQueryData for surgical in-place cache updates (no page refresh)

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setEmployeHours, setUnderEditTask } from "../redux/userSlice";
import { addToast } from "@heroui/toast";
import { queryClient } from "@/app/lib/queryClientManager";

// Create a WebSocket Context
const WebSocketContext = createContext(null);

// ─── Notification De-duplication ───────────────────────────────────────
// A single event could previously surface up to three times per browser:
//   1. this in-app toast
//   2. a `new Notification(...)` fired from this same socket handler
//   3. the Web Push notification delivered via public/sw.js
// ...and that multiplied by every open tab and every browser on the machine.
//
// Rules now:
//   - Page visible   -> in-app toast ONLY (Web Push is suppressed by the OS
//                       anyway once the user is looking at the tab)
//   - Page hidden    -> OS notification, tagged with the notification id so a
//                       Web Push carrying the same tag REPLACES it instead of
//                       stacking a second popup
//   - Across tabs    -> BroadcastChannel elects a single tab to handle each id

/** Ids handled recently, so the same notification never renders twice. */
const seenNotificationIds = new Map(); // key -> { ts, ttl }

// A server-provided id is unambiguous, so it can be trusted for a long window.
const ID_TTL_MS = 5 * 60 * 1000;
// A content-derived key is a guess: two genuinely different notifications can
// share the same text. Keep that window short enough to catch true duplicates
// (which arrive near-simultaneously from multiple tabs/channels) without
// swallowing a legitimate repeat of the same message later on.
const CONTENT_TTL_MS = 10 * 1000;

function pruneSeen() {
  const now = Date.now();
  for (const [key, entry] of seenNotificationIds) {
    if (now - entry.ts > entry.ttl) seenNotificationIds.delete(key);
  }
}

/**
 * Stable key for an event, even when the backend omits `_id`.
 * Returns the key plus how long it can be trusted.
 */
function notificationKey(notification) {
  const id = notification?._id || notification?.dedupeKey;
  if (id) return { key: String(id), ttl: ID_TTL_MS };

  // Deliberately NOT Date.now() — a unique tag defeats OS-level collapsing.
  return {
    key: `${notification?.type || "generic"}:${notification?.title || ""}:${notification?.message || ""}`,
    ttl: CONTENT_TTL_MS,
  };
}

/**
 * Returns true if this tab should render the notification.
 * Marks it seen locally and tells sibling tabs to skip it.
 */
function claimNotification(key, ttl, channel) {
  pruneSeen();
  if (seenNotificationIds.has(key)) return false;
  seenNotificationIds.set(key, { ts: Date.now(), ttl });
  try {
    channel?.postMessage({ type: "claimed", key, ttl });
  } catch {
    // BroadcastChannel unavailable (older Safari) — degrade to per-tab dedup.
  }
  return true;
}

// ─── Cache Merge Helpers ───────────────────────────────────────────────
// These operate on the grouped task structure: [{ clientName, departmentName, tasks: [...] }]

/**
 * Merge a newly created task into the cache.
 * Finds the matching client/department group and appends; creates group if needed.
 */
function mergeCreatedTask(oldData, newTask) {
  if (!oldData || !Array.isArray(oldData)) return oldData;
  if (!newTask) return oldData;

  const taskId = newTask._id?.toString() || newTask._id;
  const clientName = newTask?.project?.clientName || newTask?.clientName || "Unknown";
  const departmentName = newTask?.project?.clientDepartment || newTask?.departmentName || "Unknown";

  // Deep clone to avoid mutating React Query cache directly
  const updated = oldData.map(group => ({
    ...group,
    tasks: [...(group.tasks || [])]
  }));

  // Find matching group
  const groupIndex = updated.findIndex(
    g => g.clientName === clientName && g.departmentName === departmentName
  );

  if (groupIndex !== -1) {
    // Add to existing group (avoid duplicates)
    const exists = updated[groupIndex].tasks.some(t =>
      (t._id?.toString() || t._id) === taskId
    );
    if (!exists) {
      updated[groupIndex].tasks.unshift(newTask);
    }
  } else {
    // Create new group
    updated.unshift({
      clientName,
      departmentName,
      tasks: [newTask],
    });
  }

  return updated;
}

/**
 * Merge an updated task into the cache.
 * Handles BOTH shapes:
 *   - Grouped: [{ clientName, departmentName, tasks: [...] }]  ← used by taskScheduleV2
 *   - Flat:   task[]                                           ← used by some dashboard widgets
 * Handles department/client changes and insertion of newly active tasks.
 */
function mergeUpdatedTask(oldData, updatedTask) {
  if (!oldData || !Array.isArray(oldData)) return oldData;
  if (!updatedTask) return oldData;

  const taskId = updatedTask._id?.toString() || updatedTask._id;
  const targetClient = (updatedTask?.project?.clientName || updatedTask?.clientName || "Unknown").trim();
  const targetDept = (updatedTask?.project?.clientDepartment || updatedTask?.departmentName || "Unknown").trim();

  // If oldData is empty array of groups, create the group
  if (oldData.length === 0) {
    return [{
      clientName: targetClient,
      departmentName: targetDept,
      tasks: [updatedTask]
    }];
  }

  const isGrouped = oldData.length > 0 && Array.isArray(oldData[0]?.tasks);

  if (!isGrouped) {
    let found = false;
    const updated = oldData.map(t => {
      const tId = t._id?.toString() || t._id;
      if (tId === taskId) {
        found = true;
        return { ...t, ...updatedTask };
      }
      return t;
    });
    return found ? updated : [updatedTask, ...updated];
  }

  let taskFound = false;
  let clientMoved = false;

  let updated = oldData.map(group => {
    const hasTask = (group.tasks || []).some(t => (t._id?.toString() || t._id) === taskId);
    if (!hasTask) return group;

    taskFound = true;
    const currentClient = (group.clientName || "").trim();
    const currentDept = (group.departmentName || "").trim();

    // Check if client or department changed
    if (currentClient !== targetClient || currentDept !== targetDept) {
      clientMoved = true;
      // Remove from old group
      return {
        ...group,
        tasks: (group.tasks || []).filter(t => (t._id?.toString() || t._id) !== taskId)
      };
    }

    // In-place update within same group
    return {
      ...group,
      tasks: (group.tasks || []).map(t => {
        const tId = t._id?.toString() || t._id;
        return tId === taskId ? { ...t, ...updatedTask } : t;
      })
    };
  });

  // If task was not previously in the active groups (e.g. reactivated) or client/dept moved, insert into proper group
  if (!taskFound || clientMoved) {
    if (clientMoved) {
      updated = updated.filter(g => (g.tasks || []).length > 0);
    }
    const targetGroupIndex = updated.findIndex(
      g => (g.clientName || "").trim() === targetClient && (g.departmentName || "").trim() === targetDept
    );
    if (targetGroupIndex !== -1) {
      const exists = updated[targetGroupIndex].tasks.some(
        t => (t._id?.toString() || t._id) === taskId
      );
      if (!exists) {
        updated[targetGroupIndex] = {
          ...updated[targetGroupIndex],
          tasks: [updatedTask, ...(updated[targetGroupIndex].tasks || [])]
        };
      }
    } else {
      updated.unshift({
        clientName: targetClient,
        departmentName: targetDept,
        tasks: [updatedTask]
      });
    }
  }

  return updated;
}

/**
 * Remove a task from the cache by ID.
 * Also removes empty groups.
 */
function removeTaskFromCache(oldData, taskId) {
  if (!oldData || !Array.isArray(oldData)) return oldData;
  if (!taskId) return oldData;

  const id = taskId?.toString() || taskId;

  return oldData
    .map(group => ({
      ...group,
      tasks: (group.tasks || []).filter(t => {
        const tId = t._id?.toString() || t._id;
        return tId !== id;
      })
    }))
    .filter(group => (group.tasks || []).length > 0); // Remove empty groups
}

// ─── Flat-Array Cache Helpers (for myTasks which is a plain task[]) ─────

/**
 * Merge a created task into a flat array (myTasks format).
 */
function mergeFlatCreatedTask(oldData, newTask) {
  if (!Array.isArray(oldData)) return oldData;
  const taskId = newTask?._id?.toString() || newTask?._id;
  // Avoid duplicates
  if (oldData.some(t => (t._id?.toString() || t._id) === taskId)) return oldData;
  return [newTask, ...oldData];
}

/**
 * Merge an updated task into a flat array (myTasks format).
 */
function mergeFlatUpdatedTask(oldData, updatedTask) {
  if (!Array.isArray(oldData)) return oldData;
  const taskId = updatedTask?._id?.toString() || updatedTask?._id;
  let found = false;
  const updated = oldData.map(t => {
    const tId = t._id?.toString() || t._id;
    if (tId === taskId) {
      found = true;
      return { ...t, ...updatedTask };
    }
    return t;
  });
  return found ? updated : [updatedTask, ...updated];
}

/**
 * Remove a task by ID from a flat array (myTasks format).
 */
function removeFlatTaskFromCache(oldData, taskId) {
  if (!Array.isArray(oldData)) return oldData;
  const id = taskId?.toString() || taskId;
  return oldData.filter(t => (t._id?.toString() || t._id) !== id);
}

/**
 * Keep myTasks in sync for assigned users. Both merges surgically for instant UI
 * and invalidates myTasks cache to refetch server-calculated aggregates (userHours, workLogs, dueState).
 */
function refreshMyTasksCache(queryClient, { userId, isAssigned, isIT, updater }) {
  if (!userId || !isAssigned) return;
  if (typeof updater === "function") {
    queryClient.setQueriesData({ queryKey: ["myTasks"] }, updater);
  }
  queryClient.invalidateQueries({ queryKey: ["myTasks"], refetchType: 'active' });
}

/**
 * React Query task caches use a wrapper shape:
 * { tasks: groupedTasks[], totalCount, page, limit }.
 * WebSocket merge helpers operate on groupedTasks[], so this adapter
 * updates both wrapper and plain-array cache shapes safely.
 */
function updateTaskQueryShape(oldData, groupedUpdater) {
  if (!oldData) return oldData;
  if (Array.isArray(oldData)) {
    return groupedUpdater(oldData);
  }
  if (Array.isArray(oldData.tasks)) {
    return {
      ...oldData,
      tasks: groupedUpdater(oldData.tasks),
    };
  }
  return oldData;
}

// ─── WebSocket Provider ────────────────────────────────────────────────

export const WebSocketProvider = ({ children }) => {
  const [ws, setWs] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef(null);
  const reconnectAttempts = useRef(0);
  const reconnectTimer = useRef(null);
  const pingIntervalRef = useRef(null);
  const notificationChannelRef = useRef(null);
  const dispatch = useDispatch();

  // Cross-tab notification de-duplication. Without this, every open tab in the
  // same browser renders its own copy of each notification.
  useEffect(() => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;

    const channel = new BroadcastChannel("prosync-notifications");
    notificationChannelRef.current = channel;

    channel.onmessage = (event) => {
      if (event?.data?.type === "claimed" && event.data.key) {
        // A sibling tab already rendered this one — record it so we don't.
        seenNotificationIds.set(event.data.key, {
          ts: Date.now(),
          ttl: event.data.ttl || CONTENT_TTL_MS,
        });
      }
    };

    return () => {
      channel.close();
      notificationChannelRef.current = null;
    };
  }, []);

  const currentUser = useSelector((state) => state.user?.user);
  const userId = currentUser?._id || currentUser?.id || "Super-Prosync";

  // 🔒 Keep userId in a ref so connectWebSocket doesn't recreate (and
  // trigger a full WS reconnect) every time Redux emits a state change.
  const userIdRef = useRef(userId);
  useEffect(() => { userIdRef.current = userId; }, [userId]);

  // 🔑 Re-announce identity whenever it changes on an already-open socket.
  //
  // The provider mounts above the auth gate, so the socket opens (and sends its
  // `{ userId }` registration) while the user is still the "Super-Prosync"
  // fallback. Once login resolves nothing re-registered, so the server kept
  // routing this connection under the wrong id — which is why targeted
  // notifications never reached the person who just signed in.
  useEffect(() => {
    const socket = wsRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ userId }));
    }
  }, [userId]);

  // ─── Reconnection Logic ──────────────────────────────────────────
  const MAX_RECONNECT_ATTEMPTS = 10;
  const BASE_DELAY = 1000; // 1 second
  const MAX_DELAY = 30000; // 30 seconds

  const getReconnectDelay = useCallback(() => {
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 30s, 30s...
    const delay = Math.min(
      BASE_DELAY * Math.pow(2, reconnectAttempts.current),
      MAX_DELAY
    );
    return delay;
  }, []);

  const connectWebSocket = useCallback(() => {
    // Clear any existing reconnect timer
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }

    // Build WebSocket URL dynamically.
    // Next.js rewrites (/api -> backend) do NOT support WebSocket upgrade,
    // so we connect directly to the backend.
    // In production (HTTPS with SSL certs), backend serves WSS on dedicated port 8443.
    // In development (HTTP without SSL certs), backend attaches WS to main server on port 8080.
    let wsUrl = process.env.NEXT_PUBLIC_SOCKET_BASE_URL;
    if (!wsUrl || wsUrl === '/api' || wsUrl.startsWith('/')) {
      const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
      const protocol = isHttps ? 'wss:' : 'ws:';
      const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
      const wsPort = isHttps ? 8443 : 8080;
      wsUrl = `${protocol}//${host}:${wsPort}`;
    }
    console.log('🔌 WebSocket connecting to:', wsUrl);
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;
    setWs(socket);

    socket.onopen = () => {
      socket.send(JSON.stringify({ userId: userIdRef.current }));
      console.log('🔌 WebSocket connected with userId:', userIdRef.current);

      // ✅ If this is a RECONNECTION (not first connect), invalidate task caches
      // to catch any events we missed while disconnected
      if (reconnectAttempts.current > 0) {
        console.log('🔄 WebSocket reconnected — invalidating task caches to catch missed events');
        queryClient.invalidateQueries({ queryKey: ["tasks"] });
        queryClient.invalidateQueries({ queryKey: ["completedTasks"] });
        queryClient.invalidateQueries({ queryKey: ["myTasks"] });
      }

      reconnectAttempts.current = 0; // Reset on successful connection
      setIsConnected(true);

      // ✅ Start application-level ping to detect silent disconnections
      // Browser WebSocket doesn't expose TCP-level ping/pong, so we use app-level messages
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ action: 'ping' }));
        }
      }, 25000); // Every 25 seconds
    };

    socket.onclose = (event) => {
      console.log("WebSocket disconnected", event.code, event.reason);
      wsRef.current = null;
      setWs(null);
      setIsConnected(false);

      // ✅ Clear ping interval on disconnect
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }

      // Auto-reconnect unless intentionally closed
      if (event.code !== 1000 && reconnectAttempts.current < MAX_RECONNECT_ATTEMPTS) {
        const delay = getReconnectDelay();
        console.log(`🔄 Reconnecting in ${delay / 1000}s (attempt ${reconnectAttempts.current + 1}/${MAX_RECONNECT_ATTEMPTS})`);
        reconnectAttempts.current += 1;
        reconnectTimer.current = setTimeout(connectWebSocket, delay);
      }
    };

    socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    socket.onmessage = (message) => {
      try {
        // ⚠️ Read the identity from the ref, NOT from the enclosing closure.
        // `connectWebSocket` is memoised on [dispatch, getReconnectDelay], so it
        // is created once — before login resolves. The outer `userId` was
        // therefore frozen at its initial value, which is the "Super-Prosync"
        // fallback. Every logged-in employee then evaluated `isMaster === true`
        // below, defeating the assignment checks and merging tasks they aren't
        // assigned to into their cache. Shadowing here fixes every use in this
        // handler, including the `userId` shorthand passed to refreshMyTasksCache.
        const userId = userIdRef.current;

        const newData = JSON.parse(message.data);

        // ✅ Application-level pong response (heartbeat acknowledgment)
        if (newData.type === "pong") {
          // Server responded to our ping — connection is healthy
          return;
        }

        // ─── Full data update (worklog + editing tasks) ─────────
        if (newData.type === "full_update") {
          dispatch(setEmployeHours(newData.data.worklog));
          dispatch(setUnderEditTask(newData.data.editingTasks));
        }

        // ─── LIVE TASK EVENTS (surgical cache update) ───────────
        else if (newData.type === "task_created") {
          const isIT = !!newData.data?.taskName;
          
          let taskData = newData.data;
          if (isIT) {
            taskData = {
              ...taskData,
              project: {
                _id: taskData.projectId,
                projectName: taskData.projectName,
                projectNumber: `IT-${taskData._id?.slice(-6).toUpperCase() || 'XXX'}`,
                clientName: taskData.projectKind === "development" ? "Development" : "IT Support",
                projectKind: taskData.projectKind === "development" ? "development" : "support",
                clientDepartment: taskData.projectName,
                projectType: "it",
                isITProject: true,
                taskOwnerName: taskData.recordOwnerName || ""
              },
              clientName: taskData.projectKind === "development" ? "Development" : "IT Support",
              clientShortName: taskData.projectKind === "development" ? "DV" : "SA",
              draftingStatus: taskData.taskStatus,
              orderType: [taskData.taskName || "IT Task"],
              dueDate: taskData.assignedDate,
              assignedDate: taskData.assignedDate,
              isITTask: true
            };
          }

          const activeKey = isIT ? "itTasks" : "tasks";
          const completedKey = isIT ? "completedITTasks" : "completedTasks";

          const isAssigned = taskData?.employee?.some(e => {
            const empId = (e.employeeId?._id || e.employeeId || e._id)?.toString();
            return empId === userId;
          });

          // ✅ 1. Always update active schedule for ALL users viewing the Task Schedule
          queryClient.setQueriesData({ queryKey: [activeKey] }, (old) =>
            updateTaskQueryShape(old, (groupedTasks) => mergeCreatedTask(groupedTasks, taskData))
          );

          // ✅ 2. Only update personal myTasks cache if this user is assigned
          if (isAssigned) {
            refreshMyTasksCache(queryClient, {
              userId,
              isAssigned,
              isIT,
              updater: (old) => mergeFlatCreatedTask(old, taskData),
            });
          }

          // Always ensure not in completed cache
          queryClient.setQueriesData({ queryKey: [completedKey] }, (old) =>
            updateTaskQueryShape(old, (groupedTasks) => removeTaskFromCache(groupedTasks, taskData?._id))
          );

          // Background invalidation to ensure server-side counts & page sync
          queryClient.invalidateQueries({ queryKey: [activeKey], refetchType: 'active' });

          window.dispatchEvent(new CustomEvent('task-live-update', {
            detail: { data: taskData, eventType: 'task_created', triggeredBy: newData.triggeredBy }
          }));
        }
        else if (newData.type === "task_updated") {
          console.log('📡 Live: task_updated', newData.data?._id);
          const isIT = !!newData.data?.taskName;
          
          let taskData = newData.data;
          if (isIT) {
            taskData = {
              ...taskData,
              project: {
                _id: taskData.projectId,
                projectName: taskData.projectName,
                projectNumber: `IT-${taskData._id?.slice(-6).toUpperCase() || 'XXX'}`,
                clientName: taskData.projectKind === "development" ? "Development" : "IT Support",
                projectKind: taskData.projectKind === "development" ? "development" : "support",
                clientDepartment: taskData.projectName,
                projectType: "it",
                isITProject: true,
                taskOwnerName: taskData.recordOwnerName || ""
              },
              clientName: taskData.projectKind === "development" ? "Development" : "IT Support",
              clientShortName: taskData.projectKind === "development" ? "DV" : "SA",
              draftingStatus: taskData.taskStatus,
              orderType: [taskData.taskName || "IT Task"],
              dueDate: taskData.assignedDate,
              assignedDate: taskData.assignedDate,
              isITTask: true
            };
          }

          const activeKey = isIT ? "itTasks" : "tasks";
          const completedKey = isIT ? "completedITTasks" : "completedTasks";

          const isAssigned = taskData?.employee?.some(e => {
            const empId = (e.employeeId?._id || e.employeeId || e._id)?.toString();
            return empId === userId;
          });

          const isTaskNowCompleted = taskData?.draftingStatus === "Completed" || taskData?.isTaskDelivered === true;

          // 1. Lifecycle Check: If task is now "Completed", move from active to completed cache
          if (isTaskNowCompleted) {
            queryClient.setQueriesData({ queryKey: [activeKey] }, (old) =>
              updateTaskQueryShape(old, (groupedTasks) => removeTaskFromCache(groupedTasks, taskData._id))
            );
            queryClient.setQueriesData({ queryKey: [completedKey] }, (old) =>
              updateTaskQueryShape(old, (groupedTasks) => mergeUpdatedTask(groupedTasks, taskData))
            );
            refreshMyTasksCache(queryClient, {
              userId,
              isAssigned,
              isIT,
              updater: (old) => removeFlatTaskFromCache(old, taskData._id),
            });
            // Background invalidation to ensure server-side counts & page sync
            queryClient.invalidateQueries({ queryKey: [activeKey], refetchType: 'active' });
            queryClient.invalidateQueries({ queryKey: [completedKey], refetchType: 'active' });
          } 
          // 2. Normal In-Place Update: Task is active, update active schedule for ALL users
          else {
            queryClient.setQueriesData({ queryKey: [activeKey] }, (old) =>
              updateTaskQueryShape(old, (groupedTasks) => mergeUpdatedTask(groupedTasks, taskData))
            );
            // In case task was uncompleted or reactivated, ensure removed from completed
            queryClient.setQueriesData({ queryKey: [completedKey] }, (old) =>
              updateTaskQueryShape(old, (groupedTasks) => removeTaskFromCache(groupedTasks, taskData._id))
            );
            // Personal dashboard (myTasks) syncs based on assignment
            if (isAssigned) {
              refreshMyTasksCache(queryClient, {
                userId,
                isAssigned: true,
                isIT,
                updater: (old) => mergeFlatUpdatedTask(old, taskData),
              });
            } else {
              refreshMyTasksCache(queryClient, {
                userId,
                isAssigned: true,
                isIT,
                updater: (old) => removeFlatTaskFromCache(old, taskData._id),
              });
            }
            // Background invalidation to guarantee 100% server sync (metrics, pagination, aggregates)
            queryClient.invalidateQueries({ queryKey: [activeKey], refetchType: 'active' });
            queryClient.invalidateQueries({ queryKey: ["myTasks"], refetchType: 'active' });
          }

          // Dispatch custom event for UI components (table row flash, Gantt re-evaluation, etc.)
          window.dispatchEvent(new CustomEvent('task-live-update', {
            detail: { data: taskData, eventType: 'task_updated', triggeredBy: newData.triggeredBy }
          }));
        }
        else if (newData.type === "task_deleted") {
          console.log('📡 Live: task_deleted', newData.data?._id);
          const isIT = !!newData.data?.taskName;
          const activeKey = isIT ? "itTasks" : "tasks";
          const completedKey = isIT ? "completedITTasks" : "completedTasks";

          queryClient.setQueriesData({ queryKey: [activeKey] }, (old) =>
            updateTaskQueryShape(old, (groupedTasks) => removeTaskFromCache(groupedTasks, newData.data._id))
          );
          queryClient.setQueriesData({ queryKey: [completedKey] }, (old) =>
            updateTaskQueryShape(old, (groupedTasks) => removeTaskFromCache(groupedTasks, newData.data._id))
          );
          refreshMyTasksCache(queryClient, {
            userId,
            isAssigned: true,
            isIT,
            updater: (old) => removeFlatTaskFromCache(old, newData.data._id),
          });
          queryClient.invalidateQueries({ queryKey: [activeKey], refetchType: 'active' });
          queryClient.invalidateQueries({ queryKey: [completedKey], refetchType: 'active' });

          window.dispatchEvent(new CustomEvent('task-live-update', {
            detail: { data: newData.data, eventType: 'task_deleted', triggeredBy: newData.triggeredBy }
          }));
        }
        else if (newData.type === "task_completed") {
          console.log('📡 Live: task_completed', newData.data?._id);
          const isIT = !!newData.data?.taskName;
          
          let taskData = newData.data;
          if (isIT) {
            taskData = {
              ...taskData,
              project: {
                _id: taskData.projectId,
                projectName: taskData.projectName,
                projectNumber: `IT-${taskData._id?.slice(-6).toUpperCase() || 'XXX'}`,
                clientName: taskData.projectKind === "development" ? "Development" : "IT Support",
                projectKind: taskData.projectKind === "development" ? "development" : "support",
                clientDepartment: taskData.projectName,
                projectType: "it",
                isITProject: true,
                taskOwnerName: taskData.recordOwnerName || ""
              },
              clientName: taskData.projectKind === "development" ? "Development" : "IT Support",
              clientShortName: taskData.projectKind === "development" ? "DV" : "SA",
              draftingStatus: taskData.taskStatus,
              orderType: [taskData.taskName || "IT Task"],
              dueDate: taskData.assignedDate,
              assignedDate: taskData.assignedDate,
              isITTask: true
            };
          }

          const activeKey = isIT ? "itTasks" : "tasks";
          const completedKey = isIT ? "completedITTasks" : "completedTasks";

          queryClient.setQueriesData({ queryKey: [activeKey] }, (old) =>
            updateTaskQueryShape(old, (groupedTasks) => removeTaskFromCache(groupedTasks, taskData._id))
          );
          queryClient.setQueriesData({ queryKey: [completedKey] }, (old) =>
            updateTaskQueryShape(old, (groupedTasks) => mergeUpdatedTask(groupedTasks, taskData))
          );
          refreshMyTasksCache(queryClient, {
            userId,
            isAssigned: taskData?.employee?.some(e => {
              const empId = (e.employeeId?._id || e.employeeId || e._id)?.toString();
              return empId === userId;
            }),
            isIT,
            updater: (old) => removeFlatTaskFromCache(old, taskData._id),
          });
          queryClient.invalidateQueries({ queryKey: [activeKey], refetchType: 'active' });
          queryClient.invalidateQueries({ queryKey: [completedKey], refetchType: 'active' });

          window.dispatchEvent(new CustomEvent('task-live-update', {
            detail: { data: taskData, eventType: 'task_completed', triggeredBy: newData.triggeredBy }
          }));
        }
        // ─── Live Employee Hours & Worklog Update ────────────────
        else if (newData.type === "employee_hours_update") {
          if (newData.data) {
            dispatch(setEmployeHours(newData.data));
          }
        }
        // ─── Schedule Invalidation Signal ────────────────────────
        else if (newData.type === "refresh_schedule") {
          console.log('🔄 Live: refresh_schedule signal received — invalidating task caches');
          queryClient.invalidateQueries({ queryKey: ["tasks"] });
          queryClient.invalidateQueries({ queryKey: ["completedTasks"] });
          queryClient.invalidateQueries({ queryKey: ["itTasks"] });
          queryClient.invalidateQueries({ queryKey: ["completedITTasks"] });
        }

        // ─── Notifications ──────────────────────────────────────
        else if (newData.type === "notification") {
          const notification = newData.data;

          // A malformed frame must not reach subscribers: NotificationCenter
          // stores what it receives, so one bad payload used to poison its list
          // and crash the dashboard on every subsequent render.
          if (!notification || typeof notification !== "object") {
            console.warn("[WS] Ignoring malformed notification frame:", newData);
            return;
          }

          const { key, ttl } = notificationKey(notification);

          // Only one tab handles a given notification; siblings drop it.
          const isClaimed = claimNotification(key, ttl, notificationChannelRef.current);

          const isPageVisible =
            typeof document !== 'undefined' && document.visibilityState === 'visible';

          // Tell in-app subscribers (NotificationCenter's list + unread badge).
          // Emitted only when claimed, so the list doesn't gain duplicates in
          // multi-tab setups. Presentation — toast and OS popup — stays here,
          // since this provider is mounted app-wide whereas NotificationCenter
          // only exists on dashboard screens.
          if (isClaimed) {
            window.dispatchEvent(
              new CustomEvent("prosync:notification", { detail: notification })
            );
          }

          if (!isClaimed) {
            // Another tab already showed this one.
          } else if (isPageVisible) {
            // Foreground: in-app toast only. No OS notification — showing both
            // is what made a single event feel like several.
            // Honours the mute toggle in NotificationCenter's header.
            try {
              if (localStorage.getItem('prosync-notification-sound') !== 'off') {
                const audio = new Audio('/notification.wav');
                audio.volume = 0.5;
                audio.play().catch(() => { /* autoplay policy — non-fatal */ });
              }
            } catch { /* no audio/storage support — non-fatal */ }

            addToast({
              title: notification.title || 'Notification',
              description: notification.message,
              color: notification.type === 'error_assigned' ? 'danger' : 'primary',
              timeout: 6000,
            });
          } else if (
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            // Background: one OS notification, tagged so an incoming Web Push
            // with the same tag replaces it rather than stacking a duplicate.
            const browserNotification = new Notification(
              notification.title || 'PROSync Alert',
              {
                body: notification.message,
                icon: '/icon-192.png',
                badge: '/icon-192.png',
                tag: key,
                renotify: false,
                requireInteraction: false,
                silent: false,
              }
            );

            browserNotification.onclick = () => {
              window.focus();
              browserNotification.close();
            };
          }
        }

        // ─── Online users ───────────────────────────────────────
        else if (newData.type === "online_users") {
          // Handled by existing Redux state if needed
        }

      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    wsRef.current = socket;
    setWs(socket);
  // userId intentionally read via userIdRef to avoid recreating the callback
  // (and reconnecting the socket) on every Redux state change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, getReconnectDelay]);

  // ─── Connect/Disconnect lifecycle ────────────────────────────────
  useEffect(() => {
    connectWebSocket();

    return () => {
      // Clear reconnect timer on unmount
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
      }
      // Clear ping interval on unmount
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close(1000, 'Component unmounting'); // 1000 = normal close, won't trigger reconnect
      }
    };
  }, [connectWebSocket]);

  const contextValue = useMemo(() => {
    const rawWs = wsRef.current || ws;
    return {
      ws: rawWs,
      socket: rawWs,
      isConnected,
      send: (data) => {
        const target = wsRef.current || ws;
        if (target && target.readyState === WebSocket.OPEN) {
          target.send(typeof data === "string" ? data : JSON.stringify(data));
        }
      },
      get readyState() {
        const target = wsRef.current || ws;
        return target ? target.readyState : (typeof WebSocket !== "undefined" ? WebSocket.CLOSED : 3);
      }
    };
  }, [isConnected, ws]);

  return (
    <WebSocketContext.Provider value={contextValue}>{children}</WebSocketContext.Provider>
  );
};

// Custom Hook to use WebSocket
export const useWebSocket = () => {
  return useContext(WebSocketContext);
};

// Convenience hook for just the connection status
export const useIsWebSocketConnected = () => {
  const ctx = useContext(WebSocketContext);
  return ctx?.isConnected ?? false;
};
