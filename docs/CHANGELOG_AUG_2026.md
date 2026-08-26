# ProSync Changelog — August 2026

> All changes listed below were applied as part of the August 2026 update session.
> Commit: `feat: detailed task notifications, IST leave dates, error date mapping, per-employee hours, notification routing, and leave availability fix`

---

## 1. Detailed Task Update Notifications

**Problem**: When a task was updated, the notification only said "Task was updated by [Name]" with no detail on what changed.

**Fix**: Notifications now include a bullet-point summary of every field that changed.

### Backend — auditLogService.ts
- Added `TASK_FIELD_LABELS` map: human-readable labels for all key task fields.
- Added `formatChangeValue()`: formats dates, booleans, objects, and strings cleanly.
- Added `buildEmployeeChangeSummary()`: detects per-employee worklog hours changes with before/after values and net diff.
  - Example: `• Abhijeet Gosavi: Drafting hours: 75h → 74.5h (-0.5h)`
- Added `buildChangeSummary()`: assembles all field diffs into a multi-line bulleted message.
- Excluded generic task-level `draftingHours`/`qcHours` aggregate from diffs — only per-employee changes are shown.

### Backend — taskServices.ts
- In `editTask()`: captures a `previousTask` snapshot before saving, calls `detectChanges()` and `buildChangeSummary()` post-save.
- Notification title includes the project number: `📝 Task Updated: 51686`.
- `metadata.taskId` and `metadata.actionUrl` (`/employee/task/${taskId}`) forwarded to frontend.

### Backend — notification.controller.ts
- `sendTaskUpdatePushNotification()` now includes `changeSummary` in Web Push body.
- Web Push `url` updated from `/super-admin/taskScheduleV2?taskId=...` to `/employee/task/${taskId}`.

### Frontend — NotificationCenter.jsx
- Added dedicated styling for `task_updated` notification type.
- Message uses `whitespace-pre-line` + `line-clamp-4` so multi-line summaries display correctly.
- Notification click navigates role-appropriately:
  - Admin / Super: `/super-admin/task/${taskId}`
  - Employee: `/employee/task/${taskId}`

### Frontend — NavBar.jsx
- Same role-aware routing applied in the admin navbar notification panel.

---

## 2. Leave Date / Timezone Fix (IST)

**Problem**: Leave dates in admin and employee views sometimes showed the wrong day due to UTC/IST offset.

**Fix**: All date formatting now uses `Intl.DateTimeFormat` locked to `Asia/Kolkata` timezone.

### globalFunctions.js
- Added `formatIstDate(date)` — formats any Date/ISO string to `DD MMM YYYY` in IST.
- Added `getIstDayDiff(from, to)` — day difference computed in IST calendar days.

### dateUtils.js (new file)
- Centralised IST helpers: `formatDate`, `formatDateFull`, `formatDateWithDay`, `formatDateForCSV`, `getIstDayDiff`, `istDateKey`.

### Super-admin leave pages (IST date fix applied)
- HistoryPage.jsx, PendingApproval.jsx, CalendarPage.jsx, SpecialHolidays.jsx

### Employee leave pages (IST date fix applied)
- Leave.jsx, EmployeeLeaveCalendar.jsx, AddLeaveModel.jsx

---

## 3. Error Stats: Mapped to Task Completion Date

**Problem**: Errors added in June for tasks completed in May were counted in June's monthly stats, making month-over-month metrics inaccurate.

**Fix**: Error stats (weekly, monthly, trend) are now grouped by when the task was completed, not when the error was logged. `recentErrors` continues to sort by error `addedAt`.

### Backend — taskServices.ts (getEmployeeErrorSynopsis)
- Projects `taskCompletedAt` via `$ifNull: ["$completedAt", "$taskDeliveryDate", "$employee.employeeErrors.addedAt"]`.
- `currentPeriodErrors`, `previousPeriodErrors`, and `trendData` all group by `taskCompletedAt`.
- `recentErrors` still sorted by error `addedAt` for recency.

---

## 4. Per-Employee Drafting Hours in Notifications

**Problem**: Notifications showed `Drafting Hours: 75 → 74.5` (total task aggregate) with no indication of which employee's hours changed.

