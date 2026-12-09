# SKU Logo Tracker — Project Status

**Date:** 2026-12-09
**Method:** full read of `backend/src`, `backend/prisma`, `backend/tests`, `frontend/src`, plus live checks — backend tests run (`7 passed`), ESLint run on both halves, and the running Postgres on `127.0.0.1:5433` queried directly for triggers and behaviour.
**Supersedes:** `docs/ProjectPhase.md` (2026-12-04), which predates the shoot-items / social-media-tracker work described in `CHANGES.md`.

---

## 1. Verdict in one paragraph

The project is a **working full-stack application with a solid skeleton and a genuinely finished core loop**: log in → see SKUs and their 6 lifecycle steps → create a work order with line items → QA-approve or reject each item → watch it land on a cross-cutting tracker grid. The layering (routes → controller → service → repository → Prisma) is correct and consistent, the schema is well modelled, and the frontend is a clean React Query + MUI SPA. What is missing is almost entirely the **non-functional half of software engineering**: there is no authorization at the data level for articles, no pagination, no transactional integrity on multi-step writes, two competing step-sync mechanisms (one of which is a live bug), 7 tests for ~7,300 lines of code, and no deployment pipeline. In short: **a feature-rich prototype, pre-production in discipline.** Roughly **60–65% of the way to a shippable v1**, with the remaining 35% concentrated in correctness-under-concurrency, authorization and operability rather than in new screens.

| Area | State | Confidence |
|---|---|---|
| Domain model / schema | 🟢 Strong | High — read in full |
| Backend layering & structure | 🟢 Good, with drift | High |
| Backend correctness | 🔴 2 confirmed live bugs | High — reproduced against the DB |
| Authorization | 🟠 Half-built (work orders yes, articles no) | High |
| Frontend structure | 🟢 Good | High |
| Frontend correctness | 🔴 3 confirmed bugs | High |
| Tests | 🔴 7 tests, no domain coverage | High |
| Ops / deploy | 🔴 Essentially absent | High |

---

## 2. What the system is, from first principles

Strip away the frameworks and this app exists to answer one question for a footwear/retail team:

> *"For every SKU we sell, which of the six physical-and-digital milestones has it passed, who is doing the work, and has the output been checked?"*

Everything in the codebase is a consequence of that sentence:

1. **A SKU has a linear lifecycle** → `Article` with six boolean step flags, each paired with a timestamp (`step1SampleReceived` … `step6LiveOnShopify`). The flags are the *facts*; `overallStatus` is a *derivation* of them (`articles.service.js:deriveOverallStatus`). This is the right instinct — one source of truth, one computed view.
2. **Work is delegated to outside parties** → `Agency`, and every user may belong to one (`User.agencyId`). This is what makes the system multi-tenant and is the origin of every scoping rule in it.
3. **Delegated work needs a container** → `WorkOrder`, in two flavours (`social_media`, `web_shoot`).
4. **A container holds many concrete deliverables** → `SocialWorkOrderItem` (one per content type — Reel, Story, Post) and `ShootWorkOrderItem` (one per shoot type — web vs AI). This is the most important design decision in the project: **the line item, not the work order, is the unit of work and the unit of QA.** Size, colour, price, approval, rejection note and live link all live on the item.
5. **Deliverables must be checked before they count** → `qaStatus` on each item, with approver/rejecter identity and timestamps. Approving a shoot item is what flips the article's step 2 or 3 — *QA is meant to be the only legitimate way those two steps become true.*
6. **Managers need a cross-cutting view** → the social media tracker, which is a pure projection: it reads items and computes a status per cell, storing nothing.

Two architectural rules fall out of this, and are worth stating explicitly because most of the defects below are violations of them:

- **Derived state must never be stored twice.** `overallStatus` and the tracker's cell status obey this. The article step flags *almost* do — except that two mechanisms now write them (§4.1).
- **Who may see what flows from `User.agencyId`.** Work orders obey this. Articles do not (§4.3).

---

## 3. How it works today — structure and data flow

### 3.1 Backend structure

```
backend/
├─ prisma/
│  ├─ schema.prisma          7 models, 6 enums, snake_case @map, uuid PKs, timestamptz
│  ├─ migrations/            6 migrations
│  └─ seed.js                444 lines, idempotent, calls the real services (good)
└─ src/
   ├─ server.js              listen + SIGINT/SIGTERM graceful shutdown
   ├─ app.js                 pino-http → helmet → cors → json(100kb) → /api/v1
   │                         → static SPA + fallback → notFound → errorHandler
   ├─ config/                env.js (zod-validated, throws on boot), db.js (Prisma singleton), logger.js
   ├─ middlewares/           authenticate, authorize, validate, errorHandler, notFound
   ├─ utils/AppError.js
   └─ modules/<domain>/      × 9: auth, users, agencies, articles, content-types,
                             work-orders, social-items, shoot-items, social-media-tracker
                             each = routes + controller + service + repository + schema
```

