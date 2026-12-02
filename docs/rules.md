# Business Rules: SKU Tracker, Phase 1

These rules are implemented **in the service layer**, with one exception: steps 2 and 3 are written by a database trigger (section 3). Controllers validate input shape and call services; repositories only run queries. If a rule here disagrees with another document, this file wins for behaviour and the PRD wins for scope.

Each rule has an ID. Tests and error codes refer to these IDs.

**Aligned with migration `20261202090429_init_sku_tracker_sdd`.** The rule IDs changed from the earlier draft: `STG-*` became `STEP-*`, and the old `ITM-*` item rules became `QA-*` work-order rules, because work order items no longer exist. Old IDs are mapped in section 12.

---

## 1. Constants

Step order, as columns on `articles`:

| # | Column pair | Set by |
|---|---|---|
| 1 | `step_1_sample_received` + `_at` | manual |
| 2 | `step_2_web_shoot_received` + `_at` | **database trigger** on approval of a `web_shoot` work order |
| 3 | `step_3_ai_shoot_received` + `_at` | **database trigger** on approval of an `ai_web_shoot` work order |
| 4 | `step_4_sample_returned` + `_at` | manual |
| 5 | `step_5_production_received` + `_at` | manual |
| 6 | `step_6_live_on_shopify` + `_at` | manual |

Manual steps: 1, 4, 5, 6. Automatic steps: 2, 3.

Work order categories: `web_shoot` (sets step 2), `ai_web_shoot` (sets step 3), `social_media` (sets **no** step).

This order and the manual/automatic flag exist in exactly one file, `backend/src/rules/steps.js`. Never copy them elsewhere.

---

## 2. Role model

The database enum is `admin`, `editor`, `viewer`. The earlier `admin` / `qa` / `agency` model is gone, so every permission rule below is written against the new three.

| Role | Intended duties |
|---|---|
| `admin` | Everything: articles, manual steps, work orders, QA decisions, users, agencies |
| `editor` | Articles, manual steps, work orders, QA decisions. No user or agency management |
| `viewer` | Read only. If `agency_id` is set, reads are scoped to that agency |

`users.agency_id` still exists and is how an external agency user is represented: a `viewer` (or `editor`, if the owner wants agencies to act) with `agency_id` set.

> **Open decision Q1 — needed before the auth module is written.** The old model gave approval to a dedicated `qa` role that admin could not use, so approval was separated from the person who created the work order. The new enum has no such role. Two readings:
>
> | Option | Who approves | Separation of duties |
> |---|---|---|
> | **Q1-a (recommended default)** | `admin` and `editor` both approve | Weak: the same person can create and approve a work order |
> | **Q1-b** | `admin` only | Restored, at the cost of making every approval an admin task |
>
> The rules below are written for **Q1-a** because it is what the enum most plainly supports. If the owner chooses Q1-b, only ACC rules and the QA permission column change — no migration is needed. Until the owner answers, do not build a UI that assumes one or the other.

---

## 3. Article rules

| ID | Rule |
|---|---|
| ART-1 | `sku_code` is required, trimmed, 1 to 40 characters, stored upper case. Uniqueness is checked on the normalised value. |
| ART-2 | `name` and `vendor` are optional. |
| ART-3 | A new article is created with all six step booleans `false`, all six timestamps `NULL`, and `overall_status = 'not_started'`. These are column defaults; no second write is needed. |
| ART-4 | Only `admin` and `editor` create or edit articles. |
| ART-5 | An article is never deleted. `work_orders.article_id` is `ON DELETE CASCADE`, so a delete would silently destroy its work-order history. |
| ART-6 | `sku_code` cannot be changed after creation in Phase 1. |
| ART-7 | Every write to an article sets `updated_by` to the acting user. The trigger does this too, using `qa_approved_by`. |

---

## 4. Step rules

