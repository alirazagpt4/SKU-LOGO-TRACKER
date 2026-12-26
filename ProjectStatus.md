# SKU Logo Tracker — Project Status

**Date:** 2026-12-26 (revision 3; revision 2 on 2026-12-22, first written 2026-12-09)
**Method, this revision:** **full read of both halves** — every file in `backend/src` (10 modules × 5 layers), `backend/prisma` (schema + all 6 migration SQL files + `seed.js`), `backend/tests`, and every file in `frontend/src` (7 pages, 7 hooks, 6 api modules, 7 components, 4 layout files, context, theme). Plus live checks: backend tests run (`7 passed`), backend ESLint run (`0 errors`), frontend ESLint run (`7 errors`), **frontend production build run (succeeded)**, and `git log` / `git diff` reviewed across the 40 commits since revision 2.
**Not verified this revision:** the dev Postgres was **not connected to**. Every database-level claim (§4.1 and §4.2 — the two triggers) is carried over from the 2026-12-09 check, unchanged, and should be read as *a claim from an earlier check*, not a fresh observation. Nothing committed since then touches either one.
**Note on one measurement:** `frontend/dist` was **rebuilt during this review** in order to confirm the frontend compiles. The "stale bundle" finding of revision 2 (§4.13) therefore reads as resolved below, but it was resolved by the reviewer, not by a deploy step — the underlying gap (nothing in the repo builds `dist`) is untouched.
**Supersedes:** `docs/ProjectPhase.md` (2026-12-04).
**Companion:** `BACKEND-FLOW.md` — the same backend as a walkthrough rather than an assessment. It was last updated 2026-12-22 and **does not yet describe the work-order rollup, item cancellation or the agency-aware eligibility filter** added since.

---

## 0. What changed since 2026-12-22

Four days, **40 commits**, every one of them messaged `changes in work order module` or `changes in schema.js work-order-module`. **+6,661 / −2,542 lines across 26 files** — of which **+802 / −233 across 13 backend files** and **+3,213 / −2,245 across 9 frontend files**. This was a single sustained push on one subsystem, and it is the largest change the project has had.

**(a) Work orders gained a rollup, a cancel state, and a real lock model.**

| Added | What it is |
|---|---|
| `QaStatus.cancelled`, `SocialQaStatus.cancelled` | A fourth QA state. Cancelling an item takes it out of the totals, out of the status roll-up, and **releases the lock** so the article/type pair can be re-ordered |
| `WorkOrder.status`, `WorkOrder.totalAmount` | Two new **stored derived** columns on the work order |
| `syncWorkOrderSummary()` (`work-orders.repository.js`) | The function that writes them: sums active item prices into `totalAmount`, folds item QA states into `pending` / `delayed` / `done`. Called after every item create, update and delete, inside the same transaction |
| `getLatestItemByType()` | Latest-wins history resolution — cancelled items are kept in history so the *most recent* item for a type decides locked vs. unlocked |
| Agency-aware eligibility | `GET /work-orders/social/eligible-articles` and `/webshoot/eligible-articles` now take `?agencyId` and hide articles the agency has no enabled, priced rate for |
| Tracker `completedAt` | `social-media-tracker.service.js` now computes a per-row completion timestamp with a floor at the work order's `createdAt` |

The lock model is the strongest piece of design in this batch. "A content type is locked for an article if its *latest* item is not cancelled" is a single rule, implemented once per item kind, enforced in three places (create, add-item, update-item) and each time inside a transaction. That is how this kind of invariant should be written.

**(b) The Work Orders page was rewritten.**

`WorkOrdersPage.jsx` went from 1,407 → **2,180 lines** (+3,206 / −2,245 — effectively a replacement). It is now three screens in one file: a list, a full-page create flow with a per-article × per-type selection grid, and a full-page detail view with inline item editing, approve / reject / send-back / cancel / mark-live, and an expandable per-item history.

**(c) No migration was added. Again.**

The last migration is still `20261208112859`, dated **18 days ago**. The un-migrated surface grew from two tables + four columns to **two tables + six columns + two enum values**, and — this is the new part — **the newly un-migrated objects are on hot write paths**:

| Un-migrated since | Object | What breaks on a correctly-migrated database |
|---|---|---|
| Dec 18 | table `agency_shoot_rates` | every price resolution, agency create/update, both eligibility endpoints |
| Dec 18 | table `agency_content_rates` | same |
| Dec 18 | `agencies.poc_name`, `poc_phone` | every agency read |
| Dec 22 | `users.username` (NOT NULL UNIQUE) | login |
| Dec 22 | `users.email` → nullable | — |
| **Dec 25** | **`QaStatus.cancelled`, `SocialQaStatus.cancelled`** | **every Cancel click — the UI has the button** |
| **Dec 25** | **`work_orders.status`, `work_orders.total_amount`** | **`syncWorkOrderSummary`, i.e. every item create, update and delete** |

Revision 2 said the repository could not produce a working database. Revision 3 says the same thing more sharply: **the un-migrated columns are no longer at the edges, they are in the middle of the write path.** A fresh `prisma migrate deploy` now yields a database on which you cannot log in, cannot create a user, cannot read an agency, cannot add a line item and cannot cancel one.

**Re-measurements:**

| Measure | 2026-12-09 | 2026-12-22 | 2026-12-26 |
|---|---|---|---|
| Prisma models | 7 | 9 | 9 |
| Migrations | 6 | 6 | **6 — none added in 18 days, across 3 schema changes** |
| Un-migrated schema objects | 1 trigger (DB-side) | 2 tables + 4 cols | **2 tables + 6 cols + 2 enum values** |
| Backend tests | 7 passed | 7 passed | **7 passed** — none added for cancel, rollup or locks |
| Backend ESLint | 14 warn | 1 err + 14 warn | **0 err + 14 warn** ✅ fixed |
| Frontend ESLint | not run | 2 err | **7 err** |
| Frontend build | not run | not run | **✅ succeeds** — 790.94 kB (234.34 kB gzip), one chunk |
| `WorkOrdersPage.jsx` | — | 1,407 lines | **2,180 lines** |
| Backend LOC (`src/`) | — | — | 4,538 |
| Frontend LOC (`src/`) | — | — | 8,997 |
| `take:` / `skip:` in backend | 0 | 0 | **0** |
| `express-rate-limit` uses | 0 | 0 | **0** |
| `createHttpError` copies | 5 | 5 | **5** |

**Three findings from revision 2 are now fixed** — §4.4 (empty Linked Work Orders table), §4.5 (tracker not refreshing after QA), and the backend lint error. Details in §4.

---

## 1. Verdict in one paragraph

The project is a **working full-stack application with a solid skeleton and a now-genuinely-complete core loop**: log in → see SKUs and their 6 lifecycle steps → pick an agency → see only the articles that agency can still be given work for → build a work order from a grid of article × deliverable, priced from the agency's rate card → QA-approve, reject, send back or cancel each line → watch totals and status roll up → watch it land on a cross-cutting tracker grid. The layering (routes → controller → service → repository → Prisma) is correct and consistent across 10 modules, the schema is well modelled, the December work on pricing and then on locking/cancellation is real domain capability, and the frontend is a clean React Query + MUI SPA with no client-side store. What is missing remains almost entirely the **non-functional half of software engineering**: no migrations for 18 days, no authorization at the data level for articles, no pagination, no transactional integrity on multi-item creation, 7 tests for ~13,500 lines, and no deployment pipeline.

**Revision 3's shape is the same as revision 2's, one notch more extreme.** The feature surface grew a lot in four days and is good work; the engineering discipline did not move. Two frontend bugs got fixed and three new ones appeared, all of the same kind (a destructured property that does not exist, a prop that is ignored, a flag that is silently dropped) — the kind a type checker or a test would have caught instantly and reading will not. Net: still roughly **60–65% of the way to a shippable v1**, with the gap now almost entirely in reproducibility and verification rather than in features.

| Area | State | Confidence |
|---|---|---|
| Domain model / schema | 🟢 Strong — 9 models; locking and cancellation well modelled | High — read in full |
| **Migrations / reproducibility** | **🔴 Worse. 18 days un-migrated, and the gaps are now on hot write paths** | **High — repo-only check** |
| Backend layering & structure | 🟢 Good, with known duplication | High — read in full |
| Backend correctness | 🔴 2 carried-over DB bugs + user creation broken + derived state now stored | High for repo findings; carried over for §4.1–4.2 |
| Authorization | 🟠 Half-built — work orders and items yes, articles no | High |
| Frontend structure | 🟠 Good shape, but one 2,180-line page and 4 dead modules | High — read in full |
| Frontend correctness | 🔴 2 fixed, 3 new (all silent-failure class) | **High — frontend read in full this revision** |
| Build | 🟢 Compiles clean; one 791 kB chunk | High — run |
| Tests | 🔴 7 tests, 0 domain coverage, 0 frontend tests | High — run |
| Ops / deploy | 🔴 Essentially absent | High |

