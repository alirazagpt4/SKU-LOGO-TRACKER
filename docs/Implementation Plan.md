# Implementation Plan: SKU Tracker, Phase 1

Two developers, **Dev A** and **Dev B**, working on one repository. The plan is built in vertical slices: each task goes from database to screen. Time estimates are rough (full working days per person).

Rule IDs (`STEP`, `WO`, `QA`, `ACC`) refer to `rules.md`. Endpoint numbers refer to `ApiDesign.md`.

**Revised for migration `20261202090429_init_sku_tracker_sdd`.** The schema is applied, which finishes most of Phase 0 but also removes work that was planned (no items module, no delivery endpoint, no audit module) and adds work that was not (trigger tests, `overall_status` maintenance, a second migration). Section 12 lists the differences.

---

## 1. Principles

1. Build the riskiest rule first: **approve plus step update plus `overall_status` recompute**, now split between a database trigger and the service (`rules.md` QA-3 to QA-5). Everything else is routine.
2. One owner per module. Shared files (`schema.prisma`, `src/routes/index.js`, `src/rules/steps.js`, shared UI components) are changed in tiny pull requests.
3. The backend is tested before the screen is built; screens are built against the API contract.
4. Every phase ends with a demo of something that works end to end.
5. Nothing from Phase 2 of the product (Social Media Tracker, ledger, dashboard, uploads) is built here.
6. **Do not work around a missing column.** The schema omits several things the documents once promised (`Agents.md` section 3). Where a task needs one, it is listed below as a decision, not as a workaround.

---

## 2. Overview

| Phase | Goal | Estimate | Milestone |
|---|---|---|---|
| 0 | Foundation finished | 1 to 2 days remaining | M0: seed runs, tests run, frontend shell runs |
| 0.5 | **Owner decisions and the second migration** | 1 day plus waiting | M0.5: Q1 and O8 answered; migration 2 applied |
| 1 | Login, admin data, articles and steps | 5 days | M1: a user creates articles and moves steps 1, 4, 5, 6 |
| 2 | Work orders and QA approval | 4 to 5 days | M2: QA approval sets steps 2 and 3 through the trigger |
| 3 | Integration, roles, screens complete | 4 days | M3: the full flow works for all three roles |
| 4 | Hardening, deploy, acceptance | 3 to 4 days | M4: live on the VPS and accepted by the owner |

About 4 weeks with two people. Phase 2 is shorter than previously planned (no items, no delivery endpoint) and Phase 0.5 is new.

**The schedule risk is Phase 0.5.** Decision Q1 (who may approve) blocks the auth module, and O8 (work order codes) blocks work order creation. Both are one-line answers. Ask for them on day one.

---

## 3. Phase 0: Foundation

Already done: VPS database, SSH tunnel, Express app, health check, deployed on the VPS, git repository, env validation, logger, zod `validate` middleware, error handler, eslint and prettier, vitest with two tests, **and the first migration applied**.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| 0.1 | Add `.nvmrc` (20) and `engines`; align laptops to Node 20 | A | | `node -v` shows 20 on both laptops |
| 0.2 | Each developer installs local PostgreSQL 16 and creates `logo_tracker_dev` | A and B | | `psql` login works; `.env` points to it |
| 0.3 | ~~Replace `schema.prisma`; create the first migration~~ | — | | **Done** — `20261202090429_init_sku_tracker_sdd` is applied |
| 0.4 | `src/rules/steps.js`: order, keys, labels, column names, prerequisites, category-to-step map, `countDoneSteps`, `overallStatusFor` | A | 0.2 | Unit tests for every prerequisite and for all 7 overall-status cases |
| 0.5 | Seed script (1 admin, 1 editor, 2 agencies with users, 8 articles with varied progress, work orders in all 3 categories and all 3 QA statuses) | A | 0.3, 0.4 | `npm run seed` gives demo data whose steps and `overall_status` agree |
| 0.6 | Verify the trigger on a fresh local database and write its integration tests (`TRD.md` section 10, 8 cases including the G2 insert case) | A | 0.2, 0.5 | All 8 pass against local Postgres |
| 0.7 | Test setup: separate test database, reset and reseed before the run | A | 0.3 | `npm test` runs against the test database, never the dev one |
| 0.8 | Add `prisma:seed` and `prisma:migrate` scripts to `package.json` | A | 0.5 | Scripts documented in `Agents.md` section 5 |
| 0.9 | Frontend scaffold: Vite, React, MUI (`ThemeProvider`, `CssBaseline`, default theme), Router, TanStack Query, API client, app layout with MUI Drawer sidebar | B | | `npm run dev` shows an empty layout |
| 0.10 | Shared wrappers on MUI: `StatusChip` (keyed on field **and** value), `StepCell` (4 states), `ConfirmDialog`, `PageHeader`, empty and loading states | B | 0.9 | Components shown on a test page |
| 0.11 | Both read all docs, including `Agents.md` section 3; list any disagreement | A and B | | Written list sent to the owner |
| 0.12 | Nightly `overall_status` consistency check as a script | A | 0.4 | Script reports 0 rows on seeded data |