**The module pattern is the backbone, and it is applied consistently.** Each layer has exactly one job:

| Layer | Job | Must not |
|---|---|---|
| `*.routes.js` | URL → middleware chain → handler | contain logic |
| `*.schema.js` | Zod shapes: what a valid request looks like | touch the DB |
| `*.controller.js` | HTTP in, HTTP out: parse, call service, choose status code | contain business rules |
| `*.service.js` | **All business rules**, invariants, authorization decisions | know about `req`/`res` |
| `*.repository.js` | Prisma queries and `select`/`include` shapes | contain `if` logic |

### 3.2 Backend request flow — a real trace

`PATCH /api/v1/work-orders/social-items/:itemId  { qaStatus: "rejected", qaNote: "wrong colour" }`

```
1  pino-http          assigns req.id, starts the timer
2  helmet             sets security headers
3  cors               checks Origin against env.corsOrigins
4  express.json       parses the body, rejects > 100 kb
5  /api/v1 router     → work-orders.routes.js
6  authenticate       Bearer → jwt.verify(JWT_SECRET) → prisma.user.findUnique
                      → rejects inactive/deleted → req.user = {id,email,name,role,agencyId}
7  authorize(...)     role gate ('admin','editor'); 403 if the role is not listed
8  controller         socialItemIdParamSchema.parse(req.params)
                      updateSocialItemSchema.parse(req.body)
                        ← also enforces "qaNote is required when rejecting"
9  service            findSocialItemById → exists? (404)
                      assertAgencyAccess(actor, item.workOrder.agencyId) → 403 if cross-agency
                      buildSocialQaFields('rejected', actor.id)
                        → { qaStatus, qaRejectedAt: now, qaRejectedById,
                            qaApprovedAt: null, qaApprovedById: null }
                      cross-field invariant: liveAt requires postLink
10 repository         prisma.socialWorkOrderItem.update({ where, data, include })
11 DB trigger         recompute_article_qa_done → recomputes articles.article_qa_done
12 controller         res.status(200).json({ item })
13 pino-http          logs "PATCH … 200 23ms"
```

Steps 8–9 are the heart of it: **the schema answers "is this request well-formed?", the service answers "is this request allowed, and does it keep the world consistent?"** That separation is correct here.

Error path: anything thrown with a `.statusCode` becomes `{ error: { code, message } }`; anything else falls through to `errorHandler`, which logs it and returns a masked `500 Something went wrong`. One envelope for every failure — a real strength.

### 3.3 Frontend structure

```
frontend/src/
├─ main.jsx          React root
├─ App.jsx           QueryClientProvider → ThemeProvider+CssBaseline → AuthProvider → BrowserRouter → Routes
├─ api/
│  ├─ client.js      the single fetch wrapper: base URL, Bearer header, 401 hook, error normalisation
│  └─ *.api.js       thin endpoint maps (auth, articles, agencies, workOrders, socialMediaTracker)
├─ context/AuthContext.jsx   token + actor in localStorage; isAdmin / isAgencyScoped / agencyId
├─ hooks/            useArticles, useWorkOrders, useAgencies, useSocialMediaTracker,
│                    useArticleDetail (dead) — React Query wrappers: queryKey + queryFn + invalidation
├─ components/       DataTable, FilterBar, PageLoader, ProtectedRoute, ArticleDetailDrawer
├─ layout/           SpaLayout = Navbar + Sidebar + <Outlet/> + Footer
├─ pages/            Login, Articles, WorkOrders (1407 lines), SocialMediaTracker, Agencies, ContentTypes
└─ theme/theme.js    MUI theme: cream/slate palette, Poppins body, Georgia headings, 12px radius
```

### 3.4 Frontend data flow — the one-way loop

There is **no Redux and no client-side store, and that is the right call**: the server is the single source of truth and React Query is the cache in front of it. The loop is:

```
                  ┌─────────────── user event (click / type) ──────────────┐
                  ▼                                                        │
  page component ──► hook (useMutation) ──► *.api.js ──► client.js ──► HTTP │
   (local useState                                          │              │
    only for form                                           ▼              │
    drafts & dialogs)                                   Express API        │
                  ▲                                         │              │
                  │                                         ▼              │
  re-render ◄── React Query cache ◄── invalidateQueries ◄── 2xx response ───┘
                       ▲
                       └── useQuery(queryKey, queryFn) on mount / on key change
```

