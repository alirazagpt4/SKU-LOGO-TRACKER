# Database: SKU Tracker, Phase 1

PostgreSQL 16, accessed through Prisma 6. Table names are snake_case; Prisma fields are camelCase mapped with `@map`.

**State:** migration `20261202090429_init_sku_tracker_sdd` is applied. This document describes **what is in the database now**, not a proposal. The Prisma file is `backend/prisma/schema.prisma`, mirrored for reading as `docs/schema.prisma`.

> This migration replaced an earlier normalised design (an `article_stages` table, a `work_order_items` table, `counters` and `audit_log`). Section 10 lists what changed and what the change cost, because several documented Phase 1 behaviours no longer have anywhere to live.

---

## 1. Principles as implemented

1. **The six pipeline steps are columns on `articles`**, one boolean plus one timestamp each. There is no stage table and no per-step history.
2. **Steps 2 and 3 have exactly one writer:** the database trigger `trg_work_orders_qa_approval_sync`, which fires when a work order's `qa_status` becomes `approved` (section 7).
3. **`overall_status` is stored**, not derived. Whoever changes a step is responsible for recomputing it (rule STEP-8 in `rules.md`).
4. **Every timestamp is `timestamptz(6)`.** Article `date_added` is a plain `date`.
5. **IDs are uuid.** Human codes (`SH-2010`, `WSW-0001`) are separate unique text columns.
6. **Deletes:** agencies and users are deactivated with `active`, never deleted. `work_orders.article_id` is `ON DELETE CASCADE`, so deleting an article would delete its work orders — which is why deleting articles is forbidden by rule (ART-5), not prevented by the schema.
7. **Money is not in the schema.** There is no price, size or colour column anywhere (section 10).

---

## 2. ER diagram

```mermaid
erDiagram
  agencies ||--o{ users : "employs"
  agencies ||--o{ work_orders : "is assigned"
  users ||--o{ articles : "created_by / updated_by"
  users ||--o{ work_orders : "created_by / qa_approved_by"
  articles ||--o{ work_orders : "is the subject of"
```

Four tables. One work order concerns exactly one article and one category.

---

## 3. Enums

| Enum | Values | Used by |
|---|---|---|
| `Role` | `admin`, `editor`, `viewer` | `users.role` |
| `OverallStatus` | `not_started`, `pending`, `delayed`, `done` | `articles.overall_status` |
| `WorkOrderCategory` | `social_media`, `web_shoot`, `ai_web_shoot` | `work_orders.category` |
| `QaStatus` | `pending`, `approved`, `rejected` | `work_orders.qa_status` |

Notes that matter:

- The roles are **`admin`, `editor`, `viewer`** — not the `admin, qa, agency` triple the earlier documents described. There is no `agency` role, although `users.agency_id` still exists for scoping. The permission mapping onto these three roles is an open decision (`rules.md` section 10, decision Q1).
- `OverallStatus` uses `pending` where the old design said `in_progress`, and `done` where it said `completed`.
- `delayed` exists in the enum but **nothing sets it**: there is no due-date column to compare against (open point O1).
- `social_media` is now a first-class category, so social work is representable in Phase 1 even though the PRD scoped it to Phase 2.
- `QaStatus` has no `submitted` value, so "the agency has delivered, QA has not looked yet" is indistinguishable from "just created". Both are `pending`.

---

## 4. Tables

### agencies
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text unique | `agencies_name_key` |
| active | boolean | default true |
| created_at | timestamptz(6) | default `CURRENT_TIMESTAMP` |

No `updated_at` column.

### users
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | text unique | login; `users_email_key` |
| password_hash | text | bcrypt cost 12, never plain |
| name | text | |
| role | enum `Role` | `admin`, `editor`, `viewer`; no default, must be given |
| agency_id | uuid FK agencies, nullable | `ON DELETE SET NULL`. Index `users_agency_id_idx` |
| active | boolean | default true |
| created_at | timestamptz(6) | default now |
| updated_at | timestamptz(6) | `@updatedAt`, no database default |

There is **no CHECK** tying `agency_id` to a role. Whether an external agency user is an `editor` or a `viewer`, and whether internal users must have `agency_id IS NULL`, is enforced in the service layer only (ACC-6).

