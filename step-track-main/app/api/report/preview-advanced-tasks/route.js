import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function getBackendBaseUrl() {
  const raw = process.env.INTERNAL_API_URL || process.env.BACKEND_URL || "http://127.0.0.1:8080";
  return raw.replace(/\/$/, "");
}

export async function POST(request) {
  const backendBase = getBackendBaseUrl();
  const targetUrl = `${backendBase}/report/preview-advanced-tasks`;

  let body;
  try { body = await request.arrayBuffer(); } catch { return NextResponse.json({ message: "Invalid request body" }, { status: 400 }); }

  const forwardHeaders = { "Content-Type": request.headers.get("content-type") || "application/json" };
  const authorization = request.headers.get("authorization");
  if (authorization) forwardHeaders.Authorization = authorization;

  try {
    const res = await fetch(targetUrl, { method: "POST", headers: forwardHeaders, body, signal: AbortSignal.timeout(120000) });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    console.error("[api/report/preview-advanced-tasks] proxy error:", error?.message);
    return NextResponse.json({ message: "Preview proxy failed", details: error?.message }, { status: 504 });
  }
}