Concretely, for the Articles page:

1. `ArticlesPage` holds only *UI* state: `search`, `filters`, `page`, dialog flags. Server data is never copied into `useState`.
2. `queryParams` is `useMemo`'d from search + filters, so it is a stable object.
3. `useArticles(queryParams)` → `queryKey: ['articles', params]`. **Changing a filter changes the key, and that is what triggers the refetch** — there is no manual "reload" call anywhere in the app. This is the central idea of the whole frontend.
4. `client.js` builds `?q=…&overallStatus=…`, drops empty values, attaches `Authorization: Bearer <token>` taken from `AuthContext`, and on `401` calls the registered `unauthorizedHandler` → `logout()` → `ProtectedRoute` redirects to `/login`. **Session expiry is handled globally, in one place.**
5. The response `{ articles: [...] }` is unwrapped by `extractArticles`, which tolerates three shapes.
6. `DataTable` renders it from a declarative `columns` array of `{ id, label, render }` — the table is dumb, the page owns the shape.
7. Creating an article calls `useCreateArticle().mutateAsync`, whose `onSuccess` runs `invalidateQueries(['articles'])`. The list refetches itself. **The component never pushes the new row into a local array** — which is why the UI and the DB cannot drift.

Auth flow: `LoginPage` → `POST /auth/login` → `{ accessToken, user }` → `setSession` writes both to `localStorage` and to state → `isAuthenticated` flips → `PublicOnlyLogin` redirects to `/articles` → every later request picks up the token through `configureApiClient`.

---

## 4. Weaknesses

Ordered by what will hurt first. **🔴 = confirmed defect**, verified by execution or by reading both sides of a contract.

### 4.1 🔴 Two competing step-sync mechanisms, and one of them breaks QA on social work orders

`CHANGES.md` §7 says work-order approval no longer drives article steps — that moved to per-item approval. **The old database trigger was never dropped.** It is live right now:

- `backend/prisma/migrations/20261202090429_init_sku_tracker_sdd/migration.sql:125-163` creates `fn_sync_article_steps_on_qa_approval()` and `trg_work_orders_qa_approval_sync`.
- Its body branches on `NEW.category = 'ai_web_shoot'::"WorkOrderCategory"` — but migration `20261208101518_merge_shoot_categories` **deleted that enum value**.

Verified against the running database, both inside rolled-back transactions:

```
social_media  : APPROVE FAILED -> ERROR: invalid input value for enum "WorkOrderCategory": "ai_web_shoot"
web_shoot     : APPROVE OK (rolled back)  -> trigger silently set step_2_web_shoot_received
```

Two separate consequences:

1. **`PATCH /work-orders/:id` with `qaStatus: 'approved'` on a `social_media` work order fails.** The `web_shoot` branch short-circuits before the bad literal, so only social orders reach it; the DB raises `22P02`, which no handler maps, so the client gets `500 Something went wrong`. There are 6 `social_media` work orders in the dev database.
2. **Approving a `web_shoot` work order still back-doors step 2**, bypassing the item-level QA flow that is now supposed to be the only path — and because the trigger writes the flag in SQL, `overallStatus` is **not** recomputed, so the article's status chip goes stale.

*Fix:* one migration that drops the trigger and the function (`shoot-items.service.js:syncArticleStepOnApproval` is now the intended owner). Ten lines, and the single highest-value change in the repo.

### 4.2 🔴 Schema drift: a trigger exists in the database that exists nowhere in the repo

`trg_recompute_article_qa_done` on `social_work_order_items` (function `recompute_article_qa_done`) is live in the dev DB and **is in no migration file and no source file** — `grep -rn recompute_article_qa_done backend/` returns nothing. It is what sets `articles.article_qa_done`, a column that five queries select and the UI displays.

This is the worst class of problem in a database project: **`prisma migrate deploy` on a fresh environment produces a different database than the one you develop against.** Staging or production would silently never set `article_qa_done`, and nobody would know until a user asked why the column is always false. Capture it in a migration today.

### 4.3 🔴 Articles have no agency scoping — a cross-tenant data leak

`articles.routes.js:16` allows `viewer`, and `articles.service.js` never receives an actor:

```js
export function getAllArticles(filters) {       // no actor parameter at all
  return listArticles(buildWhereClause(filters));
}
```

Work orders do this correctly (`isAgencyScopedUser` + `buildListWhere` + `assertAgencyAccess` in `work-orders.service.js`). **Articles do not.** A viewer belonging to Agency A can `GET /api/v1/articles` and read every SKU, vendor and lifecycle state in the system, and `GET /articles/:id` for any id at all. If agency users are real external vendors, this is a breach, not a bug.

