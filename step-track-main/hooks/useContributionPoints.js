// hooks/useContributionPoints.js
// ✅ Employee Contribution Points System
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useSelector } from "react-redux";
import { toast } from "sonner";

// Default Point Types Configuration
const DEFAULT_POINT_TYPES = [
    {
        _id: "task_completion",
        name: "Task Completion",
        description: "Points awarded when a task is completed successfully",
        points: 10,
        category: "completion",
        icon: "CheckCircle",
        color: "#10B981"
    },
    {
        _id: "ot_hours",
        name: "OT Hours",
        description: "Points for overtime work (beyond standard hours)",
        points: 5,
        category: "overtime",
        icon: "Clock",
        color: "#F59E0B",
        perUnit: true,
        unit: "hour"
    },
    {
        _id: "extra_hours",
        name: "Extra Hours",
        description: "Points deducted for unaccounted extra time",
        points: -2,
        category: "penalty",
        icon: "AlertTriangle",
        color: "#EF4444",
        perUnit: true,
        unit: "hour"
    },
    {
        _id: "zero_errors",
        name: "Zero Errors",
        description: "Bonus points for completing a task with no QC errors",
        points: 5,
        category: "quality",
        icon: "Award",
        color: "#8B5CF6"
    },
    {
        _id: "on_time_delivery",
        name: "On-Time Delivery",
        description: "Bonus for delivering task before or on due date",
        points: 3,
        category: "delivery",
        icon: "Zap",
        color: "#06B6D4"
    },
    {
        _id: "late_delivery",
        name: "Late Delivery",
        description: "Penalty for delivering after due date",
        points: -3,
        category: "penalty",
        icon: "AlertCircle",
        color: "#DC2626",
        perDay: true
    },
    {
        _id: "mentoring",
        name: "Mentoring/Training",
        description: "Points for helping train other team members",
        points: 8,
        category: "teamwork",
        icon: "Users",
        color: "#3B82F6"
    },
    {
        _id: "complex_task",
        name: "Complex Task Bonus",
        description: "Extra points for handling complex/difficult tasks",
        points: 5,
        category: "bonus",
        icon: "TrendingUp",
        color: "#A855F7"
    }
];

// Badge Definitions
const DEFAULT_BADGES = [
    {
        _id: "bronze_ot",
        name: "Bronze OT",
        description: "Logged 50 hours of overtime",
        icon: "Medal",
        color: "#CD7F32",
        requirement: { type: "ot_hours", threshold: 50 },
        tier: 1
    },
    {
        _id: "silver_ot",
        name: "Silver OT",
        description: "Logged 100 hours of overtime",
        icon: "Medal",
        color: "#C0C0C0",
        requirement: { type: "ot_hours", threshold: 100 },
        tier: 2
    },
    {
        _id: "gold_ot",
        name: "Gold OT",
        description: "Logged 200 hours of overtime",
        icon: "Medal",
        color: "#FFD700",
        requirement: { type: "ot_hours", threshold: 200 },
        tier: 3
    },
    {
        _id: "quality_star",
        name: "Quality Star",
        description: "Completed 10 tasks with zero errors",
        icon: "Star",
        color: "#8B5CF6",
        requirement: { type: "zero_error_tasks", threshold: 10 },
        tier: 1
    },
    {
        _id: "speed_demon",
        name: "Speed Demon",
        description: "Delivered 20 tasks ahead of schedule",
        icon: "Zap",
        color: "#F59E0B",
        requirement: { type: "early_deliveries", threshold: 20 },
        tier: 2
    },
    {
        _id: "team_player",
        name: "Team Player",
        description: "Accumulated 500 contribution points",
        icon: "Users",
        color: "#10B981",
        requirement: { type: "total_points", threshold: 500 },
        tier: 2
    },
    {
        _id: "mvp",
        name: "MVP",
        description: "Accumulated 1000 contribution points",
        icon: "Crown",
        color: "#EC4899",
        requirement: { type: "total_points", threshold: 1000 },
        tier: 3
    },
    {
        _id: "task_master",
        name: "Task Master",
        description: "Completed 100 tasks",
        icon: "Trophy",
        color: "#3B82F6",
        requirement: { type: "total_tasks", threshold: 100 },
        tier: 3
    }
];

/**
 * Hook to fetch and manage point types configuration
 */
