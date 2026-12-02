# Database: SKU Tracker, Phase 1

PostgreSQL 16. Access through Prisma 6. The Prisma file is `schema.prisma` (delivered with this document). Table names are snake_case; Prisma fields are camelCase mapped with `@map`.

---

## 1. Principles

1. **Asset data is stored once.** Anything that can be calculated is not stored. Overall article status and work order status are derived.
2. **Stages 2 and 3 have exactly one writer:** the QA approval action. Each such stage row records which work order item set it (`source_item_id`).
3. **Money is `numeric(12,2)`**, never float. Currency is PKR (Rs).
4. **Every timestamp is `timestamptz`.** Article `date_added` is a plain `date`.
5. **Deletes are soft or blocked.** Agencies and users use `active`. Items and articles are not deleted once referenced.
6. **IDs are uuid.** Human codes (`SH-2010`, `WSW-0001`) are separate unique columns.

---

## 2. ER diagram

```mermaid
erDiagram
  agencies ||--o{ users : "has staff"
  agencies ||--o{ work_orders : "receives"
  users ||--o{ articles : "creates"
  articles ||--|{ article_stages : "has 6"
  work_orders ||--|{ work_order_items : "contains"
  articles ||--o{ work_order_items : "shot in"
  work_order_items ||--o| article_stages : "sets stage 2 or 3"
  users ||--o{ audit_log : "acts"
```

---

## 3. Tables

### agencies
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text unique | |
| active | boolean | default true |
| created_at | timestamptz | |

### users
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | text unique | login |
| password_hash | text | bcrypt or argon2, never plain |
| name | text | |
| role | enum `admin, qa, agency` | |
| agency_id | uuid FK agencies, nullable | required if role = agency, forbidden otherwise (CHECK, section 6) |
| active | boolean | default true |
| created_at, updated_at | timestamptz | |

### articles
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| sku_code | text unique | the only required intake field |
| name | text null | |
| vendor | text null | |
| date_added | date | default today |
| created_by | uuid FK users null | |
| created_at, updated_at | timestamptz | |

### article_stages
Six rows per article, created in the same transaction as the article.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| article_id | uuid FK articles | cascade delete |
| stage | enum | `sample_received, web_shoot_received, ai_shoot_received, sample_returned, production_received, live_on_shopify` |
| status | enum `not_started, done` | default not_started |
| completed_at | timestamptz null | set when done |
| completed_by | uuid FK users null | the admin, or the QA user for stages 2 and 3 |
| source | enum `manual, work_order` | `work_order` only for stages 2 and 3 |
| source_item_id | uuid FK work_order_items null | which approved item set it |

Unique `(article_id, stage)`. Index `(stage, status)`.

Stage order (sequence number 1 to 6) lives in code (`rules.md`), not in the table.

### work_orders
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| code | text unique | `WSW-0001`, from the counters table |
| agency_id | uuid FK agencies | one agency per work order |
| created_by | uuid FK users null | |
| created_at, updated_at | timestamptz | |

### work_order_items
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| work_order_id | uuid FK work_orders | cascade delete |
| article_id | uuid FK articles | |
| type | enum `web_shoot, ai_shoot` | |
| shoe_size | text | text because sizes can be ranges or EU/UK/US |
| colour | text | |
| price | numeric(12,2) | greater than 0 (CHECK) |
| status | enum `pending, submitted, approved, rejected` | default pending |
| assigned_at | timestamptz | date 1: default now |
| delivery_link | text null | |
| delivered_at, delivered_by | timestamptz, uuid null | date 2 |
| qa_decided_at, qa_decided_by | timestamptz, uuid null | date 3 (approve or reject) |
| reject_reason | text null | required on reject (service rule) |

Unique `(work_order_id, article_id, type)`. Indexes on `work_order_id`, `article_id`, `status`.

### counters
`key` text PK, `value` int. Row `WSW` holds the last used number. Incremented inside the work-order-creation transaction so codes never repeat or skip under concurrency.

