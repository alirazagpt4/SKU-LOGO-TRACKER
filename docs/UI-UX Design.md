# UI/UX Design: SKU Tracker, Phase 1

Visual and interaction details for the screens in `App Flow.md`, built with **Material UI (MUI) and its default theme**. The HTML demo is a reference for the flow only; its colours, fonts and styling are not used. Behaviour comes from `rules.md`; data comes from `ApiDesign.md`.

**Aligned with migration `20261202090429_init_sku_tracker_sdd`.** The screens lost the delivery action, the price and size fields, the item table and the history panel, because the schema has no columns for them. Section 13 lists every change. Sections 1 to 3 and 9 to 10 are unchanged: the MUI foundation, layout and accessibility rules do not depend on the schema.

---

## 1. Design principles

1. **Status first.** The first thing a user sees is where each article stands.
2. **Show only what the user can do.** Buttons come from `allowedActions`; locked things look locked and say why.
3. **Use MUI as it ships.** Default theme, default components, default spacing. Custom styling only where a rule needs it (the step cell).
4. **Never rely on colour alone.** Every status has a text label.
5. **Same pattern everywhere.** Table, row action, dialog or drawer, snackbar.

---

## 2. Foundation

### Packages
`@mui/material`, `@emotion/react`, `@emotion/styled`, `@mui/icons-material`, `@fontsource/roboto` (self-hosted font, no external CDN). Install the latest stable versions.

### Setup
```jsx
// src/theme/theme.js
import { createTheme } from '@mui/material/styles';
export const theme = createTheme(); // default theme. Brand colours later: edit here only.

// src/main.jsx
import '@fontsource/roboto/300.css';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { theme } from './theme/theme.js';

<ThemeProvider theme={theme}>
  <CssBaseline />
  <App />
</ThemeProvider>
```

### Rules
- No Tailwind and no other styling system.
- Layout with `Box`, `Stack`, `Grid`, `Container` and the `sx` prop.
- Colours only from the theme palette (`primary`, `success`, `warning`, `error`, `info`, `grey`, `text`). No hex values in components.
- Spacing with the theme scale (`sx={{ p: 2 }}`), never raw pixels.
- Codes (SKU, WSW) use `fontFamily: 'monospace'` through one small `Code` component.
- There is no currency formatting to do: the schema has no price column.

### Breakpoints (MUI defaults)
`xs` 0, `sm` 600, `md` 900, `lg` 1200, `xl` 1536.

---

## 3. Layout

```
┌────────────────┬─────────────────────────────────────────────┐
│ Drawer (240px) │ AppBar (title, user menu)                    │
│                ├─────────────────────────────────────────────┤
│ SKU Tracker    │ Container (maxWidth xl)                      │
│ Work Orders    │  Page title (Typography h4)                  │
│ Admin          │  Subtitle (text.secondary)                   │
│ ...            │  Toolbar: search | filters | primary button  │
│                │  Paper > TableContainer > Table              │
│ user / sign out│  TablePagination                             │
└────────────────┴─────────────────────────────────────────────┘
```

- `Drawer variant="permanent"` from `md` up; `variant="temporary"` with a menu icon in the `AppBar` below `md`.
- Active item: `ListItemButton selected`.
- "Coming soon" items (Dashboard, Social Media Tracker, Agency Ledger) are visible to admin only, `disabled`, with a small `Chip` "Soon". Sidebar items per role are in `App Flow.md` section 1.
- Bottom of the drawer: user name, role `Chip`, Sign out.

---

## 4. Component mapping

| Need | MUI component |
|---|---|
| Sidebar | `Drawer`, `List`, `ListItemButton`, `ListItemIcon`, `AppBar`, `Toolbar` |
| Page structure | `Container`, `Typography`, `Stack`, `Paper` |
| Tables | `Table`, `TableContainer`, `TableHead`, `TableBody`, `TableRow`, `TableCell`, `TablePagination` |
| Status | `Chip` |
| Step cell | `Chip` (clickable) + `Menu` + `Tooltip` |
| Add/edit forms | `Dialog`, `DialogTitle`, `DialogContent`, `DialogActions`, `TextField`, `Autocomplete`, `Checkbox`, `FormControlLabel` |
| Article detail | `Drawer anchor="right"`, `Stepper` (vertical) for steps, `List` for work orders |
| Feedback | `Snackbar` + `Alert`, `Tooltip` |
| Loading | `Skeleton`, `CircularProgress` inside buttons, `LinearProgress` |
| Empty state | `Box` with `Typography` and a `Button` |
| Search | `TextField` with `InputAdornment` and `SearchIcon` |
| Filters | `Select` with `MenuItem`, or `ToggleButtonGroup` |
| Icons | `@mui/icons-material` (`Lock`, `Add`, `Check`, `Close`, `Search`) |