### articles
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| sku_code | text unique | the only required intake field; `articles_sku_code_key` |
| name | text null | |
| vendor | text null | |
| date_added | date | `NOT NULL DEFAULT CURRENT_TIMESTAMP` (cast to date) |
| step_1_sample_received | boolean | default false |
| step_1_sample_received_at | timestamptz(6) null | |
| step_2_web_shoot_received | boolean | default false — **trigger-written** |
| step_2_web_shoot_received_at | timestamptz(6) null | **trigger-written** |
| step_3_ai_shoot_received | boolean | default false — **trigger-written** |
| step_3_ai_shoot_received_at | timestamptz(6) null | **trigger-written** |
| step_4_sample_returned | boolean | default false |
| step_4_sample_returned_at | timestamptz(6) null | |
| step_5_production_received | boolean | default false |
| step_5_production_received_at | timestamptz(6) null | |
| step_6_live_on_shopify | boolean | default false |
| step_6_live_on_shopify_at | timestamptz(6) null | |
| overall_status | enum `OverallStatus` | default `not_started`, **stored** |
| created_by | uuid FK users null | `ON DELETE SET NULL` |
| updated_by | uuid FK users null | `ON DELETE SET NULL`; also written by the trigger |
| created_at | timestamptz(6) | default now |
| updated_at | timestamptz(6) | `@updatedAt`; also written by the trigger |

Step order (1 to 6) lives in code (`backend/src/rules/steps.js`), not in the table — the column names carry the number as documentation only.

No index on `overall_status` (section 6).

### work_orders
One row = one article, one category, one agency.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| work_order_code | text unique | `WSW-0001` style; `work_orders_work_order_code_key` |
| category | enum `WorkOrderCategory` | no default, must be given |
| article_id | uuid FK articles | **`ON DELETE CASCADE`**. Index `work_orders_article_id_idx` |
| agency_id | uuid FK agencies | **`ON DELETE RESTRICT`**. Index `work_orders_agency_id_idx` |
| qa_status | enum `QaStatus` | default `pending` |
| qa_approved_at | timestamptz(6) null | set on approve; the trigger reads it |
| qa_approved_by | uuid FK users null | `ON DELETE SET NULL` |
| created_by | uuid FK users null | `ON DELETE SET NULL` |
| created_at | timestamptz(6) | default now |
| updated_at | timestamptz(6) | `@updatedAt` |

What is **not** here: no price, no shoe size, no colour, no delivery link, no `delivered_at` / `delivered_by`, no `reject_reason`, no separate `qa_rejected_at`. A rejection therefore records only `qa_status = 'rejected'`; the reason must be communicated outside the system until a later migration adds the column (O2, O3).

There is **no unique constraint on `(article_id, category)`**, so the same article can hold two `web_shoot` work orders at once. "One open work order per article and category" is a service rule (WO-5) with no database backing.

### Tables that no longer exist

`article_stages`, `work_order_items`, `counters`, `audit_log`. See section 10.

---

## 5. Stored status: `overall_status`

Because the column is stored, it can disagree with the step columns. The rule that keeps them together (`rules.md` STEP-8):

| Steps done (of 6) | `overall_status` |
|---|---|
| 0 | `not_started` |
| 1 to 5 | `pending` |
| 6 | `done` |
| any | `delayed` — not implemented; no due date exists (O1) |

Recompute expression, for a backfill or a consistency check:

```sql
WITH counted AS (
  SELECT id,
         step_1_sample_received::int + step_2_web_shoot_received::int
       + step_3_ai_shoot_received::int + step_4_sample_returned::int
       + step_5_production_received::int + step_6_live_on_shopify::int AS n
  FROM articles
), expected AS (
  SELECT id,
         CASE WHEN n = 0 THEN 'not_started'
              WHEN n = 6 THEN 'done'
              ELSE 'pending' END::"OverallStatus" AS want
  FROM counted
)
UPDATE articles a
SET overall_status = e.want
FROM expected e
WHERE e.id = a.id
  AND a.overall_status <> e.want
  AND a.overall_status <> 'delayed';
```

