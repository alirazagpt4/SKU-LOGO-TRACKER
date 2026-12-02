# Implementation Plan: SKU Tracker, Phase 1

Two developers, **Dev A** and **Dev B**, working on one repository. Plan is built in vertical slices: each task goes from database to screen. Time estimates are rough (full working days per person) and should be revised after Phase 0.

Rule IDs (STG, WO, ITM, ACC) refer to `rules.md`. Endpoint numbers refer to `ApiDesign.md`.

---

## 1. Principles

1. Build the riskiest rule first: **approve plus stage update in one transaction** (ITM-7). Everything else is routine.
2. One owner per module. Shared files (`schema.prisma`, `src/routes/index.js`, shared UI components) are changed in tiny pull requests.
3. The backend is tested before the screen is built; screens are built against the API contract.
4. Every phase ends with a demo of something that works end to end.
5. Nothing from Phase 2 of the product (social, ledger, dashboard, uploads) is built here.

---

## 2. Overview

| Phase | Goal | Estimate | Milestone |
|---|---|---|---|
| 0 | Foundation finished | 2 to 3 days | M0: schema migrated, tests run, frontend shell runs |
| 1 | Login, admin data, articles and stages | 5 days | M1: admin creates articles and moves stages 1, 4, 5, 6 |
| 2 | Work orders and QA approval | 5 to 6 days | M2: QA approval sets stages 2 and 3 |
| 3 | Integration, roles, screens complete | 4 days | M3: full flow works for all three roles |
| 4 | Hardening, deploy, acceptance | 3 to 4 days | M4: live on the VPS and accepted by the owner |

Total about 4 weeks with two people. Waiting for owner decisions is the main schedule risk (section 8).

---

## 3. Phase 0: Foundation

Already done: VPS database, SSH tunnel, Express app, health check, deployed on the VPS, git repository.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| 0.1 | Add `.nvmrc` (20) and `engines`; align laptops to Node 20 | A | | `node -v` shows 20 on both laptops |
| 0.2 | Each developer installs local PostgreSQL 16 and creates `logo_tracker_dev` | A and B | | `psql` login works; `.env` points to it |
| 0.3 | Replace `schema.prisma` with the Phase 1 schema; create first migration with the raw SQL from `Database.md` section 6 | A | 0.2 | `migrate dev` succeeds; constraints exist |
| 0.4 | Seed script (admin, qa, 2 agencies and agency users, 8 articles, 2 work orders) | A | 0.3 | `npm run seed` gives demo data |
| 0.5 | Install zod, jsonwebtoken, bcryptjs, express-rate-limit, pino, vitest, supertest, eslint, prettier | A | | Scripts `test`, `lint`, `format` work |
| 0.6 | Config additions: `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGINS`, `LOG_LEVEL`; `.env.example` | A | 0.5 | Server refuses to start if missing |
| 0.7 | Test setup: separate test database, reset and seed before test run | A | 0.3, 0.5 | `npm test` runs a sample test |
| 0.8 | Frontend scaffold: Vite, React, MUI (`ThemeProvider`, `CssBaseline`, default theme), Router, TanStack Query, API client, app layout with MUI Drawer sidebar | B | | `npm run dev` shows empty layout |
| 0.9 | Shared wrappers on MUI: `StatusChip`, `StageCell` (5 states), `ConfirmDialog`, `PageHeader`, empty and loading states | B | 0.8 | Components shown on a test page |
| 0.10 | Both read all docs; list any disagreement | A and B | | Written list sent to the owner |
| 0.11 | Root `Agents.md` and `docs/` folder committed | A | | Files in the repository |

**M0:** `npm test` passes, migration applies on a clean database, frontend shell runs.

---

## 4. Phase 1: Auth, admin data, articles and stages

Run in parallel.

### Dev B: auth and admin

| ID | Task | Endpoints | Rules | Done when |
|---|---|---|---|---|
| 1.1 | Password hashing, JWT issue and verify, `authenticate`, `requireRole` middlewares | | ACC-1, SEC-2, SEC-3 | Unit tests pass |
| 1.2 | Login and me, with rate limit | 2, 3 | SEC-4 | Wrong password gives 401; 11th attempt gives 429 |
| 1.3 | Agencies CRUD | 4, 5, 6 | ACC-5 | Tests for admin-only |
| 1.4 | Users CRUD | 7, 8, 9 | ACC-6 | Agency user without agency is rejected |
| 1.5 | Frontend: login page, `AuthProvider`, `ProtectedRoute`, sidebar by role | | | Each role sees its own menu |
| 1.6 | Frontend: admin screens for users and agencies | | | Admin can create an agency user |

