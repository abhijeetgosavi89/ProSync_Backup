# ProSync release notes: December 2026 update

Compared with the last version on GitHub (`f2b20ee`, "one error-period rule everywhere + Today's Focus"). About 100 existing files were changed and about 100 new files added (backend, frontend, tests, scripts).

Every new database field is optional, so existing data keeps working without a migration. Old tasks, projects, errors and teams behave as before until someone uses the new options.

---

## 1. Task Schedule (Gantt timeline)

**Layout and look**
- The Gantt is now the default view for everyone (it was the list view). Default period is Week. Each user's view, period and "Per Client" choice is remembered.
- Each task is one line. An arrow expands it to one line per person (role, hours, day cells); there are Expand all / Collapse all buttons, and the expanded set is remembered.
- Table styled like the Daily Scheduling report: dark slate header, clean white rows, soft status pills, and day headers like `11-Sep` with the weekday underneath.
- Client groups use a light grey band with the client name in bold capitals, task / hour / overdue counts and a collapse arrow. "Per Client" is on by default.
- Rows are coloured by state:
  - red for overdue or high priority;
  - orange for On Hold (it now wins over overdue);
  - pale yellow for due today.
- Saturday and Sunday are hidden unless someone booked hours on them (Auto / Show / Hide switch, saved per user).
- Day cells:
  - empty cells are blank (no dashes);
  - a day booked by one person fills the whole cell in that employee's colour;
  - a day booked by several people shows a neutral white box with the total, and the tooltip lists each person's hours;
  - the due date is a large red X, and the original date of a revised due date is a small crossed-out mark;
  - the grey start-to-due bar was removed.
- Employees show as coloured initials by default. "Show profile photos" in the Columns menu turns photos on.
- New Team filter next to Department (multi-select with counts, "No team" option, saved per user).
- Legend at the bottom rebuilt into a short summary (tasks, people, hours in view, hidden weekend days) plus a compact legend that can be collapsed.
- The table fills the available height so the last rows, scrollbar and pager are visible.
- Hydration fix: the grid renders a skeleton until the page is mounted, which removes the "1 error" dev badge.

**Columns**
- Columns in your order:
  1. Created Date
  2. Project No
  3. Project
  4. Type
  5. Priority
  6. Status
  7. Order Type
  8. Assigned Date
  9. Due Date
  10. Revised Due Date
  11. Lead Time
  12. Coordinator
  13. Hours
  14. Employee
  15. Task Role
- Each column can be sorted (Shift-click for a second sort key) and filtered from an Excel-style header menu. Filters are values, date ranges, number ranges or text.
- Active filters show as chips with "Clear all".
- Columns can be dragged to reorder, resized (double-click resets), hidden, and pinned (frozen). "Reset to default layout" restores everything.
- Keyboard: up/down move between rows, left/right collapse/expand, Enter opens the drawer, E edits.
- Saved views, and export of the visible grid to Excel.
- Everything above is saved per user account on the server (with a local cache), so it follows the user to another PC.

**Completed tasks history**
- The Gantt in Completed / Both mode now loads completed tasks for the period it is showing. Before, it only saw the 100 most recently modified, so earlier months looked empty.
- Fast indexed query, capped at 3,000 tasks per period, merged and de-duplicated with what is already loaded, and refreshed live.

**Live updates**
- Rows update in place when anyone edits a task, keeping expanded and scroll state.
- A new project created by someone else appears in the project picker straight away.

## 2. Add / Edit Task

- **Create a project inside Add Task** (Live, Training, Management, IT): "+ New project" or "Create '<typed text>'" in the project picker, with a live duplicate check that offers to use the existing project. The create logic is shared with the Projects page.
- **Revised Due Date:** the original due date is never overwritten.
  - Changing the deadline later fills Revised Due Date and keeps a history (old date, new date, who, when, reason).
  - Overdue and due-today highlights use the effective date.
  - The editor shows "Original: …", an optional reason, and "Reset to original".
- **Lead Time** column (working days from assigned to the effective due date).
- **Clone and revision logic** was moved into one shared helper, so the Clone dialog and QuickBase revisions number revisions identically.
- **Task No** (QuickBase task number), shown when a Thermal Systems project is selected. See section 4.
- Team picker: disabled teams are not offered for new work, but a team the task already has stays visible (marked "(disabled)") so it can be removed.
- Error picker: disabled errors are not offered, but ones the task already has stay visible (tagged "Disabled") so they can be removed.
- Task detail drawer and the editor show the QuickBase panel for Thermal tasks.

## 3. Employee directory and profile