---

## 2. What the system is, from first principles

Strip away the frameworks and this app exists to answer one question for a footwear/retail team:

> *"For every SKU we sell, which of the six physical-and-digital milestones has it passed, who is doing the work, what are we paying for it, and has the output been checked?"*

Everything in the codebase is a consequence of that sentence:

1. **A SKU has a linear lifecycle** → `Article` with six boolean step flags, each paired with a timestamp (`step1SampleReceived` … `step6LiveOnShopify`). The flags are the *facts*; `overallStatus` is a *derivation* of them (`articles.service.js:deriveOverallStatus`). One source of truth, one computed view.
2. **Work is delegated to outside parties** → `Agency`, and every user may belong to one (`User.agencyId`). This is what makes the system multi-tenant and is the origin of every scoping rule in it.
3. **Delegated work needs a container** → `WorkOrder`, in two flavours (`social_media`, `web_shoot`).
4. **A container holds many concrete deliverables** → `SocialWorkOrderItem` (one per content type — Reel, Story, Post) and `ShootWorkOrderItem` (one per shoot type — web vs AI). The most important design decision in the project: **the line item, not the work order, is the unit of work and the unit of QA.** Size, colour, price, approval, rejection note and live link all live on the item.
5. **Deliverables must be checked before they count** → `qaStatus` per item, with approver/rejecter identity and timestamps. Approving a *shoot* item is what flips the article's step 2 or 3 — QA is meant to be the only legitimate way those two steps become true.
6. **Delegated work has to be paid for** → `AgencyShootRate` and `AgencyContentRate`: per-agency, per-deliverable `enabled` + `price`. The two flags are distinct on purpose — `enabled: false` means "this agency does not do this work"; `enabled: true, price: null` means "it does, but the rate is not settled". `resolveItemPrice` has one precedence: **rate card wins; `strictRates` turns a missing rate into a refusal; otherwise a manual price; otherwise null.**
7. **The same work must not be ordered twice** *(new, Dec 25)* → an (article, deliverable) pair is **locked** while a non-cancelled item exists for it, anywhere in the system, across all agencies. Cancelling releases the lock. Because cancelled rows are kept, the rule is "the *latest* item for this pair decides", which is what `getLatestItemByType` implements.
8. **Managers need a cross-cutting view** → the social media tracker, a pure projection: it reads items and computes a status per cell, storing nothing.

Three architectural rules fall out of this. Most of the defects in §4 are violations of one of them:

- **Derived state must never be stored twice.** `overallStatus` and the tracker's cells obey this. The article step flags *almost* do — except two mechanisms write them (§4.1). And as of Dec 25, `WorkOrder.status` / `WorkOrder.totalAmount` **break this rule outright** (§4.15): they are pure functions of the items, now persisted in a column that something has to remember to refresh.
- **Who may see what flows from `User.agencyId`.** Work orders and items obey this. Articles do not (§4.3).
- **The schema is the contract, and a migration is how the contract is published.** Broken for 18 days and getting worse (§4.0).

---

## 3. How it works today — structure and data flow

### 3.1 Backend structure

```
backend/                                               4,538 LOC in src/
├─ prisma/
│  ├─ schema.prisma          9 models, 6 enums, snake_case @map, uuid PKs, timestamptz
│  ├─ migrations/            6 migrations — LAST ONE IS 2026-12-08; the schema has
│  │                         moved three times since and none of it is captured (§4.0)
│  └─ seed.js                444 lines, idempotent, calls the real services (good design)
│                            — but email-keyed, so it no longer runs (§4.0)
└─ src/
   ├─ server.js              listen + SIGINT/SIGTERM graceful shutdown
   ├─ app.js                 pino-http → helmet → cors → json(100kb) → /api/v1
   │                         → static ../../frontend/dist + SPA fallback → notFound → errorHandler
   ├─ config/                env.js (zod-validated, throws on boot), db.js (Prisma singleton), logger.js
   ├─ middlewares/           authenticate, authorize, validate, errorHandler, notFound
   ├─ utils/AppError.js      (used by notFound and validate only — see §4.8)
   └─ modules/<domain>/      × 10: health, auth, users, agencies, articles, content-types,
                             work-orders, social-items, shoot-items, social-media-tracker
                             each = routes + controller + service + repository + schema
                             (social-items and shoot-items have no routes.js — they mount
                              under work-orders.routes.js, which is correct: items are
                              children of a work order)
                             work-orders also holds work-orders-pricing.js, the only
                             shared non-layer module in the backend
```

**The module pattern is the backbone, and it is applied consistently.** Each layer has exactly one job:

| Layer | Job | Must not |
|---|---|---|
| `*.routes.js` | URL → middleware chain → handler | contain logic |
| `*.schema.js` | Zod shapes: what a valid request looks like | touch the DB |
| `*.controller.js` | HTTP in, HTTP out: parse, call service, choose status code | contain business rules |
| `*.service.js` | **All business rules**, invariants, authorization decisions | know about `req`/`res` |
| `*.repository.js` | Prisma queries and `select`/`include` shapes | contain `if` logic |

#### Route map, as of this revision

| Method & path | Roles | Notes |
|---|---|---|
| `GET /health`, `/health/ready` | public | readiness pings the DB |
| `POST /auth/login` | public | **the only route using the `validate()` middleware** |
| `GET/POST /users`, `PATCH /users/:id/status` | admin | **create is broken — §4.0** |
| `GET /articles`, `GET /articles/:id` | admin, editor, viewer | **unscoped — §4.3** |
| `POST /articles`, `PATCH /articles/:id` | admin, editor | PATCH can set steps 2–3 by hand, bypassing QA |
| `DELETE /articles/:id` | admin | hard delete, cascades to items |
| `GET /agencies`, `/agencies/:id` | admin, editor, viewer | includes the full rate card |
| `POST/PATCH/DELETE /agencies` | admin | DELETE is a soft deactivate |
| `GET /content-types` | admin, editor, viewer | `?includeInactive` honoured for admins only |
| `POST/PATCH /content-types` | admin | no delete — deactivate instead |
| `GET /work-orders/social/eligible-articles` | all | `?q`, `?agencyId` |
| `GET /work-orders/webshoot/eligible-articles` | all | `?q`, `?agencyId` |
| `GET/POST /work-orders`, `GET/PATCH /work-orders/:id` | all / admin+editor | list filters: agencyId, category, qaStatus, articleId, q |
| `DELETE /work-orders/:id` | admin | hard delete, cascades to items |
| `GET/POST /work-orders/:id/social-items` | all / admin+editor | |
| `PATCH/DELETE /work-orders/social-items/:itemId` | admin, editor | |
| `GET/POST /work-orders/:id/shoot-items` | all / admin+editor | |
| `PATCH/DELETE /work-orders/shoot-items/:itemId` | admin, editor | |
| `GET /social-media-tracker` | all | pure projection, agency-scoped |

Route ordering in `work-orders.routes.js` is correct and deliberate: the literal `social-items/:itemId` and `eligible-articles` paths are registered **before** `/:id`, so they are not swallowed by the parameterised route. Easy to break on the next edit; worth a comment.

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
10 $transaction       (a) if next status ≠ cancelled: findActiveSocialItemLock(
                          articleId, contentTypeId, excludeSelf) → 409 ITEM_LOCKED
                      (b) updateSocialItem
                      (c) syncWorkOrderSummary(workOrderId)   ← NEW, Dec 25
                          recomputes totalAmount + status from the sibling items
                          and writes them back onto the work_orders row
11 DB trigger         recompute_article_qa_done → recomputes articles.article_qa_done
                      (observed 2026-12-09; in no migration — §4.2)
