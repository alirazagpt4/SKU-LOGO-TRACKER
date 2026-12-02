# UI/UX Design: SKU Tracker, Phase 1

Visual and interaction details for the screens in `App Flow.md`, built with **Material UI (MUI) and its default theme**. The HTML demo is a reference for the flow only; its colours, fonts and styling are not used. Behaviour comes from `rules.md`; data comes from `ApiDesign.md`.

---

## 1. Design principles

1. **Status first.** The first thing a user sees is where each article stands.
2. **Show only what the user can do.** Buttons come from `allowedActions`; locked things look locked and say why.
3. **Use MUI as it ships.** Default theme, default components, default spacing. Custom styling only where a rule needs it (the stage cell).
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
| Stage cell | `Chip` (clickable) + `Menu` + `Tooltip` |
| Add/edit forms | `Dialog`, `DialogTitle`, `DialogContent`, `DialogActions`, `TextField`, `Autocomplete`, `Checkbox`, `FormControlLabel` |
| Article detail | `Drawer anchor="right"`, `Stepper` (vertical) for stages, `List` for history |
| Feedback | `Snackbar` + `Alert`, `Tooltip` |
| Loading | `Skeleton`, `CircularProgress` inside buttons, `LinearProgress` |
| Empty state | `Box` with `Typography` and a `Button` |
| Search | `TextField` with `InputAdornment` and `SearchIcon` |
| Filters | `Select` with `MenuItem`, or `ToggleButtonGroup` |
| Icons | `@mui/icons-material` (`Lock`, `Add`, `Check`, `Close`, `Search`) |

### Status chips

| Status | Chip `color` | Chip `variant` |
|---|---|---|
| Done, Approved, Completed | `success` | filled |
| Needs QA (submitted), Pending, Awaiting QA | `warning` | filled |
| Rejected, Delayed | `error` | filled |
| In progress, Open | `info` | filled |
| Not started | `default` | outlined |
| Locked stage | `default` | outlined, with `LockIcon`, `disabled` |

One `StatusChip` component maps the API status string to these props, so every screen uses the same mapping. Always show the text label. Check contrast of the `warning` chip against the text guideline; if it falls short, use `warning` with `variant="outlined"` instead.

### Stage cell (SKU Tracker)
A clickable `Chip` showing the status, with the completion date underneath in `Typography variant="caption"` (`5 Oct`).

| `state` from API | Look | Behaviour |
|---|---|---|
| `done` | `success` chip, date below | Click opens a `Menu` with "Undo" only if allowed |
| `available` | `default` outlined chip "Not started" with a dropdown arrow | Click opens `Menu`: "Mark done" |
| `locked` | Outlined `default` chip, `disabled` | Not clickable; `Tooltip`: "Complete the previous stage first" |
| `automatic`, not done | Outlined chip, `disabled`, `LockIcon` | `Tooltip`: "Set automatically when QA approves the shoot" |
| `automatic`, done | `success` chip with a small "QA" `Avatar` or text | `Tooltip` with approver name and date; no menu |

Dates use `D MMM` for the current year and `D MMM YYYY` otherwise, formatted in Asia/Karachi. Since a disabled MUI element does not fire hover events, wrap it in a `span` inside the `Tooltip`.

### Progress
Under the overall `Chip`, a small `LinearProgress variant="determinate"` (value = done / 6 × 100), 4px high, with the caption "3 of 6".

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
- Toolbar: search ("Search article code or name"), status filter (All, Not started, In progress, Completed), **Add article** (admin only).
- Columns: `#`, **Article** (code in monospace, name beneath in secondary text), six stage columns, **Overall** (`Chip`, `LinearProgress`, "Updated 22 Oct").
- Stage headers: Sample received, Web shoot received, AI shoot received, Sample returned, Production received, Live on Shopify.
- `TableContainer` scrolls horizontally inside the `Paper`; sticky header (`stickyHeader`).
- Agency users: same table, read-only, only their articles; no Add button and no stage menus.
- Clicking the article code opens the drawer (S4).
- Data refetches every 30 seconds and after actions; the changed cell briefly highlights.

### S3 Add Article (Dialog)
Fields: SKU code (required, monospace), Name, Vendor. Helper text: "Letters, numbers and dashes. Must be unique." Server error: "This SKU code already exists".

### S4 Article detail (Drawer, right, 480px)
Header with code and name. Sections: **Stages** (vertical `Stepper`: status, date, who set it, and for stages 2 and 3 a link "Set by QA approval of WSW-0007"), **Work orders** (code, type, status, agency), **History** (audit entries, newest first; admin and QA only).