- Colleagues tab: 50 per page by default (25 / 50 / 100 / all), larger photos in cards and list, and a photo preview on hover.
- Edit Employee window is much wider, in sections (Personal, Work, Account), with a large photo and "Change photo / Remove".
- HR edit sheet also gets the photo block.
- New shared avatar component (initials by default, photo optional) and profile-photo editor.

## 4. QuickBase integration (new)

QuickBase is read-only. The sync never writes to QuickBase.

**Sync**
- The server signs in to QuickBase and keeps a local copy in separate `qb_*` collections: tasks, projects, companies, BIM users, comments, change history, task documents (download links only), document revisions and time cards.
- Runs every 5 minutes on the live server when `CRON_QUICKBASE_SYNC=true`.
- First copy is paged and resumable, with a database lock so two copies never run at once.
- Daily reconcile pass.
- Large tables:
  - Task documents and document revisions copy only the download links, titles, authors, dates and sizes, and only rows from the last 400 days (`QB_HISTORY_DAYS`).
  - Time cards are copied in full.
- **Working hours:** the sync, Task No linking and automations only run between 06:00 and 18:00 IST. Start and end are configurable in Settings, and the window can be switched off. "Sync now" and "Run now" ignore the window. The time zone is fixed to IST.

**QuickBase panel inside every Thermal task** (Edit Task left rail, task drawer, full task page; collapsed by default)
- Header: QB number (opens QuickBase), status, due date, comment count and "last comment" age.
- **Summary** tab: status, type, scope, coordinator, branch, dates (original and current), estimated vs booked hours, assigned resource.
- **History** tab: timeline of QuickBase status, due date and round changes.
- **Comments** tab: Thermal comments (History/Checks, Internal, Clarification) with unread dots.
- **Files** tab: documents with every uploaded version, upload date, size, author and a Download link. "This task" or "Whole project" toggle.
- **Time cards** tab: every time card filled in QuickBase for the task: total hours, approved hours, per-person totals, approvals and flags.
- Works before a link exists: if the task is not linked, the panel finds the best QuickBase match and offers "Link".