Tasks 0.4 and 0.6 are new and both are prerequisites for everything in Phase 2. 0.4 in particular: every later task imports from it.

**M0:** `npm test` passes including the trigger tests, the seed produces consistent data, the frontend shell runs.

---

## 4. Phase 0.5: Owner decisions and the second migration

New phase. It exists because the applied schema cannot support three documented Phase 1 behaviours, and because two decisions block code.

| ID | Task | Owner | Done when |
|---|---|---|---|
| 0.5.1 | Put Q1, O8, O2, O3 and O9 to the owner with the recommendations from `PRD.md` section 10 | A | Written answers received |
| 0.5.2 | **Q1:** record who may approve in `rules.md` section 2, and expose it as `can.decideQa` | B | One constant in the service; no role check in the UI |
| 0.5.3 | **O8:** work order code generation. Recommended: a Postgres sequence in migration 2 | A | Two parallel creations produce different codes; a failed creation is allowed to burn a number |
| 0.5.4 | Migration 2, schema integrity: the partial unique index enforcing WO-5, plus the `qa_status` and `overall_status` indexes (`Database.md` section 8) | A | `migrate dev` applies; WO-5 is now a database error, and the WO-5 test still passes |
| 0.5.5 | Migration 2, if the owner approves O2 and O3: `reject_reason`, a `submitted` enum value, `qa_decided_at`, `qa_decided_by` | A | Columns exist; `rules.md` QA-12 and QA-13 rewritten; `ApiDesign.md` section 6 updated |
| 0.5.6 | Decide O9 (audit history). If yes, it is a Phase 3 module of its own, about 3 days | A and B | Decision recorded; `PRD.md` success criterion 4 resolved either way |

Tasks 0.5.4 and 0.5.5 must land **before** Phase 2 starts, or the work order module is built on a shape that then changes.

If the owner declines O2 and O3, Phase 1 ships with the "in this version" notices from `UI-UX Design.md` section 7. That is a product decision and an acceptable outcome — but it must be a decision, not an accident.

**M0.5:** Q1 and O8 answered; migration 2 applied; every open point has either an answer or an explicit deferral.

---

## 5. Phase 1: Auth, admin data, articles and steps

Run in parallel.

### Dev B: auth and admin

| ID | Task | Endpoints | Rules | Done when |
|---|---|---|---|---|
| 1.1 | Password hashing, JWT issue and verify, `authenticate`, `requireRole` middlewares | | ACC-1, SEC-2, SEC-3 | Unit tests pass; a deactivated user is rejected |
| 1.2 | Login and me, with the rate limit and the `can.*` flags | 2, 3 | SEC-4, Q1 | Wrong password gives 401; the 11th attempt gives 429; `can.decideQa` reflects Q1 |
| 1.3 | Agencies CRUD | 4, 5, 6 | ACC-5, ACC-7 | Only admin writes; deactivation works; an inactive agency cannot take a new work order |
| 1.4 | Users CRUD, with the `agency_id` rule in the service | 7, 8, 9 | ACC-6 | An internal user with an `agencyId` is rejected, and the reverse; no database CHECK backs this, so the test is the only guard |
| 1.5 | Frontend: login page, `AuthProvider`, `ProtectedRoute`, sidebar by role and by `agencyId` | | | Each of the four sidebar variants in `App Flow.md` section 1 renders |
| 1.6 | Frontend: admin screens for users and agencies | | | An agency-scoped viewer can be created; the agency `Select` is labelled per `UI-UX Design.md` S8 |

