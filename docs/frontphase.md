# Frontend Phase Status — SKU Logo Tracker

**As of:** 2026-12-05
**Scope of this review:** `frontend/` only (no backend files read for this document)
**Measured against:** `frontendcorestructure.md`, `App Flow.md`, `UI-UX Design.md`, `Agents.md` §9
**Size:** 27 source files, ~2,506 lines (excluding `assets/`)

---

## 1. Verdict in five lines

- The **shell, routing, API layer and server-state layer are built and correct** — this half matches `frontendcorestructure.md` closely.
- Four screens exist and work: Login, Articles (SKU Tracker), Work Orders, Agencies.
- What is missing is the **rule-driven UI**: step states, locks, tooltips, undo, confirm dialogs, capability flags, and the Users screen.
- The frontend currently **decides business rules locally** (hardcoded step config, `isAdmin` for QA) because the API does not yet expose `steps[]`, `state` or `can.*`.
- No tests, no test tooling, no error boundary.

**Frontend completion: ~55%.** Structure ~85%, screens ~60%, rule compliance ~25%, quality gates ~5%.

---

## 2. Libraries actually installed

### Runtime dependencies

| Package | Version | Role |
|---|---|---|
| `react` / `react-dom` | ^19.3.1 | UI runtime |
| `react-router-dom` | ^7.18.7 | Routing (declarative `<Routes>`, not the data router) |
| `@tanstack/react-query` | ^5.108.4 | All server state, caching, mutations, invalidation |
| `@mui/material` | ^9.6.0 | Component library |
| `@mui/icons-material` | ^9.6.0 | All icons |
| `@emotion/react` / `@emotion/styled` | ^11.14 | MUI's styling engine (peer dep) |

### Dev dependencies

| Package | Version | Role |
|---|---|---|
| `vite` | ^8.4.0 | Dev server and build |
| `@vitejs/plugin-react` | ^6.3.0 | React plugin (Babel refresh) |
| `eslint` | ^10.15.0 | Linting |
| `@eslint/js`, `globals` | ^10.0.1 / ^17.14.0 | ESLint flat config |
| `eslint-plugin-react-hooks` | ^7.1.1 | Hook rules |
| `eslint-plugin-react-refresh` | ^0.5.8 | Fast-refresh rules |
| `@types/react`, `@types/react-dom` | ^19.3.0 | Editor types only (project is JS, not TS) |

### Not installed, and worth knowing

- **`react-hook-form`** — named in the agreed stack (`Agents.md` §4) but absent. Every form is manual `useState` (`LoginPage`, and the three Create dialogs).
- **No test tooling at all** — no vitest, no jsdom, no Testing Library, no `test` script.
- **No date library** — `Agents.md` §8 requires Asia/Karachi formatting; currently done ad hoc.
- **No MUI `DataGrid`** — correct, `Agents.md` §9 mandates plain `Table`.
- **No Tailwind or second styling system** — correct.

### Version drift from the documents

`Agents.md` §4 fixes the stack at **React 18 / MUI (default theme)**. Installed is **React 19, MUI 9, Router 7, Vite 8**, and the theme is customised. The code works, but the doc is stale — someone should ratify these versions.

### Scripts

```
npm run dev       # vite
npm run build     # vite build  -> frontend/dist (served by the backend's SPA fallback)
npm run lint      # eslint .
npm run preview   # vite preview
```

`vite.config.js` is the default: React plugin only. No proxy, no path aliases, no manual chunking.

---

## 3. Folder structure as it exists

```text
frontend/
├── index.html                  # Poppins 300-700 via Google Fonts, #root, title still "frontend"
├── vite.config.js              # default: react() only
├── eslint.config.js
├── package.json
├── .env                        # VITE_API_BASE_URL   (TRACKED IN GIT - see §8)
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── dist/                       # production build, served by the backend
└── src/
    ├── main.jsx                (10)   StrictMode + createRoot, imports index.css
    ├── App.jsx                 (52)   provider stack + all routes
    ├── index.css               (111)  ~all commented out (Vite leftover)
    ├── App.css                 (184)  DEAD - imported by nothing
    ├── api/
    │   ├── client.js           (60)   transport, auth header, query string, 401 hook, error shape
    │   ├── auth.api.js         (6)
    │   ├── articles.api.js     (8)
    │   ├── agencies.api.js     (7)
    │   └── workOrders.api.js   (9)
    ├── context/
    │   └── AuthContext.jsx     (76)   token + actor in localStorage, derived flags
    ├── hooks/
    │   ├── useArticles.js      (43)
    │   ├── useArticleDetail.js (43)
    │   ├── useWorkOrders.js    (57)   also useAgenciesList, useCreateWorkOrder, useUpdateWorkOrder
    │   └── useAgencies.js      (43)
    ├── layout/
    │   ├── SpaLayout.jsx       (25)   Navbar + Sidebar + <Outlet/> + Footer
    │   ├── Navbar.jsx          (55)
    │   ├── Sidebar.jsx         (107)  240px drawer <-> 72px rail, temporary on mobile
    │   └── Footer.jsx          (26)
    ├── components/
    │   ├── DataTable.jsx       (106)  loading / empty / pagination
    │   ├── FilterBar.jsx       (95)
    │   ├── PageLoader.jsx      (32)
    │   ├── ArticleDetailDrawer.jsx (328)  step list + mark-done
    │   └── ProtectedRoute.jsx  (6)    isAuthenticated ? <Outlet/> : /login
    ├── pages/
    │   ├── LoginPage.jsx       (112)
    │   ├── ArticlesPage.jsx    (305)  the SKU Tracker
    │   ├── WorkOrdersPage.jsx  (329)
    │   └── AgenciesPage.jsx    (234)
    ├── theme/
    │   └── theme.js            (37)   Poppins, primary/secondary, white surfaces
    └── assets/                 hero.png, react.svg, vite.svg (last two unused)
```

