# TRD: Technical Requirements, SKU Tracker Phase 1

Companion to PRD.md. Says **how** the system is built: versions, libraries, structure, security, testing and deployment. It describes the stack that is already running (health check deployed on the VPS, first migration applied) and the additions needed for Phase 1.

**Aligned with migration `20261202090429_init_sku_tracker_sdd`.** The changes from the earlier version are in the module list (section 4), the rules file name, the testing requirements (section 10, which now covers a database trigger), and the risk list (section 15).

---

## 1. Scale and constraints

| Item | Assumption |
|---|---|
| Users | Fewer than 50 (LOGO staff and agency staff) |
| Articles | Up to about 5,000 in the first year |
| Work orders | Up to about 30,000 (one per article per category, so roughly 3 to 6 per article) |
| Traffic | A few requests per second at peak |
| Availability | Office hours, brief downtime acceptable |
| Hosting | One VPS: nginx, Node (pm2), PostgreSQL on the same machine |
| Team | Two full-stack developers, one shared git repository |
| Time zone | Stored in UTC, shown to users in Asia/Karachi (PKT) |

These numbers mean a single server and a single database are enough. No queues, caches or microservices.

---

## 2. Stack and versions

| Layer | Choice | Version | Note |
|---|---|---|---|
| Runtime | Node.js | **20 LTS**, pinned on laptops and VPS | Laptop currently runs 24 and the VPS runs 20; align them (`.nvmrc` with `20`) |
| Language | JavaScript, ES Modules | | `"type": "module"`, imports end in `.js` |
| Web framework | Express | 5.x | Already installed |
| ORM | Prisma | **6.x (pinned)**, client `prisma-client-js` | Do not upgrade to 7 without a planned migration |
| Database | PostgreSQL | 16 | Already on the VPS |
| Validation | zod | latest 3.x | Request shape validation |
| Auth | jsonwebtoken, bcryptjs | | bcryptjs is pure JS, installs cleanly on Windows; cost factor 12 |
| Rate limit | express-rate-limit | | Login route |
| Security headers | helmet | | Already installed |
| CORS | cors | | Restricted origins in production |
| Logging | pino, pino-http | | JSON logs |
| Tests | vitest, supertest | | |
| Lint and format | eslint, prettier | | Same config for backend and frontend |
| Frontend | React, Vite | React 18 | |
| Frontend routing/data | React Router, TanStack Query | | Query handles refetch and caching |
| Frontend forms | react-hook-form with zod | | Same rules shape as the backend |
| UI components and styling | Material UI (MUI): `@mui/material`, `@emotion/react`, `@emotion/styled`, `@mui/icons-material`, `@fontsource/roboto` | Latest stable at install time (check `npm view @mui/material version`) | Default theme, no Tailwind |
| Process manager | pm2 | | |
| Reverse proxy | nginx | | TLS via certbot |

Lock files (`package-lock.json`) are committed. Use `npm ci` on the server, never `npm install`.

---

## 3. Architecture

```
Browser (React)
   │  HTTPS
   ▼
nginx ──► Node/Express (pm2) ──► PostgreSQL 16
                │
          Prisma Client
```

Layering inside the backend (unchanged from the health module):

| Layer | Does | Must not |
|---|---|---|
| route | Maps URL and method to controller, attaches auth and validation middleware | Contain logic |
| controller | Reads request, calls one service function, sends response | Contain business rules or queries |
| service | All rules from `rules.md`, transactions | Touch `req` or `res` |
| repository | Prisma queries only | Make decisions |

Transactions: a service opens `prisma.$transaction(async (tx) => ...)` and passes `tx` to repository functions. The work order approve path (`rules.md` QA-3 to QA-6) is the main case.

**One rule lives in the database, not in a service.** The trigger `trg_work_orders_qa_approval_sync` writes article steps 2 and 3 when a work order's `qa_status` becomes `approved` (`Database.md` section 7). This is a deliberate exception to "all rules in the service layer", made because the write then cannot be bypassed by any client, script or direct SQL. Two consequences for the code:

1. The approve service must **not** write steps 2 or 3 itself, and must re-read the article after its own update to see what the trigger did.
2. The approve service **must** recompute `articles.overall_status`, because the trigger does not (`Database.md` gap G1).

Both are easy to get wrong and both are covered by required tests (section 10).

---

## 4. Backend structure