### audit_log
Append-only. `actor_id`, `action` (e.g. `stage.set`, `item.approve`), `entity_type`, `entity_id`, `before` json, `after` json, `created_at`. Indexed by `(entity_type, entity_id)` and `created_at`.

---

## 4. Derived values (not stored)

**Article overall status**
```sql
SELECT a.id,
  CASE
    WHEN count(*) FILTER (WHERE s.status = 'done') = 0 THEN 'not_started'
    WHEN count(*) FILTER (WHERE s.status = 'done') = 6 THEN 'completed'
    ELSE 'in_progress'
  END AS overall_status
FROM articles a
JOIN article_stages s ON s.article_id = a.id
GROUP BY a.id;
```

**Work order status:** all items approved = completed; any item submitted = awaiting_qa; otherwise open. Computed in the service from the items.

**Agency ledger (Phase 2):** sum of `price` of approved items grouped by agency. Needs no new table.

---

## 5. Key queries and the indexes behind them

| Query | Index used |
|---|---|
| Tracker list with 6 stages per article | `article_stages(article_id)` via unique index |
| Articles ready for a new work order | `article_stages(stage, status)` plus the partial unique index below |
| Agency's work orders | `work_orders(agency_id)` |
| QA queue (submitted items) | `work_order_items(status)` |
| Item history of an article | `work_order_items(article_id)` |

---

## 6. Raw SQL to add to the first migration

Prisma cannot express these. After `prisma migrate dev --create-only --name init`, append this to the generated `migration.sql`, then apply.

```sql
-- An agency user must have an agency; other roles must not.
ALTER TABLE users ADD CONSTRAINT users_agency_role_chk
  CHECK ((role = 'agency') = (agency_id IS NOT NULL));

-- Prices must be positive.
ALTER TABLE work_order_items ADD CONSTRAINT items_price_chk CHECK (price > 0);

-- One open item per article and type (an article can be in only one open WSW).
CREATE UNIQUE INDEX items_one_open_per_article_type
  ON work_order_items (article_id, type)
  WHERE status <> 'approved';

-- Only stages 2 and 3 may come from a work order.
ALTER TABLE article_stages ADD CONSTRAINT stages_source_chk
  CHECK (source = 'manual' OR stage IN ('web_shoot_received', 'ai_shoot_received'));

-- A done stage must have a date.
ALTER TABLE article_stages ADD CONSTRAINT stages_done_date_chk
  CHECK (status <> 'done' OR completed_at IS NOT NULL);

-- Seed the WSW counter.
INSERT INTO counters (key, value) VALUES ('WSW', 0) ON CONFLICT DO NOTHING;
```

---

## 7. Migrations: how to run them (important for this setup)

1. `migrate dev` needs a **shadow database**, which means the database user must be allowed to create databases. On the VPS:
   ```
   sudo -u postgres psql -c "ALTER USER logo_user CREATEDB;"
   ```
   Remove it again before going to production.
2. Run `migrate dev` on a laptop through the SSH tunnel (port 5433). Run `migrate deploy` on the VPS for production.
3. **Two developers, one shared database:** only one person runs `migrate dev` at a time, and the migration folder is committed to git. If both change the schema on the same day, one pulls the other's migration first. Safer: each developer keeps a local Postgres for development and the VPS database is only for staging and production.
4. Never edit a migration that has already been applied.

---

## 8. Seed data (development)

- 1 admin, 1 qa, 2 agencies with 1 agency user each
- 8 articles with varied stage progress (mirrors the demo: SH-2001 to SH-2010)
- 2 work orders with items in each status

Seed script lives in `backend/prisma/seed.js`.

---

## 9. Open points

| # | Point | Effect |
|---|---|---|
| O1 | "Delayed" status | May need a `due_date` column on `work_order_items` |
| O2 | Links vs file upload | A file table would be added |
| O5 | Price edit after approval | Would need price history or a lock |
| A3 | Third date is QA decided date | Already modelled as `qa_decided_at` |