*Fix:* thread `req.user` into the articles service and repository exactly as work-orders does. While you are there: cross-tenant denial currently answers `403`, which confirms the resource exists; `docs/ApiDesign.md` specifies `404` so a scoped user cannot probe for other tenants' ids.

### 4.4 🔴 The article drawer's "Linked Work Orders" table is always empty

`ArticleDetailDrawer.jsx:106` reads `article.workOrders`, but `articles.repository.js:33` selects only `_count: { workOrders: true }` — the relation itself is never returned. So the header renders *"Linked Work Orders (3)"* from the count while the table beneath it says there are none.

The hook that would have fixed this — `hooks/useArticleDetail.js`, which falls back to `workOrdersApi.list({ articleId })` when the relation is absent — exists and **is imported by nothing**. Dead code that almost solves a live bug.

### 4.5 🔴 QA actions on the tracker page don't refresh the tracker

`useUpdateSocialItem` (`hooks/useWorkOrders.js:119-128`) invalidates only `['work-orders']`. `SocialMediaTrackerPage` reads `['social-media-tracker']`. Approve, reject or mark-live from the tracker and **the grid keeps showing the old status** until a manual reload. One extra `invalidateQueries({ queryKey: ['social-media-tracker'] })` fixes it — and it is a symptom of a missing convention (see §5.2, cache-key ownership).

### 4.6 🔴 Multi-item work order creation is not atomic

`WorkOrdersPage.jsx:424-445` creates the work order and then loops, awaiting one POST per (article × type) pair:

```js
const createResult = await createMutation.mutateAsync({ ... });
for (const entry of entries) {
  await addSocialItemMutation.mutateAsync({ workOrderId, payload });
}
```

If item 3 of 5 fails validation you are left with a **work order holding a partial set of items and no rollback**, and the user sees one error with no indication of what was saved. The backend has no batch endpoint, so the frontend is trying to orchestrate a transaction over HTTP, which it cannot do.

Related model smell: the work order is created with `articleId: checkedArticleIds[0]` — the *first* checked article — even though its items may reference several. `WorkOrder.articleId` is therefore semantically meaningless for multi-article orders, and the `?articleId=` list filter silently misses orders where that article appears only in an item.

*Fix:* `POST /work-orders` that accepts `items[]` and writes the whole thing inside one `prisma.$transaction`. Then decide whether `WorkOrder.articleId` should exist at all.

### 4.7 🟠 The `validate` middleware was built and then abandoned

`middlewares/validate.js` is a good piece of code — it merges `params`/`query`/`body` errors into one message and exposes `req.validated`. It is used by **exactly one route**: `auth.routes.js:8`. Every other module re-implements validation inside the controller, in three different dialects:

| Module | Style | Error body |
|---|---|---|
| auth | `validate()` middleware | `{error:{code:'VALIDATION', message:'body.email: …'}}` |
| articles, users | `safeParse` + `error.flatten()` | `{error:{code:'VALIDATION_ERROR', message:'Invalid …', details:{…}}}` |
| work-orders, social-items, shoot-items, content-types | `.parse()` + a local `handleError` | `{error:{code:'VALIDATION_ERROR', details:[zod issues]}}` |
| agencies | `.parse()`, falls through to the global `errorHandler` | `{error:{code:'VALIDATION_ERROR', message:'<first issue only>'}}` |

**Four response shapes for one class of failure.** The frontend can only reliably read `error.message`, so every `details` payload is dead weight on the wire, and the agencies path loses all but the first problem.

### 4.8 🟠 Pervasive copy-paste instead of shared primitives

Verified duplicates:

- `createHttpError` — **5 copies** (`agencies:9`, `content-types:10`, `shoot-items:13`, `social-items:13`, `work-orders:41`), and the agencies one has a **different signature** (`(statusCode, message)` vs `(statusCode, code, message)`). `utils/AppError.js` already does this job; nothing under `modules/` uses it.
- `assertAgencyAccess` / `isAgencyScopedUser` — **4 copies** across work-orders, social-items, shoot-items and social-media-tracker. This is the system's central authorization rule, written out four times; change the rule and you must remember all four.
- Controller error mappers (`handleError` / `handleControllerError` / `sendDomainError`) — **5 copies**, each hand-mapping Prisma `P2002`/`P2025` with slightly different messages.
- `buildSocialQaFields` and `buildShootQaFields` — near-identical QA state machines in two files.
- `extractArticles` / `extractAgencies` / `extractList` — three copies of the same response unwrapper in the frontend hooks.

