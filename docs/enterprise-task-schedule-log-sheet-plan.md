# Enterprise-grade plan: Task Schedule, employee log sheet, biometric log sheet

**Purpose:** Extend the existing roadmap (accurate date filters, live updates, pagination, no Redis requirement) with **deployable tools and patterns** beyond “free-only” stacks—so the product can handle **bulk data, accurate reporting, and professional UX** without discarding current features.

**Scope:** Backend (MongoDB/Node), frontend (React/Next), optional licensed components, optional managed services. **Redis is not assumed.**

---

## 1. What “enterprise grade” means here

| Dimension | Target |
|-----------|--------|
| **Accuracy** | Single definition of “business day” (IST), same completion/worklog rules for KPIs, lists, and exports. |
| **Scale** | Bounded query cost per request; no full-collection scans for routine screens. |
| **Bulk** | Safe batch writes with partial failure reporting; idempotent jobs where possible. |
| **Live** | WebSocket/cache updates for task state; rollup or invalidation strategy for heavy read models. |
| **UX** | Fast first paint, clear loading/error states, spreadsheet-grade editing only where product needs it. |

---

## 2. Research summary (online / vendor / community consensus)

### 2.1 MongoDB (self-hosted or Atlas)

- **Heavy reporting on embedded arrays** (`employee.workLogs`) is a known pain point. Mitigations: **multikey indexes**, **`$elemMatch`** where multiple predicates apply to the same array element ([multikey index bounds](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/multikey-index-bounds/)), **`$filter` / aggregation** to return only matching subdocuments instead of full `employee` arrays.
- **Materialized / query-optimized collections:** Denormalize “facts” (daily hours per employee, per task) into a separate collection updated on write or by schedule; aligns with Mongo’s own guidance for read-heavy dashboards ([blog: stream processing / materialized views](https://www.mongodb.com/company/blog/technical/real-time-materialized-views-with-mongodb-atlas-stream-processing))—Atlas Stream Processing is one productized path; **self-hosted** can use **`$merge` / `$out` aggregations** or **application-maintained rollups**.
- **Live propagation:** [**Change streams**](https://www.mongodb.com/docs/manual/changeStreams/) (replica set required) to drive rollup updates or cache invalidation; production notes: resume tokens, oplog sizing, large events ([production recommendations](https://www.mongodb.com/docs/manual/administration/change-streams-production-recommendations/)).
- **Bulk edits:** [**bulkWrite**](https://www.mongodb.com/docs/manual/core/bulk-write-operations/) with **`ordered: false`**, batched operations (e.g. 500–2000 ops per round-trip), explicit error collection per batch ([Node driver usage](https://www.mongodb.com/docs/drivers/node/current/usage-examples/bulkWrite/)).

### 2.2 Frontend data grids (beyond “free” defaults)

Community and vendor comparisons consistently split on **spreadsheet UX vs sheer volume**:

- **Handsontable** — Strong **Excel-like bulk entry**, copy/paste; commercial license for many deployments; good when *users edit many cells* (npm/compare and vendor blogs).
- **AG Grid** — **Enterprise** tier for advanced features; strong virtualization and large datasets; licensing is a line item ([alternatives overview](https://www.thefrontendcompany.com/posts/ag-grid-alternatives)).
- **TanStack Table + TanStack Virtual** — **Free/OSS**, already aligned with your stack; official **virtualized + server pagination / infinite** patterns ([virtualization](https://tanstack.com/table/latest/docs/guide/virtualization), [pagination](https://tanstack.com/table/v8/docs/guide/pagination)). Benchmarks show **very large row counts** stress any DOM-heavy grid; **server paging + virtualization** remains the universal fix ([DEV benchmarks](https://dev.to/revolist/battle-of-the-rows-the-limits-of-data-performance-4mcn)).

**Recommendation for ProSync:** Keep **TanStack Table + virtualizer** for task lists and most admin tables; **evaluate Handsontable or AG Grid Enterprise only** for true **bulk grid editing** screens (e.g. mass worklog correction) where spreadsheet UX is the product requirement.

### 2.3 GitHub / forum patterns (bulk fetch & edit)

Common patterns in production apps:

- **Command + read model:** Writes go to canonical collections; **read models** (rollups) power grids; optional **event log** for audit/replay.
- **Batched API:** `POST /bulk` with array payload, max N rows, **`requestId`** for idempotency, response shape `{ succeeded: [], failed: [{ id, code, message }] }`.
- **Optimistic UI + server reconciliation** for small edits; **pessimistic + progress bar** for bulk.
- **Background jobs** for imports/exports: **Inngest**, **Trigger.dev**, or **Atlas Triggers**—avoid blocking HTTP for 10k+ rows (no Redis required for these SaaS schedulers).

---

## 3. Deployable options “beyond free” (use directly or hybrid)

| Option | Role | Notes |
|--------|------|--------|
| **MongoDB Atlas** (paid tiers) | Managed DB + optional **Search**, **Triggers**, **Stream Processing** | Easiest path to search indexes and managed rollup pipelines; migrate from self-hosted if ops cost is the bottleneck. |
| **AG Grid Enterprise** / **Handsontable** (commercial) | In-app **bulk grid** | License cost; drop-in React; use only on 1–2 screens to control cost. |
| **Cube** / **Tinybird** (analytics API) | Pre-aggregated **metrics API** over your warehouse or sync | Good if you later replicate Mongo → warehouse; optional for v1. |
| **Inngest / Trigger.dev** | **Async bulk** jobs, retries, dashboards | No Redis to self-manage; good for “import 5k rows” workflows. |
| **Metabase / Lightdash** | **Read-only BI** | Not a replacement for in-app editing; complements ops reporting. |

**Still free/OSS and enterprise-appropriate:** TanStack Table/Virtual, Mongoose aggregations, `bulkWrite`, rollup collections maintained by your API, Next.js route handlers with explicit timeouts (you already added one for log-sheet proxy).

---

## 4. Updated implementation plan (phased, preserves current behavior)

### Phase A — Measurement and safety (1–2 weeks)

- Add **structured timing logs** (p50/p95) for: `getEmployeeLogSheet`, `getAttendanceLogSheet`, `getCompletedTask`, `getAllTasks`, `getTaskScheduleMetricsForRange`.
- Run **`explain("executionStats")`** on slow queries; add **compound / multikey** indexes justified by winners.
- Standardize **HTTP timeouts** on Next proxy vs long-running API routes (pattern already started for `/api/user/log-sheet`).

### Phase B — Query shape (high ROI, no product change)

- Replace “**fetch full tasks + nested JS loops**” with **aggregation pipelines** that:
  - `$match` on indexed predicates,
  - `$unwind` `employee` / `workLogs` where needed,
  - `$match` on log date in range,
  - `$project` only fields needed for the grid/summary.
- Use **`$elemMatch`** on `workLogs` where it improves planner behavior (per Mongo multikey docs).
- Align **employee log sheet** and **biometric/attendance log sheet** task side on the **same** worklog-extraction logic to avoid drift.

### Phase C — Read model / rollup (enterprise scalability)

- Introduce **`WorkLogDailyFact`** (name flexible): `{ employeeId, businessDate, taskId?, hours, qcHours, source, updatedAt }` with unique compound index `(employeeId, businessDate, taskId, source)`.
- **Write path:** Update facts on task save / worklog PATCH (transaction or best-effort + repair job).
- **Read path:** Log sheets and Task Schedule hour summaries query **facts** first; fall back or reconcile from tasks for a transition period.
- **Optional:** **Change streams** on `tasks` to update facts asynchronously (requires replica set).

### Phase D — API contracts for bulk and wide ranges

- **Log sheets:** For month/quarter/year, support **`selectedUserIds`** + **cursor pagination**; cap “all staff” without filter for very wide ranges or return `413` with message.
- **Bulk edit endpoint:** `POST /api/.../bulk-update` using **`bulkWrite`**, `ordered: false`, chunked batches, per-item error reporting.
- **Idempotency:** Header or body `Idempotency-Key` for large POSTs to prevent double-apply on retries.

### Phase E — Frontend UX

- **TanStack Table:** Server pagination + virtualization for large lists; **abort** in-flight requests on filter change; debounce range pickers.
- **Optional licensed grid:** Pilot **Handsontable** or **AG Grid Enterprise** on **one** admin “bulk worklog correction” screen if product requires spreadsheet UX.
- **Progressive loading:** Roster first, then hours block; skeletons for heavy panels.

### Phase F — Live updates (existing WebSocket + new read model)

- Keep **React Query prefix updates** for `tasks` / `completedTasks`.
- On worklog/fact updates, either:
  - **Invalidate** relevant query keys, or
  - **Patch** fact-driven summaries if exposed as separate queries.
- Document **event ordering** (task completed → appears in completed tab) vs **rollup lag** (if async).

### Phase G — Operations

- Tune **MongoDB pool** (`maxPoolSize`, `minPoolSize`, `maxIdleTimeMS`, `socketTimeoutMS`) for self-hosted; monitor **slow query log**.
- If moving to **Atlas**: enable **Performance Advisor**, consider **Atlas Search** for task schedule search instead of regex on huge payloads.

---

## 5. Risk and scope control

- **Largest win / lowest risk:** Phase B (aggregation + indexes) before Phase C (rollup).
- **Largest structural change:** Phase C; schedule behind feature flag and backfill job.
- **Licensing:** Pilot commercial grids on one route to validate cost vs build time.

---

## 6. Success criteria

- Log sheet APIs **p95 &lt; 3s** for typical month / all users on production-sized data (adjust target with stakeholders).
- No **socket hang up** on dev proxy under normal load; 504 only when exceeding explicit timeout with clear JSON body.
- **Bulk edit** of N rows returns partial failures without corrupting unrelated rows.
- KPIs, completed lists, and exports **match** the same date rules (already partially addressed for task schedule metrics).

---

## 7. References (external)

- MongoDB: [Multikey index bounds](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/multikey-index-bounds/), [Change streams](https://www.mongodb.com/docs/manual/changeStreams/), [Bulk write](https://www.mongodb.com/docs/manual/core/bulk-write-operations/), [Node bulkWrite](https://www.mongodb.com/docs/drivers/node/current/usage-examples/bulkWrite/)
- TanStack Table: [Pagination](https://tanstack.com/table/v8/docs/guide/pagination), [Virtualization](https://tanstack.com/table/latest/docs/guide/virtualization)
- Industry comparisons: [AG Grid alternatives / pricing context](https://www.thefrontendcompany.com/posts/ag-grid-alternatives), [Large grid performance discussion](https://dev.to/revolist/battle-of-the-rows-the-limits-of-data-performance-4mcn)

---

## 8. Implementation progress (living)

| Phase | Status | Notes |
|-------|--------|--------|
| **A — Measurement** | **In progress** | `[perf]` JSON logs added for `getEmployeeLogSheet`, `getAttendanceLogSheet`, `getAllTasks`, `getCompletedTask`, `getTaskScheduleMetricsForRange`. Parse with `grep '\[perf\]'`. p50/p95 aggregation left to your log pipeline or APM. |
| **B — Query shape** | **In progress** | **Attendance/biometric logsheet** `taskLogs`: `aggregateWorkLogsInDateRange` (`taskWorkLogInRange.ts`). **Employee log sheet** (`getEmployeeLogSheet`): **`$facet`** in `employeeLogSheetAggregation.ts` — one round-trip for `employeeIds`, flattened `workRows` (all worklogs on matched tasks), and `taskSummaries` (task-level vs worklog-sum for debug). Replaces heavy `Task.find` + full `employee` payload. |
| **E — Frontend** | **In progress** | **Employee** and **Biometric** log sheet tabs: `AbortController` on range change + `silent` PostCall for cancelled log-sheet requests (less overlap when navigating dates quickly). |
| **C — Rollup** | Not started | `WorkLogDailyFact` + write path. |
| **D — Bulk API** | Not started | |
| **E — Frontend** | Partial elsewhere | Task Schedule pagination/proxy; log-sheet debounce/abort optional. |
| **F — Live** | Partial | WebSocket + React Query prefixes. |
| **G — Ops** | Partial | DB pool tuning; `explain()` runbooks still manual. |

**Files touched (backend):** `src/utils/operationTiming.ts`, `src/services/taskWorkLogInRange.ts`, `src/services/employeeLogSheetAggregation.ts`, `src/controller/attendance.controller.ts`, `src/services/userService.ts`, `src/services/taskServices.ts`.

**Files touched (frontend):** `app/super-admin/employee/components/EmployeeLogSheetTab.jsx`, `app/super-admin/attendance/components/BiometricLogSheetTab.jsx`.

---

*This document supersedes informal chat-only plans by consolidating prior Task Schedule accuracy work with log-sheet/biometric performance and enterprise tooling options.*
