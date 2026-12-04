# SSD vs. Implementation — Conformance Review

**Compared:** `docs/SKU_Tracker_Phase1_System_Design_Document.docx` (SDD v1.0, 01 Dec 2026) against the full `backend/` and `frontend/` trees.
**Reviewed on:** 2026-12-04
**Read for this review:** `backend/prisma/schema.prisma`, the init migration + trigger, all 7 backend modules (auth, users, articles, agencies, work-orders, health) with their routes/schemas/services/repositories, all middleware and config, the seed, both test files; `frontend/src` in full (App, routing, AuthContext, api client + 4 API modules, 4 hooks, 4 pages, drawer, layout, shared components), plus `package.json` and `.env` on both sides.

> **Note on scope of this document.** This compares the code against **the SSD only**. The other files in `docs/` (PRD, TRD, ApiDesign, Implementation Plan, rules) describe a *different and much larger* system than the SSD does — different stack, extra endpoints, extra rules. Where the code follows those documents instead of the SSD, that still counts as a deviation **from the SSD** and is recorded as such, flagged `[by-design elsewhere]`.

---

## 1. Verdict in one page

| SSD area | Conformance | Summary |
|---|---|---|
| §2 End-to-end process flow | 🟡 **~60%** | The happy path runs end to end, but the two gates in it (Step 1 before pickup, paired Web+AI work orders) are not implemented |
| §3 Panel relationships | 🟡 **50%** | Both *automatic write* edges work; both *read-only gate* edges are missing |
| §4 System architecture | 🔴 **~15%** | Entirely different stack: Express + Prisma + JWT instead of Supabase; Vite SPA instead of Next.js; VPS instead of Vercel |
| §5 Data model | 🟢 **~95%** | Every SSD column exists with the right type and name. Only additive extras |
| §6 Roles & permissions | 🟡 **~65%** | Steps 1/4/5/6 and WO create match exactly. Steps 2/3 are writable (must be read-only) and QA approval is admin-only in the UI (SSD grants it to editor too) |
| §7 QA-approval automation | 🟡 **~70%** | The Postgres trigger is a faithful, idempotent implementation of §6.1 — but §6.3's *single-writer* principle is broken three ways, and `INSERT` is not covered |
| §8 Article lifecycle | 🟡 **~85%** | Steps 1–6 and their "set by" owners are correct; the Agency Ledger terminal state does not exist |
| §9 Non-functional requirements | 🔴 **~20%** | Realtime: absent. RLS: absent. Auditability: partial. Backups: absent |
| §10 Technology stack | 🔴 **~15%** | 1 of 6 rows matches (PostgreSQL, and not via Supabase) |
| §11 Assumptions | 🟢 **~80%** | A1 (no `delayed`), A3 (QA revert does not un-do), A4 (optional intake fields) are honoured. A2 (no un-marking) holds in the UI but not in the API |

**The single most important finding:** the SSD's core design decision — stated in §2.1, restated in §6.3, made a permission in §6, and made a non-functional requirement in §9 — is that **Work Order QA approval is the only writer of Steps 2 and 3**. The implementation has **three** writers for those fields: the Postgres trigger, the Node service, and a plain `PATCH /api/v1/articles/:id`. The failure mode §6.3 was written to eliminate is currently reachable in one HTTP call.

---

## 2. §4 / §10 — Architecture and stack: what the SSD specified vs. what was built

This is the largest single divergence in the project. The SSD describes a Supabase-backed Next.js application; the repository contains a conventional Express REST API with a Vite SPA.

| SSD layer | SSD choice | Actually built | Match |
|---|---|---|---|
| Client | **Next.js (React + TypeScript)**, **Tailwind CSS** | React 19 SPA, **Vite 8**, **MUI 9**, **plain JavaScript** (`.jsx`, no TS anywhere) | ❌ |
| Hosting (client) | **Vercel**, with preview URLs for staging | Static `frontend/dist` served by Express (`app.js`) with an SPA fallback, on a VPS | ❌ |
| API / service layer | **Supabase** — PostgREST auto-API | Hand-written Express 5 REST API under `/api/v1`, 7 route modules, repository/service/controller layering | ❌ |
| Auth | **Supabase Auth** | JWT (`jsonwebtoken`, 12 h) + `bcryptjs`, own `users.password_hash`, own `authenticate` middleware | ❌ |
| Realtime | **Supabase Realtime** — pushes the QA approval to open screens | **Nothing.** No websocket, no SSE, no polling. `refetchOnWindowFocus` is explicitly `false` in `App.jsx` | ❌ |
| Access control | **Postgres Row-Level Security** — enforces §6 at the database layer | `authorize(...roles)` Express middleware only. Zero RLS policies; no `ENABLE ROW LEVEL SECURITY` in the migration | ❌ |
| Database | **PostgreSQL** (relational + trigger support) | PostgreSQL, self-hosted (`127.0.0.1:5433`), schema managed by Prisma | 🟢 (but not via Supabase) |

**Consequences that are not just cosmetic:**