12 controller         res.status(200).json({ item })
13 pino-http          logs "PATCH … 200 23ms"
```

Steps 8–10 are the heart of it: **the schema answers "is this request well-formed?", the service answers "is this allowed, and does it keep the world consistent?", and the transaction makes the lock check and the write indivisible.** Step 10 is genuinely good work — the lock re-check *inside* the transaction, with self excluded, is the correct pattern and it is applied identically in both item modules.

Error path: anything thrown with a `.statusCode` becomes `{ error: { code, message } }`; anything else falls through to `errorHandler`, which logs it and returns a masked `500 Something went wrong`. One envelope for every failure — a real strength.

### 3.3 Frontend structure

```
frontend/src/                                          8,997 LOC
├─ main.jsx          React root (StrictMode)
├─ App.jsx           QueryClientProvider → ThemeProvider+CssBaseline → AuthProvider
│                    → BrowserRouter → Routes (retry: 1, refetchOnWindowFocus: false)
├─ api/
│  ├─ client.js      the single fetch wrapper: base URL, Bearer header, 401 hook,
│  │                 error normalisation into { message, statusCode, code, payload }
│  └─ *.api.js       thin endpoint maps: auth, articles, agencies, users,
│                    workOrders (also owns content-types + both item kinds), socialMediaTracker
├─ context/AuthContext.jsx   token + `actor` in localStorage; isAdmin / isAgencyScoped / agencyId
├─ hooks/            useArticles, useWorkOrders (298 lines, 14 hooks), useAgencies,
│                    useUsers, useSocialMediaTracker, useArticleDetail (DEAD)
├─ components/       ArticleDetailDrawer, PageHeaderBanner, ProtectedRoute, StatusToggle,
│                    DataTable (DEAD), FilterBar (DEAD), PageLoader (DEAD — only DataTable uses it)
├─ layout/           SpaLayout = Navbar + Sidebar + <Outlet/> + Footer
├─ pages/            Login (193) · Articles (960) · SocialMediaTracker (951)
│                    · WorkOrders (2,180) · MasterData (98) → tabs into
│                      Agencies (1,241) · ContentTypes (503) · Users (704)
└─ theme/theme.js    MUI theme: cream/slate tokens, Cormorant Garamond headings, 12px radius
```

Navigation is four items (Articles, Social Media Tracker, Work Orders, Master Data). Master Data is a tab host: Agencies for everyone, Content Types and Users for admins only, with `?tab=` in the URL and legacy `/agencies` · `/content-types` · `/users` routes redirecting into it. That consolidation is a good call — three admin screens that were separate top-level nav items are now one.

### 3.4 Frontend data flow — the one-way loop

There is **no Redux and no client-side store, and that is the right call**: the server is the single source of truth and React Query is the cache in front of it.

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

1. `ArticlesPage` holds only *UI* state: `search`, `activeFilter`, `page`, dialog flags. Server data is never copied into `useState`.
2. `useArticles(params)` → `queryKey: ['articles', params]`. **Changing a filter changes the key, and that is what triggers the refetch** — there is no manual "reload" call anywhere in the app. This is the central idea of the whole frontend.
3. `client.js` builds the query string, drops empty values, attaches `Authorization: Bearer <token>` from `AuthContext`, and on `401` calls the registered `unauthorizedHandler` → `logout()` → `ProtectedRoute` redirects to `/login`. **Session expiry is handled globally, in one place.**
4. The response `{ articles: [...] }` is unwrapped by `extractArticles`, which tolerates three shapes.
5. Mutations call `invalidateQueries` in `onSuccess`. **The component never pushes the new row into a local array** — which is why the UI and the DB cannot drift.

`useWorkOrders.js` goes further and is worth calling out: `invalidateEligiblePools()` centralises the four keys that every item write must invalidate, and `patchWorkOrderItemInCache()` does an optimistic in-place patch across every cached `['work-orders', …]` query before the invalidation lands, so the table does not flicker. That is a deliberate, well-executed piece of cache management — and it is the fix that revision 2 asked for in §4.5.

Auth flow: `LoginPage` → `POST /auth/login { username, password }` → `{ accessToken, user }` → `setSession` writes both to `localStorage` and to state → `isAuthenticated` flips → redirect to `/articles` → every later request picks up the token through `configureApiClient`.

---

## 4. Weaknesses

Ordered by what will hurt first. **🔴 = confirmed defect**, verified by execution or by reading both sides of a contract. **✅ = fixed since revision 2.**

### 4.0 🔴 The schema has outrun its migrations for 18 days, and the gap is now on the write path

Still the most urgent item, and materially worse than in revision 2. Verified from the repo alone.

**Symptom 1 — two tables, six columns and two enum values exist in `schema.prisma` and in no migration.**

`grep -rn "agency_shoot_rates\|agency_content_rates\|poc_name\|poc_phone\|username\|total_amount\|cancelled" backend/prisma/migrations/` finds nothing relevant. The last migration is `20261208112859_add_content_type_description_and_live_link`.

| Un-migrated object | Code that depends on it | Severity |
|---|---|---|
| table `agency_shoot_rates` | `findAgencyWithRatesById`, `upsertAgencyPriceList`, `agencySelect`, all of `work-orders-pricing.js`, both eligibility endpoints | 🔴 |
| table `agency_content_rates` | same, plus `ContentType.agencyRates` | 🔴 |
| `agencies.poc_name` / `poc_phone` | `agencySelect`, agencies create/update, the tracker's POC column | 🔴 |
| `users.username` (NOT NULL, unique) | the entire login path | 🔴 |
| `users.email` → nullable | `createUserSchema` still requires it | 🟠 |
| **`QaStatus.cancelled` / `SocialQaStatus.cancelled`** | **every lock check (`qaStatus: { not: 'cancelled' }`), every cancel action, `syncWorkOrderSummary`'s active-item filter** | **🔴 new** |
| **`work_orders.status`, `work_orders.total_amount`** | **`syncWorkOrderSummary` — called on every item create, update and delete** | **🔴 new** |

The last two rows are what makes this revision's version of the finding worse than the last one's. In revision 2 the un-migrated objects were reachable from a few endpoints. Now they are written by the **single most-called code path in the application**: you cannot add, edit, approve, reject, cancel or delete a line item on a correctly-migrated database, because `syncWorkOrderSummary` ends every one of those operations with an `UPDATE work_orders SET total_amount = …, status = …`.

The dev database presumably works because someone has been running `prisma db push`. There is no record of what was applied, so the working database cannot be reproduced except by re-deriving it from the schema.

*Fix, in this order:* `prisma migrate dev --create-only` to generate the diff, **read the generated SQL** — in particular `users.username NOT NULL UNIQUE` cannot be added to a populated table in one statement; write it as add-nullable → backfill → `SET NOT NULL` + unique index. Then commit, then `prisma migrate reset` on a scratch database and confirm the app boots, the seed runs and a line item can be created. Until this is done, **no environment but one developer's laptop can run this code.**

**Symptom 2 — `username` reaches login and stops there.** Unchanged since revision 2.

| Place | State |
|---|---|
| `auth.schema.js` / `auth.service.js` / `auth.repository.findUserByUsername` | ✅ username, trimmed and lower-cased in both the schema and the service |
| `LoginPage.jsx` | ✅ sends `{ username, password }`, lower-cased client-side too |
| `users.schema.createUserSchema` | 🔴 no `username` field at all; `email` still required |
| `users.service.createNewUser` | 🔴 duplicate-checks on `findByEmail`, inserts no `username` → Prisma rejects the create outright (required field missing) |
| `users.repository.publicUserSelect` | 🔴 no `username`, so even a correctly created user's login name never comes back |
| `UsersPage.jsx` create form | 🔴 `EMPTY_FORM = { name, email, password, role, agencyId }` — no username field, and the search filter matches on email |
| `prisma/seed.js` | 🔴 `ensureAdmin`/`ensureUser` key on `email`; the documented demo logins cannot authenticate |
| `middlewares/authenticate.js` | 🟠 selects `email`, not `username` — `req.user` carries `email` everywhere downstream |

Net effect: **you cannot create a user through the API, you cannot seed one, and the documented demo credentials are dead.** The only accounts that can log in are rows whose `username` was set directly in the database.

### 4.1 🔴 Two competing step-sync mechanisms, and one of them breaks QA on social work orders

> **Carried over from the 2026-12-09 check; not re-verified in revisions 2 or 3** (no database connection). The repo half still holds: the trigger is created by the committed init migration and dropped by no migration.

`CHANGES.md` §7 says work-order approval no longer drives article steps — that moved to per-item approval. **The old database trigger was never dropped.**

- `backend/prisma/migrations/20261202090429_init_sku_tracker_sdd/migration.sql:125-163` creates `fn_sync_article_steps_on_qa_approval()` and `trg_work_orders_qa_approval_sync`.
- Its body branches on `NEW.category = 'ai_web_shoot'::"WorkOrderCategory"` — but migration `20261208101518_merge_shoot_categories` **deleted that enum value**.

Observed 2026-12-09, inside rolled-back transactions:

```
social_media  : APPROVE FAILED -> ERROR: invalid input value for enum "WorkOrderCategory": "ai_web_shoot"
web_shoot     : APPROVE OK (rolled back)  -> trigger silently set step_2_web_shoot_received
```

Two consequences: `PATCH /work-orders/:id` with `qaStatus: 'approved'` on a `social_media` work order raises `22P02`, which no handler maps, so the client gets `500 Something went wrong`; and approving a `web_shoot` work order back-doors step 2 in SQL, bypassing item QA and leaving `overallStatus` stale.

*Fix:* one migration dropping the trigger and the function. `shoot-items.service.js:syncArticleStepOnApproval` is now the intended and only owner.

### 4.2 🔴 Schema drift: a trigger exists in the database that exists nowhere in the repo

> **Carried over from 2026-12-09; not re-verified.** `grep -rn recompute_article_qa_done backend/` still returns nothing, so the repo half stands.

`trg_recompute_article_qa_done` on `social_work_order_items` is live in the dev DB and in no migration and no source file. It sets `articles.article_qa_done`.

Two things have changed around it since revision 2, and both point the same way:

- `articles.repository.articleSelect` still does **not** select `articleQaDone`.
- **`grep -rn articleQaDone frontend/src` now returns nothing** — the frontend no longer reads the column anywhere.

So a column maintained by a trigger that exists in no file is now selected by five backend queries and displayed by zero UI. Either capture the trigger in a migration and use the column, or drop both. Leaving a phantom trigger maintaining dead data is the worst of the three options.

### 4.3 🔴 Articles have no agency scoping — a cross-tenant data leak

> **Re-verified 2026-12-26: unchanged.**

`articles.routes.js` allows `viewer`, and `articles.service.js` never receives an actor:

```js
export function getAllArticles(filters) {       // no actor parameter at all
  return listArticles(buildWhereClause(filters));
}
```

Work orders, items and the tracker all do this correctly. **Articles do not.** A viewer belonging to Agency A can `GET /api/v1/articles` and read every SKU, vendor and lifecycle state in the system, and `GET /articles/:id` for any id at all.

Worse in context: `articleSelect` now eagerly includes **every** `shootWorkOrderItems` and `socialWorkOrderItems` with their work order, code, category and **agency name**. So the unscoped endpoint does not just leak SKUs — it leaks *which competing agency is doing what work on them*.

*Fix:* thread `req.user` through controller → service → repository, mirroring `work-orders.service.js:buildListWhere`. Switch cross-tenant denials from 403 to 404 so a scoped user cannot probe for other tenants' ids.

### 4.4 ✅ FIXED — the article drawer's "Linked Work Orders" table

Revision 2 reported this table was always empty because `articleSelect` returned only `_count`. **Both halves are now fixed:** `articles.repository.articleSelect` returns `shootWorkOrderItems` and `socialWorkOrderItems` with their nested `workOrder` + `agency`, and `ArticleDetailDrawer.jsx:normalizeWorkOrderItems` groups those items by work order, merges the type flags (`Web Shoot + AI Shoot + Social Media`), and falls back to `workOrdersApi.list({ articleId })` when the relation is absent. The comment in `articles.repository.js` explaining *why* the data must come from the items rather than from `Article.workOrders` is exactly the kind of comment worth having.

One leftover: **`hooks/useArticleDetail.js` is still dead** — the drawer implements the same fallback inline rather than importing it. Delete the hook or use it.

### 4.5 ✅ FIXED — QA actions now refresh the tracker

`useUpdateSocialItem`, `useAddSocialItem` and `useRemoveSocialItem` all invalidate `['social-media-tracker']` now, alongside `['work-orders']`, `['agencies']` and the four eligible-article keys (via the shared `invalidateEligiblePools()`). The convention revision 2 asked for exists in practice; it is still not written down anywhere (§5.2.2).

### 4.6 🔴 Multi-item work order creation is still not atomic

`WorkOrdersPage.jsx:1655-1700` creates the work order, then loops, awaiting one POST per (article × type) pair:

```js
const created = await createMutation.mutateAsync({ articleId: checkedArticleIds[0], … });
for (const entry of entries) {
  await addSocialItemMutation.mutateAsync({ workOrderId, payload });
}
```

If item 3 of 5 hits `409 ITEM_LOCKED` — and the new lock model makes that **more** likely, not less, since another agency may have claimed the pair between page load and submit — you are left with a **work order holding a partial set of items**, no rollback, and one error message that does not say what was saved. The code does call `invalidateWorkOrderQueries()` in the catch, so the UI recovers, but the partial work order stays in the database.

Related model smell, unchanged: the work order is created with `articleId: checkedArticleIds[0]` — the *first* checked article — even though its items may reference several. `WorkOrder.articleId` is therefore semantically meaningless for multi-article orders, and the `?articleId=` list filter silently misses orders where that article appears only in an item.

*Fix:* `POST /work-orders` that accepts `items[]` and writes the whole thing in one `prisma.$transaction`. The backend already has every piece — `createNewWorkOrder` accepts `socialItems[]` / `shootItems[]`, checks locks in a transaction, and ends with `syncWorkOrderSummary`. **The frontend simply does not use it.** This is the cheapest fix in the document: the batch endpoint exists and works; the UI needs to send one request instead of N+1.

### 4.7 🟠 The `validate` middleware was built and then abandoned

`middlewares/validate.js` is a good piece of code — it merges `params`/`query`/`body` errors into one message and exposes `req.validated`. It is used by **exactly one route**: `auth.routes.js:8`. Every other module re-implements validation inside the controller, in four dialects:

| Module | Style | Error body |
|---|---|---|
| auth | `validate()` middleware | `{error:{code:'VALIDATION', message:'body.username: …'}}` |
| articles, users | `safeParse` + `error.flatten()` | `{error:{code:'VALIDATION_ERROR', message:'Invalid …', details:{…}}}` |
| work-orders, social-items, shoot-items, content-types | `.parse()` + a local `handleError` | `{error:{code:'VALIDATION_ERROR', details:[zod issues]}}` |
| agencies | `.parse()`, falls through to the global `errorHandler` | `{error:{code:'VALIDATION_ERROR', message:'<first issue only>'}}` |

**Four response shapes for one class of failure.** The frontend's `extractErrorMessage` only reliably reads `error.message`, so every `details` payload is dead weight on the wire, and the agencies path loses all but the first problem.

### 4.8 🟠 Pervasive copy-paste instead of shared primitives

Re-counted 2026-12-26 — **every count is unchanged from revision 2**:

- `createHttpError` — **5 copies** (`agencies:12`, `content-types:10`, `shoot-items:22`, `social-items:22`, `work-orders:28`), and the agencies one has a **different signature** (`(statusCode, message)` vs `(statusCode, code, message)`). `utils/AppError.js` already does this job; nothing under `modules/` uses it.
- `assertAgencyAccess` / `isAgencyScopedUser` — **4 copies** across work-orders, social-items, shoot-items and social-media-tracker. This is the system's central authorization rule, written out four times.
- Controller error mappers (`handleError` / `handleControllerError` / `sendDomainError`) — **5 copies**, each hand-mapping Prisma `P2002` / `P2025` with slightly different messages.
- `buildSocialQaFields` and `buildShootQaFields` — near-identical QA state machines in two files.
- `extractArticles` / `extractAgencies` / `extractUsers` / `extractList` — four copies of the same response unwrapper in the frontend hooks.
- **New this revision:** `findActiveSocialItemLock` and `findActiveShootItemLock` each exist **twice under the same name with different signatures** — `work-orders.repository.js` exports `(articleId, typeKey, tx)` while `social-items.repository.js` / `shoot-items.repository.js` export `(articleId, typeKey, excludeItemId, tx)`. Today each caller imports the right one. The day someone changes an import, a Prisma client will land in the `excludeItemId` slot and the lock check will silently stop excluding anything.

None of this is *broken*. All of it is where the next bug comes from.

### 4.9 🟠 No pagination anywhere

`grep -rn "take:\|skip:" backend/src` returns nothing. `listArticles`, `listWorkOrders` and the tracker return **every row**. `listWorkOrders` does so with nested includes of all social items, shoot items, content types, agencies and users — and `WorkOrdersPage` calls it **twice**: once with the active filters, and once with `{}` to build the cross-agency lock map. Every page view therefore pulls the entire work-order table with all its items, twice.

At 50 SKUs this is invisible. At the 5,000 in `docs/Implementation Plan.md` it is a multi-megabyte payload on every page load, doubled. Reverse this *before* the data arrives: it changes the API contract, every hook's `queryKey`, and the client-side pagination in all five tables.

### 4.10 🟠 Authentication is adequate; the hardening around it is not

What is right: bcrypt at cost 10; a generic 401 for both an unknown username and a wrong password; inactive-account rejection at login *and* on every request; a 32-character minimum on `JWT_SECRET` enforced at boot; a DB lookup per request so deactivating a user takes effect immediately; `authorization` / `cookie` redacted in logs; and a JWT payload carrying only `{ sub, role, agencyId }` so identity is re-read from the row rather than trusted from the token.

What is missing:

- **No rate limiting on login.** `express-rate-limit` is in `package.json` and `grep` finds zero uses. `/auth/login` is an unthrottled brute-force target, and the username switch makes it worse: short usernames are far more guessable than email addresses, and there is no lockout, no backoff and no login audit trail.
- **Token in `localStorage`**, 12-hour life, no refresh token, no revocation list, no client-side expiry check — an expired token shows the full app shell until the first API call fails.
- **No `GET /auth/me`.** `frontend/src/api/auth.api.js:6` declares `me: () => apiClient.get('/auth/me')`; the endpoint does not exist, and **nothing calls the client method either** — it is dead on both ends. `auth.repository.findUserById`, which selects exactly the safe shape such an endpoint needs, is also called by nothing. The session is rebuilt from `localStorage` with **no server-side verification on reload**, so the role the UI trusts is a value the browser owns. The API enforces the real role on every request, so this is a trust/UX problem rather than privilege escalation — but it is exactly why role decisions belong in server-sent capability flags.
- **`docker-compose.yml` hardcodes the database credentials** in the committed file and publishes port **5434**, while `backend/.env` and `.env.example` both point at **5433**. The committed compose file cannot serve the committed config. Move credentials to env interpolation and rotate the dev password.
- **`frontend/.env` is tracked in git** and `frontend/.gitignore` does not list `.env`. Its one line is `VITE_API_BASE_URL=http://217.216.77.66:5000/api/v1` — a **hardcoded public IP for the API**, committed, and pointing at a plain-HTTP origin. That is both an operational problem (nobody can run this against localhost without editing a tracked file) and a disclosure of deployment topology. Untrack it, add `.env` to `.gitignore`, commit `.env.example` instead.

