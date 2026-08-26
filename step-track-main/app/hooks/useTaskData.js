"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { GetCall, PutCall, DeleteCall, PostCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { toast } from "sonner";

// Helper to get token
const useAuthToken = () => {
    return useSelector((state) => state.user.user?.token);
};

export const useTasks = (options = {}) => {
    const { page = 1, limit = 100, search = "", quickFilter = "all" } = options;
    const token = useAuthToken();
    return useQuery({
        queryKey: ["tasks", page, limit, search, quickFilter],
        queryFn: async () => {
            const res = await GetCall("task/all", { page, limit, search, quickFilter }, token);
            // Default to empty array if tasks not present, but return metadata
            return res.data || { tasks: [], totalCount: 0, page, limit };
        },
        enabled: !!token,
        staleTime: 5 * 60 * 1000,     // 5 min — safety net if WebSocket events are missed
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,      // Refetch when network reconnects (catches missed WS events)
        structuralSharing: true,
    });
};

export const useCompletedTasks = (options = {}) => {
    const {
        page = 1,
        limit = 100,
        enabled = true,
        startDate,
        endDate,
        search = "",
    } = options;
    const token = useAuthToken();
    const rangeStart = startDate && String(startDate).trim() ? String(startDate).trim() : null;
    const rangeEnd = endDate && String(endDate).trim() ? String(endDate).trim() : null;
    const hasRange = !!(rangeStart && rangeEnd);

    return useQuery({
        queryKey: ["completedTasks", page, limit, hasRange ? rangeStart : "all", hasRange ? rangeEnd : "all", search],
        queryFn: async () => {
            try {
                const params = { page, limit, search };
                if (hasRange) {
                    params.startDate = rangeStart;
                    params.endDate = rangeEnd;
                }
                const res = await GetCall("completed-live-task", params, token);
                return res.data || { tasks: [], totalCount: 0, page, limit };
            } catch (error) {
                console.error("Failed to fetch completed tasks:", error);
                return { tasks: [], totalCount: 0, page, limit };
            }
        },
        enabled: !!token && enabled,
        staleTime: 5 * 60 * 1000,   // 5 min — stale but not refetched unless param changes
        gcTime: 10 * 60 * 1000,     // 10 min — evict old pages from memory after 10 min
        retry: 1,
    });
};

export const useMyTasks = (userId) => {
    const token = useAuthToken();
    return useQuery({
        queryKey: ["myTasks", userId],
        queryFn: async () => {
            const res = await PostCall("user-recent-tasks", { userId, limit: 500 }, token); // ✅ Increased from 100 to prevent silent truncation
            return res.data?.tasks || [];
        },
        enabled: !!token && !!userId,
        staleTime: 2 * 60 * 1000,   // 2 min — prevent re-fetching 500 records on every tab switch
        refetchOnWindowFocus: false,
    });
};


export const useITTasks = (options = {}) => {
    const { page = 1, limit = 100, search = "", quickFilter = "all", enabled = true } = options;
    const token = useAuthToken();
    return useQuery({
        queryKey: ["itTasks", page, limit, search, quickFilter],
        queryFn: async () => {
            const res = await GetCall("it-task/all", { page, limit, search, quickFilter }, token);
            if (res.data && Array.isArray(res.data.tasks)) {
                // Map IT Tasks to standard task structure for seamless UI compatibility
                const mappedGroups = res.data.tasks.map(group => ({
                    clientName: "IT",
                    departmentName: group.projectName,
                    tasks: group.tasks.map(t => ({
                        ...t,
                        project: {
                            _id: t.projectId,
                            projectName: t.projectName,
                            projectNumber: `IT-${t._id?.slice(-6).toUpperCase() || 'XXX'}`,
                            clientName: "IT",
                            clientDepartment: t.projectName,
                            projectType: "it",
                            isITProject: true,
                            taskOwnerName: t.recordOwnerName || ""
                        },
                        clientName: "IT",
                        clientShortName: "IT",
                        draftingStatus: t.taskStatus,
                        orderType: [t.taskName || "IT Task"],
                        dueDate: t.assignedDate,
                        assignedDate: t.assignedDate,
                        completedAt: t.modifiedAt,
                        updatedAt: t.modifiedAt,
                        isITTask: true
                    }))
                }));
                return {
                    ...res.data,
                    tasks: mappedGroups
                };
            }
            return res.data || { tasks: [], totalCount: 0, page, limit };
        },
        enabled: !!token && enabled,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        structuralSharing: true,
    });
};

