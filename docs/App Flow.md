# App Flow: SKU Tracker, Phase 1

Companion to `PRD.md`. Describes what each role sees and does, screen by screen, and what the system does in response. Assumptions A1 to A6 from the PRD apply.

**Aligned with migration `20261202090429_init_sku_tracker_sdd`.** Roles are `admin`/`editor`/`viewer`; a work order is one article and one category; there is no delivery step. Section 8 lists what changed from the earlier version of this document.

---

## 1. Screens

| # | Screen | Roles | Purpose |
|---|---|---|---|
| S1 | Login | all | Email and password |
| S2 | SKU Tracker | all (agency-scoped users see only their articles) | Table of articles with 6 step states and the overall status |
| S3 | Add Article (modal) | admin, editor | Create an article |
| S4 | Article detail (drawer) | all (own agency only, if scoped) | Step states and the article's work orders |
| S5 | Work Orders | all (own agency only, if scoped) | List of work orders, with a QA queue filter |
| S6 | Add Work Order (modal) | admin, editor | Create work orders for one agency and one category |
| S7 | Work Order detail | all (own agency only, if scoped) | Article, category, QA actions |
| S8 | Admin: Users and Agencies | admin | Create users and agencies, assign agency users |

Sidebar per role:

| Role | Sidebar |
|---|---|
| admin | SKU Tracker, Work Orders, Admin |
| editor | SKU Tracker, Work Orders |
| viewer, no agency | SKU Tracker, Work Orders (read-only) |
| viewer, with agency | Work Orders, SKU Tracker (read-only, own articles) |

Dashboard, Social Media Tracker and Agency Ledger appear in the sidebar as "Coming soon" for admin only (Phase 2). Social Media **work orders** are not coming soon — they exist now as a category on S5 to S7.

Whether a screen offers QA buttons comes from `can.decideQa` on `/auth/me`, never from a role check in the frontend. That is open decision Q1 (`rules.md` section 2) and may change without any UI work.

---

## 2. Main flow (happy path)

```
admin/editor: add article ──► mark Step 1 ──► create work order (category)
        │                                              │
        │                            agency does the work OUTSIDE the app
        │                                              │
        │                                              ▼
        │                        QA: approve web_shoot order ──► Step 2 auto Done
        │                        QA: approve ai_web_shoot order ──► Step 3 auto Done
        │                        QA: approve social_media order ──► no step changes
        │                                              │
        ▼                                              ▼
admin/editor: mark Step 4 ──► Step 5 ──► Step 6 ──► Article Done
```

The gap in the middle is deliberate and is the main difference from the earlier flow: the app has no record of the agency delivering. A work order stays **Pending** from creation until someone approves or rejects it (`PRD.md` section 13, open point O2).

---

## 3. Flows in detail

### F1. Login
1. The user opens the app and sees S1.
2. Enters email and password.
3. Success: lands on the first item of their sidebar (admin, editor and unscoped viewer: SKU Tracker; agency-scoped viewer: Work Orders).
4. Failure: "Invalid email or password". No hint which one was wrong.
5. Eleven attempts in 15 minutes: "Too many attempts. Try again later."
6. Token expiry sends the user back to S1 with "Your session expired. Please sign in again".

### F2. Create article (admin, editor)
1. On S2 click **Add article**. S3 opens.
2. Fields: SKU code (required), name (optional), vendor (optional).
3. Save: the article is created with all six steps not done and status **Not started**. A new row appears on S2.
4. Duplicate SKU code: "This SKU code already exists".

### F3. Mark a manual step (admin, editor)
1. On S2, in the article row, open the menu on the next available step.
2. Choose **Mark done**. The system records the time and the acting user as the article's last writer, and recomputes the overall status.
3. The next step becomes available. The overall status chip and progress bar update **from the API response**, not from a local guess — the status is a stored column.
4. Locked steps are greyed out and cannot be changed.
5. Steps 2 and 3 show a lock icon and the tooltip "Set automatically when QA approves the shoot".

