# App Flow: SKU Tracker, Phase 1

Companion to PRD.md. Describes what each role sees and does, screen by screen, and what the system does in response. Assumptions A1 to A6 from the PRD apply.

---

## 1. Screens

| # | Screen | Roles | Purpose |
|---|---|---|---|
| S1 | Login | all | Email and password |
| S2 | SKU Tracker | admin, qa, agency (filtered) | Table of articles with 6 stage statuses and overall status |
| S3 | Add Article (modal) | admin | Create an article |
| S4 | Article detail (drawer) | admin, qa, agency (own) | Stage history, linked work orders |
| S5 | Work Orders | admin, qa, agency (own) | List of WSW orders |
| S6 | Add Work Order (modal) | admin | Create a WSW |
| S7 | Work Order detail | admin, qa, agency (own) | Items, delivery, QA actions |
| S8 | Admin: Users and Agencies | admin | Create users, agencies, assign agency users |

Sidebar per role:

| Role | Sidebar |
|---|---|
| admin | SKU Tracker, Work Orders, Admin |
| qa | SKU Tracker, Work Orders |
| agency | Work Orders, SKU Tracker (read-only, own articles) |

Dashboard, Social Media Tracker and Agency Ledger appear in the sidebar as "Coming soon" for admin only (Phase 2).

---

## 2. Main flow (happy path)

```
Admin: add article ──► Admin: mark Step 1 ──► Admin: create WSW
        │                                           │
        │                                           ▼
        │                              Agency: deliver Web item
        │                              Agency: deliver AI item
        │                                           │
        │                                           ▼
        │                             QA: approve Web item ──► Step 2 auto Done
        │                             QA: approve AI item  ──► Step 3 auto Done
        │                                           │
        ▼                                           ▼
Admin: mark Step 4 ──► Step 5 ──► Step 6 ──► Article Completed
```

---

## 3. Flows in detail

### F1. Login
1. User opens the app and sees S1.
2. Enters email and password.
3. Success: lands on the first item of their sidebar (admin and qa: SKU Tracker, agency: Work Orders).
4. Failure: "Invalid email or password". No hint which one is wrong.
5. Token expiry sends the user back to S1.

### F2. Create article (admin)
1. On S2 click **Add article**. S3 opens.
2. Fields: SKU code (required), name (optional), vendor (optional).
3. Save: system creates the article and its 6 stages as Not started. A new row appears on S2.
4. Duplicate SKU code: "This SKU code already exists".

### F3. Mark a manual stage (admin)
1. On S2, in the article row, open the stage dropdown for the next unlocked stage.
2. Choose Done. System records today's date and the admin as the actor.
3. The next stage unlocks. Overall status updates.
4. Locked stages are greyed out and cannot be changed.
5. Stages 2 and 3 show a lock icon and the tooltip "Set automatically when QA approves the shoot".

### F4. Create a Web Shoot Work Order (admin)
1. On S5 click **Add new work order**. S6 opens.
2. Work Order ID is shown, read-only (WSW-0001 style).
3. Choose one agency.
4. The article list shows only articles with Step 1 done and no open WSW. Articles that are not ready are shown disabled with the message "Mark Sample received in SKU Tracker first".
5. Tick one or more articles. For each, a Web Shoot row and an AI Shoot row appear. Fill shoe size, colour and price for each.
6. Save: system creates the work order, one item per row, status Pending, assigned date set to today.
7. Validation: agency required, at least one article, price required and greater than 0.

### F5. Agency delivers (agency)
1. Agency opens S5. Sees only its own work orders.
2. Opens S7. Each item shows status Pending.
3. Clicks **Mark delivered** on an item and pastes the delivery link (assumption: links, not file upload).
4. Item becomes Submitted. Delivered date recorded.
5. Agency can see the item is waiting for QA. It cannot approve anything.

### F6. QA approves (qa)
1. QA opens S5, then S7 for a work order. Submitted items show **Approve** and **Reject**.
2. Approve on the Web Shoot item:
   - Item becomes Approved, QA approved date and approver recorded.
   - In the same transaction the article's Step 2 becomes Done with the same date and approver.
3. Approve on the AI Shoot item does the same for Step 3.
4. S2 shows the new stage status on next load (realtime push is a later improvement).

### F7. QA rejects (qa)
1. QA clicks **Reject** on a Submitted item. A reason is required.
2. Item becomes Rejected and shows the reason to the agency.
3. Agency fixes the work and clicks **Mark delivered** again with a new link. Item returns to Submitted.
4. The SKU stage does not change on reject.

### F8. Remaining manual stages (admin)
1. After Steps 2 and 3 are Done, Step 4 Sample returned unlocks.
2. Admin marks Steps 4, 5, 6 in order on S2 (as in F3).

### F9. Completion
1. When Step 6 is Done, overall status becomes Completed. Progress bar is full.
2. Nothing else is triggered in Phase 1. (Billing and social are Phase 2.)

### F10. Undo a stage (admin)
1. A stage can be set back to Not started only if no later stage is Done.
2. Stages 2 and 3 cannot be undone from the UI. A wrong QA approval is corrected by a deliberate admin database fix in Phase 1.

---

## 4. State machines

### Article stage (6 stages)

```mermaid
stateDiagram-v2
  [*] --> Locked
  Locked --> NotStarted: previous stage done
  NotStarted --> Done: manual (stages 1,4,5,6) or QA approval (stages 2,3)
  Done --> NotStarted: manual undo (stages 1,4,5,6 only, if no later stage done)
```

### Work order item

```mermaid
stateDiagram-v2
  [*] --> Pending: work order created
  Pending --> Submitted: agency delivers
  Submitted --> Approved: QA approves
  Submitted --> Rejected: QA rejects (reason required)
  Rejected --> Submitted: agency redelivers
  Approved --> [*]
```

### Derived statuses (never stored)

| Object | Rule |
|---|---|
| Article overall | 0 stages done = Not started, 1 to 5 = In progress, 6 = Completed |
| Work order | all items Approved = Completed, any item Submitted = Awaiting QA, otherwise Open |

---

## 5. Edge cases and messages

| Situation | System behaviour | Message |
|---|---|---|
| Agency opens another agency's work order by URL | 404 | "Not found" |
| Agency calls the QA approve endpoint | 403 | "You do not have permission" |
| Admin tries to set Step 2 directly | 403 | "This stage is set automatically by QA approval" |
| Admin sets Step 4 while Step 3 is not Done | 409 | "Complete the previous stage first" |
| Article already in an open WSW | Disabled in S6 | "Already in work order WSW-xxxx" |
| QA approves an item that is not Submitted | 409 | "Item is not awaiting QA" |
| Two people approve the same item at once | Second one fails | "Item already reviewed" |
| Network error during approve | Whole action rolls back | "Could not save, try again" |

---

## 6. Navigation rules

- All lists support search by article code or name.
- Row actions open S4 or S7 in place; the browser back button returns to the list.
- After any save the list refreshes and the changed row is briefly highlighted.
- Empty states: "No articles yet" on S2 with an Add article button for admin; "No work orders assigned to your agency yet" for agency.

---

## 7. Open points affecting flow

| # | Point | Impact |
|---|---|---|
| O1 | "Delayed" status rule | Adds a status to S2 and S5 |
| O2 | Links vs file upload | Changes F5 |
| O3 | Rejection limit | Adds an escalation step to F7 |
| O4 | Who marks Steps 5 and 6 | Changes F8 and the role table |
