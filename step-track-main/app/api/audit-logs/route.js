import { NextResponse } from "next/server";

/**
 * 📋 Audit Logs API Route - Proxies to Backend MongoDB
 */

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:8080';

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const entityType = searchParams.get('entityType');
        const entityId = searchParams.get('entityId');
        const limit = searchParams.get('limit') || '100';
        const page = searchParams.get('page') || '1';

        // Build the backend URL based on parameters
        let backendUrl;
        if (entityType && entityId) {
            // Use specific entity endpoint
            backendUrl = `${BACKEND_URL}/audit-logs/${entityType}/${entityId}?limit=${limit}&page=${page}`;
        } else {
            // Use general endpoint with query params
            const params = new URLSearchParams();
            if (entityType) params.set('entityType', entityType);
            if (entityId) params.set('entityId', entityId);
            params.set('limit', limit);
            params.set('page', page);
            backendUrl = `${BACKEND_URL}/audit-logs?${params.toString()}`;
        }

        console.log('📋 Fetching audit logs from:', backendUrl);

        const response = await fetch(backendUrl, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                // Pass through auth header if present
                ...(req.headers.get('authorization') && {
                    'Authorization': req.headers.get('authorization')
                })
            },
        });

        if (!response.ok) {
            console.error('Backend audit logs error:', response.status, response.statusText);
            return NextResponse.json(
                { success: false, message: `Backend error: ${response.status}` },
                { status: response.status }
            );
        }

        const data = await response.json();
        console.log('📋 Audit logs received:', data?.data?.logs?.length || 0, 'logs');

        // Normalize response structure for frontend
        return NextResponse.json({
            success: true,
            data: data.data,
            logs: data.data?.logs || []
        });
    } catch (error) {
        console.error("Error fetching audit logs:", error);
        return NextResponse.json(
            { success: false, message: "Failed to fetch audit logs", error: error.message },
            { status: 500 }
        );
    }
}

export async function POST(req) {
    // Audit logs are created by the backend, not directly via this route
    // This endpoint is kept for backwards compatibility but redirects to backend
    try {
        const data = await req.json();

        const response = await fetch(`${BACKEND_URL}/audit-logs`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(req.headers.get('authorization') && {
                    'Authorization': req.headers.get('authorization')
                })
            },
            body: JSON.stringify(data)
        });

        const result = await response.json();
        return NextResponse.json(result);
    } catch (error) {
        return NextResponse.json(
            { success: false, message: "Failed to create audit log" },
            { status: 500 }
        );
    }
}
