# Agents.md: Instructions for AI coding agents

Read this file first, every session. It tells you what this project is, which documents decide what, and the rules you must not break. If a request conflicts with this file, say so and ask before acting.

**Current state:** backend boilerplate (health check) plus the applied first migration `20261202090429_init_sku_tracker_sdd`. No feature modules are built yet. The frontend does not exist yet.

---

## 1. Project in five lines

- **SKU Tracker** for LOGO, a footwear company. Phase 1 only.
- Tracks each shoe article through 6 steps (sample received, web shoot, AI shoot, sample returned, production received, live on Shopify), stored as 6 boolean + 6 timestamp **columns on `articles`**.
- A **work order** assigns one article to one agency in one category (`web_shoot`, `ai_web_shoot`, `social_media`). **QA approval automatically sets steps 2 and 3, via a database trigger.**
- Roles: `admin`, `editor`, `viewer`. A user with `agency_id` set is external and sees only their own agency's data.
- Out of scope: Social Media Tracker screen, agency ledger, dashboard, payments, pricing, file uploads, audit history.

## 2. Source of truth (in order)

| Question | Read |
|---|---|
| What is built and why | `PRD.md` |
| Screens and user flows | `App Flow.md` |
| Business rules and error codes | `rules.md` (**wins over every other doc on behaviour**) |
| Tables, constraints, **and the QA trigger** | `Database.md` (section 7 for the trigger), `backend/prisma/schema.prisma` |
| Endpoints and JSON shapes | `ApiDesign.md` |
| Versions, structure, security, tests | `TRD.md` |
| How the existing backend works | `Backend Flow.md` |
| Task order | `Implementation Plan.md` |
| Deploy | `DEPLOY_AND_STRUCTURE.md` (not in `docs/`; ask the user for it) |

If two documents disagree, follow `rules.md`, then `PRD.md` for scope, and tell the user about the conflict. Do not silently pick one. Do not invent a rule that is not written down: ask.

**`docs/schema.prisma` is a read-only mirror** of the backend's schema, kept so the documents can be read on their own. The backend copy is authoritative. Never edit the mirror as a way of changing the schema.

## 3. The migration changed the data model. Know this before you write code.

Migration `20261202090429_init_sku_tracker_sdd` replaced an earlier, more normalised design. If you have read an older draft, or you are reasoning from the general shape of such an app, these are the facts:

| It is **not** | It **is** |
|---|---|
| an `article_stages` table | 12 step columns on `articles` |
| a derived overall status | a **stored** `articles.overall_status` column that every write must maintain |
| a `work_order_items` table | one `work_orders` row = one article + one category |
| roles `admin`, `qa`, `agency` | roles `admin`, `editor`, `viewer` |
| service code that sets steps 2 and 3 | a database trigger that sets them |
| statuses `in_progress` / `completed` | `pending` / `done` |

And these things **do not exist** anywhere in the schema. Do not write code, tests, seeds or UI that assumes them:

`price`, `shoe_size`, `colour`, `delivery_link`, `delivered_at`, `delivered_by`, `reject_reason`, a `submitted` status, the `counters` table, the `audit_log` table, a per-step actor, a link from a step to the work order that set it.

`PRD.md` section 13 and `Database.md` section 10 list what each omission costs. If a task needs one of them, **say so and ask** — the answer may be a new migration, and that is the user's decision.

## 4. Stack (fixed)

Node.js 20, Express 5, Prisma **6** (`prisma-client-js`), PostgreSQL 16, ES Modules, zod, JWT, bcryptjs, pino, vitest, supertest. Frontend: React 18, Vite, React Router, TanStack Query, react-hook-form, Material UI (MUI) with its default theme.

Do not add a new framework, ORM or major library without asking. Do not upgrade Prisma to 7. Do not switch to TypeScript, CommonJS or Supabase, and do not add Tailwind or another styling system next to MUI.

## 5. Commands

Run from `backend/`:

```
npm run dev                       # nodemon src/server.js
npm test                          # vitest
npm run lint
npm run prisma:generate
npx prisma migrate dev --name x   # local only
npx prisma migrate deploy         # production only
```

The development database is on the VPS reached through an SSH tunnel on `127.0.0.1:5433`. If `/api/v1/health/ready` shows `database: down`, the tunnel is probably closed; tell the user, do not change the connection string.

Shell on the developer's machine is Windows PowerShell. Give PowerShell commands, not bash, for local steps (`New-Item`, `Get-Content`, not `touch`, `cat`).

## 6. Architecture rules (must follow)

