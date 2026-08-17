import { NextResponse } from "next/server";

/**
 * Dedicated proxy for POST /attendance/logsheet (biometric / attendance log sheet).
 * Same rationale as /api/user/log-sheet — avoids dev rewrite proxy timeouts on heavy Mongo work.
 */
export const dynamic = "force-dynamic";

export const maxDuration = 300;

const DEFAULT_TIMEOUT_MS = 120_000;

function getBackendBaseUrl() {
  const raw =
    process.env.INTERNAL_API_URL ||
    process.env.BACKEND_URL ||
    "http://127.0.0.1:8080";
  return raw.replace(/\/$/, "");
}

function parseTimeoutMs() {
  const fromEnv =
    process.env.ATTENDANCE_LOG_SHEET_PROXY_TIMEOUT_MS ||
    process.env.LOG_SHEET_PROXY_TIMEOUT_MS;
  if (fromEnv && /^\d+$/.test(String(fromEnv).trim())) {
    const parsed = Number(String(fromEnv).trim());
    if (parsed >= 10_000 && parsed <= 600_000) return parsed;
  }
  return DEFAULT_TIMEOUT_MS;
}

export async function POST(request) {
  const backendBase = getBackendBaseUrl();
  const targetUrl = `${backendBase}/attendance/logsheet`;
  const timeoutMs = parseTimeoutMs();

  let body;
  try {
    body = await request.text();
  } catch {
    return NextResponse.json({ message: "Invalid request body" }, { status: 400 });
  }

  const forwardHeaders = {
    "Content-Type": request.headers.get("content-type") || "application/json",
  };
  const authorization = request.headers.get("authorization");
  if (authorization) {
    forwardHeaders.Authorization = authorization;
  }

  try {
    const upstreamResponse = await fetch(targetUrl, {
      method: "POST",
      headers: forwardHeaders,
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const responseText = await upstreamResponse.text();
    const contentType =
      upstreamResponse.headers.get("content-type") || "application/json";

    return new NextResponse(responseText, {
      status: upstreamResponse.status,
      headers: { "Content-Type": contentType },
    });
  } catch (error) {
    const message =
      error?.name === "TimeoutError"
        ? `Attendance logsheet request timed out after ${timeoutMs}ms`
        : error?.message || "Upstream connection failed";

    console.error("[api/attendance/logsheet] proxy error:", message, error?.cause || "");

    return NextResponse.json(
      {
        message:
          "Attendance logsheet did not respond in time. Try a shorter date range or retry when the server is less busy.",
        code:
          error?.name === "TimeoutError"
            ? "ATTENDANCE_LOG_SHEET_TIMEOUT"
            : "ATTENDANCE_LOG_SHEET_PROXY_ERROR",
      },
      { status: 504 }
    );
  }
}
