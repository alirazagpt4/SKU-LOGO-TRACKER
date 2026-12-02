# API Design: SKU Tracker, Phase 1

REST over JSON. Base path `/api/v1`. This document is the contract between backend and frontend: the frontend builds against it, the backend implements it. Behaviour and error codes come from `rules.md`; tables come from `Database.md`.

---

## 1. Conventions

| Topic | Convention |
|---|---|
| Auth | `Authorization: Bearer <token>` on every route except login and health |
| Success | `{ "data": ... }`; lists add `"meta": { "page", "pageSize", "total" }` |
| Error | `{ "error": { "code", "message" } }` (codes in `rules.md` section 9) |
| Ids | uuid strings |
| Dates | ISO 8601 UTC strings (`2026-12-02T10:15:00.000Z`); article `dateAdded` is `YYYY-MM-DD` |
| Money | string with 2 decimals (`"1500.00"`), never a JSON number |
| Casing | camelCase in JSON, snake_case only in the database |
| Pagination | `page` (from 1), `pageSize` (default 20, max 100) |
| Search | `search` matches SKU code and name, case-insensitive |
| Unknown fields | Rejected with 400 `VALIDATION` |

Computed fields (`overallStatus`, work order `status`, `allowedActions`, stage `state`) are calculated by the service so the frontend never re-implements a rule.

---

## 2. Endpoint overview

| # | Method | Path | Roles |
|---|---|---|---|
| 1 | GET | `/health`, `/health/ready` | public |
| 2 | POST | `/auth/login` | public |
| 3 | GET | `/auth/me` | any |
| 4 | GET | `/agencies` | admin |
| 5 | POST | `/agencies` | admin |
| 6 | PATCH | `/agencies/:id` | admin |
| 7 | GET | `/users` | admin |
| 8 | POST | `/users` | admin |
| 9 | PATCH | `/users/:id` | admin |
| 10 | GET | `/articles` | admin, qa, agency (filtered) |
| 11 | POST | `/articles` | admin |
| 12 | GET | `/articles/:id` | admin, qa, agency (own) |
| 13 | PATCH | `/articles/:id` | admin |
| 14 | PUT | `/articles/:id/stages/:stage` | admin |
| 15 | GET | `/articles/:id/history` | admin, qa |
| 16 | GET | `/work-orders` | admin, qa, agency (own) |
| 17 | POST | `/work-orders` | admin |
| 18 | GET | `/work-orders/:id` | admin, qa, agency (own) |
| 19 | PATCH | `/work-order-items/:itemId` | admin |
| 20 | POST | `/work-order-items/:itemId/deliver` | agency |
| 21 | POST | `/work-order-items/:itemId/approve` | qa |
| 22 | POST | `/work-order-items/:itemId/reject` | qa |
| 23 | GET | `/work-order-items` | admin, qa |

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
  "user": { "id": "...", "name": "Ali", "email": "admin@logo.com", "role": "admin", "agencyId": null }
}}
```
Errors: 400 `VALIDATION`, 401 `UNAUTHENTICATED` ("Invalid email or password", same message for wrong email or password). Login is rate limited (10 attempts per 15 minutes per IP and email).

### GET `/auth/me`
Returns the same `user` object. Used by the frontend on page load.

Token: JWT, expires in 12 hours, payload carries only the user id. Role and agency are re-read from the database on every request (`rules.md` ACC-1).

---

## 4. Agencies and users (admin)

### GET `/agencies`
Query: `active=true|false` (optional). Response: list of `{ id, name, active }`.

### POST `/agencies`
Request `{ "name": "Metro Leather Works" }`. Response 201 with the agency. Error: 409 `DUPLICATE`.

### PATCH `/agencies/:id`
Request `{ "name"?, "active"? }`.

### GET `/users`
Query: `role`, `agencyId`, `active`, `search`. Response: list of users without password data.

### POST `/users`
```json
{ "name": "Sara", "email": "sara@metro.com", "password": "at-least-10-chars",
  "role": "agency", "agencyId": "<uuid>" }
