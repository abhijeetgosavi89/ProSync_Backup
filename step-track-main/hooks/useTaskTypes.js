import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";

// Default task types (fallback if API fails or not configured)
const DEFAULT_TASK_TYPES = ["New", "Revision", "Legacy"];

/**
 * Hook to fetch task types from backend
 * Falls back to default types if API fails
 */
export function useTaskTypes() {
    const user = useSelector((state) => state.user.user);

    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ["taskTypes", "active"],
        queryFn: async () => {
            const res = await GetCall("task-types/active", "", user?.token);
            if (res.status === 200) {
                return res.data?.names || res.data?.taskTypes?.map(t => t.name) || DEFAULT_TASK_TYPES;
            }
            throw new Error("Failed to fetch task types");
        },
        enabled: !!user?.token,
        staleTime: 5 * 60 * 1000, // Cache for 5 minutes
        retry: 1,
        retryDelay: 1000,
    });

    return {
        taskTypes: data || DEFAULT_TASK_TYPES,
        isLoading,
        error,
        refetch,
        // Also provide full objects if needed
        TASK_TYPES: data || DEFAULT_TASK_TYPES,
    };
}

export default useTaskTypes;