### Dev A: articles and steps

| ID | Task | Endpoints | Rules | Done when |
|---|---|---|---|---|
| 1.7 | Articles module: create, list, detail, edit | 10, 11, 12, 13 | ART-1 to ART-7 | Duplicate SKU gives 409; a new article is `not_started` with 6 steps not done |
| 1.8 | The step array builder: `state` per step (`done`, `available`, `locked`, `automatic`), `progress`, and the derived `setBy` for steps 2 and 3 | 10, 12 | | One query per page, not per row; `setBy` is `null` when it cannot be determined |
| 1.9 | List filters: `search`, `status`, pagination, agency scoping | 10 | ACC-4 | An agency-scoped user sees only articles in their agency's work orders |
| 1.10 | Set and undo a manual step, **with the `overall_status` recompute** | 14 | STEP-1 to STEP-11 | Setting step 2 gives 403 `STEP_AUTOMATIC`; every write leaves `overall_status` consistent |
| 1.11 | `readyForWorkOrder` filter, by category | 10 | WO-4, WO-5 | Only eligible articles are returned, and the eligibility changes with the category |
| 1.12 | Frontend: SKU Tracker table, step cells, Add Article dialog | | | Headers come from the API's `steps` array; locked and automatic steps show the right tooltip; the overall chip comes from the response |

Note what is **not** in Phase 1 any more: no 6-stage-row creation (ART-3 is now column defaults), and no audit module or history endpoint (`rules.md` AUD-4).

**M1:** a user logs in, creates SH-2010, marks step 1, sees steps 2 and 3 locked with the tooltip, sees steps 4 to 6 unlock only in order, and the overall status is correct after every action.

---

## 6. Phase 2: Work orders and QA approval

| ID | Task | Owner | Endpoints | Rules | Done when |
|---|---|---|---|---|---|
| 2.1 | **Approve service**: row lock, status update, re-read the article after the trigger, recompute `overall_status` | A | 18 | QA-1 to QA-9 | The trigger tests from 0.6 pass through the API; rollback is proven; two parallel approvals give one winner |
| 2.2 | Reject service, with the reason validated and logged (or stored, if 0.5.5 landed) | A | 19 | QA-10 to QA-14 | Reject then approve sets the step correctly |
| 2.3 | Create work orders: batch over articles, one row each, code generation, eligibility checks | B | 16 | WO-1 to WO-8 | A failed batch creates nothing and names the SKU; two parallel batches produce different codes |
| 2.4 | List and detail, with `allowedActions`, `affectsStep`, filters and agency scoping | B | 15, 17 | ACC-2, ACC-3 | Another agency's order gives 404; `?qaStatus=pending` is the QA queue |
| 2.5 | Frontend: Work Orders list with the QA status and category filters | B | | | One row per work order; a batch reads as a batch |
| 2.6 | Frontend: Add Work Order modal — category first, then the filtered article list | B | | | Not-ready articles are disabled with the right message; the footer states what will be created |
| 2.7 | Frontend: Work Order detail with the effect line and QA actions from `allowedActions` | A | | | The social-media case says no step will change; the approve response updates the tracker |
| 2.8 | Frontend: the reject dialog with the "not stored" notice, unless 0.5.5 landed | A | | | Copy matches `UI-UX Design.md` section 7 |

Task 2.1 can start from the seed data before 2.3 is finished.

Removed from the earlier plan: the deliver endpoint and its UI, the edit-pending-item endpoint, the separate QA queue endpoint, and the item row component. None has a schema to sit on.

**M2:** QA approves a `web_shoot` work order and step 2 turns Done with the approver and the date; the same for `ai_web_shoot` and step 3; a `social_media` approval changes no step; the article's overall status is right in all three cases.

---

## 7. Phase 3: Integration and completeness