### Status chips

Mapped from the API's own status strings (`ApiDesign.md`), not from invented UI labels:

| API value | Shown as | Chip `color` | Chip `variant` |
|---|---|---|---|
| step `done`, `qaStatus: approved`, `overallStatus: done` | Done, Approved, Completed | `success` | filled |
| `qaStatus: pending` | Pending QA | `warning` | filled |
| `qaStatus: rejected`, `overallStatus: delayed` | Rejected, Delayed | `error` | filled |
| `overallStatus: pending` | In progress | `info` | filled |
| `overallStatus: not_started` | Not started | `default` | outlined |
| step `locked` | — | `default` | outlined, with `LockIcon`, `disabled` |
| step `automatic`, not done | — | `default` | outlined, with `LockIcon`, `disabled` |

One `StatusChip` component owns this mapping, so every screen agrees. Always show the text label. Note that `overallStatus: pending` reads as "In progress" while `qaStatus: pending` reads as "Pending QA" — the same enum word means two different things on the two objects, so the mapping must be keyed on the field, not on the string alone. Check contrast of the `warning` chip; if it falls short, use `variant="outlined"`.

`Delayed` has a chip and a filter value, but nothing in Phase 1 sets it (`rules.md` STEP-11). Keep the chip so the filter list is complete, and expect it never to appear.

### Step cell (SKU Tracker)
A clickable `Chip` showing the state, with the completion date underneath in `Typography variant="caption"` (`5 Oct`).

| `state` from API | Look | Behaviour |
|---|---|---|
| `done` | `success` chip, date below | Click opens a `Menu` with "Undo", only if the API allows it |
| `available` | `default` outlined chip "Not started" with a dropdown arrow | Click opens `Menu`: "Mark done" |
| `locked` | Outlined `default` chip, `disabled` | Not clickable; `Tooltip`: "Complete the previous steps first" |
| `automatic`, not done | Outlined chip, `disabled`, `LockIcon` | `Tooltip`: "Set automatically when QA approves the shoot" |
| `automatic`, done | `success` chip with a small "QA" text marker | `Tooltip` naming the work order from `setBy`, and the date. No menu — steps 2 and 3 can never be undone |

**Do not show a person's name on a step.** The API has no per-step actor (`rules.md` AUD-4); only the article's last writer is stored. The tooltip on a done automatic step names the **work order** (`setBy.workOrderCode`), which is derived, and the date. If `setBy` is `null`, show the date alone rather than guessing.

Dates use `D MMM` for the current year and `D MMM YYYY` otherwise, formatted in Asia/Karachi. Since a disabled MUI element does not fire hover events, wrap it in a `span` inside the `Tooltip`.

### Progress
Under the overall `Chip`, a small `LinearProgress variant="determinate"` (value = `progress.done` / 6 × 100), 4px high, with the caption "3 of 6". Both come from the API response; never recount the step chips in the component, or the bar and the chip can disagree after an action.

### Dialogs
- Standard width: `maxWidth="sm"`; Add Work Order: `maxWidth="md"`; `fullWidth`; `fullScreen` below `sm`.
- `DialogActions`: Cancel (`Button variant="text"`) then Save (`variant="contained"`).
- A form dialog with unsaved input asks before closing on backdrop click.
- A button that sends a request shows `CircularProgress size 20` and is disabled until done (prevents a double approve).

### Buttons
`contained` primary for the main action, `text` or `outlined` for secondary, `outlined color="error"` for Reject. Disabled controls get a `Tooltip` where the reason matters.

### Snackbar
`Snackbar` at top right, 4 seconds, `Alert` with `success` or `error` severity, with a close button.

---

## 5. Screens