```
backend/
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed.js
├─ src/
│  ├─ config/            env.js, db.js
│  ├─ middlewares/       authenticate.js, requireRole.js, validate.js,
│  │                     rateLimit.js, notFound.js, errorHandler.js
│  ├─ modules/
│  │  ├─ health/
│  │  ├─ auth/
│  │  ├─ users/
│  │  ├─ agencies/
│  │  ├─ articles/       (steps live here)
│  │  └─ work-orders/    (create, approve, reject live here)
│  │     each: *.routes.js, *.controller.js, *.service.js,
│  │           *.repository.js, *.schema.js (zod)
│  ├─ rules/             steps.js (step order, prerequisites, overall status)
│  ├─ routes/index.js
│  ├─ utils/             AppError.js, pagination.js, money.js
│  ├─ app.js
│  └─ server.js
├─ tests/
│  ├─ unit/              rule tests per rules.md ID
│  └─ integration/       API tests against a test database
├─ .env  .env.example  .nvmrc
└─ package.json
```

`src/rules/steps.js` is the single place that knows the pipeline. It holds:

- the step order, keys and labels, and the manual/automatic flag (`rules.md` section 1)
- the prerequisite map (STEP-3, STEP-4)
- the column names for each step's boolean and timestamp, so no other file spells `step_2_web_shoot_received`
- `countDoneSteps(article)` and `overallStatusFor(doneCount)`, used by every write path (STEP-8, QA-5) and by the step-array builder in the read path

Having `overallStatusFor` in one function is what keeps the stored `overall_status` column honest: there is exactly one expression of the rule, and the nightly consistency check in `Database.md` section 5 verifies it against the data.

The category-to-step mapping (`web_shoot` → 2, `ai_web_shoot` → 3, `social_media` → none) also lives here, mirroring what the trigger does, so the API can tell the user what an approval will do without duplicating the mapping in a controller.

Module ownership for two developers (see implementation plan): each module is owned by one person; `routes/index.js` and `schema.prisma` are shared and changed in small, quickly merged pull requests.

---

## 5. Frontend structure

```
frontend/
├─ src/
│  ├─ api/               client.js (fetch wrapper), one file per module
│  ├─ auth/              AuthProvider, ProtectedRoute, useAuth
│  ├─ components/        Our wrappers on MUI: StatusChip, StepCell, ConfirmDialog, ...
│  ├─ features/
│  │  ├─ articles/       tracker table, AddArticleModal, StepCell
│  │  ├─ workOrders/     list, AddWorkOrderModal, detail
│  │  └─ admin/          users, agencies
│  ├─ layouts/           AppLayout (MUI Drawer, sidebar by role)
│  ├─ pages/
│  ├─ lib/               formatDate (PKT)
│  ├─ theme/             theme.js (MUI createTheme, default palette)
│  ├─ App.jsx  main.jsx
├─ index.html  vite.config.js
```

Rules for the frontend:

- It never decides a business rule. It shows the buttons listed in `allowedActions`, the step `state` the API returns, and the `can.*` flags from `/auth/me`. It never branches on the role string for QA actions (open decision Q1).
- `overallStatus` and `progress` are displayed as the API returns them, never recomputed from the step chips. The column is stored, so a local recount can disagree with the server and hide a write-path bug.
- Server data lives in TanStack Query, not in component state.
- The API base URL comes from `VITE_API_URL`.
- UI is built from MUI components with the **default theme**, wrapped in `ThemeProvider` and `CssBaseline`. No Tailwind and no second styling system. Layout uses `Box`, `Stack`, `Grid` and the `sx` prop.
- Colours come from the theme palette, never hard-coded hex values. Brand colours later mean editing `theme.js` only.
- The SKU Tracker uses the plain MUI `Table` (its step cells are custom). `DataGrid` is not used.

---

## 6. Configuration

All settings come from environment variables, validated at startup by `config/env.js` (the server refuses to start if a required one is missing).

| Variable | Example | Notes |
|---|---|---|
| `NODE_ENV` | `production` | |
| `PORT` | `5000` | Check the VPS for a free port |
| `DATABASE_URL` | `postgresql://user:pass%23@127.0.0.1:5432/logo_tracker` | Special characters URL-encoded. Laptop through the tunnel uses port 5433 |
| `JWT_SECRET` | 32+ random bytes | Different per environment |
| `JWT_EXPIRES_IN` | `12h` | |
| `CORS_ORIGINS` | `https://app.example.com` | Comma separated |
| `LOG_LEVEL` | `info` | |

`.env` is never committed; `.env.example` lists names only.

---

## 7. Security requirements

