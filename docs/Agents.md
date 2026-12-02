# Agents.md: Instructions for AI coding agents

Read this file first, every session. It tells you what this project is, which documents decide what, and the rules you must not break. If a request conflicts with this file, say so and ask before acting.

---

## 1. Project in five lines

- **SKU Tracker** for LOGO, a footwear company. Phase 1 only.
- Tracks each shoe article through 6 stages (sample received, web shoot, AI shoot, sample returned, production received, live on Shopify).
- Admin assigns articles to an agency in a **Web Shoot Work Order (WSW)**; the agency delivers; **QA approval automatically sets stages 2 and 3**.
- Roles: `admin`, `qa`, `agency`. Agency users see only their own agency's data.
- Out of scope: social media work orders and tracker, agency ledger, dashboard, payments, file uploads.

## 2. Source of truth (in order)

| Question | Read |
|---|---|
| What is built and why | `PRD.md` |
| Screens and user flows | `App Flow.md` |
| Business rules and error codes | `rules.md` (**wins over every other doc on behaviour**) |
| Tables and constraints | `Database.md`, `prisma/schema.prisma` |
| Endpoints and JSON shapes | `ApiDesign.md` |
| Versions, structure, security, tests | `TRD.md` |
| Task order | `Implementation Plan.md` |
| Deploy | `DEPLOY_AND_STRUCTURE.md` |

If two documents disagree, follow `rules.md`, then `PRD.md` for scope, and tell the user about the conflict. Do not silently pick one. Do not invent a rule that is not written down: ask.

## 3. Stack (fixed)

Node.js 20, Express 5, Prisma **6** (`prisma-client-js`), PostgreSQL 16, ES Modules, zod, JWT, bcryptjs, pino, vitest, supertest. Frontend: React 18, Vite, React Router, TanStack Query, react-hook-form, Material UI (MUI) with its default theme.

Do not add a new framework, ORM or major library without asking. Do not upgrade Prisma to 7. Do not switch to TypeScript, CommonJS or Supabase, and do not add Tailwind or another styling system next to MUI.

## 4. Commands

Run from `backend/`:

```
npm run dev                       # nodemon src/server.js
npm test                          # vitest
npm run lint
npx prisma generate
npx prisma migrate dev --name x   # local only
npx prisma migrate deploy         # production only
```

The development database is on the VPS reached through an SSH tunnel on `127.0.0.1:5433`. If `/api/v1/health/ready` shows `database: down`, the tunnel is probably closed; tell the user, do not change the connection string.

Shell on the developer's machine is Windows PowerShell. Give PowerShell commands, not bash, for local steps (`New-Item`, `Get-Content`, not `touch`, `cat`).

## 5. Architecture rules (must follow)

1. Layers per module: `routes`, `controller`, `service`, `repository`, plus `schema` (zod).
2. **Business rules live only in services.** Controllers read the request, call one service function, send the response. Repositories only run Prisma queries and make no decisions.
3. Services never touch `req` or `res`.
4. Multi-step changes use `prisma.$transaction`, and the transaction client `tx` is passed down to repositories.
5. Stage order and prerequisites exist in one place: `src/rules/stages.js`. Import from it; never copy the order into another file.
6. Every state change writes an `audit_log` row in the same transaction.
7. New module means one new line in `src/routes/index.js` and nothing else outside the module.

## 6. Hard rules (never break)

| # | Rule |
|---|---|
| H1 | **Stages 2 and 3 are written only by the approve action** (`rules.md` ITM-7). No endpoint, script, seed or test helper sets them any other way, except test setup inside tests. |
| H2 | Approve and stage update happen in **one transaction** with the item row locked (`FOR UPDATE`). |
| H3 | Agency scope comes from the authenticated user's `agency_id`, never from query or body. Another agency's record returns **404**. |
| H4 | Role and agency are loaded from the database on every request. |
| H5 | Money is `Decimal` in the database and a **string with 2 decimals** in JSON. Never `float` or JSON number. |
| H6 | Overall article status and work order status are **derived**, never stored. |
| H7 | Never commit `.env`, secrets, `node_modules`, or build output. Never print secrets in logs or answers. |
| H8 | Never edit a migration that has been applied. Add a new one. |
| H9 | Never run `npx prisma migrate reset` or any destructive command against the VPS database. |
| H10 | Never run `npm audit fix` automatically; report vulnerabilities and propose a branch. |
| H11 | Never expose stack traces, SQL or file paths in API responses. |
| H12 | Never use string-built SQL. Raw queries use tagged templates with parameters. |
| H13 | Do not weaken a validation, permission check or constraint to make a test pass. Fix the cause. |
| H14 | Do not delete articles, work orders or items. Deactivate users and agencies instead. |

