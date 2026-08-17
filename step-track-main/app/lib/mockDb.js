// app/lib/mockDb.js
// Mock Database for development (in-memory persistence)

export const db = {
    orderTypes: [
        {
            _id: "1",
            name: "Takeoff",
            color: "#3B82F6",
            isActive: true,
            description: "Initial takeoff work",
            taskCategories: [
                { name: "Review", defaultHours: 1 },
                { name: "AutoCAD Work", defaultHours: 3 },
                { name: "Excel Work", defaultHours: 1 },
                { name: "PDF", defaultHours: 0.5 },
                { name: "1st QC 10%", defaultHours: 0.5 },
                { name: "Time For Corrections 10%", defaultHours: 0.5 },
            ]
        },
        {
            _id: "2",
            name: "Correction",
            color: "#F59E0B",
            isActive: true,
            description: "Correction work order",
            taskCategories: [
                { name: "Review Corrections", defaultHours: 0.5 },
                { name: "Apply Corrections", defaultHours: 2 },
                { name: "QC Review", defaultHours: 0.5 },
            ]
        },
        {
            _id: "3",
            name: "Submission",
            color: "#10B981",
            isActive: true,
            description: "Final submission work",
            taskCategories: [
                { name: "Final Review", defaultHours: 1 },
                { name: "Documentation", defaultHours: 1 },
                { name: "Package Prep", defaultHours: 0.5 },
            ]
        },
        {
            _id: "4",
            name: "Shop drawing",
            color: "#8B5CF6",
            isActive: true,
            description: "Shop drawing related work",
            taskCategories: [
                { name: "Drawing Review", defaultHours: 1 },
                { name: "Drafting Work", defaultHours: 4 },
                { name: "Quality Check", defaultHours: 1 },
            ]
        },
    ],
    workTypes: [
        { _id: "1", name: "Designer", color: "#3B82F6", isActive: true, description: "Primary drafting and design work", pointsMultiplier: 1.0, icon: "Briefcase" },
        { _id: "2", name: "Record Owner", color: "#10B981", isActive: true, description: "Project owner and main coordinator", pointsMultiplier: 1.2, icon: "Crown" },
        { _id: "3", name: "Task Leader", color: "#F59E0B", isActive: true, description: "Leads task execution and coordination", pointsMultiplier: 1.3, icon: "UserCheck" },
        { _id: "4", name: "QC Member", color: "#8B5CF6", isActive: true, description: "Quality control review", pointsMultiplier: 1.1, icon: "Shield" },
        { _id: "5", name: "QC+Task Leader", color: "#EC4899", isActive: true, description: "Combined QC and task leadership role", pointsMultiplier: 1.4, icon: "UserCheck" },
        { _id: "6", name: "QC+Record Owner", color: "#14B8A6", isActive: true, description: "Combined QC and record ownership role", pointsMultiplier: 1.4, icon: "Shield" },
        { _id: "7", name: "Record Owner+Task Leader", color: "#F97316", isActive: true, description: "Combined record owner and task leader role", pointsMultiplier: 1.5, icon: "Crown" },
    ],
    pointTypes: [
        { _id: "task_completion", name: "Task Completion", description: "Points awarded when a task is completed successfully", points: 10, category: "completion", icon: "CheckCircle", color: "#10B981" },
        { _id: "ot_hours", name: "OT Hours", description: "Points for overtime work (beyond standard hours)", points: 5, category: "overtime", icon: "Clock", color: "#F59E0B", perUnit: true, unit: "hour" },
        { _id: "extra_hours", name: "Extra Hours", description: "Points deducted for unaccounted extra time", points: -2, category: "penalty", icon: "AlertTriangle", color: "#EF4444", perUnit: true, unit: "hour" },
        { _id: "zero_errors", name: "Zero Errors", description: "Bonus points for completing a task with no QC errors", points: 5, category: "quality", icon: "Award", color: "#8B5CF6" },
        { _id: "on_time_delivery", name: "On-Time Delivery", description: "Bonus for delivering task before or on due date", points: 3, category: "delivery", icon: "Zap", color: "#06B6D4" },
        { _id: "late_delivery", name: "Late Delivery", description: "Penalty for delivering after due date", points: -3, category: "penalty", icon: "AlertCircle", color: "#DC2626", perDay: true },
        { _id: "mentoring", name: "Mentoring/Training", description: "Points for helping train other team members", points: 8, category: "teamwork", icon: "Users", color: "#3B82F6" },
        { _id: "complex_task", name: "Complex Task Bonus", description: "Extra points for handling complex/difficult tasks", points: 5, category: "bonus", icon: "TrendingUp", color: "#A855F7" }
    ],
    badges: [
        { _id: "bronze_ot", name: "Bronze OT", description: "Logged 50 hours of overtime", icon: "Medal", color: "#CD7F32", requirement: { type: "ot_hours", threshold: 50 }, tier: 1 },
        { _id: "silver_ot", name: "Silver OT", description: "Logged 100 hours of overtime", icon: "Medal", color: "#C0C0C0", requirement: { type: "ot_hours", threshold: 100 }, tier: 2 },
        { _id: "gold_ot", name: "Gold OT", description: "Logged 200 hours of overtime", icon: "Medal", color: "#FFD700", requirement: { type: "ot_hours", threshold: 200 }, tier: 3 },
        { _id: "quality_star", name: "Quality Star", description: "Completed 10 tasks with zero errors", icon: "Star", color: "#8B5CF6", requirement: { type: "zero_error_tasks", threshold: 10 }, tier: 1 },
        { _id: "speed_demon", name: "Speed Demon", description: "Delivered 20 tasks ahead of schedule", icon: "Zap", color: "#F59E0B", requirement: { type: "early_deliveries", threshold: 20 }, tier: 2 },
        { _id: "team_player", name: "Team Player", description: "Accumulated 500 contribution points", icon: "Users", color: "#10B981", requirement: { type: "total_points", threshold: 500 }, tier: 2 },
        { _id: "mvp", name: "MVP", description: "Accumulated 1000 contribution points", icon: "Crown", color: "#EC4899", requirement: { type: "total_points", threshold: 1000 }, tier: 3 },
        { _id: "task_master", name: "Task Master", description: "Completed 100 tasks", icon: "Trophy", color: "#3B82F6", requirement: { type: "total_tasks", threshold: 100 }, tier: 3 }
    ],
    employeeContributions: {},
    auditLogs: []
};