**Task No**
- New optional "Task No" field on Thermal tasks (the QuickBase Record ID#). Old tasks are unaffected.
- Live check as you type shows the QuickBase task it points to, warns if other ProSync tasks use the number (revisions legitimately share it) and shows a "linked" badge.
- Saving links the task to QuickBase, now or after the next sync. Revisions keep their original's number.

**Link management** (restricted, see section 12)
- **Remove link** clears the QuickBase link and the Task No. QuickBase is untouched.
- The removed QuickBase task is remembered so auto-add never re-creates it as a duplicate ProSync task. The memory clears if it is linked again.
- **Change QuickBase task:** search every QuickBase task by job name, billing number or Record ID#, then replace the link.

**Automations** (all off by default and in dry-run first; configured in Settings → QuickBase)
- **Auto-add:** new QuickBase tasks created after the go-live date become ProSync tasks (project matched or auto-created, order type from a mapping table, "NEW · QB" badge, alert to Super users).
- **Revisions:** when QuickBase says "Corrections Required", a Revision task is created exactly like Clone.
- **Due dates:** a QuickBase due-date change sets Revised Due Date with history.
- **Comments:** notifies assignees of new Thermal comments.
- All automatic changes are logged and idempotent (each QuickBase task, round and comment is handled once).

**Settings → QuickBase page**
- Sync health, "Sync now", per-automation switches, dry-run switch, go-live date, mapping table, working hours card.

**Reports**
- **Estimate vs Actual:** QuickBase estimated hours vs ProSync booked hours.
- **Client SLA:** on-time %, turnaround, corrections rate, first-time-right.

**Scripts**
- `qb_backfill_links.ts` (dry-run report first; `--apply` links existing tasks) and `quickbase_test.ts` (connection test).

## 5. IT work → "System Admin"

- IT work goes through the old IT task system again (separate `ittasks` collection), now labelled **System Admin**.
- New fields on every System Admin task: **For** (Office or a Client), category and sub-category, priority, due date, description and sub-tasks.
- Categories are managed in Settings → IT Categories.
- "Add several" rows inside Add Task replace the separate IT tasks button.
- The "Stepron IT" engine-task experiment was removed. Script `move_engine_it_task.ts` moves the one existing LISP task into the old system (dry-run first).
- Reports exclude IT by default; an `includeIT` switch includes it.

## 6. Teams

- **Disable / Enable** instead of Delete. A disabled team is hidden from new tasks, order types and projects, but old tasks keep working and it still shows in reports and filters ("(disabled)").
- Each team now has **employees, several team leaders** and **clients**.
  - An employee or client can belong to many teams.
  - Leaders are always members.
  - Clients are also mirrored onto the client record.
- Teams page rebuilt: search, "Show disabled", cards showing leaders / employees / clients, and a wide edit dialog with searchable pickers and a star to mark leaders.
- The team API only accepts name, description, members, leaders and clients (no raw body updates), and a new status route handles disable/enable.
- Teams previously "deleted" (inactive) now appear under "Show disabled" and can be enabled.

## 7. Error management

- **Disable / Enable** per error (status "Disabled"). A disabled error, or one in a disabled category, is hidden when adding errors to tasks.
- Errors already on tasks, reports, statistics and analytics are untouched. Report screens load inactive categories too, so old errors keep their names and colours.
- Server guard: adding a disabled error (QC flow or task edit) is refused. An edit that only keeps an old disabled error still saves.
- Earlier fix included in this release: one error-period rule across Quality Hub and reports.

## 8. Reports and exports

- **Include IT** switch on reports (default off), remembered per user.
- **Quality Hub** Excel export no longer crashes for work types such as Task Coordinator.
- New **Monthly Biometric Attendance** Excel report built from HR's template, including leaves.
- Daily Scheduling, Task Extraction and Custom Reports updated for the new fields (revised due date, scope handling).
- Estimate vs Actual and Client SLA reports (section 4).

## 9. Forum, now a Feedback & Ideas hub

- Full-screen three-pane workspace (rail, list, post) with independent scrolling; shareable post page `/super-admin/forum/[id]`.
- Post types (Idea, Bug / Problem, Feedback, Question, Tool request, Kudos) and editable topics (Settings → Feedback Topics).
- Statuses: New, Under review, Planned, In progress, Done, Declined, with a status timeline, official response, votes, followers and a "needs response" timer.
- Board and Roadmap views.
- **Track as project:** a post becomes a System Admin project with versions (v1, v2…), and post status follows the work.
- **Release feedback:** "Did this solve it?" on released versions, with a follow-up version option.
- **Roadmap:** Now / Next / Later / Released columns and a **release log** (version, date, changes, hours, revisions) with a stats strip.

## 10. Material Library

- Broken images fixed: a clean "No preview" tile instead of the broken icon, and expired signed links refresh automatically.
- Slimmer header, wider grid, better cards and viewer, improved item editor, and a Material Usage report.
- Note: images only show where the files exist on disk (`uploads/materials`). The live server has them.

## 11. HR, probation, celebrations and alerts

- Probation workflow rework: decision form, review page, probation rules, and Teams alerts for decisions.
- **Microsoft Teams alerts:** HR alerts at 09:00 IST as one grouped card, celebrations at 07:00 IST, and probation decisions immediately. Message types can be switched off in HR → Settings → Microsoft Teams. A failed post is retried.
- HR cron reworked into separate steps so one failure never stops the others.
- Celebrations model and page updated. Departments page and Dashboard updated, and Today's Focus shows your own running tasks.

## 12. Access control (new)

- Only **Nitin Chalke** and **Abhijeet Gosavi** can: remove or change a QuickBase link, disable or enable a team, disable or enable an error. Other users get a 403 from the server and the buttons are hidden.
- Defaults are in code. Override with `RESTRICTED_ADMIN_EMAILS` in the backend `.env`, and keep `step-track-main/app/utilities/restrictedAdmins.js` in step if you change it.

## 13. Under the hood

- **New backend modules:** QuickBase services (sync, matching, mapping, automation, queries, files, window), alerts (Teams cards), forum feedback, System Admin, IT categories, attendance monthly report, report scope (`includeIT`), clone / revised-due helpers, team payload rules, error selection rules, employee photos, per-user UI prefs.
- **New routes:** `/quickbase/*`, `/qb-reports`, UI prefs, employee photos, IT categories, team status (`PATCH /teams/:id/status`), error status (`PATCH /error/:id/status`).
- **Model changes (all optional fields):**
  - Task: `taskNo`, `qb`, `revisedDueDate`, `dueDateHistory`.
  - Project: QuickBase keys.
  - Team: `leaders`, `clients`, `disabledAt`, `disabledBy`.
  - Error: `isActive`, `disabledAt`, `disabledBy`.
  - Employee: `uiPrefs`.
  - Forum post: status, votes, topic, release feedback.
- **New dependency (backend):** `fast-xml-parser`.
- **API errors:** an HTML error page from the server now shows a clear message instead of raw markup.
- **Tests:** 16 backend test suites (about 190 checks) covering QuickBase matching, mapping, linking, planning, windows, files, forum feedback, reports, teams and errors. All pass, and backend `tsc` is clean.