export function usePointTypes() {
    const user = useSelector((state) => state.user.user);
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: ["pointTypes"],
        queryFn: async () => {
            try {
                const res = await axios.get("/api/contribution/point-types");
                if (res.status === 200 && res.data?.pointTypes) {
                    return res.data.pointTypes;
                }
                return DEFAULT_POINT_TYPES;
            } catch {
                return DEFAULT_POINT_TYPES;
            }
        },
        staleTime: 10 * 60 * 1000,
        initialData: DEFAULT_POINT_TYPES,
        enabled: !!user?.token,
    });

    const createMutation = useMutation({
        mutationFn: async (data) => axios.post("/api/contribution/point-types", data).then(r => r.data),
        onSuccess: () => {
            queryClient.invalidateQueries(["pointTypes"]);
            toast.success("Point Type created");
        },
        onError: (e) => toast.error(e.message)
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, data }) => axios.put(`/api/contribution/point-types/${id}`, data).then(r => r.data),
        onSuccess: () => {
            queryClient.invalidateQueries(["pointTypes"]);
            toast.success("Point Type updated");
        },
        onError: (e) => toast.error(e.message)
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => axios.delete(`/api/contribution/point-types/${id}`).then(r => r.data),
        onSuccess: () => {
            queryClient.invalidateQueries(["pointTypes"]);
            toast.success("Point Type deleted");
        },
        onError: (e) => toast.error(e.message)
    });

    return {
        pointTypes: query.data || DEFAULT_POINT_TYPES,
        isLoading: query.isLoading,
        refetch: query.refetch,
        createPointType: createMutation.mutate,
        updatePointType: updateMutation.mutate,
        deletePointType: deleteMutation.mutate,
    };
}

/**
 * Hook to fetch and manage badges configuration
 */
export function useBadges() {
    const user = useSelector((state) => state.user.user);
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: ["badges"],
        queryFn: async () => {
            try {
                const res = await axios.get("/api/contribution/badges");
                if (res.status === 200 && res.data?.badges) {
                    return res.data.badges;
                }
                return DEFAULT_BADGES;
            } catch {
                return DEFAULT_BADGES;
            }
        },
        staleTime: 10 * 60 * 1000,
        initialData: DEFAULT_BADGES,
        enabled: !!user?.token,
    });

    const createMutation = useMutation({
        mutationFn: async (data) => axios.post("/api/contribution/badges", data).then(r => r.data),
        onSuccess: () => {
            queryClient.invalidateQueries(["badges"]);
            toast.success("Badge created");
        },
        onError: (e) => toast.error(e.message)
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, data }) => axios.put(`/api/contribution/badges/${id}`, data).then(r => r.data),
        onSuccess: () => {
            queryClient.invalidateQueries(["badges"]);
            toast.success("Badge updated");
        },
        onError: (e) => toast.error(e.message)
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => axios.delete(`/api/contribution/badges/${id}`).then(r => r.data),
        onSuccess: () => {
            queryClient.invalidateQueries(["badges"]);
            toast.success("Badge deleted");
        },
        onError: (e) => toast.error(e.message)
    });

    return {
        badges: query.data || DEFAULT_BADGES,
        isLoading: query.isLoading,
        refetch: query.refetch,
        createBadge: createMutation.mutate,
        updateBadge: updateMutation.mutate,
        deleteBadge: deleteMutation.mutate,
    };
}

/**
 * Hook to fetch employee contribution stats
 */
export function useEmployeeContributions(employeeId) {
    const user = useSelector((state) => state.user.user);

    const query = useQuery({
        queryKey: ["employeeContributions", employeeId],
        queryFn: async () => {
            try {
                const res = await axios.get(`/api/contribution/employee/${employeeId}`);
                if (res.status === 200 && res.data) {
                    return res.data;
                }
                return getDefaultEmployeeStats();
            } catch {
                return getDefaultEmployeeStats();
            }
        },
        staleTime: 5 * 60 * 1000,
        enabled: !!user?.token && !!employeeId,
    });

    return {
        contributions: query.data || getDefaultEmployeeStats(),
        isLoading: query.isLoading,
        refetch: query.refetch,
    };
}

/**
 * Hook to add contribution points (For manual awards)
 */
export function useAddContribution() {
    const user = useSelector((state) => state.user.user);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ employeeId, pointTypeId, amount = 1, taskId, reason }) => {
            const res = await axios.post("/api/contribution/add", {
                employeeId,
                pointTypeId,
                amount,
                taskId,
                reason,
            });
            return res.data;
        },
        onSuccess: (_, variables) => {
            // Invalidate employee contributions cache
            queryClient.invalidateQueries(["employeeContributions", variables.employeeId]);
        },
    });
}

