
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";

export const useTeams = () => {
    const user = useSelector((state) => state.user.user);
    const token = user?.token;

    const query = useQuery({
        queryKey: ["teams"],
        queryFn: async () => {
            if (!token) return [];
            const response = await GetCall("v1/teams", {}, token);
            if (response.data.success) {
                return response.data.teams;
            }
            return [];
        },
        staleTime: 5 * 60 * 1000, // 5 minutes cache
        enabled: !!token,
        refetchOnWindowFocus: false,
    });

    return {
        teams: query.data || [],
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
    };
};

export default useTeams;