```
`agencyId` required for `agency`, forbidden for others (`rules.md` ACC-6). Errors: 400 `VALIDATION`, 409 `DUPLICATE`.

### PATCH `/users/:id`
Any of `name`, `role`, `agencyId`, `active`, `password` (admin reset).

---

## 5. Articles and SKU Tracker

### Article object (list and detail)
```json
{
  "id": "...",
  "skuCode": "SH-2010",
  "name": "Chelsea Italian Cut",
  "vendor": null,
  "dateAdded": "2026-12-01",
  "overallStatus": "in_progress",
  "progress": { "done": 3, "total": 6 },
  "stages": [
    { "order": 1, "stage": "sample_received", "status": "done",
      "completedAt": "2026-12-01T09:00:00.000Z",
      "completedBy": { "id": "...", "name": "Ali" },
      "source": "manual", "automatic": false, "state": "done" },
    { "order": 2, "stage": "web_shoot_received", "status": "not_started",
      "completedAt": null, "completedBy": null,
      "source": "manual", "automatic": true, "state": "locked" },
    { "order": 4, "stage": "sample_returned", "status": "not_started",
      "completedAt": null, "completedBy": null,
      "source": "manual", "automatic": false, "state": "locked" }
  ]
}
```
`state` is one of `done`, `available` (can be set now), `locked`. For `automatic: true` stages the frontend shows the lock icon and the tooltip from `App Flow.md`. (The example shows three of the six stages.)

### GET `/articles`
Query: `search`, `status` (`not_started|in_progress|completed`), `readyForWorkOrder=true` (admin only: stage 1 done and no open item), `page`, `pageSize`. Sorted by `skuCode` ascending. For agency users the list is limited to articles in their agency's work orders.

### POST `/articles`
```json
{ "skuCode": "SH-2010", "name": "Chelsea Italian Cut", "vendor": null }
```
Only `skuCode` required. Response 201 with the article object. Errors: 400 `VALIDATION`, 409 `DUPLICATE`.

### GET `/articles/:id`
Article object plus `workOrderItems`: the items that include this article (code of the work order, type, status, agency name).

### PATCH `/articles/:id`
`{ "name"?, "vendor"? }`. The SKU code cannot be changed in Phase 1.

### PUT `/articles/:id/stages/:stage`
`:stage` is one of the stage keys. Only manual stages (1, 4, 5, 6).
```json
{ "status": "done" }
```
or `{ "status": "not_started" }` for undo. Response 200 with the updated article object.
Errors: 403 `STAGE_AUTOMATIC`, 409 `STAGE_PREVIOUS_NOT_DONE`, `STAGE_ALREADY_DONE`, `STAGE_HAS_LATER_DONE`, `STAGE1_IN_USE`, 404.

### GET `/articles/:id/history`
Audit entries for this article and its stages, newest first: `{ action, actor, at, details }`.

---

## 6. Work orders

### Work order object
```json
{
  "id": "...",
  "code": "WSW-0007",
  "status": "open",
  "agency": { "id": "...", "name": "Metro Leather Works" },
  "createdAt": "2026-12-02T10:00:00.000Z",
  "items": [
    {
      "id": "...",
      "article": { "id": "...", "skuCode": "SH-2010", "name": "Chelsea Italian Cut" },
      "type": "web_shoot",
      "shoeSize": "42",
      "colour": "Black",
      "price": "1500.00",
      "status": "pending",
      "assignedAt": "2026-12-02T10:00:00.000Z",
      "deliveryLink": null,
      "deliveredAt": null,
      "qaDecidedAt": null,
      "rejectReason": null,
      "allowedActions": ["edit"]
    }
  ]
}
```
`status` is `open | awaiting_qa | completed`. `allowedActions` depends on the caller's role and the item's status: any of `edit`, `deliver`, `approve`, `reject`. The frontend shows only those buttons.

### GET `/work-orders`
Query: `search` (work order code, article code or name), `status`, `agencyId` (admin and qa only), `page`, `pageSize`. Agency users are always limited to their own agency. List items carry `{ id, code, status, agency, articleCount, itemCount, createdAt }`, not the full items.

### POST `/work-orders`
```json
{
  "agencyId": "<uuid>",
  "articles": [
    {
      "articleId": "<uuid>",
      "web": { "shoeSize": "42", "colour": "Black", "price": "1500.00" },
      "ai":  { "shoeSize": "42", "colour": "Black", "price": "1200.00" }
    }
  ]
}
```
Both `web` and `ai` are required for every article. Response 201 with the work order object.
Errors: 400 `VALIDATION`, 400 `AGENCY_INVALID`, 409 `ARTICLE_NOT_READY`, 409 `ARTICLE_IN_OPEN_WORK_ORDER`. For the two 409 errors the message names the SKU code that failed. Creation is all or nothing.

### GET `/work-orders/:id`
Work order object. Agency users get 404 for another agency's order.

---

## 7. Work order items

### PATCH `/work-order-items/:itemId`
Admin only, only while `pending` or `rejected`. `{ "shoeSize"?, "colour"?, "price"? }`. Error: 409 `ITEM_LOCKED`.

### POST `/work-order-items/:itemId/deliver`
Agency only, own items.
```json
{ "deliveryLink": "https://drive.example.com/folder/abc" }
```
Response 200 with the item. Errors: 400 `VALIDATION`, 404, 409 `ITEM_NOT_DELIVERABLE`.

### POST `/work-order-items/:itemId/approve`
QA only. No body.
Response 200:
```json
{ "data": {
  "item": { "id": "...", "status": "approved", "qaDecidedAt": "..." },
  "stage": { "articleId": "...", "stage": "web_shoot_received", "status": "done",
             "completedAt": "...", "source": "work_order" }
}}
```
Returning the stage lets the frontend update the tracker without a second call. Errors: 403 `FORBIDDEN`, 404, 409 `ITEM_NOT_SUBMITTED`.

### POST `/work-order-items/:itemId/reject`
QA only.
```json
{ "reason": "Sole is not visible in photo 3" }
```
Response 200 with the item. Errors: 400 `VALIDATION`, 409 `ITEM_NOT_SUBMITTED`.

### GET `/work-order-items`
Admin and qa. Query: `status` (usually `submitted` for the QA queue), `agencyId`, `type`, `page`, `pageSize`. Each row includes the work order code, article and agency.

---

## 8. Status codes used

| Code | Meaning here |
|---|---|
| 200 | OK |
| 201 | Created |
| 400 | Validation failed |
| 401 | Not logged in or bad token |
| 403 | Role not allowed |
| 404 | Not found, or belongs to another agency |
| 409 | Rule conflict (stage order, item state, duplicate) |
| 429 | Too many login attempts |
| 500 | Unexpected error (no details exposed) |

---

## 9. Cross-cutting

- **CORS:** only the frontend origin(s) listed in `.env` (`CORS_ORIGINS`), never `*` in production.
- **Request size:** JSON body limit 100 KB.
- **Idempotency:** repeating approve or reject returns 409, never a second effect.
- **Versioning:** breaking changes go to `/api/v2`; `/api/v1` is frozen after the first release.
- **Logging:** method, path, status, duration and user id; never request bodies or tokens.
- **Realtime:** not in Phase 1. The frontend refetches after each action and every 30 seconds on the tracker screen. Server-sent events can be added later without changing these endpoints.

---

## 10. Frontend usage map

| Screen | Calls |
|---|---|
| Login | 2, 3 |
| SKU Tracker | 10, 11, 14, 12 |
| Add Article | 11 |
| Work Orders list | 16 |
| Add Work Order | 10 with `readyForWorkOrder=true`, 4, 17 |
| Work Order detail | 18, 19, 20, 21, 22 |
| QA queue | 23 |
| Admin | 4 to 9 |

---

## 11. Open points

| # | Point | Effect |
|---|---|---|
| O2 | Links vs file upload | An upload endpoint and file table would be added to deliver |
| O1 | Delayed status | New computed field on items and orders |
| O3 | Rejection limit | New error on deliver |
| | Realtime | Server-sent events or websockets, later |
