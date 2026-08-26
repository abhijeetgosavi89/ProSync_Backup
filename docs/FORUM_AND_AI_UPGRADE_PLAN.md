# ProSync — Feedback Board & AI Assistant Upgrade Plan

> **Status:** Plan only. No code has been changed for this work.
> **Date:** 2026-08-17

---

## 0. Do this first — leaked credential

An OpenRouter API key was pasted in plaintext into a chat transcript. Treat it as public.

1. Revoke it at <https://openrouter.ai/keys>.
2. Issue a replacement and put it in `pro-sync-backend-main/.env` as `OPENROUTER_API_KEY`. That file is already gitignored.
3. Set a **spend limit** on the new key while you're there — OpenRouter lets you cap credit usage per key. Do this before wiring anything up.

The key must never appear in frontend code. All model calls go through the backend, which already holds `GEMINI_API_KEY` and `OPENAI_API_KEY` the same way. A key shipped to the browser is a key anyone can drain.

---

# PART 1 — "Features and Suggestions" Board

**Board name: "Features and Suggestions"** — use this everywhere: page title, sidebar entry, the app-shell button, notification copy, and email subjects. The word "Forum" should not survive anywhere user-facing, since the board is private per-author and calling it a forum sets the wrong expectation. Internal code paths (`forumService`, `/forum/*`, `ForumPost`) can keep their names; renaming those is churn with no user benefit and a migration risk.

## Current state

| | |
|---|---|
| Route | `/super-admin/forum` only — **employees have no way to reach it** |
| Nav | No sidebar link anywhere, for any role |
| Model | [`forumPost.model.ts`](../pro-sync-backend-main/src/models/forumModel/forumPost.model.ts) |
| Service | [`forumService.ts`](../pro-sync-backend-main/src/services/forumService.ts) (435 lines) |
| UI | [`ForumPage.jsx`](../step-track-main/app/super-admin/forum/ForumPage.jsx) + 4 components (~820 lines) |

`isAuth(ForumPage, [... "employee"])` already permits employees, but the page lives under `/super-admin/`, so in practice nobody but admins can open it.

**What exists:** categories (Feedback / Suggestion / Bug Report / Question / General), tags, attachments, emoji reactions, pin, resolve, hide, reply threading, view counts, search, sort, stats.

**What's missing:** a real status workflow (there is only an `isResolved` boolean), priority, assignee, an official admin response, duplicate handling, and any employee entry point.

## Decision taken: strictly private visibility

You chose **strictly private** — each employee sees only the posts they authored; admins see everything.

I flagged the trade-off and you confirmed it, so that is what this plan builds. Recording the consequences plainly so they aren't a surprise later:

- **No upvoting.** Ranking by demand is meaningless when nobody can see anyone else's post.
- **Duplicates are guaranteed.** Ten people hitting the same bug file ten posts, and nothing links them.
- **No community discussion.** Replies become a private admin↔author channel.

This is a **private feedback inbox**, not a forum, and the UI should say so — calling it "Forum" will set the wrong expectation. Suggested name: **Feedback & Support**.

