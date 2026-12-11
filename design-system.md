# SKU Tracker — Design System

Locked from the approved Articles screen (`designs/final/articles.html`), Round 4 of the Articles UI phase. This is the system every other real screen (Agencies, Content Types, Social Media Tracker, Work Orders, Users/Auth, app shell) gets built from — see the scope note in `design-brief.md`.

Token values below also live in `designs/final/tokens.css` as CSS custom properties, ready to paste into `frontend/src`.

## Color

| Token | Hex | Role |
|---|---|---|
| `--violet` | `#7357F6` | Primary brand, primary actions, focus rings |
| `--blue` | `#3985F7` | Secondary, used with violet in the primary gradient |
| `--coral` | `#FF806B` | Attention accent (decorative only — see note) |
| `--coral-text` | `#C2491F` | Coral at WCAG AA text contrast — use for any coral *text*, never raw `--coral` |
| `--mint` | `#32BFA1` | Success / done |
| `--ink` | `#202338` | Primary text |
| `--ink-soft` | `#5B5F7A` | Secondary text |
| `--ink-faint` | `#9699B3` | Tertiary text, placeholder, inactive icons |
| `--bg` | `#F7F8FC` | App background |
| `--paper` | `#FFFFFF` | Cards, surfaces, table rows |
| `--line` | `#E8EAF1` | Dividers, default borders |
| `--line-strong` | `#D6D9EA` | Stronger borders (inactive pipeline segments) |
| `--violet-tint` | `#EFEAFE` | Violet tinted background (focus rings, icon buttons) |
| `--coral-tint` | `#FFEBE7` | Coral tinted background (pending chip) |
| `--mint-tint` | `#E4F8F1` | Mint tinted background (done chip) |
| `--grad` | `linear-gradient(135deg, var(--violet), var(--blue))` | Primary gradient — buttons, headline underline, pipeline-segment fill, modal header band |

**Rule:** raw `--coral` is for decorative fills (dots, backgrounds) only. Any coral *text* must use `--coral-text`, which is the only coral value that clears 4.5:1 on white.

**Status color mapping is fixed system-wide** — done → mint, pending → coral, not started → `--line`/`--ink-faint`. Never remap per screen.

## Typography

Font: **Inter** (400/500/600/700/800).

| Use | Size | Weight | Notes |
|---|---|---|---|
| Eyebrow / section label | 11–12px | 700 | Uppercase, `.12–.14em` letter-spacing, `--violet` or `--ink-faint` |
| Page heading (h1) | 32–38px | 800 | `-.4` to `-.5px` letter-spacing |
| Stat number | 26–30px | 800 | Tabular numerals |
| Body / subtext | 13–14px | 400–500 | `--ink-soft` |
| SKU / row primary | 14–16px | 700–800 | |
| Table column header | 10.5–11px | 700 | Uppercase, `.09em` letter-spacing, `--ink-faint` |
| Chip / status text | 12–12.5px | 700 | |

## Spacing scale

`4 · 8 · 12 · 16 · 24 · 32 · 48` px. Pick from this scale only — no arbitrary spacing values.

## Radii

| Element | Radius |
|---|---|
| Pipeline segment (square) | 3–4px |
| Chip | 7–9px |
| Button / input | 9–12px |
| Card / table row | 10–12px |
| Modal | 18px |

## Elevation

| State | Shadow |
|---|---|
| Resting card/row | `0 1px 2px rgba(32,35,56,.05)` |
| Hovered card/row | `0 14px 32px rgba(32,35,56,.12)` + `translateY(-1px)` |
| Primary button | `0 8px 20px rgba(115,87,246,.3)`, stronger on hover |
| Modal | `0 30px 80px rgba(32,35,56,.32)` |

Avoid stacking more than one elevation level on the same element at rest — shadows appear on hover/interaction, not by default, per the "avoid excessive shadows" rule.

## Motion

- Easing: `cubic-bezier(.2,.7,.2,1)` everywhere.
- Hover/transition durations: 150–250ms.
- List entrance: fade+rise, staggered ~30–40ms per row.
- Modal open/close: scale (.94 → 1) + fade, ~200–260ms.
- Any one-shot attention cue (e.g. a pulse) must play a **bounded number of times** (2–3) and settle to a static state — never loop indefinitely. Continuous motion reads as decoration, not an explanation of a state change.
- All animation/transition durations collapse under `prefers-reduced-motion: reduce`.

## Icon style

Outline/stroke icons (Feather/Lucide-style), `stroke-width` 2–2.6, rounded line caps, 14–18px. Default color `--ink-faint`; `--violet` when inside a primary/active control.

## Core components

**Primary button** — gradient fill (`--grad`), white text, weight 700, violet-tinted shadow; lifts 1–2px on hover with a stronger shadow; returns to rest on active.

**Segmented state toggle** (used for Loaded/Loading/Empty/Error in mockups) — pill container on `--line`, active segment gets `--paper` background + resting-card shadow.

**Stat filter button** — a `<button>` (never a plain `<div>` — must be focusable), shows a number + label, colored by category, `aria-pressed` reflects active filter, visible `:focus-visible` ring in `--violet`.

**Status chip** — solid fill: done = mint bg/white text, pending = coral bg/white text, not started = `--line` bg/`--ink-faint` text.

**Table row** — `--paper` background, 3–4px left rail colored by status, resting shadow, hover lift. Stable sort order — never re-sort rows on data change; urgency is signaled by a badge, not by repositioning.

**Pipeline step indicator** — 6 small squares; `--line-strong` outline when pending, `--grad` fill when done.

**"Needs action" indicator** — small coral dot + `--coral-text` label; plays its pulse 2–3 times on appearance, then stays static.

**Icon/view button** — square, `--violet-tint` bg + border at rest, fills to `--grad` with white icon on hover.

**Modal / detail dialog** — centered (not a side drawer), scale+fade entrance, 18px radius, gradient header band with frosted glass chip for secondary metadata. **Mandatory baseline, not screen-specific:** `role="dialog"` + `aria-modal="true"` + `aria-labelledby`, focus moves to the close control on open, Tab is trapped inside, Escape closes, and focus returns to the element that opened it.

**Step card** (inside a detail dialog) — tinted background card; the single next-actionable manual step gets the only "Mark Done" button on screen (one primary action per row — never one button per incomplete step); QA-automatic steps show a tag, not a button.

**Work order card** — shows only the two real category labels, **"Web Shoot" or "Social Media"** — never item-level labels (AI Shoot, Lifestyle, Detail, etc.) at the work-order level, since those are item types inside a Web Shoot work order, not categories of their own (see `CHANGES.md` #1).

**Empty state** — centered icon + message.

**Loading state** — shimmer skeleton bars matching real column widths.

**Error state** — centered icon + message + outlined **Retry** button.

**Search input** — icon-prefixed, `--line` border at rest, `--violet` border + tint ring on focus.

## Non-negotiable usage rules

1. Every step timestamp shows the **full date and time** (e.g. "Dec 8, 2026 · 9:02 AM") — never an abbreviated day/time, including timestamps set live when a step is marked done.
2. Only the next-actionable manual step ever shows "Mark Done."
3. Work order labels are "Web Shoot" / "Social Media" only.
4. Any custom interactive control is a real focusable element with correct ARIA state — never a styled `<div>` with a click handler.
5. Any overlay/dialog implements focus trap + Escape + focus return.
6. Transient motion is bounded; it never loops forever.