Run the `SELECT` half of this as a nightly consistency check during Phase 1. A non-zero row count means a write path skipped the recompute, which is a bug to fix rather than to paper over. The `delayed` exclusion is there so that a manually set `delayed` is not silently reset once a rule for it exists.

**Known gap:** the QA-approval trigger sets steps 2 and 3 but does **not** touch `overall_status`, so after an approval the article's status is stale until the API recomputes it. Section 7 gives the two ways to close this.

**Work order status** is `qa_status` directly; there is nothing to derive.

---

## 6. Indexes and the queries behind them

Present after the migration:

| Index | Kind | Serves |
|---|---|---|
| `agencies_name_key` | unique | agency name uniqueness |
| `users_email_key` | unique | login lookup |
| `users_agency_id_idx` | btree | users of an agency |
| `articles_sku_code_key` | unique | SKU uniqueness and lookup |
| `work_orders_work_order_code_key` | unique | code uniqueness and lookup |
| `work_orders_article_id_idx` | btree | work orders of an article |
| `work_orders_agency_id_idx` | btree | an agency's work orders |

Missing for queries this application actually runs:

| Query | Index needed | Why it is not urgent yet |
|---|---|---|
| QA queue: `WHERE qa_status = 'pending'` | `work_orders(qa_status)` | A few thousand rows; a sequential scan is fine until the table grows |
| Tracker filter: `WHERE overall_status = ?` | `articles(overall_status)` | Same, but add it before 5,000 articles |
| Tracker sort and search on `sku_code` | already covered by the unique index | |
| One open order per article and category | `UNIQUE (article_id, category) WHERE qa_status <> 'approved'` | Would also **enforce** WO-5 |

These belong in the next migration, never in an edit to the applied one (`Agents.md` H8).

---

## 7. Raw SQL in the migration: the QA-approval trigger

This is the one piece of behaviour that lives in the database rather than the service layer. It is appended to `migration.sql` after the Prisma-generated statements.

```sql
CREATE OR REPLACE FUNCTION fn_sync_article_steps_on_qa_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $fn$
DECLARE
  v_approved_at TIMESTAMPTZ := COALESCE(NEW.qa_approved_at, NOW());
BEGIN
  IF NEW.qa_status = 'approved'::"QaStatus"
     AND (OLD.qa_status IS DISTINCT FROM 'approved'::"QaStatus") THEN

    IF NEW.category = 'web_shoot'::"WorkOrderCategory" THEN
      UPDATE "articles"
      SET "step_2_web_shoot_received" = TRUE,
          "step_2_web_shoot_received_at" = COALESCE("step_2_web_shoot_received_at", v_approved_at),
          "updated_at" = v_approved_at,
          "updated_by" = COALESCE(NEW."qa_approved_by", "updated_by")
      WHERE "id" = NEW."article_id";

    ELSIF NEW.category = 'ai_web_shoot'::"WorkOrderCategory" THEN
      UPDATE "articles"
      SET "step_3_ai_shoot_received" = TRUE,
          "step_3_ai_shoot_received_at" = COALESCE("step_3_ai_shoot_received_at", v_approved_at),
          "updated_at" = v_approved_at,
          "updated_by" = COALESCE(NEW."qa_approved_by", "updated_by")
      WHERE "id" = NEW."article_id";
    END IF;
  END IF;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_work_orders_qa_approval_sync ON "work_orders";

CREATE TRIGGER trg_work_orders_qa_approval_sync
AFTER UPDATE OF "qa_status" ON "work_orders"
FOR EACH ROW
WHEN (NEW."qa_status" = 'approved'::"QaStatus" AND (OLD."qa_status" IS DISTINCT FROM 'approved'::"QaStatus"))
EXECUTE FUNCTION fn_sync_article_steps_on_qa_approval();
```

(The applied migration uses `$$` as the function delimiter; `$fn$` above is the same thing written so it can be pasted inside other quoting without surprises.)

### What it guarantees