None of this is *broken*. All of it is where the next bug comes from.

### 4.9 🟠 No pagination anywhere

`grep -rn "take:\|skip:" backend/src` returns nothing. `listArticles`, `listWorkOrders` and the tracker return **every row** — and `listWorkOrders` does so with nested `include`s of all social items, shoot items, content types, agencies and users. `DataTable` then paginates client-side over the full array.

At 50 SKUs this is invisible. At the 5,000 in `docs/Implementation Plan.md` it is a multi-megabyte JSON payload on every page load. Reverse this decision *before* the data arrives, because it changes the API contract, every hook's `queryKey`, and `DataTable`'s props.

### 4.10 🟠 Authentication is adequate; the hardening around it is not

What is right: bcrypt at cost 10, a generic 401 for both wrong email and wrong password, inactive-account rejection, a 32-character minimum on `JWT_SECRET` enforced at boot, a DB lookup on every request so deactivating a user takes effect immediately, and `authorization`/`cookie` redacted in logs.

What is missing:

- **No rate limiting on login.** `express-rate-limit` is in `package.json` and `grep` finds zero uses. `/auth/login` is an unthrottled brute-force target.
- **Token in `localStorage`**, 12-hour life, no refresh token, no revocation list, no client-side expiry check — an expired token shows the full app shell until the first API call fails. `localStorage` is readable by any XSS; an `httpOnly` cookie plus a short-lived access token is the standard answer.
- **No `GET /auth/me`.** `frontend/src/api/auth.api.js:6` already calls it; the endpoint does not exist. The session is rebuilt from `localStorage` with **no server-side verification on reload**, so the role the UI trusts is a value the browser owns and can be altered locally. The API still enforces the real role on every request, so this is a trust/UX problem rather than privilege escalation — but it is exactly why role decisions belong in server-sent capability flags, not in browser storage.
- **`docker-compose.yml` hardcodes the database credentials in the committed file** rather than reading them from the environment, and it publishes port **5434** while `.env` and `.env.example` both use **5433** — so the committed compose file cannot serve the committed config. Move the credentials to env interpolation and rotate the current dev password.
- **`frontend/.env` is tracked in git**, and `frontend/.gitignore` does not list `.env`. Its content is harmless today; the pattern is not.

### 4.11 🟠 Role checks live in the UI, inconsistently or not at all

| Page | Gating |
|---|---|
| Agencies | `isAdmin` ✅ |
| Content Types | `isAdmin` ✅ |
| Work Orders | `isAgencyScoped` only — no `isAdmin` |
| **Articles** | **none** — a viewer sees "New Article" and clickable step buttons |
| **Social Media Tracker** | **none** — a viewer sees Approve / Reject / Mark Live |

A viewer can click those controls and get a 403 with a raw error message. The API is safe; the experience is not. The fix is not more `isAdmin` checks sprinkled through components — it is a `can.*` capability object returned by `GET /auth/me` and read in one place.

### 4.12 🟠 Testing is effectively absent

7 tests, 2 files, ~73 lines — all passing. They cover the health endpoint, the 404 envelope, malformed JSON and the `validate` middleware. **Zero tests** for:

- `deriveOverallStatus` — the system's most-called pure function, and trivially testable
- the QA state machines (`buildSocialQaFields`, `buildShootQaFields`)
- every eligibility gate (step 6 for social, step 1 for shoot)
- agency scoping — the security boundary
- the database triggers, which is precisely why §4.1 shipped
- the entire frontend; there is no test runner in `frontend/package.json` at all

`vitest.config.js` points `DATABASE_URL` at a fake database so tests can never touch a real one — a good instinct that also means **no integration test can exist** until a real throwaway test database and a reset-and-reseed step are added.

### 4.13 🟠 Deployment is manual, and the deployed artifact is stale

`app.js` serves `../../frontend/dist` with an SPA fallback, so one Node process can serve the whole app — a good, simple choice. But:

- `frontend/dist/assets/index-CuBjtFHf.js` is dated **Dec 5**; the source changed **Dec 8**. **The bundle currently being served predates the Social Media Tracker and Content Types pages entirely.** Anyone running `npm start` today sees last week's app.
- `dist` is gitignored and no script builds it — the deploy step is "remember to run `npm run build` in the other folder."
- No `Dockerfile`, no CI, no process-manager config, and no `prisma:seed` / `prisma:migrate` scripts in `package.json`.
- One 651 KB JS chunk: no code splitting, no `React.lazy` on any route.

### 4.14 🟡 Smaller things, one line each