1. **§9 Realtime is unachievable as built.** The SSD requires "a QA approval in Work Order must be reflected on an open SKU Tracker screen within a few seconds, with no manual refresh". With Supabase Realtime removed and nothing in its place, an approval becomes visible only when the user navigates or hard-refreshes. TanStack Query's `refetchOnWindowFocus: false` makes even the accidental refresh path impossible.
2. **§9 Data integrity is unachievable as built.** "Steps 2/3 can only change through the QA-approval trigger — **enforced by Row-Level Security, not just hidden in the UI**." There is no RLS. Every protection that exists is in the API layer, and the API layer does not actually impose it (see §5 below).
3. **§9 Backup is unaddressed.** "Supabase automatic daily backups enabled from go-live." No Supabase; no `pg_dump` script, cron entry, or backup documentation anywhere in the repository.
4. **§4 `users.id` "Matches Supabase Auth user id"** is moot — ids are Prisma-generated UUIDs in an application-owned table.

`[by-design elsewhere]` — the other `docs/` files (TRD, ApiDesign, Implementation Plan) specify the Express/Prisma/JWT stack in detail, so this looks like a deliberate, documented re-platform rather than a drift. **But the SSD was never updated to say so**, and it is still labelled "Source of truth". Three of the four §9 NFRs depended on Supabase features, and nothing was substituted for them. Those three requirements are currently unowned.

---

## 3. §5 — Data model: the closest match in the project

Every column the SSD specifies exists, with the specified type and the specified snake_case name. This section is essentially conformant.

### 3.1 `articles` — SSD §4.1

| SSD column | SSD type | In `schema.prisma` / migration | Match |
|---|---|---|---|
| `id` | uuid, PK | `id String @id @default(uuid()) @db.Uuid` | ✅ |
| `sku_code` | text, unique, required | `skuCode String @unique @map("sku_code")` | ✅ |
| `name` | text, nullable | `name String?` | ✅ |
| `vendor` | text, nullable | `vendor String?` | ✅ |
| `date_added` | date, defaults to creation date | `dateAdded DateTime @default(now()) @db.Date` | ✅ |
| `step_1_sample_received` | boolean + timestamptz | `step_1_sample_received` + `step_1_sample_received_at` | ✅ |
| `step_2_web_shoot_received` | boolean + timestamptz | both columns present | ✅ |
| `step_3_ai_shoot_received` | boolean + timestamptz | both columns present | ✅ |
| `step_4_sample_returned` | boolean + timestamptz | both columns present | ✅ |
| `step_5_production_received` | boolean + timestamptz | both columns present | ✅ |
| `step_6_live_on_shopify` | boolean + timestamptz | both columns present | ✅ |
| `overall_status` | enum `not_started\|pending\|delayed\|done`, derived | `OverallStatus` enum, all 4 values; `deriveOverallStatus()` recomputed on every write | ✅ |
| `updated_at` / `updated_by` | timestamptz / uuid, set on every change incl. trigger | `@updatedAt` + `updated_by` FK; the trigger stamps `updated_by` from `qa_approved_by` | ✅ |

**Additive, beyond the SSD (not violations):** `created_at`, `created_by` (FK → users), and the `createdBy`/`updatedBy` relations. `_count.workOrders` is exposed on read.

**Small gaps against §4.1 / §11 A4:**

- 🟡 **`date_added` can never be supplied or corrected.** `createArticleSchema` does not accept `dateAdded`, and neither does `updateArticleSchema`. SSD §4.1 says "defaults to creation date **if not provided**" and §11 assumption 4 says the date "can be added after creation" — both imply it is settable. It is read-only in practice.
- 🟡 **`vendor` has no UI.** The field exists end to end in the API, but the Create Article dialog in `ArticlesPage.jsx` collects only `skuCode` and `name`, and `ArticleDetailDrawer` renders vendor read-only with no edit control. §11 A4's "can be filled in later" is unreachable from the product.
- 🟢 `skuCode` is force-uppercased on create. Not in the SSD, harmless, and a reasonable uniqueness hardening.

### 3.2 `work_orders` — SSD §4.2

| SSD column | SSD type | Implemented | Match |
|---|---|---|---|
| `id` | uuid, PK | ✅ | ✅ |
| `work_order_code` | text, unique, **auto-generated** | unique; `WO-` + 6 chars from `crypto.randomBytes`, retried 5× | 🟡 |
| `category` | enum `social_media\|web_shoot\|ai_web_shoot` | `WorkOrderCategory`, all 3 values | ✅ |
| `article_id` | uuid FK → articles.id | FK, `onDelete: Cascade` | ✅ |
| `agency_id` | uuid FK → agencies.id | FK, `onDelete: Restrict` | ✅ |
| `qa_status` | enum `pending\|approved\|rejected` | `QaStatus`, default `pending` | ✅ |
| `qa_approved_at` / `qa_approved_by` | timestamptz / uuid, written when approved | both present, written in `buildQaAuditFields` | 🟡 see §6.4 |
| `created_at` / `updated_at` | timestamptz | ✅ | ✅ |

- 🟡 **"Auto-generated" is not enforced.** `createWorkOrderSchema` accepts an optional client-supplied `workOrderCode` (`z.string().min(1).max(100)`) and `resolveUniqueWorkOrderCode` returns it verbatim if present. A caller can set any code it likes, in any format.
- 🟡 The SSD's §4.2 note — "an article picked up after Step 1 gets **one `web_shoot` row and one `ai_web_shoot` row**" — is a data-shape expectation that nothing enforces. See §4.3 below.
- **Additive:** `created_by`.