| Behaviour | Detail |
|---|---|
| Category mapping | `web_shoot` sets step 2. `ai_web_shoot` sets step 3. `social_media` sets **nothing** — by design. |
| Timestamp | `qa_approved_at` if the update supplied one, otherwise `NOW()`. |
| Idempotent timestamp | `COALESCE(existing, v_approved_at)` keeps the **first** approval date if the step was already done. |
| Fires once per transition | The `WHEN` clause requires `OLD.qa_status IS DISTINCT FROM 'approved'`, so re-saving an approved row does nothing. |
| `rejected` to `approved` works | That is still a transition into `approved`, so a redelivered-then-approved order syncs correctly. |
| Attribution | Writes `articles.updated_by = qa_approved_by` and `articles.updated_at = v_approved_at`. |
| Atomicity | An `AFTER UPDATE` trigger runs inside the caller's transaction. If the article update fails, the work order update rolls back with it. This is what the old service rule ITM-7 asked for, now enforced by the database. |

The inner `IF` in the function duplicates the trigger's `WHEN` clause. That is harmless and makes the function safe to call from a second trigger later.

### What it does not do — read this before writing the approve endpoint

| # | Gap | Consequence | What to do |
|---|---|---|---|
| G1 | Does not recompute `articles.overall_status` | After an approval the tracker shows a stale overall status | Recompute in the service, in the same transaction as the approve, until a follow-up migration extends the trigger. Extending the trigger is the better long-term fix because it also covers direct SQL. |
| G2 | `AFTER UPDATE` only, not `AFTER INSERT` | A work order **inserted** with `qa_status = 'approved'` syncs nothing. Seed scripts and data imports hit this. | Always insert as `pending`, then update to `approved`. Noted in `prisma/seed.js` (section 9). |
| G3 | No step-order check | Approving a web shoot sets step 2 even when step 1 is not done | The service must refuse to create a work order for an article whose step 1 is not done (WO-4). |
| G4 | Nothing stops the API writing steps 2 and 3 directly | The "one writer" rule is now a convention, not a constraint | Service rule STEP-1, plus the test listed in `rules.md` section 11. A `BEFORE UPDATE` guard trigger is the durable fix. |
| G5 | No audit row | There is no `audit_log` table any more, so an approval leaves only `qa_approved_by` and `qa_approved_at` | Accepted for Phase 1; see section 10. |

### Checking the trigger is installed

```sql
SELECT tgname, tgenabled FROM pg_trigger
WHERE tgrelid = 'work_orders'::regclass AND NOT tgisinternal;
```

Because the block uses `CREATE OR REPLACE FUNCTION` and `DROP TRIGGER IF EXISTS`, re-running it is safe. `prisma migrate reset` on a local database recreates it, and a `pg_dump` restore includes it.

---

## 8. Migrations: how to run them

1. `migrate dev` needs a **shadow database**, so the database user must be allowed to create databases. Locally:
   ```
   sudo -u postgres psql -c "ALTER USER logo_user CREATEDB;"
   ```
   Do not grant this in production; remove it before go-live.
2. Run `migrate dev` against a local PostgreSQL. Run `migrate deploy` on the VPS.
3. **Never edit `20261202090429_init_sku_tracker_sdd`** — it is applied. Schema fixes go in a new migration.
4. Raw SQL belongs at the end of the generated `migration.sql`, written so that re-running is safe (`CREATE OR REPLACE`, `IF NOT EXISTS`, `DROP ... IF EXISTS`).
5. One person owns migrations (Dev A) so two migrations never share a parent.

### Next migration: the shortlist

Collected from sections 4, 6 and 7, in the order worth doing:

```sql
-- 1. Enforce WO-5 instead of only documenting it.
CREATE UNIQUE INDEX work_orders_one_open_per_article_category
  ON work_orders (article_id, category)
  WHERE qa_status <> 'approved';

-- 2. Indexes for the two filters the UI always applies.
CREATE INDEX work_orders_qa_status_idx ON work_orders (qa_status);
CREATE INDEX articles_overall_status_idx ON articles (overall_status);

-- 3. A done step must have a date, and a date implies done. One per step, 1 to 6.
ALTER TABLE articles ADD CONSTRAINT articles_step1_date_chk
  CHECK (step_1_sample_received = (step_1_sample_received_at IS NOT NULL));

-- 4. Approval must record who and when.
ALTER TABLE work_orders ADD CONSTRAINT work_orders_approval_chk
  CHECK (qa_status <> 'approved'
         OR (qa_approved_at IS NOT NULL AND qa_approved_by IS NOT NULL));
```

