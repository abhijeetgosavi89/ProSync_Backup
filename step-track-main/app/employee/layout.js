"use client";

import { usePresence } from "../hooks/usePresence";

// ✅ Presence Tracker - Automatically tracks user online status
function PresenceTracker() {
  usePresence();
  return null;
}

export default function EmployeeLayout({ children }) {
  return <>
    <PresenceTracker />
    {children}
  </>;
}