### S1 Login
`Container maxWidth="xs"`, centred `Paper` with the product name (`Typography h5`), email and password `TextField`s, primary "Sign in" button. Error as `Alert severity="error"`: "Invalid email or password". Enter submits.

### S2 SKU Tracker
- Title "SKU Tracker", subtitle "Where every article stands, from sample to live listing."
- Toolbar: search ("Search article code or name"), status filter (All, Not started, In progress, Delayed, Done), **Add article** (admin and editor).
- Columns: `#`, **Article** (code in monospace, name beneath in secondary text), six step columns, **Overall** (`Chip`, `LinearProgress`, "Updated 22 Oct").
- Step headers: Sample received, Web shoot received, AI shoot received, Sample returned, Production received, Live on Shopify. Render them by looping the API's `steps` array, in `order`, using each step's `label` — not from a hard-coded list, so a seventh step needs no frontend change.
- `TableContainer` scrolls horizontally inside the `Paper`; sticky header (`stickyHeader`).
- Viewers: same table, read-only, no Add button and no step menus. An agency-scoped viewer sees only their own articles.
- Clicking the article code opens the drawer (S4).
- Data refetches every 30 seconds and after actions; the changed cell briefly highlights. The refetch matters more than before: an approval elsewhere changes a step and the stored overall status together.

### S3 Add Article (Dialog)
Fields: SKU code (required, monospace), Name, Vendor. Helper text: "Letters, numbers and dashes. Must be unique." Server error: "This SKU code already exists".

### S4 Article detail (Drawer, right, 480px)
Header with code and name. Two sections:

- **Steps** — vertical `Stepper`: state, date, and for steps 2 and 3 the line "Set by QA approval of WSW-0007" taken from `setBy`. No person is named on a step.
- **Work orders** — code, category, status `Chip`, agency, created date, approved date.

There is **no History section.** The schema has no audit log, so there is nothing to list (`rules.md` AUD-4). Do not substitute `updatedBy` for a history: it is only the last writer, and a one-line list implying a trail would be misleading.

### S5 Work Orders
- Title "Work Orders"; toolbar: search (code, SKU or name), **QA status** filter (All, Pending QA, Approved, Rejected), **Category** filter (All, Web Shoot, AI Web Shoot, Social Media), **Add new work order** (admin and editor).
- Columns: `#`, Work order (code as link), Article (code and name), Category `Chip`, Agency, Status `Chip`, Actions ("View details").
- One row per work order, which means one row per article. Several rows created in one action share nothing visible except their agency, category and created time — group by created time in the default sort so a batch reads as a batch.
- The **Pending QA** filter is the QA queue; there is no separate screen for it.
- Agency-scoped viewers see only their own orders and no agency column.
- Social Media is a live category here, not a "Soon" tab. The Social Media **Tracker** is still Phase 2 and stays in the sidebar as "Coming soon".

### S6 Add Work Order (Dialog, `md`)
1. **Agency** `Select` ("Select agency"), required.
2. **Category** `Select` or `ToggleButtonGroup`: Web Shoot, AI Web Shoot, Social Media. Required, and chosen **before** the article list is useful, because eligibility depends on it.
3. Under the category, a line stating the effect: "Approving a Web Shoot work order marks Step 2 Web shoot received." For Social Media: "Social Media work orders do not change any pipeline step."
4. Article list: `List` with `Checkbox` rows (SKU code and name). Not-ready articles are disabled with "Mark Sample received in SKU Tracker first". Articles already in an unapproved order of the chosen category show "Already in WSW-0004". Changing the category re-filters the list.
5. No work order code field: codes are generated server-side, one per article, and are not known before saving.
6. **No shoe size, colour or price fields** — the schema has no columns for them. A note under the article list: "Shoot details are sent to the agency outside the app in this version."
7. Footer summary: "3 work orders will be created — Web Shoot, Metro Leather Works". Not a total, because there is no money.