| # | Requirement |
|---|---|
| SEC-1 | Passwords are hashed with bcrypt (cost 12). Plain passwords are never stored or logged. |
| SEC-2 | Every route except login and health requires a valid token and passes through `requireRole`. |
| SEC-3 | Role and agency are read from the database on each request. |
| SEC-4 | Login is rate limited (10 attempts per 15 minutes per IP and email). |
| SEC-5 | All input is validated with zod; unknown fields are rejected. |
| SEC-6 | Prisma queries only (no string-built SQL). The few raw queries — the `SELECT ... FOR UPDATE` row lock in QA-6, and the consistency check — use tagged templates with parameters. |
| SEC-7 | CORS restricted to configured origins in production. |
| SEC-8 | HTTPS only in production; HTTP redirects to HTTPS. |
| SEC-9 | PostgreSQL listens on localhost only; ports 5432 and the app port are closed to the internet (only 80 and 443 and SSH are open). |
| SEC-10 | Error responses never contain stack traces, SQL or file paths. |
| SEC-11 | Secrets exist only in `.env` on each machine. The database password that was shared in chat must be rotated before go-live. |
| SEC-12 | A non-root deploy user runs the app and owns the project folder. |
| SEC-13 | `npm audit` is reviewed monthly; fixes are applied on a branch, not with a blind `npm audit fix`. |
| SEC-14 | Steps 2 and 3 are writable only through the trigger. No API route, seed or admin script may set those six columns. Enforced by review and by the test for `rules.md` STEP-1; **not** enforced by a database constraint, which is the residual risk R7. |
| SEC-15 | The rejection reason is written to the application log because no column stores it (`rules.md` QA-12). It is the one request field that is deliberately logged, so it must be logged as a named field and never as the whole request body. |

---

## 8. Performance requirements

| Item | Target |
|---|---|
| Tracker list (20 rows) | Under 300 ms server time at 5,000 articles |
| Single action (approve, create) | Under 500 ms |
| Approach | The steps are columns on the article, so the tracker is a single-table paginated query with no join. The `setBy` link on steps 2 and 3 needs the article's work orders, so fetch them with `include` for the page's articles in one query — never one query per row |
| Indexes | As listed in `Database.md` section 6, including the two that are **not yet created** (`work_orders(qa_status)`, `articles(overall_status)`) and are needed before the 300 ms target holds at 5,000 articles |

Denormalising the steps onto `articles` made the tracker read cheaper than the old stage-table design. It made every write more expensive in care rather than time: each one must also recompute `overall_status` (`rules.md` STEP-8).

The very first request after the SSH tunnel opens is slow (about 3 seconds in testing). This is a development-only effect and does not apply on the VPS.

---

## 9. Error handling and logging

- Services throw `AppError(message, status, code)`. The global handler turns them into the standard error JSON.
- Unknown errors become 500 with a generic message; the real error is logged with pino.
- Each request log line has method, path, status, duration and user id. Request bodies and tokens are never logged.
- pm2 keeps the logs; rotate them with `pm2-logrotate`.

---

## 10. Testing requirements

| Level | What | Tool |
|---|---|---|
| Unit | One test per rule ID that has logic (STEP, WO, QA, ACC) | vitest |
| Integration | Each endpoint with a test database: success, validation error, wrong role, wrong agency | vitest, supertest |
| **Trigger** | The database behaviour in `Database.md` section 7, against a real PostgreSQL | vitest with a test database |
| Concurrency | Two parallel approvals of the same work order: exactly one succeeds | vitest |
| Rollback | Approve rolls back fully when a later statement in the transaction fails: `qa_status` and the article step both revert | vitest |
| Consistency | After every write path, `overall_status` matches the step booleans | vitest |
| Manual | Full flow from article to Done using the UI | checklist in the implementation plan |

The test database is separate from development and production. Tests clear and reseed it before each run. Minimum bar before merging: all tests pass and lint is clean.

### The trigger must be tested against a real database

`trg_work_orders_qa_approval_sync` is the one rule that is not JavaScript, so a mocked or in-memory Prisma client will pass while production fails. These cases need a real PostgreSQL with the migration applied:

| Case | Expected | Rule |
|---|---|---|
| Approve a `web_shoot` order | `step_2_web_shoot_received` true, timestamp set | QA-3 |
| Approve an `ai_web_shoot` order | `step_3_ai_shoot_received` true | QA-3 |
| Approve a `social_media` order | No step changes | QA-7 |
| Approve twice | The original step timestamp is kept | QA-9 |
| `rejected` → `approved` | The step is still set | QA-14 |
| **Insert** a row with `qa_status = 'approved'` | **No step is set** — this is gap G2, and the test exists to document it, not to pass by accident | `Database.md` G2 |
| Force a failure after the work order update | Both the work order and the article revert | QA-3 |
| Any approval | `articles.overall_status` is correct afterwards | QA-5 |

The G2 case is the one most likely to bite: a seed script or data import that inserts approved work orders produces articles whose steps never move. Assert the current behaviour so that if a later migration adds an `AFTER INSERT` trigger, the test fails and is updated deliberately.

---

## 11. Database operations