| ID | Task | Owner | Done when |
|---|---|---|---|
| 3.1 | Agency-scoped view of the SKU Tracker, read-only | A | ACC-4 test passes |
| 3.2 | Tracker auto-refresh (30 seconds and after actions) | B | An approval appears on another open tracker within 30 seconds |
| 3.3 | Reject and rework loop in the UI, with its limitation stated | A | Reject, then approve, then the step is set; the user is told the reason is not kept |
| 3.4 | Empty states, the error messages from `App Flow.md` section 5, loading states, the four "in this version" notices | B | Every listed message appears where it should |
| 3.5 | Integration tests for every endpoint: success, validation, wrong role, wrong agency | A and B | Suite passes |
| 3.6 | Review all open points; apply the owner's decisions; update the docs | A and B | No open point is silently defaulted |
| 3.7 | Cross review: each developer reviews and runs the other's module | A and B | Written notes, fixes merged |
| 3.8 | Pre-launch pass of `rules.md` section 13 | A | All listed tests present and passing |
| 3.9 | The nightly consistency check wired to cron, with its output going somewhere a human reads | A | A deliberately broken row is reported the next morning |
| 3.10 | Audit module, **only if the owner chose O9** | A and B | Every state change written; history endpoint and S4 section restored. About 3 days |

**M3:** the end-to-end scenario in section 10 passes for admin, editor and an agency-scoped viewer.

---

## 8. Phase 4: Hardening, deploy, acceptance

| ID | Task | Owner | Done when |
|---|---|---|---|
| 4.1 | Rotate the database password; remove `CREATEDB`; update the VPS `.env` | A | The old password no longer works |
| 4.2 | Create a non-root deploy user and move the app under it | A | pm2 runs as that user |
| 4.3 | Restrict CORS; confirm `ufw` rules (only SSH, 80, 443) | A | Port 5432 and the app port are closed from outside |
| 4.4 | Nightly `pg_dump`, 14-day retention, copy off the server; test a restore | A | A restore to a scratch database succeeds **and the trigger is present in it** |
| 4.5 | Staging copy on the VPS (separate port and database) | B | The same release is deployed to staging first |
| 4.6 | Frontend production build served by nginx, `/api` proxied, TLS | B | The app loads over HTTPS |
| 4.7 | pm2 startup on reboot and log rotation | A | A server reboot brings the app back |
| 4.8 | Performance check: seed 5,000 articles, tracker list under 300 ms | A | Measured and recorded, with the 0.5.4 indexes in place |
| 4.9 | Post-deploy trigger check added to the deploy steps | A | `migrate deploy` is followed by the `pg_trigger` query |
| 4.10 | Create real users and agencies; load real articles | Owner with A | Real data present and consistent |
| 4.11 | Acceptance session with the owner using section 10 | A and B | Owner signs off, including on the gaps in `PRD.md` section 13 |
| 4.12 | Tag release `v1.0.0` | A | The tag exists; deployment is from the tag |

**M4:** live on the VPS, accepted.

---

## 9. Owner decisions needed and when

| Decision | Needed before | Default if no answer |
|---|---|---|
| **Q1: who may approve, now that there is no `qa` role** | Task 1.2 | admin and editor |
| **O8: work order code generation** | Task 2.3 | A Postgres sequence in migration 2 |
| **O2: a delivery record and a `submitted` state** | Task 0.5.5 | Not added; the UI says so |
| **O3: rejection reason and rejecter** | Task 0.5.5 | Not stored; the UI says so |
| **O9: audit history** | Task 3.10 | Not built; PRD success criterion 4 is relaxed |
| O1: the `delayed` rule and a due date | Task 3.6 | Never set |
| O4: who marks production received and live on Shopify | Task 1.10 | admin and editor |
| O5: changing a work order after approval | Task 2.1 | Not allowed |
| O6: rejection limit | Task 3.3 | Unlimited |
| O7: SKU code auto-generation | Task 1.7 | Typed manually |
| O10: are social media work orders shown in Phase 1 | Task 2.5 | Yes, as a category |

The first five are the ones worth chasing: two block code and three decide whether a documented flow works at all. Unanswered items take the default, and the default is recorded in `rules.md` section 11.