1. Layers per module: `routes`, `controller`, `service`, `repository`, plus `schema` (zod).
2. **Business rules live only in services** — except the steps 2 and 3 write, which is the trigger's (rule 8 below). Controllers read the request, call one service function, send the response. Repositories only run Prisma queries and make no decisions.
3. Services never touch `req` or `res`.
4. Multi-step changes use `prisma.$transaction`, and the transaction client `tx` is passed down to repositories.
5. Step order, prerequisites, column names, the category-to-step mapping, and `overallStatusFor` exist in one place: `src/rules/steps.js`. Import from it; never copy any of it, and never spell a step column name in another file.
6. Every write that can change a step **must recompute `articles.overall_status` in the same transaction** (`rules.md` STEP-8). The column is stored. Skipping this produces a wrong tracker and no error.
7. New module means one new line in `src/routes/index.js` and nothing else outside the module.
8. The approve path updates `work_orders.qa_status` and lets the trigger set the article step. It must then **re-read the article** inside the transaction to see the trigger's write, and recompute `overall_status` itself — the trigger does not (`Database.md` gap G1).

## 7. Hard rules (never break)

| # | Rule |
|---|---|
| H1 | **Steps 2 and 3 are written only by `trg_work_orders_qa_approval_sync`** (`Database.md` section 7). No endpoint, service, script, seed or test helper sets `step_2_*` or `step_3_*`, except inside test setup that is explicitly testing those columns. |
| H2 | The approve path locks the work order row (`FOR UPDATE`) at the start of its transaction, so two approvals cannot both succeed. |
| H3 | Agency scope comes from the authenticated user's `agency_id`, never from query or body. Another agency's record returns **404**, not 403. |
| H4 | Role and agency are loaded from the database on every request. |
| H5 | **`overall_status` is stored.** Never read it as if it were computed, never recompute it in the frontend, and never change a step without recomputing it server-side. |
| H6 | Never insert a work order with `qa_status = 'approved'`. The trigger is `AFTER UPDATE` only and will not fire (`Database.md` gap G2). Insert as `pending`, then update. |
| H7 | Never commit `.env`, secrets, `node_modules`, or build output. Never print secrets in logs or answers. |
| H8 | **Never edit a migration that has been applied**, including `20261202090429_init_sku_tracker_sdd`. Add a new one. |
| H9 | Never run `npx prisma migrate reset`, `migrate dev`, or any destructive command against the VPS database. |
| H10 | Never run `npm audit fix` automatically; report vulnerabilities and propose a branch. |
| H11 | Never expose stack traces, SQL or file paths in API responses. |
| H12 | Never use string-built SQL. Raw queries use tagged templates with parameters. |
| H13 | Do not weaken a validation, permission check or constraint to make a test pass. Fix the cause. |
| H14 | Do not delete articles, work orders, users or agencies. Deactivate users and agencies instead. Deleting an article cascades to its work orders. |
| H15 | **Do not invent a column.** If a task needs `price`, `reject_reason`, a delivery field, an audit row or a per-step actor, stop and tell the user it does not exist (section 3). Do not store it in a JSON blob, a comment field or the log as a workaround without being asked. |
| H16 | Do not claim a step changed when it did not. Approving a `social_media` work order moves nothing (`rules.md` QA-7). |
| H17 | Do not show a person's name against an individual step. Only the article's last writer is stored (`rules.md` AUD-4). |

## 8. Code conventions

- ES Modules. Relative imports **must end in `.js`**: `import { x } from './x.js'`.
- Exports: routers and `app` are `export default`; everything else is named.
- File names: `articles.service.js`, `workOrders.routes.js`, and so on. Folders are kebab-case (`work-orders`).
- JSON is camelCase; database columns are snake_case via `@map`.
- Errors: `throw new AppError(message, status, code)` using codes from `rules.md` section 10. Response shape is `{ "error": { "code", "message" } }`; success is `{ "data": ... }`.
- Validate request shape with zod in `*.schema.js`; reject unknown fields with `.strict()`.
- No `console.log` in committed code; use the pino logger.
- Dates are UTC in the database and the API; the frontend formats to Asia/Karachi.
- Keep functions small. A service function does one use case (`approveWorkOrder`, `createWorkOrders`, `setStep`).
- Rule IDs in tests and comments use the current names: `STEP-*`, `WO-*`, `QA-*`, `ACC-*`, `ART-*`, `AUD-*`. The old `STG-*` and `ITM-*` IDs are mapped in `rules.md` section 12 — do not use them in new code.

## 9. Frontend rules

