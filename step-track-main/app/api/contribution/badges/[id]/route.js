// app/api/contribution/badges/[id]/route.js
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

export async function PUT(request, { params }) {
    try {
        const { id } = await params;
        const body = await request.json();
        const index = db.badges.findIndex(b => b._id === id);
        if (index === -1) return NextResponse.json({ success: false, error: "Not found" }, { status: 404, headers: corsHeaders });

        db.badges[index] = { ...db.badges[index], ...body, updatedAt: new Date().toISOString() };
        return NextResponse.json({ success: true, badge: db.badges[index] }, { headers: corsHeaders });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500, headers: corsHeaders });
    }
}

export async function DELETE(request, { params }) {
    try {
        const { id } = await params;
        const index = db.badges.findIndex(b => b._id === id);
        if (index === -1) return NextResponse.json({ success: false, error: "Not found" }, { status: 404, headers: corsHeaders });

        db.badges.splice(index, 1);
        return NextResponse.json({ success: true, message: "Deleted" }, { headers: corsHeaders });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500, headers: corsHeaders });
    }
}