### Dev A: articles and stages

| ID | Task | Endpoints | Rules | Done when |
|---|---|---|---|---|
| 1.7 | `src/rules/stages.js` (order, automatic flag, prerequisites) | | STG-1 to STG-7 | Unit tests for every prerequisite and undo case |
| 1.8 | Create article with 6 stages | 11 | ART-1 to ART-4 | Duplicate SKU gives 409; 6 stage rows exist |
| 1.9 | List articles with stages, derived status, `state` per stage, search, filter, pagination | 10 | | One query per page, not per row |
| 1.10 | Article detail and edit | 12, 13 | | |
| 1.11 | Set and undo manual stage | 14 | STG-1 to STG-9 | Setting stage 2 returns 403 `STAGE_AUTOMATIC` |
| 1.12 | Audit writing helper and article history | 15 | AUD-1 | Every stage change appears in history |
| 1.13 | Frontend: SKU Tracker table, stage cells, Add Article dialog | | | Follows `UI-UX Design.md`; locked stages show lock and tooltip |

**M1:** admin logs in, creates SH-2010, marks stage 1, sees stages 2 and 3 locked with the tooltip, and stages 4 to 6 unlock only in order.

---

## 5. Phase 2: Work orders and QA approval

| ID | Task | Owner | Endpoints | Rules | Done when |
|---|---|---|---|---|---|
| 2.1 | **Approve, reject, deliver services** with transaction and row lock | A | 20, 21, 22 | ITM-1 to ITM-12 | Tests: approve sets stage; rollback on failure; two parallel approvals, one succeeds |
| 2.2 | Create work order with counter, items, ready-article check | B | 17 | WO-1 to WO-8 | Two parallel creations give different codes; failed creation burns no code |
| 2.3 | List and detail with `allowedActions` and derived status | B | 16, 18 | ACC-2, ACC-3 | Agency sees only own; other agency's order gives 404 |
| 2.4 | Edit pending or rejected item | B | 19 | WO-9 | Edit after submit gives 409 |
| 2.5 | QA queue list | A | 23 | | Only submitted items for QA |
| 2.6 | `readyForWorkOrder` filter on articles | A | 10 | WO-4, WO-5 | Only eligible articles returned |
| 2.7 | Frontend: Work Orders list, Add Work Order modal | B | | | Not-ready articles disabled with message |
| 2.8 | Frontend: Work Order detail with item rows and action buttons from `allowedActions` | A | | | Agency delivers, QA approves or rejects |

Note: task 2.1 can start from the seed data before 2.2 is finished.

**M2:** QA approves a Web Shoot item and stage 2 turns Done with the QA user and date; same for AI Shoot and stage 3.

---

## 6. Phase 3: Integration and completeness

| ID | Task | Owner | Done when |
|---|---|---|---|
| 3.1 | Agency view of SKU Tracker limited to its articles (read-only) | A | ACC-4 test passes |
| 3.2 | Tracker auto-refresh (30 seconds and after actions) | B | A QA approval appears on another open tracker within 30 seconds |
| 3.3 | Reject flow in UI: reason dialog, agency sees reason, redeliver | A | Full reject then redeliver then approve works |
| 3.4 | Empty states, error messages from `App Flow.md` section 5, loading states | B | Every listed message shown |
| 3.5 | Integration tests for every endpoint: success, validation, wrong role, wrong agency | A and B | Suite passes |
| 3.6 | Review all open points; apply owner decisions | A and B | Docs and code updated |
| 3.7 | Cross review: each developer reviews and runs the other's module | A and B | Written notes, fixes merged |
| 3.8 | Pre-launch pass of `rules.md` section 11 tests | A | All present and passing |

**M3:** the end-to-end scenario in section 9 passes for admin, QA and agency.

---

## 7. Phase 4: Hardening, deploy, acceptance

