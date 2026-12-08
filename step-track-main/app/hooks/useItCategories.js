import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";
import { DEFAULT_IT_CATEGORIES } from "@/app/utils/itConstants";

/** IT categories (Settings → IT Categories), cached for 10 minutes. Falls back to the defaults. */
export function useItCategories({ all = false, enabled = true } = {}) {
    const token = useSelector((s) => s.user?.user?.token);
    const q = useQuery({
        queryKey: ["itCategories", all],
        queryFn: async () => {
            const r = await GetCall(`it-categories${all ? "?all=1" : ""}`, null, token, { suppressErrorToast: true });
            return r?.data?.categories?.length ? r.data : { categories: DEFAULT_IT_CATEGORIES, defaults: true };
        },
        enabled: !!token && enabled,
        staleTime: 10 * 60 * 1000,
        refetchOnWindowFocus: false,
    });
    return { categories: q.data?.categories || DEFAULT_IT_CATEGORIES, defaults: q.data?.defaults ?? true, isLoading: q.isLoading, refetch: q.refetch };
}

export default useItCategories;
