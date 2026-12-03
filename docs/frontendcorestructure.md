# Frontend Core Structure

## 1. Core Frontend Standards

These standards apply to every page and reusable component across the application.

### Typography — Poppins

- Load the **Poppins** font for the entire application.
- Configure the MUI theme to use Poppins as the primary font family.
- Load the following font weights: `300`, `400`, `500`, `600`, and `700`.
- Keep typography consistent across body text, headings, labels, buttons, tables, and forms.
- Avoid arbitrary fallback fonts and inconsistent heading scales.

### Color and Surfaces — MUI Theme Tokens

- Keep the application canvas and primary surfaces clean white: `#FFFFFF` or `#FAFAFA`.
- Use MUI theme tokens for accents, buttons, selected items, active states, and interactive elements:
  - `palette.primary`
  - `palette.secondary`
- Avoid hardcoded color hex values inside individual components.
- Define shared colors centrally in the MUI theme.

### Icons — Material UI

- Use icons exclusively from `@mui/icons-material`.
- Apply Material UI icons consistently to actions, navigation items, status indicators, table controls, and other interface elements.
- Avoid mixing icon libraries or using arbitrary Unicode symbols as interface icons.

### Loading and Async States

Every asynchronous operation must provide visible feedback. Handle states such as `isLoading`, `isFetching`, and mutation `isPending` with suitable MUI components:

- `CircularProgress` for compact or blocking progress indicators.
- `Skeleton` for page sections, cards, and form content while data loads.
- Table overlays or row skeletons for list and table loading states.
- Clear pending/disabled states for mutation buttons.

Never leave a blank screen or make the interface appear frozen while an operation is running.

### Data Tables and Filters

List pages such as **Articles**, **Work Orders**, and **Agencies** should follow a consistent table and filtering pattern.

Each list screen should support, where relevant:

- Search.
- Status, category, and agency filters.
- A clear/reset filters action.
- Loading and error states.
- A useful empty state when no records match.
- Pagination.

Use shared table and filter components to keep behavior and styling consistent across resources.

---

## 2. SPA Layout Shell

Use one shared Single Page Application (SPA) layout for all authenticated routes. The shell consists of four persistent parts and one dynamic routed content area.

| Shell Part | Required Behavior |
| --- | --- |
| **Navbar** | A fixed or sticky top bar containing the sidebar toggle, current route/context title, active user information, role and `agencyId` badges where applicable, quick actions, and logout. |
| **Sidebar** | A collapsible drawer with `open` and `closed` states. On desktop, provide a smooth width transition between expanded and compact rail modes. On mobile, use a temporary drawer. |
| **Main (`<main>`)** | A clean white content surface that renders routed pages through React Router's `<Outlet />` or equivalent route rendering. Handle page-level loading and error boundaries here. |
| **Footer** | A compact footer that remains consistent across pages and displays relevant version, environment, copyright, and support information. |

### Layout Requirements

- Keep the Navbar, Sidebar, and Footer consistent across routes.
- Render route-specific page content only inside the main content area.
- Preserve the sidebar's expanded/collapsed behavior while navigating between routes, as appropriate.
- Ensure the layout is responsive for desktop, tablet, and mobile screen sizes.
- Use smooth, accessible transitions for drawer and navigation state changes.
- Ensure the main content area can scroll without breaking the persistent shell.

---

## 3. Pure API Layer Rules

The API layer must be the single source of truth for HTTP communication, authentication headers, backend response normalization, and resource-specific API operations.

Components must not call raw `fetch` or handle backend-specific field quirks directly.

### 3.1 Transport and Authentication — `src/api/client.js`

The shared API client is responsible for:

- Making HTTP requests.
- Attaching `Authorization: Bearer <token>` when an authenticated request requires it.
- Serializing query parameters into URL query strings.
- Handling `401 Unauthorized` responses consistently, including the application's authentication/session flow.
- Normalizing errors into a predictable shape:

```js
{
  statusCode,
  code,
  message,
  payload
}
```

Keep transport-level concerns in this file. Do not place resource-specific business logic here.

### 3.2 Domain API Modules — `src/api/*.api.js`

Create a dedicated API module for each resource. Each module should expose focused, reusable functions.

Recommended modules:

- `auth.api.js`
- `articles.api.js`
- `workOrders.api.js`
- `agencies.api.js`

These modules should use the shared API client rather than creating their own HTTP transport logic.

### 3.3 Response Normalization and Contracts

Each API function should return clean, predictable data contracts rather than exposing inconsistent raw backend responses to UI components.

Examples of normalized return values:

- `article`
- `articles`
- `workOrder`
- `workOrders`
- `agency`
- `agencies`

Keep backend response mapping and field normalization inside the API/domain layer.

When a Work Order approval mutation updates related Article data, invalidate the relevant **Articles** queries as well as the Work Orders queries so the UI stays synchronized with the server.

### 3.4 Server State Hooks — `src/hooks/use*.js`

Use TanStack Query hooks for server state. Components should consume hooks instead of calling `apiClient` or domain API functions directly.

Recommended hooks include:

- `useWorkOrders`
- `useApproveWorkOrder`
- `useArticles`
- `useAgencies`

Hooks should own query keys, query functions, mutation functions, cache invalidation, and relevant query options.

---

## 4. Recommended Folder Structure

Use the following structure as the baseline for the frontend:

```text
src/
├── api/
│   ├── client.js
│   ├── auth.api.js
│   ├── articles.api.js
│   ├── workOrders.api.js
│   └── agencies.api.js
├── theme/
│   └── theme.js              # Poppins, primary/secondary palette, white surfaces
├── context/
│   └── AuthContext.jsx
├── layout/
│   ├── SpaLayout.jsx         # Navbar + Sidebar + Main + Footer
│   ├── Navbar.jsx
│   ├── Sidebar.jsx           # Expand/collapse and mobile drawer behavior
│   └── Footer.jsx
├── components/
│   ├── DataTable/
│   ├── FilterBar/
│   └── Loaders/
└── pages/
    ├── Articles/
    ├── WorkOrders/
    └── Agencies/
```

Additional hooks can be placed in `src/hooks/`, as described in the API layer standards:

```text
src/
└── hooks/
    ├── useArticles.js
    ├── useWorkOrders.js
    ├── useApproveWorkOrder.js
    └── useAgencies.js
```

---

## 5. Implementation Checklist

Use this checklist when building or reviewing frontend pages and components.

### Design System

- [ ] Poppins is loaded with weights `300`, `400`, `500`, `600`, and `700`.
- [ ] MUI theme defines the global typography and palette.
- [ ] Components use theme palette tokens instead of local hardcoded accent colors.
- [ ] All interface icons come from `@mui/icons-material`.

### Application Shell

- [ ] All authenticated routes render through the shared SPA layout.
- [ ] Navbar displays the current route/context and active user information.
- [ ] Sidebar supports desktop expanded and collapsed states.
- [ ] Sidebar uses a temporary drawer on mobile.
- [ ] Main content renders the active route and handles loading/error boundaries.
- [ ] Footer is consistent across routes.

### Data and API

- [ ] HTTP transport and authentication are centralized in `src/api/client.js`.
- [ ] Each resource has its own domain API module.
- [ ] API responses are normalized before reaching UI components.
- [ ] Components use TanStack Query hooks for server state.
- [ ] Work Order approval invalidates both Work Orders and affected Articles queries.
- [ ] Errors use the normalized `{ statusCode, code, message, payload }` shape.

### Lists and Async States

- [ ] List pages use a consistent table layout.
- [ ] Relevant search and filters are available.
- [ ] Clear/reset and empty states are implemented.
- [ ] Pagination is available where required.
- [ ] Queries and mutations show appropriate loading/pending feedback.
- [ ] Errors are visible and actionable; the UI never silently freezes.

---

## 6. Core Architecture Principle

**Keep presentation, application state, and API communication separate.**

- **Pages and components** are responsible for rendering the interface and handling user interactions.
- **Layout components** provide the persistent application shell.
- **TanStack Query hooks** manage server state, caching, mutations, and invalidation.
- **Domain API modules** normalize resource-specific requests and responses.
- **The shared API client** owns HTTP transport and authentication behavior.
- **The MUI theme** owns global typography and visual design tokens.

This structure keeps the frontend consistent, maintainable, testable, and easier to extend as new resources and routes are added.
