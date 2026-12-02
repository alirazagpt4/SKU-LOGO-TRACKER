# Business Rules: SKU Tracker, Phase 1

These rules are implemented **only in the service layer**. Controllers validate input shape and call services; repositories only run queries. If a rule here disagrees with another document, this file wins for behaviour and the PRD wins for scope.

Each rule has an ID. Tests and error codes refer to these IDs.

---

## 1. Constants

Stage order:

| # | Key | Set by |
|---|---|---|
| 1 | `sample_received` | manual (admin) |
| 2 | `web_shoot_received` | QA approval only |
| 3 | `ai_shoot_received` | QA approval only |
| 4 | `sample_returned` | manual (admin) |
| 5 | `production_received` | manual (admin) |
| 6 | `live_on_shopify` | manual (admin) |

Manual stages: 1, 4, 5, 6. Automatic stages: 2, 3.

---

## 2. Article rules

| ID | Rule |
|---|---|
| ART-1 | `sku_code` is required, trimmed, 1 to 40 characters, stored upper case. Uniqueness is checked on the normalised value. |
| ART-2 | `name` and `vendor` are optional. |
| ART-3 | Creating an article creates its 6 stage rows (all `not_started`) in the same transaction. |
| ART-4 | Only admin can create or edit articles. |
| ART-5 | An article cannot be deleted in Phase 1. |

---

## 3. Stage rules

| ID | Rule | Error |
|---|---|---|
| STG-1 | Stages 2 and 3 can never be set or undone through the stage endpoint, by anyone. Only the QA approval action writes them. | 403 `STAGE_AUTOMATIC` |
| STG-2 | Stage 1 has no prerequisite. | |
| STG-3 | Stage 4 requires stages 2 **and** 3 done. Stages 2 and 3 are not ordered against each other. | 409 `STAGE_PREVIOUS_NOT_DONE` |
| STG-4 | Stage 5 requires stage 4 done. Stage 6 requires stage 5 done. | 409 `STAGE_PREVIOUS_NOT_DONE` |
| STG-5 | Setting a stage that is already done is rejected. | 409 `STAGE_ALREADY_DONE` |
| STG-6 | A manual stage can be undone only if no later stage is done (4 needs 5 and 6 not done; 5 needs 6 not done). | 409 `STAGE_HAS_LATER_DONE` |
| STG-7 | Stage 1 cannot be undone once the article has any work order item. | 409 `STAGE1_IN_USE` |
| STG-8 | Setting done records `completed_at` (now) and `completed_by` (the admin). Undo clears both. | |
| STG-9 | Only admin can set or undo manual stages. | 403 `FORBIDDEN` |

### Derived statuses (never stored)

| Object | Rule |
|---|---|
| Article overall | 0 stages done = `not_started`; 1 to 5 = `in_progress`; 6 = `completed` |
| Work order | all items approved = `completed`; any item `submitted` = `awaiting_qa`; otherwise `open` |

---

## 4. Work order rules

| ID | Rule | Error |
|---|---|---|
| WO-1 | Only admin creates work orders. | 403 `FORBIDDEN` |
| WO-2 | Exactly one agency, which must exist and be active. | 400 `AGENCY_INVALID` |
| WO-3 | At least one article. The same article cannot appear twice in one request. | 400 `VALIDATION` |
| WO-4 | Every article must have stage 1 (`sample_received`) done. | 409 `ARTICLE_NOT_READY` |
| WO-5 | An article cannot be added if it already has a non-approved item of the same type in another work order. | 409 `ARTICLE_IN_OPEN_WORK_ORDER` |
| WO-6 | Each article gets two items, `web_shoot` and `ai_shoot`, both required, each with `shoe_size`, `colour` and `price` (greater than 0). | 400 `VALIDATION` |
| WO-7 | The code (`WSW-0001`) comes from the `WSW` counter, incremented inside the same transaction. A failed creation does not burn a number. | |
| WO-8 | The whole creation (work order, items, counter, audit) is one transaction. | |
| WO-9 | While an item is `pending` or `rejected`, admin may edit its size, colour and price. Once `submitted` or `approved` it is locked. | 409 `ITEM_LOCKED` |