### F4. Create work orders (admin, editor)
1. On S5 click **Add new work order**. S6 opens.
2. Choose one **agency** (required) and one **category**: Web Shoot, AI Web Shoot or Social Media (required).
3. The article list shows only articles with Step 1 done and no unapproved work order **in the chosen category**. Changing the category re-filters the list.
4. Articles that are not ready are disabled with "Mark Sample received in SKU Tracker first". Articles already in an unapproved order of that category show "Already in WSW-xxxx".
5. Tick one or more articles. The dialog footer says what will be created: "3 work orders will be created — Web Shoot, Metro Leather Works".
6. Save: **one work order per ticked article**, each with its own code, each `Pending`. All or nothing — if one article fails a check, nothing is created and the message names its SKU code.
7. There are no size, colour or price fields: the schema has no columns for them. Those instructions go to the agency outside the app.

### F5. The agency's side (agency-scoped viewer)
1. The agency user opens S5 and sees only their own agency's work orders.
2. They open S7 and see the article, the category, the code and the status **Pending**.
3. They do the work and deliver it outside the app — by email, drive link, or whatever LOGO already uses.
4. **There is no "Mark delivered" button**, because there is nowhere to store a delivery. S7 shows an information note: "Deliveries are handled outside the app in this version."
5. They cannot approve anything.

### F6. QA approves (per decision Q1; default admin and editor)
1. QA opens S5 and filters to **Pending** (the QA queue), then opens a work order on S7.
2. S7 states what approval will do: "Approving this sets Step 2 Web shoot received for SH-2010", or for a Social Media order, "This category does not change any pipeline step".
3. **Approve**:
   - The work order becomes Approved and records the approver and the time.
   - In the same database transaction a trigger sets the article's Step 2 (`web_shoot`) or Step 3 (`ai_web_shoot`), and the service recomputes the article's overall status.
   - A Social Media approval changes no step.
4. The response carries the updated article, so S2 and S4 show the new step immediately without a second request.
5. Snackbar: "Approved. Web shoot received is now Done for SH-2010." For a social media order: "Approved. No pipeline step changed."

### F7. QA rejects
1. QA clicks **Reject** on a Pending work order. A reason is required, 3 to 500 characters.
2. The work order becomes **Rejected**.
3. **The reason is not stored.** The dialog says so before the user types: "This reason is sent to the activity log but is not saved on the work order in this version. Tell the agency directly." The system also does not record who rejected, or when.
4. The agency reworks and tells LOGO outside the app; QA then approves the same work order. The step is set correctly on that approval.
5. Steps never change on a rejection.

> This is the weakest part of Phase 1 as built, and the dialog copy is deliberately blunt about it rather than implying a record exists. Open point O3 in `PRD.md`.

### F8. Remaining manual steps (admin, editor)
1. Once Steps 2 and 3 are both Done, Step 4 Sample returned becomes available.
2. The user marks Steps 4, 5, 6 in order on S2, as in F3.

### F9. Completion
1. When Step 6 is Done the overall status becomes **Done** and the progress bar is full.
2. Nothing else is triggered in Phase 1.

### F10. Undo a step (admin, editor)
1. A manual step can be set back to not done only if no later step is Done.
2. Step 1 cannot be undone once the article has any work order.
3. Steps 2 and 3 cannot be undone at all — not from the UI and not through the API. A wrong approval is corrected by a deliberate database fix in Phase 1, which also means fixing the article's overall status by hand.

---

## 4. State machines

### Article step (6 steps)

```mermaid
stateDiagram-v2
  [*] --> Locked
  Locked --> Available: prerequisites done
  Available --> Done: manual (steps 1,4,5,6)
  Automatic --> Done: QA approval only (steps 2,3)
  Done --> Available: manual undo (steps 1,4,5,6 only, if no later step done)
```

Steps 2 and 3 begin in `Automatic` rather than `Locked`: they are not waiting on the previous step, they are waiting on a work order approval.

### Work order