### 4.11 🟠 Role checks live in the UI, inconsistently or not at all

| Page | Gating |
|---|---|
| Master Data → Agencies | `isAdmin` for create/edit ✅ |
| Master Data → Content Types | `isAdmin`, full-page guard ✅ |
| Master Data → Users | `isAdmin`, full-page guard ✅ |
| Work Orders | `isAgencyScoped` only — **no `isAdmin`**; a viewer sees Approve / Reject / Cancel / Mark Live |
| **Articles** | **none** — a viewer sees "New Article" and clickable step buttons |
| **Social Media Tracker** | **none** |

A viewer can click those controls and get a 403 with a raw error message. The API is safe; the experience is not. The fix is not more `isAdmin` checks sprinkled through components — it is a `can.*` capability object returned by `GET /auth/me` and read in one place.

### 4.12 🟠 Testing is effectively absent

7 tests, 2 files, ~73 lines — all passing (re-run 2026-12-26). They cover the health endpoint, the 404 envelope, malformed JSON and the `validate` middleware. **Zero tests** for:

- `deriveOverallStatus` — the most-called pure function in the system, and trivially testable
- `resolveItemPrice` — the money path
- `syncWorkOrderSummary` — the new rollup, four days old
- `getLatestItemByType` and the lock rule — the newest and subtlest invariant in the project
- the QA state machines (`buildSocialQaFields`, `buildShootQaFields`)
- every eligibility gate (step 6 for social, step 1 for shoot)
- agency scoping — the security boundary
- the database triggers, which is precisely why §4.1 shipped
- the entire frontend; there is no test runner in `frontend/package.json` at all