### Structure vs the recommended baseline (`frontendcorestructure.md` §4)

| Recommended | Actual | Note |
|---|---|---|
| `api/client.js` + 4 `*.api.js` | ✅ exact match | |
| `theme/theme.js` | ✅ | |
| `context/AuthContext.jsx` | ✅ | |
| `layout/` 4 files | ✅ exact match | |
| `components/DataTable/`, `FilterBar/`, `Loaders/` | ⚠️ flat files, not folders | `DataTable.jsx`, `FilterBar.jsx`, `PageLoader.jsx` — fine, but no room for co-located sub-parts |
| `pages/Articles/`, `WorkOrders/`, `Agencies/` | ⚠️ flat files, not folders | 4 page files; `ArticlesPage.jsx` is 305 lines and `WorkOrdersPage.jsx` is 329 — both are past the point where a folder with extracted dialogs would help |
| `hooks/use*.js` | ✅ 4 files | `useApproveWorkOrder` does not exist as its own hook; approval rides on `useUpdateWorkOrder` |

**Deviation worth fixing:** `useWorkOrders.js` also exports `useAgenciesList`, duplicating `useAgencies.js`. Two hooks, two query keys, same resource.

**Dead files to delete:** `src/App.css` (imported nowhere), `src/assets/react.svg`, `src/assets/vite.svg`, and most of `src/index.css`.

---

## 4. Application flow as built

### 4.1 Provider and render chain

```
main.jsx
└── StrictMode
    └── App.jsx
        └── QueryClientProvider        retry: 1, refetchOnWindowFocus: false
            └── ThemeProvider + CssBaseline
                └── AuthProvider        token + actor from localStorage
                    └── BrowserRouter
                        └── Routes
```

### 4.2 Routes

| Path | Guard | Renders |
|---|---|---|
| `/login` | public-only — authenticated users bounce to `/articles` | `LoginPage` |
| `/` | `ProtectedRoute` → `SpaLayout` | redirect to `/articles` |
| `/articles` | `ProtectedRoute` → `SpaLayout` | `ArticlesPage` (SKU Tracker) |
| `/work-orders` | `ProtectedRoute` → `SpaLayout` | `WorkOrdersPage` |
| `/agencies` | `ProtectedRoute` → `SpaLayout` | `AgenciesPage` |
| `*` | none | redirect to `/articles` |

No route for Users, no work-order detail route, no `/social` anything.

### 4.3 Auth flow

1. `LoginPage` posts email + password through `auth.api.js`.
2. `AuthContext` stores token and actor in `localStorage` under `sku_tracker_*`, and exposes `isAuthenticated`, `isAdmin`, `isAgencyScoped`, `agencyId`.
3. `configureApiClient` injects the token getter and a 401 handler into `client.js`; any 401 logs the user out automatically.
4. On reload the session is rebuilt **from `localStorage` alone** — there is no `GET /auth/me` call, so an expired token shows the app shell until the first request fails.

### 4.4 Request flow

```
Page/Component
  └── use*  hook            (TanStack Query: query key, queryFn, invalidation)
      └── *.api.js          (resource paths, params)
          └── apiClient     (base URL, Bearer token, query string, 401, error normalize)
              └── fetch
```
No component calls `fetch` or `apiClient` directly. This layering is clean and holds everywhere.

### 4.5 The two core user journeys

**SKU Tracker (`/articles`)**
Search / status filter / reset → paginated `DataTable` → 6 step columns with done-or-pending icon and completion time, work order count, status chip → click a row → `ArticleDetailDrawer` → mark a manual step done. "Create Article" dialog with inline error.