Item 1 makes a currently-possible state illegal, so existing rows must be checked before it is added. Each needs the owner's decision where it changes behaviour.

---

## 9. Seed data (development)

`backend/prisma/seed.js`, development only, never run against production.

- 1 `admin`, 1 `editor` acting as QA, 2 agencies with 1 user each
- 8 articles with varied step progress (SH-2001 to SH-2010), each with `overall_status` set consistently
- Work orders across all three categories and all three `qa_status` values

**Seed must respect gap G2:** insert work orders as `pending`, then `UPDATE` the ones that should be approved, so the trigger fires and the article steps match. Seeding an approved work order in a single `INSERT` produces data the application itself could never create.

---

## 10. What this migration dropped, and what it costs

The applied schema is considerably smaller than the design the other documents were originally written against. Recorded here so nobody reads an old draft and assumes a column exists.

| Dropped | Was used for | Effect now |
|---|---|---|
| `article_stages` table | per-step row with `source` and `source_item_id` | No record of **which** work order set step 2 or 3. Article detail can no longer show "Set by QA approval of WSW-0007" from the step itself; it must be inferred from `work_orders` by article and category. |
| `work_order_items` | one row per article × shoot type, carrying size, colour, price | Work orders are one article each. A multi-article assignment becomes N rows created in one transaction. |
| `price numeric(12,2)` | agency ledger (Phase 2), work order totals | No money in the system. The Phase 2 ledger needs a new column or table, and the UI cannot show totals. |
| `shoe_size`, `colour` | shoot instructions to the agency | Not capturable. Must be sent to the agency outside the app. |
| `delivery_link`, `delivered_at`, `delivered_by` | the agency's delivery step | **There is no delivery step in the database.** `qa_status` goes `pending` to `approved`/`rejected` with no `submitted` in between, so the system cannot tell "waiting on the agency" from "waiting on QA". |
| `reject_reason` | telling the agency what to fix | A rejection carries no reason. This breaks the reject-and-redeliver loop in `App Flow.md` F7. |
| `counters` table | gap-free `WSW-0001` codes under concurrency | Code generation has no home. Options in `rules.md` WO-7: a Postgres sequence, a locked read of the maximum code, or accepting gaps. Not yet decided. |
| `audit_log` table | AUD-1 to AUD-3, article history, `GET /articles/:id/history` | **No audit trail.** The only history is `created_by` / `updated_by` / `qa_approved_by` on the current row: who did the last thing, never the sequence. The history endpoint cannot be built. |
| `CHECK` constraints and the partial unique index | role/agency pairing, positive price, one open item per article, done-implies-date | All now service rules with no database backing. A bug in a service, or any direct SQL, can create data the rules forbid. |

**Recommendation, for the owner to accept or reject:** `reject_reason` and a `submitted` state are the two gaps that break a documented Phase 1 flow rather than only a Phase 2 feature. Both are small (one text column, one enum value) and worth adding in the next migration before the work-order module is built on the current shape. The audit log matters for the PRD's "every change has a recorded person and date" success criterion and is a larger piece of work.

---

## 11. Open points

| # | Point | Effect on the database |
|---|---|---|
| Q1 | How `admin`, `editor`, `viewer` map onto the old admin/QA/agency duties, and who may approve | None; service layer only. Blocks the auth module. |
| O1 | `delayed` status rule | Needs a due-date column on `work_orders` or `articles` before anything can set it |
| O2 | Delivery evidence: link, upload, or outside the app | Needs `delivery_link` or a files table, plus a `submitted` state |
| O3 | Rejection reason and rejection limit | Needs `reject_reason`, and a counter if a limit is wanted |
| O5 | Whether a work order can be changed after approval | A lock rule; no column change |
| O8 | Work order code generation | A Postgres sequence, or a replacement for `counters` |
| O9 | Audit trail | A new `audit_log` table, if the owner wants history back |
