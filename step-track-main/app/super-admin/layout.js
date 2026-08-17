"use client";

import { usePresence } from "../hooks/usePresence";

// ✅ Presence Tracker Component - Automatically tracks user online status
function PresenceTracker() {
  usePresence(); // Starts heartbeat and activity tracking
  return null;
}

export default function AdminLayout({ children }) {
  return <>
    <PresenceTracker />
    {children}
  </>;
}