### 3.3 `agencies` — SSD §4.3 — ✅ exact

`id` uuid PK, `name` text, `active` boolean — all present. Additive: `created_at`, `@unique` on `name`, and `_count` of users/work orders.
**"Soft-disable instead of deleting" is correctly honoured:** `DELETE /api/v1/agencies/:id` calls `updateAgency(id, { active: false })` — it does not delete the row. This is one of the cleanest matches in the project.

### 3.4 `users` — SSD §4.4

| SSD column | Implemented | Match |
|---|---|---|
| `id` uuid PK, "matches Supabase Auth user id" | own Prisma UUID; no Supabase | 🟡 |
| `email` text unique | ✅ | ✅ |
| `role` enum `admin\|editor\|viewer` | `Role` enum, all 3 | ✅ |

**Additive, beyond the SSD:** `password_hash`, `name`, `active`, `created_at`, `updated_at` (all required once Supabase Auth was dropped), and **`agency_id`** — an entire scoping dimension the SSD does not describe (see §9).

---

## 4. §2 / §3 / §8 — Process flow and panel relationships

### 4.1 Step-by-step against SSD §2

| # | SSD step | Implemented? | Notes |
|---|---|---|---|
| 1 | Create article; **only SKU required** | ✅ | `createArticleSchema` requires `skuCode` only. 409 on duplicate |
| 2 | User marks Step 1 done **manually in SKU Tracker** | ✅ | "Mark Done" button in `ArticleDetailDrawer`, `type: 'manual'` |
| 3 | **Once Step 1 is done**, the article becomes available for pickup in Work Order | 🔴 **Missing** | See §4.2 |
| 4 | Article assigned to an agency under a **Web Shoot WO *and* an AI Web Shoot WO** | 🔴 **Missing** | See §4.3 |
| 5 | Agency completes the shoot | n/a | The SSD models no delivery entity; nothing required |
| 6 | QA runs **on each** delivery, separately | ✅ | Per-work-order `PATCH { qaStatus }` |
| 7 | Web Shoot QA approved → Step 2 flips to done automatically | ✅ | Postgres trigger, `category = web_shoot` |
| 8 | AI Shoot QA approved → Step 3 flips to done automatically | ✅ | Postgres trigger, `category = ai_web_shoot` |
| 9 | Steps 4–6 remain **manual** in SKU Tracker | ✅ | `type: 'manual'` in the drawer; writable via `PATCH /articles/:id` |
| 10 | All 6 done (+ Social Media Tracker) → article **eligible for Agency Ledger billing** | 🔴 **Missing** | `overall_status = 'done'` at 6/6 is the nearest signal. No Social Media Tracker, no ledger, no eligibility flag or endpoint. The SSD puts the *ledger panel* out of detailed scope but states the gate in §2 step 10, §3.1 and §3.2 |

### 4.2 🔴 The Step-1 gate does not exist

SSD §3.2, row 1, is an explicit relationship: *"SKU Tracker: Step 1 'Sample received' set to done → Work Order: article becomes selectable for a new Web Shoot / AI Web Shoot work order — Gate."*

- **Backend:** `createNewWorkOrder` in `work-orders.service.js` validates that the article exists (`findArticleSummaryById`, which selects only `id, skuCode, name`) and that the agency exists. It never reads `step1SampleReceived`. Confirmed by grep: the only references to `step1SampleReceived` in `backend/src` are in the articles repository select, the articles schema, and `deriveOverallStatus` — never in the work-orders module.
- **Frontend:** the Create Work Order dialog's Article select is populated from `useArticles()` with **no filter at all** — every article in the system is offered, Step 1 or not.

A work order can therefore be created, QA-approved, and set Step 2 on an article whose sample never arrived. The ordering the whole §2 flow rests on is advisory only.

### 4.3 🔴 Paired Web + AI work orders are not modelled

SSD §2 step 4 and §4.2 both state that an article picked up after Step 1 gets **both** a `web_shoot` row **and** an `ai_web_shoot` row.

`POST /api/v1/work-orders` takes a single `{ articleId, agencyId, category }`. There is no batch/paired creation, no transaction that creates both rows, no check that the counterpart exists, and no guard against creating five `web_shoot` orders for the same article. The frontend dialog likewise creates exactly one, with a `category` dropdown defaulting to `web_shoot`.

### 4.4 §3.2 relationship table — scorecard

| SSD trigger → effect | Type | Status |
|---|---|---|
| Step 1 done → article selectable in Work Order | Gate (read-only) | 🔴 Not implemented |
| Web Shoot WO QA approved → Step 2 done | **Automatic write** | ✅ Implemented (trigger) |
| AI Web Shoot WO QA approved → Step 3 done | **Automatic write** | ✅ Implemented (trigger) |
| Steps 1–6 done AND Social Media done → billable | Gate (read-only) | 🔴 Not implemented |

Both automatic writes work. Neither gate exists. The SSD's closing line for §3.2 — *"the other relationships are read-only gates — one panel checking another's status before allowing its own next action"* — describes behaviour that is entirely absent.