---

## 5. Item rules (delivery and QA)

State flow: `pending` to `submitted` to `approved` or `rejected`; `rejected` back to `submitted`.

### Deliver

| ID | Rule | Error |
|---|---|---|
| ITM-1 | Only an agency user can deliver, and only items of their own agency's work orders. | 403 `FORBIDDEN`, or 404 if not theirs |
| ITM-2 | Item must be `pending` or `rejected`. | 409 `ITEM_NOT_DELIVERABLE` |
| ITM-3 | `delivery_link` is required and must be a valid http or https URL. | 400 `VALIDATION` |
| ITM-4 | On delivery: status `submitted`, `delivered_at` now, `delivered_by` the user, `reject_reason` cleared. | |

### Approve

| ID | Rule | Error |
|---|---|---|
| ITM-5 | Only a QA user can approve. Admin cannot. | 403 `FORBIDDEN` |
| ITM-6 | Item must be `submitted`. | 409 `ITEM_NOT_SUBMITTED` |
| ITM-7 | **Approve and stage update are one transaction.** On approve: item becomes `approved` with `qa_decided_at` and `qa_decided_by`; and the article's stage 2 (for `web_shoot`) or stage 3 (for `ai_shoot`) becomes `done` with `completed_at` equal to `qa_decided_at`, `completed_by` the QA user, `source` = `work_order`, `source_item_id` the item. If anything fails, nothing is saved. | |
| ITM-8 | The item row is locked (`FOR UPDATE`) at the start of the transaction, so two simultaneous approvals cannot both succeed. | 409 `ITEM_NOT_SUBMITTED` for the loser |
| ITM-9 | An approved item is final: no edit, no redelivery, no reject. | 409 `ITEM_LOCKED` |

### Reject

| ID | Rule | Error |
|---|---|---|
| ITM-10 | Only QA can reject. Item must be `submitted`. | 403 / 409 |
| ITM-11 | `reject_reason` is required, at least 3 characters. | 400 `VALIDATION` |
| ITM-12 | On reject: status `rejected`, `qa_decided_at` and `qa_decided_by` set, stage unchanged. | |

### Reference implementation of ITM-7 and ITM-8

```js
// services/workOrders/approveItem.js
export async function approveItem(user, itemId) {
  if (user.role !== 'qa') throw new AppError('Forbidden', 403, 'FORBIDDEN');

  return prisma.$transaction(async (tx) => {
    // ITM-8: lock the row
    await tx.$queryRaw`SELECT id FROM work_order_items WHERE id = ${itemId}::uuid FOR UPDATE`;

    const item = await tx.workOrderItem.findUnique({ where: { id: itemId } });
    if (!item) throw new AppError('Not found', 404, 'NOT_FOUND');
    if (item.status !== 'submitted')
      throw new AppError('Item is not awaiting QA', 409, 'ITEM_NOT_SUBMITTED');

    const now = new Date();
    await tx.workOrderItem.update({
      where: { id: itemId },
      data: { status: 'approved', qaDecidedAt: now, qaDecidedById: user.id },
    });

    const stageKey = item.type === 'web_shoot' ? 'web_shoot_received' : 'ai_shoot_received';
    await tx.articleStage.update({
      where: { articleId_stage: { articleId: item.articleId, stage: stageKey } },
      data: {
        status: 'done', completedAt: now, completedById: user.id,
        source: 'work_order', sourceItemId: itemId,
      },
    });

    await tx.auditLog.create({ data: {
      actorId: user.id, action: 'item.approve', entityType: 'work_order_item',
      entityId: itemId, after: { stage: stageKey },
    }});
  });
}
```

---

## 6. Access rules

