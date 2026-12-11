# SKU Tracker — Requirements (UI/UX Redesign)

## Summary
SKU Tracker is an internal tool for tracking SKUs through a 6-step content/production pipeline (sample receipt through going live on Shopify) and managing related work orders, agencies, content types and social media tracking. This redesign gives the existing, functionally complete app a premium, crafted visual language with purposeful motion — starting with its highest-traffic screen, Articles.

## Problem framing

### Problem statement
The internal ops team needs a way to monitor and advance SKUs through the 6-step pipeline at a glance, because the current UI is functionally solid but visually generic and gives no feedback when state changes — undermining confidence in the product.

### Primary user snapshot
Internal ops/admin staff. Desktop, used many times daily. Moderately expert power users, scanning dozens of SKUs under time pressure to spot what's stuck and what needs action.

### Key scenarios
1. Scan the table to spot SKUs that are stuck or need action.
2. Mark a manual step done after a real-world event (sample received/returned, production received, live on Shopify).
3. Drill into one SKU's full pipeline + linked work orders.
4. Search/filter SKUs by status, code or name.
5. Create a new SKU/article entry.

### How might we
- Make 6-step progress scannable across many rows without clutter?
- Make "mark step done" feel satisfying and clearly confirmed?
- Make a dense data table feel premium, not plain?
- Use subtle motion to communicate state change without distracting?
- Make the table ↔ detail-drawer handoff feel seamless?

## Problem
Visual language reads as default MUI; no motion/feedback on state changes; table is information-dense but visually flat.

## Goals and success metrics
- Ops team reports the tool feels faster and clearer to scan.
- No functional regressions — all current data and actions preserved.
- A working design system other pages (Agencies, ContentTypes, WorkOrders, SocialMediaTracker, Login) can reuse.

## Users
### Primary user
Internal ops/admin staff (see snapshot above).
### Secondary users
None confirmed yet — agencies appear only as data today, not as direct UI users. (Open question.)
### Roles and permissions
Not redefined here — out of scope for this visual redesign; existing auth/roles unchanged.
### Context of use
Desktop, business hours, internal network, moderate-to-high frequency of use.

## Core jobs (ranked)
1. Monitor pipeline status across SKUs
2. Advance a SKU's manual steps
3. Inspect one SKU's full detail + work orders
4. Find a specific SKU
5. Create a new SKU

## Scope
### Must have
- Redesigned Articles screen (hero): table, filters, detail drawer, create dialog
- A reusable design system (color, type, spacing, components) carried across the app
- Purposeful, subtle motion: hover/press feedback, state-change confirmation, loading skeletons, drawer transitions

### Should have
- Rollout of the same system to Agencies, ContentTypes, WorkOrders, SocialMediaTracker, Login

### Won't have (this version)
- New features or workflow changes — same data, same actions, same information architecture
- Backend/API changes

## Content and data
Existing data model: SKU code, name, vendor, 6 step booleans + timestamps, overall status (not_started / pending / done), linked work orders (category, agency, QA status).

## Platform and integrations
Web (React + MUI + React Query + React Router), desktop-first, existing responsive breakpoints retained.

## Constraints
- Keep the React + MUI + React Query + React Router stack.
- Add one new dependency: an animation library (Framer Motion, now published as `motion`) for anything MUI's own transitions can't do well.
- No backend changes.

## Brand and tone
- Personality: **Clean & professional** and **Sleek & premium** lead; **warm & approachable** and **bold & energetic** appear only as accents.
- Must never feel: cold, corporate, cluttered, flashy-for-its-own-sake.
- Motion style: **subtle & functional** — crisp, fast (150–200ms), ease-out, no bounce/overshoot.
- Visual references (liked/disliked): not collected yet — proceeding on brand adjectives alone; can course-correct after Round 1.

## Lifecycle
Not redesigned this round — existing login/onboarding flow retained as-is for now.

## Edge cases and states
Loading (skeleton), empty ("No articles match the current filters"), error (API failure alert) — all already exist functionally; revisited for polish in the Round 3 critique.

## Assumptions (signed off)
- Secondary users / external agency access assumed internal-only for this round — flag if wrong.
- No existing brand guidelines beyond `theme.js` — that palette is the evolution baseline, not a reset.

## Open questions
- Should agencies ever get direct UI access later?
- Any brand guidelines (logo, exact colors) beyond `theme.js` to respect?

## Decision log
| Decision | Options considered | Chosen | Why |
|---|---|---|---|
| Hero screen | Articles, WorkOrders, SocialMediaTracker, Agencies | Articles | Most-used daily screen; the 6-step pipeline lives here |
| Brand pairing | Clean+Sleek, Clean+Warm, Sleek+Bold | Clean & professional + Sleek & premium | Best fit for an internal ops tool; the others become accents |
| Motion style | Subtle & functional, Expressive & memorable | Subtle & functional | Internal tool — clarity over flourish |
| Scope | Whole app, One hero screen first | One hero screen first | Prove the direction before rolling out |
