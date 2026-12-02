# TRD: Technical Requirements, SKU Tracker Phase 1

Companion to PRD.md. Says **how** the system is built: versions, libraries, structure, security, testing and deployment. It describes the stack that is already running (health check deployed on the VPS) and the additions needed for Phase 1.

---

## 1. Scale and constraints

| Item | Assumption |
|---|---|
| Users | Fewer than 50 (admin, QA, agency staff) |
| Articles | Up to about 5,000 in the first year |
| Work order items | Up to about 30,000 |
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
| service | All rules from `rules.md`, transactions, audit | Touch `req` or `res` |
| repository | Prisma queries only | Make decisions |

Transactions: a service opens `prisma.$transaction(async (tx) => ...)` and passes `tx` to repository functions. Approve and stage update (rule ITM-7) is the main case.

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
│  │  ├─ articles/       (stages live here)
│  │  └─ work-orders/    (items, deliver, approve, reject live here)
│  │     each: *.routes.js, *.controller.js, *.service.js,
│  │           *.repository.js, *.schema.js (zod)
│  ├─ rules/             stages.js (stage order and prerequisites, one place)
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

`src/rules/stages.js` holds the stage order and the prerequisite map. Services and the "computed state" code both read it, so the rule exists once.

Module ownership for two developers (see implementation plan): each module is owned by one person; `routes/index.js` and `schema.prisma` are shared and changed in small, quickly merged pull requests.

---

## 5. Frontend structure

```
frontend/
├─ src/
│  ├─ api/               client.js (fetch wrapper), one file per module
│  ├─ auth/              AuthProvider, ProtectedRoute, useAuth
│  ├─ components/        Our wrappers on MUI: StatusChip, StageCell, ConfirmDialog, ...
│  ├─ features/
│  │  ├─ articles/       tracker table, AddArticleModal, StageCell
│  │  ├─ workOrders/     list, AddWorkOrderModal, detail, ItemRow
│  │  └─ admin/          users, agencies
│  ├─ layouts/           AppLayout (MUI Drawer, sidebar by role)
│  ├─ pages/
│  ├─ lib/               formatDate (PKT), formatMoney
│  ├─ theme/             theme.js (MUI createTheme, default palette)
│  ├─ App.jsx  main.jsx
├─ index.html  vite.config.js
```

Rules for the frontend:

- It never decides a business rule. It shows the buttons listed in `allowedActions` and the stage `state` the API returns.
- Server data lives in TanStack Query, not in component state.
- The API base URL comes from `VITE_API_URL`.
- UI is built from MUI components with the **default theme**, wrapped in `ThemeProvider` and `CssBaseline`. No Tailwind and no second styling system. Layout uses `Box`, `Stack`, `Grid` and the `sx` prop.
- Colours come from the theme palette, never hard-coded hex values. Brand colours later mean editing `theme.js` only.
- The SKU Tracker uses the plain MUI `Table` (its stage cells are custom). `DataGrid` is not used.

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
| SEC-6 | Prisma queries only (no string-built SQL). The few raw queries use tagged templates with parameters. |
| SEC-7 | CORS restricted to configured origins in production. |
| SEC-8 | HTTPS only in production; HTTP redirects to HTTPS. |
| SEC-9 | PostgreSQL listens on localhost only; ports 5432 and the app port are closed to the internet (only 80 and 443 and SSH are open). |
| SEC-10 | Error responses never contain stack traces, SQL or file paths. |
| SEC-11 | Secrets exist only in `.env` on each machine. The database password that was shared in chat must be rotated before go-live. |
| SEC-12 | A non-root deploy user runs the app and owns the project folder. |
| SEC-13 | `npm audit` is reviewed monthly; fixes are applied on a branch, not with a blind `npm audit fix`. |

---

## 8. Performance requirements

| Item | Target |
|---|---|
| Tracker list (20 rows) | Under 300 ms server time at 5,000 articles |
| Single action (deliver, approve, create) | Under 500 ms |
| Approach | Fetch stages with the articles in one query (`include`), never one query per row; paginate every list |
| Indexes | As listed in `Database.md` section 5 |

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
| Unit | One test per rule ID that has logic (STG, WO, ITM, ACC) | vitest |
| Integration | Each endpoint with a test database: success, validation error, wrong role, wrong agency | vitest, supertest |
| Concurrency | Two parallel approvals of the same item: exactly one succeeds | vitest |
| Rollback | Approve fails when the stage update fails: item stays `submitted` | vitest |
| Manual | Full flow from article to Completed using the UI | checklist in the implementation plan |

The test database is separate from development and production. Tests clear and reseed it before each run. Minimum bar before merging: all tests pass and lint is clean.

---

## 11. Database operations

| Topic | Requirement |
|---|---|
| Migrations | Committed in `prisma/migrations`; `migrate dev` locally, `migrate deploy` on the server |
| Shadow database | `logo_user` needs `CREATEDB` for `migrate dev` locally only; removed on production |
| Shared development database | Avoid. Each developer uses a local Postgres; the VPS database is staging and production |
| Backups | `pg_dump` every night by cron to `/var/backups`, keep 14 days, copy to a second location weekly |
| Restore test | Restore a backup to a scratch database once before go-live |
| Seed | `prisma/seed.js` for development data only, never run in production |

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
- Branch names: `feature/<module>-<short-name>`, e.g. `feature/articles-stages`.
- Pull requests are small (about one day of work).
- Commit messages: `type: summary` (`feat:`, `fix:`, `chore:`, `docs:`).
- Shared files (`schema.prisma`, `routes/index.js`, shared components) are changed in tiny pull requests merged quickly, and the other developer is told first.
- `.env`, `node_modules`, build output are never committed.

---

## 14. Definition of done (any feature)

1. Matches `rules.md` and `ApiDesign.md`.
2. Tests for its rule IDs pass.
3. Lint and format clean.
4. Reviewed by the other developer.
5. Works on the VPS after deploy (health check and a manual pass of the feature).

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
| O2 | Links vs file upload | Upload would need storage (disk with backup, or object storage) |
