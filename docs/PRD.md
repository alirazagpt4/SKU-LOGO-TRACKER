# PRD: SKU Tracker, Phase 1

**Company:** LOGO (footwear)
**Version:** 0.2 (revised to match the applied database migration; pending owner approval)
**Date:** 2 December 2026
**Stack (decided):** Node.js, Express, Prisma, PostgreSQL (VPS), React (Vite), Material UI (default theme)

> **Revision note.** Version 0.1 was written against a design with a stage table, work order items carrying size, colour and price, a delivery step, and an audit log. The applied migration `20261202090429_init_sku_tracker_sdd` implements a smaller model. This version describes what the system can actually do on that schema. Section 13 lists the capabilities that were in 0.1 and are now out of Phase 1, and section 10 lists the decisions that need the owner.

---

## 1. Problem

LOGO launches new shoe articles. Each article needs a physical sample, a web photo shoot and an AI shoot by an external agency, QA of those deliveries, return of the sample, receipt of production stock, and a Shopify listing. Today this is tracked by hand, so nobody can see at a glance where an article is stuck, which agency is holding what, or what is owed.

## 2. Goal

One system where every article's journey from sample to live listing is visible, where agencies are assigned shoot work, and where QA approval automatically moves the article forward.

## 3. Scope

### In scope (Phase 1)

1. Login and roles
2. SKU Tracker: article intake and the 6-step pipeline
3. Work orders assigning one article to one agency in one category: **Web Shoot**, **AI Web Shoot** or **Social Media**
4. QA approve and reject on a work order
5. Automatic update of steps 2 and 3 on QA approval, enforced by a database trigger

Social Media work orders are **in** Phase 1 as a category, because the schema supports them. They assign work and carry a QA decision but move no pipeline step; there is no Social Media Tracker screen.

### Out of scope (Phase 2 and later)

Social Media Tracker screen, Agency Ledger, Dashboard, Reference Library, payments, work order pricing, delivery file hosting, audit history. See section 13 for the ones that were previously planned for Phase 1.

## 4. Users and roles

The database roles are `admin`, `editor` and `viewer`. There is no separate QA role; external agency staff are represented by a role plus an `agencyId`.

| Role | Who | Can do |
|---|---|---|
| admin | LOGO internal | Everything: articles, manual steps, work orders, QA decisions, users and agencies |
| editor | LOGO internal | Articles, manual steps, work orders, QA decisions. No user or agency management |
| viewer | LOGO internal, or external agency staff when `agencyId` is set | Read only. An agency-scoped viewer sees only their own agency's work orders and the articles in them |

Permission summary (under the default answer to decision Q1, section 10):

| Action | admin | editor | viewer |
|---|---|---|---|
| Create/edit article | yes | yes | no |
| Mark steps 1, 4, 5, 6 | yes | yes | no |
| Change steps 2, 3 directly | no one | no one | no one |
| Create work order | yes | yes | no |
| View work orders | all | all | own agency if scoped, else all |
| Approve/reject work order | yes | yes | no |
| Manage users and agencies | yes | no | no |
| View SKU Tracker | all | all | own agency's articles if scoped |

> **This is a real change from version 0.1,** which gave approval to a `qa` role that admin could not use, so that the person creating work could not also sign it off. The new enum cannot express that. Decision Q1 asks the owner whether to accept the loss or restrict approval to admin.

## 5. Core flow

1. Admin or editor creates an article (SKU code required; name and vendor optional).
2. They mark **Step 1 Sample received** done.
3. The article becomes eligible for a work order.
4. They create a work order: one agency, one category, one or more articles (one work order row per article).
5. The agency does the work and delivers it **outside the system** — there is no delivery step in Phase 1 (section 13).
6. QA approves or rejects the work order. A rejection sends the agency back to rework; the same work order can be approved later.
7. Approving a **Web Shoot** work order sets **Step 2 Web shoot received**. Approving an **AI Web Shoot** work order sets **Step 3 AI shoot received**. A database trigger does this; nobody ticks these by hand. Approving a **Social Media** work order moves no step.
8. Admin or editor marks **Step 4 Sample returned**, **Step 5 Production received**, **Step 6 Live on Shopify** as each happens.
9. When all 6 steps are done the article's status is **Done**.

## 6. Functional requirements