**Work Orders (`/work-orders`)**
Category / QA-status filters + search → list with SKU, category, agency, QA chip → approve and reject icon buttons (admins only, fired immediately with no confirm) → "Create" dialog with article / agency / category selects, agency select locked for an agency-scoped user.

**Cache coupling:** `useCreateWorkOrder` and `useUpdateWorkOrder` both invalidate `['work-orders']` **and** `['articles']`, so an approval refreshes the tracker. This satisfies `frontendcorestructure.md` §3.3.

---

## 5. Scorecard against the `frontendcorestructure.md` checklist

### Design system — 4/4 ✅

- [x] Poppins 300–700 loaded in `index.html` via Google Fonts, with `preconnect`
- [x] `theme.js` sets `fontFamily` Poppins and a `primary` / `secondary` / white-surface palette
- [x] Theme tokens used for most accents — **partial exception:** `theme.js` itself hardcodes `#1976d2`, `#9c27b0`, `#111827`, and status colours are re-written inline per page
- [x] All icons from `@mui/icons-material`

### Application shell — 6/6 ✅

- [x] Every authenticated route renders through `SpaLayout`
- [x] Navbar shows context and user
- [x] Sidebar expands and collapses on desktop (240px ↔ 72px rail, tooltips when collapsed)
- [x] Sidebar uses a temporary drawer on mobile
- [x] Main renders the active route via `<Outlet/>`
- [x] Footer consistent across routes
- [ ] **but:** no error boundary in main, and the sidebar is a static 3-item list — none of the four role/agency variants in `App Flow.md` §1 render, so an agency viewer still sees the Agencies link

### Data and API — 5/6

- [x] Transport and auth centralised in `client.js`
- [x] One domain module per resource
- [x] Components use hooks, never raw transport
- [x] Approval invalidates both Work Orders and Articles
- [⚠️] Responses "normalized" — but defensively, not cleanly: `extractList`/`extractArticles` accept three different shapes, and `AgenciesPage` guards `active ?? isActive ?? status !== 'inactive'`. The contract is settled; this is dead defensiveness hiding a real mismatch risk
- [❌] **Error shape is wrong.** `client.js` reads `payload?.message` / `payload?.code`, but the API sends `{ error: { code, message } }`. Every backend message is lost and the user sees "Request failed with status 409" instead of "An article with this SKU code already exists"

### Lists and async states — 5/6

- [x] Consistent table layout via shared `DataTable`
- [x] Search and filters on all three list pages
- [x] Clear/reset and empty states
- [x] Pagination present — **client-side only**, over a fully unpaginated response
- [x] Loading and pending feedback (`DataTable` loading, per-step pending in the drawer)
- [❌] Errors are visible but not actionable, because of the error-shape bug above

---

## 6. Gaps, ranked

### Live defects

| # | Issue |
|---|---|
| **F1** | `client.js` reads `payload.message` instead of `payload.error.message` — all backend error text is lost application-wide |
| **F2** | `API_BASE_URL` falls back to a hardcoded VPS IP over plain HTTP (`http://217.216.77.66:5000/api/v1`) when `VITE_API_BASE_URL` is unset, and that string ships inside the bundle |

### Rule-compliance gaps — the frontend is deciding business rules

| # | Issue | Rule broken |
|---|---|---|
| **F3** | Step columns and labels are hardcoded in `ArticlesPage` **and again** in `ArticleDetailDrawer` — two more copies of the step list | `Agents.md` §9: render steps from the API's `steps` array |
| **F4** | No `locked` state and no tooltips. Steps 4–6 are clickable out of order; steps 2–3 are merely inert with no lock icon and no "Set automatically when QA approves the shoot" explanation. The four-state model (`done` / `available` / `locked` / `automatic`) does not exist client-side | `Agents.md` §9 |
| **F5** | Marking a step is one-way — the mutation always sends `true`. There is no undo control anywhere | STEP-9…STEP-11 untestable from the UI |
| **F6** | `social_media` is absent from the whole UI: missing from the category filter and the Create dialog, and the chip renders anything that is not `ai_web_shoot` as "Web Shoot", so a social media order is **mislabelled on screen** | O10's default is "show it" |
| **F7** | QA approve/reject fires on click — no confirm dialog, no reject-reason dialog, no "the reason is not stored" notice, no snackbar for the social-media no-step case | `App Flow.md`, QA-7, QA-12 |
| **F8** | QA actions gated on `isAdmin` in the component | `Agents.md` §9: never branch on role for QA — read `can.decideQa`. This silently decides open question Q1 in the UI |

### Missing screens and components