### S5 Work Orders
- Title "Work Orders"; toolbar: search, status filter (Open, Awaiting QA, Completed), **Add new work order** (admin).
- Columns: `#`, Work order (code as link), Agency, Articles (count), Status `Chip`, Actions ("View details").
- Agency users see only their agency's orders and no agency column.
- A disabled "Social Media Work Order" `Tab` with a "Soon" chip keeps the place for Phase 2.

### S6 Add Work Order (Dialog, `md`)
1. Work order ID as a read-only `TextField` (`WSW-0007`).
2. Agency `Select` ("Select agency"), required.
3. Article list: `List` with `Checkbox` rows (SKU code and name). Articles that are not ready are disabled with the secondary line "Mark Sample received in SKU Tracker first". Articles already in an open order show "Already in WSW-0004".
4. Ticking an article reveals two rows, **A · Web Shoot** and **B · AI Shoot**, each with Shoe size, Colour, Price (Rs). Both required.
5. A summary line in the dialog footer: "3 articles, 6 items, total Rs 8,400".

### S7 Work Order detail
- Header: code, status `Chip`, agency, created date.
- Items `Table` grouped by article (a group row with SKU code and name). Rows: Web Shoot and AI Shoot with size, colour, price, status `Chip`, delivered date, link, and action buttons from `allowedActions`.
- Agency: **Mark delivered** opens a small `Dialog` for the link. After a rejection the reason appears in an `Alert severity="error"` under the row.
- QA: **Approve** and **Reject** (Reject opens a `Dialog` with a required reason, 3 to 500 characters).
- After approval: snackbar "Approved. Web shoot received is now Done for SH-2010."

### S8 Admin: Users and Agencies
Two `Tabs`. Agencies: name, active `Switch`, Add. Users: name, email, role `Chip`, agency, active `Switch`, Add user dialog (the agency `Select` appears only when role is `agency`).

---

## 6. Status wording

| Place | Words |
|---|---|
| Stage | Not started, Done |
| Article overall | Not started, In progress, Completed |
| Item | Pending, Needs QA (submitted), Approved, Rejected |
| Work order | Open, Awaiting QA, Completed |

---

## 7. Messages (copy)

| Situation | Text |
|---|---|
| Stage locked (previous) | Complete the previous stage first |
| Stage automatic | Set automatically when QA approves the shoot |
| Admin forced automatic stage | This stage is set automatically by QA approval |
| Article not ready | Mark Sample received in SKU Tracker first |
| Article in open order | Already in work order {code} |
| Item locked | This item can no longer be edited |
| Item reviewed | Item already reviewed |
| No permission | You do not have permission to do this |
| Not found | Not found |
| Save failed | Could not save. Please try again |
| Empty agency list | No work orders assigned to your agency yet |
| Session expired | Your session expired. Please sign in again |

Currency is shown as `Rs 1,500.00`. Dates as `2 Dec 2026`.

---

## 8. Role differences

| Element | admin | qa | agency |
|---|---|---|---|
| Add article, stage menus | yes | no | no |
| Add work order | yes | no | no |
| Edit pending item | yes | no | no |
| Mark delivered | no | no | yes |
| Approve and Reject | no | yes | no |
| History in drawer | yes | yes | no |
| Admin menu | yes | no | no |

A control the user may not use is **not rendered**, except stage locks, where the explanation matters.

---

## 9. Responsive behaviour

| Breakpoint | Behaviour |
|---|---|
| `lg` and up | Permanent drawer, full tables |
| `md` to `lg` | Permanent drawer; tables scroll horizontally inside the card |
| Below `md` | Temporary drawer with a menu button; dialogs become `fullScreen` below `sm` |
| Below `sm` | Agency delivery and work order detail must work (agency staff may use phones); the tracker is usable for reading |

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
| 2 | An article with all six stages Done showed "In progress" | Show "Completed" (derived rule) |
| 3 | Web shoot work order lock message was circular | Gate is Sample received; message as in section 7 |
| 4 | Stages 2 and 3 were editable dropdowns | Locked, set by QA approval only |
| 5 | Work order creation showed no totals | Add the items and total line in S6 |
| 6 | No login or roles | Added (S1, role-based drawer and actions) |
| 7 | Social tracker heading said "Reel and Story" but showed Shoot too | Phase 2: heading to match columns |
| 8 | Ledger article count could double count an article | Phase 2: count distinct articles |

---

## 12. Open points

| # | Point | Effect on UI |
|---|---|---|
| O1 | Delayed status | An `error` chip "Delayed" and a due date column |
| O2 | Links vs file upload | Delivery dialog gets a file picker |
| O3 | Rejection limit | A counter or warning on rejected items |
| | Dark mode | Not in Phase 1 (MUI makes it easy later) |
| | Brand colours and logo | Default MUI palette until LOGO supplies assets; change only `theme.js` |