### 6.1 Auth
- FR-1 Users log in with email and password and receive a token.
- FR-2 Every API route is protected by role. A user with an `agencyId` is bound to that one agency, read from the database, never from the request.

### 6.2 Articles and the SKU Tracker
- FR-3 Creating an article requires only a unique SKU code. The code is typed manually in Phase 1; auto-generation is a later improvement.
- FR-4 A new article starts with all six steps not done and status **Not started** (column defaults).
- FR-5 The tracker table shows one row per article with the 6 step states, completion dates, and the overall status.
- FR-6 Overall status is **stored** in the database: 0 steps done = Not started, 1 to 5 = In progress, 6 = Done. Every write that changes a step recomputes it in the same transaction. A nightly check reports any row where the stored value disagrees with the steps.
- FR-7 Step order is enforced: a step can be set done only when its prerequisites are done. Step 4 requires both steps 2 and 3; steps 2 and 3 are not ordered against each other.
- FR-8 Steps 2 and 3 can only be set by a QA approval. The service layer refuses any other write, and the trigger is the only writer.
- FR-9 A step that has later steps done cannot be undone.
- FR-10 Search and filter by SKU code, name and overall status.
- FR-11 The tracker shows which work order set step 2 or 3, derived from the article's approved work orders. It does **not** show who completed each individual step, because only the most recent writer is stored.

### 6.3 Work orders
- FR-12 A work order ID is system generated (`WSW-0001` style).
- FR-13 A work order is one article, one category and one agency. Assigning several articles at once creates one work order per article, in a single transaction: all or nothing.
- FR-14 Only articles with Step 1 done can be added.
- FR-15 An article cannot get a second work order in the same category while an earlier one is not approved.
- FR-16 Dates recorded on a work order: created, and QA approved. There is no delivery date.
- FR-17 Categories are Web Shoot (sets step 2), AI Web Shoot (sets step 3) and Social Media (sets no step).

### 6.4 QA
- FR-18 Work order status flow: Pending, then Approved or Rejected. A rejected work order can be approved later.
- FR-19 Approving a work order and updating the article's step happen in one database transaction, guaranteed by the trigger: either both happen or neither.
- FR-20 Approval records who approved and when. Rejection requires a reason in the request, which is logged but **not stored** (section 13).
- FR-21 Two simultaneous approvals of the same work order: exactly one succeeds.

### 6.5 Attribution
- FR-22 Each article and work order records who created it, who last changed it, and who approved it. There is no change history: the system shows the last writer, not the sequence.

## 7. Non-functional requirements

- All business rules live in the service layer so any client gets the same behaviour. The one exception is the steps 2 and 3 write, which lives in a database trigger so that it cannot be bypassed.
- All API errors use one format: `{ "error": { "code", "message" } }`.
- Secrets only in `.env`, never in git.
- Deployed on the existing VPS behind nginx and pm2; the database is never exposed publicly.

## 8. Decisions made

| # | Decision | Source |
|---|---|---|
| D1 | Stack is Node/Express/Prisma/Postgres/React, already deployed | Owner |
| D2 | One article = one shoe model | Demo and owner notes |
| D3 | The work order gate is Step 1 Sample received | Partner design doc |
| D4 | QA approval auto-sets steps 2 and 3 | Partner design doc |
| D5 | Step locking is sequential | Demo |
| D6 | UI uses Material UI with its default theme. The HTML demo is a flow reference only | Owner |
| D7 | Roles are `admin`, `editor`, `viewer` | Migration `20261202090429_init_sku_tracker_sdd` |
| D8 | The six steps are columns on the article, not rows in a stage table | Same migration |
| D9 | Overall status is **stored**, not derived | Same migration |
| D10 | A work order is one article and one category; there are no work order items | Same migration |
| D11 | The steps 2 and 3 automation is a **database trigger**, not service code | Same migration |
| D12 | Social Media is a work order category in Phase 1, with no step effect | Same migration |

D7 to D12 reverse earlier decisions in version 0.1. They are recorded as decisions rather than open points because the migration is applied.

## 9. Assumptions (confirm or correct)