### S7 Work Order detail
- Header: code, status `Chip`, category `Chip`, agency, created date and creator.
- Body: a single **article** card (code, name, link to S4) — not a table, because a work order holds one article.
- An effect line: "Approving this marks Step 2 Web shoot received for SH-2010", or for Social Media, "This category does not change any pipeline step".
- For an approved order: approver name and approval date.
- For a rejected order: an `Alert severity="warning"`: "Rejected. The reason is not stored in this version." No reason text, no rejecter, no date — none of it exists (`rules.md` QA-13).
- For an agency-scoped viewer: an `Alert severity="info"`: "Deliveries are handled outside the app in this version." **No Mark delivered button** — there is nothing to store.
- QA (when `allowedActions` contains them): **Approve** and **Reject**. Reject opens a `Dialog` with a required reason, 3 to 500 characters, and a `FormHelperText` above the field: "Sent to the activity log. Not saved on the work order in this version — tell the agency directly."
- After approval: snackbar "Approved. Web shoot received is now Done for SH-2010." For a social media order: "Approved. No pipeline step changed."
- The approve response includes the updated article, so invalidate the tracker query with it rather than refetching blind.

### S8 Admin: Users and Agencies
Two `Tabs`. Agencies: name, active `Switch`, Add. Users: name, email, role `Chip` (`admin`, `editor`, `viewer`), agency, active `Switch`, Add user dialog. The agency `Select` is shown for any role and labelled "External agency (leave empty for LOGO staff)", because the role no longer says whether a user is external — `agencyId` does.

---

## 6. Status wording

| Place | API value | Words shown |
|---|---|---|
| Step | `done` / not done | Done, Not started |
| Step | `locked` | Locked |
| Step | `automatic` | Awaiting QA approval |
| Article overall | `not_started` | Not started |
| Article overall | `pending` | In progress |
| Article overall | `delayed` | Delayed (never set in Phase 1) |
| Article overall | `done` | Completed |
| Work order | `pending` | Pending QA |
| Work order | `approved` | Approved |
| Work order | `rejected` | Rejected |
| Category | `web_shoot` / `ai_web_shoot` / `social_media` | Web Shoot, AI Web Shoot, Social Media |

The enum word `pending` appears on both the article and the work order with different meanings. Never print the raw value; always go through the mapping for that object.

---

## 7. Messages (copy)

| Situation | Text |
|---|---|
| Step locked (previous not done) | Complete the previous steps first |
| Step automatic | Set automatically when QA approves the shoot |
| Someone forced an automatic step | This step is set automatically by QA approval |
| Article not ready | Mark Sample received in SKU Tracker first |
| Article in unapproved order of that category | Already in work order {code} |
| Work order already approved | This work order is already approved |
| Work order reviewed by someone else | This work order was already reviewed |
| Social media approval | Approved. No pipeline step changed. |
| Shoot approval | Approved. {step label} is now Done for {skuCode}. |
| Reject dialog helper | Sent to the activity log. Not saved on the work order in this version — tell the agency directly. |
| Rejected work order banner | Rejected. The reason is not stored in this version. |
| Delivery note for agency users | Deliveries are handled outside the app in this version. |
| Work order creation summary | {n} work orders will be created — {category}, {agency} |
| No permission | You do not have permission to do this |
| Not found | Not found |
| Save failed | Could not save. Please try again |
| Too many logins | Too many attempts. Try again later. |
| Empty agency list | No work orders assigned to your agency yet |
| Session expired | Your session expired. Please sign in again |

Dates as `2 Dec 2026`. There is no currency to format.

The four "in this version" messages are deliberate. Each marks a capability the documents previously promised and the schema cannot hold (`PRD.md` section 13). Saying so plainly is better than a UI that looks complete and quietly loses the user's input; when the columns are added, these strings are what gets deleted.

---

## 8. Role differences

| Element | admin | editor | viewer |
|---|---|---|---|
| Add article, step menus | yes | yes | no |
| Add work order | yes | yes | no |
| Approve and Reject | from `can.decideQa` | from `can.decideQa` | no |
| Admin menu | yes | no | no |
| Agency column in lists | yes | yes | only if not agency-scoped |

A control the user may not use is **not rendered**, except step locks, where the explanation matters.

Two rules that follow from the new role enum:

1. **Never branch on `role === 'admin'` for QA actions.** Read `can.decideQa` from `/auth/me`. Open decision Q1 (`rules.md` section 2) may give approval to admin only or to admin and editor, and the UI must not need changing either way.
2. **"Is this an external agency user?" is `agencyId !== null`, not a role.** There is no `agency` role any more. Scoping, the hidden agency column and the delivery note all key off `agencyId`.