**Four days and 6,661 lines produced zero new tests.** `vitest.config.js` points `DATABASE_URL` at a fake database so tests can never touch a real one — a good instinct that also means **no integration test can exist** until a real throwaway test database and a reset-and-reseed step are added.

### 4.13 🟠 Deployment is manual; the build works but nothing runs it

`app.js` serves `../../frontend/dist` with an SPA fallback, so one Node process serves the whole app — a good, simple choice. Status this revision:

- **The frontend builds cleanly** (`vite build`, verified: 3,233 modules, 1.9 s). Revision 2 could not confirm this.
- **`dist` was 21 days stale until this review rebuilt it.** That is not a fix: `dist` is gitignored, no script builds it, and the deploy step remains "remember to run `npm run build` in the other folder." It will be stale again after the next frontend commit.
- **One 790.94 kB JS chunk** (234.34 kB gzipped), up from 651 kB. No code splitting, no `React.lazy` on any route — and `WorkOrdersPage` alone is a quarter of the source.
- No `Dockerfile`, no CI, no process-manager config, and no `prisma:seed` / `prisma:migrate` scripts in `package.json`.

### 4.14 🟠 Frontend bugs of the silent-failure class — three new

These are grouped because they share one cause: **nothing in the frontend toolchain fails when a name does not exist or a prop is ignored.** No TypeScript, no prop types, no tests. All three were found by reading, and all three are invisible at runtime.

**(a) `useAuth()` destructures a property the context does not export.** `AuthContext` provides `{ token, actor, isAuthenticated, isAdmin, isAgencyScoped, agencyId, setSession, logout }` — there is no `user`. Two pages ask for one:

- `WorkOrdersPage.jsx:1336` — `const { isAgencyScoped, agencyId, user } = useAuth();`, then `user?.name` is written into every audit entry's `editedBy`. **Every edit, approval, rejection and cancellation in the history panel is attributed to the literal string `"User"`.**
- `AgenciesPage.jsx:781,794` — `canViewPricing = Boolean(isAdmin || user?.role === 'admin' || user?.role === 'manager')`. The two extra clauses are permanently `false`, so the intended "manager" rate-card access does not exist. It fails closed, so it is not a leak — but the code reads as though a role it never grants is supported.

**(b) `strictRates` is sent on every line-item call and silently discarded.** `WorkOrdersPage` includes `strictRates: true` in the payload of every `addSocialItem`, `addShootItem` and item-edit call. But `createSocialItemSchema`, `updateSocialItemSchema`, `createShootItemSchema` and `updateShootItemSchema` **declare no such field**, and Zod strips unknown keys by default — there is no `.strict()` anywhere in the codebase. `social-items.service.js:134` and `shoot-items.service.js:131` then read `Boolean(input.strictRates)` → always `false`. The same is true of `preserveManualPrices`.

The practical effect today is limited, because the create form independently refuses to submit when a rate is missing or disabled. But the server-side guarantee the UI believes it is requesting **is not in force**, and the flag works only at the work-order level. Either declare the fields in the item schemas or delete the reads; today the code reads as though the flag works.

**(c) `PageHeaderBanner` accepts `{ title, action }` and every caller passes `subtitle`.** All seven call sites pass a `subtitle` prop — *"Manage agencies, rate cards, content types, and user accounts."*, *"Configure agency contact details, shoot rates, and content type rate cards."*, and five more. **None of them render.** Separately, `MasterDataPage` passes `showHeader={false}` to all three tab children, but only `UsersPage` declares the prop — `AgenciesPage` and `ContentTypesPage` ignore it, so those two tabs render **two stacked page headers**.

### 4.15 🟠 The rollup stores derived state, and one path forgets to refresh it

`syncWorkOrderSummary` is well-written and does the right computation. But `WorkOrder.status` and `WorkOrder.totalAmount` are **pure functions of the work order's items**, now persisted — which breaks the project's own best rule (§2). The consequences are already visible:

