// app/api/contribution/employee/[employeeId]/route.js
// API Route for Employee Contribution Stats
import { NextResponse } from "next/server";

// In-memory storage for employee contributions (would be MongoDB in production)
let employeeContributions = {};

// GET - Fetch employee contribution stats
export async function GET(request, { params }) {
    try {
        const { employeeId } = await params;

        // Get or create employee stats
        const stats = employeeContributions[employeeId] || getDefaultEmployeeStats(employeeId);

        return NextResponse.json({
            success: true,
            ...stats,
        });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

// POST - Add contribution points to employee
export async function POST(request, { params }) {
    try {
        const { employeeId } = await params;
        const body = await request.json();
        const { pointTypeId, amount = 1, taskId, reason } = body;

        // Get or create employee stats
        if (!employeeContributions[employeeId]) {
            employeeContributions[employeeId] = getDefaultEmployeeStats(employeeId);
        }

        const stats = employeeContributions[employeeId];

        // Calculate points based on point type
        let pointsToAdd = amount;
        let category = "bonus";

        switch (pointTypeId) {
            case "task_completion":
                pointsToAdd = 10 * amount;
                stats.totalTasks += amount;
                category = "completion";
                break;
            case "ot_hours":
                pointsToAdd = 5 * amount;
                stats.totalOTHours += amount;
                category = "overtime";
                break;
            case "extra_hours":
                pointsToAdd = -2 * amount;
                stats.totalExtraHours += amount;
                category = "penalty";
                break;
            case "zero_errors":
                pointsToAdd = 5 * amount;
                stats.zeroErrorTasks += amount;
                category = "quality";
                break;
            case "on_time_delivery":
                pointsToAdd = 3 * amount;
                stats.earlyDeliveries += amount;
                category = "delivery";
                break;
            case "late_delivery":
                pointsToAdd = -3 * amount;
                stats.lateDeliveries += amount;
                category = "penalty";
                break;
            default:
                pointsToAdd = amount;
        }

        // Update totals
        stats.totalPoints += pointsToAdd;
        stats.breakdown[category] = (stats.breakdown[category] || 0) + Math.abs(pointsToAdd);

        // Add to history
        stats.history.push({
            _id: `entry_${Date.now()}`,
            pointTypeId,
            points: pointsToAdd,
            amount,
            taskId,
            reason,
            timestamp: new Date().toISOString(),
        });

        // Check badges
        stats.badges = checkBadges(stats);

        return NextResponse.json({
            success: true,
            message: "Points added successfully",
            pointsAdded: pointsToAdd,
            newTotal: stats.totalPoints,
        });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

// Helper: Get default stats structure
function getDefaultEmployeeStats(employeeId) {
    return {
        employeeId,
        totalPoints: 0,
        totalTasks: 0,
        totalHours: 0,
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

// Helper: Check earned badges
function checkBadges(stats) {
    const earned = [];

    const badgeChecks = [
        { _id: "bronze_ot", type: "ot_hours", threshold: 50 },
        { _id: "silver_ot", type: "ot_hours", threshold: 100 },
        { _id: "gold_ot", type: "ot_hours", threshold: 200 },
        { _id: "quality_star", type: "zero_error_tasks", threshold: 10 },
        { _id: "speed_demon", type: "early_deliveries", threshold: 20 },
        { _id: "team_player", type: "total_points", threshold: 500 },
        { _id: "mvp", type: "total_points", threshold: 1000 },
        { _id: "task_master", type: "total_tasks", threshold: 100 },
    ];

    badgeChecks.forEach(badge => {
        let value = 0;
        switch (badge.type) {
            case "ot_hours": value = stats.totalOTHours; break;
            case "zero_error_tasks": value = stats.zeroErrorTasks; break;
            case "early_deliveries": value = stats.earlyDeliveries; break;
            case "total_points": value = stats.totalPoints; break;
            case "total_tasks": value = stats.totalTasks; break;
        }

        if (value >= badge.threshold) {
            earned.push(badge._id);
        }
    });

    return earned;
}