| ID | Rule |
|---|---|
| ACC-1 | The user's role and agency come from the database row loaded on each request, not only from the token. A deactivated user is rejected immediately. |
| ACC-2 | An agency user's data is always filtered by **their own** `agency_id`. The agency id is never taken from query or body. |
| ACC-3 | Asking for another agency's record returns 404, not 403, so its existence is not revealed. |
| ACC-4 | An agency user sees only articles that appear in their agency's work orders, read-only. |
| ACC-5 | Inactive users cannot log in. An inactive agency cannot be chosen for new work orders; its existing work orders keep working. |
| ACC-6 | An agency user must have an `agency_id`; admin and qa must not (also a database CHECK). |

Permission matrix:

| Action | admin | qa | agency |
|---|---|---|---|
| Create/edit article | yes | no | no |
| Set/undo manual stage | yes | no | no |
| Create work order, edit pending item | yes | no | no |
| View work orders | all | all | own |
| Deliver item | no | no | own |
| Approve/reject item | no | yes | no |
| Manage users and agencies | yes | no | no |

---

## 7. Validation summary

| Field | Rule |
|---|---|
| email | valid format, unique, stored lower case |
| password | at least 10 characters, stored only as a hash |
| sku_code | ART-1 |
| shoe_size, colour | non-empty after trim, max 40 characters |
| price | number, greater than 0, at most 2 decimals, below 10,000,000 |
| delivery_link | http or https URL, max 2000 characters |
| reject_reason | 3 to 500 characters |

Validation of shape happens in the controller layer (schema), validation of meaning happens in the service.

---

## 8. Audit rules

| ID | Rule |
|---|---|
| AUD-1 | Every stage set or undo, work order creation, delivery, approve, reject, and user or agency change writes an `audit_log` row in the same transaction as the change. |
| AUD-2 | Audit rows are never updated or deleted. |
| AUD-3 | Passwords and tokens never appear in audit data or logs. |

Actions: `article.create`, `stage.set`, `stage.undo`, `work_order.create`, `item.edit`, `item.deliver`, `item.approve`, `item.reject`, `user.create`, `user.update`, `agency.create`, `agency.update`.

---

## 9. Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION` | Input fails a validation rule |
| 400 | `AGENCY_INVALID` | WO-2 |
| 401 | `UNAUTHENTICATED` | No or bad token |
| 403 | `FORBIDDEN` | Role not allowed |
| 403 | `STAGE_AUTOMATIC` | STG-1 |
| 404 | `NOT_FOUND` | Missing, or not owned by the agency |
| 409 | `STAGE_PREVIOUS_NOT_DONE`, `STAGE_ALREADY_DONE`, `STAGE_HAS_LATER_DONE`, `STAGE1_IN_USE` | Stage rules |
| 409 | `ARTICLE_NOT_READY`, `ARTICLE_IN_OPEN_WORK_ORDER` | WO-4, WO-5 |
| 409 | `ITEM_NOT_DELIVERABLE`, `ITEM_NOT_SUBMITTED`, `ITEM_LOCKED` | Item rules |
| 409 | `DUPLICATE` | Duplicate SKU code or email |
| 500 | `INTERNAL_ERROR` | Anything unexpected; details only in server logs |

All errors use `{ "error": { "code", "message" } }`.

---

## 10. Rules that need an owner decision

| # | Point | Current default |
|---|---|---|
| O1 | Delayed status | Not implemented |
| O3 | Rejection limit | Unlimited |
| O4 | Who marks stages 5 and 6 | Admin only |
| O5 | Price edit after approval | Not allowed (ITM-9) |
| PRD | The PRD role table says admin does "everything", but approval is QA only | Rule ITM-5 wins; fix the PRD wording |

---

## 11. Tests to write first

One automated test per rule ID, at minimum: STG-1, STG-3, STG-6, STG-7, WO-4, WO-5, WO-7, ITM-5, ITM-7 (including rollback when the stage update fails), ITM-8 (two parallel approvals), ACC-2, ACC-3.