| ID | Rule | Error |
|---|---|---|
| STEP-1 | Steps 2 and 3 are **never** written by the API — not by the step endpoint, not by an article update, not by a seed or test helper outside test setup. The only writer is `trg_work_orders_qa_approval_sync`. | 403 `STEP_AUTOMATIC` |
| STEP-2 | Step 1 has no prerequisite. | |
| STEP-3 | Step 4 requires steps 2 **and** 3 done. Steps 2 and 3 are not ordered against each other. | 409 `STEP_PREVIOUS_NOT_DONE` |
| STEP-4 | Step 5 requires step 4 done. Step 6 requires step 5 done. | 409 `STEP_PREVIOUS_NOT_DONE` |
| STEP-5 | Setting a step that is already done is rejected. | 409 `STEP_ALREADY_DONE` |
| STEP-6 | A manual step can be undone only if no later step is done (4 needs 5 and 6 not done; 5 needs 6 not done). | 409 `STEP_HAS_LATER_DONE` |
| STEP-7 | Step 1 cannot be undone once the article has any work order. | 409 `STEP1_IN_USE` |
| STEP-8 | **Any write that changes a step must recompute `overall_status` in the same transaction.** 0 done = `not_started`; 1 to 5 = `pending`; 6 = `done`. The column is stored, so skipping this leaves the tracker lying. | |
| STEP-9 | Setting done writes `step_N_... = true` and `step_N_..._at = now()`. Undo writes `false` and `NULL`. Never one without the other. | |
| STEP-10 | Only `admin` and `editor` set or undo manual steps. | 403 `FORBIDDEN` |
| STEP-11 | `delayed` is not set by any rule in Phase 1 (no due date exists). If a row is `delayed`, the recompute leaves it alone rather than overwriting it. | |

### The `overall_status` rule in full

| Steps done | Stored value | Shown as |
|---|---|---|
| 0 | `not_started` | Not started |
| 1 to 5 | `pending` | In progress |
| 6 | `done` | Completed |
| — | `delayed` | Delayed (never set automatically; open point O1) |

---

## 5. Work order rules

A work order is **one article, one category, one agency**. Assigning three articles to an agency creates three rows.

| ID | Rule | Error |
|---|---|---|
| WO-1 | Only `admin` and `editor` create work orders. | 403 `FORBIDDEN` |
| WO-2 | `agency_id` must exist and the agency must be `active`. | 400 `AGENCY_INVALID` |
| WO-3 | `category` is required and one of `web_shoot`, `ai_web_shoot`, `social_media`. | 400 `VALIDATION` |
| WO-4 | The article must have step 1 (`step_1_sample_received`) done. The trigger does not check this, so the service is the only guard. | 409 `ARTICLE_NOT_READY` |
| WO-5 | An article cannot get a second work order of the same category while an earlier one is not `approved`. **No database constraint enforces this** — see `Database.md` section 8 for the partial unique index that would. | 409 `ARTICLE_IN_OPEN_WORK_ORDER` |
| WO-6 | A batch request (several articles at once) is one transaction: either every work order is created or none is. A single failing article fails the whole request and the message names its SKU code. | |
| WO-7 | `work_order_code` is generated by the service and is unique. The `counters` table is gone; **how the number is produced is open point O8.** Until it is decided, use a Postgres sequence created in the next migration: it is gap-tolerant, concurrency-safe and needs no locking. Do not read `MAX(work_order_code)` without a lock. | 409 `DUPLICATE` on collision |
| WO-8 | A work order is created with `qa_status = 'pending'`, `qa_approved_at = NULL`, `qa_approved_by = NULL`. Never insert `approved` directly: the trigger is `AFTER UPDATE` only and would not fire (`Database.md` G2). | |
| WO-9 | A work order's `article_id`, `agency_id` and `category` cannot be changed after creation. There is nothing else on the row to edit, so there is no edit endpoint in Phase 1. | 409 `WORK_ORDER_LOCKED` |
| WO-10 | A work order is never deleted. Rejection, not deletion, is how a mistake is handled; a work order created against the wrong article is a data fix. | |

---

## 6. QA rules

`qa_status` flow: `pending` → `approved` or `rejected`; `rejected` → `approved` when the agency's rework is accepted.

There is **no `submitted` state and no delivery record** in the migrated schema, so "the agency has delivered" is not a state the system can hold. A work order sits at `pending` from creation until a QA decision. See `Database.md` section 10 and open point O2.

### Approve