| # | Issue |
|---|---|
| **F9** | No work-order detail view — no route, no `allowedActions`, no effect line ("this will set step 2") |
| **F10** | No Users admin screen — the backend endpoints exist, nothing consumes them |
| **F11** | Sidebar does not render the four role/agency variants |
| **F12** | Shared wrappers missing: no `StatusChip` (keyed on field **and** value), no `StepCell` (4 states), no `ConfirmDialog`, no `PageHeader`. Status colours and page headers are re-written inline on every page |
| **F14** | Create Work Order is not the designed flow — no category-first step, no filtered ready-article list, no disabled not-ready rows, no footer stating what will be created. The article select lists every article |

### Quality and scale

| # | Issue |
|---|---|
| **F13** | Pagination and the agency filter are client-side over a full list — will not hold at 5,000 articles |
| **F15** | No auto-refresh: `refetchOnWindowFocus` is off and there is no interval, so an approval made elsewhere never appears |
| **F17** | Token sits in `localStorage` with no client-side expiry check |
| **F18** | No error boundary, and none of the documented error/empty-state copy from `App Flow.md` §5 |
| **F19** | No tests and no test tooling |

### Current lint state

`npm run lint` → **3 errors**, all pre-existing:

- `ArticleDetailDrawer.jsx:109` — `setState` called directly in an effect body (`react-hooks/set-state-in-effect`)
- `AuthContext.jsx:71` — file exports both a component and a hook, breaking fast refresh (`react-refresh/only-export-components`)
- `WorkOrdersPage.jsx:17` — `TextField` imported but never used

`npm run build` succeeds (998 modules, 651 kB / 201 kB gzipped, single chunk — over Vite's 500 kB warning threshold).

---

## 7. Contract mismatches with the backend

These are the places where the frontend is compensating for something the API does not yet send:

| Frontend expects / does | API actually does | Consequence |
|---|---|---|
| reads `payload.message` | sends `{ error: { code, message } }` | all error text lost (F1) |
| rebuilds session from `localStorage` | no `GET /auth/me` | no server-side session check on reload |
| hardcodes the step list, twice | sends no `steps[]` array | labels drift from the database (F3) |
| `isAdmin` role check | sends no `can.*` flags | Q1 decided in a component (F8) |
| treats scope failure as a generic error | returns 403 for another agency's record | should be 404 per `ApiDesign.md` |
| hides `social_media` | accepts it as a valid category | wrong label on screen (F6) |
| blocks steps 2–3 in the drawer | `PATCH /articles/:id` accepts any step | the protection is cosmetic only |
| paginates client-side | returns every row | breaks at scale (F13) |

---

## 8. Two things to deal with outside the code

1. **`frontend/.env` is tracked in git and not ignored.** It holds only `VITE_API_BASE_URL`, which ends up in the bundle anyway, so nothing is leaking — but it violates `Agents.md` H7 ("never commit `.env`"). Untrack it and add the ignore rule.
2. **Relative imports omit the `.js` extension** (`from '../api/workOrders.api'`). Vite resolves this fine, but `Agents.md` §8 requires the extension. Either ratify the frontend as an exception or normalise it.

Minor: `index.html` still has `<title>frontend</title>`.

---

## 9. Recommended order of work

**Fix first — two live defects, both one-line-ish:**
1. **F1** — read `payload.error.message` and `payload.error.code` in `client.js`. Highest value per character in the codebase.
2. **F2** — delete the hardcoded VPS IP; make `VITE_API_BASE_URL` required.

**Then build the shared layer before any new screen:**
3. **F12** — `StatusChip`, `StepCell` (4 states), `ConfirmDialog`, `PageHeader`. Everything below depends on these.

**Then stop deciding rules in the UI — each needs an API change first:**
4. **F3 + F4 + F5** — drive the tracker off the API's `steps` array, render all four states with tooltips and lock icons, add undo. *Blocked on the backend sending `steps[]` with `state`.*
5. **F8 + F11** — replace `isAdmin` with `can.decideQa`, and render the four sidebar variants. *Blocked on `GET /auth/me` with `can.*` flags.*
6. **F6 + F7 + F9** — add `social_media` everywhere, the confirm and reject-reason dialogs, and the work-order detail view with its effect line.

**Then the remaining screens and the quality floor:**
7. **F10** — Users admin screen.
8. **F14** — the designed Create Work Order flow.
9. **F13** — server-side pagination. *Blocked on the backend paginating.*
10. **F15 + F18** — auto-refresh, error boundary, documented empty/error copy.
11. **F19** — test tooling and the first component tests.
12. Housekeeping: delete `App.css` and the unused assets, drop the duplicate `useAgenciesList`, fix the 3 lint errors, set the page title.

**Items 4, 5 and 9 cannot be finished by frontend work alone** — they need `steps[]`, `can.*` and pagination from the API. Everything else is self-contained.