### 4.5 §8 Article Lifecycle state machine

Stages Intake → 1 → Assignment → 2 (auto) → 3 (auto) → 4 → 5 → 6 all exist with the correct "set by" owner. The terminal **Billing / Agency Ledger entry** stage does not exist in any form. `overall_status` is also narrower than the SSD's four-value enum: `deriveOverallStatus` only ever returns `not_started`, `pending`, or `done` — which is **correct per §11 assumption 1**, but it means `delayed` is a dead enum value.

---

## 5. §6 — Roles & permissions

| SSD area | SSD: Admin | SSD: Editor | SSD: Viewer | Implemented | Match |
|---|---|---|---|---|---|
| SKU Tracker — Steps 1, 4, 5, 6 (manual) | R/W | R/W | R | `PATCH /articles/:id` → `authorize('admin','editor')`; `GET` → all three roles | ✅ |
| **SKU Tracker — Steps 2, 3 (QA-derived)** | **R only (via trigger)** | **R only (via trigger)** | **R only** | **`PATCH /articles/:id` accepts `step2WebShootReceived` and `step3AiShootReceived` from any admin or editor** | 🔴 **Violated** |
| Work Order — create / assign | R/W | R/W | R | `POST /work-orders` → `authorize('admin','editor')`; `GET` → all three | ✅ |
| Work Order — QA approval action | R/W | **R/W** | R (cannot approve) | Backend `PATCH /work-orders/:id` → `authorize('admin','editor')` ✅. **Frontend renders Approve/Reject only when `isAdmin`; an editor sees the text "Admin only"** | 🟡 **UI narrower than the SSD** |

### 5.1 🔴 The Steps 2/3 read-only rule is not enforced anywhere above the UI

`backend/src/modules/articles/articles.schema.js`, `updateArticleSchema`:

```js
step1SampleReceived: z.boolean().optional(),
step2WebShootReceived: z.boolean().optional(),   // SSD §6: R only (via trigger)
step3AiShootReceived:  z.boolean().optional(),   // SSD §6: R only (via trigger)
step4SampleReturned: z.boolean().optional(),
step5ProductionReceived: z.boolean().optional(),
step6LiveOnShopify: z.boolean().optional(),
```

`updateArticleById` then writes whichever of those six it was given, stamping or clearing the matching `_at` column. There is no branch on step index, no `403`, and no RLS policy behind it.

So:

```
PATCH /api/v1/articles/<id>   Authorization: Bearer <any admin or editor token>
{ "step2WebShootReceived": true }
→ 200, Step 2 is now done, no work order, no QA approval, no agency
```

The SSD closes §6 with: *"'R only (via trigger)' means **no role** can directly edit Steps 2/3 through the SKU Tracker UI — the value only changes as a side effect of the Work Order QA approval, **enforced at the database level so it holds even if the UI is bypassed**."* The UI respects this; nothing else does. §9's "enforced by Row-Level Security, **not just hidden in the UI**" is precisely the gap that is open.

The same route also permits `{ "step2WebShootReceived": false }`, which un-does a QA-derived step — forbidden by §6.2 and §11 assumption 3.

### 5.2 Permissions the SSD does not grant at all

| Route | Roles | SSD |
|---|---|---|
| `DELETE /api/v1/articles/:id` | admin | **Not in the SSD.** Hard-deletes the row, and `onDelete: Cascade` takes every linked work order with it — destroying the QA approval audit trail §9 requires |
| `DELETE /api/v1/work-orders/:id` | admin | **Not in the SSD.** Same audit concern |
| `GET/POST /api/v1/users`, `PATCH /users/:id/status` | admin | Not in the SSD; needed once Supabase Auth was dropped |
| `POST/PATCH/DELETE /api/v1/agencies` | admin | Not in the SSD, though §4.3's "soft-disable" implies a management surface |
| Agency-scoped read/write on work orders | derived from `users.agency_id` | **Not in the SSD** — see §9 |

The SSD's §4.3 "soft-disable instead of deleting" expresses a clear intent that records are retired, not removed. The two hard-`DELETE` endpoints run against that intent, and the article cascade is the sharpest version of it.

---

## 6. §7 — The QA-approval automation

This is where the implementation is simultaneously **most faithful** and **most compromised**.

### 6.1 ✅ What matches the SSD exactly

`fn_sync_article_steps_on_qa_approval()` + `trg_work_orders_qa_approval_sync`, in the init migration, implement §6.1 and §6.2 almost verbatim:

- **§6.1 rule:** `category = 'web_shoot'` → `step_2_web_shoot_received = TRUE`; `category = 'ai_web_shoot'` → `step_3_ai_shoot_received = TRUE`, each with its timestamp. ✅
- **§6.2 "a Postgres trigger (AFTER UPDATE on work_orders) rather than application code":** `AFTER UPDATE OF qa_status ... FOR EACH ROW`. ✅
- **Fires only on a real transition:** the `WHEN (NEW.qa_status = 'approved' AND OLD.qa_status IS DISTINCT FROM 'approved')` clause plus the same guard inside the function body. ✅
- **§6.2 "idempotent — re-approving does not re-fire side effects":** `COALESCE("step_2_web_shoot_received_at", v_approved_at)` preserves the original timestamp. ✅
- **§4.1 "updated_by = the QA approver for Steps 2/3":** `updated_by = COALESCE(NEW.qa_approved_by, updated_by)`. ✅
- **§6.2 "if qa_status is reverted from approved, the step is NOT automatically un-done":** nothing in the trigger or the service un-sets a step on reject/revert. ✅ (matches §11 assumption 3)