| ID | Rule | Error |
|---|---|---|
| QA-1 | Only roles allowed by decision Q1 may approve (default: `admin` and `editor`). | 403 `FORBIDDEN` |
| QA-2 | `qa_status` must be `pending` or `rejected`. Approving an already-approved order is rejected. | 409 `WORK_ORDER_NOT_PENDING` |
| QA-3 | The approve write is a single `UPDATE` setting `qa_status = 'approved'`, `qa_approved_at = now()`, `qa_approved_by = <user>`. The trigger then sets the article's step 2 or step 3 **inside the same transaction**. If the article update fails, the work order update rolls back with it. | |
| QA-4 | The service must set `qa_approved_at` explicitly. The trigger falls back to `NOW()`, but then the work order and the article can carry different times. | |
| QA-5 | **The service must recompute the article's `overall_status` after the update, in the same transaction.** The trigger does not do it (`Database.md` G1). Re-read the article inside the transaction so the trigger's step write is visible. | |
| QA-6 | The work order row is locked (`FOR UPDATE`) at the start of the transaction, so two simultaneous approvals cannot both succeed. | 409 `WORK_ORDER_NOT_PENDING` for the loser |
| QA-7 | Approving a `social_media` work order sets no step. That is correct, not a bug. The response must not claim a step changed. | |
| QA-8 | An approved work order is final: no re-approval, no rejection afterwards. | 409 `WORK_ORDER_LOCKED` |
| QA-9 | Approval never un-sets a step. If step 2 was already done, the trigger keeps the original `step_2_..._at` (`COALESCE`). | |

### Reject

| ID | Rule | Error |
|---|---|---|
| QA-10 | Only roles allowed by decision Q1 may reject. `qa_status` must be `pending`. | 403 `FORBIDDEN` / 409 `WORK_ORDER_NOT_PENDING` |
| QA-11 | On reject: `qa_status = 'rejected'`. Steps are unchanged. | |
| QA-12 | **There is no `reject_reason` column.** The API must still require a reason in the request (3 to 500 characters) and log it, so the rule survives the schema gap and the column can be added later without an API change. Until then the reason is not readable from the database — tell the owner this explicitly (open point O3). | 400 `VALIDATION` |
| QA-13 | Rejection does not record a time or a person: the schema has only `qa_approved_at` / `qa_approved_by`, which must stay `NULL` for a rejection. Who rejected and when is therefore unrecoverable. Raised as part of O3. | |
| QA-14 | A rejected work order can be approved later (the agency reworks). The trigger fires on `rejected` → `approved` because the transition is into `approved`. | |

### Reference implementation of QA-3, QA-5 and QA-6

```js
// modules/work-orders/workOrders.service.js
export async function approveWorkOrder(user, workOrderId) {
  if (!CAN_APPROVE.includes(user.role)) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  return prisma.$transaction(async (tx) => {
    // QA-6: lock the row so two approvals cannot race.
    await tx.$queryRaw`SELECT id FROM work_orders WHERE id = ${workOrderId}::uuid FOR UPDATE`;

    const wo = await tx.workOrder.findUnique({ where: { id: workOrderId } });
    if (!wo) throw new AppError('Not found', 404, 'NOT_FOUND');
    if (wo.qaStatus === 'approved') {
      throw new AppError('Work order already approved', 409, 'WORK_ORDER_LOCKED');
    }
    if (wo.qaStatus !== 'pending' && wo.qaStatus !== 'rejected') {
      throw new AppError('Work order is not awaiting QA', 409, 'WORK_ORDER_NOT_PENDING');
    }

    const now = new Date();

    // QA-3, QA-4. The AFTER UPDATE trigger sets step 2 or step 3 here,
    // inside this transaction.
    await tx.workOrder.update({
      where: { id: workOrderId },
      data: { qaStatus: 'approved', qaApprovedAt: now, qaApprovedById: user.id },
    });

    // QA-5: the trigger does not touch overall_status. Re-read so the
    // trigger's step write is visible, then recompute.
    const article = await tx.article.findUnique({ where: { id: wo.articleId } });
    const done = countDoneSteps(article);          // src/rules/steps.js
    await tx.article.update({
      where: { id: wo.articleId },
      data: { overallStatus: overallStatusFor(done) },
    });

    return { workOrder: { ...wo, qaStatus: 'approved', qaApprovedAt: now }, article };
  });
}
```

