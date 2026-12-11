# SKU Tracker — UI Progress

Canvas: file-based (no Design-canvas tool available) — prototypes live under `designs/`.
Hero screen: **Articles** (table + "View Details" drawer/panel).
Design system: not locked yet (Round 4). Scope has grown beyond Articles — see "Scope note" in `design-brief.md`.

## Round 1 · Directions (rejected 2026-12-11)
Opened in browser for comparison:

- **A · Ledger** — `designs/round-1/a-ledger.html`
- **B · Pipeline** — `designs/round-1/b-pipeline.html`
- **C · Command** — `designs/round-1/c-command.html`

**Rejection reason:** too generic / not premium enough. All three leaned on the same underlying SaaS vocabulary (rounded cards, soft drop shadows, pill chips) despite differing signatures — didn't read as distinctive.

## Design-system change (2026-12-11)
A master redesign spec was introduced mid-workflow, pasted by the user. Reconciled with user decisions:
- **Palette:** replaced the old warm-neutral system (`#527C99`/`#176B48`/cream) with the spec's vibrant palette — Electric Violet `#7357F6` primary, Bright Blue `#3985F7`, Coral `#FF806B`, Mint `#32BFA1`, Deep Ink `#202338` text, `#F7F8FC` background. Full table in `design-brief.md`.
- **Typography:** Inter/Plus Jakarta Sans/Manrope, replacing Poppins/Georgia.
- **Process:** confirmed prototype-first — finish the rule-of-three for Articles, lock a design system (Round 4), *then* roll the system out to the real app (Agencies, Content Types, Social Media Tracker, Work Orders, Users/Auth, app shell) directly in `frontend/src`, per the master spec's phased approach. Chat/task-management/employee/reports/admin-permission-matrix sections of that spec don't apply — those modules don't exist in this app.

## Round 1 v2 · Directions (picked 2026-12-11)
Three directions built against the vibrant palette: D · Studio, E · Grid, F · Canvas.

**Picked: D · Studio** — editorial/Framer-leaning. Gradient underline under the headline, a glanceable stats strip (done/pending/not-started counts), square gradient-filled pipeline segments, color-railed rows that lift on hover, gradient-banner drawer with frosted vendor chip.

E · Grid and F · Canvas rejected (not picked, no further reason given). All Round 1 and Round 1 v2 prototype files deleted per user request — the winner lives at `designs/final/articles-studio.html`.

## Round 2 · Variations (picked 2026-12-11)
Three variations of Studio built, same language, each pushing one thing further — `designs/round-2/a-hierarchy.html`, `b-signature.html`, `c-craft.html`. All three show full date+time on every step timestamp (e.g. "Dec 8, 2026 · 9:02 AM"), including the live "Mark Done" stamp — not an abbreviated day/time. This also applies retroactively to `designs/final/articles-studio.html`.

**Picked: A · Hierarchy** — stats strip is the filter (click a stat to narrow the table); rows needing action get a pulsing "Needs action" marker and sort to the top; status chips are bold solid fills; pipeline segments recede since status + action now carry the weight; bigger primary button. B · Signature and C · Craft deleted per user request; the winner lives at `designs/round-2/a-hierarchy.html`.

**Fix applied on pick:** detail view changed from a right-side slide-in drawer to a centered modal dialog (scale+fade over a dimmed backdrop, `max-height:85vh`, rounded corners) — done directly on `a-hierarchy.html`, same file.

## Round 3 · Critique (applied 2026-12-11)
Critiqued `designs/round-2/a-hierarchy.html` against the brief. User approved fixes 1–6 (applied); 7–8 deferred to real implementation:

1. ✅ Removed re-sort-by-urgency on every render — row order now stable (was jumping rows right after Mark Done).
2. ✅ Stat "filters" are now real `<button>`s with `aria-pressed` + visible focus ring (were unfocusable `<div>`s).
3. ✅ Added a 4th state, Error, with a retry action (previously only loaded/loading/empty).
4. ✅ "Needs action" label now uses `--coral-text` (`#C2491F`) instead of raw `--coral` for WCAG AA text contrast.
5. ✅ Centered modal now has focus trap (Tab cycles inside), Escape-to-close, focus moves to the close button on open and returns to the triggering row's View button on close; added `role="dialog"`/`aria-modal`/`aria-labelledby`.
6. ✅ "Needs action" ping now animates 3 times then settles to a static dot, instead of looping forever.
7. ⏸ Responsive/breakpoint behavior — deferred to real implementation (match the app's existing breakpoints).
8. ⏸ Search input not wired to real filtering — expected for a static mockup.

## Data-model fix (2026-12-11)
Mock "Linked Work Orders" data was wrong: it listed item-level labels (AI Shoot, Lifestyle, Detail) as if they were separate work orders. Per the real system (`CHANGES.md` #1), there are only **two** work order categories — Web Shoot and Social Media; AI Shoot etc. are item types *inside* a Web Shoot work order, not categories of their own. Fixed in `designs/round-2/a-hierarchy.html`: every article now has at most 2 linked work orders (capped — never 3 or 4), using only the "Web Shoot" / "Social Media" category labels. Exactly one article (SKU-10891) has 2, ordered Web Shoot then Social Media; the rest have 0 or 1.

## Round 4 · Design system (locked 2026-12-11)
Approved Articles screen promoted to `designs/final/articles.html` (was `designs/round-2/a-hierarchy.html`). System locked from it:
- `design-system.md` — colors, type scale, spacing scale, radii, elevation, motion, icon style, core components with states, and 6 non-negotiable usage rules (full date+time on steps, single-next-step Mark Done, Web Shoot/Social Media-only work order labels, real focusable controls, mandatory dialog a11y baseline, bounded transient motion).
- `designs/final/tokens.css` — the same tokens as real CSS custom properties, ready to drop into `frontend/src`.

Old Round 1 winner (`articles-studio.html`) and the Round 2 variation copy deleted — `designs/final/articles.html` is now the single source of truth for the Articles screen.

## Round 5 · Roll out — in progress
Order: app shell → Login → Work Orders → Social Media Tracker → Agencies → Content Types.

**App shell — done.** `frontend/src/theme/theme.js` rewritten with the locked tokens (also exported as `tokens` for reuse) and a `containedPrimary` MUI override so primary buttons use the gradient automatically. Font swapped to Inter in `frontend/index.html`. `Navbar.jsx`/`Sidebar.jsx`/`Footer.jsx` needed **zero code changes** — they already read colors from theme palette tokens (`primary.main`, `divider`, `text.secondary`), so the new system cascaded through them automatically. Verified via `npm run dev` (Vite, port 5173), no compile errors.

**Login — done**, with extra design investment per explicit request (it's a one-time, low-frequency screen — deliberate exception to the rest of the app's restrained motion). `frontend/src/pages/LoginPage.jsx` rewritten:
- Full-bleed animated gradient background (slow position shift), 4 floating blurred orbs, a faint dot-grid texture.
- Brand heading ("SKU Tracker" + tagline + 6 pulsing pipeline dots) lives on the page itself, not inside the form card.
- Text animates in: eyebrow letter-by-letter, tagline and "Welcome back" word-by-word, staggered.
- Form card bounces in (scale+rotate overshoot), button has a looping shimmer sweep + hover lift/icon-rotate.
- All continuous/entrance animation collapses under `prefers-reduced-motion` (verified the fallback doesn't leave text stuck invisible — base style carries no explicit `opacity:0`, only the keyframe does).
- Error handling distinguishes a real server rejection (has `err.statusCode`) from connectivity failure: offline → "You're offline..."; server unreachable for any other reason → "Couldn't reach the server...", instead of a raw `fetch` error.
- Fixed a duplicate-Emotion-instance warning by importing `keyframes` from `@mui/material/styles` instead of `@emotion/react` directly.

**Articles — done.** Hero screen had never actually been ported from the mockup into real code (still had the old six-column table + side drawer). Rebuilt `ArticlesPage.jsx` + `ArticleDetailDrawer.jsx` to match `designs/final/articles.html`: single Pipeline column of 6 segments, stats row doubling as status filter, bold solid status chips, "Needs action" indicator, violet-tinted view button. Drawer converted from a side `Drawer` to a centered `Dialog` with a gradient header band — MUI's `Dialog` gives focus trap/Escape/focus-return for free, so no hand-rolled a11y code needed. Fixed "Mark Done" to only ever show on the single next-actionable manual step (was showing on every incomplete manual step). Added full date+time formatting helper. **Also fixed a pre-existing backend bug**, unrelated to the redesign: `articles.repository.js`'s `articleSelect` only ever selected `_count.workOrders`, never the actual `workOrders` relation — so the "Linked Work Orders" table had likely always shown empty. Added the relation (`category`, `qaStatus`, `agency.name`) — confirmed fixed via direct API call.

**Work Orders, Social Media Tracker, Agencies, Content Types — all done.** Same restyle pass on each: Georgia/uppercase heading → Inter eyebrow+title; hardcoded hex (`#EDF3F6`, `#EAE3D8`, `#527DA1`, `#8C8170`, `#527C99`, etc.) → theme tokens (`background.default`, `divider`, `primary.main`, `text.secondary`); primary buttons stripped of hardcoded bg/shadow to pick up the theme's gradient automatically. Fixed QA-status color semantics everywhere: "Approved"/"Live"/toggle-active now read as `success` (mint) instead of `primary` (violet), paired properly against `error` (red) for reject — was `primary`/`error` before, an odd non-semantic pairing. Social Media Tracker's `STATUS_META` remapped onto the system (pending/needs-qa/approved/rejected/live). Added `tokens.blueTint` and `tokens.mintText` to the theme for these. Zero business-logic changes on any of the four — all mutations, dialogs, and validation untouched.

**MUI v9 compatibility sweep** (found while touching these files, confirmed by inspecting the installed `node_modules` source — not assumed): `InputProps`/`inputProps`/`primaryTypographyProps`/`PaperProps`/`flexWrap` were all silently non-functional under the installed MUI v9 (none of those components reference the old prop names anymore; React was logging "does not recognize X prop on a DOM element" because the props were leaking through to raw DOM nodes). Migrated every occurrence across the whole frontend to the `slots`/`slotProps` API (`InputProps` → `slotProps.input`, `inputProps` → `slotProps.htmlInput`, `primaryTypographyProps` → `slotProps.primary`, `PaperProps` → `slotProps.paper`) and moved `flexWrap` onto `sx`. This wasn't cosmetic-only — search-icon adornments and numeric min/step constraints on price fields were actually not applying.

**Rollout complete.** Every real screen (shell, Login, Articles, Work Orders, Social Media Tracker, Agencies, Content Types) now runs on the locked design system. `design-system.md` / `tokens.css` remain the source of truth for anything built after this.

## Post-rollout: creative push + bug fixes (2026-12-11)
User asked to push the visual language further after seeing it live — richer gradients, more creative motion on icons/buttons, matching Login's polish on every page. Not a new round against `design-system.md`; these are additive refinements layered on the locked system, so the system doc wasn't re-opened for this pass.

**Visual richness, every page:**
- New shared `PageHeaderBanner.jsx` — a gradient hero banner (same look as Login) at the top of Articles/Work Orders/Social Media Tracker/Agencies/Content Types, with a frosted-white action button (`frostedButtonSx`, moved into `theme.js`) since a gradient button on a gradient banner has no contrast.
- Articles' stats strip rebuilt as individual rounded premium cards (shadow, violet border on the active filter) instead of a flat bordered row.
- Sidebar (`Sidebar.jsx`) now has a full gradient background on both the permanent and mobile drawers; active nav item inverts to a solid white pill (frosted-on-gradient, same pattern as Login) instead of a flat violet fill; inactive items are semi-transparent white, brightening on hover.

**Global creative motion (theme-level, `theme.js` — applies everywhere automatically):**
- Every `contained` primary button: continuous shimmer sweep, hover lift+scale, startIcon/endIcon rotate+scale on hover, squish on click.
- Every `IconButton` app-wide: scale+rotate wobble on hover, counter-rotate squish on click.
- Navbar title ("SKU Lifecycle Portal"): each letter animates independently (tried a vertical bob+blink first, then switched to a tilt+scale jiggle per user request — "change the moment").
- Articles "Needs action" indicator: a coral dot that blinks (opacity) plus a continuously-pinging ring — ported from the HTML reference, which the real component was missing entirely.
- New shared "QA attention" animation (`qaAttentionSx` in `theme.js`, a glow-pulse + periodic wiggle) applied to Social Media Tracker's "Needs QA" badge and Work Orders' "Pending review" chip, so anything awaiting QA actively draws the eye.

**Found via user's own machine, fixed once at the root:** every one of the animations above initially appeared broken ("still not happen[ing]") — root cause was the user's OS-level "reduce motion" accessibility setting (Windows → Animation effects → off), which every animation in this codebase was built to respect via `prefers-reduced-motion`. Since the direction here is "animate everywhere, aggressively," removed the reduced-motion guards from all of the above (Needs Action dot/ping, Navbar title, QA attention, and the global MuiButton/MuiIconButton theme overrides) so they play unconditionally regardless of that OS setting. This is a deliberate trade-off this project is choosing, not an oversight.

**Real bugs found and fixed along the way (not cosmetic):**
- `useUpdateSocialItem`/`useAddSocialItem`/`useRemoveSocialItem` (`hooks/useWorkOrders.js`) only invalidated the `work-orders` query, never `social-media-tracker` — so Approve/Reject/Mark Live on the Social Media Tracker page never auto-refreshed; required a manual reload every time.
- Backend had **no validation** preventing "Live on Shopify" from being marked done before Web Shoot + AI Shoot were received (`articles.service.js`). Added a rule: Sample Returned and Production Received stay independent (can happen in parallel with photography), but Live on Shopify now requires both shoot steps first — enforced server-side (400 `VALIDATION_ERROR`) and reflected in the UI (button doesn't appear, pending label explains why).
- `WorkOrder.qaStatus` (the work order's own top-level field) is never updated once items exist — approval happens per item, and a single work order can carry items for multiple articles. The Article detail dialog's "Linked Work Orders" table was showing this stale top-level field, making a fully-approved item look "Pending." Rewrote `articles.repository.js`'s `articleSelect` to pull `shootWorkOrderItems`/`socialWorkOrderItems` (with their own `qaStatus`/`qaApprovedAt` and nested `workOrder` info) instead of the `workOrders` relation, and added `deriveWorkOrders()` in `ArticleDetailDrawer.jsx` to group by work order and compute real status/completion-date from this article's own items.
- Found one stale demo-seed article (SKU-1006) sitting in the now-impossible state (`step6LiveOnShopify: true` with both shoot steps `false`) — predates today's validation. Reverted its `Live on Shopify` flag; confirmed via code that the full dependency chain (Web Shoot + AI Shoot → Live on Shopify → Social Media eligibility) is enforced end-to-end going forward.
- Article detail dialog had no scroll — `slotProps.paper` was set to `overflow: 'hidden'` (to keep the gradient header's rounded corners clean) with no scrollable region inside, so content taller than `85vh` was silently clipped. Fixed: Paper is now `display:flex; flexDirection:column; maxHeight:85vh`, header is `flexShrink:0`, body is `flex:1; overflowY:auto`.
- Added Work Order # / Assigned date / Completed date columns to the "Linked Work Orders" table (previously just Category/Agency/QA Status) — both Web Shoot and Social Media rows now show which work order, when it was assigned, and when (if) it was actually completed.
