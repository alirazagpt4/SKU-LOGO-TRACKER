# API Design: SKU Tracker, Phase 1

REST over JSON. Base path `/api/v1`. This document is the contract between backend and frontend: the frontend builds against it, the backend implements it. Behaviour and error codes come from `rules.md`; tables come from `Database.md`.

**Aligned with migration `20261202090429_init_sku_tracker_sdd`.** The work-order-items resource is gone, roles are `admin`/`editor`/`viewer`, steps are fields on the article, and `overallStatus` is stored rather than derived. Section 12 lists what changed from the earlier draft.

---

## 1. Conventions

| Topic | Convention |
|---|---|
| Auth | `Authorization: Bearer <token>` on every route except login and health |
| Success | `{ "data": ... }`; lists add `"meta": { "page", "pageSize", "total" }` |
| Error | `{ "error": { "code", "message" } }` (codes in `rules.md` section 10) |
| Ids | uuid strings |
| Dates | ISO 8601 UTC strings (`2026-12-02T10:15:00.000Z`); article `dateAdded` is `YYYY-MM-DD` |
| Casing | camelCase in JSON, snake_case only in the database |
| Pagination | `page` (from 1), `pageSize` (default 20, max 100) |
| Search | `search` matches SKU code and name, case-insensitive |
| Unknown fields | Rejected with 400 `VALIDATION` |

There is **no money in the API**, because there is no price column (`Database.md` section 10). The earlier "money is a string with 2 decimals" convention has nothing to apply to; keep the convention in mind for when a price column returns.

`allowedActions` and each step's `state` are computed by the service so the frontend never re-implements a rule. `overallStatus` is **read from the column**, not computed per request — if it looks wrong, the bug is in a write path (`rules.md` STEP-8), not in the read.

---

## 2. Endpoint overview

| # | Method | Path | Roles |
|---|---|---|---|
| 1 | GET | `/health`, `/health/ready` | public |
| 2 | POST | `/auth/login` | public |
| 3 | GET | `/auth/me` | any |
| 4 | GET | `/agencies` | admin, editor |
| 5 | POST | `/agencies` | admin |
| 6 | PATCH | `/agencies/:id` | admin |
| 7 | GET | `/users` | admin |
| 8 | POST | `/users` | admin |
| 9 | PATCH | `/users/:id` | admin |
| 10 | GET | `/articles` | any (agency-scoped users filtered) |
| 11 | POST | `/articles` | admin, editor |
| 12 | GET | `/articles/:id` | any (own agency only, if scoped) |
| 13 | PATCH | `/articles/:id` | admin, editor |
| 14 | PUT | `/articles/:id/steps/:step` | admin, editor |
| 15 | GET | `/work-orders` | any (own agency only, if scoped) |
| 16 | POST | `/work-orders` | admin, editor |
| 17 | GET | `/work-orders/:id` | any (own agency only, if scoped) |
| 18 | POST | `/work-orders/:id/approve` | per decision Q1 (default admin, editor) |
| 19 | POST | `/work-orders/:id/reject` | per decision Q1 (default admin, editor) |

Endpoints **not** in Phase 1, and why:

| Was | Why it is gone |
|---|---|
| `GET /articles/:id/history` | No `audit_log` table (`rules.md` AUD-4) |
| `PATCH /work-order-items/:id` | No items, and nothing editable on a work order (WO-9) |
| `POST /work-order-items/:id/deliver` | No delivery fields and no `submitted` state (`Database.md` section 10) |
| `GET /work-order-items` | Replaced by `GET /work-orders?qaStatus=pending` |

---

## 3. Auth

### POST `/auth/login`
Request
```json
{ "email": "admin@logo.com", "password": "........" }
```
Response 200
```json
{ "data": {
  "token": "<jwt>",
  "user": { "id": "...", "name": "Ali", "email": "admin@logo.com",
            "role": "admin", "agencyId": null }
}}
```
Errors: 400 `VALIDATION`, 401 `UNAUTHENTICATED` ("Invalid email or password", the same message whether the email or the password was wrong), 429 `TOO_MANY_REQUESTS`. Login is rate limited (10 attempts per 15 minutes per IP and email).

`role` is one of `admin`, `editor`, `viewer`. `agencyId` is non-null for an external agency user and null for internal staff (`rules.md` ACC-6).

### GET `/auth/me`
Returns the same `user` object, plus the permission flags the UI needs so it does not hard-code the role table:

```json
{ "data": { "id": "...", "name": "Ali", "role": "admin", "agencyId": null,
            "can": { "manageArticles": true, "manageWorkOrders": true,
                     "decideQa": true, "manageUsers": true } }}
```

`can.decideQa` is where open decision Q1 (`rules.md` section 2) surfaces: the frontend reads the flag and never checks `role === 'admin'` itself. Changing Q1 then changes one service function, not the UI.