| Topic | Requirement |
|---|---|
| Migrations | Committed in `prisma/migrations`; `migrate dev` locally, `migrate deploy` on the server. `20261202090429_init_sku_tracker_sdd` is applied and must never be edited |
| Raw SQL in migrations | Written to be re-runnable (`CREATE OR REPLACE`, `DROP ... IF EXISTS`), appended after the Prisma-generated statements |
| Trigger verification | After every `migrate deploy`, confirm the trigger exists (`Database.md` section 7 has the query). A migration that silently loses it would break steps 2 and 3 with no error |
| Shadow database | `logo_user` needs `CREATEDB` for `migrate dev` locally only; removed on production |
| Shared development database | Avoid. Each developer uses a local Postgres; the VPS database is staging and production |
| Backups | `pg_dump` every night by cron to `/var/backups`, keep 14 days, copy to a second location weekly. `pg_dump` includes the trigger function; a `--data-only` dump does not |
| Restore test | Restore a backup to a scratch database once before go-live, and check the trigger is present in the restored copy |
| Consistency check | Nightly: the `overall_status` query in `Database.md` section 5. A non-zero count is a bug report, not a repair job |
| Seed | `prisma/seed.js` for development data only, never run in production. It must insert work orders as `pending` and then update them to `approved`, or the trigger never fires (`Database.md` G2) |

---

## 12. Deployment

Detailed steps are in `DEPLOY_AND_STRUCTURE.md`. Summary:

1. Push to GitHub `main` through pull requests.
2. On the VPS: `git pull`, `npm ci`, `npx prisma generate`, `npx prisma migrate deploy`, `pm2 restart sku-api`.
3. Frontend: `npm run build` locally or on the VPS; nginx serves the `dist` folder and proxies `/api` to the backend.
4. Same domain for frontend and API (`/api`) avoids CORS problems.
5. Health check: `GET /api/v1/health/ready` after every deploy.

Environments: **local** (each developer), **production** (VPS). A staging copy on the same VPS (different port and database) is recommended before real users arrive.

---

## 13. Git workflow for two developers

- `main` is protected: changes only through pull requests, reviewed by the other developer.
- Branch names: `feature/<module>-<short-name>`, e.g. `feature/articles-steps`.
- Pull requests are small (about one day of work).
- Commit messages: `type: summary` (`feat:`, `fix:`, `chore:`, `docs:`).
- Shared files (`schema.prisma`, `routes/index.js`, shared components) are changed in tiny pull requests merged quickly, and the other developer is told first.
- `.env`, `node_modules`, build output are never committed.

---

## 14. Definition of done (any feature)

1. Matches `rules.md` and `ApiDesign.md`.
2. Tests for its rule IDs pass. If it touches an article step or a QA decision, the trigger tests in section 10 pass against a real database.
3. Any write that can change a step leaves `overall_status` consistent, proven by a test.
4. Lint and format clean.
5. Reviewed by the other developer.
6. Works on the VPS after deploy (health check and a manual pass of the feature).

---

## 15. Risks and open points

| # | Risk or point | Mitigation |
|---|---|---|
| R1 | Node version mismatch (24 on laptop, 20 on VPS) | `.nvmrc` and `engines` in `package.json` |
| R2 | Two developers on one database | Local Postgres each, VPS only for staging and production |
| R3 | Database password shared in chat | Rotate before go-live |
| R4 | Prisma 7 changes the client setup | Stay on 6 until planned |
| R5 | No realtime | Polling every 30 seconds; add server-sent events later if needed |
| R6 | Single VPS is a single point of failure | Nightly backups with a tested restore |
| **R7** | **Nothing stops the API writing steps 2 and 3 directly.** The old design had the stage row's `source` column and a CHECK; the migrated schema has neither, so the "one writer" rule is review plus one test | Test for STEP-1; add a `BEFORE UPDATE` guard trigger in a later migration if the rule is ever broken in practice |
| **R8** | **`overall_status` is stored and can drift** from the step columns if any write path forgets STEP-8, including the approve path, where the trigger does not do it | `overallStatusFor` in one file; a test per write path; the nightly consistency check |
| **R9** | **The trigger is invisible in the Prisma schema.** A developer reading `schema.prisma` sees no sign that steps 2 and 3 are written elsewhere | Documented in `Database.md` section 7, `Agents.md` H1, and a comment in the schema mirror; verified after each deploy |
| **R10** | **No `reject_reason`, no `submitted` state, no audit log**, so three documented Phase 1 flows are only partly buildable | Listed in `PRD.md` section 13 as owner decisions O2, O3 and O9; the UI names the gaps rather than hiding them |
| **R11** | Work order code generation has no mechanism now that `counters` is gone | Decide O8 before the work order module; a Postgres sequence is the recommendation (`rules.md` WO-7) |
| O2 | Links vs file upload | Upload would need storage (disk with backup, or object storage) |