| ID | Task | Owner | Done when |
|---|---|---|---|
| 4.1 | Rotate the database password; remove `CREATEDB`; update VPS `.env` | A | Old password no longer works |
| 4.2 | Create a non-root deploy user and move the app under it | A | pm2 runs as that user |
| 4.3 | Restrict CORS; confirm `ufw` rules (only SSH, 80, 443) | A | Port 5432 and app port closed from outside |
| 4.4 | Nightly `pg_dump`, 14 day retention, copy off server; test a restore | A | Restore to a scratch database succeeds |
| 4.5 | Staging copy on the VPS (separate port and database) | B | Same release deployed to staging first |
| 4.6 | Frontend production build served by nginx, `/api` proxied, TLS | B | App loads over HTTPS |
| 4.7 | pm2 startup on reboot and log rotation | A | Server reboot brings the app back |
| 4.8 | Performance check: seed 5,000 articles, tracker list under 300 ms | A | Measured and recorded |
| 4.9 | Create real users and agencies; load real articles | Owner with A | Real data present |
| 4.10 | Acceptance session with the owner using section 9 | A and B | Owner signs off |
| 4.11 | Tag release `v1.0.0` | A | Tag exists; deployment from the tag |

**M4:** live on the VPS, accepted.

---

## 8. Owner decisions needed and when

| Decision | Needed before | Default if no answer |
|---|---|---|
| A2: Web and AI items always created together | Task 2.2 | Both required |
| A5 and O4: who marks sample returned, production received, live on Shopify | Task 1.11 | Admin only |
| A1: stages 2 and 3 not ordered against each other | Task 1.7 | Not ordered |
| O2: links or file upload for deliveries | Task 2.1 | Links |
| O3: rejection limit | Task 3.3 | Unlimited |
| O1: delayed status and due date | Task 3.6 | Not implemented in Phase 1 |
| O5: price edit after approval | Task 2.4 | Locked after submit |
| Shoe size format (text) | Task 2.2 | Free text |
| Article code auto-generation format | Task 1.8 | Typed manually |

Unanswered items take the default; the default is recorded in `rules.md` and can be changed later with a small migration.

---

## 9. Acceptance scenario (manual test)

1. Admin logs in, creates article SH-3001. All six stages show Not started.
2. Admin tries to mark stage 4 directly: it is locked.
3. Admin marks stage 1 done. Stage 2 and 3 show a lock with the tooltip.
4. Admin creates a work order for agency Metro with SH-3001: Web Shoot and AI Shoot items with size, colour, price. Code is WSW-xxxx.
5. SH-3001 now disappears from the "ready" list.
6. Agency user (Metro) logs in: sees only this work order and article. A direct URL to another agency's order shows not found.
7. Agency delivers the Web Shoot item with a link. Status becomes Submitted.
8. QA rejects it with a reason. Agency sees the reason and redelivers.
9. QA approves it. Stage 2 becomes Done on the tracker with QA's name and the date.
10. Agency delivers the AI Shoot item; QA approves; stage 3 becomes Done.
11. Admin marks stages 4, 5, 6 in order. Article shows Completed.
12. Admin tries to undo stage 4 after stage 5 is done: refused with a clear message.
13. History of SH-3001 lists every change with who and when.
14. Admin tries to set stage 2 through the API: 403.

---

## 10. Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | Owner decisions arrive late | Defaults in section 8; build against defaults |
| 2 | Schema changes collide between developers | Dev A is the single writer of migrations; tiny PRs |
| 3 | Approve transaction bugs | Built first; concurrency and rollback tests |
| 4 | Frontend and backend drift | `ApiDesign.md` is the contract; computed fields come from the API |
| 5 | VPS data loss | Nightly dump and a tested restore |
| 6 | Scope creep into social, ledger, uploads | Out of scope list in `PRD.md`; ask before adding |
| 7 | Partner's earlier design (Supabase, Next.js) resurfaces | Decision D1 recorded in `PRD.md` |

---

## 11. Next three actions

1. Dev A: tasks 0.1 to 0.3 (Node 20, local database, schema and first migration).
2. Dev B: tasks 0.8 and 0.9 (frontend scaffold and components).
3. Both: task 0.10, then send the disagreement list to the owner.
