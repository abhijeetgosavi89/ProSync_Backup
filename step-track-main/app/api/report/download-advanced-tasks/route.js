import { NextResponse } from "next/server";

/**
 * Dedicated proxy for POST /report/download-advanced-tasks.
 * Bypasses the generic /api rewrite so we can use a long timeout and binary-safe forwarding
 * (default dev proxy can cut off large Excel generation).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const DEFAULT_TIMEOUT_MS = 240_000;

function getBackendBaseUrl() {
  const raw =
    process.env.INTERNAL_API_URL ||
    process.env.BACKEND_URL ||
    "http://127.0.0.1:8080";
  return raw.replace(/\/$/, "");
}

function parseTimeoutMs() {
  const fromEnv = process.env.ADVANCED_EXPORT_PROXY_TIMEOUT_MS;
  if (fromEnv && /^\d+$/.test(String(fromEnv).trim())) {
    const parsed = Number(String(fromEnv).trim());
    if (parsed >= 30_000 && parsed <= 600_000) return parsed;
  }
  return DEFAULT_TIMEOUT_MS;
}

export async function POST(request) {
  const backendBase = getBackendBaseUrl();
  const targetUrl = `${backendBase}/report/download-advanced-tasks`;
  const timeoutMs = parseTimeoutMs();

  let body;
  try {
    body = await request.arrayBuffer();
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

    const responseBuffer = await upstreamResponse.arrayBuffer();
    const contentType =
      upstreamResponse.headers.get("content-type") || "application/octet-stream";
    const contentDisposition = upstreamResponse.headers.get("content-disposition");

    const outHeaders = new Headers();
    outHeaders.set("Content-Type", contentType);
    if (contentDisposition) {
      outHeaders.set("Content-Disposition", contentDisposition);
    }

    return new NextResponse(responseBuffer, {
      status: upstreamResponse.status,
      headers: outHeaders,
    });
  } catch (error) {
    const message =
      error?.name === "TimeoutError"
        ? `Advanced export timed out after ${timeoutMs}ms`
        : error?.message || "Upstream connection failed";

    console.error("[api/report/download-advanced-tasks] proxy error:", message);

    return NextResponse.json(
      {
        message:
          "The export did not finish in time. Try a shorter range or retry when the server is less busy.",
        code:
          error?.name === "TimeoutError"
            ? "ADVANCED_EXPORT_TIMEOUT"
            : "ADVANCED_EXPORT_PROXY_ERROR",
        details: message,
      },
      { status: 504 }
    );
  }
}
