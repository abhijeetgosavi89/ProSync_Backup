import { NextResponse } from "next/server";

/**
 * Dedicated proxy for POST /user/log-sheet.
 *
 * The default Next.js rewrite (/api/:path* → backend) uses a short dev-server proxy
 * timeout. Log-sheet runs heavy Mongo queries and often exceeds it, causing
 * ECONNRESET / "socket hang up" and a 500 in the browser.
 *
 * This route runs in Node with an explicit long timeout and forwards to the backend.
 */
export const dynamic = "force-dynamic";

/** Next/Vercel: extend serverless limit where supported (ignored locally). */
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
  const fromEnv = process.env.LOG_SHEET_PROXY_TIMEOUT_MS;
  if (fromEnv && /^\d+$/.test(fromEnv.trim())) {
    const parsed = Number(fromEnv.trim());
    if (parsed >= 10_000 && parsed <= 600_000) return parsed;
  }
  return DEFAULT_TIMEOUT_MS;
}

export async function POST(request) {
  const backendBase = getBackendBaseUrl();
  const targetUrl = `${backendBase}/user/log-sheet`;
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
        ? `Log sheet request timed out after ${timeoutMs}ms`
        : error?.message || "Upstream connection failed";

    console.error("[api/user/log-sheet] proxy error:", message, error?.cause || "");

    return NextResponse.json(
      {
        message:
          "Log sheet service did not respond in time. The hour summary may be unavailable until the backend finishes or MongoDB responds.",
        code: error?.name === "TimeoutError" ? "LOG_SHEET_TIMEOUT" : "LOG_SHEET_PROXY_ERROR",
      },
      { status: 504 }
    );
  }
}