- The frontend never decides a business rule. Show only the buttons in `allowedActions`, render steps from the API's `state` (`done`, `available`, `locked`, `automatic`), and take permissions from the `can.*` flags on `/auth/me`.
- **Never branch on `role === 'admin'` for QA actions.** Who may approve is open decision Q1 (`rules.md` section 2); read `can.decideQa`.
- **"External agency user" is `agencyId !== null`, not a role.** There is no `agency` role any more.
- Display `overallStatus` and `progress` exactly as the API returns them. Never recount the step chips.
- Server data goes through TanStack Query; no copying API data into local state.
- Locked and automatic steps show the lock icon and the tooltip from `App Flow.md`.
- The API base URL is `VITE_API_URL`. No hard-coded URLs.
- Build UI from MUI components using the default theme (`ThemeProvider`, `CssBaseline`). Use the `sx` prop for layout. No custom CSS frameworks.
- Never hard-code colours; use the theme palette. Status colours follow `UI-UX Design.md` section 4.
- The SKU Tracker uses MUI `Table`, not `DataGrid`.
- Where a capability is missing, use the "in this version" copy from `UI-UX Design.md` section 7. Do not build a control whose input is silently discarded.

## 10. How to work

1. Read the relevant documents before writing code. For anything touching steps or QA, that includes `Database.md` section 7.
2. State your plan in a few lines, then implement the **smallest change** that does the task.
3. Write or update tests for every rule ID you touch (`rules.md` section 13). Trigger behaviour needs integration tests against a real PostgreSQL, not mocks.
4. Run lint and tests before saying you are finished. Report what you ran and the result; if you could not run something, say so.
5. Prefer small pull requests (about one day of work). One module, one concern.
6. Shared files (`schema.prisma`, `src/routes/index.js`, `src/rules/steps.js`, shared components) are changed in tiny changes, and you tell the user so they can warn their teammate.
7. When something is unclear or two documents conflict, **ask one clear question** instead of guessing. List the options and your recommendation.
8. If you find a bug or gap in the documents, report it; do not hide it in code.
9. If a task is impossible on the current schema, say which column is missing and what the migration would be. Do not deliver a half-feature that looks whole.

## 11. Known pitfalls in this project

| Pitfall | What to do |
|---|---|
| **The trigger is invisible in the code** | Nothing in `schema.prisma` or any service shows that steps 2 and 3 are written. `Database.md` section 7 is the only description. Read it before concluding a step "never gets set". |
| **`overall_status` looks derived but is stored** | A read that disagrees with the ticks means a write path forgot STEP-8. Fix the write, do not mask the read. |
| **Seeding approved work orders does nothing** | `AFTER UPDATE` only (H6). Insert `pending`, then update. |
| **`pending` means two different things** | `articles.overall_status = 'pending'` is "in progress". `work_orders.qa_status = 'pending'` is "awaiting QA". Never print the raw value. |
| Work order code generation | The `counters` table is gone and nothing replaced it. Open point O8; a Postgres sequence is the recommendation (`rules.md` WO-7). Ask before implementing something else. |
| Password with `#` in `DATABASE_URL` | URL-encode it as `%23` |
| `prisma init` generates a newer generator (`prisma-client`, custom `output`) | Keep `provider = "prisma-client-js"` and no `output` |
| `prisma.config.ts` exists | Leave it as is; it loads `.env` for the Prisma CLI |
| `migrate dev` fails on the shadow database | The DB user needs `CREATEDB` locally; do not grant it in production |
| Two developers on one database | Use a local Postgres for development |
| First request through the tunnel is slow (about 3 s) | Normal; not a bug |
| Node 24 on laptop vs 20 on server | Use Node 20 (`.nvmrc`) |
| Express 5 | Rejected promises in handlers are forwarded to the error handler, but keep the `try/catch` and `next(err)` pattern for consistency |

## 12. Definition of done

A task is done only when all are true:

1. Behaviour matches `rules.md` and `ApiDesign.md`.
2. Tests for the touched rule IDs exist and pass. Step and QA work has trigger tests against a real database.
3. Any write that can change a step leaves `overall_status` consistent, proven by a test.
4. Lint is clean.
5. No secret, `.env` or build file is in the change.
6. The docs are updated if behaviour changed, and the user was told.
7. You summarised what changed, what you tested, and what is left.

## 13. Things to ask the user about before doing

- Anything that changes `rules.md`, the database schema, or an endpoint's shape.
- **Any new migration.** Several are recommended in `Database.md` section 8, but none has been approved.
- Adding a dependency.
- Anything touching the VPS, nginx, pm2, the production database or backups.
- Any Phase 2 feature (Social Media Tracker, ledger, dashboard, uploads).
- **Open decision Q1** (who may approve) and open points O1 to O10: do not decide them yourself. They are listed in `PRD.md` section 10 and `rules.md` section 11.
- Anything that needs a column listed as missing in section 3.