Two details worth keeping: the article is re-read **after** the work order update so the trigger's write is in scope, and `overallStatusFor` comes from `src/rules/steps.js` rather than being inlined, so STEP-8 and QA-5 cannot drift apart.

---

## 7. Access rules

| ID | Rule |
|---|---|
| ACC-1 | The user's role and agency come from the database row loaded on each request, not only from the token. A deactivated user is rejected immediately. |
| ACC-2 | For a user with `agency_id` set, data is always filtered by **their own** `agency_id`. The agency id is never taken from the query string or body. |
| ACC-3 | Asking for another agency's record returns 404, not 403, so its existence is not revealed. |
| ACC-4 | A user with `agency_id` set sees only articles that appear in their agency's work orders. |
| ACC-5 | Inactive users cannot log in. An inactive agency cannot be chosen for a new work order; its existing work orders keep working. |
| ACC-6 | An internal user (no agency) has `agency_id IS NULL`; an agency user must have it set. **No database CHECK enforces this** — the old constraint was tied to the removed `agency` role. The service is the only guard. |
| ACC-7 | Only `admin` manages users and agencies. `editor` cannot. |

Permission matrix (under default Q1-a):

| Action | admin | editor | viewer |
|---|---|---|---|
| Create/edit article | yes | yes | no |
| Set/undo manual step | yes | yes | no |
| Create work order | yes | yes | no |
| View work orders | all | all | own agency if scoped, else all |
| Approve/reject work order | yes | yes | no |
| Manage users and agencies | yes | no | no |

---

## 8. Validation summary

| Field | Rule |
|---|---|
| email | valid format, unique, stored lower case |
| password | at least 10 characters, stored only as a bcrypt hash (cost 12) |
| sku_code | ART-1 |
| name, vendor | optional, trimmed, max 120 characters |
| role | one of `admin`, `editor`, `viewer` |
| category | one of `web_shoot`, `ai_web_shoot`, `social_media` |
| work_order_code | generated, not accepted from the client |
| reject reason | 3 to 500 characters, required on reject even though it is not stored (QA-12) |

Validation of shape happens in the controller layer (a zod schema); validation of meaning happens in the service.

---

## 9. Audit rules

**There is no `audit_log` table in the migrated schema.** The AUD-1 to AUD-3 rules of the earlier draft cannot be implemented. What remains:

| ID | Rule |
|---|---|
| AUD-1 | Every write records attribution on the row itself: `articles.created_by` / `updated_by`, `work_orders.created_by` / `qa_approved_by`, and the matching timestamps. |
| AUD-2 | Every state change is written to the application log (pino) with the actor id, the entity and the transition. This is the only record of a sequence of changes, so it is not optional. |
| AUD-3 | Passwords and tokens never appear in logs. |
| AUD-4 | Because only the **last** writer is stored, the system cannot answer "who set step 4 last Tuesday". `GET /articles/:id/history` is therefore not in Phase 1. Flagged to the owner as open point O9: it conflicts with the PRD success criterion "every step and approval has a recorded person and date". |

---

## 10. Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION` | Input fails a validation rule |
| 400 | `AGENCY_INVALID` | WO-2 |
| 401 | `UNAUTHENTICATED` | No or bad token |
| 403 | `FORBIDDEN` | Role not allowed |
| 403 | `STEP_AUTOMATIC` | STEP-1 |
| 404 | `NOT_FOUND` | Missing, or not owned by the caller's agency |
| 409 | `STEP_PREVIOUS_NOT_DONE`, `STEP_ALREADY_DONE`, `STEP_HAS_LATER_DONE`, `STEP1_IN_USE` | Step rules |
| 409 | `ARTICLE_NOT_READY`, `ARTICLE_IN_OPEN_WORK_ORDER` | WO-4, WO-5 |
| 409 | `WORK_ORDER_NOT_PENDING`, `WORK_ORDER_LOCKED` | QA rules |
| 409 | `DUPLICATE` | Duplicate SKU code, email, agency name or work order code |
| 429 | `TOO_MANY_REQUESTS` | Login rate limit |
| 500 | `INTERNAL_ERROR` | Anything unexpected; details only in the server log |