- `WorkOrdersPage.jsx` is **1,407 lines** with ~15 `useState` hooks and 4 dialogs — a third of the whole frontend in one file. Split into `WorkOrderList`, `CreateWorkOrderDialog`, `ManageItemsDialog`.
- Frontend ESLint: **2 errors** — `setState` inside an effect (`ArticleDetailDrawer.jsx:109`) and a non-component export breaking fast refresh (`AuthContext.jsx:71`).
- Backend ESLint: 14 `no-console` warnings, all in `seed.js` (fine there — add an override).
- **No error boundary and no toast/snackbar system.** Errors render as an inline `<Alert>` wherever someone remembered one; a render-time crash white-screens the app.
- `refetchOnWindowFocus: false` and no polling: an approval made by a colleague never appears without a manual reload.
- `price` is `Float` in Prisma → `DOUBLE PRECISION` in Postgres. **Money must not be a float**; use `Decimal @db.Decimal(10,2)` or integer minor units.
- `OverallStatus.delayed` exists in the enum and is never set by any code path.
- `ShootWorkOrderItem.qaStatus` is typed `SocialQaStatus` — a copy-paste; it wants its own enum or a shared `QaDecision`.
- Status colours, page-heading styles and chip metadata are re-declared inline on all five pages; `STATUS_META` (tracker) and `QA_COLOR` (work orders) are two versions of one table.
- BOM characters (`﻿`) at the start of `backend/.env` and several `src` files.
- `frontend/index.html` still says `<title>frontend</title>`.
- `docs/ProjectPhase.md` and `docs/compareSSDandProject.md` describe a system that no longer exists — they still discuss `ai_web_shoot` work orders and a 41-line seed. Stale docs are worse than no docs.

---

## 5. Advice

### 5.1 Backend

**These four first — they are correctness and security, not polish:**

1. **Drop the dead trigger.** New migration: `DROP TRIGGER IF EXISTS trg_work_orders_qa_approval_sync ON work_orders; DROP FUNCTION IF EXISTS fn_sync_article_steps_on_qa_approval();` This un-breaks social QA approval and removes the second writer of step 2.
2. **Capture `recompute_article_qa_done` in a migration**, then prove it: run `prisma migrate reset` on a scratch database and diff `pg_trigger`. Adopt the rule *no SQL reaches a database except through a migration file.*
3. **Scope articles by agency.** Thread `actor` from `req.user` through controller → service → repository, mirroring `work-orders.service.js:buildListWhere`. Switch cross-tenant denials from 403 to 404.
4. **Rate-limit `/auth/login`.** The dependency is already installed; five lines in `auth.routes.js`.

**Then consolidate — one concept, one implementation:**

5. **Delete the five `createHttpError` copies** and use `AppError` from `utils/`. Add `AppError.notFound()`, `.conflict()`, `.forbidden()` helpers.
6. **Extract `src/policies/agencyScope.js`** holding `isAgencyScoped(actor)`, `assertAgencyAccess(actor, agencyId)` and `scopeWhere(actor, where)`. Four copies become one. This is your security boundary — it deserves its own file and its own test file.
7. **Move Prisma error mapping into `errorHandler`.** `P2002 → 409`, `P2025 → 404`, `P2003 → 400` belong in one middleware, not in five controllers. Then delete every local `handleError`.
8. **Put `validate()` back on every route** and remove controller-level parsing: one validation style, one error shape. Add `.strict()` to request schemas so unknown fields are rejected rather than silently dropped.
9. **Add `GET /auth/me`** returning `{ user, can: { createArticle, decideQa, manageAgencies, manageContentTypes } }`. The server owns permissions; the UI renders them. This one endpoint kills §4.11 and the browser-owned-role problem.
10. **Add batch work-order creation** taking `items[]`, wrapped in `prisma.$transaction`, all-or-nothing.
11. **Paginate.** `?page&pageSize` (capped at 100), returning `{ data, meta: { page, pageSize, total } }`. Do articles, work orders and the tracker together so the envelope stays uniform.
12. **Guard QA transitions with a row lock.** `updateWorkOrderById` and the item updates read-then-write with no `SELECT … FOR UPDATE` and no check on the current status, so two concurrent approvals both succeed and both write audit rows. Wrap read + write in a transaction and assert the expected prior state.
13. **Centralise the step rules** in `src/rules/steps.js`: order, labels, `manual` vs `qa_auto`, prerequisites, `deriveOverallStatus`. Today that knowledge sits in `articles.service.js`, in `shoot-items.service.js`, and in two frontend files. Then expose it as `GET /meta/steps` so the UI stops hardcoding it.
14. **`PATCH /articles/:id` must reject steps 2 and 3.** They are QA-owned. Right now any editor can set them by hand and bypass the entire QA system — the UI merely declines to show the button.