/**
 * Calculate points for a task based on completion
 */
export function calculateTaskPoints(task, pointTypes = DEFAULT_POINT_TYPES) {
    let totalPoints = 0;
    const breakdown = [];

    // Task completion points
    const taskCompletionPoints = pointTypes.find(p => p._id === "task_completion")?.points || 10;
    totalPoints += taskCompletionPoints;
    breakdown.push({ type: "Task Completion", points: taskCompletionPoints });

    // OT Hours points (per hour)
    if (task.otHours > 0) {
        const otPointsPerHour = pointTypes.find(p => p._id === "ot_hours")?.points || 5;
        const otPoints = Math.floor(task.otHours) * otPointsPerHour;
        totalPoints += otPoints;
        breakdown.push({ type: "OT Hours", points: otPoints, details: `${task.otHours}h × ${otPointsPerHour}` });
    }

    // Extra Hours penalty (per hour)
    if (task.extraHours > 0) {
        const extraPointsPerHour = pointTypes.find(p => p._id === "extra_hours")?.points || -2;
        const extraPoints = Math.floor(task.extraHours) * extraPointsPerHour;
        totalPoints += extraPoints;
        breakdown.push({ type: "Extra Hours", points: extraPoints, details: `${task.extraHours}h × ${extraPointsPerHour}` });
    }

    // Zero errors bonus
    if (task.totalErrorCount === 0) {
        const zeroErrorPoints = pointTypes.find(p => p._id === "zero_errors")?.points || 5;
        totalPoints += zeroErrorPoints;
        breakdown.push({ type: "Zero Errors", points: zeroErrorPoints });
    }

    // On-time delivery
    if (task.dueDate && task.completedAt) {
        const isOnTime = new Date(task.completedAt) <= new Date(task.dueDate);
        if (isOnTime) {
            const onTimePoints = pointTypes.find(p => p._id === "on_time_delivery")?.points || 3;
            totalPoints += onTimePoints;
            breakdown.push({ type: "On-Time Delivery", points: onTimePoints });
        } else {
            const daysLate = Math.ceil((new Date(task.completedAt) - new Date(task.dueDate)) / (1000 * 60 * 60 * 24));
            const latePointsPerDay = pointTypes.find(p => p._id === "late_delivery")?.points || -3;
            const latePoints = daysLate * latePointsPerDay;
            totalPoints += latePoints;
            breakdown.push({ type: "Late Delivery", points: latePoints, details: `${daysLate} days late` });
        }
    }

    // Complex task bonus
    if (task.difficultyLevel === "Complex") {
        const complexPoints = pointTypes.find(p => p._id === "complex_task")?.points || 5;
        totalPoints += complexPoints;
        breakdown.push({ type: "Complex Task Bonus", points: complexPoints });
    }

    return { totalPoints, breakdown };
}

/**
 * Check earned badges for an employee
 */
export function checkEarnedBadges(employeeStats, badges = DEFAULT_BADGES) {
    const earned = [];

    badges.forEach(badge => {
        let isEarned = false;
        const { type, threshold } = badge.requirement;

        switch (type) {
            case "ot_hours":
                isEarned = (employeeStats.totalOTHours || 0) >= threshold;
                break;
            case "zero_error_tasks":
                isEarned = (employeeStats.zeroErrorTasks || 0) >= threshold;
                break;
            case "early_deliveries":
                isEarned = (employeeStats.earlyDeliveries || 0) >= threshold;
                break;
            case "total_points":
                isEarned = (employeeStats.totalPoints || 0) >= threshold;
                break;
            case "total_tasks":
                isEarned = (employeeStats.totalTasks || 0) >= threshold;
                break;
            default:
                break;
        }

        if (isEarned) {
            earned.push(badge);
        }
    });

    return earned;
}

// Default employee stats structure
function getDefaultEmployeeStats() {
    return {
        totalPoints: 0,
        totalTasks: 0,
        totalOTHours: 0,
        totalExtraHours: 0,
        zeroErrorTasks: 0,
        earlyDeliveries: 0,
        lateDeliveries: 0,
        breakdown: {
            completion: 0,
            overtime: 0,
            quality: 0,
            delivery: 0,
            penalty: 0,
            bonus: 0,
        },
        history: [],
        badges: [],
    };
}

export { DEFAULT_POINT_TYPES, DEFAULT_BADGES };
export default usePointTypes;