All errors use `{ "error": { "code", "message" } }`.

---

## 11. Rules that need an owner decision

| # | Point | Current default in these rules |
|---|---|---|
| Q1 | Which roles may approve, now that `qa` is gone | `admin` and `editor` (Q1-a), section 2 |
| O1 | `delayed` status rule and due-date source | Never set; the enum value is unused |
| O2 | Delivery evidence and a `submitted` state | Neither exists; `pending` covers both meanings |
| O3 | Rejection reason and who rejected | Reason required by the API, not stored; rejecter not recorded |
| O4 | Who marks steps 5 and 6 | `admin` and `editor` |
| O5 | Changing a work order after approval | Not allowed (QA-8) |
| O6 | Rejection limit | Unlimited |
| O7 | SKU code auto-generation | Typed manually |
| O8 | Work order code generation | Postgres sequence, to be added in the next migration (WO-7) |
| O9 | Audit trail and article history | Not in Phase 1 (AUD-4) |
| O10 | Whether `social_media` work orders are in Phase 1 at all | The schema supports them; the PRD scoped them to Phase 2. Treated as **in** Phase 1 because the enum value exists, with no step effect (QA-7). |

---

## 12. Rule ID changes from the pre-migration draft

| Old ID | Now | Note |
|---|---|---|
| `STG-1` to `STG-9` | `STEP-1` to `STEP-10` | Same intent, applied to columns rather than stage rows |
| — | `STEP-8`, `STEP-11` | New: `overall_status` is stored, so it must be maintained |
| `ITM-1` to `ITM-4` (deliver) | **removed** | No delivery fields and no `submitted` state exist |
| `ITM-5` to `ITM-9` (approve) | `QA-1` to `QA-9` | Approval moved from the item to the work order; the transaction is now the trigger's |
| `ITM-10` to `ITM-12` (reject) | `QA-10` to `QA-14` | `reject_reason` is gone |
| `WO-6` (two items per article) | **removed** | One work order carries one category |
| `WO-7` (counter table) | `WO-7` | Same ID, different mechanism; `counters` is gone |
| `WO-9` (edit pending item) | `WO-9` | Now "nothing is editable", because size, colour and price are gone |
| `AUD-1` to `AUD-3` | `AUD-1` to `AUD-4` | Rewritten: no audit table |
| `ACC-6` | `ACC-6` | Same rule, but the database CHECK that backed it no longer exists |

---

## 13. Tests to write first

One automated test per rule ID that carries logic. At minimum:

| Test | Rule |
|---|---|
| Setting step 2 through the API is refused | STEP-1 |
| Step 4 before steps 2 and 3 is refused; after both, allowed | STEP-3 |
| Undo of step 4 with step 5 done is refused | STEP-6 |
| Undo of step 1 with a work order present is refused | STEP-7 |
| Every step write leaves `overall_status` consistent with the booleans | STEP-8 |
| Work order for an article without step 1 is refused | WO-4 |
| Second open work order of the same category is refused | WO-5 |
| Two parallel work order creations get different codes | WO-7 |
| A failed batch creates nothing | WO-6 |
| Approving a `web_shoot` order sets step 2 with the approver and time | QA-3 |
| Approving an `ai_web_shoot` order sets step 3 | QA-3 |
| Approving a `social_media` order changes no step | QA-7 |
| Approve rolls back fully when the transaction fails after the update | QA-3 |
| Two parallel approvals: exactly one succeeds | QA-6 |
| Approve leaves `overall_status` correct | QA-5 |
| Re-approving an approved order is refused | QA-8 |
| `rejected` → `approved` still sets the step | QA-14 |
| An approval that was already done keeps its original timestamp | QA-9 |
| An agency-scoped user gets 404 for another agency's work order | ACC-2, ACC-3 |

The trigger itself needs integration tests against a real PostgreSQL, not mocks: QA-3, QA-7, QA-9 and QA-14 are database behaviour, and a mocked Prisma client will pass while production fails.
