import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";

export const DEFAULT_ERROR_REASONS = [
    "Missed drawing / detail",
    "Wrong dimension or measurement",
    "Scope not followed",
    "Incorrect standard / specification",
    "Template or format issue",
    "Not checked before submission",
    "Client instruction missed",
    "Software / file issue",
    "Other",
];
const FALLBACK = Object.freeze(DEFAULT_ERROR_REASONS.map((name) => ({ name, isActive: true })));

/**
 * Reasons offered for a QC error (error window) (Settings → Error Reasons).
 * Cached for 5 minutes and cleared when Settings saves, so a newly added reason shows up in the error window straight away.
 */
export function useErrorReasons({ all = false, enabled = true } = {}) {
    const token = useSelector((s) => s.user?.user?.token);
    const qc = useQueryClient();
    const q = useQuery({
        queryKey: ["errorReasons", all],
        queryFn: async () => {
            const r = await GetCall(`error-reasons${all ? "?all=1" : ""}`, null, token, { suppressErrorToast: true });
            const list = r?.data?.reasons;
            return Array.isArray(list) && list.length ? list : DEFAULT_ERROR_REASONS.map((name, i) => ({ name, order: i + 1, isActive: true }));
        },
        enabled: !!token && enabled,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: true,
    });
    // Same array on every render while loading: a fresh fallback each time made pages that copy
    // the list into state re-render forever ("Maximum update depth exceeded").
    const reasons = q.data || FALLBACK;
    const names = useMemo(() => reasons.filter((r) => r.isActive !== false).map((r) => r.name), [reasons]);
    return {
        reasons,
        names,
        isLoading: q.isLoading,
        refetch: q.refetch,
        refresh: () => qc.invalidateQueries({ queryKey: ["errorReasons"] }),
    };
}

export default useErrorReasons;