**Fix**: Notifications now show the specific employee:
```
• Abhijeet Gosavi: Drafting hours: 75h → 74.5h (-0.5h)
```

### auditLogService.ts
- `buildEmployeeChangeSummary()` sums `workLogs.hours` and `workLogs.qcHours` per employee, compares before/after, emits per-person lines with net change.
- Added `getEmpTotalHours()` helper.
- Task-level `draftingHours`/`qcHours`/`totalHours` removed from generic diff list.

---

## 5. Notification Click → Task Details Page

**Problem**: Clicking a notification navigated to `/super-admin/taskScheduleV2?taskId=...` which employees could not access.

**Fix**: Role-aware routing on notification click:

| Role | URL |
|---|---|
| Admin / Super | `/super-admin/task/${taskId}` |
| Employee | `/employee/task/${taskId}` |

The Task Details Page has a Back to Dashboard button to return to the homepage.

### Files
- NotificationCenter.jsx
- NavBar.jsx
- taskServices.ts (actionUrl updated)
- notification.controller.ts (push URL updated)

---

## 6. Next.js 15 Route Params Fix

**Problem**: `params.taskId` direct access in page components threw a runtime error in Next.js 15 where params is now a Promise.

**Fix**: Both task detail pages now use `useParams()` from `next/navigation` and `React.use()` for future-safe param unwrapping.

### Files
- `app/employee/task/[taskId]/page.jsx`
- `app/super-admin/task/[taskId]/page.jsx`

---

## 7. Leave Availability in Task Editor: Per-Day Fix

**Problem**: In the task Create/Edit form Team & Work Hours grid, if an employee (e.g. Pratiksha) had leave on Aug 24, every date column (Aug 24, 25, 26, 27, 28...) showed "LEAVE" instead of just Aug 24.

### Root Cause

Two bugs in `useEmployeeAvailability.js`:

1. **Property name mismatch**: Backend returns per-day data in property `lookahead`, but the frontend hook only checked `dailyBreakdown || days || dates`. So `byUserDate` was always empty.

2. **Summary bleed**: When no per-day record was found, `getDayStatus` fell back to the top-level employee summary (spread from Day 0 data). If Day 0 had leave, that status was projected onto every subsequent column.

### Fix — useEmployeeAvailability.js
- Added `|| row.lookahead` to the property chain so the backend per-day array is correctly found and indexed into `byUserDate`.
- When per-day data IS available but there is no entry for a specific date, `getDayStatus` returns `null` (silent/available) instead of the Day 0 summary.

**Result**: Only Aug 24 shows the "LEAVE" badge for Pratiksha. Aug 25 onwards shows "Available".

---

## Summary of All Files Modified

### Backend (pro-sync-backend-main/src/)

| File | Change |
|---|---|
| services/auditLogService.ts | Per-employee hours diff, change summary builder |
| services/taskServices.ts | Detailed notification on edit, error date mapping |
| services/userService.ts | Per-day availability via lookahead array |
| controller/notification.controller.ts | changeSummary in push, updated URL |

### Frontend (step-track-main/app/)

| File | Change |
|---|---|
| components/NotificationCenter.jsx | Role-aware routing, multi-line rendering |
| super-admin/components/NavBar.jsx | Role-aware notification click |
| super-admin/manageLeave/components/HistoryPage.jsx | IST date fix |
| super-admin/manageLeave/components/PendingApproval.jsx | IST date fix |
| super-admin/manageLeave/components/CalendarPage.jsx | IST date fix |
| super-admin/manageLeave/components/SpecialHolidays.jsx | IST date fix |
| employee/manageLeave/components/Leave.jsx | IST date fix |
| employee/manageLeave/components/EmployeeLeaveCalendar.jsx | IST date fix |
| employee/manageLeave/components/AddLeaveModel.jsx | IST date fix |
| employee/task/[taskId]/page.jsx | Next.js 15 params fix |
| super-admin/task/[taskId]/page.jsx | Next.js 15 params fix |
| hooks/useEmployeeAvailability.js | Per-day leave fix (lookahead property) |
| utilities/globalFunctions.js | IST date helpers |
| utilities/dateUtils.js (new) | Centralised IST date utilities |
