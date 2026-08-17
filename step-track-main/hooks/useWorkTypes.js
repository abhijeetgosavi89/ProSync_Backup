// hooks/useWorkTypes.js
// ✅ React Query hook for fetching and caching Work Types (Employee Skills/Roles)
import { useQuery } from "@tanstack/react-query";
import { GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

// Default Work Types (fallback if API not available)
// These represent employee roles/skills in task assignments
const DEFAULT_WORK_TYPES = [
    {
        _id: "1",
        name: "Designer",
        color: "#3B82F6",
        isActive: true,
        description: "Primary drafting and design work",
        pointsMultiplier: 1.0
    },
    {
        _id: "2",
        name: "Record Owner",
        color: "#10B981",
        isActive: true,
        description: "Project owner and main coordinator",
        pointsMultiplier: 1.2
    },
    {
        _id: "3",
        name: "Task Leader",
        color: "#F59E0B",
        isActive: true,
        description: "Leads task execution and coordination",
        pointsMultiplier: 1.3
    },
    {
        _id: "4",
        name: "QC Member",
        color: "#8B5CF6",
        isActive: true,
        description: "Quality control review",
        pointsMultiplier: 1.1
    },
    {
        _id: "5",
        name: "QC+Task Leader",
        color: "#EC4899",
        isActive: true,
        description: "Combined QC and task leadership role",
        pointsMultiplier: 1.4
    },
    {
        _id: "6",
        name: "QC+Record Owner",
        color: "#14B8A6",
        isActive: true,
        description: "Combined QC and record ownership role",
        pointsMultiplier: 1.4
    },
    {
        _id: "7",
        name: "Record Owner+Task Leader",
        color: "#F97316",
        isActive: true,
        description: "Combined record owner and task leader role",
        pointsMultiplier: 1.5
    },
];

/**
 * Hook to fetch and cache Work Types
 * @returns {Object} { workTypes, workTypeNames, isLoading, error, refetch }
 */
export function useWorkTypes() {
    const user = useSelector((state) => state.user.user);

    const query = useQuery({
        queryKey: ["workTypes"],
        queryFn: async () => {
            try {
                const res = await GetCall("work-types", {}, user?.token);
                if (res.status === 200 && res.data?.workTypes) {
                    return res.data.workTypes.filter((t) => t.isActive !== false);
                }
                // Fallback to localStorage if API not available
                const stored = localStorage.getItem("prosync_work_types");
                if (stored) {
                    return JSON.parse(stored);
                }
                return DEFAULT_WORK_TYPES;
            } catch (error) {
                console.log("Using default work types (API not available)");
                // Try localStorage
                const stored = localStorage.getItem("prosync_work_types");
                if (stored) {
                    return JSON.parse(stored);
                }
                return DEFAULT_WORK_TYPES;
            }
        },
        staleTime: 5 * 60 * 1000, // 5 minutes cache
        cacheTime: 30 * 60 * 1000, // 30 minutes in cache
        enabled: !!user?.token,
        refetchOnWindowFocus: false,
    });

    // Return just the names for dropdown compatibility
    const workTypeNames = (query.data || DEFAULT_WORK_TYPES).map((t) => t.name);

    return {
        workTypes: query.data || DEFAULT_WORK_TYPES,
        workTypeNames,
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
    };
}

/**
 * Get just the work type names (for simple dropdowns)
 * @returns {string[]} Array of work type names
 */
export function useWorkTypeNames() {
    const { workTypeNames, isLoading } = useWorkTypes();
    return { names: workTypeNames, isLoading };
}

/**
 * Get work type by name
 * @param {string} name - Work type name
 * @returns {Object|null} Work type object or null
 */
export function useWorkTypeByName(name) {
    const { workTypes } = useWorkTypes();
    return workTypes.find(wt => wt.name.toLowerCase() === name?.toLowerCase()) || null;
}

export default useWorkTypes;