## 7. Code conventions

- ES Modules. Relative imports **must end in `.js`**: `import { x } from './x.js'`.
- Exports: routers and `app` are `export default`; everything else is named.
- File names: `articles.service.js`, `articles.routes.js`, and so on. Folders are kebab-case (`work-orders`).
- JSON is camelCase; database columns are snake_case via `@map`.
- Errors: `throw new AppError(message, status, code)` using codes from `rules.md` section 9. Response shape is `{ "error": { "code", "message" } }`; success is `{ "data": ... }`.
- Validate request shape with zod in `*.schema.js`; reject unknown fields.
- No `console.log` in committed code; use the pino logger.
- Dates are UTC in the database and API; the frontend formats to Asia/Karachi.
- Keep functions small. A service function does one use case (`approveItem`, `createWorkOrder`).

## 8. Frontend rules

- The frontend never decides a business rule. Show only the buttons in `allowedActions`, and render stages from the API's `state` (`done`, `available`, `locked`).
- Server data goes through TanStack Query; no copying API data into local state.
- Locked automatic stages show the lock icon and the tooltip from `App Flow.md`.
- The API base URL is `VITE_API_URL`. No hard-coded URLs.
- Build UI from MUI components using the default theme (`ThemeProvider`, `CssBaseline`). Use the `sx` prop for layout. No custom CSS frameworks.
- Never hard-code colours; use the theme palette. Status colours follow `UI-UX Design.md` section 4 (Chip colours).
- The SKU Tracker uses MUI `Table`, not `DataGrid`.

## 9. How to work

1. Read the relevant documents before writing code.
2. State your plan in a few lines, then implement the **smallest change** that does the task.
3. Write or update tests for every rule ID you touch (`rules.md` section 11). Rules with logic need tests before the work is done.
4. Run lint and tests before saying you are finished. Report what you ran and the result; if you could not run something, say so.
5. Prefer small pull requests (about one day of work). One module, one concern.
6. Shared files (`schema.prisma`, `src/routes/index.js`, shared components) are changed in tiny changes, and you tell the user so they can warn their teammate.
7. When something is unclear or two documents conflict, **ask one clear question** instead of guessing. List the options and your recommendation.
8. If you find a bug or gap in the documents, report it; do not hide it in code.

## 10. Known pitfalls in this project

| Pitfall | What to do |
|---|---|
| Password with `#` in `DATABASE_URL` | URL-encode it as `%23` |
| `prisma init` generates a newer generator (`prisma-client`, custom `output`) | Keep `provider = "prisma-client-js"` and no `output` |
| `prisma.config.ts` exists | Leave it as is; it loads `.env` for the Prisma CLI |
| `migrate dev` fails on shadow database | The DB user needs `CREATEDB` locally; do not grant it in production |
| Two developers on one database | Use a local Postgres for development |
| First request through the tunnel is slow (about 3 s) | Normal; not a bug |
| Node 24 on laptop vs 20 on server | Use Node 20 (`.nvmrc`) |
| Express 5 | Rejected promises in handlers are forwarded to the error handler, but keep the `try/catch` and `next(err)` pattern for consistency |

## 11. Definition of done

A task is done only when all are true:

1. Behaviour matches `rules.md` and `ApiDesign.md`.
2. Tests for the touched rule IDs exist and pass.
3. Lint is clean.
4. No secret, `.env` or build file is in the change.
5. The docs are updated if behaviour changed (and the user was told).
6. You summarised what changed, what you tested, and what is left.

## 12. Things to ask the user about before doing

- Anything that changes `rules.md`, the database schema, or an endpoint's shape.
- Adding a dependency.
- Anything touching the VPS, nginx, pm2, the production database or backups.
- Any Phase 2 feature (social, ledger, dashboard, uploads).
- Any open point listed in the documents (O1 to O7): do not decide it yourself.