Token: JWT, expires in 12 hours, payload carries only the user id. Role and agency are re-read from the database on every request (`rules.md` ACC-1).

---

## 4. Agencies and users

### GET `/agencies`
Query: `active=true|false` (optional). Response: list of `{ id, name, active, createdAt }`.

### POST `/agencies`
Request `{ "name": "Metro Leather Works" }`. Response 201 with the agency. Error: 409 `DUPLICATE`.

### PATCH `/agencies/:id`
Request `{ "name"?, "active"? }`. An agency is deactivated, never deleted (`agencies` has no delete path and `work_orders.agency_id` is `ON DELETE RESTRICT`).

### GET `/users`
Query: `role`, `agencyId`, `active`, `search`. Response: users without any password field.

### POST `/users`
```json
{ "name": "Sara", "email": "sara@metro.com", "password": "at-least-10-chars",
  "role": "viewer", "agencyId": "<uuid>" }
```
`agencyId` is required for an external agency user and must be absent for internal staff (`rules.md` ACC-6, service-enforced only — there is no database CHECK). Errors: 400 `VALIDATION`, 409 `DUPLICATE`.

### PATCH `/users/:id`
Any of `name`, `role`, `agencyId`, `active`, `password` (admin reset).

---

## 5. Articles and the SKU Tracker

### Article object (list and detail)

The six steps are columns, but the API presents them as an ordered array so the frontend renders a loop rather than twelve named fields:

```json
{
  "id": "...",
  "skuCode": "SH-2010",
  "name": "Chelsea Italian Cut",
  "vendor": null,
  "dateAdded": "2026-12-01",
  "overallStatus": "pending",
  "progress": { "done": 3, "total": 6 },
  "updatedAt": "2026-12-02T09:15:00.000Z",
  "updatedBy": { "id": "...", "name": "Ali" },
  "steps": [
    { "order": 1, "key": "sample_received", "label": "Sample received",
      "done": true, "completedAt": "2026-12-01T09:00:00.000Z",
      "automatic": false, "state": "done" },
    { "order": 2, "key": "web_shoot_received", "label": "Web shoot received",
      "done": false, "completedAt": null,
      "automatic": true, "state": "automatic",
      "setBy": null },
    { "order": 3, "key": "ai_shoot_received", "label": "AI shoot received",
      "done": true, "completedAt": "2026-12-02T09:15:00.000Z",
      "automatic": true, "state": "done",
      "setBy": { "workOrderId": "...", "workOrderCode": "WSW-0007",
                 "category": "ai_web_shoot" } },
    { "order": 4, "key": "sample_returned", "label": "Sample returned",
      "done": false, "completedAt": null,
      "automatic": false, "state": "locked" }
  ]
}
```

`state` is one of:

| `state` | Meaning |
|---|---|
| `done` | The step is complete |
| `available` | A manual step whose prerequisites are met; can be set now |
| `locked` | A manual step whose prerequisites are not met |
| `automatic` | Step 2 or 3, not yet done; only a QA approval can set it |

`setBy` on steps 2 and 3 is **derived, not stored.** The schema no longer records which work order set a step (`Database.md` section 10), so the service looks for the article's approved work order in the matching category and reports it. If an article somehow has two approved `web_shoot` orders, report the earliest `qaApprovedAt` and nothing else — do not guess.

`completedBy` is **not** available per step. Only the article's last writer is stored (`updatedBy`), so a per-step actor would be a fabrication. The UI must not show one (`rules.md` AUD-4).

### GET `/articles`
Query: `search`, `status` (`not_started|pending|delayed|done`), `readyForWorkOrder=true` with `category=<category>` (step 1 done and no open order of that category), `page`, `pageSize`. Sorted by `skuCode` ascending. A user with `agencyId` set sees only articles that appear in their agency's work orders.

`status` filters the stored `overall_status` column directly. Note for the backend: there is no index on it yet (`Database.md` section 6).

### POST `/articles`
```json
{ "skuCode": "SH-2010", "name": "Chelsea Italian Cut", "vendor": null }
```
Only `skuCode` is required; it is stored upper case and trimmed. Response 201 with the article object: all six steps not done, `overallStatus: "not_started"`. Errors: 400 `VALIDATION`, 409 `DUPLICATE`.

### GET `/articles/:id`
The article object plus `workOrders`: every work order for this article, with `{ id, workOrderCode, category, qaStatus, agency, createdAt, qaApprovedAt }`.

### PATCH `/articles/:id`
`{ "name"?, "vendor"? }`. The SKU code cannot be changed (ART-6). Sets `updatedBy` to the caller.

### PUT `/articles/:id/steps/:step`
`:step` is a step key: `sample_received`, `sample_returned`, `production_received`, `live_on_shopify`. The two automatic keys are accepted by the router but always refused, so the error is a clear 403 rather than a 404.

