# SKU Tracker — Design Brief (Articles redesign)

Self-contained handoff for the UI phase. See `requirements.md` for full discovery detail.

## Product & problem
SKU Tracker is an internal ops tool that moves SKUs through a 6-step content/production pipeline (sample received → web shoot → AI shoot → sample returned → production received → live on Shopify) and tracks the work orders behind each step. Problem: the tool works, but looks generic and gives no feedback when state changes.

## Primary user & context
Internal ops/admin staff, desktop, many times a day, moderately expert, scanning dozens of SKUs under time pressure.

## Chosen structural concept
Kept the existing mental model — **a scannable table of SKUs, drill into one via a detail panel** — rather than forcing a kanban/board metaphor onto what is genuinely tabular, many-row, per-row-six-status data. This redesign changes how it looks and moves, not the information architecture.
*(Senior-design judgment call, made to keep momentum — flag if a kanban/board exploration is wanted instead.)*

## Condensed flows
- Scan table → spot a stuck/actionable SKU → view → inspect pipeline + work orders → mark step done → close.
- Search/filter → narrow table → act.
- New Article → dialog → create → appears in table.

## Navigation model & screen inventory
Global shell: Navbar + Sidebar (Agencies, Articles, ContentTypes, SocialMediaTracker, WorkOrders).

- **Articles — key screen, hero.** Primary action: "New Article." Content priority: SKU code → step progress → work order count → overall status → view action.
- **Detail drawer** (part of Articles). Primary action: "Mark Done" on the next pending manual step.
- Supporting screens for later rounds: Agencies, ContentTypes, WorkOrders, SocialMediaTracker, Login.

## Hero screen
**Articles** — highest-frequency screen; the core job (pipeline monitoring) happens here; sets the visual and motion language for everything else.

## UX principles
1. Status reads at a glance, not word by word.
2. Every state change gets a visible, brief confirmation — never a silent update.
3. One primary action per screen, per row.
4. Motion explains what happened; it never performs for its own sake.
5. Dense data, generous breathing room — premium feels spacious even when busy.

## Brand and tone
**Updated 2026-12-11** — superseded the original warm-neutral direction. New direction: Neo-Editorial × Experimental SaaS × Creative Enterprise (per master redesign spec). Sleek & premium + creative/expressive lead, professional business functionality never sacrificed for visual creativity. Must never feel cold, corporate, cluttered, or flashy. Motion: subtle & functional, 150–250ms, ease-out, no bounce — see spec's per-interaction timing table.

**Palette (replaces the old warm-neutral system):**
| Role | Color | Hex |
|---|---|---|
| Primary brand | Electric Violet | `#7357F6` |
| Info / secondary actions | Bright Blue | `#3985F7` |
| Highlights / attention | Coral | `#FF806B` |
| Success / progress | Mint | `#32BFA1` |
| Primary text | Deep Ink | `#202338` |
| App background | Soft Background | `#F7F8FC` |
| Cards / surfaces | White | `#FFFFFF` |
| Dividers / borders | Soft Border | `#E8EAF1` |

Use colors consistently across modules — the same status must always map to the same color everywhere (Articles, Agencies, Work Orders, Social Media Tracker, Content Types). Add supporting tints (lavender, pale blue, soft coral, mint backgrounds) as needed, derived from this set, not arbitrary.

**Typography:** Inter, Plus Jakarta Sans, or Manrope (replaces Poppins/Georgia). Display type for hero headings/stats, 28–36px page headings, 18–24px section headings, 14–16px body, 12–13px metadata. Bold typography used selectively, not on every heading.

## Scope note (2026-12-11)
This brief originally covered only the Articles screen. Per the master redesign spec, the same design system now also governs the app shell (sidebar/topnav) and the other real modules — Agencies, Content Types, Social Media Tracker, Work Orders, Users/Auth/Login. Articles remains the hero screen and is designed first; the system it produces gets rolled out to the rest after Round 4 (lock the system). No chat, task-management, employee/CCTV, or reports modules exist in this app — those sections of the master spec don't apply here.

## Platform, breakpoints, accessibility
Desktop-first React/MUI app, existing responsive breakpoints. WCAG AA contrast required. All new animation must respect `prefers-reduced-motion`.

## Content requirement (2026-12-11)
Every pipeline step must display its full completion date and time (e.g. "Dec 8, 2026 · 9:02 AM"), not an abbreviated day/time. Applies everywhere a step timestamp is shown (detail drawer, and any future timeline/history view) and to timestamps set live when a step is marked done.

## Must-haves vs. won't-haves
**Must:** redesigned Articles (table, filters, drawer, create dialog), a reusable design system, purposeful motion.
**Won't:** new features, IA changes, backend changes.