export const useCompletedITTasks = (options = {}) => {
    const {
        page = 1,
        limit = 100,
        enabled = true,
        startDate,
        endDate,
        search = "",
    } = options;
    const token = useAuthToken();
    const rangeStart = startDate && String(startDate).trim() ? String(startDate).trim() : null;
    const rangeEnd = endDate && String(endDate).trim() ? String(endDate).trim() : null;
    const hasRange = !!(rangeStart && rangeEnd);

    return useQuery({
        queryKey: ["completedITTasks", page, limit, hasRange ? rangeStart : "all", hasRange ? rangeEnd : "all", search],
        queryFn: async () => {
            try {
                const params = { page, limit, search };
                if (hasRange) {
                    params.startDate = rangeStart;
                    params.endDate = rangeEnd;
                }
                const res = await GetCall("completed-it-task", params, token);
                if (res.data && Array.isArray(res.data.tasks)) {
                    // Map IT Tasks to standard task structure for seamless UI compatibility
                    const mappedGroups = res.data.tasks.map(group => ({
                        clientName: "IT",
                        departmentName: group.projectName,
                        tasks: group.tasks.map(t => ({
                            ...t,
                            project: {
                                _id: t.projectId,
                                projectName: t.projectName,
                                projectNumber: `IT-${t._id?.slice(-6).toUpperCase() || 'XXX'}`,
                                clientName: "IT",
                                clientDepartment: t.projectName,
                                projectType: "it",
                                isITProject: true,
                                taskOwnerName: t.recordOwnerName || ""
                            },
                            clientName: "IT",
                            clientShortName: "IT",
                            draftingStatus: t.taskStatus,
                            orderType: [t.taskName || "IT Task"],
                            dueDate: t.assignedDate,
                            assignedDate: t.assignedDate,
                            completedAt: t.modifiedAt,
                            updatedAt: t.modifiedAt,
                            isITTask: true
                        }))
                    }));
                    return {
                        ...res.data,
                        tasks: mappedGroups
                    };
                }
                return res.data || { tasks: [], totalCount: 0, page, limit };
            } catch (error) {
                console.error("Failed to fetch completed IT tasks:", error);
                return { tasks: [], totalCount: 0, page, limit };
            }
        },
        enabled: !!token && enabled,
        staleTime: 5 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
        retry: 1,
    });
};

/**
 * Every task cache that can be affected by a create/update/delete/complete.
 * Kept in one place so a new mutation can't silently forget one — which is
 * exactly how "complete task" ended up leaving the task visible in the active
 * list, making a successful save look like a failed one.
 */
const TASK_QUERY_KEYS = ["tasks", "completedTasks", "itTasks", "completedITTasks", "myTasks"];

const invalidateTaskCaches = (queryClient) => {
    TASK_QUERY_KEYS.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
};

/** Surface the server's reason, not just the generic Error.message. */
const describeFailure = (error, fallback) =>
    error?.userMessage || error?.response?.data?.message || error?.message || fallback;

export const useTaskMutations = () => {
    const token = useAuthToken();
    const queryClient = useQueryClient();

    const completeTaskMutation = useMutation({
        mutationFn: async (task) => {
            const isIT = task.isITTask || task.project?.isITProject;
            const payload = {
                ...task,
                draftingStatus: "Completed",
            };
            if (isIT) {
                payload.taskStatus = "Completed";
            }
            const endpoint = isIT ? "it-task" : "task";
            // `suppressErrorToast` — this mutation's onError renders the message
            // with task context, so letting apicall also toast would double up.
            const res = await PutCall(endpoint, payload, token, { suppressErrorToast: true });
            if (!res || res.status !== 200) {
                throw new Error(res?.data?.message || "Failed to complete task");
            }
            return res.data;
        },
        onSuccess: () => {
            // Without this the task stayed in the active list after completing,
            // which was indistinguishable from the save not working at all.
            invalidateTaskCaches(queryClient);
            toast.success("Task marked as completed");
        },
        onError: (error) => {
            toast.error("Couldn't complete task", {
                description: describeFailure(error, "The server rejected the change."),
            });
        },
    });

    const deleteTaskMutation = useMutation({
        mutationFn: async (idOrObj) => {
            let id = idOrObj;
            let isIT = false;
            if (typeof idOrObj === "object" && idOrObj !== null) {
                id = idOrObj.id?.toString?.() || idOrObj.id;
                isIT = idOrObj.isIT;
            }
            if (!id) {
                throw new Error("Task id is missing");
            }
            const endpoint = isIT ? "it-task" : "task";
            const res = await DeleteCall(endpoint, { id }, token, { suppressErrorToast: true });
            if (!res || res.status !== 200) {
                throw new Error(res?.data?.message || "Failed to delete task");
            }
            return { ...res.data, isIT };
        },
        onSuccess: () => {
            invalidateTaskCaches(queryClient);
            toast.success("Task deleted successfully");
        },
        onError: (error) => {
            toast.error("Couldn't delete task", {
                description: describeFailure(
                    error,
                    "The server rejected the delete. It may be locked or already removed."
                ),
            });
        },
    });

    return {
        completeTask: completeTaskMutation,
        deleteTask: deleteTaskMutation,
    };
};