```json
{ "done": true }
```
or `{ "done": false }` to undo. Response 200 with the full updated article object, including the recomputed `overallStatus` — the frontend must use the response rather than assuming, because the status is a stored column.

Errors: 403 `STEP_AUTOMATIC` (steps 2 and 3, any caller), 403 `FORBIDDEN`, 409 `STEP_PREVIOUS_NOT_DONE`, `STEP_ALREADY_DONE`, `STEP_HAS_LATER_DONE`, `STEP1_IN_USE`, 404 `NOT_FOUND`.

---

## 6. Work orders

One work order is **one article, one category, one agency**. There is no items array.

### Work order object
```json
{
  "id": "...",
  "workOrderCode": "WSW-0007",
  "category": "web_shoot",
  "qaStatus": "pending",
  "article": { "id": "...", "skuCode": "SH-2010", "name": "Chelsea Italian Cut" },
  "agency": { "id": "...", "name": "Metro Leather Works" },
  "createdAt": "2026-12-02T10:00:00.000Z",
  "createdBy": { "id": "...", "name": "Ali" },
  "qaApprovedAt": null,
  "qaApprovedBy": null,
  "affectsStep": 2,
  "allowedActions": ["approve", "reject"]
}
```

| Field | Note |
|---|---|
| `qaStatus` | `pending`, `approved` or `rejected`. This **is** the work order's status; nothing is derived |
| `affectsStep` | `2` for `web_shoot`, `3` for `ai_web_shoot`, `null` for `social_media`. Lets the UI say what an approval will do (`rules.md` QA-7) |
| `allowedActions` | Any of `approve`, `reject`, computed from the caller's role and `qaStatus`. Empty once approved |
| `qaApprovedBy` | Only ever set for an approval. A rejection records no actor and no time (`rules.md` QA-13) |

There is no `deliveryLink`, `deliveredAt`, `shoeSize`, `colour`, `price` or `rejectReason` field, because there is no column for any of them.

### GET `/work-orders`
Query: `search` (work order code, article SKU or name), `qaStatus` (`pending|approved|rejected`), `category`, `agencyId` (ignored for agency-scoped users), `articleId`, `page`, `pageSize`.

`?qaStatus=pending` is the QA queue; it replaces the old `GET /work-order-items`. A user with `agencyId` set is always limited to their own agency, whatever the query says (`rules.md` ACC-2).

List rows carry the same shape as above minus `createdBy`.

### POST `/work-orders`
Creates one or more work orders in a single transaction. The batch form exists because one request from the UI ("send these three articles to Metro for a web shoot") is now several rows.

```json
{
  "agencyId": "<uuid>",
  "category": "web_shoot",
  "articleIds": ["<uuid>", "<uuid>"]
}
```

Response 201:
```json
{ "data": { "workOrders": [ { "...": "work order object" } ] } }
```

All or nothing (`rules.md` WO-6): if any article fails a check, nothing is created and the message names the SKU code that failed. Codes are generated server-side; a client-supplied `workOrderCode` is rejected as an unknown field.

Errors: 400 `VALIDATION`, 400 `AGENCY_INVALID`, 409 `ARTICLE_NOT_READY` (step 1 not done), 409 `ARTICLE_IN_OPEN_WORK_ORDER` (an unapproved order of the same category exists), 409 `DUPLICATE` (code collision — retry).

### GET `/work-orders/:id`
The work order object. An agency-scoped user gets 404 for another agency's order (`rules.md` ACC-3).

### POST `/work-orders/:id/approve`
No body. Roles per decision Q1 (default `admin` and `editor`).

Response 200:
```json
{ "data": {
  "workOrder": { "id": "...", "qaStatus": "approved",
                 "qaApprovedAt": "2026-12-02T11:00:00.000Z",
                 "qaApprovedBy": { "id": "...", "name": "Ali" },
                 "allowedActions": [] },
  "article": { "...": "the full article object, re-read after the trigger ran" }
}}
```

The article is returned in full, and must be: the database trigger has just set step 2 or step 3, and the service has recomputed `overallStatus` (`rules.md` QA-5). Returning it lets the tracker update without a second call, and makes the trigger's effect visible in the response rather than something the client has to assume.

For a `social_media` order the article comes back unchanged and `affectsStep` was `null`. The UI must not claim a step moved.

Errors: 403 `FORBIDDEN`, 404 `NOT_FOUND`, 409 `WORK_ORDER_NOT_PENDING`, 409 `WORK_ORDER_LOCKED` (already approved).

### POST `/work-orders/:id/reject`
```json
{ "reason": "Sole is not visible in photo 3" }
```
`reason` is required, 3 to 500 characters. **It is validated and logged but not stored** — there is no `reject_reason` column (`rules.md` QA-12). The API keeps the field so that adding the column later needs no contract change, and so the reason reaches the application log.