1. **One update path skips the resync.** `work-orders.service.js:updateWorkOrderById` calls `syncWorkOrderSummary` **only when the agency changes**. Every other PATCH — including `{ qaStatus: 'approved' }` or a category change — returns through `updateWorkOrderAndArticleStep`, which does not resync. `status` and `totalAmount` are then whatever they were.
2. **The frontend does not trust the columns.** `getDerivedWorkOrderStatus(wo)` and `getWorkOrderTotalAmount(wo)` in `WorkOrdersPage.jsx` both *prefer* the stored value and *recompute from the items* when it is absent — a third implementation of the same rule, after the service's and the repository's. Three copies of "what does this work order's status mean" is the configuration in which they drift.
3. Any row written before Dec 25, or by `prisma db push` without a backfill, has `status = 'pending'` and `totalAmount = 0` until something touches one of its items.

Either make the columns a true cache with exactly one writer and a resync on *every* work-order write, or drop them and compute on read in the repository's `select`. Do not keep three computations of one rule.

### 4.16 🟡 Smaller things, one line each

- **`WorkOrdersPage.jsx` is 2,180 lines** — 24% of the entire frontend in one file, with ~20 `useState` hooks, two full-page sub-components defined inline (`WorkOrderCreateFullPage` at 297, `WorkOrderDetailFullPage` at 839) and a third view below them. It was 1,407 lines four days ago. Split it before touching it again.
- **The item audit trail lives in `localStorage`.** `EDIT_AUDIT_STORAGE_KEY` / `ACTION_AUDIT_STORAGE_KEY` store up to 20 entries per item per browser. The merge logic (`mergeItemLogs`, dedupe by id, sort by time, cap) is careful work — but it is **per-browser, per-device, clearable, and invisible to anyone else**. Meanwhile the server already records `qaApprovedBy/At` and `qaRejectedBy/At`. This is a feature that looks like an audit trail and is not one; it needs an `ItemEvent` table.
- **Two user-facing error strings are in romanised Hindi/Urdu** — `WorkOrdersPage.jsx:1650` *"Yeh content type is agency ke liye active nahi hai."* and `:1655` *"Rate card par yeh content type active/priced nahi hai."* Every other string in the app is English.
- **Four dead frontend modules:** `components/DataTable.jsx` (138 lines), `components/FilterBar.jsx` (102), `components/PageLoader.jsx` (32, imported only by DataTable), `hooks/useArticleDetail.js` (43). Each page hand-rolls its own MUI table and filter bar instead — which is why status chips and header styles are re-declared five times. Either adopt the shared components or delete them; having both is the worst case.
- **Frontend ESLint: 7 errors** — `setState` inside an effect (`AgenciesPage.jsx:195`), a non-component export breaking fast refresh (`AuthContext.jsx:71`), an unused `SchemaIcon` import (`Sidebar.jsx:15`), an unused `getRateWarning` function (`WorkOrdersPage.jsx:290` — the rate-warning UI it was written for is gone), and three redundant `Boolean()` casts. Three are auto-fixable.
- **Backend ESLint: 0 errors** ✅ (the unused `findAgencySummaryById` import is gone), 14 `no-console` warnings, all in `seed.js` — add an override so a real error is not lost in the noise.
- **`resolveItemPrice` and `buildAgencyRateMaps` still exist twice, verbatim** — in `work-orders-pricing.js` (used by social-items and shoot-items) and again inline in `work-orders.service.js:94-134` (used by work-order create/update). The copies already differ in how they raise: the shared one assigns `err.statusCode` by hand, the service one calls `createHttpError`. **This is the most dangerous duplicate in the repo, because it is about money.**
- **`price` is `Float` in Prisma** → `DOUBLE PRECISION`. Money must not be a float. There are now **five** float money columns (`social_work_order_items.price`, `shoot_work_order_items.price`, both rate tables, and the new `work_orders.total_amount`), and `syncWorkOrderSummary` **sums floats** into the fifth. Fix it while the migration for those columns still has to be written anyway (§4.0).
- **Approving a shoot item sets the article step; rejecting or cancelling it never unsets it.** `syncArticleStepOnApproval` fires on `qaStatus === 'approved'` only. Approve → step 2 true → reject the same item → step 2 stays true. Also, that call runs **after** the transaction commits, so if it throws, the item is approved and the article is not updated.
- **`assertEligibility` is checked at work-order creation and never again.** A `social_media` work order requires `step6LiveOnShopify`; nothing prevents that flag being turned back off afterwards via `PATCH /articles/:id`.
- **No error boundary and no toast/snackbar system.** Errors render as an inline `<Alert>` wherever someone remembered one — and several `catch` blocks in `WorkOrdersPage` (`handleApproveItem`, `handleSendBackItem`, `confirmRejectItem`) only `finally { setBusyItemId(null) }`, so **a failed approval shows the user nothing at all**. A render-time crash white-screens the app.
- `refetchOnWindowFocus: false` and no polling: an approval made by a colleague never appears without a manual reload — and with the new cross-agency locks, two users will now collide more often.
- `OverallStatus.delayed` is set by `syncWorkOrderSummary` on work orders, but still never on an `Article`.
- `ShootWorkOrderItem.qaStatus` is typed `SocialQaStatus` — a copy-paste; it wants its own enum or a shared `QaDecision`.
- Status colours, page-heading styles and chip metadata are re-declared inline on all five pages; `STATUS_META` (tracker), `QA_STYLE` and `WO_STATUS_META` (work orders) and `ROLE_META` (users) are four versions of one table.
- **BOM characters (`﻿`)** at the start of `backend/.env` and of `auth.repository.js`, `auth.routes.js`, `auth.schema.js`, `auth.service.js`. Strip them and add an `.editorconfig`.
- `agencies.service.js` is the only module whose `createHttpError` omits the error code, so every agency failure returns `code: "INTERNAL_ERROR"` with a correct status and a correct message — a 404 that calls itself a 500 to any client branching on `code`.
- `docs/ProjectPhase.md` and `docs/compareSSDandProject.md` describe a system that no longer exists. **`BACKEND-FLOW.md` is now also behind** — it predates the rollup, cancellation and the agency-aware eligibility filter.

---

## 5. Advice

### 5.1 Backend

**These six first — they are correctness and security, not polish. 1 and 2 outrank everything else, because without them nobody but the original developer can run the project at all:**

1. **Generate the missing migrations** (§4.0). `prisma migrate dev --create-only`, then read the SQL before committing. `users.username NOT NULL UNIQUE` needs three statements: add nullable, backfill (`UPDATE users SET username = split_part(email, '@', 1)` or similar), then `SET NOT NULL` + unique index. The two new enum values need `ALTER TYPE … ADD VALUE`. Finish with `prisma migrate reset` on a scratch database, boot the app, and **create one line item** — that last step is what proves the Dec 25 columns landed.
2. **Finish the username switch** (§4.0, symptom 2): `username` into `createUserSchema`, `createNewUser`, `publicUserSelect`, `authenticate`'s select, `seed.js` and the `UsersPage` form; `email` becomes optional throughout. Then update the demo credentials in `BACKEND-FLOW.md` §12.4.
3. **Drop the dead trigger.** `DROP TRIGGER IF EXISTS trg_work_orders_qa_approval_sync ON work_orders; DROP FUNCTION IF EXISTS fn_sync_article_steps_on_qa_approval();` This un-breaks social QA approval and removes the second writer of step 2.
4. **Decide `article_qa_done`'s fate** (§4.2). The frontend no longer reads it. Either capture `recompute_article_qa_done` in a migration and surface the column, or drop the trigger and the column together. Then adopt the rule *no SQL reaches a database except through a migration file*, and enforce it in CI with `prisma migrate diff --exit-code` — the single check that would have prevented §4.0 three times over.
5. **Scope articles by agency** (§4.3). Thread `actor` from `req.user` through controller → service → repository, mirroring `work-orders.service.js:buildListWhere`. Switch cross-tenant denials from 403 to 404. Urgent now that `articleSelect` carries competitors' agency names.
6. **Rate-limit `/auth/login`.** The dependency is installed; five lines in `auth.routes.js`.

**Then consolidate — one concept, one implementation:**