### 6.2 🔴 §6.3's single-writer principle is broken three ways

SSD §6.3: *"If both Work Order QA approval and a manual toggle in SKU Tracker could set the same field, the two could disagree... Making Work Order's QA approval the **single writer** for Steps 2/3 removes that failure mode entirely."*

Three distinct writers exist today:

1. **The Postgres trigger** — the intended one.
2. **The Node service.** `work-orders.service.js` has its own `getArticleApprovalStepUpdate(category, actorId, approvedAt)` returning `{ step2WebShootReceived: true, step2WebShootReceivedAt, updatedById }`, which `updateWorkOrderById` passes to `updateWorkOrderAndArticleStep(id, data, articleId, stepUpdate)` — a `$transaction` that writes the article row from application code. So on every approval the step is written **twice**: once by Node inside the transaction, once by the trigger on commit of the `qa_status` update. They currently agree, but this is the duplicated-rule shape §6.2 chose a trigger to avoid, and the Node copy does **not** apply the `COALESCE` idempotence guard — it overwrites the timestamp unconditionally.
3. **`PATCH /api/v1/articles/:id`** — the manual toggle §6.3 names as the failure mode. Open to any admin or editor (§5.1 above).

### 6.3 🔴 `INSERT` is not covered, and the compensating code is a crash

§6.2's rationale is *"so the rule holds no matter which client or script writes to the table."* The trigger is `AFTER UPDATE OF qa_status` only. A work order **created** already approved never fires it — and `createWorkOrderSchema` accepts `qaStatus` on create, so that path is reachable.

The service tries to compensate, and the compensation is broken:

```js
// work-orders.service.js:188 — inside createNewWorkOrder
if (qaStatus === 'approved') {
    const stepUpdate = getArticleApprovalStepUpdate(input.category, actor.id, approvedAt);
    if (stepUpdate) {
        await markArticleStepApproved(input.articleId, stepUpdate);   // ← never defined, never imported
    }
}
```

`grep -rn "markArticleStepApproved" backend/src` returns **exactly this one line**. The function does not exist anywhere in the codebase. `POST /api/v1/work-orders` with `{ "qaStatus": "approved", "category": "web_shoot" }` throws `ReferenceError` → 500, **after the work order row has already been committed** — leaving an approved work order whose article step was never set, and no trigger to catch it. This is a live crash on an SSD-reachable path.

### 6.4 🟠 Other automation-level deviations

- **`overall_status` goes stale after every approval.** The trigger sets `step_2`/`step_3` and `updated_at`/`updated_by` but never recomputes `overall_status`; `updateWorkOrderAndArticleStep` does not either. SSD §4.1 says `overall_status` is "**derived** from the six step values" — after a QA approval it is not. An article at 6/6 steps can still read `pending` until someone happens to `PATCH` it.
- **A reject erases the earlier approval's audit record.** `buildQaAuditFields(qaStatus, actorId)` returns `{ qaApprovedAt: null, qaApprovedById: null }` for *any* non-`approved` status. Approve-then-reject therefore wipes `qa_approved_at`/`qa_approved_by` — while the article's Step 2/3 correctly stays done (per §6.2). The system is left asserting a step was set by a QA approval it no longer has any record of, against §9 Auditability.
- **No row lock / status guard on approval.** `updateWorkOrderById` reads via `findWorkOrderById` then writes, with no `SELECT ... FOR UPDATE` and no check of the current `qa_status`. Two concurrent approvals both proceed.
- **Debug logging left in a request path.** `work-orders.controller.js` has `console.log('=== REAL ERROR ===', err)` in `handleControllerError` — it bypasses the pino logger and can print request internals to stdout in production.

---

## 7. §9 — Non-functional requirements

| SSD requirement | Status | Detail |
|---|---|---|
| **Realtime** — a QA approval visible on an open SKU Tracker screen within a few seconds, no manual refresh | 🔴 **Not met** | No Supabase Realtime, no websocket, no SSE, no `refetchInterval`. `App.jsx` sets `refetchOnWindowFocus: false`. Verified by grep: no `websocket`, `socket.io`, `EventSource`, `refetchInterval`, or `supabase` anywhere in `backend/src` or `frontend/src`. The only refresh is TanStack Query invalidation *inside the tab that performed the action* — so the approver sees it, and nobody else does |
| **Data integrity** — Steps 2/3 changeable only through the trigger, **enforced by RLS, not just hidden in the UI** | 🔴 **Not met** | Zero RLS policies. The API itself permits direct writes (§5.1). The UI-only protection is literally the arrangement this line rules out |
| **Auditability** — every step change records who/what set it, and when | 🟡 **Partial** | Per-step `_at` timestamps ✅ and the trigger's `updated_by = qa_approved_by` ✅. But `articles.updated_by` is a single last-writer column, overwritten on each change — there is no per-step actor and no history table, so "who set Step 4" is unanswerable once Step 5 is marked. A reject nulls the approval audit (§6.4). `DELETE /articles/:id` cascades work orders away entirely |
| **Backup** — Supabase automatic daily backups from go-live | 🔴 **Not met** | No Supabase and no substitute: no `pg_dump`, no cron, no backup documentation, no script in `package.json` |