### 5.2 Frontend

1. **Fix the three confirmed bugs** (§4.4, §4.5, §4.6) — each is a few lines.
2. **Establish cache-key ownership.** Write down, in one place, which `queryKey`s each mutation must invalidate — e.g. *social item write → `['work-orders']`, `['social-media-tracker']`, `['articles']`*. §4.5 happened because that list lived in a developer's head. A `src/api/queryKeys.js` exporting key factories means no key string is ever typed twice.
3. **Split `WorkOrdersPage.jsx`.** Target: no component over ~250 lines. Pull each dialog into its own file; lift create-form state into a `useWorkOrderDraft` hook. This is the file where the next bug will hide.
4. **Build the four missing shared primitives** before writing another screen: `StatusChip` (keyed on field *and* value, replacing `STATUS_META`/`QA_COLOR`), `PageHeader` (the serif-uppercase block copy-pasted five times), `ConfirmDialog`, and `StepCell` with its four states (`done` / `available` / `locked` / `automatic`) plus tooltips.
5. **Drive permissions off `can.*` from `/auth/me`**, never off `actor.role` read from `localStorage`. Then gate Articles and the Tracker properly.
6. **Add an error boundary and a snackbar provider**, so every mutation failure surfaces the same way, in one place.
7. **Add `React.lazy` per route** and split the 651 KB bundle.
8. **Add Vitest + React Testing Library.** Start with `client.js` (token attach, 401 logout, error normalisation) and the hooks' invalidation behaviour — the two places where a frontend bug becomes invisible.
9. **Delete `hooks/useArticleDetail.js`**, or use it to fix §4.4. Either is fine; leaving it is not.
10. **Collapse the three `extract*` functions into one `unwrap(data, key)`** — and once the API envelope is settled, drop the three-shape tolerance entirely. Defensive unwrapping hides contract drift instead of surfacing it.

### 5.3 Process

- **Wire up CI today**: `npm ci && npm run lint && npm test` on both halves, plus `prisma migrate deploy` against a throwaway Postgres. That alone would have caught §4.1, §4.2 and both lint errors.
- **Add a `Dockerfile` and a compose app service** that runs `npm run build` in `frontend` and then starts the API, so the stale-`dist` failure mode becomes impossible.
- **Retire or rewrite `docs/ProjectPhase.md` and `docs/compareSSDandProject.md`.** Let this file and `CHANGES.md` be the live pair.

---

## 6. Software fundamentals — the universal checklist

These are the concerns that recur in essentially every serious application, whatever the domain or the stack. Scored for *this* project.

### 6.1 Covered well 🟢

| Fundamental | How it shows up here |
|---|---|
| **Layered architecture / separation of concerns** | routes → controller → service → repository, applied consistently across 9 modules |
| **Single source of truth for configuration** | `config/env.js` zod-validates every variable and **throws at boot** — fail fast, never run half-configured |
| **Input validation at the boundary** | Zod schemas on every endpoint; nothing untrusted reaches a service unparsed |
| **Uniform error envelope** | `{ error: { code, message } }` everywhere, 500s masked, real cause logged server-side |
| **Structured logging with correlation** | pino + pino-http, per-request id, health noise suppressed, auth headers redacted |
| **Stateless auth** | JWT with role claims; no server session store, so the API scales horizontally |
| **Password hygiene** | bcrypt, hash never in any `select`, identical failure message for both failure modes |
| **Schema migrations** | 6 ordered, reviewable Prisma migrations plus a lock file |
| **Referential integrity by design** | FK actions chosen deliberately: `Cascade` on article, `Restrict` on agency, `SetNull` on users |
| **Derived vs stored state** | `overallStatus` and the tracker's cell status are computed, not duplicated |
| **Audit trail** | `createdBy` / `updatedBy` / `qaApprovedBy` / `qaRejectedBy` with timestamps on the entities that matter |
| **Idempotent seeding** | `seed.js` checks before creating and calls the real services, so seeded data obeys real rules |
| **Server state as cache, not store** | React Query; zero duplicated server data in component state |
| **Global session handling** | one 401 interceptor → logout → redirect, defined once |
| **Declarative, reusable UI** | `DataTable` / `FilterBar` driven by config objects; one MUI theme |
| **Graceful shutdown** | SIGINT/SIGTERM → close server → `prisma.$disconnect()` |
| **Secrets out of the repo** | `.env` gitignored with a committed `.env.example` (two slips — §4.10) |

### 6.2 Present but incomplete 🟠

