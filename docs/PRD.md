# PRD: SKU Tracker, Phase 1

**Company:** LOGO (footwear)
**Version:** 0.1 (draft, pending owner approval)
**Date:** 2 December 2026
**Stack (decided):** Node.js, Express, Prisma, PostgreSQL (VPS), React (Vite), Material UI (default theme)

---

## 1. Problem

LOGO launches new shoe articles. Each article needs a physical sample, a web photo shoot and an AI shoot by an external agency, QA of those deliveries, return of the sample, receipt of production stock, and a Shopify listing. Today this is tracked by hand, so nobody can see at a glance where an article is stuck, which agency is holding what, or what is owed.

## 2. Goal

One system where every article's journey from sample to live listing is visible, where agencies receive and deliver shoot work, and where QA approval automatically moves the article forward.

## 3. Scope

### In scope (Phase 1)

1. Login and roles
2. SKU Tracker: article intake and 6-stage pipeline
3. Web Shoot Work Order (WSW): assign articles to an agency for a Web Shoot and an AI Shoot
4. Agency delivery and QA approve/reject
5. Automatic update of SKU Tracker stages 2 and 3 on QA approval

### Out of scope (Phase 2 and later)

Social Media Work Order, Social Media Tracker, Agency Ledger, Dashboard, Reference Library, payments, file hosting beyond links (see open issues).

## 4. Users and roles

| Role | Who | Can do |
|---|---|---|
| admin | LOGO internal | Manage articles, manual stages, work orders, users and agencies. **Cannot approve or reject** (QA only) |
| qa | LOGO internal | View work orders, approve or reject delivered items |
| agency | External agency staff | See only work orders of their own agency, deliver items |

A viewer (read-only) role is deferred.

Permission summary:

| Action | admin | qa | agency |
|---|---|---|---|
| Create/edit article | yes | no | no |
| Mark stages 1, 4, 5, 6 | yes | no | no |
| Change stages 2, 3 directly | no one | no one | no one |
| Create work order | yes | no | no |
| View work orders | all | all | own agency only |
| Deliver an item | no | no | yes (own) |
| Approve/reject an item | no | yes | no |
| View SKU Tracker | all | all | only articles in own work orders |

## 5. Core flow

1. Admin creates an article (SKU code required; name and vendor optional).
2. Admin marks **Step 1 Sample received** done.
3. The article becomes selectable in a new Web Shoot Work Order.
4. Admin creates a WSW: picks one agency, one or more eligible articles, and for each article a **Web Shoot** item and an **AI Shoot** item (each with shoe size, colour, price).
5. Agency delivers each item.
6. QA approves or rejects each delivered item. Reject sends it back to the agency to redeliver.
7. QA approving the Web Shoot item sets **Step 2 Web shoot received** to done. QA approving the AI Shoot item sets **Step 3 AI shoot received** to done. Nobody ticks these by hand.
8. Admin marks **Step 4 Sample returned**, **Step 5 Production received**, **Step 6 Live on Shopify** as each happens.
9. When all 6 stages are done the article is Completed.

## 6. Functional requirements

### 6.1 Auth
- FR-1 Users log in with email and password and receive a token.
- FR-2 Every API route is protected by role. Agency users are bound to exactly one agency.

### 6.2 Articles and SKU Tracker
- FR-3 Creating an article requires only a unique SKU code. Code is typed manually in Phase 1; auto-generation is a later improvement.
- FR-4 Creating an article creates its 6 stages, all Not started.
- FR-5 The tracker table shows one row per article with the 6 stage statuses, completion dates, and an overall status.
- FR-6 Overall status is derived, never stored: no stage done = Not started; some done = In progress; all 6 done = Completed.
- FR-7 Stage order is enforced: a stage can be set done only when the previous stage is done (see assumption A1 for stages 2 and 3).
- FR-8 Stages 2 and 3 can only be changed by the QA approval action. This is enforced in the service layer, not only in the UI.
- FR-9 A stage that has later stages done cannot be undone.
- FR-10 Search and filter by SKU code, name and overall status.

### 6.3 Web Shoot Work Orders
- FR-11 Work order ID is system generated (WSW-0001 style, own counter).
- FR-12 A work order has one agency and one or more articles. Only articles with Step 1 done can be added.
- FR-13 Each article in a work order gets a Web Shoot item and an AI Shoot item (assumption A2). Each item stores shoe size, colour and price.
- FR-14 Dates are stored per item: assigned date, agency delivered date, QA approved date (assumption A3).
- FR-15 An article can belong to only one open WSW at a time (assumption A4).

### 6.4 Delivery and QA
- FR-16 Item status flow: Pending, then Submitted (agency delivered), then Approved or Rejected. Rejected goes back to Submitted when the agency redelivers.
- FR-17 Approving an item and updating the matching SKU stage happen in one database transaction. Either both happen or neither.
- FR-18 Every approve/reject records who did it and when. Rejection requires a reason.

### 6.5 Audit
- FR-19 Every stage change records who or what set it, and when.

## 7. Non-functional requirements

- All business rules live in the service layer so any client gets the same behaviour.
- All API errors use one format: `{ "error": { "code", "message" } }`.
- Secrets only in `.env`, never in git.
- Deployed on the existing VPS behind nginx and pm2; database is never exposed publicly.

## 8. Decisions made

| # | Decision | Source |
|---|---|---|
| D1 | Stack is Node/Express/Prisma/Postgres/React, already deployed | Owner |
| D2 | One article = one shoe model; colour and size live on work order items | Demo and owner notes |
| D3 | Work order creation gate is Step 1 Sample received | Partner design doc |
| D4 | QA approval auto-sets stages 2 and 3 | Partner design doc |
| D5 | Stage locking is sequential | Demo |
| D6 | Overall status is derived | Demo |
| D7 | Roles are admin, qa, agency | Owner (accepted recommendation) |
| D8 | Social work order, Social Tracker, Ledger are Phase 2 | Partner design doc |
| D9 | UI uses Material UI with its default theme. The HTML demo is a flow reference only, not a visual reference | Owner |

## 9. Assumptions (confirm or correct)

| # | Assumption |
|---|---|
| A1 | Stages 2 and 3 are not ordered against each other (AI can be approved before Web). Step 4 requires both 2 and 3 done. |
| A2 | Both a Web Shoot and an AI Shoot item are always created together per article. (The demo allowed ticking them separately; the partner document does not.) |
| A3 | The third date is QA approved date. |
| A4 | One open WSW per article at a time. |
| A5 | Step 4 Sample returned is marked by admin, not the agency. |
| A6 | Stages 1, 4, 5, 6 are marked by admin only in Phase 1. |

## 10. Open issues

| # | Issue |
|---|---|
| O1 | "Delayed" status: rule and due date source |
| O2 | Are shoot deliveries files uploaded to the app or links only? Phase 1 assumes links. |
| O3 | Maximum number of rejections before escalation |
| O4 | Who marks Production received and Live on Shopify if not admin |
| O5 | Can price be edited after approval |
| O6 | Article name is missing from the demo's SKU Tracker table; show it |
| O7 | Article code auto-generation format |

## 11. Success criteria

1. An admin can take an article from creation to Completed using only the app.
2. QA approval moves stages 2 and 3 with no manual tick, and cannot be bypassed through the API.
3. An agency user can see only its own work orders and articles.
4. Every stage and approval has a recorded person and date.

## 12. Related documents

App Flow.md, Database.md, ApiDesign.md, rules.md, TRD.md, Agents.md, Implementation Plan.md, UI/UX details.