```mermaid
stateDiagram-v2
  [*] --> Pending: work order created
  Pending --> Approved: QA approves (sets step 2 or 3, or nothing)
  Pending --> Rejected: QA rejects (reason required, not stored)
  Rejected --> Approved: QA approves after rework
  Approved --> [*]
```

There is no `Submitted` state. `Approved` is final.

### Statuses

| Object | Where it comes from |
|---|---|
| Article overall | **Stored** in `articles.overall_status`. 0 steps done = Not started, 1 to 5 = In progress, 6 = Done. `Delayed` exists but nothing sets it. |
| Work order | `work_orders.qa_status` directly: Pending, Approved, Rejected. Nothing is derived. |

---

## 5. Edge cases and messages

| Situation | System behaviour | Message |
|---|---|---|
| Agency user opens another agency's work order by URL | 404 | "Not found" |
| A viewer calls the approve endpoint | 403 | "You do not have permission" |
| Anyone tries to set Step 2 or 3 directly | 403 | "This step is set automatically by QA approval" |
| Step 4 marked while Step 3 is not done | 409 | "Complete the previous steps first" |
| Article already in an unapproved order of that category | Disabled in S6 | "Already in work order WSW-xxxx" |
| Article without Step 1 selected in S6 | Disabled in S6 | "Mark Sample received in SKU Tracker first" |
| Approving an already-approved work order | 409 | "This work order is already approved" |
| Two people approve the same work order at once | The second fails | "This work order was already reviewed" |
| Network error during approve | The whole action rolls back, including the step | "Could not save, try again" |
| A social media order is approved | No step changes | "Approved. No pipeline step changed." |
| Rejection reason typed | Validated and logged, not stored | Notice in the dialog, see F7 |
| Overall status disagrees with the ticks | Shown as returned by the API | Nothing shown to the user; it is a server bug, caught by the nightly check |

---

## 6. Navigation rules

- All lists support search by article code or name; the work order list also searches the work order code.
- Row actions open S4 or S7 in place; the browser back button returns to the list.
- After any save the list refreshes and the changed row is briefly highlighted.
- The tracker refetches every 30 seconds and after every action, since a QA approval elsewhere changes a step.
- Empty states: "No articles yet" on S2 with an Add article button for admin and editor; "No work orders assigned to your agency yet" for an agency-scoped user.

---

## 7. Open points affecting flow

| # | Point | Impact |
|---|---|---|
| Q1 | Who may approve | Which roles see the Approve and Reject buttons on S7 |
| O1 | What makes an article Delayed | The status filter on S2 currently has a value nothing can match |
| O2 | Delivery record | Adds the whole of F5 back: a button, a link field, and a Submitted state that makes the QA queue meaningful |
| O3 | Rejection reason and rejecter | Makes F7 a real loop instead of an out-of-band conversation |
| O6 | Rejection limit | Adds an escalation step to F7 |
| O9 | Audit history | Restores the History section of S4 |
| O10 | Social media visibility | Whether the category appears on S5 to S7 at all |

---

## 8. Changes from the pre-migration version of this document

| Change | Reason |
|---|---|
| Roles are `admin`/`editor`/`viewer`; QA is a permission flag, not a role | The `Role` enum changed |
| **F5 no longer has a delivery action** | No delivery columns and no `submitted` state |
| F7 warns that the rejection reason is not stored | No `reject_reason` column |
| F4 asks for a category and creates one work order per article | A work order is one article and one category |
| F4 lost the size, colour, price and total fields | No such columns |
| S7 shows one article, not a grouped item table | Same |
| Step states gained `Automatic` as distinct from `Locked` | Steps 2 and 3 wait on an approval, not on a previous step |
| F3 and F6 stress using the API response for the overall status | The status is a stored column, not derived at read time |
| S4 lost its History section | No `audit_log` table |
| Statuses renamed: In progress → stored `pending`, Completed → `done` | Enum values changed |
| Social Media added as a category with no step effect | The enum includes it |