| Fundamental | Gap |
|---|---|
| **Authorization** | Role gate ✅ and work-order tenancy ✅, but **articles unscoped** (§4.3), and UI permissions derived from `localStorage` |
| **Transactional integrity** | `$transaction` used in exactly one place; multi-item creation, and item-approval-plus-step-update, are not atomic |
| **Concurrency control** | No row locks, no optimistic versioning, no prior-state guard on QA transitions |
| **Validation consistency** | Four validation styles and four error shapes for one concern |
| **DRY / shared abstractions** | 5 error factories, 4 scope checks, 5 Prisma mappers, 2 QA state machines |
| **Security headers / CORS** | helmet + explicit origin allowlist ✅; no login throttling, no HTTPS/HSTS story |
| **Documentation** | Extensive `docs/` ✅, but the two status documents describe a system that no longer exists |

### 6.3 Missing or near-zero 🔴

| Fundamental | Why it matters here | Cost to add |
|---|---|---|
| **Automated tests of business rules** | 7 tests, none covering eligibility gates, QA state machines, scoping or triggers. The direct cause of §4.1 | 2–3 days for meaningful coverage |
| **Pagination / bounded responses** | Every list endpoint returns the whole table with nested includes (§4.9) | 1 day — but it changes the API contract, so do it early |
| **CI/CD** | No pipeline; lint errors and a broken trigger are on `main` right now | Half a day |
| **Reproducible environments** | The DB holds objects no migration creates (§4.2); compose port ≠ `.env` port; `dist` is a hand-built artifact that is three days stale | 1 day |
| **Rate limiting / abuse protection** | Dependency installed, never wired | 1 hour |
| **Observability beyond logs** | No metrics, no error tracking (Sentry et al.), no alerting; `/health` exists and nothing consumes it | 1 day |
| **Backup & recovery** | No dump schedule, no restore drill, no retention policy — for the only copy of the data | 1 day |
| **Frontend resilience** | No error boundary, no toast system, no retry/offline story | Half a day |
| **API contract documentation** | `docs/ApiDesign.md` is prose and already drifts from the code (`/auth/me`). No OpenAPI, no generated client, no contract tests | 1–2 days |
| **Money correctness** | `price` is a float (§4.14) | 1 hour plus a migration |
| **Accessibility** | No audit; MUI gives a decent baseline, but the custom tables and chips are unchecked | Ongoing |
| **Soft delete / data retention** | Agencies deactivate ✅, but articles and work orders hard-delete with `Cascade` — approving and then deleting destroys the audit trail | Half a day |

---

## 7. Recommended order of work

**Week 1 — stop the bleeding**
1. Drop the dead trigger (§4.1) · 2. Capture the orphan trigger in a migration (§4.2) · 3. Scope articles (§4.3) · 4. Rate-limit login · 5. Fix the two lint errors and the three frontend bugs (§4.4–4.6) · 6. Rebuild `dist` and fix the compose port · 7. Stand up CI running lint + tests + `migrate deploy`.

**Week 2 — one concept, one implementation**
8. `AppError` everywhere, Prisma mapping in `errorHandler`, `validate()` on every route · 9. `policies/agencyScope.js` with tests · 10. `rules/steps.js` with tests, and block steps 2–3 in the article PATCH · 11. `GET /auth/me` with `can.*`, consumed by the sidebar and all five pages.

**Week 3 — scale and shape**
12. Pagination end to end · 13. Batch work-order creation in a transaction · 14. Row locks on QA transitions · 15. Split `WorkOrdersPage` and build the four shared UI primitives.

**Week 4 — make it operable**
16. A test suite against a real throwaway Postgres, including the trigger cases · 17. Dockerfile with the build inside the image · 18. Error tracking, backups, a restore drill · 19. An OpenAPI spec generated from the Zod schemas.

---

## 8. The honest summary

The instincts in this codebase are good. Someone understood that business rules belong in a service, that derived state should be computed rather than stored, that the frontend should cache the server rather than mirror it, and that configuration should fail loudly at boot. Those are the hard things, and they are right here.

What is missing is the **feedback machinery that keeps a system honest as it grows**: tests that would have caught a trigger referencing a deleted enum value, a migration discipline that would have kept the database and the repo in step, a CI run that would have blocked two lint errors, and a build step that would have stopped a three-day-old bundle from being the thing users actually see. Nearly every defect in §4 is a symptom of one root cause — the code is reviewed by reading it, and reading does not scale.

Fix the two triggers and the article scoping this week. Then spend a week buying feedback: CI, a real test database, and the first twenty tests over `deriveOverallStatus`, the QA state machines and the agency scope. After that, the rest of this list is ordinary engineering.