Mitigations built into the plan (admin-side, since employees can't self-organise):
- Admin **duplicate linking**: mark a post as a duplicate of another; the parent shows a "reported by N people" count. This recovers the demand signal that upvotes would have given.
- Admin **merge** action that moves replies to the parent and notifies each original author when the parent's status changes.
- **Category-level override flag** on the board config, so you can flip Suggestions to public later without a migration.

## 1.1 Data model changes

`forumPost.model.ts` — additive only, no breaking changes:

```
status: enum [ "Open", "Under Review", "Planned", "In Progress",
               "Completed", "Declined", "Duplicate" ]   default "Open"
priority: enum [ "Low", "Medium", "High", "Urgent" ]     default "Medium"
assigneeId / assigneeName            // admin triage owner
duplicateOf: ObjectId | null         // -> parent post
duplicateCount: Number  default 0    // maintained on the parent
statusHistory: [{ from, to, byId, byName, at, note }]
officialResponse: { content, byId, byName, at }  // pinned admin answer
resolvedAt / closedAt: Date
visibility: enum [ "private", "public" ]  default "private"
```

Keep the existing `isResolved` field and derive it (`status === "Completed"`) so nothing that reads it today breaks. Migrate in one pass: `isResolved: true` → `status: "Completed"`, else `"Open"`.

New indexes: `{ authorId: 1, createdAt: -1 }` (the employee's own-posts query), `{ status: 1, priority: -1, createdAt: -1 }` (admin triage), `{ duplicateOf: 1 }`.

## 1.2 Backend — enforce scoping in the service, not the UI

This is the part that must be right. **Filtering in the frontend is not access control** — the API would still return every post to anyone who calls it directly.

### The visibility rule — Super only

**Only `Super` and `Super Developer` see all posts. Every other role — including `Admin` — sees only their own posts and replies.**

This matters because the existing code has two different helpers and the wrong one is the intuitive choice:

```ts
const SUPER_ROLES = ["Super", "Super Developer"];
const ADMIN_ROLES = ["Super", "Super Developer", "Admin", "admin"];   // ← NOT for visibility
```

Use `isSuperRole()` for every visibility decision. `isAdminOrSuper()` must not appear on any read path — using it would expose all feedback to `Admin` accounts, which is exactly what was ruled out. Consider renaming it to `canModerateContent()` so it can't be reached for accidentally.

In `forumService.ts`, every read path (`getPosts`, `getPostById`, `getStats`, reply fetches) takes the caller and applies:

```
isSuperRole(role)  ->  no author filter
otherwise          ->  { authorId: user._id }
```

A consequence to design for: an `Admin` filing feedback sees only their own, so **Supers are the sole audience for everything submitted**. If Supers stop reading the board, feedback goes nowhere — the digest/notification path in §1.5 is what prevents that, and should route to Supers specifically.

`getPostById` must 404 — not 403 — when a non-admin requests someone else's post. A 403 confirms the post exists, which leaks that a report was filed.

Reply visibility follows the parent post. An employee replying to their own thread is fine; an employee must never load replies on a thread they don't own.

### 1.2.0 Reply authorisation

`createReply` needs a second check beyond visibility, because **who may reply is narrower than who may read**:

```
allowed = isSuperDeveloper(role)                    // may reply to ANY thread
       || String(parentPost.authorId) === String(user._id)   // own thread only
```

So `Super` — who can read, delete and moderate everything — is **not** permitted to reply to someone else's thread. That falls out of the matrix in §1.2.1 and is intentional; guard it explicitly rather than letting `isSuperRole()` leak the capability in.

The `officialResponse` field (§1.1) is `Super Developer`-only and separate from ordinary replies: it renders pinned above the thread as the definitive answer. One per post, editable, with the author notified whenever it changes.

Frontend must hide the reply composer for anyone without permission — but as always, the server is the control, not the UI.

Write paths (`react`, `pin`, `resolve`, `hide`) already check authorship for some actions — audit all of them against the same helper rather than each re-implementing the check.

### 1.2.1 Permission matrix — the authoritative reference

Everything below is enforced **server-side**. UI hiding is presentation, never protection.

| Capability | Super | Super Developer | Admin | Coordinator | Employee |
|---|:---:|:---:|:---:|:---:|:---:|
| See **all** posts | ✅ | ✅ | ❌ | ❌ | ❌ |
| See own posts | ✅ | ✅ | ✅ | ✅ | ✅ |
| Create a post | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Delete** any post | ✅ | ✅ | ❌ | ❌ | ❌ |
| Delete **own** post | ❌ | ❌ | ❌ | ❌ | ❌ |
| Edit / moderate any post | ✅ | ✅ | ❌ | ❌ | ❌ |
| Edit own post | ✅ | ✅ | ✅ | ✅ | ✅ |
| Change status / priority / assignee | ✅ | ✅ | ❌ | ❌ | ❌ |
| Pin / hide | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Reply to anyone's** feedback | ❌ | ✅ | ❌ | ❌ | ❌ |
| Reply in **own** thread | ✅ | ✅ | ✅ | ✅ | ✅ |
| Post the **official response** | ❌ | ✅ | ❌ | ❌ | ❌ |

Two rows are deliberate and worth re-reading, because they are the ones a future maintainer will assume are bugs:

- **`Super` can delete and moderate but cannot answer anyone.** Responding to feedback is exclusively `Super Developer`. If a Super needs to reply, they must escalate. Put a comment on the permission helper saying this is intentional.
- **Nobody can delete their own post**, including Supers deleting their own. Deletion is a moderation action against *someone else's* content, not a retraction mechanism. Submissions are permanent from the author's side.

### 1.2.2 Reworking `deletePost()`

Current implementation is wrong on both branches:

```ts
if (isSuper) {
  await ForumPost.deleteMany({ $or: [{ _id: postId }, { parentId: postId }] });  // no file cleanup
} else {
  post.isHidden = true;   // author "delete" = self-hide → must be removed
}
```

Changes:

1. **Drop the author branch entirely.** With per-author visibility, self-hiding removes a post from the only view its author has — deletion by another name, and now disallowed. Non-super callers get `FORBIDDEN`.
2. **Gate the route, not just the button.** `DELETE /forum/posts/:id` must reject non-`SUPER_ROLES` callers server-side; an authenticated user can call it directly whatever the UI renders.
3. **Unlink attachment files on delete** — see §1.6.3. The cascade currently removes the post rows and orphans every attached file on disk forever.
4. **Cascade correctly.** `deleteMany({ $or: [{_id}, {parentId}] })` only removes direct children. If reply nesting is ever more than one level deep, grandchildren are orphaned — verify the depth the UI actually allows and match it.
5. **Audit every deletion**: who, when, post id, author, and reply count removed. Deletion is now a privileged action against another person's words; it needs a trail. `auditLogService.ts` already exists.

**Keep `isHidden` as the preferred moderation lever.** It is reversible, records `hiddenBy`/`hiddenReason`, and preserves the record. Reach for delete only when content genuinely must not persist.

## 1.3 Employee route

New `app/employee/feedback/page.jsx` reusing the same components, with `mode="employee"`:

- Hides admin-only controls (pin, hide, assignee, status editor, duplicate linking).
- Shows status as a **read-only** badge plus the timeline from `statusHistory` — "you said X, here's what happened to it" is the single biggest driver of people continuing to submit feedback.
- Shows `officialResponse` prominently above replies.

Add the sidebar entry for both roles. Also add a persistent **"Send feedback"** button in the app shell ([`MiddleWare.js`](../step-track-main/app/components/MiddleWare.js)) — a board nobody can find gets no submissions, and this is consistently the highest-leverage change on any feedback tool.

## 1.4 UI and layout rebuild

Current layout is a fixed two-pane split at `h-[calc(100vh-260px)]` — it does not adapt below ~1024px, so it is effectively desktop-only.

**Admin view — three panes:**

```
┌─ Feedback & Support ──────────────────────────────────────────┐
│  12 Open · 4 Under Review · 3 Planned · 28 Completed          │
│  [+ New]  [Search…]        [Status ▾][Category ▾][Assignee ▾] │
├────────────┬──────────────────────────┬───────────────────────┤
│ FILTERS    │  POST LIST               │  DETAIL               │
│ Status     │  ● Timesheet won't save  │  Timesheet won't save │
│  Open   12 │    Bug · Urgent · Asha   │  ┌─────────────────┐  │
│  Review  4 │    ↳ 3 duplicates        │  │ Status: In Prog │  │
│  Planned 3 │  ○ Export to CSV         │  │ Owner:  Ravi    │  │
│ Category   │    Suggestion · Med      │  └─────────────────┘  │
│ Priority   │  ○ Dark mode             │  Official response…   │
│ Assignee   │    Suggestion · Low      │  ─── timeline ───     │
└────────────┴──────────────────────────┴───────────────────────┘
```

- Panes collapse to tabs under `lg`; detail becomes a full-screen sheet on mobile (`vaul` is already a dependency).
- Status is a coloured pill, consistent everywhere.
- Filter counts come from one `$facet` aggregation, not N queries.

**Employee view — single column,** since they only ever see their own posts. Empty state must be actionable: *"You haven't sent any feedback yet — tell us what's slowing you down."*

**Default options to add to the new-post dialog:**
- Category (required, no default — forcing a choice measurably improves routing)
- Priority — employee-settable, admin-overridable
- "What were you doing when this happened?" free text, shown only for Bug Report
- Auto-attached context on bug reports: current route, browser, app version, user role. Collected client-side, invisible to the submitter. This is the difference between an actionable bug report and "it's broken".
- Attachment drop-zone — **already fully implemented**, see §1.6

## 1.6 Attachments — already built, but publicly readable

> **Correction to an earlier draft of this plan,** which claimed attachment upload "isn't wired". That was wrong. Attachments work end to end today:
>
> | Layer | Where |
> |---|---|
> | Drag-drop + picker, 5 files × 10MB | `ForumNewPostDialog.jsx` |
> | multer, MIME allowlist, disk storage | `forum.routes.ts:23-68` → `uploads/forum/` |
> | Maps files onto the post | `forum.controller.ts:60` |
> | Inline image/video/file previews | `ForumPostDetail.jsx:33` |
>
> Accepted types: JPEG, PNG, GIF, WebP, SVG, MP4, WebM, MOV, PDF, TXT, CSV, DOC(X), XLS(X).

There is no "build uploads" task. There are three defects, and the first is serious given the private-visibility decision.

### 1.6.1 Attachments bypass authentication entirely — **must fix**

`forum.routes.ts:15` correctly applies `router.use(authMiddleware)` to the forum API. But `server.ts:141` mounts the files separately:

```js
app.use("/uploads/forum", express.static("uploads/forum"));
```

No auth. No ownership check. **Anyone who requests the URL gets the file, logged in or not.**

So the service-layer scoping in §1.2 stops employee B reading employee A's *post*, while the attached *screenshot* remains world-readable. On a private board where people attach screenshots containing client names, salary figures or personal data, that defeats the whole model.

Filenames are `forum-${Date.now()}-${Math.round(Math.random()*1e9)}${ext}` — not practically brute-forceable, but URL secrecy is not access control. URLs leak via browser history, `Referer` headers, proxy and corporate-MITM logs, and copy-paste. Anyone who ever saw a URL retains access forever, including after the post is deleted.

**Fix:**
1. Remove the `express.static` mount.
2. Add `GET /forum/attachments/:postId/:filename` behind `authMiddleware`, running the *same* author-or-admin check as the post, then streaming the file.
3. Move the directory outside any statically-served path so it cannot be re-exposed by accident.
4. Update `fileUrl` generation and `AttachmentPreview` to the new route. Because `<img src>` can't send an `Authorization` header, either use a short-lived signed token in the query string or rely on a cookie-based session for this route specifically — decide before implementing.

### 1.6.2 SVG upload is a stored-XSS vector — **must fix**

`image/svg+xml` is in the MIME allowlist. SVG is an XML document that can embed `<script>`. Served from the API origin, opening one executes JavaScript in that origin's context — and the likely victim is an authenticated admin clicking what looks like a screenshot.

**Fix:** drop SVG from `allowedMimes`. If SVG must stay, serve every attachment with `Content-Disposition: attachment` and `Content-Security-Policy: default-src 'none'`, and never render it in an inline `<img>`.

Also note `fileType` is taken from the client-supplied MIME type. Sniff the real type server-side rather than trusting the browser.

### 1.6.3 Files are never cleaned up

No `fs.unlink` exists anywhere in `forumService.ts` or `forum.controller.ts`. Because Supers **can** delete posts (§1.2.1), this is a live defect, not a design choice:

- `deleteMany` removes the post and reply rows and **orphans every attached file on disk permanently** — up to 50MB per post, unreachable and unreclaimable.
- Worse, given §1.6.1: those orphans stay downloadable by URL. Content "deleted" by a Super remains retrievable by anyone who saw the link. That is the opposite of what deleting is for.

**Fix — all three:**

1. Collect `attachments[].fileUrl` for the post *and every cascaded reply* **before** deleting the rows, then unlink each file. Order matters: delete rows first and the paths are gone.
2. Tolerate failure — a missing file must not abort the deletion. Log and continue.
3. Add a **nightly orphan sweep** comparing `uploads/forum` against all referenced `fileUrl`s, removing only files older than 24h with no referencing row. This catches the other orphan case: a multer upload that succeeds while the post insert then fails.

Set a disk-usage alert on `uploads/forum` regardless — deletion is rare, so storage still trends upward.

### 1.6.4 Storage location — resolved

**Decision: `uploads/` is excluded from the repo and from deployment; the directory starts empty on a fresh server.**

This is already true and needs no work — recorded so nobody "fixes" it later:

- `.gitignore:41-42` already excludes `uploads/` and `pro-sync-backend-main/uploads/`.
- `git ls-files` confirms nothing under `uploads/` is tracked.
- `forum.routes.ts:19-21` already does `fs.mkdirSync(forumUploadDir, { recursive: true })` at startup, so a fresh server self-provisions the directory.

Keep local disk. PM2 `instances: 2` share one filesystem, so cluster mode is fine.

**Remaining caveat — needs an answer:** `ThemeProvider.jsx:431` carries a `prosync-backend.onrender.com` fallback URL. On Render, or any container platform with ephemeral disk, `uploads/` is wiped on **every redeploy** — and since posts can never be deleted, you would be left with permanent posts pointing at permanently missing files. If Render is a real target, this forces object storage (S3/R2 with pre-signed short-expiry URLs, which also resolves §1.6.1 cleanly). If deployment is a persistent server or VM, local disk on a backed-up volume is correct.

## 1.5 Notifications

`forumNotifPrefs.model.ts` already exists. Route status changes through the **fixed** `WebSocketService.sendNotification` path (repaired earlier this session) plus the existing `emailDigestService`. Notify the author on: status change, official response, reply, and duplicate-merge.

---

# PART 2 — AI Assistant

## Current state

| | |
|---|---|
| Model | **`gemini-1.5-flash`** — hardcoded at [`aiService.ts:440`](../pro-sync-backend-main/src/services/aiService.ts) |
| Output | `{ answer: string, data: any }` — text only |
| Cap | *"Keep responses under 150 words"* in the system prompt |
| Retrieval | Regex pattern-matching for common queries, then Gemini fallback, plus FAQ RAG |
| Admin UI | [`ai-bot/page.jsx`](../step-track-main/app/super-admin/ai-bot/page.jsx) (796 lines) — settings only |
| Chat UI | [`AIChat.jsx`](../step-track-main/app/super-admin/components/AIChat.jsx) — 199 lines, thin |

`gemini-1.5-flash` is several generations behind. The 150-word cap is why insights feel shallow — it is a prompt constraint, not a model limitation.

There is also an **unrelated second provider**: `jobToOnboard.services.ts` uses OpenAI directly. Consolidating both behind one gateway is part of this plan.

## 2.1 OpenRouter — verified live data

Pulled from `https://openrouter.ai/api/v1/models` on 2026-08-17: **414 models total, 17 free.**

Only six free models support **structured outputs**, which is non-negotiable for reliable chart generation:

| Model | Context | Structured output | Notes |
|---|---:|---|---|
| **`nvidia/nemotron-3-super-120b-a12b:free`** | 262K | ✅ + tools | 120B MoE (12B active) — strongest free option |
| `dots-studio/dots-3-note-preview:free` | 512K | ✅ + tools | Largest context; "preview" = unstable |
| `google/gemma-4-26b-a4b-it:free` | 262K | ✅ + tools | Good all-rounder |
| **`openai/gpt-oss-20b:free`** | 131K | ✅ + tools | Has an identically-named paid twin |
| `nvidia/nemotron-nano-9b-v2:free` | 128K | ✅ + tools | Fast, small |
| `liquid/lfm-2.5-2.6b:free` | 128K | ✅ + tools | 2.6B — too small for analysis |

Models *without* structured output (`z-ai/glm-5.2:free`, `nvidia/nemotron-3-ultra-550b-a55b:free`, the Poolside and Cohere entries) are unsuitable for the chart path regardless of how capable they otherwise are.

### The free-tier problem — read this before committing

Confirmed against OpenRouter's own limits documentation:

- **20 requests/minute**, and this cannot be raised on free models.
- **50 requests/day** if you have purchased under $10 of credits all-time.
- **1,000 requests/day** once you have purchased $10+ at any point — permanent, and it survives your balance dropping back to zero.

✅ **The $10 has been purchased, so the cap is 1,000 requests/day.** That is a workable budget — but it is shared across the whole organisation, so §2.2's per-user quota and digest-reservation are required, not optional. At 1,000/day a 40-person team averages 25 queries each; without a per-user cap, one enthusiastic user can consume the day's allowance before lunch.

The 20 req/min ceiling still applies and cannot be raised. Bursts (several people asking at once, or a digest running during working hours) will hit it, so the fallback chain must handle 429 gracefully rather than surfacing an error.

### Cost if you exceed even that

Cheapest paid models with structured output, USD per 1M tokens:

| Model | Input | Output | Context |
|---|---:|---:|---:|
| `inclusionai/ling-2.6-flash` | $0.010 | $0.030 | 262K |
| **`openai/gpt-oss-20b`** | $0.030 | $0.130 | 131K |
| `mistralai/mistral-nemo` | $0.019 | $0.030 | 131K |

A typical turn (~2K in, ~500 out) on `openai/gpt-oss-20b` costs about **$0.000125** — roughly **8,000 queries per dollar**. Cost is a non-issue at your scale; the rate limit is the real constraint.

### Recommended configuration

```
AI_PRIMARY_MODEL   = nvidia/nemotron-3-super-120b-a12b:free   # best free reasoning
AI_FALLBACK_MODEL  = openai/gpt-oss-20b:free                  # different provider
AI_PAID_FALLBACK   = openai/gpt-oss-20b                       # ~$0.0001/turn
```

Two free models from **different upstream providers**, then a paid twin. Free model IDs churn — models get pulled or repriced with no warning — so a hardcoded slug is a future outage. Make all three configurable from the existing AI Bot settings page and validate on save against the live `/models` endpoint.

## 2.2 Provider gateway

New `src/services/llm/` package:

```
llmGateway.ts    # provider-agnostic: complete(), completeStructured()
providers/openRouterProvider.ts
providers/geminiProvider.ts     # wraps existing code — keep as fallback
modelRegistry.ts # caches /api/v1/models; validates configured slugs
usageTracker.ts  # per-user + global counters, enforces daily budget
```

Everything — `aiService.ts`, `jobToOnboard.services.ts`, the digest job — calls the gateway, never a provider SDK.

Because the daily cap is the binding constraint, `usageTracker` matters as much as the model choice:
- Per-user daily quota, admin-configurable, so one person can't consume the org's allowance.
- Reserve headroom for the scheduled digest job — it must not lose to interactive chat.
- On 429, transparently try the next model in the chain; surface *"switched to backup model"* rather than failing.
- When the whole chain is exhausted, say so plainly with a reset time. **Never** silently return a degraded answer — that is exactly the class of invisible failure we spent this session removing.

## 2.3 Charts from natural language

**The model never produces numbers.** It selects a query and a chart shape; your aggregation pipelines produce the data. This is the single most important design decision here — LLMs hallucinate figures, and a plausible-looking wrong chart in a management report is worse than no chart.

Flow:

```
"QC errors by client last quarter"
   │
   ├─ 1. Gateway → structured output → { intent, metric, dimension, dateRange, chartType }
   │       validated with Zod (zod is already a dependency)
   ├─ 2. Map intent → an ALLOWLISTED aggregation in reportService/analyticsService.
   │       No model-authored queries. No $where. The model picks from a menu.
   ├─ 3. Run it. Real numbers, respecting the caller's role scoping.
   ├─ 4. Gateway writes a 2-3 sentence narrative over the RESULT set.
   └─ 5. Return { narrative, chartSpec, data, sourceQueryId }
```

Render with **Recharts**, already a dependency. `sourceQueryId` lets a user click through to the underlying rows — trust in a generated chart comes from being able to check it.

Chart types: line, bar, stacked bar, area, pie, scatter. Anything else falls back to a table.

Role scoping is enforced in step 2, server-side. An employee asking "show me team hours" gets their own hours, not the team's.

### Dynamic filter creation

The same structured-output call that picks a chart also emits a **filter set**, which is the more broadly useful half of the feature:

> *"overdue drafting tasks for the Bangalore team, high priority, last 60 days"*
> → `{ status: "overdue", workType: "drafting", team: "<id>", priority: "High", from: "2026-06-19", to: "2026-08-18" }`

Applied to the existing `TaskFilterBar` / report filter state, so the user lands on the **normal filtered view** — same UI, same permissions, same export buttons — rather than a parallel AI-only surface. Two properties make this trustworthy:

- **Filters are visible and editable after they're applied.** The user sees exactly what was interpreted and can correct it. Never apply a filter the user cannot see.
- **The model only maps to fields on an allowlist**, resolved server-side against real teams/clients/work types. An unresolvable value ("the Chennai team", which doesn't exist) returns a clarification, not a silently dropped filter.

Dates route through `istTime.ts` / `istDayBounds` so "last 60 days" means the same thing here as everywhere else in the app.

## 2.4 PDF / Excel export

`jspdf`, `html2canvas` and `exceljs` are all already installed.

- **PDF** — server-rendered, reusing the async pattern from the report work. Branded header, the narrative, the chart as PNG, the data table, and a "generated by AI on {date}, figures from {source}" footer. Client-side `html2canvas` produces noticeably worse output; prefer the server path.
- **Excel** — `exceljs`, matching the existing export services' styling.
- Reuse [`useReportDownload.js`](../step-track-main/app/hooks/useReportDownload.js) and `ReportProgress.jsx` (built earlier this session) for progress and error surfacing rather than writing a second download path.

## 2.5 Scheduled AI insight digests

Weekly job in the existing `src/cron/` (which already pins `Asia/Kolkata`):

1. Run a fixed panel of aggregations — workload distribution, overdue trend, QC outliers, capacity risk, leave clashes against upcoming deadlines.
2. Send **only the aggregated results** to the model — never raw rows. Cheaper, faster, and no PII leaves your infrastructure.
3. Model writes the narrative and ranks findings by severity.
4. Deliver via `emailDigestService` + a dashboard panel.

Every number in the digest must be traceable to the aggregation that produced it. Include the query name next to each figure.

This is the highest-value item in Part 2: it is proactive rather than requiring someone to think of the right question, and it fits the 1,000/day budget trivially (one job per week).

## 2.6 Further AI opportunities

You asked me to research broader uses. Ranked by value-to-effort **for this codebase specifically**:

1. **Duplicate feedback detection** — embed post content, cosine-compare on submit, suggest merges to admins. Directly recovers the demand signal lost to the private-board decision. Strong fit.
2. **Task effort estimation** — predict hours from historical similar tasks; surface in `UnifiedTaskEditor` next to the availability warnings added earlier. Reuses infrastructure already built.
3. **QC error clustering** — group free-text error descriptions into themes to show *what* keeps going wrong, not just how often.
4. **Natural-language search** across tasks/projects/employees — replaces remembering which of ~35 admin screens holds a given field.
5. **Meeting-free standup** — auto-summarise yesterday's worklogs per team.
6. **Anomaly alerts** — flag a sudden drop in logged hours or a spike in QC errors, rather than waiting for someone to open a report.

Explicitly **not** recommended: **AI image generation.** It adds cost, a new failure mode and a moderation surface, with no workflow use in a task/HR system. Chart rendering already covers the real "visual output" need. You selected charts, PDF and digests — I'd hold the line there.

---

## 3. Sequencing

| Phase | Work | Risk |
|---|---|---|
| **0** | Rotate the API key; set a spend cap | — |
| **0b** | **Attachment auth + drop SVG + delete-cleanup** (§1.6) | Low — do with Phase 1; it is a live data exposure |
| **1** | Forum: schema + service scoping + migration | Low — additive |
| **2** | Forum: employee route, sidebar, "Send feedback" button | Low |
| **3** | Forum: admin triage UI, responsive layout | Medium — largest UI diff |
| **4** | LLM gateway + OpenRouter + usage tracking, behind a feature flag | Medium |
| **5** | Charts (allowlisted aggregations first, model last) | Medium |
| **6** | PDF/Excel export | Low — reuses existing hooks |
| **7** | Weekly digest | Low |

Phases 1–3 and 4–7 are independent and can run in parallel.

## 4. Verification

**Access control — the part worth being paranoid about.** Test with `curl` against the API directly, not through the UI. Every row of the §1.2.1 matrix needs a test; these are the ones most likely to be wrong:

*Visibility*
- Employee token + another employee's post id → **404** (not 403, not 200).
- Employee token on `forum/posts` → every row's `authorId` is their own.
- Employee token on `forum/stats` → counts reflect only their posts.
- **`Admin` token → sees only their own.** This is the regression most likely to slip through, because `isAdminOrSuper()` sits right next to the correct helper.
- `Super` and `Super Developer` tokens → see everything.

*Deletion*
- Employee / Admin / Coordinator `DELETE` on any post → **403**, including their own.
- `Super` `DELETE` on someone else's post → succeeds, cascades replies, **files removed from disk**, audit entry written.
- Re-request a deleted attachment's URL → **404**, not the file.

*Replies*
- `Super` replying to someone else's thread → **403** (deliberate — see §1.2.0).
- `Admin` replying to someone else's thread → **403**.
- Employee replying in their own thread → succeeds.
- Only `Super Developer` can write `officialResponse`.

*Attachments*
- Log out entirely, request an attachment URL → **401/404**, never the file.

**AI:**
- Point `AI_PRIMARY_MODEL` at a deliberately invalid slug → confirm clean fallback and a visible "switched model" notice.
- Exhaust the daily quota in a test account → confirm an explicit, dated error rather than a silent degraded answer.
- Ask a chart question with a known answer; verify the rendered figures against the same query run manually. **Do this before anyone sees a generated chart in a real meeting.**
- Ask an employee-scoped question with an employee token; confirm no cross-user data appears.

**Rate limits:** script 25 requests inside a minute and confirm the 429 path behaves as designed.

---

## 5. Decisions taken

| Decision | Detail |
|---|---|
| **Board name** | **"Features and Suggestions"** — user-facing everywhere; internal `forum*` code names unchanged (§1) |
| **Visibility** | **Super / Super Developer see all. Everyone else — `Admin` included — sees only their own posts and replies** (§1.2) |
| **Deletion** | `Super` + `Super Developer` may delete **any** post. Nobody may delete their **own**. Must unlink attachment files and write an audit entry (§1.2.1, §1.2.2) |
| **Replies** | Only `Super Developer` may reply to *others'* feedback and post the official response. Everyone may reply in their **own** thread. `Super` deliberately cannot answer others (§1.2.0) |
| **Uploads** | Excluded from repo and deployment; directory self-creates empty on a fresh server. **Already true** (§1.6.4) |
| **OpenRouter** | $10 credit purchased → 1,000 req/day (§2.1) |
| **AI output** | Charts only, no image generation. Plus dynamic filter creation (§2.3) |
| **Attachments** | Already implemented end to end. Work is securing them (§1.6) |

## 6. Open questions

1. **Is Render a real deployment target?** Now the highest-impact unknown: ephemeral disk plus permanent posts means posts that outlive their own attachments (§1.6.4).
2. **Attachment auth mechanism** — signed short-lived URLs, or a cookie session scoped to the file route? `<img src>` cannot send an `Authorization` header (§1.6.1).
3. **Should authors be able to edit** their own posts after submission? Currently planned as yes (`editedAt` already exists) — fixing a typo or adding detail improves the record, and edits stay auditable.
4. **Should `jobToOnboard.services.ts` move onto the gateway** in this pass, or stay on OpenAI for now?
