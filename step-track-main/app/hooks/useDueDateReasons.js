import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";

export const DEFAULT_DUE_DATE_REASONS = [
    "Client revised the date",
    "Scope change / additional work",
    "Waiting for client information (RFI)",
    "Resource availability",
    "Priority change",
    "Internal planning",
    "Date entered by mistake",
    "Other",
];
const FALLBACK = Object.freeze(DEFAULT_DUE_DATE_REASONS.map((name) => ({ name, isActive: true })));

/**
 * Reasons offered when a task's Due Date changes (Settings → Due Date Reasons).
 * Cached for 5 minutes and cleared when Settings saves, so a newly added reason shows up in the task editor straight away.
 */
export function useDueDateReasons({ all = false, enabled = true } = {}) {
    const token = useSelector((s) => s.user?.user?.token);
    const qc = useQueryClient();
    const q = useQuery({
        queryKey: ["dueDateReasons", all],
        queryFn: async () => {
            const r = await GetCall(`due-date-reasons${all ? "?all=1" : ""}`, null, token, { suppressErrorToast: true });
            const list = r?.data?.reasons;
            return Array.isArray(list) && list.length ? list : DEFAULT_DUE_DATE_REASONS.map((name, i) => ({ name, order: i + 1, isActive: true }));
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
        refresh: () => qc.invalidateQueries({ queryKey: ["dueDateReasons"] }),
    };
}

export default useDueDateReasons;
