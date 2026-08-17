"use client";

import { useQuery } from "@tanstack/react-query";
import { PostCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

/**
 * Shared React Query hook for the full employee directory.
 * Cached for 10 minutes — survives tab switches and date-range navigation
 * so log-sheet tabs don't re-fetch 1000 users on every interaction.
 */
export function useEmployees(options = {}) {
    const { includeArchived = true, enabled = true } = options;
    const token = useSelector((state) => state.user.user?.token);

    return useQuery({
        queryKey: ["employees", includeArchived ? "include_archived" : "active_only"],
        queryFn: async () => {
            const payload = {
                page: 1,
                limit: 1000,
                ...(includeArchived ? { filter: "include_archived" } : {}),
            };
            const response = await PostCall("user/get-all-user-v2", payload, token);
            if (response?.status === 200) {
                return response.data?.users || [];
            }
            throw new Error("Failed to fetch employees");
        },
        enabled: !!token && enabled,
        staleTime: 10 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
    });
}

export default useEmployees;