**Security posture items the SSD's Vercel/Supabase design would have given for free:**

- 🔴 `frontend/src/api/client.js` falls back to a **hardcoded plain-HTTP VPS IP** when `VITE_API_BASE_URL` is unset: `const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://217.216.77.66:5000/api/v1'`. `frontend/.env` sets the same value. That IP ships inside the built bundle, and traffic — including `Authorization: Bearer` headers — is unencrypted. The SSD's Vercel + Supabase design implies TLS throughout.
- 🟡 `express-rate-limit` is a declared dependency but is **never imported or used** (grep-confirmed). `POST /auth/login` is unthrottled.
- 🟡 The JWT lives in `localStorage` with no client-side expiry check; a 12-hour-expired token renders the full app shell until the first 401.

---

## 8. UI conformance against the SSD

The SSD makes only a few explicit client-side statements. Most are honoured.

| SSD statement | Implemented | Match |
|---|---|---|
| §4 Client "**disables direct editing of Steps 2–3 in the SKU Tracker UI**" | `ArticleDetailDrawer` marks steps 2 and 3 `type: 'qa_auto'`, renders a "QA Auto" chip instead of a Mark Done button, and `handleMarkDone` returns early unless `type === 'manual'` | ✅ |
| §4 Client "renders SKU Tracker and Work Order panels" | `ArticlesPage` (6 step columns, status chip, WO count, search, status filter, detail drawer) and `WorkOrdersPage` (SKU, category, agency, QA chips, filters, approve/reject) | ✅ |
| §4.1 `overall_status` surfaced; §11 A1 no `delayed` | Status chip renders `overallStatus`; the filter offers only All / Not Started / Pending / Done — `delayed` is correctly absent | ✅ |
| §11 A2 "once marked done, cannot be un-marked through the UI (DB-level fix only)" | **UI:** ✅ a done step renders a "Done" chip with no control. **API:** ❌ `PATCH` accepts `false` and clears the timestamp, so undo is a single call away — not the "DB-level fix only" the assumption describes | 🟡 |
| §6 "Work Order — QA approval: Editor **R/W**" | Approve/Reject icons are gated on `isAdmin`; an editor sees "Admin only" — though the backend would accept the call | 🟡 |
| §4.2 `category` includes `social_media` | DB enum ✅, but the UI omits it from the category filter **and** the Create Work Order select, and the chip renderer is `row.category === 'ai_web_shoot' ? 'AI Shoot' : 'Web Shoot'` — so an existing `social_media` order is **displayed as "Web Shoot"** | 🟡 Mislabelled data on screen. §4 notes the Social Media panel is "not re-detailed here", so hiding the *panel* is defensible; rendering the wrong label is not |
| §2 step 1 "intake requires only the SKU code — name, vendor, and date are optional and **can be filled in later**" | Create dialog takes `skuCode` + `name`. `vendor` and `dateAdded` have no input anywhere, and `dateAdded` is not even in the update schema | 🟡 |

**Frontend/backend contract defects (not SSD items, but they break SSD-specified behaviour in practice):**

- 🔴 **Every API error message is lost.** The backend sends `{ error: { code, message } }` consistently from `errorHandler` and all controllers. `client.js` reads `payload?.message` and `payload?.code` — one level too shallow. So the SSD-relevant "An article with this SKU code already exists" surfaces to the user as **"Request failed with status 409"**, and "Forbidden: outside your agency scope" becomes "Request failed with status 403".
- 🟡 **`authApi.me()` calls an endpoint that does not exist.** `frontend/src/api/auth.api.js` defines `me: () => apiClient.get('/auth/me')`; grep confirms the backend has no `/me` route. Nothing calls it today, so it is dead code rather than a live 404 — but it means the session is rebuilt purely from `localStorage` on reload, with no server-side validation.
- 🟡 `LoginPage` accepts `res.token || res.accessToken || res.data.token` and `AgenciesPage` accepts `active ?? isActive ?? status !== 'inactive'`. Both contracts are settled (`accessToken`, `active`); the defensive fallbacks hide real mismatches rather than surfacing them.

---

## 9. Built beyond the SSD

Not deviations to fix — but undocumented surface the SSD never describes, and therefore never specified roles, validation, or NFRs for.

