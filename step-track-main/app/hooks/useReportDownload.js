"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { toast } from "sonner";

/**
 * Drives a long-running report download and reports honest progress.
 *
 * The problem this solves: every report was a bare
 * `axios.get(url, { responseType: 'blob' })` behind a featureless spinner. A
 * year-wide report could sit for minutes with no signal at all, and axios had no
 * timeout, so a stalled backend was indistinguishable from a slow one. On
 * failure the UI showed a generic "Could not download" that hid the server's
 * actual reason.
 *
 * What it reports, and how much to trust each part:
 *
 *   - `elapsedMs`      measured, exact.
 *   - `phase`          'preparing' while the server is building the workbook
 *                      (nothing is on the wire yet), 'downloading' once bytes
 *                      start arriving, then 'done' / 'error' / 'cancelled'.
 *   - `receivedBytes`  measured, exact — but only meaningful in 'downloading'.
 *   - `percent`        only available once the server sends Content-Length.
 *                      Null while preparing, because there is genuinely nothing
 *                      to measure yet.
 *   - `estimateMs`     a PRIOR based on the requested period, not a server-side
 *                      measurement. Presented to the user as "usually takes
 *                      about N", never as a countdown to a known finish, because
 *                      claiming precision we don't have is worse than admitting
 *                      the uncertainty.
 *
 * A true server-driven percentage needs the async job pipeline (job id +
 * progress events); until that lands this hook is deliberately honest about
 * which numbers are measured and which are estimated.
 */

/** Rough priors for how long each period takes to build, in ms. */
const PERIOD_ESTIMATE_MS = {
  day: 4_000,
  week: 10_000,
  month: 25_000,
  quarter: 70_000,
  year: 240_000,
  all: 240_000,
};

/** Reports legitimately take minutes — well past the 30s default in apicall.js. */
const REPORT_TIMEOUT_MS = 15 * 60 * 1000;

const formatDuration = (ms) => {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
};

const formatBytes = (bytes) => {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export function useReportDownload() {
  const user = useSelector((state) => state.user.user);

  const [phase, setPhase] = useState("idle"); // idle|preparing|downloading|done|error|cancelled
  const [elapsedMs, setElapsedMs] = useState(0);
  const [receivedBytes, setReceivedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(null);
  const [estimateMs, setEstimateMs] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const abortRef = useRef(null);
  const tickRef = useRef(null);
  const startedAtRef = useRef(null);
  // Object URLs must be revoked or every download leaks its whole buffer.
  const objectUrlRef = useRef(null);

  const stopTicking = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const releaseObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  // Clean up on unmount: cancel the request, stop the timer, free the blob.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      stopTicking();
      releaseObjectUrl();
    },
    [stopTicking, releaseObjectUrl]
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    stopTicking();
    setPhase("cancelled");
  }, [stopTicking]);

  /**
   * @param {object}  args
   * @param {string}  args.endpoint  Path relative to NEXT_PUBLIC_API_BASE_URL.
   * @param {object} [args.params]   Query params.
   * @param {string}  args.filename  Download filename.
   * @param {string} [args.period]   Drives the duration estimate.
   * @param {string} [args.label]    Human name used in toasts.
   */
  const download = useCallback(
    async ({ endpoint, params = {}, filename, period = "month", label = "Report", method = "get", data }) => {
      const controller = new AbortController();
      abortRef.current = controller;

      startedAtRef.current = Date.now();
      setPhase("preparing");
      setElapsedMs(0);
      setReceivedBytes(0);
      setTotalBytes(null);
      setErrorMessage(null);
      setEstimateMs(PERIOD_ESTIMATE_MS[period] ?? PERIOD_ESTIMATE_MS.month);

      stopTicking();
      tickRef.current = setInterval(() => {
        setElapsedMs(Date.now() - startedAtRef.current);
      }, 500);

      try {
        const base = process.env.NEXT_PUBLIC_API_BASE_URL;
        const normalisedBase = base?.endsWith("/") ? base.slice(0, -1) : base;

        // GET by default; POST when the report needs a body (e.g. a list of employees).
        const response = await axios.request({
          method,
          url: `${normalisedBase}/${endpoint.replace(/^\//, "")}`,
          params,
          ...(data !== undefined ? { data } : {}),
          headers: { Authorization: `Bearer ${user?.token}` },
          responseType: "blob",
          timeout: REPORT_TIMEOUT_MS,
          signal: controller.signal,
          onDownloadProgress: (event) => {
            // First byte means the server finished building and is now streaming.
            setPhase("downloading");
            setReceivedBytes(event.loaded ?? 0);
            if (event.total) setTotalBytes(event.total);
          },
        });

        // The server returns JSON (not a blob) when it wants to report an error,
        // even on a blob-typed request — decode it so the real reason surfaces
        // instead of a corrupt .xlsx landing in the user's Downloads folder.
        const contentType = response.headers?.["content-type"] || "";
        if (contentType.includes("application/json")) {
          const text = await response.data.text();
          let serverMessage = text;
          try {
            serverMessage = JSON.parse(text)?.message || text;
          } catch {
            /* not JSON after all — show the raw text */
          }
          throw new Error(serverMessage);
        }

        releaseObjectUrl();
        const url = URL.createObjectURL(new Blob([response.data]));
        objectUrlRef.current = url;

        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", filename);
        document.body.appendChild(link);
        link.click();
        link.remove();

        stopTicking();
        const took = Date.now() - startedAtRef.current;
        setElapsedMs(took);
        setPhase("done");

        toast.success(`${label} ready`, {
          description: `Generated in ${formatDuration(took)} — check your downloads.`,
        });

        return true;
      } catch (error) {
        stopTicking();

        if (axios.isCancel(error) || error?.code === "ERR_CANCELED") {
          setPhase("cancelled");
          toast.info(`${label} cancelled`);
          return false;
        }

        const timedOut = error?.code === "ECONNABORTED";
        const reason = timedOut
          ? `The report was still building after ${formatDuration(REPORT_TIMEOUT_MS)}. Try a narrower date range.`
          : error?.response?.data?.message || error?.message || "The server did not return a file.";

        setPhase("error");
        setErrorMessage(reason);
        toast.error(`${label} failed`, { description: reason, duration: 10000 });
        return false;
      } finally {
        abortRef.current = null;
      }
    },
    [user?.token, stopTicking, releaseObjectUrl]
  );

  const isRunning = phase === "preparing" || phase === "downloading";
  const percent =
    totalBytes && receivedBytes ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : null;

  return {
    download,
    cancel,
    phase,
    isRunning,
    percent,
    elapsedMs,
    estimateMs,
    receivedBytes,
    totalBytes,
    errorMessage,
    // Exposed so callers render identical wording.
    formatDuration,
    formatBytes,
  };
}
