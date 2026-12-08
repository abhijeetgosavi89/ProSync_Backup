import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";

/**
 * Teams.
 *  - `teams`     ACTIVE teams only: use for anything that picks a team for NEW work (new tasks, order types, projects…).
 *  - `allTeams`  every team including disabled ones: use to show names/filters for existing tasks and in reports,
 *                and to keep a task's already-assigned disabled team visible while editing it.
 * Disabling a team never removes it from old tasks; it only hides it from `teams`.
 */
export const useTeams = () => {
    const user = useSelector((state) => state.user.user);
    const token = user?.token;

    const query = useQuery({
        queryKey: ["teams", "all"],
        queryFn: async () => {
            if (!token) return [];
            const response = await GetCall("v1/teams", { includeInactive: 1 }, token);
            if (response.data.success) {
                return response.data.teams;
            }
            return [];
        },
        staleTime: 5 * 60 * 1000, // 5 minutes cache
        enabled: !!token,
        refetchOnWindowFocus: false,
    });

    const allTeams = useMemo(() => query.data || [], [query.data]);
    const teams = useMemo(() => allTeams.filter((t) => t.isActive !== false), [allTeams]);

    return {
        teams,
        allTeams,
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
    };
};

export default useTeams;
