"use client";

import React from "react";
import { Button, Progress } from "@heroui/react";
import { Loader2, AlertCircle, CheckCircle2, X } from "lucide-react";

/**
 * Progress panel for a running report export.
 *
 * Deliberately distinguishes what is measured from what is estimated:
 * while the server is building the workbook there is nothing on the wire to
 * measure, so this shows elapsed time and a "usually takes about N" prior
 * rather than a fake percentage creeping toward 100.
 */
export default function ReportProgress({
  phase,
  percent,
  elapsedMs,
  estimateMs,
  receivedBytes,
  totalBytes,
  errorMessage,
  formatDuration,
  formatBytes,
  onCancel,
}) {
  if (phase === "idle") return null;

  if (phase === "error") {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
        <div className="min-w-0">
          <p className="font-medium text-red-900 dark:text-red-200">Report failed</p>
          {/* The server's own words — not a generic "could not download". */}
          <p className="mt-1 text-sm text-red-700 dark:text-red-300">{errorMessage}</p>
        </div>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p className="text-sm text-emerald-900 dark:text-emerald-200">
          Report generated in {formatDuration(elapsedMs)}. Check your downloads.
        </p>
      </div>
    );
  }

  if (phase === "cancelled") {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
        Report cancelled.
      </div>
    );
  }

  const isPreparing = phase === "preparing";
  const overEstimate = estimateMs && elapsedMs > estimateMs;

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
          <div className="min-w-0">
            <p className="font-medium text-blue-900 dark:text-blue-200">
              {isPreparing ? "Building your report…" : "Downloading report…"}
            </p>
            <p className="mt-1 text-sm text-blue-700 dark:text-blue-300">
              {isPreparing ? (
                <>
                  The server is querying and assembling the workbook. Elapsed{" "}
                  {formatDuration(elapsedMs)}
                  {estimateMs && !overEstimate ? (
                    <> — a report this wide usually takes about {formatDuration(estimateMs)}.</>
                  ) : overEstimate ? (
                    <> — this one is taking longer than usual. It is still running.</>
                  ) : (
                    "."
                  )}
                </>
              ) : (
                <>
                  {formatBytes(receivedBytes)}
                  {totalBytes ? ` of ${formatBytes(totalBytes)}` : ""} received — elapsed{" "}
                  {formatDuration(elapsedMs)}.
                </>
              )}
            </p>
          </div>
        </div>

        {onCancel && (
          <Button
            size="sm"
            variant="light"
            color="danger"
            onPress={onCancel}
            startContent={<X className="h-4 w-4" />}
          >
            Cancel
          </Button>
        )}
      </div>

      <div className="mt-3">
        {/* Determinate only once Content-Length gives us something real. */}
        <Progress
          size="sm"
          color="primary"
          isIndeterminate={percent === null}
          value={percent ?? 0}
          aria-label="Report generation progress"
        />
      </div>

      <p className="mt-2 text-xs text-blue-600 dark:text-blue-400">
        You can keep working in another tab — leaving this page will cancel the export.
      </p>
    </div>
  );
}
