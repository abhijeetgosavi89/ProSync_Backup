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
            const res = await PutCall(endpoint, payload, token);
            if (res.status !== 200) throw new Error("Failed to complete task");
            return res.data;
        },
        onSuccess: () => {
            toast.success("Task marked as completed");
        },
        onError: (error) => {
            toast.error("Failed to complete task", { description: error.message });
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
            const res = await DeleteCall(endpoint, { id }, token);
            if (!res || res.status !== 200) {
                throw new Error(res?.data?.message || "Failed to delete task");
            }
            return { ...res.data, isIT };
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["tasks"] });
            queryClient.invalidateQueries({ queryKey: ["completedTasks"] });
            queryClient.invalidateQueries({ queryKey: ["itTasks"] });
            queryClient.invalidateQueries({ queryKey: ["completedITTasks"] });
            queryClient.invalidateQueries({ queryKey: ["myTasks"] });
            toast.success("Task deleted successfully");
        },
        onError: (error) => {
            toast.error("Failed to delete task", { description: error.message });
        },
    });

    return {
        completeTask: completeTaskMutation,
        deleteTask: deleteTaskMutation,
    };
};