"Mark delivered" and "Edit item" are gone from this table: neither action exists in Phase 1.

---

## 9. Responsive behaviour

| Breakpoint | Behaviour |
|---|---|
| `lg` and up | Permanent drawer, full tables |
| `md` to `lg` | Permanent drawer; tables scroll horizontally inside the card |
| Below `md` | Temporary drawer with a menu button; dialogs become `fullScreen` below `sm` |
| Below `sm` | Work order detail must work (agency staff may use phones); the tracker is usable for reading |

Touch targets at least 40px high on small screens.

---

## 10. Accessibility

- MUI components provide keyboard support and ARIA roles; do not replace them with plain `div`s.
- Every status has text, not only colour.
- Icon-only buttons need `aria-label`.
- Dialogs keep MUI's focus trap and return focus on close.
- Tooltips work on keyboard focus too.
- Form errors use the `error` and `helperText` props so they are linked to the field.
- Check the contrast of chips and secondary text; adjust within the theme if a pair fails.

---

## 11. Functional fixes carried over from the demo

| # | Demo issue | Change |
|---|---|---|
| 1 | Tracker shows only the SKU code | Show the article name under the code |
| 2 | An article with all six steps Done showed "In progress" | Show "Completed", read from `overallStatus` |
| 3 | Web shoot work order lock message was circular | The gate is Sample received; message as in section 7 |
| 4 | Steps 2 and 3 were editable dropdowns | Locked, set by QA approval only |
| 5 | Work order creation showed no totals | Not fixable: there is no price column. S6 shows a count instead |
| 6 | No login or roles | Added (S1, role-based drawer and actions) |
| 7 | Social tracker heading said "Reel and Story" but showed Shoot too | Phase 2: heading to match columns |
| 8 | Ledger article count could double count an article | Phase 2: count distinct articles |

---

## 12. Open points

| # | Point | Effect on UI |
|---|---|---|
| Q1 | Who may approve | Nothing, if the UI reads `can.decideQa` as section 8 requires |
| O1 | Delayed status | A due date column, and a `Delayed` chip that can actually appear |
| O2 | Delivery record | Brings back the Mark delivered button, a link or file field, and a meaningful QA queue; removes the delivery note on S7 |
| O3 | Rejection reason and rejecter | Shows the reason on S7 and removes two "in this version" notices |
| O6 | Rejection limit | A counter or warning on rejected work orders |
| O9 | Audit history | Restores the History section of S4 |
| — | Price and totals | Would restore the footer total on S6 and a price column on S7 |
| — | Dark mode | Not in Phase 1 (MUI makes it easy later) |
| — | Brand colours and logo | Default MUI palette until LOGO supplies assets; change only `theme.js` |

---

## 13. Changes from the pre-migration version of this document

| Section | Change | Reason |
|---|---|---|
| 2 | Currency formatting dropped | No price column |
| 4 | Status chips keyed on field plus value | `pending` means different things on an article and a work order |
| 4 | Step cell tooltip names a work order, not a person | No per-step actor is stored |
| 4 | `Delayed` chip kept but documented as unreachable | Nothing sets it |
| 5 · S2 | Step headers come from the API's `steps` array | Steps are columns; the array keeps the UI generic |
| 5 · S2 | Status filter values renamed, `Delayed` added | Enum values changed |
| 5 · S4 | **History section removed** | No `audit_log` table |
| 5 · S5 | Category filter added; one row per work order; Social Media is live | A work order is one article and one category |
| 5 · S6 | Category chosen before articles; no code field; no size, colour, price or total | Schema shape and missing columns |
| 5 · S7 | Single article card instead of a grouped item table | A work order holds one article |
| 5 · S7 | **Mark delivered removed**, delivery note added | No delivery columns, no `submitted` state |
| 5 · S7 | Rejection shows no reason, rejecter or date | No columns for any of them |
| 5 · S8 | Agency `Select` shown for every role | `agencyId`, not the role, marks an external user |
| 6 | Wording table now maps API value to label | Enum values changed |
| 7 | Four "in this version" messages added | They name the gaps rather than hiding them |
| 8 | Role table rewritten; QA from `can.decideQa` | Role enum changed and decision Q1 is open |
