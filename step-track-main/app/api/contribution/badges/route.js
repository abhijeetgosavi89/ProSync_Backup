// app/api/contribution/badges/route.js
import { NextResponse } from "next/server";
import { db } from "@/app/lib/mockDb";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
    return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET() {
    try {
        return NextResponse.json({ success: true, badges: db.badges }, { headers: corsHeaders });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500, headers: corsHeaders });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const newBadge = {
            _id: body._id || `badge_${Date.now()}`,
            name: body.name,
            description: body.description || "",
            icon: body.icon || "Medal",
            color: body.color || "#6B7280",
            requirement: body.requirement || { type: "total_points", threshold: 100 },
            tier: body.tier || 1,
            createdAt: new Date().toISOString(),
        };
        db.badges.push(newBadge);
        return NextResponse.json({ success: true, badge: newBadge }, { status: 201, headers: corsHeaders });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500, headers: corsHeaders });
    }
}
