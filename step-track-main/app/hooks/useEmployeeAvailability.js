"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";
import { istDateKey } from "@/app/utilities/globalFunctions";

/**
 * Employee availability (leave / half-day / holiday / allocated hours) for a
 * window of dates.
 *
 * Extracted from AddEmpModel, which fetched this only for the single date the
 * picker was opened on. The task editor needs it for every column in the
 * schedule grid, so `days` widens the same endpoint into one range request
 * rather than one request per column.
 *
 * The response is keyed by userId AND by date key, so a caller can answer
 * "is this person available on this specific day" in O(1).
 *
 * @param {object}   args
 * @param {string}   args.startDate  Any date-ish value; normalised to an IST key.
 * @param {number}  [args.days]      Window length in days (server caps at 62).
 * @param {boolean} [args.enabled]
 */
export function useEmployeeAvailability({ startDate, days = 3, enabled = true }) {
  const token = useSelector((state) => state.user.user?.token);

  // Normalise to an IST date key so the query key is stable and the server gets
  // an unambiguous calendar day rather than a timezone-dependent timestamp.
  const startKey = startDate ? istDateKey(startDate) : null;

  const query = useQuery({
    queryKey: ["employeeAvailability", startKey, days],
    queryFn: async () => {
      const res = await GetCall(
        "user/stats/availability",
        { date: startKey, days },
        token,
        // The editor renders its own inline warnings; a toast per fetch would be
        // noise, and a failure here must never block saving a task.
        { suppressErrorToast: true }
      );

      const rows = Array.isArray(res?.data) ? res.data : [];

      /** userId -> row (whole-window summary, as AddEmpModel already uses). */
      const byUser = new Map();
      /** `${userId}|${dateKey}` -> per-day detail, when the server provides it. */
      const byUserDate = new Map();

      for (const row of rows) {
        if (!row?.userId) continue;
        byUser.set(String(row.userId), row);

        // The endpoint returns a `dailyBreakdown`/`days` array per employee when
        // asked for a window. Tolerate either shape, and simply have no per-day
        // entries if neither is present — callers fall back to the summary.
        const perDay = row.dailyBreakdown || row.days || row.dates || row.lookahead;
        if (Array.isArray(perDay)) {
          for (const day of perDay) {
            const key = day?.date || day?.dateStr || day?.day;
            if (!key) continue;
            byUserDate.set(`${String(row.userId)}|${istDateKey(key)}`, day);
          }
        }
      }

      return { rows, byUser, byUserDate };
    },
    enabled: Boolean(enabled && token && startKey),
    // Leave and holiday data changes rarely within an editing session.
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  /**
   * Availability verdict for one employee on one day.
   *
   * Returns `null` when we genuinely don't know (not loaded, or the employee
   * isn't in the response) so the UI can stay silent rather than claim someone
   * is available when it has no data.
   */
  // Memoised on the resolved data: callers put this in useMemo dependency
  // arrays, so an unstable identity would defeat their memoisation and
  // recompute on every render.
  const getDayStatus = useCallback((employeeId, date) => {
    if (!employeeId || !date || !query.data) return null;

    const id = String(employeeId);
    const key = istDateKey(date);

    const day = query.data.byUserDate.get(`${id}|${key}`);
    const summary = query.data.byUser.get(id);
    if (!day && !summary) return null;

    // Prefer the per-day record. Only fall back to the window summary when
    // no per-day records exist at all (legacy single-date mode). If per-day
    // records ARE populated (the hook found a `lookahead`/`dailyBreakdown`
    // array), but there's no entry for THIS specific day, return null so the
    // UI stays silent rather than projecting Day 0's leave onto every column.
    let source = day;
    if (!source) {
      const hasPerDayData = query.data.byUserDate.size > 0;
      if (hasPerDayData) {
        // Per-day data is available but not for this specific day — don't
        // fall back to the window summary which carries Day 0's status.
        return null;
      }
      source = summary?.stats || summary;
    }
    if (!source) return null;

    const statusText = String(source.status || "");
    const isHoliday = Boolean(source.isHoliday) || /holiday/i.test(statusText);
    const isWeeklyOff = Boolean(source.isWeekend ?? source.isWeeklyOff) || /week(ly)? off|weekend/i.test(statusText);
    const isFullLeave =
      Boolean(source.isOnLeave) ||
      source.leaveDeduction >= 9 ||
      (/leave/i.test(statusText) && !/half/i.test(statusText));
    const isHalfDay = /half/i.test(statusText) || source.leaveDeduction === 4.5;
    const isShortDay = /short/i.test(statusText);

    let severity = "available";
    if (isFullLeave) severity = "unavailable";
    else if (isHoliday || isWeeklyOff) severity = "non-working";
    else if (isHalfDay || isShortDay) severity = "partial";

    return {
      severity,
      isFullLeave,
      isHalfDay,
      isShortDay,
      isHoliday,
      isWeeklyOff,
      statusText,
      allocatedHours: Number(source.totalHours ?? source.assignedHours ?? 0) || 0,
      /** Short human explanation, safe to put straight into a tooltip. */
      reason:
        statusText ||
        (isFullLeave
          ? "On leave"
          : isHoliday
            ? "Company holiday"
            : isWeeklyOff
              ? "Weekly off"
              : "Available"),
    };
  }, [query.data]);

  return {
    ...query,
    byUser: query.data?.byUser ?? new Map(),
    getDayStatus,
  };
}
