// app/api/contribution/point-types/route.js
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
        return NextResponse.json({
            success: true,
            pointTypes: db.pointTypes,
        }, { headers: corsHeaders });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500, headers: corsHeaders });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const newPointType = {
            _id: body._id || `pt_${Date.now()}`,
            name: body.name,
            description: body.description || "",
            points: body.points || 0,
            category: body.category || "bonus",
            icon: body.icon || "Star",
            color: body.color || "#6B7280",
            perUnit: body.perUnit || false,
            unit: body.unit || "",
            createdAt: new Date().toISOString(),
        };
        db.pointTypes.push(newPointType);
        return NextResponse.json({ success: true, pointType: newPointType }, { status: 201, headers: corsHeaders });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500, headers: corsHeaders });
    }
}
