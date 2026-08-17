"use client";

import { QueryClient } from "@tanstack/react-query";

/**
 * Shared QueryClient instance — used by both Providers and WebSocketContext
 * so that WebSocket messages can surgically update the React Query cache
 * without triggering a full page refetch.
 */
export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
        },
    },
});