| # | Assumption |
|---|---|
| A1 | Steps 2 and 3 are not ordered against each other. Step 4 requires both. |
| A2 | A Web Shoot and an AI Web Shoot are separate work orders, created together or apart as the user chooses. |
| A3 | Agencies deliver work outside the system in Phase 1; the app records only the QA decision. |
| A4 | One unapproved work order per article and category at a time. |
| A5 | Steps 1, 4, 5, 6 are marked by admin or editor. |
| A6 | Agency staff are `viewer` users with an `agencyId`, so they see their work orders but cannot act on them. |

## 10. Decisions needed from the owner

| # | Question | Default if no answer | Blocks |
|---|---|---|---|
| **Q1** | Who may approve, now that there is no `qa` role? Both admin and editor, or admin only? | Both admin and editor | The auth module and the work order screens |
| O1 | What makes an article **Delayed**? The status exists in the database but nothing sets it, because there is no due date. | Never set | A tracker filter value that always returns nothing |
| O2 | Should the agency record its delivery in the app (a link, or an upload)? Without it, "waiting on the agency" and "waiting on QA" look identical. | Not recorded | The QA queue's usefulness |
| O3 | Should a rejection reason be stored, and should who rejected be recorded? Today neither is kept. | Not stored | The reject-and-rework loop |
| O4 | Who marks Production received and Live on Shopify? | admin and editor | Nothing; default applied |
| O5 | May a work order change after approval? | No | Nothing; default applied |
| O6 | Is there a limit on rejections before escalation? | No limit | Nothing; default applied |
| O7 | SKU code auto-generation format | Typed manually | Nothing; default applied |
| O8 | How are work order codes generated now that the counter table is gone? | A Postgres sequence, added in the next migration | Work order creation |
| O9 | Is an audit history needed? It conflicts with success criterion 4 below if the answer is no. | Not in Phase 1 | Success criterion 4 |
| O10 | Should Social Media work orders be visible in Phase 1, given there is no Social Media Tracker? | Yes, as a category on the work order screens | The work order screens |

**Q1, O8 and O3 are the three worth answering first:** Q1 and O8 block code, and O3 decides whether the rejection loop works at all.

## 11. Success criteria

1. An admin or editor can take an article from creation to Done using only the app.
2. QA approval moves steps 2 and 3 with no manual tick, and cannot be bypassed through the API.
3. An agency-scoped user can see only their own agency's work orders and articles.
4. ~~Every step and approval has a recorded person and date.~~ **Partly achievable.** Approvals record the approver and time, and each article records its last writer. A per-step actor and a change history are not stored (section 13). Either this criterion is relaxed, or an audit log is added back (O9).

## 12. Related documents

`App Flow.md`, `Database.md`, `schema.prisma`, `ApiDesign.md`, `rules.md`, `TRD.md`, `Agents.md`, `Implementation Plan.md`, `UI-UX Design.md`, `Backend Flow.md`.

## 13. Capabilities dropped from Phase 1 by the migration

Version 0.1 promised these. The applied schema has no column for them, so they are not buildable as described. Each is a decision for the owner, not a silent omission.

| Capability | What 0.1 said | Why it is out | Cost to restore |
|---|---|---|---|
| **Agency delivery step** | The agency marks an item delivered with a link; status becomes Submitted | No `delivery_link`, `delivered_at` or `delivered_by`; `qa_status` has no `submitted` value | One column plus one enum value |
| **Rejection reason** | Required on reject, shown to the agency | No `reject_reason` column | One column |
| **Who rejected, and when** | Recorded on every decision | Only `qa_approved_at` / `qa_approved_by` exist | Two columns |
| **Price and work order totals** | Price per item; agency ledger in Phase 2 | No price column | One column, plus the ledger work |
| **Shoe size and colour** | Shoot instructions per item | No columns | Two columns |
| **Audit history** | Every change recorded; article history screen | No `audit_log` table | A table, plus writes in every service |
| **Which work order set a step** | Stored on the stage row | No link column; now derived from the article's approved work orders | Acceptable as derived; a column would be exact |
| **Per-step actor** | Each stage recorded who completed it | Only the article's last writer is stored | Six columns, or the audit log |
| **Multi-article work order as one record** | One WSW with many items | A work order is one article | Acceptable; the UI groups them |

The first three break a flow that version 0.1 described as Phase 1 behaviour, and together they are four small columns. Adding them in the next migration, before the work order module is built, is the recommendation in `Database.md` section 10.