Response 200 with the work order object (`qaStatus: "rejected"`). `qaApprovedAt` and `qaApprovedBy` stay `null`.

Errors: 400 `VALIDATION`, 403 `FORBIDDEN`, 404 `NOT_FOUND`, 409 `WORK_ORDER_NOT_PENDING`.

> **Tell the owner:** the rejection reason the user types is not retrievable from the database, and neither is who rejected or when. The UI should say so at the point of rejection rather than implying a record is kept. Open point O3.

---

## 7. Status codes used

| Code | Meaning here |
|---|---|
| 200 | OK |
| 201 | Created |
| 400 | Validation failed |
| 401 | Not logged in or bad token |
| 403 | Role not allowed, or an automatic step was addressed |
| 404 | Not found, or belongs to another agency |
| 409 | Rule conflict (step order, work order state, duplicate) |
| 413 | Body over 100 KB |
| 429 | Too many login attempts |
| 500 | Unexpected error (no details exposed) |

---

## 8. Cross-cutting

- **CORS:** only the origins listed in `.env` (`CORS_ORIGINS`), never `*` in production.
- **Request size:** JSON body limit 100 KB.
- **Idempotency:** repeating approve returns 409, never a second effect. The trigger is also idempotent on its own (`rules.md` QA-9), so a retry cannot overwrite the original step date.
- **Versioning:** breaking changes go to `/api/v2`; `/api/v1` is frozen after the first release.
- **Logging:** method, path, status, duration and user id; never request bodies or tokens. The one deliberate exception is the rejection reason (QA-12), logged because nothing else records it.
- **Realtime:** not in Phase 1. The frontend refetches after each action and every 30 seconds on the tracker screen.

---

## 9. Frontend usage map

| Screen | Calls |
|---|---|
| Login | 2, 3 |
| SKU Tracker | 10, 11, 14, 12 |
| Add Article | 11 |
| Work Orders list | 15 |
| Add Work Order | 10 with `readyForWorkOrder=true&category=...`, 4, 16 |
| Work Order detail | 17, 18, 19 |
| QA queue | 15 with `qaStatus=pending` |
| Admin | 4 to 9 |

---

## 10. Response shape notes for the backend

Two places where the API deliberately hides a schema shortcoming rather than passing it to the client:

1. **Steps as an array.** The database has twelve step columns. The API emits an ordered array built from `src/rules/steps.js`, so adding a seventh step later is a schema change plus one entry in that file, not a frontend rewrite.
2. **`setBy` on automatic steps.** Derived by looking up the article's approved work order in the matching category, because the link column was dropped. Where it cannot be determined, return `null`; never guess a work order.

One place where it does **not** hide anything, on purpose:

3. **`overallStatus`** is returned straight from the column. If it disagrees with `progress.done`, the API has a bug in a write path, and masking it in the read would hide that. The nightly consistency check in `Database.md` section 5 is the backstop.

---

## 11. Open points

| # | Point | Effect on the API |
|---|---|---|
| Q1 | Which roles may approve | `can.decideQa` on `/auth/me`; the role column on endpoints 18 and 19 |
| O1 | `delayed` status | A due date field and a way to set the status; `status=delayed` already filters |
| O2 | Delivery evidence and a `submitted` state | A deliver endpoint, a `deliveryLink` field, a fourth `qaStatus` value |
| O3 | Rejection reason and rejecter | `rejectReason`, `qaDecidedAt`, `qaDecidedBy` on the work order object |
| O8 | Work order code generation | None; server-side either way |
| O9 | Audit trail | Restores `GET /articles/:id/history` |
| — | Realtime | Server-sent events, without changing these endpoints |

---

## 12. Changes from the pre-migration draft

| Change | Reason |
|---|---|
| Roles are `admin`/`editor`/`viewer`; `can.*` flags added to `/auth/me` | The `Role` enum changed and has no `qa` value |
| `/articles/:id/stages/:stage` → `/articles/:id/steps/:step`, body `{ done }` not `{ status }` | Steps are booleans on the article |
| Step objects gained `state: "automatic"` and lost `completedBy` | No per-step actor is stored |
| `overallStatus` values are `not_started`/`pending`/`delayed`/`done` | Enum values changed from `not_started`/`in_progress`/`completed` |
| All four `/work-order-items/*` endpoints removed | The table does not exist |
| `POST /work-orders` takes `category` + `articleIds`, returns an array | A work order is one article and one category |
| Approve and reject moved onto `/work-orders/:id` | There is nothing smaller to act on |
| `deliver` endpoint removed | No delivery columns, no `submitted` state |
| Money convention unused | No price column |
| `GET /articles/:id/history` removed | No `audit_log` table |
