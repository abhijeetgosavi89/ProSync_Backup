/**
 * Structured duration logs for enterprise plan Phase A (measurement).
 * Parse logs with: grep '\[perf\]' or ship to your APM later.
 */

export function logOperationTiming(
  operation: string,
  durationMs: number,
  meta?: Record<string, unknown>
): void {
  const payload: Record<string, unknown> = {
    operation,
    durationMs,
    ...meta,
  };
  console.log(`[perf] ${JSON.stringify(payload)}`);
}
