// hooks/useOrderTypes.js
// ✅ React Query hook for fetching and caching Order Types from Backend
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";

/**
 * Hook to fetch and cache Order Types
 * @param {string} [teamId] - Optional team ID to filter order types
 * @param {string} [token] - Optional auth token
 * @returns {Object} { orderTypes, isLoading, error, refetch }
 */
export const useOrderTypes = (teamId = null, token = null) => {
    const user = useSelector((state) => state.user.user);
    // Use passed token or fallback to store token
    const authToken = token || user?.token;

    const query = useQuery({
        queryKey: ["orderTypes", teamId],
        queryFn: async () => {
            if (!authToken) return [];

            // Build query params
            const params = {};
            if (teamId) params.teamId = teamId;

            const response = await GetCall("v1/order-types", params, authToken);
            if (response.data.success) {
                return response.data.orderTypes;
            }
            return [];
        },
        staleTime: 5 * 60 * 1000, // 5 minutes cache
        enabled: !!authToken,
        refetchOnWindowFocus: false,
    });

    // Return just the names for dropdown compatibility
    const orderTypeNames = (query.data || []).map((t) => t.name);

    return {
        orderTypes: query.data || [],
        orderTypeNames,
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
    };
}

/**
 * Get just the order type names (for simple dropdowns)
 * @returns {string[]} Array of order type names
 */
export function useOrderTypeNames() {
    const { orderTypeNames, isLoading } = useOrderTypes();
    return { names: orderTypeNames, isLoading };
}

export default useOrderTypes;
