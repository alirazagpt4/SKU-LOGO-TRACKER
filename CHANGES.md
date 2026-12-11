# SKU Tracker — System Changes

This document describes what changed in the **SKU Tracker project** itself (data model, backend modules, APIs, and frontend features). It does not cover local environment/setup details.

---

## 1. Work Order Categories Restructured

**Before:** Work orders had three categories — `social_media`, `web_shoot`, `ai_web_shoot` — each a separate work order type.

**Now:** Work orders have only two categories — `social_media` and `web_shoot`. "Web Shoot" and "AI Shoot" are no longer separate work order categories; they are now **two selectable item types inside a single `web_shoot` work order**, mirroring how Social Media work orders let you pick multiple content types per article.

- Removed the `ai_web_shoot` enum value from `WorkOrderCategory`.
- Added a new enum `ShootContentType` with values `web_shoot` and `ai_shoot`, used per line item instead of per work order.

## 2. New "Shoot Items" Concept (Line Items for Web Shoot Work Orders)

A brand-new entity, **`ShootWorkOrderItem`** (table `shoot_work_order_items`), was added — parallel to the existing `SocialWorkOrderItem`:

- Each shoot item belongs to a `web_shoot` work order, references an `Article` and an `Agency`, and has a `shootType` (`web_shoot` or `ai_shoot`).
- Carries its own `size`, `color`, `price`, and a QA workflow (`qaStatus`: pending/approved/rejected, with approver/rejecter, timestamps, and a rejection note).
- Unique constraint: one item per `(workOrderId, articleId, shootType)` — i.e., an article can have at most one "Web Shoot" item and one "AI Shoot" item per work order.
- A new backend module `shoot-items` (controller, service, repository, schema) implements the full CRUD + QA lifecycle, mirroring `social-items`.
- New routes: `GET/POST /work-orders/:id/shoot-items`, `PATCH/DELETE /work-orders/shoot-items/:itemId`, and `GET /work-orders/webshoot/eligible-articles`.
- **Business rule:** Approving a shoot item automatically flips the article's `step2WebShootReceived` or `step3AiShootReceived` flag (depending on `shootType`). Previously this step-sync happened at the work-order level on work-order approval; now it happens per-item.
- **Eligibility gate:** an article must have `step1SampleReceived` done before a Web Shoot/AI Shoot item can be requested (replacing the old work-order-level Step 6 gate for this category).

## 3. Social Media Items Gained Agency, Size, Color, and Price

`SocialWorkOrderItem` previously only tracked `articleId`, `contentTypeId`, and QA/post-link fields. It now also has:

- `agencyId` — each item can be reassigned to a different agency independently of the work order's own agency (matching the prototype behavior).
- `size`, `color`, `price` — same per-item commercial/spec fields as shoot items.
- **New validation rule:** rejecting an item now *requires* a non-empty `qaNote` (previously optional).
- **New validation rule:** marking an item "live" (setting `liveAt`) now requires a `postLink` to be present — you can no longer mark something live without a link.
- **Behavior change:** approving or resetting an item to "pending" now **clears any previous rejection note** (`qaNote: null`), so stale rejection reasons don't linger after a status change.
- Items can now have their `articleId` reassigned after creation (previously immutable), gated on the target article having `step6LiveOnShopify` done.

## 4. Content Types: Richer Metadata

The `ContentType` model (admin-managed categories like "Instagram Post", "Reel", "Shoot", "Story") gained:

- `description` — free-text explanation of what the content type means.
- `allowLiveLink` (default `true`) — controls whether this content type can ever be marked "live" with a post link. Content types like "Shoot" are now configured with `allowLiveLink: false` since a shoot has no social publishing step.
- **New validation:** content type `label` must now be unique (case-insensitive), in addition to the existing unique `key` constraint — previously only the `key` was checked, so two types could have the same display label.
- New backend endpoint/service support (`findContentTypeByLabel`) and a new **admin-only frontend page, `ContentTypesPage`**, for creating/editing/deactivating content types directly from the UI (previously there was no dedicated UI for this — it was presumably seed/DB-only).

## 5. New Feature: Social Media Tracker Dashboard

An entirely new module, `social-media-tracker` (backend) + `SocialMediaTrackerPage` (frontend), was added:

- **Purpose:** gives a single cross-cutting view of every article/work-order's social content items as a status grid, instead of having to open each work order individually.
- **Dynamic columns:** the tracker's columns are *not* hardcoded (not a fixed Reel/Shoot/Story set) — they are computed as the union of whichever content types are actually in use across the data, ordered by the content type's `sortOrder`.
- **Status computed per cell**, not stored: `pending` (no item exists yet) → `needs_qa` (item created, awaiting decision) → `approved` / `rejected` → `live` (approved + has both `liveAt` and `postLink`, and only if the content type's `allowLiveLink` is true).
- Agency-scoped users only see rows for their own agency; admins/editors see everything.
- New sidebar nav entry "Social Media Tracker", available to all authenticated roles (not admin-only).

## 6. Work Orders Page Rebuilt Around Multi-Select Line Items

The Work Order creation/management UI (`WorkOrdersPage.jsx`) changed significantly:

- Creating a work order is no longer "pick one article + one category." It's now a **multi-article, multi-type selection grid**: you check off one or more eligible articles, and for each checked article, check off one or more item types (content types for Social Media, or "Web Shoot"/"AI Shoot" for Web Shoot), each with its own size/color/price.
- Eligible-article lists are now category-specific: `useEligibleSocialArticles` (gated on Step 6 Live-on-Shopify) vs. the new `useEligibleShootArticles` (gated on Step 1 Sample Received).
- Row-level item management (view/add/edit/approve/reject items, mark live) now dispatches to either the social-items or shoot-items API depending on the work order's category, via shared hooks (`useAddShootItem`, `useUpdateShootItem`, alongside the existing social equivalents).
- Removed the old dropdown row-action menu (`Menu`/`MoreVertIcon`) in favor of inline table actions and dialogs.

## 7. Schema/Lifecycle Decoupling: Work Order Approval No Longer Drives Article Steps

Previously, approving a `web_shoot` or `ai_web_shoot` **work order** directly set the article's Step 2/3 flags. Since those categories are now per-item, that logic moved: **approving an individual shoot item** is what now advances the article's step flags. Work-order-level QA approval for `web_shoot` no longer touches article steps at all — the step progression is driven by item-level QA decisions.

## 8. Eligibility Rules Generalized

`assertStep6ForSocial` was renamed/split into `assertStepsReadyForSocial` + `assertStepsReadyForShoot`, combined via `assertEligibility`, and is now also enforced on **work order updates** (previously only checked on create for social media; now checked on update too, and for both categories).

## 9. Seed Data Overhaul

`backend/prisma/seed.js` was rewritten from a one-user seed into a full demo dataset:

- Creates an admin, an internal editor, two demo agencies ("Creative Pixel Agency", "BrightWave Media") each with a viewer user, 8 demo articles at varying lifecycle steps, 7 content types (including the new `reel`, `shoot`, `story` types — `shoot` explicitly has `allowLiveLink: false`), and ~10 demo work orders exercising both categories across every QA status (pending/approved/rejected) plus a "live" example.
- Seed logic is now idempotent (checks for existing records before creating) so it can be re-run safely, and it now calls through the real service-layer functions (e.g., `createNewWorkOrder`, `addShootItemToWorkOrder`) rather than raw `prisma.*.create` calls, so the same business rules apply to seeded data as to real usage.

## 10. UI Theming Pass

Several pages (Login, Articles, Agencies) and shared components (`DataTable`, `FilterBar`) received a visual refresh — serif/uppercase page headings, rounded (12px) buttons/inputs with a consistent shadow, and responsive header layout on small screens. This is a styling change only, not a functional one.

## 11. Live on Shopify Now Requires Both Shoot Steps Done First

Previously any manual article step (Sample Returned, Production Received, Live on Shopify) could be marked done independently, in any order, with no validation. This meant "Live on Shopify" could be set true even if Web Shoot and AI Shoot had never been received.

- **New validation (`backend/src/modules/articles/articles.service.js`):** setting `step6LiveOnShopify` to `true` now requires `step2WebShootReceived` and `step3AiShootReceived` to already be `true` — rejected with `400 VALIDATION_ERROR` otherwise.
- Sample Returned and Production Received remain independent of shoot status (they can legitimately happen in parallel with photography) — only Live on Shopify is gated.
- Frontend (`ArticleDetailDrawer.jsx`) no longer offers a "Mark Done" button for Live on Shopify while blocked, and shows "Blocked: waiting on Web Shoot & AI Shoot QA approval" instead of the generic pending label.

## 12. Article Detail's "Linked Work Orders" Now Reflects Real Per-Item Status

`WorkOrder.qaStatus` (the work order's own top-level field) is set once at creation and never updated again — QA approval happens on individual `ShootWorkOrderItem`/`SocialWorkOrderItem` records, and a single work order can carry items belonging to several different articles. The article detail view was displaying this stale top-level field, so a work order could show "Pending" even though its item for this specific article was already approved.

- `articles.repository.js`'s `articleSelect` now pulls `shootWorkOrderItems` and `socialWorkOrderItems` (each with their own `qaStatus`, `qaApprovedAt`, and nested `workOrder` info) instead of the `workOrders` relation.
- Frontend derives each work order's real status and completion date from this article's own items within it (`ArticleDetailDrawer.jsx`'s `deriveWorkOrders`), grouped by work order.
- The work orders table now also shows the work order code, assigned date, and completed date (previously just category/agency/QA status).

## 13. Social Media Tracker Page Wasn't Auto-Refreshing After QA Actions

`useUpdateSocialItem`, `useAddSocialItem`, and `useRemoveSocialItem` (`frontend/src/hooks/useWorkOrders.js`) only invalidated the `work-orders` query. The Social Media Tracker page reads from a separate `social-media-tracker` query key, so approving, rejecting, or marking an item live from that page never triggered a refetch — required a manual page reload every time. Fixed by also invalidating `social-media-tracker` on all three mutations.

---

## Summary of New Backend Modules/Files
- `backend/src/modules/shoot-items/` — new module (controller, service, repository, schema)
- `backend/src/modules/social-media-tracker/` — new module (controller, service, repository, routes)

## Summary of New Frontend Pages
- `frontend/src/pages/SocialMediaTrackerPage.jsx`
- `frontend/src/pages/ContentTypesPage.jsx`
- `frontend/src/api/socialMediaTracker.api.js`
- `frontend/src/hooks/useSocialMediaTracker.js`

## Database Migrations Added
- `add_content_types_and_social_items`
- `add_social_item_size_color_price`
- `add_social_item_agency`
- `merge_shoot_categories`
- `add_content_type_description_and_live_link`
