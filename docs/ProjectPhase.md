# Project Phase Status — SKU Logo Tracker

**As of:** 2026-12-04
**Reviewed:** full read of `backend/src`, `backend/prisma`, `backend/tests`, `frontend/src`
**Reference:** `Implementation Plan.md`, `rules.md`, `ApiDesign.md`, `App Flow.md`, `UI-UX Design.md`

---

## 1. Where the project stands

**Phase 1 in progress, with a working slice of Phase 2.** Both halves are built and talk to each other: a user can log in, see the SKU tracker, create an article, mark manual steps, create a work order, and approve or reject it — and an approval really does set step 2 or 3 through a database trigger. That is the product's core loop, and it runs end to end.

What is not built is the **rule layer** between the two. Steps have no prerequisite ordering, the automatic steps are blocked in the UI but not in the API, articles are not agency-scoped, and approval has no row lock. The code is clean and consistent; the gap is enforcement, not structure.

| Phase | Goal | Backend | Frontend | Overall |
|---|---|---|---|---|
| 0 — Foundation | Skeleton, schema, seed, rules module, tests | 🟡 70% | 🟡 65% | 🟡 **~68%** |
| 0.5 — Decisions + migration 2 | Q1, O8, indexes | 🔴 0% | — | 🔴 **0%** |
| 1 — Auth, admin data, articles, steps | Login, agencies, users, steps | 🟡 60% | 🟡 55% | 🟡 **~58%** |
| 2 — Work orders + QA | Batch create, approve/reject | 🟡 50% | 🟡 45% | 🟡 **~48%** |
| 3 — Integration | Scoping, refresh, states, tests | 🔴 10% | 🔴 15% | 🔴 **~12%** |
| 4 — Hardening + deploy | Security, backups, TLS, acceptance | 🔴 5% | 🟡 20% | 🔴 **~10%** |

A `frontend/dist` build exists and `backend/src/app.js` serves it with an SPA fallback, so the app is deployable as one unit today.

---

## 2. Backend — where it stands

**Stack:** Node 20, Express 5, Prisma 6, PostgreSQL, zod, pino, JWT + bcryptjs, helmet, cors, vitest.

### Built and working

| Area | State |
|---|---|
| App shell | `app.js` with pino-http (health route excluded), helmet with a tuned CSP, cors from `env.corsOrigins`, 100 kb JSON limit, `/api/v1` router, static serve of `frontend/dist` with SPA fallback, `notFound`, `errorHandler` |
| Config | `env.js` validates 7 vars through zod and throws on boot; `JWT_SECRET` min 32 chars. `db.js`, `logger.js` |
| Middleware | `authenticate` (Bearer parse → `jwt.verify` → DB lookup → rejects inactive users → `req.user`), `authorize(...roles)`, `validate` (zod → `req.validated`), `errorHandler` (ZodError, parse-failed, payload-too-large, masks 500s), `notFound` |
| Schema | 4 models (`Agency`, `User`, `Article`, `WorkOrder`), 4 enums, snake_case `@map`, uuid PKs, timestamptz, correct FK actions (`Cascade` on article, `Restrict` on agency, `SetNull` on users). Migration `20261202090429_init_sku_tracker_sdd` applied |
| **QA trigger** | `fn_sync_article_steps_on_qa_approval()` + `trg_work_orders_qa_approval_sync` — `AFTER UPDATE OF qa_status`, fires only on a real transition into `approved`, sets step 2 for `web_shoot` / step 3 for `ai_web_shoot`, uses `COALESCE` so it never overwrites an existing timestamp, and stamps `updated_by` from `qa_approved_by` |
| Auth | `POST /auth/login` — bcrypt compare, generic 401 on both wrong email and wrong password, 403 on inactive, 12 h JWT carrying `sub`/`role`/`agencyId` |
| Articles | Full CRUD, SKU uppercased on create, duplicate SKU → 409, `deriveOverallStatus()` recomputed on every write, step timestamps set/cleared with the flag, `createdBy`/`updatedBy` tracked, `_count.workOrders` returned, search across sku/name/vendor |
| Agencies | Full CRUD, admin-only writes |
| Users | List / create / `PATCH /:id/status`, admin-only on the whole router |
| Work orders | Full CRUD, **agency scoping implemented** (`isAgencyScopedUser`, `buildListWhere`, `assertAgencyAccess`), filters by agency/category/qaStatus/articleId/search, auto code generation with retry, QA audit fields, and an approval that writes the step inside a `$transaction` |