| Addition | Note |
|---|---|
| **Agency scoping on work orders** (`users.agency_id`, `isAgencyScopedUser`, `buildListWhere`, `assertAgencyAccess`) | A whole access-control dimension the SSD's §6 three-role matrix does not contain. Applied to work orders only — **articles are entirely unscoped**, so an agency-scoped viewer can list every article in the system. Also returns `403`, which leaks that a given id exists |
| `users` module — list / create / activate-deactivate, admin-only | Required once Supabase Auth was dropped. Does **not** enforce any `agencyId` ↔ role consistency, so an admin can be created with an agency and an agency user without one |
| `agencies` CRUD with soft-delete | Soft-delete matches §4.3's intent ✅ |
| `health` module (`/health`, `/health/ready` with a DB ping, memory, latency) | Sensible ops surface; not in the SSD |
| Express hardening — `helmet` with tuned CSP, `cors` from `env.corsOrigins`, 100 kb JSON cap, `pino-http` with health excluded, zod-validated env that throws on boot (`JWT_SECRET` min 32 chars) | All good practice; none of it in the SSD, and none of it substitutes for the missing RLS |
| SPA static serve + fallback in `app.js` | Replaces Vercel. Makes the app deployable as one unit |
| `express-rate-limit` dependency | Declared, never used |

**Test coverage against the SSD's §7 automation — effectively zero.** `backend/tests` is two files: `app.test.js` (health route, 404 shape, malformed JSON) and `validate.test.js` (the zod middleware). There is **no test of the QA-approval trigger** — not the web_shoot path, not the ai_web_shoot path, not idempotence on re-approval, not the revert-does-not-un-do rule, not `social_media` (which should set nothing). The single most design-critical mechanism in the SSD is untested. The frontend has no test tooling at all.

**The seed does not exercise the flow.** `prisma/seed.js` is 41 lines creating one admin user. There is no agency, no article, and no work order — so a fresh database cannot demonstrate the §2 flow or the §7 trigger without manual data entry. There is also no `prisma:seed` or `prisma:migrate` script in `package.json`.

---

## 10. Everything not according to the SSD, ranked

### 🔴 Blocking — SSD rules that are violated or crash

| # | Finding | SSD reference |
|---|---|---|
| 1 | **Steps 2/3 are directly writable** via `PATCH /articles/:id` by any admin or editor (`updateArticleSchema` accepts `step2WebShootReceived` / `step3AiShootReceived`). The exact failure mode the design was built to eliminate | §2.1, §6 matrix, §6.3, §9 Data integrity |
| 2 | **`markArticleStepApproved` is called but never defined** (`work-orders.service.js:188`). Creating a work order with `qaStatus: 'approved'` throws `ReferenceError` → 500 *after* the row is committed | §6.2 "holds no matter which client writes" |
| 3 | **The trigger does not cover `INSERT`** — only `AFTER UPDATE OF qa_status`. A work order created already approved sets no step, and finding #2 is its only (broken) backstop | §6.2 |
| 4 | **No Row-Level Security at all.** Every protection lives in Express middleware, which finding #1 shows does not hold | §9 Data integrity, §10 Access control |
| 5 | **No realtime.** No Supabase Realtime, websocket, SSE, or polling; `refetchOnWindowFocus: false`. An approval is invisible to every other open screen | §9 Realtime, §4.2 data flow, §10 |
| 6 | **`overall_status` is never recomputed after a QA approval**, so the "derived" column goes stale on the SSD's own primary path | §4.1 |
| 7 | **The Step-1 gate does not exist.** Any article can be assigned a work order, Step 1 or not — backend and frontend both | §2 step 3, §3.2 row 1 |
| 8 | **Paired Web + AI work-order creation does not exist.** One category per call, no pairing, no duplicate guard | §2 step 4, §4.2 |
| 9 | **Agency Ledger / billing eligibility does not exist**, nor does the Social Media Tracker it gates on | §2 step 10, §3.2 row 4, §8 Billing |
| 10 | **Three writers for Steps 2/3** — trigger, Node service, and article `PATCH` — and the Node copy lacks the trigger's `COALESCE` idempotence | §6.3 |
| 11 | **Stack is wholly different** from §4/§10: Express+Prisma+JWT+Vite+MUI+JS on a VPS, not Supabase+Next.js+TS+Tailwind on Vercel. `[by-design elsewhere]`, but it silently voided three of four §9 NFRs | §4, §10 |
| 12 | **All API error messages are lost in the client** (`payload?.message` vs `{ error: { message } }`) | §9 usability-adjacent |
| 13 | **Hardcoded plain-HTTP VPS IP** as the API base-URL fallback, shipped in the bundle | §10 Hosting |

### 🟠 Material — specified behaviour that is incomplete or unsafe

| # | Finding | SSD reference |
|---|---|---|
| 14 | A reject **nulls `qa_approved_at`/`qa_approved_by`**, erasing the record of the approval that set the step | §9 Auditability |
| 15 | **No row lock or status guard on approval** — concurrent approvals both succeed | §6.2 idempotence |
| 16 | **No backup of any kind** | §9 Backup |
| 17 | **Auditability is last-writer-only** — one `updated_by` per article, no per-step actor, no history | §9 Auditability |
| 18 | **No test of the trigger whatsoever** (2 test files, 73 lines, neither touching it) | §7 |
| 19 | **`DELETE /articles/:id` hard-deletes and cascades work orders away**, destroying QA audit rows; `DELETE /work-orders/:id` likewise. Neither endpoint is in the SSD, and §4.3 establishes a soft-disable preference | §4.3, §9 |
| 20 | **QA approval is admin-only in the UI** though §6 grants it to editors (and the backend allows them) | §6 |
| 21 | **`work_order_code` is not reliably auto-generated** — a client-supplied code is accepted verbatim and unvalidated | §4.2 |
| 22 | **Seed cannot demonstrate the flow** — one admin user, no agency / article / work order | §2, §7 |
| 23 | **Articles are not agency-scoped** while work orders are, so a scoped viewer sees every article | beyond SSD |
| 24 | **`social_media` work orders render as "Web Shoot"** and cannot be created or filtered in the UI | §4.2 |