7. **Collapse the two copies of the pricing engine** (§4.16). `work-orders.service.js` must import from `work-orders-pricing.js` and delete its own lines 94-134. Do this before any further pricing change. Then give that module the first real unit tests in the repo: rate-card hit, rate-card disabled with and without `strictRates`, manual override, invalid override, `preserveManualPrices` on an agency switch. Six tests cover the entire money path.
8. **Decide what `WorkOrder.status` / `totalAmount` are** (§4.15). Either one writer and a resync on every work-order write, or delete the columns and compute on read. Then delete the frontend's third copy of the rule.
9. **Delete the five `createHttpError` copies** and use `AppError` from `utils/`. Add `AppError.notFound()`, `.conflict()`, `.forbidden()` helpers.
10. **Extract `src/policies/agencyScope.js`** holding `isAgencyScoped(actor)`, `assertAgencyAccess(actor, agencyId)` and `scopeWhere(actor, where)`. Four copies become one. This is your security boundary — it deserves its own file and its own test file.
11. **Extract `src/repositories/itemLocks.js`** with one `findActiveItemLock({ kind, articleId, typeKey, excludeItemId, tx })`. Two same-named, differently-signed pairs become one function (§4.8).
12. **Move Prisma error mapping into `errorHandler`.** `P2002 → 409`, `P2025 → 404`, `P2003 → 400` belong in one middleware, not in five controllers.
13. **Put `validate()` back on every route** and remove controller-level parsing: one validation style, one error shape. **Add `.strict()`** so unknown fields are rejected rather than silently dropped — that alone turns §4.14(b) from an invisible no-op into a loud 400.
14. **Add `GET /auth/me`** returning `{ user, can: { createArticle, decideQa, manageAgencies, manageContentTypes } }`. The server owns permissions; the UI renders them. Kills §4.11 and the browser-owned-role problem. `auth.repository.findUserById` is already the right query.
15. **Add an `ItemEvent` table** and a `GET /work-orders/:id/events` endpoint, so the audit trail in §4.16 stops being browser-local.
16. **Paginate** (§4.9). `?page&pageSize` (capped at 100), returning `{ data, meta: { page, pageSize, total } }`. Articles, work orders and the tracker together so the envelope stays uniform.
17. **Guard QA transitions with a row lock.** The item updates read-then-write with no `SELECT … FOR UPDATE` and no check on the current status, so two concurrent approvals both succeed and both write audit rows.
18. **Centralise the step rules** in `src/rules/steps.js`: order, labels, `manual` vs `qa_auto`, prerequisites, `deriveOverallStatus`. Today that knowledge sits in `articles.service.js`, in `shoot-items.service.js`, and in two frontend files. Expose it as `GET /meta/steps` so the UI stops hardcoding it.
19. **`PATCH /articles/:id` must reject steps 2 and 3.** They are QA-owned. Right now any editor can set them by hand and bypass the entire QA system — the UI merely declines to show the button. While you are there, decide what un-setting step 6 should do to existing social work orders (§4.16).
20. **Move the shoot-item step sync inside the transaction**, and handle reject/cancel as well as approve (§4.16).

### 5.2 Frontend

1. **Use the batch create endpoint** (§4.6). `createNewWorkOrder` already accepts `socialItems[]` / `shootItems[]` and writes everything in one transaction. Replacing the N+1 loop with one call is a few lines and removes the project's worst data-integrity hole.
2. **Fix the three silent failures** (§4.14): `user` → `actor` in two pages; declare `strictRates` / `preserveManualPrices` in the item schemas (backend 5.1.13) or stop sending them; add `subtitle` to `PageHeaderBanner` and honour `showHeader` in `AgenciesPage` and `ContentTypesPage`.
3. **Adopt TypeScript, or at minimum add prop-types and a `useAuth()` return-shape test.** All three bugs in §4.14 are "this name does not exist" — the single class of defect a type checker eliminates outright. This is the highest-leverage change available to the frontend.
4. **Write down cache-key ownership.** A `src/api/queryKeys.js` exporting key factories, plus a table of which mutation invalidates which key. `invalidateEligiblePools()` already proves the pattern works; it just is not documented, and §4.5 happened because the list lived in a developer's head.
5. **Split `WorkOrdersPage.jsx`** (§4.16). Target: no component over ~250 lines. `WorkOrderList`, `WorkOrderCreate`, `WorkOrderDetail`, `ItemRow`, `ItemHistory` in their own files; lift create-form state into a `useWorkOrderDraft` hook.
6. **Either adopt or delete `DataTable`, `FilterBar`, `PageLoader` and `useArticleDetail`.** Then build the shared primitives the pages actually need: `StatusChip` (keyed on field *and* value, replacing the four metadata tables), `ConfirmDialog`, `StepCell`.
7. **Drive permissions off `can.*` from `/auth/me`**, never off `actor.role` read from `localStorage`. Then gate Articles and the Tracker properly.
8. **Add an error boundary and a snackbar provider**, and surface *every* mutation failure — several `catch`-less `finally` blocks currently swallow errors whole (§4.16).
9. **Add `React.lazy` per route** and split the 791 kB bundle. `WorkOrdersPage` alone justifies it.
10. **Add Vitest + React Testing Library.** Start with `client.js` (token attach, 401 logout, error normalisation) and the hooks' invalidation behaviour — the two places where a frontend bug becomes invisible.
11. **Translate the two Hindi/Urdu error strings**, or add an i18n layer and do it properly.

### 5.3 Process

- **Wire up CI today**: `npm ci && npm run lint && npm test` on both halves, plus `prisma migrate deploy` against a throwaway Postgres **and `prisma migrate diff --exit-code`**. That last flag is the one check that would have caught §4.0 on each of the three occasions it recurred.
- **Add a `Dockerfile` and a compose app service** that runs `npm run build` in `frontend` and then starts the API, so the stale-`dist` failure mode becomes impossible rather than merely currently-resolved.
- **Write real commit messages.** Forty consecutive commits reading `changes in work order module` mean `git log` and `git bisect` are both useless on the project's largest change. One line of what and why.
- **Untrack `frontend/.env`** and add `.env` to `frontend/.gitignore` (§4.10).
- **Retire or rewrite `docs/ProjectPhase.md` and `docs/compareSSDandProject.md`**, and bring `BACKEND-FLOW.md` up to the Dec 25 work. Let that file and this one be the live pair.

---

## 6. Software fundamentals — the universal checklist

### 6.1 Covered well 🟢

| Fundamental | How it shows up here |
|---|---|
| **Layered architecture / separation of concerns** | routes → controller → service → repository, applied consistently across 10 modules |
| **Single source of truth for configuration** | `config/env.js` zod-validates every variable and **throws at boot** — fail fast, never run half-configured |
| **Input validation at the boundary** | Zod schemas on every endpoint; nothing untrusted reaches a service unparsed |
| **Uniform error envelope** | `{ error: { code, message } }` everywhere, 500s masked, real cause logged server-side |
| **Structured logging with correlation** | pino + pino-http, per-request id, health noise suppressed, auth headers redacted |
| **Stateless auth** | JWT with role claims; no server session store, so the API scales horizontally |
| **Password hygiene** | bcrypt, hash never in any `select`, identical failure message for both failure modes |
| **Referential integrity by design** | FK actions chosen deliberately: `Cascade` on article, `Restrict` on agency, `SetNull` on users |
| **Concurrency-safe uniqueness** *(new)* | The item lock is re-checked **inside** the transaction with self excluded, and the `P2002` fallback maps to the same `409 ITEM_LOCKED`. Belt and braces, correctly done |
| **History-preserving state** *(new)* | Cancelled items are kept, not deleted, and `getLatestItemByType` resolves "latest wins". The audit trail survives a re-order |
| **Audit trail (server-side)** | `createdBy` / `updatedBy` / `qaApprovedBy` / `qaRejectedBy` with timestamps on the entities that matter |
| **Pricing as data, not code** | Rate cards in two junction tables with `@@unique` keys, upserted transactionally; one documented precedence in `resolveItemPrice` — two copies of that function notwithstanding (§4.16) |
| **Server state as cache, not store** | React Query; zero duplicated server data in component state |
| **Optimistic update with rollback** *(new)* | `handleCancelItem` snapshots the cache, patches optimistically, and restores on failure — textbook |
| **Global session handling** | one 401 interceptor → logout → redirect, defined once |
| **Graceful shutdown** | SIGINT/SIGTERM → close server → `prisma.$disconnect()` |
| ~~**Schema migrations**~~ | **Demoted in revision 2, worse in revision 3 — see §6.3** |
| ~~**Idempotent seeding**~~ | `seed.js` checks before creating and calls the real services, so seeded data obeys real rules — **the design is right; it no longer runs (§4.0)** |
| ~~**Declarative, reusable UI**~~ | **Demoted in revision 3: `DataTable` and `FilterBar` are dead code; every page hand-rolls its own table (§4.16)** |