### Gaps and defects

| # | Finding | Severity |
|---|---|---|
| B1 | **`markArticleStepApproved` is called at `work-orders.service.js:188` but is never defined or imported.** Creating a work order with `qaStatus: 'approved'` throws `ReferenceError` → 500, after the row is already written | 🔴 Bug |
| B2 | **`overall_status` is never recomputed after a QA approval.** Neither the trigger nor `updateWorkOrderAndArticleStep` touches it, so an approved shoot sets step 2 but leaves the article's status stale — the exact inconsistency task 0.12 was meant to catch | 🔴 Bug |
| B3 | **No `rules/steps.js`.** Step order, labels, prerequisites, the category→step map, `countDoneSteps` and `overallStatusFor` do not exist. Step logic is duplicated three ways: `STEP_FIELDS` in `articles.service.js`, `getArticleApprovalStepUpdate()` in `work-orders.service.js`, and the SQL trigger | 🔴 Plan 0.4 |
| B4 | **Steps are writable through `PATCH /articles/:id`.** No prerequisite check, no `403 STEP_AUTOMATIC` for steps 2–3, no undo guard. Any admin or editor can set step 2 by hand and bypass QA entirely — STEP-1…STEP-11 are unenforced | 🔴 Plan 1.10 |
| B5 | **Articles have no agency scoping.** `articles.repository.js` and `articles.service.js` never receive an actor; `authorize('admin','editor','viewer')` lets an agency viewer list every article in the system (ACC-4) | 🔴 Plan 1.9 |
| B6 | **No row lock on approval.** `updateWorkOrderById` reads then writes with no `SELECT … FOR UPDATE` and no guard on the current `qaStatus`, so two parallel approvals both succeed. Acceptance step 15 fails | 🔴 Plan 2.1 |
| B7 | No dedicated `POST /work-orders/:id/approve` (18) or `/reject` (19). Both ride on the generic `PATCH`, so there is no reject reason, no `allowedActions`, and no `affectsStep` | 🟠 Plan 2.1–2.2 |
| B8 | `buildQaAuditFields` **nulls `qaApprovedAt`/`qaApprovedById`** on any non-approved status, so a reject erases the record of an earlier approval | 🟠 |
| B9 | The trigger is `AFTER UPDATE` only — not `INSERT`. The G2 case (a work order created already approved) is handled only by the broken service path in B1 | 🟠 |
| B10 | Work order codes are `WO-XXXXXX` from `crypto.randomBytes`, not the documented `WSW-xxxx`, and not the recommended Postgres sequence (O8). Client-supplied codes are accepted unvalidated | 🟠 Plan 0.5.3 |
| B11 | **No batch create.** `POST /work-orders` takes one `articleId`; WO-1…WO-8 eligibility, the all-or-nothing batch, and the WO-5 duplicate guard are absent | 🟠 Plan 2.3 |
| B12 | Agency scoping returns **403**, but `ApiDesign.md` and plan 2.4 specify **404** so a scoped user cannot probe for other agencies' ids | 🟠 |
| B13 | **No pagination.** `listArticles` and `listWorkOrders` return every row; the frontend paginates client-side. Plan 4.8 targets 5,000 articles under 300 ms | 🟠 |
| B14 | No `GET /auth/me` (endpoint 3), no login rate limit wired (`express-rate-limit` is a dependency but unused), no `can.*` capability flags | 🟠 Plan 1.2 |
| B15 | The `agencyId` ↔ role rule is not enforced in the users service, and no DB CHECK backs it — an internal user can be created with an agency and an agency user without one (ACC-6) | 🟠 Plan 1.4 |
| B16 | "An inactive agency cannot take a new work order" is unverified — `findAgencySummaryById` does not select `active` | 🟠 |
| B17 | `overallStatus` only ever returns `not_started` / `pending` / `done`. `delayed` exists in the enum and is never set (acceptable as O1's default, but undocumented in code) | 🟡 |
| B18 | **Seed is 41 lines — one admin user.** Not the 1 admin / 1 editor / 2 agencies / 8 articles / all 3 categories / all 3 QA statuses demo set | 🟠 Plan 0.5 |
| B19 | **Tests: 2 files, 73 lines.** No trigger tests (the 8 cases of `TRD.md` §10), no separate test database, no reset-and-reseed, no per-endpoint role/scope tests | 🔴 Plan 0.6, 0.7, 3.5 |
| B20 | `package.json` has no `prisma:seed` / `prisma:migrate` script; no consistency-check script (0.12) | 🟡 |
| B21 | Migration 2 does not exist: no WO-5 partial unique index, no `qa_status` or `overall_status` index | 🟠 Plan 0.5.4 |

---

## 3. Frontend — where it stands

**Stack:** React 19, MUI 9, TanStack Query 5, React Router 7, Vite 8.

### Built and working

| Area | State |
|---|---|
| Shell | `App.jsx` composes `QueryClientProvider` → `ThemeProvider` + `CssBaseline` → `AuthProvider` → `BrowserRouter`. Sensible query defaults (`retry: 1`, no refetch on focus) |
| Routing | `/login` is public-only and bounces an authenticated user to `/articles`; `/articles`, `/work-orders`, `/agencies` sit behind `ProtectedRoute` → `SpaLayout`; `*` falls back to `/articles` |
| Auth | `AuthContext` persists token + actor in `localStorage`, exposes `isAuthenticated`, `isAdmin`, `isAgencyScoped`, `agencyId`, and wires a 401 handler into the API client that logs the user out automatically |
| API layer | `client.js` with a token getter, `configureApiClient`, query-string builder that strips empty values, and typed errors; four API modules (`auth`, `articles`, `agencies`, `workOrders`) |
| Hooks | `useArticles`, `useArticleDetail`, `useWorkOrders`, `useAgencies` — with mutations that invalidate the right query keys, and a tolerant `extractArticles` that accepts three response shapes |
| Layout | `SpaLayout` with `Navbar`, collapsible `Sidebar` (240 px drawer ↔ 72 px rail, temporary drawer on mobile, tooltips when collapsed), `Footer` |
| SKU Tracker | `ArticlesPage` — 6 step columns with done/pending icons and the completion time, work order count, status chip, search, status filter, reset, paginated `DataTable`, Create Article dialog with inline error |
| Article detail | `ArticleDetailDrawer` marks manual steps done, with **steps 2 and 3 typed `automatic` and not clickable**, and per-step pending state |
| Work orders | `WorkOrdersPage` — list with SKU, category, agency and QA chips, category and QA filters, search, **approve and reject icon actions for admins**, Create dialog with article / agency / category selects, agency select locked for a scoped user |
| Agencies | `AgenciesPage` — list, active/inactive filter and toggle, work order count, Create dialog |
| Shared | `DataTable` (loading, empty message, pagination), `FilterBar`, `PageLoader`, `ProtectedRoute`, `theme/theme.js` |

### Gaps and defects

| # | Finding | Severity |
|---|---|---|
| F1 | **Backend error messages never reach the user.** The API sends `{ error: { code, message } }`; `client.js` reads `payload?.message` and `payload?.code`, so every alert shows "Request failed with status 409" instead of "An article with this SKU code already exists" | 🔴 Bug |
| F2 | **The API base URL falls back to a hardcoded VPS IP** (`http://217.216.77.66:5000/api/v1`) when `VITE_API_BASE_URL` is unset — plain HTTP, and it ships in the bundle | 🔴 |
| F3 | **Step columns and labels are hardcoded** in `ArticlesPage` and `ArticleDetailDrawer`, in a third shape again. Plan 1.12 requires the headers to come from the API's `steps` array | 🟠 Plan 1.12 |
| F4 | **No locked state and no tooltips.** Steps 4–6 are clickable out of order, and steps 2–3 are merely inert — no "Set automatically when QA approves the shoot" tooltip, no lock icon, no explanation. `state` (`done`/`available`/`locked`/`automatic`) does not exist client-side | 🟠 Plan 1.12 |
| F5 | **Marking a step is one-way** — the mutation always sends `true`. There is no undo control at all (STEP-9…STEP-11 untestable from the UI) | 🟠 Plan 1.10 |
| F6 | **`social_media` is missing from the whole UI** — absent from the category filter and from the Create Work Order select, and the category chip renders anything that is not `ai_web_shoot` as "Web Shoot", so a social media order would be mislabelled. O10's default is "yes, show it" | 🟠 |
| F7 | **QA approve/reject fires immediately** — no `ConfirmDialog`, no reject-reason dialog, no "the reason is not stored" notice, no snackbar saying a social media approval changes no step | 🟠 Plan 2.7–2.8 |
| F8 | **QA actions are gated on `isAdmin` in the UI.** Q1's default is admin *and* editor, and the plan wants a `can.decideQa` flag from the API, not a role check in the component | 🟠 Plan 0.5.2 |
| F9 | **No work order detail view.** No route, no effect line ("this will set step 2"), no `allowedActions` | 🟠 Plan 2.7 |
| F10 | **No Users admin screen.** The backend endpoints exist and are admin-only; nothing in `pages/` consumes them | 🟠 Plan 1.6 |
| F11 | **The sidebar is a static 3-item list.** None of the four role/agency variants in `App Flow.md` §1 render; an agency viewer sees the Agencies link | 🟠 Plan 1.5 |
| F12 | **Shared MUI wrappers missing** — no `StatusChip` (keyed on field *and* value), `StepCell` (4 states), `ConfirmDialog` or `PageHeader`. Status colours and page headers are re-written inline on every page | 🟠 Plan 0.10 |
| F13 | **Pagination and the agency filter are client-side**, over a full unpaginated list — it will not hold at 5,000 articles | 🟠 |
| F14 | **No Add Work Order flow per plan 2.6** — no category-first step, no filtered ready-article list, no disabled not-ready rows, no footer stating what will be created. The article select lists every article |
| F15 | **No auto-refresh.** `refetchOnWindowFocus` is off and there is no 30-second interval, so an approval made elsewhere never appears (plan 3.2) | 🟠 |
| F16 | `AgenciesPage` defends against three different active-field shapes (`active ?? isActive ?? status !== 'inactive'`) — the contract is settled (`active`), so this is dead defensiveness hiding a real mismatch risk | 🟡 |
| F17 | The token is in `localStorage` with no expiry check client-side; a 12 h-expired token shows the app shell until the first 401 | 🟡 |
| F18 | No `error.jsx` boundary, and none of the documented error/empty-state copy from `App Flow.md` §5 | 🟡 Plan 3.4 |
| F19 | No frontend tests and no test tooling in `package.json` | 🟠 |

---

## 4. Contract mismatches between the two halves

These are the places where backend and frontend disagree today:

| Backend sends / expects | Frontend sends / reads | Effect |
|---|---|---|
| `{ error: { code, message } }` | `payload.message`, `payload.code` | All error text lost (F1) |
| No `GET /auth/me` | Session rebuilt from `localStorage` only | No server-side session check on reload (B14) |
| No `steps[]` array on articles | Hardcoded step config, twice | Labels drift from the DB (F3) |
| No `can.*` flags | `isAdmin` role check in the component | Q1 decided in the UI (F8) |
| 403 on another agency's work order | Treated as a generic error | Should be 404 per `ApiDesign.md` (B12) |
| `social_media` is a valid category | Not selectable, mislabelled as "Web Shoot" | Wrong data on screen (F6) |
| `PATCH /articles/:id` accepts any step | UI blocks steps 2–3 | Protection is cosmetic (B4) |
| Returns every row, unpaginated | Paginates client-side | Breaks at scale (B13, F13) |

---

## 5. Phase 0.5 — still untouched

No owner decision has been recorded, and code is quietly defaulting them:

| Decision | Blocks | Current de-facto answer in code |
|---|---|---|
| **Q1** who may approve | 1.2 | admin only, hardcoded in `WorkOrdersPage` |
| **O8** work order codes | 2.3 | `WO-` + random base36, no sequence |
| **O2** delivery / `submitted` | 0.5.5 | Not added, and the UI does not say so |
| **O3** reject reason | 0.5.5 | Not stored, and the UI does not say so |
| **O9** audit history | 3.10 | Not built |
| O1 `delayed` | 3.6 | Never set |
| O10 social media in Phase 1 | 2.5 | Hidden from the UI |

Migration 2 (WO-5 partial unique index, `qa_status` and `overall_status` indexes, code sequence) does not exist.

---

## 6. Next steps, in order

**Fix first — these are live defects:**
1. **B1** — define or import `markArticleStepApproved` in `work-orders.service.js`, or drop the branch and let the trigger handle it (then add the INSERT trigger for B9).
2. **B2** — recompute `overall_status` after every approval, inside the same transaction.
3. **F1** — read `payload.error.message` and `payload.error.code` in `client.js`.
4. **F2** — remove the hardcoded VPS IP; make `VITE_API_BASE_URL` required.

**Then the rule layer (this unblocks all of Phase 1–2):**

5. **B3** — write `backend/src/rules/steps.js` with unit tests for every prerequisite and all overall-status cases; refactor both services and the trigger's contract onto it.
6. **B4** — add `POST /articles/:id/steps` (set and undo) enforcing STEP-1…STEP-11, and strip step fields out of the generic article `PATCH`.
7. **B5** — thread `actor` through the articles repository and scope by agency; switch B12 to 404.
8. **B6 + B7** — split approve and reject into endpoints 18 and 19, with `SELECT … FOR UPDATE`, a status guard, and a re-read after the trigger.
9. **B14** — add `GET /auth/me` with `can.*` flags; drive F8 and F11 from it.

**Then catch the frontend up:**

10. **F12** — build `StatusChip`, `StepCell`, `ConfirmDialog`, `PageHeader` before any new screen.
11. **F3 + F4 + F5** — drive the tracker off the API's `steps` array; render all four states with their tooltips; add undo.
12. **F6 + F7 + F9** — add `social_media`, the confirm and reject dialogs, and the work order detail view with its effect line.
13. **F10 + F11** — Users admin screen, and the four sidebar variants.

**Then the groundwork that should have closed Phase 0:**

14. **B18 + B19** — the real seed, a separate test database with reset-and-reseed, the 8 trigger tests, and per-endpoint role and scope tests.
15. **B13 + F13** — server-side pagination.
16. **B21** — migration 2, once Q1 and O8 are answered.

### Milestone readiness

- **M1** needs: 5, 6, 7, 9, 10, 11, F10 — about 5–6 days.
- **M2** needs: 1, 2, 8, B11 (batch create), 12 — about 4–5 days.
- **M3/M4** are untouched; nothing in Phase 4 beyond the SPA build has started.