### 🟡 Minor — gaps, drift, and leftovers

| # | Finding |
|---|---|
| 25 | `date_added` can never be provided or corrected (absent from both create and update schemas) — §4.1, §11 A4 |
| 26 | `vendor` has no UI input anywhere, so §11 A4's "filled in later" is unreachable |
| 27 | §11 A2 "cannot be un-marked through the UI (DB-level fix only)" holds in the UI but **not** in the API — `PATCH` accepts `false` and clears the timestamp |
| 28 | `authApi.me()` targets a nonexistent `GET /auth/me`; the session is rebuilt from `localStorage` with no server validation |
| 29 | `express-rate-limit` declared but never used — `POST /auth/login` is unthrottled |
| 30 | `console.log('=== REAL ERROR ===', err)` left in `work-orders.controller.js`, bypassing pino |
| 31 | JWT in `localStorage` with no client-side expiry check |
| 32 | `delayed` is a dead enum value — correct per §11 A1, but undocumented in code |
| 33 | No pagination on `GET /articles` or `GET /work-orders`; the frontend paginates a full list client-side |
| 34 | Defensive multi-shape fallbacks (`res.token \|\| res.accessToken`, `active ?? isActive ?? ...`) mask settled contracts |
| 35 | Five independent step definitions drift freely: `STEP_FIELDS` (articles.service), `getArticleApprovalStepUpdate` (work-orders.service), `STEP_COLUMNS_CONFIG` and `STEPS_CONFIG` (two different shapes in the frontend), and the SQL trigger — with no shared source |
| 36 | No frontend tests and no test tooling |
| 37 | `users.agency_id` ↔ role consistency is unenforced in both the service and the schema |
| 38 | `findAgencySummaryById` does not select `active`, so an **inactive agency can still be assigned a new work order** — against §4.3's soft-disable intent |

---

## 11. Recommended order of work

**Close the SSD's core design decision first — these four restore §2.1 / §6.3 / §9:**

1. Strip `step2WebShootReceived` and `step3AiShootReceived` out of `updateArticleSchema`, and return `403 STEP_AUTOMATIC` if they are sent. *(finding 1)*
2. Fix finding 2 by **deleting** the branch rather than defining the function, and extend the trigger to `AFTER INSERT OR UPDATE OF qa_status` so one writer covers both paths. Then remove `getArticleApprovalStepUpdate` and the `stepData` argument from `updateWorkOrderAndArticleStep` — the trigger becomes the sole writer. *(findings 2, 3, 10)*
3. Recompute `overall_status` inside the trigger, from the six step booleans, so the derived column is never stale. *(finding 6)*
4. Add RLS policies on `articles` denying direct `UPDATE` of the four Step 2/3 columns to the application role, so step 1 above holds even if the API is bypassed — the SSD's "enforced at the database level". *(finding 4)*

**Then the missing flow pieces:**

5. Gate work-order creation on `step1SampleReceived` (API `422`/`409`, and filter the frontend article select). *(finding 7)*
6. Add paired Web + AI creation in one transaction, with a duplicate guard per `(article, category)`. *(finding 8)*
7. Stop nulling the QA audit fields on reject; keep the approval record. *(finding 14)*
8. Add `SELECT ... FOR UPDATE` and a current-status guard to approval. *(finding 15)*

**Then make the automation observable and provable:**

9. Fix `client.js` to read `payload.error.message` / `payload.error.code`. *(finding 12)*
10. Make `VITE_API_BASE_URL` required, drop the hardcoded IP, and serve over TLS. *(finding 13)*
11. Substitute something for the lost Realtime NFR — a `refetchInterval` on the articles query is the cheap version; SSE from the API is the honest one. *(finding 5)*
12. Write the trigger tests: web_shoot → step 2, ai_web_shoot → step 3, social_media → nothing, re-approval idempotence, approve-then-reject leaves the step done, insert-already-approved, and `overall_status` after each. Expand the seed so a fresh database can run the §2 flow. *(findings 18, 22)*

**Then the remaining alignment:** editor QA approval in the UI (20), agency scoping on articles (23), `social_media` in the UI (24), one shared step definition replacing the five (35), soft-delete instead of cascade (19), a backup job (16), and a step-history table for real auditability (17).

**And one documentation decision, which is yours to make:** the SSD still calls itself "Source of truth" while describing a Supabase/Next.js/Vercel system that was deliberately not built. Either re-issue the SSD at v2.0 over the Express/Prisma/JWT architecture — restating §9's four NFRs in terms that stack can actually satisfy — or record the re-platform as an accepted deviation with explicit owners for Realtime, RLS, and Backup. Leaving it as-is means every future reader measures the code against a design nobody intends to build.