### 6.2 Present but incomplete 🟠

| Fundamental | Gap |
|---|---|
| **Authorization** | Role gate ✅; work-order and item tenancy ✅; **articles unscoped** (§4.3); UI permissions derived from `localStorage` |
| **Transactional integrity** | Excellent *within* a single item write; **absent across** multi-item creation (§4.6), and the shoot-item step sync runs outside its transaction |
| **Concurrency control** | Locks now correct for uniqueness; still no row locks, no optimistic versioning, no prior-state guard on QA transitions |
| **Derived vs stored state** | Was a strength; `WorkOrder.status` / `totalAmount` broke it, and there are now three implementations of the rule (§4.15) |
| **Validation consistency** | Four validation styles, four error shapes, and no `.strict()` anywhere — so a misspelled field is silently dropped (§4.14b) |
| **DRY / shared abstractions** | 5 error factories, 4 scope checks, 5 Prisma mappers, 2 QA state machines, 2 pricing engines, 2 lock-function signatures, 4 response unwrappers |
| **Security headers / CORS** | helmet + explicit origin allowlist ✅; no login throttling, no HTTPS/HSTS story, API base URL is a committed plain-HTTP IP |
| **Documentation** | Extensive `docs/` ✅, but three of the four status documents now describe a system that no longer exists |

### 6.3 Missing or near-zero 🔴

| Fundamental | Why it matters here | Cost to add |
|---|---|---|
| **Migration discipline** | 🔴 **Worst item in the document, for the second revision running, and now worse.** 18 days, three schema changes, zero migrations — and the newest gaps (`cancelled`, `work_orders.status`, `total_amount`) sit on the hottest write path, so a correctly-migrated database cannot create a line item | Half a day to write, plus `migrate diff --exit-code` in CI to keep it true |
| **Automated tests of business rules** | 7 tests. **6,661 lines landed in four days with zero new tests**, including the lock model and the rollup — the two subtlest invariants in the project | 2–3 days for meaningful coverage |
| **Static typing on the frontend** | All three new frontend bugs (§4.14) are "this name does not exist". Nothing in the toolchain catches that class at all | 2–3 days to migrate, or 1 day for prop-types + a few shape tests |
| **Pagination / bounded responses** | Every list endpoint returns the whole table with nested includes — and the work-orders list is fetched twice per page view (§4.9) | 1 day — but it changes the API contract, so do it early |
| **CI/CD** | No pipeline; 7 frontend lint errors are on `main` right now | Half a day |
| **Reproducible environments** | The DB holds objects no migration creates (§4.2) *and* the schema holds objects no migration creates (§4.0); compose port ≠ `.env` port; `dist` is hand-built; the API URL is a committed IP | 1 day |
| **Rate limiting / abuse protection** | Dependency installed, never wired | 1 hour |
| **Observability beyond logs** | No metrics, no error tracking, no alerting; `/health/ready` exists and nothing consumes it | 1 day |
| **Backup & recovery** | No dump schedule, no restore drill, no retention policy — for the only copy of the data | 1 day |
| **Frontend resilience** | No error boundary, no toast system; several mutation failures are swallowed entirely | Half a day |
| **API contract documentation** | `docs/ApiDesign.md` is prose and already drifts (`/auth/me`). No OpenAPI, no generated client, no contract tests | 1–2 days |
| **Money correctness** | Five `Float` money columns, and the newest one sums the other four (§4.16) | 1 hour plus a migration |
| **Durable activity log** | The item history users see is `localStorage` — per-browser, clearable, invisible to colleagues (§4.16) | 1 day |
| **Accessibility** | No audit; MUI gives a baseline, but the custom tables, chips and the `role="switch"` toggle are unchecked | Ongoing |
| **Soft delete / data retention** | Agencies deactivate ✅, items cancel ✅ — but articles and work orders hard-delete with `Cascade`, destroying approved items and their audit fields | Half a day |

---

## 7. Recommended order of work

**Day 1 — make the repository buildable by someone other than you** *(unchanged from revision 2, still not done, now more urgent)*
1. Generate and commit the missing migrations, with a real backfill for `users.username` and `ALTER TYPE … ADD VALUE` for the two `cancelled` values (§4.0) · 2. Finish the username switch through `users`, `seed.js` and `authenticate` (§4.0) · 3. Prove it: `prisma migrate reset` on a scratch database, `node prisma/seed.js`, log in, **and create one line item**. If those four steps work in order on a clean machine, the bleeding has stopped.

**Week 1 — stop the bleeding**
4. Stand up CI running lint + tests + `migrate deploy` **+ `prisma migrate diff --exit-code`** — do this *before* the fixes below, so it starts protecting immediately · 5. Drop the dead trigger (§4.1) · 6. Resolve `article_qa_done` either way (§4.2) · 7. Scope articles (§4.3) · 8. Rate-limit login · 9. Switch the frontend to the existing batch create endpoint (§4.6) — biggest integrity win for the least code · 10. Fix the three silent frontend failures and the 7 lint errors (§4.14) · 11. De-duplicate the pricing engine and write its six tests (§5.1.7) · 12. Untrack `frontend/.env`; fix the compose port.

**Week 2 — one concept, one implementation**
13. `AppError` everywhere, Prisma mapping in `errorHandler`, `validate()` on every route **with `.strict()`** · 14. `policies/agencyScope.js` and `repositories/itemLocks.js`, each with tests · 15. Settle `WorkOrder.status` / `totalAmount` — one writer or none (§4.15) · 16. `rules/steps.js` with tests; block steps 2–3 in the article PATCH; move the shoot-item sync inside its transaction · 17. `GET /auth/me` with `can.*`, consumed by the sidebar and all five pages.

**Week 3 — scale and shape**
18. Pagination end to end · 19. Row locks on QA transitions · 20. Money off `Float` and onto `Decimal` across all five price columns · 21. `ItemEvent` table, replacing the localStorage audit log · 22. Split `WorkOrdersPage` and build the shared UI primitives · 23. TypeScript on the frontend, or prop-types as a stopgap.

**Week 4 — make it operable**
24. A test suite against a real throwaway Postgres, including the trigger cases and the lock model · 25. Dockerfile with the frontend build inside the image · 26. Error tracking, backups, a restore drill · 27. An OpenAPI spec generated from the Zod schemas.

---

## 8. The honest summary

The instincts in this codebase are good, and this revision makes that clearer than the last one did. Someone understood that business rules belong in a service, that the line item is the real unit of work, that a uniqueness invariant has to be re-checked inside the transaction that depends on it, that cancelled records should be kept rather than deleted so the latest one can win, and that the frontend should cache the server rather than mirror it. Those are the hard things, and the work done between December 22 and 25 is the best-reasoned domain code in the project.

What is missing is the **feedback machinery that keeps a system honest as it grows**. Not judgement — machinery. Every defect added in the last four days is of exactly one type: *something the author could not have seen by reading.* `user` instead of `actor`, in two files. A `strictRates` flag sent faithfully by the client and dropped silently by Zod. A `subtitle` prop written at seven call sites and rendered at none. A `showHeader` prop honoured by one of three tab children. None of these produce an error, a warning, a failed test or a red build — because there are no types, 7 tests, and no CI.

And the migrations are the same story at a larger scale. **Three times now — December 18, December 22, December 25 — the schema has changed and `prisma/migrations/` has not.** Each time the fix would have been thirty seconds of `prisma migrate dev`. Each time nothing objected. The gap has compounded from one orphan trigger into a database that a fresh `migrate deploy` cannot run a single line-item write against. That is not a discipline problem on the author's part; it is the predictable result of a workflow where `db push` is one keystroke and a migration is a deliberate act that nothing requires.

So the order is unambiguous, and it has not changed since revision 2 — only become more urgent. **First make the repository buildable again**: the migrations and the other half of the username switch, a day's work. **Then, before fixing anything else, buy the feedback you keep paying for the lack of** — CI with `migrate diff --exit-code`, a real throwaway test database, the first twenty tests over `deriveOverallStatus`, `resolveItemPrice`, `syncWorkOrderSummary` and the lock rule, and types on the frontend. Only then the two triggers, the article scoping, the batch create and the rest.

The reason to buy the machinery before the fixes, rather than after, is this document's own evidence: between revision 2 and revision 3, two frontend bugs were fixed and three new ones of the identical kind were introduced. The list in §4 is not getting shorter by being worked through. It will start getting shorter the day something other than a careful reader is checking.