---

## 10. Acceptance scenario (manual test)

1. An admin logs in, creates article SH-3001. All six steps show Not started; the overall status is Not started.
2. The admin tries to mark step 4 directly: it is locked.
3. The admin marks step 1 done. Steps 2 and 3 show a lock with the tooltip "Set automatically when QA approves the shoot". The overall status becomes In progress.
4. The admin creates a **Web Shoot** work order for agency Metro with SH-3001. One work order is created, code `WSW-xxxx`, status Pending QA.
5. SH-3001 disappears from the ready list **for Web Shoot**, but is still offered for AI Web Shoot.
6. An agency-scoped viewer (Metro) logs in: they see only this work order and article, and no Mark delivered button, with the note that deliveries are handled outside the app. A direct URL to another agency's order shows Not found.
7. QA rejects the work order with a reason. The work order shows Rejected, and the UI states that the reason is not stored.
8. QA approves the same work order. Step 2 turns Done on the tracker with the approval date, the overall status is still In progress, and the step tooltip names `WSW-xxxx`.
9. The admin creates an **AI Web Shoot** work order for SH-3001; QA approves it; step 3 turns Done.
10. The admin creates a **Social Media** work order for SH-3001; QA approves it; **no step changes** and the snackbar says so.
11. The admin marks steps 4, 5, 6 in order. The article shows Completed.
12. The admin tries to undo step 4 after step 5 is done: refused with a clear message.
13. The admin tries to undo step 2: no control exists, and the API returns 403.
14. The admin tries to set step 2 through the API directly: 403 `STEP_AUTOMATIC`.
15. Two people approve the same work order at once: one succeeds, the other sees "This work order was already reviewed".
16. The nightly consistency check reports 0 inconsistent rows after all of the above.

Steps 10, 13 and 16 are new and all three test behaviour that the migration introduced.

---

## 11. Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | Owner decisions arrive late | Defaults in section 9; build against the defaults; chase Q1 and O8 on day one |
| 2 | Schema changes collide between developers | Dev A is the single writer of migrations; tiny PRs |
| 3 | Approve-path bugs around the trigger | Built first (2.1), with the 8 trigger tests from 0.6 as the gate |
| 4 | **`overall_status` drifts** because a write path forgets the recompute | One `overallStatusFor` function (0.4), a test per write path, the nightly check (3.9) |
| 5 | **The trigger is lost** by a future migration or a data-only restore | Post-deploy check (4.9), and the restore test includes it (4.4) |
| 6 | Frontend and backend drift | `ApiDesign.md` is the contract; computed fields come from the API |
| 7 | **Phase 2 is built on a shape that then changes** by migration 2 | Phase 0.5 lands before Phase 2 starts |
| 8 | **The missing columns are worked around** instead of raised | `Agents.md` H15; the "in this version" copy makes each gap visible to the owner |
| 9 | VPS data loss | Nightly dump and a tested restore |
| 10 | Scope creep into social tracker, ledger, uploads | The out-of-scope list in `PRD.md`; ask before adding |

---

## 12. Changes from the pre-migration version of this plan

| Change | Reason |
|---|---|
| Task 0.3 is done | The migration is applied |
| New task 0.4: `src/rules/steps.js` with `overallStatusFor` | `overall_status` is stored and must be maintained in one place |
| New task 0.6: trigger integration tests | Steps 2 and 3 are written by the database |
| New task 0.12 and 3.9: consistency check | A stored status can drift |
| **New Phase 0.5** | Two decisions block code, and three missing columns need an owner's answer before Phase 2 |
| Phase 2 shortened | No items module, no deliver endpoint, no edit-item endpoint, no separate QA queue endpoint |
| Task 1.7 lost "create 6 stage rows" | Column defaults do it |
| Audit module moved to conditional task 3.10 | No `audit_log` table; it depends on decision O9 |
| Acceptance scenario gained the social media, undo-step-2 and consistency cases | New behaviour from the migration |
| Risks 4, 5, 7 and 8 added | All four are consequences of the new schema |
| Estimate moved from "about 4 weeks" to "about 4 weeks plus Phase 0.5 waiting" | Decisions are now on the critical path |
