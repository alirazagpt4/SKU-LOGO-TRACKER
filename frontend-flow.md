# SKU Logo Tracker — Frontend Flow (First Principles)

> Yeh file aapke apne frontend ko line-by-line padh kar likhi gayi hai
> (`frontend/src`). Maqsad: ek hi jagah par pura naqsha — browser mein file
> load hone se le kar screen par row render hone tak, har cheez kis se kyun
> judi hui hai.
>
> **Aakhri baar code se milaya gaya: 2026-12-31** — commit `188a387`, HEAD.
>
> Padhne ka tareeqa:
> - Part 1–2 → stack + boot sequence (foundation)
> - Part 3–6 → routing, auth, API layer, React Query (plumbing)
> - Part 7–9 → design system aur page-by-page flows (asal kaam)
> - Part 10–12 → contract map, reference aur imandarana gaps
>
> ✅ Is round ka verification (abhi chala kar, 31 Dec):
> - `npx vite build` → **pass**, 3233 modules, 3.75s,
>   `dist/assets/index-BeY046Sj.js` 797.43 kB (gzip 235.74 kB)
>   (pichle round se ~5 kB barha — nayi classification UI)
> - `npx eslint .` → **9 errors, 1 warning** — pichle round se **ek error barh
>   gaya** hai (`AgenciesPage.jsx:760` ka naya `enabledContentRates`).
>   Poori list Part 12.1 mein.
>
> ⚠️ **Ek imandarana baat:** yeh file commit `188a387` (HEAD) ke code se likhi
> gayi hai. Likhte waqt do files mein **uncommitted** tabdeeliyan bhi aa gayi
> thin, jo yahan shaamil **nahi** hain:
> - `ArticlesPage.jsx` — `CLASSIFICATION_FORM_FIELDS` ki tarteeb
>   (Type ab Subclass se pehle)
> - `ArticleDetailDrawer.jsx` — `CLASSIFICATION_DETAILS` ka naam
>   `ARTICLE_META_ITEMS` ho gaya, "Department" ka label "Dept", step1/step4 ke
>   comment blocks delete ho gaye, aur ek naya `hasMeaningfulSocialData()`
>   helper aaya
>
> Yani Part 8.1 aur 8.2 ke naam/tarteeb ke details un do files par thore purane
> hain. Baaqi sab (logic, flows, bugs) waisa hi hai.
>
> Backend ka isi tarah ka naqsha: `BACKEND-FLOW.md`

---

## Is round mein kya naya hai (31 Dec — TEEN ALAG KAAM, EK HI COMMIT MEIN NAHI)

Pichla version commit `72c42e8` par likha gaya tha. Us ke baad **do** frontend
commits aaye — `2f243c1` aur `188a387` — aur un mein **teen alag** cheezein hain.
Inhein alag-alag samajhna zaroori hai, kyunke teenon ka asar alag hai.

---

### 🟢 Tabdeeli 1 — Article ke 6 naye classification fields (sab se bari)

Backend ne isi waqt `articles` table mein 6 nayi columns daali hain
(BACKEND-FLOW "Is round mein kya naya hai"). Frontend ne unhein teen jagah
dikhaya:

| # | File | Kya hua |
|---|---|---|
| 1 | `ArticlesPage.jsx:48` | `INITIAL_FORM` ab `{ skuCode, articleColor, articleDepartment, articleClass, articleSubclass, articleType }` — pehle `{ skuCode, name }` tha |
| 2 | `ArticlesPage.jsx:57` | naya `CLASSIFICATION_FORM_FIELDS` array (5 entries) — create dialog isi se banta hai |
| 3 | `ArticlesPage.jsx:~660` | create dialog `xs` se `md` ho gaya (760px), ab 2-column grid hai, 6 fields ke saath |
| 4 | `ArticlesPage.jsx:473` | client-side search ab **8 fields** par (pehle 2: `skuCode`, `name`) |
| 5 | `ArticlesPage.jsx:~658` | grid ke pehle column mein SKU ke neeche ab `articleDepartment` hai, `name` nahi |
| 6 | `ArticleDetailDrawer.jsx:24` | naya `CLASSIFICATION_DETAILS` array (6 entries) |
| 7 | `ArticleDetailDrawer.jsx:~527` | naya **"Article Details"** section — 3-column grid, cheh ke cheh fields |
| 8 | `ArticleDetailDrawer.jsx:468` | dialog `md`/920px se `lg`/1080px — naye section ke liye jagah |

**Create form ka payload banane ka tareeqa — "khaali bhejo hi mat":**
```js
const payload = { skuCode: form.skuCode.trim() };

for (const { key } of CLASSIFICATION_FORM_FIELDS) {
    const trimmed = form[key].trim();
    if (trimmed) {
        payload[key] = trimmed;     // khaali field payload mein aati HI nahi
    }
}
```

Yeh backend ke `optionalClassificationFieldSchema` se **theek match** karta hai:
khaali box bhejna hi nahi padta, kyunke backend create par `undefined` ko bhi
`null` bana deta hai (`?? null`). Dono taraf ka contract ek doosre se mila hua
hai — is round ki sab se saaf cheez yahi hai.

**⚠️ Do choti na-barabariyan:**

| Cheez | ArticlesPage (create form) | ArticleDetailDrawer (display) | Backend |
|---|---|---|---|
| `articleCode` | ❌ form mein nahi | ✅ dikhata hai | ✅ accept karta hai |
| `name` | ❌ form se **nikaal diya gaya** | header mein dikhta hai | ✅ accept karta hai |
| `vendor` | ❌ kahin nahi | ❌ kahin nahi | ✅ accept karta hai + filter bhi |

Matlab: `articleCode`, `name` aur `vendor` — teenon **sirf API se** set kiye
ja sakte hain. UI mein inko bharne ka koi raasta nahi, magar Drawer
`articleCode` ko dikhata hai (hamesha `—`, jab tak API se na bhara jaaye).

Aur `name` ka hatna ek chhota regression hai: grid ka pehla column pehle
`row.name || 'No article category'` dikhata tha, ab `row.articleDepartment || '—'`.
Jo purane articles mein `name` bhara hua hai, woh ab grid par **nazar nahi aata**
(sirf Drawer ke header mein).

---

### 🟡 Tabdeeli 2 — Work order par agency ka "rate card gate" sakht ho gaya

`WorkOrdersPage.jsx` mein ek naya function aaya:

```js
function isAgencyEligibleForCategory(agency, category) {
    if (!agency || agency.active === false || agency.isActive === false) return false;
    if (category === 'web_shoot') {
        return (agency.shootRates || []).some(
            (r) => normalizeShootTypeKey(r?.shootType) === SHOOT_TYPE_KEY &&
                   r?.enabled !== false &&
                   r?.price != null &&
                   Number.isFinite(Number(r.price)),
        );
    }
    return (agency.contentRates || []).some(
        (r) => r?.enabled !== false && r?.price != null &&
               Number.isFinite(Number(r.price)) &&
               r?.contentType?.active !== false && Boolean(r?.contentTypeId),
    );
}
```

**Pehle:** agency ka active hona kaafi tha. Rate card khaali bhi ho to work
order ban jaata tha, aur price `null` ya manual chali jaati thi.

**Ab:** agency tab tak is category ke liye nahi chun'i ja sakti jab tak uske
rate card par kam az kam **ek enabled + priced** entry na ho.

Yeh gate **chaar** jagah laga hai:

| Jagah | Kya hota hai |
|---|---|
| `eligibleAgenciesForCategory` memo | dropdown se na-eligible agencies hat jaati hain |
| `handleCreateSubmit` (pehli shart) | `"Is agency ke liye yeh work order category active/priced nahi hai."` |
| `hasAgencyRatesForCategory` | "Add Articles" button aur Submit dono `disabled` |
| nayi inline `<Alert>` | agency chunne par saaf message, agar rate card khaali hai |

Aur isi ke saath teen chhoti sakhtiyan:

```diff
  // flatRows mein
- const isRateEnabled = enabledTypeKeySet.size === 0 || enabledTypeKeySet.has(kStr);
+ const isRateEnabled = Boolean(selectedAgency) && enabledTypeKeySet.has(kStr);

  // draftSummary mein — ab rate ke bagair line ginti hi nahi
- const unitPrice = rateEntry?.price != null ? Number(rateEntry.price) : Number(tRow.price);
+ if (rateEntry?.enabled === false || rateEntry?.price == null) continue;
+ const unitPrice = Number(rateEntry.price);

  // table cell mein — manual price ka aakhri raasta bhi band
- const unitPrice = r.unitPrice ?? (Number(tRow.price) || 0);
+ const unitPrice = r.unitPrice ?? 0;
```

> **Yeh kyun ahem hai:** BACKEND-FLOW Part 14.6 ka masla yaad hai? Backend ke
> item endpoints `strictRates` qubool hi nahi karte, is liye server par
> `RATE_DISABLED` kabhi fire nahi hota. Is round ne woh gate **client par** laga
> diya hai. Yani ab rate-card ka asool enforce **ho raha hai** — magar sirf UI
> mein. Seedha API call (Postman, script, koi doosra client) ab bhi bina rate ke
> item bana sakta hai. **Rule client par hai, server par nahi — yeh theek nahi,
> bas kaam kar raha hai.**

Ek aur chhoti cheez: naya `normalizeShootTypeKey()` purane `'web_shoot'` ko
`'web_and_ai_shoot'` mein badal deta hai, taake purane rate card rows (jin mein
merge se pehle wali value hai) ab bhi chal jaayein. Backend ke
`SHOOT_TYPE_ALIAS_MAP` ka yeh client-side joda hai.

---

### ⚪ Tabdeeli 3 — Cosmetic: summary tables aur agency dialog header

1. **`WorkOrdersPage` ke do summary blocks `<Stack>` se `<Table>` ban gaye**
   (create page ka draft summary, aur detail page ka
   Rejected / Approval / WO Total). `tableLayout: 'fixed'` +
   `fontVariantNumeric: 'tabular-nums'` — ab numbers column mein seedhe line
   mein aate hain. Sirf shakal badli, hisaab wahi hai.

2. **`AgenciesPage` ke detail dialog ka header** ab ek scrollable strip hai:
   naam + POC + mobile + saare enabled rate chips, sab ek line mein. Pehle yeh
   dialog ke **body** mein "Contact person & Rates" section tha.

> ⚠️ **Isi ne ek naya ESLint error paida kiya.** Rate chips `activeRateChips`
> (naya local array) se bante hain, magar purana `enabledContentRates` variable
> ab bhi line 760 par mojood hai aur kahin use nahi hota →
> `'enabledContentRates' is assigned a value but never used`. Is round se
> frontend 8 errors se **9 errors** par aa gaya hai (Part 12.1).

---

## Pichla round (29 Dec raat — DO STEP COLUMNS HAT GAYE)

Pichla version commit `22702ba` par likha gaya tha. Us ke baad commit `7d8a186`
ne do frontend files badli — `ArticlesPage.jsx` aur `ArticleDetailDrawer.jsx` —
aur un ka maqsad ek hi tha:

> 🔴 **"Sample Received" (Step 1) aur "Sample Returned" (Step 4) UI se hata
> diye gaye hain.** Code delete nahi hua, **comment** kar diya gaya hai. Backend
> ne theek isi waqt Step-1 ka gate bhi hata diya (BACKEND-FLOW "Is round mein
> kya naya hai") — yani yeh ek hi product faisla hai jo dono taraf laga.

### Kya kya badla (exact)

| # | File | Kya tha | Ab kya hai |
|---|---|---|---|
| 1 | `ArticlesPage.jsx:52` | `MANUAL_STEP_KEYS` mein 4 keys | 2 keys — sirf `step5ProductionReceived`, `step6LiveOnShopify` |
| 2 | `ArticlesPage.jsx:82` | `ARTICLE_STEPS` mein **5** entries | **3** entries — Web & AI Shoot, Production Received, Live on Shopify |
| 3 | `ArticlesPage.jsx:573+` | grid **11 columns** | grid **9 columns**, bachi hui columns ki width barhai gayi |
| 4 | `ArticleDetailDrawer.jsx:24` | `STEPS_SUMMARY` mein **5** cards | **3** cards |
| 5 | `ArticlesPage.jsx:607` | `HJHJ` wala debug `console.log` | ✅ **nikaal diya gaya** |
| 6 | `ArticlesPage.jsx:235+` | `findSocialCell` ke do Roman-Urdu comments | hata diye (logic bilkul wahi hai) |

Naya workflow jo ab screen par nazar aata hai:

```
PEHLE (5 step columns):
  Sample Received → Web & AI Shoot → Sample Returned
    → Production Received → Live on Shopify

AB (3 step columns):
  Web & AI Shoot → Production Received → Live on Shopify
```

### ⚠️ Do cheezein jo is tabdeeli ne tori hain

**1. `NeedsAction` badge ab kabhi nahi chhupta.**
```js
if (article?.overallStatus === 'done' || !hasNextManualStep(article)) return null;
```
Backend ka `deriveOverallStatus` abhi bhi **cheh** steps ginta hai, magar UI se
ab sirf **chaar** bhare ja sakte hain (step 2/3 shoot QA se, step 5/6 manual).
Yani `overallStatus` **kabhi `'done'` nahi hoga** — woh hamesha `'pending'`
rahega. Doosri shart (`!hasNextManualStep`) tab poori hoti hai jab step 5 aur 6
dono tick hon, to badge tab chhup jaata hai — par pehli shart ab murda hai.
Poori tafseel BACKEND-FLOW Part 14.8 mein.

**2. Grid ki widths ab 104% jama hoti hain.**
```
Article Name 20.5  +  (13 + 13.5 + 13)  +  (9.5 + 9.5 + 9.5 + 10)  +  View 5.5
= 104.0%
```
`tableLayout: 'fixed'` hai, is liye browser inhein proportionally nicha kar deta
hai — layout toota nahi, bas asal nisbat (jo likhi gayi thi) woh nahi milti.
Chhoti cheez hai, par in numbers ka 100 par aana behtar hai.

> ✅ Ek achhi baat: `totalCols = 1 + ARTICLE_STEPS.length +
> SOCIAL_DELIVERABLE_COLS.length + 1` **derived** hai, hard-coded nahi — is liye
> "no rows" wali `colSpan` khud theek ho gayi. Agar yeh `11` likha hota to ab
> toot chuka hota.

---

## Pichle round ki tabdeeliyan (ab bhi mojooda haalat)

Commit `22702ba` ne teen files badli thin — `ArticlesPage.jsx`,
`ArticleDetailDrawer.jsx`, `WorkOrdersPage.jsx`. Teenon ka ek hi maqsad tha:
**`cancelled` status ko sahi dikhana.** Jo kuch badla:

1. **`findSocialCell` ab "assigned" ka faisla zyada sakhti se karta hai**
   (`isAssignedCell`) — sirf `updatedAt` hone se cell ab "active" nahi banta.
   Aur `rejected` ke liye alag branch aa gayi hai (pehle woh "In Progress"
   dikhta tha). Part 8.1 mein naya code hai.

2. **`normalizeWorkOrderItems` (Drawer) ab 4 status deta hai, 2 nahi** —
   Rejected / Cancelled / Completed / In Progress. `buildStatusLabel()` helper
   hata diya gaya, uski jagah `allCancelled` + `allResolved` + `hasApproved`
   flags aa gaye. Part 8.2 mein naya code hai.

3. **`normalizeSocialDeliverables` ab `cancelled` ka label bhi deta hai.**

Jo cheez **nahi** badli: `SocialMediaTrackerPage` ka `STATUS_META` — wahan abhi
bhi `cancelled` ki entry nahi hai, to tracker grid par cancelled cell **"Pending"**
dikhta hai (Part 8.4, bug #2). Yani `cancelled` ka kaam ArticlesPage aur Drawer
par poora ho gaya, Tracker par baaki hai.

**Us round ka finding, jo ab bhi mojood hai:**

> ⚠️ Frontend item requests par `strictRates: true` bhejta hai, par **backend
> usey qubool hi nahi karta** — `social-items.schema.js` / `shoot-items.schema.js`
> mein woh field hai hi nahi, aur Zod anjaan keys strip kar deta hai. Yani
> "1 + N" create flow mein rate-card ka sakht check **kabhi nahi** lagta
> (BACKEND-FLOW Part 14.6). Part 8.3e aur Part 10.2 mein tafseel.

---

## Part 0 — Ek line mein: yeh frontend karta kya hai?

Ek **single-page React app** jo 6 screens par poora SKU → shoot → social →
paisa ka kaam chalata hai. Server-side rendering nahi, build hone ke baad ek
`index.html` + ek JS bundle. Wohi bundle **backend khud serve karta hai**
(`backend/src/app.js` → `express.static(frontend/dist)`), yani production mein
ek hi process dono cheezein deta hai.

Char bare kaam:

| Screen | Kaam |
|---|---|
| **Articles Media Tracker** (`/articles`) | Har SKU ke 6 step + 4 social deliverable ek grid mein |
| **Work Orders** (`/work-orders`) | WO banao, items add karo, QA approve/reject/cancel karo |
| **Social Media Tracker** (`/social-media-tracker`) | Content-type grid: kaun si post live hui, kab |
| **Agencies** (`/agencies`) | Agency + rate card (shoot rates, content rates) |
| **Master Data** (`/master-data`) | Content Types + Users (tabs mein) |

---

# PART 1 — STACK AUR LAYERS

## 1.1 — Kya kya laga hai

```
React 19.3            — UI
Vite 8.4              — dev server (port 5180) + production build
React Router 7.18     — client-side routing
@tanstack/react-query 5.108  — server state (fetch, cache, invalidate)
MUI 9.6 (@mui/material + icons)  — component library
@emotion/react + styled          — MUI ka styling engine
lucide-react          — sirf ek icon (Sidebar ka Database)
```

**Jo NAHI hai (aur yeh jaan-boojh kar hai):**
- Koi client-state library nahi (Redux/Zustand) — server state React Query ke
  paas, UI state `useState` ke paas. Bas.
- `axios` nahi — seedha `fetch`.
- TypeScript nahi — plain `.jsx`.
- Koi test runner nahi — frontend par ek bhi test nahi hai.
- Form library nahi (react-hook-form/formik) — saare forms controlled
  `useState` se.

## 1.2 — Layers (har file ka ek hi kaam)

```
                    browser
                       │
                       ▼
┌────────────────────────────────────────────────────────────┐
│ main.jsx          createRoot + StrictMode                   │
│ App.jsx           Providers + Routes ka naqsha              │
└────────────────────────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────┐
│ context/AuthContext.jsx   token + actor (localStorage)      │
│ components/ProtectedRoute.jsx   login na ho to /login       │
└────────────────────────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────┐
│ layout/SpaLayout.jsx   Navbar + Sidebar + <Outlet/> + Footer│
└────────────────────────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────┐
│ pages/*.jsx       screen-level logic + UI                   │
│ components/*.jsx  shared UI (DataTable, FilterBar, Drawer)   │
└────────────────────────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────┐
│ hooks/use*.js     React Query wrappers (query + mutation)   │
└────────────────────────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────┐
│ api/*.api.js      endpoint → function mapping               │
│ api/client.js     fetch + token + error normalize            │
└────────────────────────────────────────────────────────────┘
                       │
                       ▼
                   Backend API
```

### Dependency ki seedhi line

```
page → hook → api → client → fetch
```

**Asool:** page kabhi seedha `fetch` nahi karta.

> ⚠️ Do jagah yeh line tooti hui hai (aur yeh hi do exceptions hain):
> - `AgenciesPage.jsx` seedha `apiClient.get('/content-types', { active: true })`
>   bulata hai (`useContentTypes` hook mojood hone ke bawajood).
> - `ArticleDetailDrawer.jsx` apna `useQuery` + `useMutation` khud likhta hai
>   (`useArticleDetail` hook mojood hone ke bawajood) — aur `useArticleDetail.js`
>   is waqt **kahin import hi nahi hota** (dead file).

## 1.3 — Files ka naqsha aur size

```
src/
├── main.jsx                      10   entry point
├── App.jsx                       59   providers + routes
├── index.css                    111   global reset/base
├── App.css                      184   (purana Vite template, use nahi hota)
│
├── api/
│   ├── client.js                 68   ★ fetch wrapper
│   ├── auth.api.js                7
│   ├── articles.api.js            8
│   ├── agencies.api.js           10
│   ├── users.api.js               7
│   ├── workOrders.api.js         33   ★ sab se bara (WO + items + content types)
│   └── socialMediaTracker.api.js  6
│
├── context/
│   └── AuthContext.jsx           76   ★ token + actor + apiClient wiring
│
├── hooks/
│   ├── useWorkOrders.js         298   ★ 14 hooks ek file mein
│   ├── useAgencies.js            49
│   ├── useArticles.js            43
│   ├── useUsers.js               43
│   ├── useArticleDetail.js       45   ⚠️ DEAD — kahin import nahi hota
│   └── useSocialMediaTracker.js  15
│
├── layout/
│   ├── SpaLayout.jsx             25   shell
│   ├── Navbar.jsx               202   title + account menu
│   ├── Sidebar.jsx              158   4 nav items (collapsible rail)
│   └── Footer.jsx                26
│
├── components/
│   ├── ArticleDetailDrawer.jsx  862   ★ article ka poora detail modal
│   ├── DataTable.jsx            138   ⚠️ DEAD — kisi page mein import nahi
│   ├── FilterBar.jsx            102   ⚠️ DEAD — kisi page mein import nahi
│   ├── PageHeaderBanner.jsx      37   har page ka heading
│   ├── PageLoader.jsx            32   ⚠️ sirf DataTable use karta hai (jo khud dead hai)
│   ├── ProtectedRoute.jsx         6
│   └── StatusToggle.jsx          72   active/inactive pill switch (3 pages)
│
├── pages/
│   ├── WorkOrdersPage.jsx      2261   ★★ sab se bara (3 screens ek file mein)
│   ├── AgenciesPage.jsx        1425   ★ list + form + detail modal
│   ├── SocialMediaTrackerPage.jsx 951  ★ grid + detail modal
│   ├── UsersPage.jsx            763
│   ├── ArticlesPage.jsx         837   ★ main grid
│   ├── ContentTypesPage.jsx     520
│   ├── LoginPage.jsx            193
│   └── MasterDataPage.jsx        90   tabs wrapper
│
├── theme/
│   └── theme.js                 221   ★ design tokens + MUI theme
│
└── utils/
    └── mergeArticleSocial.js     53   articles + tracker rows jorna
```

**Total: 10,130 lines** (31 Dec; pichle round 9,329 thin — +801).
Teen files (WorkOrders, Agencies, SocialMediaTracker) mein **45%** code hai.

### ⚠️ Dead code ka poora hisaab (31 Dec par verify kiya gaya)

Har file ke naam par poore `src/` mein `grep` chala kar:

| File / export | Status | Kyun |
|---|---|---|
| `components/DataTable.jsx` (138) | 🔴 dead | kisi page mein import nahi. Har page apni `<Table>` khud likhta hai. |
| `components/FilterBar.jsx` (102) | 🔴 dead | kisi page mein import nahi |
| `components/PageLoader.jsx` (32) | 🟡 transitively dead | sirf `DataTable` use karta hai, jo khud dead hai |
| `hooks/useArticleDetail.js` (45) | 🔴 dead | `ArticleDetailDrawer` ne isi ka logic **apne andar copy** kar liya (`useQuery` + `workOrdersQuery`) |
| `hooks/useArticles.js` → `useUpdateArticleStep` | 🔴 dead | Drawer apni `useMutation` khud banata hai |
| `api/auth.api.js` → `me()` | 🔴 dead | backend par `GET /auth/me` hai hi nahi |
| `api/articles.api.js` → `getById`, `update` | ✅ zinda | magar sirf `ArticleDetailDrawer` ke andar se |
| `App.css` (184) | 🔴 dead | purana Vite template, kahin import nahi |
| `assets/react.svg`, `assets/vite.svg` | 🔴 dead | template ke bache hue |

**Kul ~500+ lines dead code** (App.css milaa kar ~690). Yeh bundle mein nahi
jaata (Vite tree-shake kar deta hai), magar padhne wale ko **gumraah** karta hai:
naya banda `DataTable.jsx` dekh kar samjhega ke tables isi se bante hain,
jab ke sach iska ulta hai.

---

# PART 2 — BOOT SEQUENCE: file load se screen tak

```
index.html
  ├─ <link> Google Fonts (Cormorant Garamond + Poppins)
  ├─ <title>LOGO — SKU Tracker</title>
  ├─ <div id="root"></div>
  └─ <script type="module" src="/src/main.jsx">
        │
        ▼
main.jsx
  createRoot(document.getElementById('root')).render(
    <StrictMode><App /></StrictMode>
  )
        │
        ▼
App.jsx — providers ka order (bahar se andar)
  <QueryClientProvider client={queryClient}>     ← 1. server state
    <ThemeProvider theme={theme}>                ← 2. design tokens
      <CssBaseline />                            ← 3. CSS reset
        <AuthProvider>                           ← 4. token + actor
          <BrowserRouter>                        ← 5. routing
            <Routes>...</Routes>
```

### Order kyun yeh hai?

| Provider | Kyun is jagah |
|---|---|
| `QueryClientProvider` | Sab se bahar — har hook ko chahiye |
| `ThemeProvider` | `CssBaseline` se pehle (woh theme padhta hai) |
| `CssBaseline` | Theme ke andar, routes se pehle |
| `AuthProvider` | Router se **bahar** — taake login/logout par router dobara mount na ho |
| `BrowserRouter` | Sab se andar — sirf routes ko chahiye |

**`AuthProvider` ko router se bahar rakhna ahem hai.** Agar woh andar hota, to
logout par poora tree unmount hota aur React Query ka cache bhi reh jaata.
Bahar hone se sirf route badalta hai.

### QueryClient ki settings

```js
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,                   // ek dafa dobara koshish, phir haar maan lo
      refetchOnWindowFocus: false, // tab switch par dobara fetch nahi
    },
  },
});
```

**`refetchOnWindowFocus: false` kyun?** Yeh ek **data-entry app** hai, dashboard
nahi. Banda form bhar raha hota hai, tab switch karta hai, wapis aata hai — us
waqt background refetch se form ke neeche se data badal jaana bura experience hai.
Invalidation explicitly mutation ke baad hoti hai (Part 6.3).

**`retry: 1` kyun?** Default 3 hai. 401 ya 400 par 3 dafa try karna bekaar hai —
woh theek nahi hoga. Ek retry sirf network blip ke liye.

### Pehla render (jab banda pehle se logged in hai)

```
AuthProvider mount
  ├─ useState(() => localStorage.getItem('sku_tracker_token'))   ← lazy init
  ├─ useState(() => readStoredJson('sku_tracker_actor'))
  └─ isAuthenticated = Boolean(token && actor)  → true
        │
        ▼
useEffect: configureApiClient({ tokenGetter, unauthorizedHandler })
        ↑ ab api/client.js ke paas live token hai
        │
        ▼
Router: "/" → <Navigate to="/articles" replace />
        │
        ▼
ProtectedRoute → isAuthenticated → <Outlet/>
        │
        ▼
SpaLayout → Navbar + Sidebar + ArticlesPage + Footer
        │
        ▼
ArticlesPage mount → useArticles() + useSocialMediaTracker()
        │
        ▼
2 parallel fetch → GET /articles  aur  GET /social-media-tracker
```

**`useState(() => ...)` ka lazy form kyun?** `localStorage.getItem` har render
par nahi chalna chahiye. Lazy initializer sirf pehle mount par chalta hai.

---

# PART 3 — ROUTING AUR GUARDS

## 3.1 — Poora route naqsha

```jsx
<Routes>
  <Route path="/login" element={<PublicOnlyLogin />} />

  <Route element={<ProtectedRoute />}>            ← guard layer
    <Route element={<SpaLayout />}>               ← shell layer
      <Route path="/"                     element={<Navigate to="/articles" replace />} />
      <Route path="/articles"             element={<ArticlesPage />} />
      <Route path="/social-media-tracker" element={<SocialMediaTrackerPage />} />
      <Route path="/work-orders"          element={<WorkOrdersPage />} />
      <Route path="/agencies"             element={<AgenciesPage />} />
      <Route path="/master-data"          element={<MasterDataPage />} />
      <Route path="/content-types"        element={<Navigate to="/master-data?tab=content-types" replace />} />
      <Route path="/users"                element={<Navigate to="/master-data?tab=users" replace />} />
    </Route>
  </Route>

  <Route path="*" element={<Navigate to="/articles" replace />} />
</Routes>
```

**Do layout routes (bina `path` ke) kyun?**
- `<Route element={<ProtectedRoute />}>` — guard, bina URL ke
- `<Route element={<SpaLayout />}>` — shell, bina URL ke

Yani: har protected page **pehle** guard se guzarta hai, **phir** shell ke
andar render hota hai. Guard ko shell ke bahar rakhna ahem hai — warna logged-out
banda ek lamha ke liye Navbar/Sidebar dekh leta.

**`/content-types` aur `/users` redirect kyun hain?**
Pehle yeh alag pages the. Ab dono `MasterDataPage` ke tabs hain. Purane
bookmarks/links todne ke bajaye `replace` redirect laga diya gaya.

**`path="*"` → `/articles` (404 nahi).**
Yeh ek internal tool hai — "page not found" dikhane ka koi faida nahi, seedha
home par bhej do.

## 3.2 — Do guards

### Guard A — `ProtectedRoute` (andar aane ke liye)
```jsx
export default function ProtectedRoute() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />;
}
```
6 lines. Bas.

### Guard B — `PublicOnlyLogin` (bahar jaane ke liye)
```jsx
function PublicOnlyLogin() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/articles" replace /> : <LoginPage />;
}
```
Logged-in banda `/login` par jaye to wapis `/articles`. Ulta guard.

### Guard C — role gate (page ke andar, inline)

Yeh koi component nahi, har page apne andar likhta hai:

```jsx
// ContentTypesPage.jsx aur UsersPage.jsx — dono mein bilkul yahi
if (!isAdmin) {
  return <Alert severity="warning">... is only available to admins.</Alert>;
}
```

```jsx
// MasterDataPage.jsx — tab hi nahi dikhata
{isAdmin && <Tab value="users" label="Users" ... />}

// aur URL se bhi nahi khul sakta:
const activeTab = useMemo(() => {
  const raw = searchParams.get('tab');
  if (raw === 'users' && isAdmin) return 'users';
  return 'content-types';          // ← non-admin hamesha content-types
}, [searchParams, isAdmin]);
```

**Ahem baat:** yeh guards sirf **UI** hain. Asal security backend par hai
(`authorize('admin')`). Agar koi inhein bypass bhi kar le, to API 403 dega.
Frontend guard ka maqsad sirf **confusing UI na dikhana** hai.

> ⚠️ `Sidebar.jsx` mein `item.adminOnly` ka filter likha hua hai
> (`NAV_ITEMS.filter(item => !item.adminOnly || isAdmin)`), lekin kisi bhi
> nav item par `adminOnly: true` set nahi hai. Yani yeh filter abhi kuch
> nahi karta — har role ko chaaron links dikhte hain (Agencies bhi, jo
> non-admin ke liye read-only hai).

## 3.3 — Sidebar ke 4 links

```js
const NAV_ITEMS = [
  { label: 'Social Media Tracker', path: '/articles',    icon: <ShareIcon /> },
  { label: 'Work Orders',          path: '/work-orders', icon: <AssignmentIcon /> },
  { label: 'Agencies',             path: '/agencies',    icon: <BusinessIcon /> },
  { label: 'Master Data',          path: '/master-data', icon: <Database /> },
];
```

> ⚠️ Pehle item ka label **"Social Media Tracker"** hai par path `/articles` hai.
> Aur asal `/social-media-tracker` route **kisi bhi nav item mein nahi hai** —
> woh sirf URL type kar ke ya code se hi khulta hai. Yeh ya to naming ki ghalti
> hai ya woh page jaan-boojh kar chhupa diya gaya hai. (31 Dec par bhi waisa hi;
> Part 12.2 bug #22.)
>
> 🟡 **Ek aur baat jo isi se judi hai:** `ArticlesPage` ka `PageHeaderBanner`
> title **"Articles Media Tracker"** hai, jab ke sidebar us par
> **"Social Media Tracker"** likhta hai, aur asli
> `SocialMediaTrackerPage` ka title bhi **"Social Media Tracker"** hai.
> Teen naam, do page, ek confusion. Aur chunke `ArticlesPage` hi landing page
> hai (`/` → `/articles`), zyada tar log asli tracker page kabhi dekhte hi
> nahi.

**Sidebar ka rail/drawer behaviour:**
```js
const DRAWER_WIDTH = 240;   // khula
const RAIL_WIDTH = 72;      // band (sirf icons)
const width = open ? DRAWER_WIDTH : RAIL_WIDTH;
```
- Desktop → `variant="permanent"`, width animate hoti hai, band hone par
  Tooltip se label dikhta hai
- Mobile (`breakpoints.down('md')`) → `variant="temporary"` overlay,
  link click par khud band

State `SpaLayout` mein hai (`useState(true)`), aur Navbar ka hamburger usey
toggle karta hai.

---

# PART 4 — AUTH: login se token tak, aur token se logout tak

## 4.1 — `AuthContext` ka pura kaam

```js
const TOKEN_KEY = 'sku_tracker_token';
const ACTOR_KEY = 'sku_tracker_actor';
```

Do cheezein rakhta hai:
- **`token`** — JWT string
- **`actor`** — poora user object `{ id, username, email, name, role, agencyId }`

Dono `localStorage` mein, dono `useState` mein (lazy init se padhe gaye).

### Jo kuch bhi deta hai

```js
{
  token,                                      // raw JWT
  actor,                                      // user object
  isAuthenticated: Boolean(token && actor),   // ← DONO lazmi
  isAdmin: actor?.role === 'admin',
  isAgencyScoped: !isAdmin && Boolean(actor?.agencyId),
  agencyId: actor?.agencyId ?? null,
  setSession,                                 // login ke liye
  logout,                                     // logout ke liye
}
```

**`isAgencyScoped` backend ke `isAgencyScopedUser()` ka bilkul mirror hai:**
```js
// frontend
const isAgencyScoped = !isAdmin && Boolean(actor?.agencyId);
// backend (work-orders.service.js)
return actor?.role !== 'admin' && Boolean(actor?.agencyId);
```
Ek hi rule, do jagah likha hua. Frontend isey UI ke liye use karta hai
(agency dropdown chhupane ke liye), backend security ke liye.

### `setSession` — ek hi function dono kaam karta hai

```js
const setSession = useCallback(({ token: nextToken, actor: nextActor }) => {
  setToken(nextToken);
  setActor(nextActor);
  if (nextToken) localStorage.setItem(TOKEN_KEY, nextToken);
  else localStorage.removeItem(TOKEN_KEY);
  if (nextActor) localStorage.setItem(ACTOR_KEY, JSON.stringify(nextActor));
  else localStorage.removeItem(ACTOR_KEY);
}, []);
```
State aur storage **hamesha ek saath** — kabhi alag nahi ho sakte.

### `readStoredJson` — defensive parsing

```js
function readStoredJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
```
Agar `localStorage` mein koi aur app ne kachra daal diya ho, to app crash na ho —
bas `null` ho jaye (yani logged out). Chhoti si cheez, par app ko bachaati hai.

## 4.2 — `apiClient` ki wiring (yeh sab se chalak hissa hai)

`api/client.js` ek React file nahi — woh hooks use nahi kar sakti. To use token
kaise milta hai?

```js
// api/client.js
let getAccessToken = () => localStorage.getItem('sku_tracker_token');   // fallback
let onUnauthorized = null;

export function configureApiClient({ tokenGetter, unauthorizedHandler }) {
  if (tokenGetter) getAccessToken = tokenGetter;
  if (unauthorizedHandler) onUnauthorized = unauthorizedHandler;
}
```

```js
// context/AuthContext.jsx
useEffect(() => {
  configureApiClient({
    tokenGetter: () => token,          // ← React state se, storage se nahi
    unauthorizedHandler: logout,
  });
}, [token, logout]);
```

**Yeh pattern kyun?**
1. `client.js` ko React se jorne ki zaroorat nahi — woh plain module reh gaya
2. Token **state** se aata hai, `localStorage` se nahi → instant update
3. Default fallback phir bhi `localStorage` padhta hai, yani agar `configureApiClient`
   kisi wajah se na chale to app phir bhi kaam karega

**Dhyan:** `tokenGetter` ek **closure** hai jo har `token` change par naya banta
hai. Isi liye `useEffect` ki dependency mein `token` hai — warna purana closure
purana token deta rehta.

## 4.3 — Login ka pura flow

```
LoginPage: username + password
    │
1  handleSubmit
     e.preventDefault()
     if (loading) return                 ← double submit rok
     setErrorMsg(''); setLoading(true)
    │
2  authApi.login({ username: username.trim().toLowerCase(), password })
     ↑ frontend bhi normalize karta hai (backend bhi karta hai — double safety)
    │
3  POST /api/v1/auth/login
    │
4  extractSession(res)
     token = res.token || res.accessToken || res.data.token
     actor = res.user  || res.actor       || res.data.user
     ↑ teen shakalein qubool (backend `accessToken` + `user` bhejta hai)
     dono na mile → throw 'Invalid login response structure.'
    │
5  setSession({ token, actor })
     → state + localStorage
     → useEffect chala → configureApiClient naya token ke saath
    │
6  navigate('/articles', { replace: true })
     ↑ replace: back button login par wapis na le jaye
```

### Error messages ka farq (achhi UX)

```js
function getLoginErrorMessage(err) {
  if (err?.statusCode) return err.message || 'Login failed.';        // server ne jawab diya
  if (navigator.onLine === false)
    return "You're offline. Check your internet connection and try again.";
  return "Couldn't reach the server. Check your connection and try again.";
}
```

Teen alag halaat, teen alag paighaam:
- **Server ne 401 diya** → "Invalid username or password" (backend ka message)
- **Internet nahi hai** → "You're offline"
- **Server down hai** → "Couldn't reach the server"

Yeh farq isi liye mumkin hai kyunke `client.js` network error par
`error.statusCode` set **nahi** karta (woh `fetch` ka apna throw hota hai).

**`setLoading(false)` sirf catch mein hai, success par nahi** — kyunke success
par `navigate` ho jaata hai aur component unmount. Agar wahan bhi `setLoading`
hota to React "setState on unmounted component" wali warning deta.

## 4.4 — Logout ke do raaste

**Raasta A — banda khud logout kare** (`Navbar.jsx` account menu):
```js
const handleLogout = async () => {
  handleCloseMenu();
  await logout?.();
};
```
`logout()` state + storage saaf karta hai → `isAuthenticated` `false` →
`ProtectedRoute` `/login` par bhej deta hai. **Koi API call nahi** — JWT
stateless hai, server par kuch mitana nahi.

**Raasta B — token expire ho jaye** (automatic):
```js
// api/client.js — HAR request par
if (response.status === 401) {
  onUnauthorized?.();      // ← yeh AuthContext ka logout hai
}
```

Yani: 12 ghante baad token expire hua → agla koi bhi API call 401 dega →
`onUnauthorized()` chalega → app khud logout ho kar `/login` par aa jaayega.
Banda ko "session expired" ka page nahi dikhta, bas login form aa jaata hai.

> ⚠️ Chhota masla: 401 par `onUnauthorized()` chalne ke **baad bhi** `client.js`
> error throw karta hai. Yani logout aur error dono hote hain. React Query ka
> `onError` chalta hai, aur page ek lamha ke liye error dikha sakta hai phir
> redirect ho jaata hai. Bura nahi, par bilkul saaf bhi nahi.

---

# PART 5 — API LAYER

## 5.1 — `client.js` ka pura kaam (68 lines, sab se ahem file)

```js
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
```
Build time par Vite isey literal string se replace kar deta hai.
`frontend/.env`:
```
VITE_API_BASE_URL=http://217.216.77.66:5000/api/v1
```

> ⚠️ Yeh ek **hard-coded IP** hai, aur `.env` git mein committed hai. Yani
> `npm run build` hamesha usi server ko hit karega. Local dev ke liye isey
> badalna parta hai (aur phir galti se commit ho jaata hai). Behtar yeh hota:
> `.env` mein `/api/v1` (relative) — kyunke backend hi frontend serve karta hai,
> to same-origin call chalti. (Part 12.3)

### `apiRequest` — 5 qadam

```js
export async function apiRequest(endpoint, options = {}) {
  // 1. Config check
  if (!API_BASE_URL) throw new Error('VITE_API_BASE_URL is not configured.');

  // 2. Headers + token
  const token = getAccessToken?.();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  // 3. Fetch
  const response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });

  // 4. 401 → global logout
  if (response.status === 401) onUnauthorized?.();

  // 5. Parse + error normalize
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    const message = payload?.error?.message ?? payload?.message
                 ?? `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.statusCode = response.status;
    error.code = payload?.error?.code ?? payload?.code ?? 'API_ERROR';
    error.payload = payload;
    throw error;
  }
  return payload;
}
```

**Error normalize ka faida:** poore app mein kahin bhi `err.message` likho,
woh backend ka asal message dega. Aur `err.code` par switch ho sakta hai
(`ITEM_LOCKED`, `RATE_DISABLED`). Backend ka response format
(`{ error: { code, message } }`) yahan ek baar handle ho jaata hai, har page par nahi.

> ⚠️ `error.payload` set hota hai par `payload.error.details` (jo backend
> field-wise validation bhejta hai) **kahin use nahi hota**. Yani field-level
> error dikhane ka raasta mojood hai par istemaal nahi hua.

### `apiClient` — 4 methods

```js
export const apiClient = {
  get: (endpoint, params) => {
    const query = params
      ? '?' + new URLSearchParams(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
        ).toString()
      : '';
    return apiRequest(`${endpoint}${query}`, { method: 'GET' });
  },
  post:   (endpoint, body) => apiRequest(endpoint, { method: 'POST',   body: JSON.stringify(body) }),
  patch:  (endpoint, body) => apiRequest(endpoint, { method: 'PATCH',  body: JSON.stringify(body) }),
  delete: (endpoint)       => apiRequest(endpoint, { method: 'DELETE' }),
};
```

**`get` ka filter sab se useful hissa hai:**
```js
.filter(([, v]) => v !== undefined && v !== null && v !== '')
```
Isi liye page yeh likh sakta hai:
```js
articlesApi.list({ q: search, overallStatus: filter })
```
aur `search` khaali ho to `?q=` URL mein jaata hi nahi. Backend ko khaali
string handle karne ki zaroorat nahi parti.

## 5.2 — `*.api.js` files (sirf naqsha, koi logic nahi)

```js
// articles.api.js
export const articlesApi = {
  list:    (params)       => apiClient.get('/articles', params),
  getById: (id)           => apiClient.get(`/articles/${id}`),
  create:  (payload)      => apiClient.post('/articles', payload),
  update:  (id, payload)  => apiClient.patch(`/articles/${id}`, payload),
};
```

Har file bas ek object hai: method name → endpoint. **Koi logic nahi.**
Faida: agar kal endpoint `/articles` se `/v2/articles` ho jaye, to ek jagah badlo.

`workOrders.api.js` sab se bara hai (33 lines) — usme teen cheezein hain:
1. Work orders ke apne CRUD
2. Social + shoot items (nested routes)
3. **Content types** (jo technically alag module hai)

```js
getContentTypes:    (params) => apiClient.get('/content-types', params),
createContentType:  (payload) => apiClient.post('/content-types', payload),
updateContentType:  (id, payload) => apiClient.patch(`/content-types/${id}`, payload),
```
Content types yahan isi liye hain kyunke WO banate waqt unki zaroorat parti hai.
Alag `contentTypes.api.js` zyada saaf hota, par kaam yeh bhi karta hai.

Ek **named helper** bhi hai:
```js
switchAgency: (id, { agencyId, strictRates = true, preserveManualPrices = false }) =>
  apiClient.patch(`/work-orders/${id}`, { agencyId, strictRates, preserveManualPrices }),
```
Technically yeh wahi `update` hai, par naam se irada saaf ho jaata hai.

### Gaps

| Kya | Haalat |
|---|---|
| `authApi.me()` | `GET /auth/me` — **backend par yeh route hai hi nahi**. Dead code. |
| `articlesApi.remove` | Backend par `DELETE /articles/:id` hai, frontend mein function nahi (jaan-boojh kar — woh cascade karta hai) |
| `agenciesApi.remove` | Mojood hai, par kisi page se **bulaya nahi jaata** (AgenciesPage soft-delete ke liye `update({ active: false })` use karta hai) |
| `workOrdersApi.remove` | Mojood hai, kisi page se bulaya nahi jaata |

---

# PART 6 — REACT QUERY: server state ka poora nizaam

## 6.1 — Hook ka standard pattern

Har query hook bilkul ek jaisa dikhta hai:

```js
function extractArticles(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.articles)) return data.articles;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

export function useArticles(params = {}) {
  const query = useQuery({
    queryKey: ['articles', params],
    queryFn: () => articlesApi.list(params),
  });
  return { ...query, articles: extractArticles(query.data) };
}
```

### `extract*` functions kyun? (3 shakalein check karte hain)

```js
if (Array.isArray(data))             return data;          // naked array
if (Array.isArray(data?.articles))   return data.articles;  // ← asal shakal
if (Array.isArray(data?.data))       return data.data;      // { data: [...] }
return [];                                                  // hamesha array
```

Backend hamesha `{ articles: [...] }` bhejta hai, to teesri aur pehli branch
kabhi nahi chalti. **Yeh defensive coding hai** — faida yeh ke page mein kabhi
`articles.map is not a function` nahi hoga, kyunke `articles` hamesha array hai.

Yeh pattern 5 files mein repeat hota hai (`useArticles`, `useAgencies`,
`useUsers`, `useWorkOrders` ka `extractList`, `useArticleDetail`). Thora
duplication hai, par har hook apne aap mein mukammal reh jaata hai.

`useWorkOrders.js` ne isey generic kar diya:
```js
function extractList(data, key) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data)) return data.data;
  return [];
}
```

### `{ ...query, articles }` kyun?

Spread karne se page ko **dono** milte hain:
```js
const { articles, isLoading, isError, error, refetch } = useArticles();
```
Yani React Query ki saari states (`isLoading`, `isPending`, `isFetching`,
`isError`, `error`, `refetch`) **plus** saaf kiya hua data. Page ko
`query.data?.articles` likhne ki zaroorat nahi.

## 6.2 — Saari query keys (ek jagah)

| Key | Hook | Endpoint |
|---|---|---|
| `['articles', params]` | `useArticles` | `GET /articles` |
| `['article-detail', articleId]` | `useArticleDetail`, `ArticleDetailDrawer` | `GET /articles/:id` |
| `['agencies']` | `useAgencies`, `useAgenciesList` | `GET /agencies` |
| `['agencies', params]` | `useAgencies(params)` | `GET /agencies?...` |
| `['agency', id]` | (sirf invalidate hota hai, koi query nahi) | — |
| `['work-orders', params]` | `useWorkOrders` | `GET /work-orders` |
| `['work-orders', { articleId }]` | `useArticleDetail`, Drawer | `GET /work-orders?articleId=` |
| `['content-types', { includeInactive }]` | `useContentTypes` | `GET /content-types` |
| `['content-types', { active: true }]` | `AgenciesPage` (inline) | `GET /content-types?active=true` |
| `['eligible-social-articles', agencyId]` | `useEligibleSocialArticles` | `GET /work-orders/social/eligible-articles` |
| `['eligible-shoot-articles', agencyId]` | `useEligibleShootArticles` | `GET /work-orders/webshoot/eligible-articles` |
| `['users']` | `useUsers` | `GET /users` |
| `['social-media-tracker']` | `useSocialMediaTracker` | `GET /social-media-tracker` |

**Key mein `params` dalne ka matlab:** filter badalne par **naya cache entry**
banta hai. Yani `['articles', {q:'shoe'}]` aur `['articles', {}]` do alag cached
results hain. Filter wapis badlo to purana result foran dikh jaata hai (bina
loading ke), aur background mein refetch ho jaata hai.

> ⚠️ Do keys gandi hain:
> - `['agencies']` aur `['agencies', params]` — `useAgenciesList` pehli use karta
>   hai, `useAgencies(params)` doosri. `invalidateQueries({ queryKey: ['agencies'] })`
>   dono ko pakar leta hai (prefix match), to kaam chal jaata hai.
> - `['content-types', { active: true }]` — AgenciesPage ka inline query.
>   `useUpdateContentType` sirf `['content-types']` invalidate karta hai, jo
>   prefix match se isey bhi pakar leta hai. Ittefaq se theek hai.
> - `['agency', id]` invalidate hota hai par aisa koi query hai hi nahi.

## 6.3 — Invalidation ka pura naqsha (sab se ahem hissa)

Jab koi mutation kamyab hoti hai, to kaun si cache entries fresh honi chahiyein?
`useWorkOrders.js` mein ek helper hai:

```js
function invalidateEligiblePools(queryClient) {
  queryClient.invalidateQueries({ queryKey: ['eligible-social-articles'] });
  queryClient.invalidateQueries({ queryKey: ['eligible-shoot-articles'] });
  queryClient.invalidateQueries({ queryKey: ['work-orders', 'social', 'eligible-articles'] });
  queryClient.invalidateQueries({ queryKey: ['work-orders', 'webshoot', 'eligible-articles'] });
}
```
(Aakhri do keys kisi query se match nahi karte — purani naming ki baqiyaat hain.)

**Pura naqsha:**

| Mutation | Kya invalidate hota hai |
|---|---|
| `useCreateArticle` | `articles` |
| `useUpdateArticleStep` | `articles`, `article-detail:id` |
| `useCreateAgency` | `agencies` |
| `useUpdateAgency` | `agencies`, `agency:id`, `work-orders`, **eligible pools** |
| `useCreateWorkOrder` | `work-orders`, `articles`, `agencies`, **eligible pools** |
| `useUpdateWorkOrder` | `work-orders`, `articles`, `agencies`, **eligible pools** |
| `useCreateContentType` | `content-types` |
| `useUpdateContentType` | `content-types`, **eligible pools** |
| `useAddSocialItem` | `work-orders`, `social-media-tracker`, `agencies`, **eligible pools** |
| `useUpdateSocialItem` | cache patch + `work-orders`, `social-media-tracker`, `agencies`, **eligible pools** |
| `useRemoveSocialItem` | `work-orders`, `social-media-tracker`, `agencies`, **eligible pools** |
| `useAddShootItem` | `work-orders`, `articles`, `agencies`, **eligible pools** |
| `useUpdateShootItem` | cache patch + `work-orders`, `articles`, `agencies`, **eligible pools** |
| `useRemoveShootItem` | `work-orders`, `articles`, `agencies`, **eligible pools** |
| `useCreateUser` | `users` |
| `useUpdateUserStatus` | `users` |

### Har invalidation ki wajah (backend se jor kar)

**Shoot item ki mutations `articles` kyun invalidate karti hain?**
Kyunke backend `syncArticleStepOnApproval()` chalata hai — shoot approve hone
par article ka Step 2/3 khud tick ho jaata hai (BACKEND-FLOW Part 8.6). Agar
`articles` invalidate na ho to ArticlesPage ka grid purana dikhta rahe.

**Social item ki mutations `articles` **nahi** invalidate kartin.**
Kyunke social kaam article ke 6 steps se juda nahi — backend wahan article ko
chhoota hi nahi. Yeh naqsha backend ke behaviour ka **theek mirror** hai.

**`agencies` har item mutation par kyun?**
`agencySelect` mein `_count: { workOrders }` hai — yani agency ki row par WO
count dikhta hai. Naya item/WO us count ko badal sakta hai.

**Eligible pools har jagah kyun?**
Backend ka eligible filter (BACKEND-FLOW Part 8.8) teen cheezon par depend karta
hai: article ke steps, items ki `qaStatus`, aur **agency ka rate card**. In
teenon mein se kuch bhi badle to list badal sakti hai. Isi liye:
- `useUpdateAgency` → rate card badla → pools invalidate
- `useUpdateContentType` → type band/chaalu hua → pools invalidate
- har item mutation → `qaStatus` badla → pools invalidate

**`social-media-tracker` sirf social items par.**
Tracker grid sirf `socialWorkOrderItem` se banta hai — shoot items us endpoint
mein aate hi nahi.

## 6.4 — Cache patching (optimistic-ish update)

Sirf do mutations (`useUpdateSocialItem`, `useUpdateShootItem`) ek extra qadam
uthate hain — invalidate se pehle cache ko haath se patch karte hain:

```js
onSuccess: (res, { itemId, payload }) => {
  patchWorkOrderItemInCache(queryClient, itemId, res, payload);
  queryClient.invalidateQueries({ queryKey: ['work-orders'] });
  // ...
}
```

```js
function patchWorkOrderItemInCache(queryClient, itemId, updatedItem, patchPayload) {
  const queries = queryClient.getQueriesData({ queryKey: ['work-orders'] });

  for (const [queryKey, data] of queries) {
    if (!data) continue;

    const patchList = (list) => list.map((wo) => {
      const patchItems = (items) => Array.isArray(items)
        ? items.map((it) => {
            if (it?.id !== itemId) return it;
            const serverItem = updatedItem?.item ?? updatedItem;
            if (serverItem?.id === itemId) return { ...it, ...serverItem };   // server ka data
            return { ...it, ...patchPayload };                                 // warna jo bheja tha
          })
        : items;
      return { ...wo, socialItems: patchItems(wo.socialItems),
                      shootItems:  patchItems(wo.shootItems),
                      items:       patchItems(wo.items) };
    });

    if (Array.isArray(data))                 queryClient.setQueryData(queryKey, patchList(data));
    else if (Array.isArray(data?.workOrders)) queryClient.setQueryData(queryKey, { ...data, workOrders: patchList(data.workOrders) });
    else if (Array.isArray(data?.data))       queryClient.setQueryData(queryKey, { ...data, data: patchList(data.data) });
  }
}
```

**Yeh kyun chahiye?**
QA approve/reject ke buttons work order **detail page** par hain. Agar sirf
`invalidateQueries` hota, to:
1. Button click
2. Server 200
3. Invalidate → refetch shuru
4. **Beech mein ~300ms tak purana status dikhta hai** (button abhi bhi "Approve")
5. Refetch aaya → naya status

Patch karne se step 4 ghayab ho jaata hai — status **foran** badal jaata hai, aur
refetch background mein confirm kar leta hai.

**`updatedItem?.item ?? updatedItem` kyun?** Backend `{ item: {...} }` bhejta hai.
Yeh dono shakalein handle karta hai (wahi defensive pattern).

**`wo.items` bhi patch karta hai** — jo backend kabhi bhejta hi nahi. Yeh bhi
baqiyaat hai, par nuqsaan-deh nahi.

## 6.5 — `useAgencyRateMaps` — client-side rate lookup

```js
export function buildAgencyRateMaps(agency) {
  const shootRateMap = new Map();
  const contentRateMap = new Map();
  for (const rate of agency?.shootRates ?? [])
    if (rate?.shootType) shootRateMap.set(rate.shootType, rate);
  for (const rate of agency?.contentRates ?? [])
    if (rate?.contentTypeId) contentRateMap.set(rate.contentTypeId, rate);
  return { shootRateMap, contentRateMap };
}
```

**Yeh backend ke `work-orders-pricing.js` ka exact copy hai:**
```js
// backend
export function buildAgencyRateMaps(agency) {
  const shootRateMap = new Map((agency?.shootRates || []).map(r => [r.shootType, r]));
  const contentRateMap = new Map((agency?.contentRates || []).map(r => [r.contentTypeId, r]));
  return { shootRateMap, contentRateMap };
}
```

**Duplicate kyun?** Frontend ko WO banate waqt price **dikhani** hai (preview),
aur price field disable karni hai. Backend ko price **set** karni hai. Dono ko
ek hi lookup chahiye.

Yeh jaan-boojh kar duplication hai par **khatarnaak** hai: agar backend ka rule
badle (misaal: "enabled par price null ho to card price nahi mani jaayegi") aur
frontend ka na badle, to UI ek price dikhayega aur DB mein doosri jaayegi.
(Part 10.2 mein saari duplicated logic ki list hai.)

---

# PART 7 — DESIGN SYSTEM (theme.js)

## 7.1 — Tokens: 60-30-10 palette

```js
export const tokens = {
  // 10% — primary accent (soft charcoal)
  accent:       '#4E5358',
  accentHover:  '#3A3E42',
  charcoal:     '#2B2E32',
  slate:        '#4E5358',
  coral:        '#B83A2D',   coralText: '#9E2F23',    // error/reject
  mint:         '#2E6F5E',   mintText:  '#1F5648',    // success/approve

  // Text hierarchy
  ink:      '#232629',   // primary text
  inkSoft:  '#5C6166',   // secondary
  inkFaint: '#8A8F94',   // disabled

  // 60% + 30% — surfaces aur borders
  bg:           '#F6F6F4',   // page background
  paper:        '#FAFAFA',   // card/table background
  surfaceMuted: '#EFEFEA',   // table header, hover
  line:         '#E2E2DE',   // border
  lineStrong:   '#CFCFC9',   // input border

  // Soft tints
  accentTint:  '#EAEAE6',
  neutralTint: '#F1F1EE',
  coralTint:   '#F9EAE8',    // rejected cell background
  mintTint:    '#E9F2EF',
};
```

**60-30-10 asool:**
- **60%** off-white surfaces (`bg`, `paper`)
- **30%** grey (borders, muted text, tints)
- **10%** charcoal accent (buttons, active nav)

Yani screen par koi tez rang nahi — sirf status badges par `coral` (reject) aur
`mint` (approve). Yeh ek data-heavy tool ke liye theek hai: aankh data par rehti
hai, chrome par nahi.

**`tokens` ko `theme.palette` se alag kyun rakha?**
```js
export const theme = createTheme({
  palette: { primary: { main: tokens.accent }, ... },
  custom: { ...tokens },                // ← theme ke andar bhi
});
```
Dono jagah hai. Components mostly seedha `tokens.ink` import karte hain
(`import { tokens } from '../theme/theme'`), `useTheme()` se nahi. Simple hai,
par iska matlab hai ke dark mode add karna mushkil hoga — kyunke `tokens`
static hain, theme-aware nahi.

## 7.2 — Typography (do fonts, do kaam)

```js
typography: {
  fontFamily: '"Calibri", "Carlito", "Segoe UI", -apple-system, ...',
  h1: { fontFamily: 'inherit', fontWeight: 700, letterSpacing: '-0.015em' },
  button: { fontFamily: 'inherit', textTransform: 'none', fontWeight: 500 },
}
```

Par `index.html` do Google Fonts load karta hai:
```html
Cormorant+Garamond:wght@600;700  +  Poppins:wght@400..700
```

Aur page headings inline serif use karte hain:
```js
// PageHeaderBanner.jsx, LoginPage.jsx, Navbar.jsx
fontFamily: '"Cormorant Garamond", "Georgia", serif'
```

Aur `WorkOrdersPage.jsx` apna tiesra font set karta hai:
```js
const SANS_FONT = '"Inter", "Roboto", "Helvetica", "Arial", sans-serif';
```

> ⚠️ **Yahan teen masle hain:**
> 1. Theme ka body font **Calibri** hai, par `index.html` **Poppins** load karta
>    hai — yani Poppins download hoti hai aur kabhi use nahi hoti.
> 2. `WorkOrdersPage` **Inter** mangta hai, jo kahin load hi nahi hoti — browser
>    `Roboto` par gir jaata hai.
> 3. `Cormorant Garamond` theme mein nahi, 3 files mein inline hai —
>    "heading font" ka koi single source of truth nahi.
> Asar: WorkOrdersPage ka font baaki pages se nazar aane wale had tak alag hai.

**`textTransform: 'none'` buttons par** — MUI default `UPPERCASE` hai. Yahan isey
band kiya gaya hai, jo ek data tool ke liye theek hai (uppercase buttons shor
karte hain).

**`fontVariantNumeric: 'tabular-nums'`** `CssBaseline` mein body par:
```js
body: { backgroundColor: tokens.bg, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }
```
Matlab: saare numbers **barabar chaurai** ke honge. Tables mein paise/dates
column align rehte hain. Chhoti si cheez, bara farq.

## 7.3 — Component overrides

```js
components: {
  MuiAppBar:        { paper: bgcolor paper, border-bottom line }
  MuiDrawer:        { paper: bgcolor paper, borderColor line }
  MuiPaper:         { backgroundImage: 'none', borderColor: line }
  MuiDialog:        { paper: borderRadius 14, border line }
  MuiOutlinedInput: { 3-state border: lineStrong → inkSoft (hover) → ink 1.5px (focus) }
  MuiButton:        { borderRadius 10, boxShadow 'none', scale(0.99) on active }
  MuiIconButton:    { inkSoft → ink + surfaceMuted bg on hover }
}
```

**`boxShadow: 'none'` har jagah** — yeh app shadows use hi nahi karti.
Separation hamesha `border: 1px solid tokens.line` se hoti hai. Flat design.

**`transform: scale(0.99)` on `:active`** — click ka physical feedback, bina
animation ke.

**`backgroundImage: 'none'` on Paper** — MUI dark mode mein Paper par gradient
daalta hai. Yahan light-only hai, to usey band kar diya.

## 7.4 — QA attention animation

```js
export const qaPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(35, 38, 41, 0.2); }
  50%      { box-shadow: 0 0 0 5px rgba(35, 38, 41, 0); }
`;
export const qaAttentionSx = { animation: `${qaPulse} 2.4s ease-in-out infinite` };
```

Comment theme.js mein hi likha hai:
```
Calm, non-distracting attention indicator for items awaiting review/QA
```

2.4 second ka slow pulse — "yahan dekho" kehta hai bina pareshan kiye.
Sirf `SocialMediaTrackerPage` use karta hai (`needs_qa` cells par).

> ⚠️ `qaWiggle` keyframe bhi export hai par uska body khaali hai
> (`0%, 100% { transform: none; }`) aur koi use nahi karta — dead code.

## 7.5 — Shared components (jo bane par pure use nahi hue)

| Component | Kahan use hota hai | Haalat |
|---|---|---|
| `PageHeaderBanner` | Articles, WorkOrders, Agencies, ContentTypes, Users, Tracker | ✅ har jagah — ⚠️ par `subtitle` prop accept nahi karta (signature: `{ title, action }`), aur 7 call sites usey bhejte hain → har page ka subtitle chup-chaap gir jaata hai |
| `StatusToggle` | Agencies, ContentTypes, Users | ✅ teenon jagah |
| `PageLoader` (`TableSkeletonRows`) | sirf `DataTable` ke andar | 🔴 transitively dead — pages apna "Loading..." text likhte hain |
| `DataTable` | 🔴 **kisi page mein import nahi** | har page apni `<Table>` likhta hai |
| `FilterBar` | 🔴 **kisi page mein import nahi** | har page apna search+filter likhta hai |
| `ArticleDetailDrawer` | sirf `ArticlesPage` | ✅ |
| `ProtectedRoute` | `App.jsx` | ✅ |

**Yeh sab se bara UI debt hai.** `DataTable` (138 lines) aur `FilterBar`
(102 lines) banaye gaye the taake tables consistent rahein — par har bare page
ne apna custom table likha (kyunke har ek ko custom cells chahiye the: status
pills, nested rows, inline actions).

Nateeja: 6 pages mein 6 alag table implementations. Isi liye column widths,
padding, header styling — sab jagah thora alag hai, aur "UI symmetry" wale
commits isi ko theek karne ki koshish hain.

---

# PART 8 — PAGE-BY-PAGE FLOWS

## 8.1 — `ArticlesPage` — main grid (837 lines)

**Route:** `/articles` (yeh default landing page hai)

### Data sources (2 parallel queries)

```js
const { articles = [], isLoading, isError, error } = useArticles();
const { rows: socialRows = [], columns: socialColumns = [],
        isError: isSocialError, error: socialError } = useSocialMediaTracker();

const combinedArticles = useMemo(
  () => combineArticlesWithSocial(articles, socialRows),
  [articles, socialRows]
);
```

### `combineArticlesWithSocial` — do API jorne ka tareeqa

```js
// utils/mergeArticleSocial.js
export function indexSocialTrackerRows(trackerRows = []) {
  const byId = new Map();   // articleId → [rows]
  const bySku = new Map();  // skuCode (lowercase) → [rows]
  for (const row of trackerRows) {
    const articleId = row?.article?.id ?? row?.articleId;
    const sku = normalizeKey(row?.article?.skuCode ?? row?.skuCode);
    if (articleId != null) { /* byId mein push */ }
    if (sku)               { /* bySku mein push */ }
  }
  return { byId, bySku };
}

export function combineArticlesWithSocial(articles = [], trackerRows = []) {
  const { byId, bySku } = indexSocialTrackerRows(trackerRows);
  return articles.map((article) => {
    const idRows  = article?.id != null ? byId.get(String(article.id)) || [] : [];
    const skuRows = idRows.length === 0 ? bySku.get(normalizeKey(article?.skuCode)) || [] : [];
    // dedupe + merge
    return { ...article, socialTrackerRows: merged };
  });
}
```

**Do index kyun (id aur sku)?** `byId` pehla choice hai. `bySku` sirf tab chalta
hai jab id se kuch na mile — ek fallback. Aur `bySku` lowercase key par hai taake
casing ka farq na pare.

**`socialTrackerRows` ek array hai, ek object nahi** — kyunke ek article ke
**kai work orders** ho sakte hain, aur har WO ki apni row hoti hai. Isi liye
`findSocialCell` ko in sab mein se "sab se behtar" cell chunna parta hai.

### Grid ka dhancha (9 columns — 29 Dec se)

```
Article Name | Web & AI Shoot | Production Received | Live on Shopify
             | Reel | Story | Post | Carousel | View
```

```js
// Step 1 (Sample Received) and Step 4 (Sample Returned) are deprecated/hidden;
// UI prioritizes Production Received first, followed by Web & AI Shoot -> Live on Shopify.
const MANUAL_STEP_KEYS = [
  // 'step1SampleReceived',        ← comment (29 Dec)
  // 'step4SampleReturned',        ← comment (29 Dec)
  'step5ProductionReceived',
  'step6LiveOnShopify',
];

const ARTICLE_STEPS = [
  // { key: 'step1SampleReceived', label: 'Sample Received', ... }   ← comment
  { key: 'step5ProductionReceived',label: 'Production Received', width: '13.5%', manual: true,  requiresShootDone: false },  // ← 31 Dec: PEHLA
  { key: 'step2ShootReceived',     label: 'Web & AI Shoot',      width: '13%',   manual: false, requiresShootDone: false },
  // { key: 'step4SampleReturned', label: 'Sample Returned', ... }   ← comment
  { key: 'step6LiveOnShopify',     label: 'Live on Shopify',     width: '13%',   manual: true,  requiresShootDone: true  },
];

const SOCIAL_DELIVERABLE_COLS = [
  { key: 'reel',     width: '9.5%', matchers: ['reel', 'reels'] },
  { key: 'story',    width: '9.5%', matchers: ['story', 'stories'] },
  { key: 'post',     width: '9.5%', matchers: ['post', 'posts', 'feed'] },
  { key: 'carousel', width: '10%',  matchers: ['carousel', 'carousels'] },
];
```

**3 step columns, 6 nahi.** Do wajahein, dono alag:

1. **Step 2 + Step 3 merge** — Web Shoot aur AI Shoot ek hi column hain, bilkul
   waise jaise backend ne `ShootContentType` ko `web_and_ai_shoot` mein merge
   kiya (BACKEND-FLOW Part 3.4). Yeh purani baat hai.
2. **Step 1 aur Step 4 deprecate** — 29 Dec ko comment kar diye gaye. Backend
   ne isi waqt Step-1 ka gate bhi hata diya. Yeh nayi baat hai.

> 🔴 **Is ka ek chupa hua nateeja:** `step1SampleReceived` aur
> `step4SampleReturned` ko ab **koi bhi screen tick nahi kar sakti**, magar
> backend ka `deriveOverallStatus()` abhi bhi cheh ke cheh steps ginta hai.
> Yani `article.overallStatus` ab hamesha `'pending'` rahega, `'done'` kabhi
> nahi. Jahan jahan frontend `overallStatus === 'done'` check karta hai, woh
> branch ab murda hai (`NeedsAction`). BACKEND-FLOW Part 14.8.

> ⚠️ Widths ab **104%** jama hoti hain (20.5 + 13 + 13.5 + 13 + 9.5×3 + 10 + 5.5).
> `tableLayout: 'fixed'` ki wajah se browser inhein khud nicha kar deta hai, to
> layout toota nahi — bas likhi gayi nisbat asal mein nahi milti.

> ✅ `const totalCols = 1 + ARTICLE_STEPS.length + SOCIAL_DELIVERABLE_COLS.length + 1;`
> — yeh **derived** hai, is liye "no rows" wali `colSpan` khud 11 se 9 ho gayi.
> Yeh is tabdeeli mein akela hissa hai jo bina chhue theek raha.

> 🟡 **31 Dec ki ek khamosh magar bari tabdeeli: tarteeb badal gayi.**
> `Production Received` ab **pehla** column hai (pehle woh Web & AI Shoot ke
> baad tha), aur uska `requiresShootDone` `true` se **`false`** ho gaya hai.
>
> ```diff
>   ARTICLE_STEPS:
> - Web & AI Shoot  →  Production Received (requiresShootDone: true)  →  Live on Shopify
> + Production Received (requiresShootDone: false)  →  Web & AI Shoot  →  Live on Shopify
> ```
>
> **Asar `getStepDetails` par (yeh sirf display nahi, logic hai):** woh function
> `foundManualCurrent` flag se **pehla na-mukammal manual step** dhoondta hai aur
> usi par "In Progress" lagata hai. Array ki tarteeb badalne ka matlab hai ke
> "In Progress" ab **Production Received** par lagta hai, Live on Shopify par
> nahi — aur shoot ke mukammal hone ka intezaar kiye bagair.
>
> **Business matlab:** pehle "pehle shoot karao, phir production files lo" tha.
> Ab "production files kabhi bhi lo, shoot se pehle bhi" hai. Sirf
> `Live on Shopify` par `requiresShootDone: true` bacha hai — aur yeh backend ke
> `step6` gate se bilkul match karta hai (`step2 && step3` lazmi). **Yani ab UI
> aur backend ki shartein exactly ek jaisi hain** — pehle UI zyada sakht tha.

**`manual: false` ka matlab:** woh column user click nahi kar sakta. Woh work
order ke QA se khud bharta hai.

**`matchers` kyun?** Content types **data** hain, hard-coded nahi. Admin "Reels"
likhe ya "reel" — dono match hone chahiyein:
```js
for (const [k, cell] of Object.entries(cols)) {
  if (targetCol.matchers.some(m => String(k).toLowerCase().includes(m))) { ... }
}
```

> ⚠️ Yeh 4 columns **hard-coded** hain. Agar admin "Instagram Live" naam ka
> naya content type banaye, to woh is grid mein **dikhega hi nahi** (koi matcher
> match nahi karega). `socialColumns` (API se aaye hue) sirf
> `ArticleDetailDrawer` ko pass hote hain, grid ko nahi.

### `getStepDetails` — "In Progress" kahan lagta hai

```js
function getStepDetails(article) {
  const shootDone = isShootWorkOrderDone(article);
  let foundManualCurrent = false;

  return ARTICLE_STEPS.map((st) => {
    const done = st.isDone(article);
    const dateText = formatDateShort(st.dateKeys.map(k => article?.[k]).find(Boolean));

    if (done) return { ...st, variant: 'done', statusText: 'Done', dateText };

    // (a) Non-manual (shoot) column
    if (!st.manual) {
      const inProgress = st.isInProgress?.(article);
      if (inProgress || dateText) return { ...st, variant: 'pending', statusText: 'In Progress', dateText };
      return { ...st, variant: 'dash', statusText: '—', dateText: null };
    }

    // (b) Shoot se pehle wale gated steps
    if (st.requiresShootDone && !shootDone) return { ...st, variant: 'dash', ... };

    // (c) Pehla khula manual step = "In Progress", baaki sab "—"
    if (!foundManualCurrent) {
      foundManualCurrent = true;
      return { ...st, variant: 'pending', statusText: 'In Progress', dateText };
    }
    return { ...st, variant: 'dash', statusText: '—', dateText: null };
  });
}
```

**`foundManualCurrent` ka pura matlab:** sirf **ek** manual step kabhi "In
Progress" dikhta hai — pehla jo abhi bacha hai. Baaki sab "—". Yani grid ek saaf
paighaam deta hai: **"abhi yeh karna hai"**, "yeh 4 cheezein baaki hain" nahi.

Yeh "Needs action" label se milta-julta hai:
```js
function NeedsAction({ article }) {
  if (article?.overallStatus === 'done' || !hasNextManualStep(article)) return null;
  return <Typography>Needs action</Typography>;
}

function hasNextManualStep(article) {
  return MANUAL_STEP_KEYS.some((key) => !article?.[key]);
}
```

> 🔴 **Pehli shart ab murda hai (29 Dec).** `overallStatus` kabhi `'done'`
> nahi hota, kyunke backend 6 steps ginta hai aur UI sirf 4 bhar sakta hai
> (BACKEND-FLOW Part 14.8). Badge ab sirf doosri shart par chhupta hai —
> yani jab `step5ProductionReceived` aur `step6LiveOnShopify` dono tick ho
> jaayein. Amali taur par nateeja wahi hai jo chahiye tha, par **wajah galat
> hai**: ek shart kaam kar rahi hai aur doosri khamoshi se bekaar ho gayi hai.
>
> `MANUAL_STEP_KEYS` ab sirf 2 keys rakhta hai (pehle 4 thin), is liye badge
> pehle se jaldi chhupta hai.

### `isShootWorkOrderDone` — teen jagah se jawab

```js
function isShootWorkOrderDone(article) {
  if (article?.step2WebShootReceived || article?.step3AiShootReceived) return true;   // (1)
  const items = article?.shootWorkOrderItems ?? [];
  if (items.length === 0) return false;
  return items.some(item => {                                                          // (2)
    const status = String(item?.qaStatus || item?.workOrder?.status || '').toLowerCase();
    return status === 'approved' || status === 'done' || Boolean(item?.qaApprovedAt);
  });
}
```

**Do raaste kyun?**
Raasta (1) — article ke apne flags. Yeh backend ka
`syncArticleStepOnApproval()` set karta hai.
Raasta (2) — item ka QA status.

**Dono isi liye ke beech mein ek gap hai:** backend mein article step sync
transaction ke **bahar** hai (BACKEND-FLOW Part 14.4). Agar woh fail ho jaye to
item approved hoga par article flag nahi. Raasta (2) us soorat mein bhi theek
jawab deta hai. **Yani yeh frontend code backend ke ek known bug ka workaround hai.**

### `findSocialCell` — "sab se achha status jeetega"

Yeh function commit `22702ba` mein badla hai — ab "assigned" ka faisla `isAssignedCell`
karta hai, aur `rejected` ki apni branch hai.

```js
// 1. Saare matching cells jama karo (saare WOs se) — key se ya matchers se
const candidates = [...];

// 2. ⭐ "Assigned" kya hota hai (naya, sakht tareeqa)
const isAssignedCell = (c) => {
  if (!c || typeof c !== 'object') return false;

  const hasIdentityOrEvent = Boolean(
    c.itemId || c.socialItemId || c.workOrderId ||
    c.postLink || c.liveAt || c.approvedAt || c.submittedAt
  );                                    // ← updatedAt yahan NAHI hai (ahem)

  const st = String(c.status || c.qaStatus || '').toLowerCase().trim();
  const hasExplicitState =
    st === 'approved' || st === 'live'    || st === 'cancelled' ||
    st === 'rejected' || st === 'needs_qa' || st === 'in_progress' ||
    (st === 'pending' && hasIdentityOrEvent);   // ← khaali 'pending' kaafi nahi

  return hasIdentityOrEvent || hasExplicitState;
};

const active = candidates.filter(isAssignedCell);
if (active.length === 0) return { variant: 'dash', statusText: '—', dateText: null };

// 3. Latest pehle sort karo
const sorted = [...active].sort((a, b) => tb - ta);   // liveAt || approvedAt || updatedAt || submittedAt

// 4. ⭐ Kisi BHI WO mein approved/live hai to woh jeet gaya
const doneCell = sorted.find(c => ['approved','live'].includes(status(c)));
if (doneCell) return { variant: 'done', statusText: st === 'live' ? 'Live' : 'Done', dateText };

// 5. Warna latest cancelled hai to Cancelled
if (latestStatus === 'cancelled') return { variant: 'cancelled', statusText: 'Cancelled', dateText };

// 6. Warna latest rejected hai to Rejected  ← NAYA (pehle yeh "In Progress" dikhta tha)
if (latestStatus === 'rejected')  return { variant: 'cancelled', statusText: 'Rejected', dateText };

// 7. Warna In Progress
return { variant: 'pending', statusText: 'In Progress', dateText };
```

**Step 2 mein `updatedAt` kyun hata diya gaya?** Backend ka `toColumn()` har
column ke liye ek object banata hai — khaali cell ke liye bhi
(`{ status: 'pending', itemId: null, ... }`, BACKEND-FLOW Part 8.7). Purana
filter `c.status` ko bhi "assigned" maan leta tha, to **har** content type ka
cell "In Progress" dikhta tha chahe us par kaam assign hi na hua ho. Ab sirf
tab "assigned" hai jab koi asal pehchaan (`itemId`, `workOrderId`) ya koi asal
waqea (`postLink`, `liveAt`, `approvedAt`, `submittedAt`) mojood ho — ya status
khud kuch maani-khez keh raha ho.

**Step 4 ka asool:** "kaam kahin bhi ho chuka hai to kaam ho chuka hai."
Chahe teen WO mein se do cancel ho gaye hon, agar ek mein Reel approved hai to
grid "Done" dikhayega. Yeh business ke lehaz se theek hai — SKU ka Reel ban chuka.

**Step 5 aur 6 dono `variant: 'cancelled'` (grey) use karte hain**, sirf
`statusText` alag hai ("Cancelled" vs "Rejected"). Yani grid par reject aur
cancel ek hi rang mein dikhte hain — dono ka matlab "yeh cheez abhi nahi bani".

### 4 status variants (rang)

```js
const GREEN_BG = '#EAF6EE';  GREEN_BORDER = '#2E7D32';  GREEN_TEXT = '#1B5E20';   // done
const ORANGE_BG = '#FFF4E5'; ORANGE_BORDER = '#ED6C02'; ORANGE_TEXT = '#B25000';  // pending
const CANCELLED_BG = '#F3F4F6'; CANCELLED_BORDER = '#9CA3AF'; CANCELLED_TEXT = '#4B5563';
// dash → tokens.bg + dashed border
```

> ⚠️ Yeh 9 rang `theme.js` ke tokens mein **nahi** hain — inline hard-coded hain.
> Theme mein `mint`/`mintTint` (success) aur `coral`/`coralTint` (error) mojood
> hain, par yahan Material green/orange use hue hain. Yani ArticlesPage ke
> status rang baaki app se match nahi karte.

### Create article dialog (31 Dec par poora badla)

**Pehle (2 fields, `maxWidth="xs"`):**
```jsx
<TextField label="Article Name" required value={form.skuCode} />
<TextField label="Category"              value={form.name}    />
```

**Ab (6 fields, `maxWidth="md"` / 760px, 2-column grid):**
```jsx
<TextField label="Article Code" required value={form.skuCode} />   // → skuCode
{CLASSIFICATION_FORM_FIELDS.map(({ key, label }) => (              // → 5 fields
  <TextField key={key} label={label} value={form[key]}
             onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
))}
```
```js
const CLASSIFICATION_FORM_FIELDS = [
  { key: 'articleColor',      label: 'Color' },
  { key: 'articleDepartment', label: 'Department' },
  { key: 'articleClass',      label: 'Class' },
  { key: 'articleSubclass',   label: 'Subclass' },
  { key: 'articleType',       label: 'Type' },
];
```

**Payload banane ka asool: "khaali field bhejo hi mat".**
```js
const payload = { skuCode: form.skuCode.trim() };
for (const { key } of CLASSIFICATION_FORM_FIELDS) {
    const trimmed = form[key].trim();
    if (trimmed) payload[key] = trimmed;    // khaali → payload mein aati hi nahi
}
await createMutation.mutateAsync(payload);
```
Yeh backend ke `optionalClassificationFieldSchema` se theek match karta hai:
field na bhejna, `""` bhejna, aur `null` bhejna — teenon ka nateeja DB mein
`null` hi hai. Client sab se saaf raasta chunta hai (bhejta hi nahi).

> ✅ **Ek purana masla theek ho gaya:** pehle label aur field ka naam match
> nahi karta tha — UI "Article Name" kehta tha par `skuCode` bhejta tha, aur
> "Category" kehta tha par `name` bhejta tha. Ab label **"Article Code"** hai
> (jo `skuCode` ke qareeb hai), aur baaki 5 labels apne field ke naam se seedha
> match karte hain.

> ⚠️ **Magar teen fields ab UI se bhari hi nahi ja saktin:**
> - `name` — form se nikaal diya gaya (backend ab bhi accept karta hai)
> - `vendor` — kabhi form mein tha hi nahi
> - `articleCode` — form mein nahi, **magar Drawer use dikhata hai**
>
> Grid ka pehla column bhi `row.name` se `row.articleDepartment` ho gaya hai.
> Nateeja: jo purane articles mein `name` bhara hua hai, woh ab grid par nazar
> nahi aata — sirf Drawer ke header mein. Aur naye articles mein `name` kabhi
> set hi nahi hoga.

> ✅ **Theek ho gaya (29 Dec):** pehle yahan ek leftover debug block tha —
> ```js
> if (row.skuCode === 'HJHJ') {
>   console.log('HJHJ socialTrackerRows:', JSON.stringify(row.socialTrackerRows, null, 2));
> }
> ```
> — jo har render par chalta tha aur production bundle mein shamil tha.
> Commit `7d8a186` mein nikaal diya gaya. Ab `ArticlesPage` mein koi
> `console.*` nahi hai.

## 8.2 — `ArticleDetailDrawer` — detail modal (862 lines)

Naam "Drawer" hai par asal mein `<Dialog maxWidth="md">` hai (920px).

### Chaar sections (31 Dec se — pehle teen the)

```
┌─────────────────────────────────────────┐
│ SKU-CODE                                │  DialogTitle
│ article name                            │
├─────────────────────────────────────────┤
│ ARTICLE DETAILS              ← NAYA     │  6 cards (3-col grid)
│  Article Code  ABC-123                  │  sirf PADHNE ke liye
│  Color         Brown                    │  (koi edit nahi)
│  Department    Footwear                 │
│  Class         Formal                   │
│  Subclass      —                        │
│  Type          —                        │
├─────────────────────────────────────────┤
│ STEP STATUS & DATES                     │  3 cards (3-col grid)
│  ○ Web / AI Shoot    —                  │  [Work Order] / [Synced]
│  ● Production Recvd  12 Dec · 02:30 PM  │  [Done] ya [Mark Done]
│  ○ Live on Website   —                  │  [Mark Done]
├─────────────────────────────────────────┤
│ SOCIAL DELIVERABLES                     │  4+ cards
│  Reel    14 Dec · 05:00 PM   [Live] 🔗  │
├─────────────────────────────────────────┤
│ WORK ORDERS (3)                         │  WO cards
│  WO-00012  [Completed]                  │
│  Web + AI Shoot                         │
│  Creative Pixel Agency                  │
│  Assigned: ...  Completed: ...          │
└─────────────────────────────────────────┘
```

Naya section 10 line ka hai — koi logic nahi, sirf map:
```js
const CLASSIFICATION_DETAILS = [
  { key: 'articleCode',       label: 'Article Code' },
  { key: 'articleColor',      label: 'Color' },
  { key: 'articleDepartment', label: 'Department' },
  { key: 'articleClass',      label: 'Class' },
  { key: 'articleSubclass',   label: 'Subclass' },
  { key: 'articleType',       label: 'Type' },
];
// ...
{CLASSIFICATION_DETAILS.map(({ key, label }) => (
  <Paper key={key}>
    <Typography>{label}</Typography>
    <Typography noWrap>{currentArticle?.[key] || '—'}</Typography>
  </Paper>
))}
```

Isi ke liye dialog `maxWidth="md"` (920px) se **`"lg"` (1080px)** ho gaya, aur
saare `sectionTitleSx` / `gridSx` ke spacing thore kam kiye gaye taake chaar
sections ek screen mein aa jaayein.

> ⚠️ **Yeh section read-only hai.** `PATCH /articles/:id` classification fields
> qubool karta hai, magar Drawer ki `updateStepMutation` sirf step flags bhejti
> hai (`handleMarkDone`). Yani ek dafa SKU ban jaane ke baad uska Color ya
> Department **UI se badla nahi ja sakta** — sirf API se.
>
> ⚠️ **Aur `socialGridSx` is round mein bana, use kabhi nahi hua** —
> Social Deliverables section ab bhi 3-column `gridSx` use karta hai, 4-column
> wala naya object bekaar para hai (ESLint error, Part 12.1).

### `STEPS_SUMMARY` — 3 cards (29 Dec se)

```js
const STEPS_SUMMARY = [
  // { key: 'step1SampleReceived', label: 'Sample Received', ... }   ← comment
  { key: 'step2ShootReceived',     keys: ['step2WebShootReceived', 'step3AiShootReceived'],
    label: 'Web / AI Shoot',      manual: false },
  // { key: 'step4SampleReturned', label: 'Sample Returned', ... }   ← comment
  { key: 'step5ProductionReceived',keys: ['step5ProductionReceived'],
    label: 'Production Received', manual: true },
  { key: 'step6LiveOnShopify',     keys: ['step6LiveOnShopify'],
    label: 'Live on Website',     manual: true },
];
```

Do baatein jo yahan dhyan dene wali hain:

**1. `keys` array kyun, `key` ke alawa?**
`key` sirf React ki `map()` ke liye hai. Asal padhai `keys` se hoti hai — aur
"Web / AI Shoot" card **do** backend fields dekhta hai
(`step2WebShootReceived` + `step3AiShootReceived`), kyunke backend un dono ko
ek saath set karta hai (`syncArticleStepOnApproval`). Isi liye `keys` ek array
hai: ek card = ek ya zyada backend flags.

**2. Label `ArticlesPage` se match nahi karta.**
Drawer kehta hai **"Live on Website"**, grid kehta hai **"Live on Shopify"** —
field dono jagah `step6LiveOnShopify` hai. Ek hi cheez ke do naam, do screens
par. Chhoti baat hai par user ko confuse karti hai.

### "Mark Done" — seedhi mutation

```js
const updateStepMutation = useMutation({
  mutationFn: async (payload) => {
    if (typeof articlesApi.updateStep === 'function') return articlesApi.updateStep(articleId, payload);
    if (typeof articlesApi.update === 'function')     return articlesApi.update(articleId, payload);
    throw new Error('No step update method found on articlesApi.');
  },
  onSuccess: async () => {
    setActionError('');
    await Promise.all([
      detailQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: ['article-detail', articleId] }),
      queryClient.invalidateQueries({ queryKey: ['articles'] }),
      queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['social-media-tracker'] }),
    ]);
  },
  onError: (err) => setActionError(err?.message || 'Could not update step status.'),
  onSettled: () => setUpdatingStepKey(null),
});
```

> ⚠️ `articlesApi.updateStep` **mojood hi nahi** — `articles.api.js` mein sirf
> `list/getById/create/update` hain. Yani pehla `if` hamesha false hai. Yeh
> "runtime feature detection" ek aisi API ke liye likhi gayi jo kabhi bani hi nahi.

### `handleMarkDone` — multi-key step

```js
const handleMarkDone = (step) => {
  if (!articleId || !step.manual || updatingStepKey) return;
  const keys = step.keys || [step.key];
  if (keys.some(k => Boolean(currentArticle?.[k]))) return;     // pehle se done → kuch mat karo

  const payload = keys.reduce((acc, k) => { acc[k] = true; return acc; }, {});
  setUpdatingStepKey(step.key);
  updateStepMutation.mutate(payload);
};
```

`step.keys` isi liye array hai ke "Web / AI Shoot" do fields ko tick karta —
par woh step `manual: false` hai, to yeh branch kabhi nahi chalti. Baaki saare
manual steps single-key hain.

### `normalizeWorkOrderItems` — items se WO ki list banana

Yeh is file ka sab se pechida function hai (~90 lines). Kaam:

```
article.shootWorkOrderItems + article.socialWorkOrderItems
  → Map<workOrderId, { code, flags, agency, assignedAt, completedAt,
                       hasRejected, allApproved, itemCount }>
  → Array<{ id, code, typeLabel, agencyName, assignedAt, completedAt,
            statusLabel, isCompleted }>
```

**Kyun?** Backend `GET /articles/:id` par **work orders ki list nahi deta** —
sirf items deta hai, jin mein `workOrder` nested hota hai
(BACKEND-FLOW `articleSelect`). To frontend ko items se WO reconstruct karni
parti hai.

Status jama karne ka tareeqa (`22702ba` mein phaila diya gaya — ab 5 flags, 2 nahi):
```js
// har item par teen sawal: approved? rejected? cancelled?
existing.hasRejected  = existing.hasRejected  || isRejected;    // koi ek reject → Rejected
existing.hasApproved  = existing.hasApproved  || isApproved;    // ← NAYA
existing.allApproved  = existing.allApproved  && isApproved;
existing.allCancelled = existing.allCancelled && isCancelled;   // ← NAYA
existing.allResolved  = existing.allResolved  && (isApproved || isCancelled);  // ← NAYA
existing.completedAt  = maxDateIso(existing.completedAt, completedAt);  // sab se aakhri
```

Aur un flags se label aur "completed" ka faisla:
```js
const isCompleted =
  entry.allApproved ||                                              // (1) sab approved
  (entry.allResolved && entry.hasApproved && !entry.hasRejected) ||  // (2) kuch approved,
                                                                    //     baaki cancelled
  Boolean(entry.completedAt && !entry.hasRejected && !entry.allCancelled);  // (3) timestamp hai

const statusLabel = entry.hasRejected ? 'Rejected'
                  : entry.allCancelled ? 'Cancelled'
                  : isCompleted        ? 'Completed'
                  :                      'In Progress';
```

**Branch (2) hi is round ki asal tabdeeli hai:** agar ek WO mein 3 items the,
1 approve hua aur 2 cancel, to purana code `allApproved === false` dekh kar usey
hamesha "In Progress" dikhata rehta — chahe us WO par ab kuch bacha hi na ho.
Ab `allResolved && hasApproved && !hasRejected` usey "Completed" keh deta hai.

**Aur `allCancelled` ki apni branch:** poora WO cancel ho gaya to woh "Cancelled"
dikhta hai, "In Progress" nahi. Purana `buildStatusLabel(allApproved)` helper
(jo sirf `Completed`/`In Progress` deta tha) hata diya gaya hai.

> Chhota nukta: `entry.isCancelled` bhi return hota hai, par woh sirf UI ke
> styling ke liye hai — `statusLabel` pehle hi "Cancelled" keh chuka hota hai.

Isi commit mein `normalizeSocialDeliverables` mein bhi ek line add hui:
```js
else if (rawStatus === 'cancelled') statusLabel = 'Cancelled';
```
Warna cancelled deliverable `chosen.status` ka raw string ("cancelled") dikhata.

Type label flags se banta hai:
```js
if (hasShoot) labels.push('Web + AI Shoot');
if (entry.flags.has('social')) labels.push('Social Media');
const typeLabel = labels.join(' + ') || entry.fallbackType;
```
Yani ek WO mein dono tarah ke items hon to "Web + AI Shoot + Social Media" banta hai.

> ⚠️ Yeh poora function backend ke `syncWorkOrderSummary()` ka adhoora
> re-implementation hai. Backend ab `wo.status` (derived) bhejta hai — par yeh
> code usey use nahi karta, apna hisaab karta hai. Dono alag jawab de sakte hain
> (misaal: backend `liveAt || postLink` ko bhi "done" manta hai, yeh nahi).
> (Part 10.2)

### Duplicate queries ka masla

```js
// ArticleDetailDrawer.jsx — apne queries
const detailQuery = useQuery({ queryKey: ['article-detail', articleId], ... });
const workOrdersQuery = useQuery({ queryKey: ['work-orders', { articleId }], ... });
```

Bilkul yahi do queries `hooks/useArticleDetail.js` mein bhi hain. Drawer us hook
ko import nahi karta — apna likhta hai (kyunke usey `useMutation` bhi chahiye tha).

Nateeja: `useArticleDetail.js` (45 lines) **poore app mein kahin import nahi hota**.
Dead file. React Query ka cache key same hai, to dono ek hi data dekhte — par
code do jagah hai.

## 8.3 — `WorkOrdersPage` — teen screens ek file mein (2261 lines)

Yeh app ka sab se bara aur sab se pechida hissa hai.

### Ek route, teen views

```js
const [viewMode, setViewMode] = useState('list');   // 'list' | 'create' | 'view'
```

```
viewMode === 'create' → <WorkOrderCreateFullPage />    (lines 378–1016, 639)
viewMode === 'view'   → <WorkOrderDetailFullPage />    (lines 1017–1409, 393)
warna                 → list table                     (inline, ~1990–2261)
```
(31 Dec par line numbers badle hain: agency gate + summary tables se dono
components barhe hain.)

**Routing kyun nahi use ki?** `/work-orders/new` aur `/work-orders/:id` zyada
saaf hota. Lekin `viewMode` state hone se:
- Back karne par list ka scroll/filter state bach jaata hai
- Create form ka draft page change par nahi khota

Qeemat: URL share nahi ho sakta, browser back button kaam nahi karta.

### 8.3a — Data sources (7 queries ek saath)

```js
const { workOrders = [], isLoading, isError, error } = useWorkOrders(queryParams);
const { workOrders: allWorkOrdersForLocks = [] }     = useWorkOrders({});       // ← bina filter
const { contentTypes = [] }                          = useContentTypes();
const { eligibleArticles: eligibleSocialArticles = [] } = useEligibleSocialArticles(activeCreateAgencyId);
const { eligibleShootArticles = [] }                 = useEligibleShootArticles(activeCreateAgencyId);
const { articles = [] }                              = useArticles();
const { agencies = [], isLoading: isLoadingAgencies }= useAgenciesList();
```

**`allWorkOrdersForLocks` kyun alag?**
Filtered list (`queryParams` ke saath) se lock calculate nahi kar sakte — agar
user ne "sirf social_media" filter lagaya hai to shoot ke locks nazar nahi aayenge.
Lock ke liye **saare** WO chahiye, isi liye doosra query `{}` ke saath.

> ⚠️ Iska matlab hai: har page load par poori WO list **do dafa** fetch hoti hai
> (ek filtered, ek poori). Backend par pagination hai nahi, to 500 WO hone par
> yeh do bare payload honge.

### 8.3b — Client-side locking (backend ka mirror)

```js
const articleOrderHistory = useMemo(() => {
  const map = new Map();
  if (!activeCreateAgencyId) return map;
  const sourceOrders = allWorkOrdersForLocks.length ? allWorkOrdersForLocks : workOrders;

  for (const wo of sourceOrders) {
    if (wo.category !== form.category) continue;              // sirf isi category ke
    for (const item of getRowItems(wo)) {
      const artId = item?.articleId || item?.article?.id;
      const key = String(artId);
      const cur = map.get(key) || { hasRejected: false, latestByType: new Map(),
                                    lockedTypeKeys: new Set(), approvedTypeKeys: new Set() };
      if (item?.qaStatus === 'rejected') cur.hasRejected = true;

      const typeKey = String(form.category === 'web_shoot' ? item?.shootType
                                                           : item?.contentTypeId || item?.contentType?.id || '');
      if (typeKey) {
        const prev = cur.latestByType.get(typeKey);
        const curTime  = new Date(item?.updatedAt || item?.createdAt || 0).getTime();
        const prevTime = new Date(prev?.updatedAt || prev?.createdAt || 0).getTime();
        if (!prev || curTime >= prevTime) cur.latestByType.set(typeKey, item);   // ← latest jeetega
      }
      map.set(key, cur);
    }
  }

  // latest status se lock nikalo
  for (const cur of map.values()) {
    const lockedTypeKeys = new Set();
    const approvedTypeKeys = new Set();
    for (const [typeKey, latestItem] of cur.latestByType.entries()) {
      if (latestItem?.qaStatus && latestItem.qaStatus !== 'cancelled') lockedTypeKeys.add(String(typeKey));
      if (latestItem?.qaStatus === 'approved') approvedTypeKeys.add(String(typeKey));
    }
    cur.lockedTypeKeys = lockedTypeKeys;
    cur.approvedTypeKeys = approvedTypeKeys;
  }
  return map;
}, [allWorkOrdersForLocks, workOrders, form.category, activeCreateAgencyId]);
```

**Yeh backend ke `getLatestItemByType()` ka exact mirror hai**
(BACKEND-FLOW Part 8.3b). Bilkul wahi asool:
- Latest item (`updatedAt`, warna `createdAt`) ka status jeetta hai
- `cancelled` → taala khula
- Baaki koi bhi status → taala band

**Mirror kyun chahiye?** Backend 409 ITEM_LOCKED deta hai — lekin woh **submit
ke baad** pata chalta hai. Frontend lock ko **pehle se** dikha deta hai: checkbox
disabled, tooltip "already assigned". Yani user ko 10 items chun kar submit karne
ke baad error nahi milta.

**Ek bara farq:** frontend ka lock `wo.category !== form.category` se filter
hota hai (sirf isi category ke WO dekhta hai). Backend ka lock **category
dekhta hi nahi** — woh `(articleId, contentTypeId)` par hai. Social aur shoot
ke types alag namespaces mein hain, to practically ek hi nateeja aata hai.

**Teen jagah lock enforce hota hai:**
```js
const selectArticleForCategory = (articleId, typeKey) => {
  if (selectedAgency && enabledTypeKeySet.size > 0 && !enabledTypeKeySet.has(String(typeKey))) return;
  if (articleOrderHistory.get(String(articleId))?.lockedTypeKeys?.has(String(typeKey))) return;
  // ...
};
const toggleItemType      = (articleId, typeKey) => { /* bilkul wahi do check */ };
const updateItemTypeField = (articleId, typeKey, field, value) => { /* wahi + field === 'price' → return */ };
```

### 8.3c — Rate card gate (price edit karne ka raasta band hai)

> 🟡 **31 Dec par yeh gate ek level upar chala gaya hai.** Pehle gate sirf
> *type* par tha ("is content type ka rate hai ya nahi"). Ab ek naya,
> **agency-level** gate bhi hai, jo type-level gate se pehle chalta hai:
>
> ```js
> function isAgencyEligibleForCategory(agency, category) {
>     if (!agency || agency.active === false || agency.isActive === false) return false;
>     if (category === 'web_shoot') {
>         return (agency.shootRates || []).some(
>             (r) => normalizeShootTypeKey(r?.shootType) === SHOOT_TYPE_KEY &&
>                    r?.enabled !== false && r?.price != null &&
>                    Number.isFinite(Number(r.price)),
>         );
>     }
>     return (agency.contentRates || []).some(
>         (r) => r?.enabled !== false && r?.price != null &&
>                Number.isFinite(Number(r.price)) &&
>                r?.contentType?.active !== false && Boolean(r?.contentTypeId),
>     );
> }
> ```
>
> **Do naye check jo pehle nahi the:** `Number.isFinite(Number(r.price))` —
> yani `"abc"` ya `NaN` ab rate nahi mana jaata; aur agency ka `active` hona.
>
> **Chaar jagah lagta hai:**
> 1. `eligibleAgenciesForCategory` memo → dropdown se na-eligible agencies gayab
> 2. `handleCreateSubmit` ki **pehli** shart → "Is agency ke liye yeh work order
>    category active/priced nahi hai."
> 3. `hasAgencyRatesForCategory` → "Add Articles" + Submit dono `disabled`
> 4. nayi inline `<Alert>` → agency chunte hi saaf message
>
> **Aur teen jagah fallback band hue** (jahan pehle manual price chal sakti thi):
> ```diff
> - const isRateEnabled = enabledTypeKeySet.size === 0 || enabledTypeKeySet.has(kStr);
> + const isRateEnabled = Boolean(selectedAgency) && enabledTypeKeySet.has(kStr);
>
> - const unitPrice = rateEntry?.price != null ? Number(rateEntry.price) : Number(tRow.price);
> + if (rateEntry?.enabled === false || rateEntry?.price == null) continue;
>
> - const unitPrice = r.unitPrice ?? (Number(tRow.price) || 0);
> + const unitPrice = r.unitPrice ?? 0;
> ```
> Pehla diff khaas ahem hai: `enabledTypeKeySet.size === 0` ka matlab tha
> "agar rate card khaali hai to **sab kuch** khula samjho" — yani khaali rate
> card sab se zyada permissive tha. Ab ulta hai: khaali rate card = kuch nahi
> khulega.
>
> **Magar yaad rahe: yeh sab client par hai.** Backend ke item endpoints
> `strictRates` qubool hi nahi karte (BACKEND-FLOW 14.6), is liye seedha API
> call ab bhi bina rate ke item bana sakta hai. Rule UI mein hai, server mein
> nahi.

```js
const enabledTypeKeysForAgency = useMemo(() => {
  if (!selectedAgency || !isAgencyEligibleForCategory(selectedAgency, form.category)) return [];
  if (form.category === 'web_shoot') {
    return (selectedAgency.shootRates || [])
      .filter(r => r?.enabled !== false && r?.price != null && r?.shootType)
      .map(r => String(r.shootType));
  }
  return (selectedAgency.contentRates || [])
    .filter(r => r?.enabled !== false && r?.price != null && r?.contentType?.active !== false && r?.contentTypeId)
    .map(r => String(r.contentTypeId));
}, [selectedAgency, form.category]);
```

**Yeh backend ke `resolveItemPrice` ke `hasEnabledCardPrice` check ka mirror hai:**
```js
// backend
const hasEnabledCardPrice = rate?.enabled && rate.price !== null && rate.price !== undefined;
// frontend
r?.enabled !== false && r?.price != null
```

> ⚠️ Chhota par ahem farq: backend `rate?.enabled` (truthy) check karta hai,
> frontend `r?.enabled !== false`. Agar `enabled` `undefined` ho to:
> - backend → `false` (card price nahi)
> - frontend → `true` (card price hai, type enabled dikhega)
>
> Practically backend hamesha `enabled` bhejta hai (schema mein `default(false)`),
> to yeh farq abhi nahi dikhta.

**Price field poori tarah locked hai:**
```js
const updateItemTypeField = (articleId, typeKey, field, value) => {
  if (field === 'price') return;                       // ← chup-chaap ignore
  // ...
  price: rate?.enabled !== false && rate?.price != null ? String(rate.price) : cur.price || '',
  priceSource: 'rate_card',
};
```

Yani UI mein price **sirf display** hai, input nahi. Yeh backend ke "card hamesha
jeetta hai" wale asool ka seedha UI translation hai. `priceSource: 'rate_card'`
field bhi hamesha wahi rehta hai — `manual` kabhi set nahi hota.

### 8.3d — WO code generation (do alag tareeqe!)

```js
function getNextWorkOrderCode(workOrders) {
  let maxSeq = 0;
  for (const wo of workOrders || []) {
    const match = String(wo?.workOrderCode || '').trim().toUpperCase().match(/^WO-(\d+)$/);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }
  }
  return `WO-${String(maxSeq + 1).padStart(5, '0')}`;      // WO-00013
}
```

**Backend ka tareeqa bilkul alag hai:**
```js
// backend work-orders.service.js
const code = BigInt('0x' + crypto.randomBytes(4).toString('hex'))
  .toString(36).toUpperCase().padStart(6, '0').slice(-6);
return `WO-${code}`;                                      // WO-1A2B3C
```

Frontend sequential bana kar **bhejta** hai, isi liye codes `WO-00013` jaise
dikhte hain. Agar frontend code na bheje to backend random `WO-1A2B3C` banata.

> ⚠️ Yeh client-side sequence **race-prone** hai: do log ek waqt par create
> karein to dono `WO-00013` bhejenge, aur doosre ko 409 CONFLICT milega.
> Aur woh 409 `createFormError` mein "Work order with code WO-00013 already
> exists" ke taur par dikhega — user ko samajh nahi aayega ke kya karna hai.

### 8.3e — Create flow (sab se ahem: 1 + N requests)

```js
const handleCreateSubmit = async (e) => {
  e.preventDefault();
  // --- VALIDATION (client-side, submit se pehle) ---
  if (!resolvedAgencyId)              return setCreateFormError('Please select an agency.');
  if (checkedArticleIds.length === 0) return setCreateFormError('Check at least one article.');

  const entries = [];
  for (const articleId of checkedArticleIds) {
    const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys || new Set();
    const checkedTypes = Object.entries(itemSelections[articleId]?.types || {})
      .filter(([typeKey, t]) => t.checked && !lockedTypeKeys.has(String(typeKey)));
    if (!checkedTypes.length) return setCreateFormError('Select at least one unlocked content type for every checked article.');

    for (const [typeKey, typeRow] of checkedTypes) {
      if (enabledTypeKeySet.size > 0 && !enabledTypeKeySet.has(String(typeKey)))
        return setCreateFormError('Yeh content type is agency ke liye active nahi hai.');
      if (!typeRow.size.trim()) return setCreateFormError('Enter a shoe size for every ticked content type.');
      const parsedQty = Number(typeRow.qty ?? 1);
      if (isSocial && (!Number.isInteger(parsedQty) || parsedQty < 1))
        return setCreateFormError('Quantity must be a positive integer (1 or more).');
      const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
      if (rate?.enabled === false || rate?.price == null)
        return setCreateFormError('Rate card par yeh content type active/priced nahi hai.');
      entries.push({ articleId, typeKey, ...typeRow, qty: isSocial ? parsedQty : 1,
                     lockedPrice: Number(rate.price) });
    }
  }

  // --- REQUEST 1: khaali work order ---
  const created = await createMutation.mutateAsync({
    ...(codeToSend ? { workOrderCode: codeToSend } : {}),
    articleId: checkedArticleIds[0],     // ← pehla article "primary" ban jaata hai
    agencyId: resolvedAgencyId,
    category: form.category,
    strictRates: true,
  });
  const workOrderId = created?.workOrder?.id ?? created?.id;

  // --- REQUEST 2..N+1: har item alag ---
  for (const entry of entries) {
    const payload = { articleId: entry.articleId, size: entry.size.trim(),
                      color: entry.color.trim() || null, price: entry.lockedPrice, strictRates: true };
    if (isSocial) await addSocialItemMutation.mutateAsync({ workOrderId,
        payload: { ...payload, contentTypeId: entry.typeKey, qty: entry.qty } });
    else          await addShootItemMutation.mutateAsync({ workOrderId,
        payload: { ...payload, shootType: SHOOT_TYPE_KEY } });
  }

  await invalidateWorkOrderQueries();
  // ... optimistic list insert
  setItemSelections({}); setViewMode('list');
};
```

**Yeh "1 + N" pattern ka masla:**

Backend `POST /work-orders` **nested items** accept karta hai
(`socialItems: [...]`, `shootItems: [...]`) aur sab kuch **ek transaction**
mein karta hai (BACKEND-FLOW Part 8.3). Frontend woh raasta use **nahi** karta.

Isi liye agar 5 items mein se 3rd par 409 ITEM_LOCKED aaye to:
- Work order **ban chuka hai**
- 2 items **add ho chuke hain**
- 3 items **nahi hue**
- User ko error dikhta hai, par WO aadha bana hua list mein par hai

`catch` block sirf error dikhata hai aur invalidate karta hai — **koi rollback
nahi, koi retry nahi:**
```js
catch (err) {
  setCreateFormError(extractErrorMessage(err, 'Could not create work order.'));
  await invalidateWorkOrderQueries();
}
```

**Hal:** nested items wala payload use karein — backend woh pehle se support
karta hai, aur woh atomic hai. Yeh sab se bara improvement hai jo is page mein
ho sakta hai.

### ⚠️ `strictRates: true` in requests par bekaar hai (naya finding)

Dono jagah frontend `strictRates: true` bhejta hai:
```js
// REQUEST 1 — POST /work-orders
await createMutation.mutateAsync({ ..., category: form.category, strictRates: true });

// REQUEST 2..N+1 — POST /work-orders/:id/social-items (ya shoot-items)
const payload = { articleId, size, color, price: entry.lockedPrice, strictRates: true };
```

- **Request 1 par** flag backend ke `createWorkOrderSchema` mein mojood hai, par
  us request mein `socialItems`/`shootItems` hain hi nahi — to strict check ke
  liye koi item hi nahi hota. Flag chalta hai, kaam kuch nahi karta.
- **Request 2..N+1 par** backend ke `createSocialItemSchema` /
  `createShootItemSchema` mein `strictRates` naam ka field **hai hi nahi**, aur
  Zod anjaan keys chup-chaap strip kar deta hai → service ko `undefined` milta
  hai → `strict: false` (BACKEND-FLOW Part 14.6).

**Nateeja:** poore create flow mein rate-card ka sakht check (`RATE_DISABLED`)
**kabhi nahi** lagta. Abhi yeh nuqsaan nahi karta kyunke page khud `entries`
banate waqt check kar leta hai:
```js
const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
if (rate?.enabled === false || rate?.price == null)
  return setCreateFormError('Rate card par yeh content type active/priced nahi hai.');
```
Yani **asal rate-card enforcement poori tarah client par hai**, server par nahi.
Agar page khulne ke baad admin woh rate band kar de, to backend 400 dene ke
bajaye frontend ki bheji hui `price` qubool kar lega.

**Hal:** backend ke item schemas mein `strictRates: z.boolean().optional()` add
karein (do line), ya behtar — nested-items wala atomic payload use karein jahan
flag pehle se kaam karta hai.

### 8.3f — QA actions (detail view par)

```js
const activeUpdateMutation = activeViewWo?.category === 'web_shoot'
  ? updateShootItemMutation
  : updateSocialItemMutation;
```

**Approve:**
```js
const handleApproveItem = async (itemId) => {
  setBusyItemId(itemId);
  try {
    await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'approved' } });
    await invalidateWorkOrderQueries();
    appendActionAudit(itemId, 'Approved');
    if (editingItemId === itemId) { setEditingItemId(null); setEditForm(null); }
  } finally { setBusyItemId(null); }
};
```

**Reject (wajah lazmi):**
```js
const confirmRejectItem = async (itemId) => {
  const reason = rejectReason.trim();
  if (!reason) return;                           // ← client-side gate
  setBusyItemId(itemId);
  try {
    await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'rejected', qaNote: reason } });
    await invalidateWorkOrderQueries();
    appendActionAudit(itemId, `Rejected — "${reason}"`);
    setRejectingItemId(null); setRejectReason('');
  } finally { setBusyItemId(null); }
};
```
Yeh backend ke schema `refine` ka mirror hai:
```js
// backend social-items.schema.js
.refine(data => data.qaStatus !== 'rejected' || Boolean(data.qaNote?.trim()),
        { message: 'qaNote is required when rejecting a content type' })
```

**Cancel (optimistic rollback ke saath — poore app mein akela):**
```js
const handleCancelItem = async (itemId) => {
  setBusyItemId(itemId);
  const listKey = activeViewWo?.category === 'web_shoot' ? 'shootItems' : 'socialItems';
  const previousQueries = queryClient.getQueriesData({ queryKey: ['work-orders'] });  // snapshot

  queryClient.setQueriesData({ queryKey: ['work-orders'] }, (old) => {               // optimistic
    if (!Array.isArray(old)) return old;
    return old.map(wo => ({ ...wo,
      [listKey]: wo[listKey]?.map(it => it.id === itemId ? { ...it, qaStatus: 'cancelled' } : it) }));
  });

  try {
    await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'cancelled' } });
    appendActionAudit(itemId, 'Cancelled');
    await invalidateWorkOrderQueries();
  } catch {
    for (const [key, data] of previousQueries) queryClient.setQueryData(key, data);   // ROLLBACK
  } finally { setBusyItemId(null); }
};
```

**Sirf cancel par optimistic kyun?** Kyunke cancel ek "destructive-feeling"
action hai — user ko foran dikhna chahiye ke hua. Approve/reject par
`patchWorkOrderItemInCache` (hook ke andar) pehle se yeh kaam kar deta hai.

> ⚠️ `if (!Array.isArray(old)) return old;` — backend `{ workOrders: [...] }`
> bhejta hai, array nahi. Yani yeh optimistic patch **chalta hi nahi**.
> Rollback bhi kuch rollback nahi karta. Code theek dikhta hai par no-op hai.

### 8.3g — localStorage audit log (client-side only)

```js
const EDIT_AUDIT_STORAGE_KEY   = 'wo_item_edit_audit_v1';
const ACTION_AUDIT_STORAGE_KEY = 'wo_item_action_audit_v1';
const MAX_LOGS_PER_ITEM = 20;
```

```js
const appendActionAudit = (itemId, remark) => {
  const newEntry = {
    id: makeAuditId(itemId),                    // `${itemId}-${crypto.randomUUID()}`
    editedAt: new Date().toISOString(),
    editedBy: user?.name || 'User',
    remark,
  };
  setActionAuditByItemId(prev => mergeItemLogs(prev, { [itemId]: [newEntry] }, MAX_LOGS_PER_ITEM));
};
```

`mergeItemLogs` dedupe karta hai (`entry.id` ya `editedAt+remark` par), latest
pehle sort karta hai, aur har item par 20 entries cap karta hai.
`saveStorageMapMerged` likhne se pehle disk se phir padhta hai aur merge karta
hai — taake do tabs ek doosre ka log na mitayein.

**Yeh kyun hai?** Backend par koi audit-log table nahi
(BACKEND-FLOW Part 14.7). To yeh "kis ne kab kya kiya" ko kam az kam ek browser
mein dikhata hai.

> ⚠️ **Teen bare masle:**
> 1. `const { isAgencyScoped, agencyId, user } = useAuth();` — `AuthContext`
>    mein `user` naam ka kuch hai hi nahi (woh `actor` hai). Yani `user` hamesha
>    `undefined` hai, aur har audit entry `editedBy: 'User'` likhti hai.
>    **Fix:** `actor` destructure karein.
> 2. `EDIT_AUDIT_STORAGE_KEY` ka poora system **dead** hai:
>    `editAuditByItemId` sirf load aur save hota hai, `setEditAuditByItemId`
>    kabhi call nahi hota. (ESLint bhi yahi kehta hai.)
> 3. `editForm` / `setEditForm` state mojood hai par UI mein inline-edit ka koi
>    form nahi — woh feature hata diya gaya aur state reh gayi.
>    (ESLint: `'editForm' is assigned a value but never used`.)

### 8.3h — Derived calculations (backend ke 5 fields ka fallback)

```js
function getWorkOrderTotalAmount(wo) {
  if (wo?.totalAmount != null) {                            // ← pehle server ka
    const parsed = Number(wo.totalAmount);
    if (Number.isFinite(parsed)) return parsed;
  }
  const isSocial = wo?.category !== 'web_shoot';            // ← warna khud gino
  return getRowItems(wo).reduce((sum, it) => sum + getItemLineTotal(it, isSocial), 0);
}
```

Bilkul yahi pattern chaaron ke liye:
`getWorkOrderTotalAmount`, `getWorkOrderRejectedAmount`,
`getWorkOrderApprovedAmount`, `getWorkOrderTotalQty`, aur
`getDerivedWorkOrderStatus`.

**"Server pehle, warna khud gino" ka faida:** jab backend ke naye columns nahi
the tab bhi yeh page chalta tha, aur ab bhi chalta hai. Backward compatible.

**`getDerivedWorkOrderStatus` backend ke `syncWorkOrderSummary` ka mirror hai:**
```js
function getDerivedWorkOrderStatus(wo) {
  const items = getRowItems(wo);
  const activeItems = items.filter(it => it.qaStatus !== 'cancelled');

  if (items.length > 0 && activeItems.length === 0) return 'cancelled';
  if (!items.length) return wo?.status && WO_STATUS_META[wo.status] ? wo.status : 'pending';
  if (activeItems.some(it => it.qaStatus === 'rejected')) return 'delayed';

  const allDone = activeItems.every(it => it.qaStatus === 'approved' || Boolean(it.liveAt || it.postLink));
  return allDone ? 'done' : 'pending';
}
```
Backend ka logic bilkul yahi hai — ek farq ke saath: backend shoot items ke liye
`liveAt || postLink` wala rasta nahi deta (`isShoot ? approved : approved || live`),
frontend dono ke liye ek hi formula use karta hai.

> ⚠️ `getWorkOrderTotalQty` web_shoot ke liye `1` deta hai (`return 1`),
> backend `0` deta hai (`totalQuantity = isShoot ? 0 : ...`). Yani:
> - Server field mojood ho → `0` dikhega
> - Server field na ho → `1` dikhega
> Do alag jawab, ek hi cheez ke liye.

### 8.3i — List view (10 columns)

```
Date | WO # | Type | Agency | Articles Count | Activities
     | WO Total Amount | Approval Amount | Status | Action
```

```js
const getAgencyLabel = (row) => {
  const names = Array.from(new Set(getRowItems(row).map(it => it.agency?.name).filter(Boolean)));
  return names.length === 1 ? names[0]
       : names.length > 1  ? 'Multiple'
       : row?.agency?.name || '—';
};
```
"Multiple" isi liye mumkin hai ke items ki apni `agencyId` hoti hai jo WO se
alag ho sakti hai (agency switch ke adhoore case mein).

**Filters (teen, do jagah lagte hain):**
```js
const queryParams = useMemo(() => {
  const p = {};
  if (search.trim()) p.q = search.trim();
  if (filters.category !== 'all') p.category = filters.category;
  if (filters.qaStatus !== 'all') p.qaStatus = filters.qaStatus;
  return p;
}, [search, filters]);
```
Yeh **server** ko jaate hain. Phir **client par dobara** bhi filter hota hai:
```js
const filteredRows = workOrders.filter((row) => {
  if (filters.category !== 'all' && row.category !== filters.category) return false;
  if (filters.qaStatus !== 'all' && !getRowItems(row).some(it => (it.qaStatus || 'pending') === filters.qaStatus)) return false;
  if (filters.statusChip !== 'all' && getDerivedWorkOrderStatus(row) !== filters.statusChip) return false;
  return true;
});
```

**Do dafa filter kyun?** Backend ka `qaStatus` filter stale `work_orders.qaStatus`
par chalta hai (BACKEND-FLOW Part 14.2b), aur `statusChip` ka backend par koi
filter hai hi nahi. To client par **items** dekh kar dobara filter karna parta
hai. Yani yeh bhi ek backend gap ka workaround hai.

## 8.4 — `SocialMediaTrackerPage` — grid (951 lines)

**Route:** `/social-media-tracker` — **Sidebar mein nahi hai** (Part 3.3).

### Data (ek query, do cheezein)

```js
const { rows = [], columns = [], isLoading, isError, error } = useSocialMediaTracker();
```

```js
// hooks/useSocialMediaTracker.js — poora
const payload = query.data?.data ?? query.data ?? {};
const rows = Array.isArray(payload?.rows) ? payload.rows : [];
const columns = Array.isArray(payload?.columns) ? payload.columns : [];
```

**Columns server se aate hain** — hard-coded nahi, backend ke
`contentTypesByKey` se bante hain (BACKEND-FLOW Part 8.7). Yani naya content
type banate hi woh column khud aa jaata hai.

**Yeh ArticlesPage se bunyadi farq hai:** wahan 4 columns hard-coded hain,
yahan dynamic.

### Grid ka dhancha

```
Article | Web Shoot | AI Shoot | <dynamic content type columns...> | View
```

```js
const totalColumnCount = 3 + columns.length + 1;
const computedMinWidth = COL_WIDTHS.article          // 220
                       + COL_WIDTHS.shoot * 2        // 145 × 2
                       + columns.length * COL_WIDTHS.deliverable   // 155 each
                       + COL_WIDTHS.view;            // 84
```
`minWidth` dynamically calculate hoti hai taake columns zyada hon to table
horizontal scroll kare, squeeze na ho.

### 5 status variants

```js
const STATUS_META = {
  pending:   { label: 'Pending',   bg: tokens.surfaceMuted, color: tokens.inkSoft },
  needs_qa:  { label: 'Needs QA',  bg: tokens.neutralTint,  color: tokens.ink },
  approved:  { label: 'Approved',  bg: tokens.surfaceMuted, color: tokens.ink },
  rejected:  { label: 'Rejected',  bg: tokens.coralTint,    color: tokens.coralText },
  live:      { label: 'Live',      bg: tokens.accent,       color: '#FAFAFA' },
};
```

**Yeh theme tokens use karta hai** (ArticlesPage ke hard-coded hex ke bar-aks).
`live` sab se numaya hai — solid accent background. Business mein "live" hi
final maqsad hai.

> ⚠️ Backend `computeStatus()` ek chhati value bhi bhejta hai: **`cancelled`**
> (BACKEND-FLOW Part 8.7). `STATUS_META` mein uski entry **nahi** hai, to:
> ```js
> const meta = STATUS_META[normalized] || STATUS_META.pending;
> ```
> Cancelled cell **"Pending"** dikhata hai. Yeh ek asal bug hai — cancel kiya
> hua kaam "abhi karna hai" dikhta hai.
> **Fix:** `cancelled: { label: 'Cancelled', bg: tokens.surfaceMuted, color: tokens.inkFaint }`.
>
> **Aur ab yeh aur numaya ho gaya hai:** commit `22702ba` ne `ArticlesPage` aur
> `ArticleDetailDrawer` dono mein cancelled ko theek kar diya (Part 8.1, 8.2) —
> yani ek hi cancelled item ab ArticlesPage par "Cancelled" aur Tracker par
> "Pending" dikhta hai. Do screens, ek hi data, do alag jawab.

### `orderedModalColumns` — detail modal mein active pehle

```js
const orderedModalColumns = useMemo(() => {
  if (!detailsRow) return columns;
  const active = [], inactive = [];
  for (const col of columns) {
    const cell = detailsRow.columns?.[col.key];
    const isActive = Boolean(cell?.itemId) || (cell?.status && cell.status !== 'pending');
    (isActive ? active : inactive).push(col);
  }
  return [...active, ...inactive];
}, [columns, detailsRow]);
```
Modal mein pehle woh deliverables jin par kaam hua, phir khaali wale. Grid mein
order fixed rehta hai (comparison ke liye), modal mein relevance ke hisaab se.

### `isDistinctTimestamp` — ek chhoti par soch-samajh kar banayi gayi cheez

```js
function isDistinctTimestamp(candidateIso, referenceIso) {
  if (!candidateIso) return false;
  if (!referenceIso) return true;
  const a = new Date(candidateIso).getTime(), b = new Date(referenceIso).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return candidateIso !== referenceIso;
  return Math.abs(a - b) > 1000;        // ← 1 second ki tolerance
}
```

**Kyun?** Backend `createdAt` aur `updatedAt` ek hi millisecond par set karta
hai (`@default(now())` + `@updatedAt`). Agar modal "Submitted: 14 Dec 05:00 PM"
aur "Updated: 14 Dec 05:00 PM" dono dikhaye to shor hai. Yeh function 1 second
ke andar wale timestamps ko "wohi" maan kar doosra chhupa deta hai.

### `formatAgencyPoc` — dedupe ke saath

```js
function formatAgencyPoc(agency) {
  const rawParts = [agency?.pocName, agency?.pocPhone].map(v => String(v || '').trim()).filter(Boolean);
  if (rawParts.length === 0) return '—';
  const seen = new Set(), unique = [];
  for (const part of rawParts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) { seen.add(key); unique.push(part); }
  }
  return unique.join(' · ');
}
```
Agar kisi ne galti se `pocName` aur `pocPhone` dono mein phone number daal diya
ho, to woh do dafa na dikhe. Chhoti si defensive cheez.

## 8.5 — `AgenciesPage` — list + form + modal (1425 lines)

### Teen views

```js
const [viewMode, setViewMode] = useState('list');        // 'list' | 'form'
const [viewingAgencyId, setViewingAgencyId] = useState(null);   // detail modal
```

- `list` — table
- `form` — `<AgencyFormView>` (create ya edit)
- detail — `<AgencyDetailModal>` (list ke oopar Dialog)

### Rate card form (is page ka asal dil)

```js
function buildInitialForm(agency = null, contentTypes = []) {
  const shootMap   = new Map((agency?.shootRates   || []).map(i => [i.shootType, i]));
  const contentMap = new Map((agency?.contentRates || []).map(i => [i.contentTypeId, i]));

  const shootRates = SHOOT_OPTIONS.map((opt) => {
    const existing = shootMap.get(opt.shootType);
    const enabled = Boolean(existing?.enabled);
    return { shootType: opt.shootType, label: opt.label, enabled,
             price: enabled && existing?.price != null ? String(existing.price) : '' };
  });

  const contentRates = contentTypes.map((ct) => {
    const existing = contentMap.get(ct.id);
    const enabled = Boolean(existing?.enabled);
    return { contentTypeId: ct.id, key: ct.key, label: ct.label, enabled,
             price: enabled && existing?.price != null ? String(existing.price) : '' };
  });

  return { name, pocName, pocPhone, active, shootRates, contentRates };
}
```

**Teen ahem baatein:**

1. **`contentTypes` se chalta hai, `agency.contentRates` se nahi.**
   Yani form hamesha **saare active content types** dikhata hai — chahe us agency
   ka unke liye rate ho ya na ho. Naya content type banate hi woh har agency ke
   form mein khud aa jaata hai.

2. **Price string mein rakhi jaati hai** (`String(existing.price)`).
   Controlled `<TextField>` ko string chahiye. Number se `value={0}` par field
   khaali dikhta.

3. **`enabled` false to price `''`.**
   Backend bhi yahi karta hai (`enabled ? normalizePrice(...) : null`) —
   BACKEND-FLOW Part 8.9. Mirror.

### Submit — validation + payload

```js
const shootRatesPayload = [];
for (const item of form.shootRates) {
  if (!item.enabled) {
    shootRatesPayload.push({ shootType: item.shootType, enabled: false, price: null });
    continue;                                                   // ← disabled bhi bhejo
  }
  const parsed = Number(item.price);
  if (item.price === '' || !Number.isFinite(parsed) || parsed < 0) {
    setFormError(`Please enter a valid non-negative price for ${item.label}.`);
    return;
  }
  shootRatesPayload.push({ shootType: item.shootType, enabled: true, price: parsed });
}
// contentRates bilkul wahi

const payload = {
  name: trimmedName,
  pocName: form.pocName.trim() || null,
  pocPhone: form.pocPhone.trim() || null,
  active: form.active,
  priceList: { shootRates: shootRatesPayload, contentRates: contentRatesPayload },
};
```

**Disabled rates bhi bhejna zaroori kyun?** Backend `upsert` karta hai, delete
nahi. Agar aap ek rate ko disable karein aur usey payload se nikaal dein, to
backend ko pata hi nahi chalega — purana `enabled: true` DB mein reh jaayega.

**`priceList` wrapper** — backend dono shakalein qubool karta hai
(`payload.priceList?.X ?? payload.X`), yeh naya format use karta hai.

### "Delete" ki jagah toggle

```js
const requestToggleActive = (row) => {
  if (!row?.id || !isAdmin || togglingId) return;
  setPendingStatusChange({ row, nextActive: !getAgencyActiveState(row) });   // confirm dialog
};

const confirmToggleActive = async () => {
  const { row, nextActive } = pendingStatusChange;
  setTogglingId(row.id);
  try {
    await updateMutation.mutateAsync({ id: row.id, payload: { active: nextActive } });
    await queryClient.invalidateQueries({ queryKey: ['agencies'] });
    setPendingStatusChange(null);
  } finally { setTogglingId(null); }
};
```

`agenciesApi.remove` mojood hai par use **nahi** hota — page `PATCH { active }`
use karta hai. Backend ka `DELETE` bhi wahi karta hai (soft delete), to nateeja
ek hi hai. Do raaste, ek manzil.

**Confirm dialog ka pattern** (teen pages mein bilkul yahi):
```js
const [pendingStatusChange, setPendingStatusChange] = useState(null);  // null = dialog band
const [togglingId, setTogglingId] = useState(null);                    // loading
```

### `getAgencyActiveState` — teen shakalein

```js
function getAgencyActiveState(row) {
  if (typeof row.active === 'boolean')   return row.active;
  if (typeof row.isActive === 'boolean') return row.isActive;
  if (typeof row.status === 'string')    return row.status.trim().toLowerCase() !== 'inactive';
  return true;
}
```
Backend hamesha `active` bhejta hai. `isActive` aur `status` kabhi nahi aate.
Defensive coding ki ek aur misaal.

### Masle

> ⚠️ **1. `user` phir se undefined:**
> ```js
> const { isAdmin, user } = useAuth();
> const canViewPricing = Boolean(isAdmin || user?.role === 'admin' || user?.role === 'manager');
> ```
> `AuthContext` `actor` deta hai, `user` nahi. Yani `canViewPricing === isAdmin`.
> Aur `'manager'` role backend ke `Role` enum mein hai hi nahi
> (`admin|editor|viewer`). Do bugs ek line mein.
> **Asar:** editor/viewer kabhi pricing nahi dekhte (shayad yahi irada tha, par
> code kuch aur kehta hai).

> ⚠️ **2. Inline API call:**
> ```js
> const { data: contentTypesData } = useQuery({
>   queryKey: ['content-types', { active: true }],
>   queryFn: () => apiClient.get('/content-types', { active: true }),
>   retry: false,
> });
> ```
> `useContentTypes` hook mojood hai. Aur `?active=true` backend ke
> `listContentTypesQuerySchema` mein hai hi nahi (wahan `includeInactive` hai) —
> Zod usey chup-chaap drop kar deta hai. Yani param bekaar hai (par nuqsaan-deh
> nahi, default already active-only hai).

> ⚠️ **3. ESLint error — setState in effect:**
> ```js
> useEffect(() => {
>   setForm(buildInitialForm(editingAgency, activeContentTypes));
>   setFormError('');
> }, [editingAgency, activeContentTypes]);
> ```
> `activeContentTypes` ek `useMemo` se aata hai jo `contentTypesData` par depend
> karta hai — jab woh query refetch ho, yeh effect chalta hai aur **form reset
> kar deta hai**. Yani agency ka rate card bharte waqt agar content-types query
> background mein refresh ho jaye, to adha bhara form khali ho sakta hai.
> **Fix:** `key={editingAgency?.id ?? 'new'}` form component par, aur effect hata dein.

> ⚠️ **3b. NAYA (31 Dec) — `enabledContentRates` dead par zinda:**
> Detail dialog ke rate chips ab `activeRateChips` (naya array, dialog ke
> header mein) se bante hain. Purana `enabledContentRates` variable line 760
> par ab bhi hai aur **kahin use nahi hota** → ESLint error. Delete kar dena
> chahiye.

> ⚠️ **4. `normalizeWorkOrder` — teesra WO calculation:**
> Is page ka apna 70-line `normalizeWorkOrder()` hai, jo
> `WorkOrdersPage` ke `getWorkOrder*Amount()` aur `ArticleDetailDrawer` ke
> `normalizeWorkOrderItems()` se **teesra** alag implementation hai. Teenon
> ka `derivedStatus` ka formula alag hai:
> ```js
> // AgenciesPage
> counts.rejected > 0 ? 'rejected'
>   : counts.approved === items.length ? 'approved' : 'pending'
> // WorkOrdersPage
> hasRejected ? 'delayed' : allDone ? 'done' : 'pending'
> ```
> Alag labels, alag asool. Ek hi WO teen pages par teen alag status dikha sakta hai.

## 8.6 — `MasterDataPage` + `ContentTypesPage` + `UsersPage`

### `MasterDataPage` — tabs wrapper (90 lines)

```js
const activeTab = useMemo(() => {
  const raw = searchParams.get('tab');
  if (raw === 'users' && isAdmin) return 'users';
  return 'content-types';
}, [searchParams, isAdmin]);

useEffect(() => {
  const raw = searchParams.get('tab');
  if (raw === 'agencies' || (raw === 'users' && !isAdmin)) {
    setSearchParams({ tab: 'content-types' }, { replace: true });
  }
}, [searchParams, isAdmin, setSearchParams]);
```

**`?tab=` URL mein kyun?** Taake `/master-data?tab=users` share ho sake aur
refresh par wahi tab khule. Purane `/users` route ka redirect bhi isi par
landta hai.

`'agencies'` ka sanitize isi liye hai ke pehle Agencies bhi yahan ek tab thi,
ab alag page hai.

```js
{activeTab === 'content-types' && <ContentTypesPage showHeader={false} />}
{activeTab === 'users' && isAdmin && <UsersPage showHeader={false} />}
```

> ⚠️ `showHeader={false}` pass hota hai, par `ContentTypesPage` is prop ko
> accept hi nahi karta (`export default function ContentTypesPage()` — koi
> props nahi). `UsersPage` accept karta hai
> (`function UsersPage({ showHeader = true })`). Yani ContentTypes tab par
> heading do dafa dikhta hai (tabs + page heading), Users tab par ek dafa.

### `ContentTypesPage` (520 lines)

```js
const { contentTypes = [] } = useContentTypes({ includeInactive: true });
```
Admin page hai, to inactive bhi chahiye. Backend `includeInactive` ko sirf admin
ke liye honour karta hai (BACKEND-FLOW Part 9), to non-admin ko active-only
milte — par woh page to pehle hi block hai.

**`key` slugify client par bhi:**
```js
function slugify(label) {
  return label.toLowerCase().trim().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
}
```
**Backend ka transform bilkul yahi hai:**
```js
key: z.string().trim().min(1).max(50)
  .transform(v => v.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''))
```
Exact mirror. Frontend `key` banata hai aur bhejta hai; backend phir se saaf
karta hai (idempotent, to koi farq nahi parta).

**Create par `key` bhejta hai, update par nahi:**
```js
if (editingId) {
  await updateMutation.mutateAsync({ id: editingId, payload: { label, description } });
} else {
  await createMutation.mutateAsync({ key: slugify(label), label, description });
}
```
Yeh backend ke asool ka mirror hai: `updateContentTypeSchema` mein `key` hai hi
nahi (BACKEND-FLOW Part 9).

> ⚠️ ESLint error: `const nextActive = !Boolean(ct.active);` — `no-extra-boolean-cast`.
> `!ct.active` kaafi hai.

### `UsersPage` (763 lines)

**Sab se mukammal client-side validation is page par hai:**
```js
if (name.length < 2)                    return setFormError('Name must be at least 2 characters.');
if (username.length < 2)                return setFormError('Username must be at least 2 characters.');
if (!/^[a-z0-9._-]+$/.test(username))   return setFormError('Username can only contain letters, numbers, ., _, -.');
if (!email)                             return setFormError('Email is required.');
if (password.length < 8)               return setFormError('Password must be at least 8 characters.');
```

**Backend ka `usernameSchema` bilkul yahi hai:**
```js
z.string().trim().min(2).max(50).regex(/^[a-zA-Z0-9._-]+$/).toLowerCase()
```
Regex mein chhota farq hai (backend `A-Z` bhi allow karta hai, frontend pehle
`.toLowerCase()` kar deta hai) — nateeja ek hi.

**Self-deactivation gate — frontend bhi, backend bhi:**
```js
// frontend (do jagah: request + confirm)
if (actor?.id === userRow.id && isActive) return;
if (actor?.id === userRow.id && !nextActive) return;
```
```js
// backend users.service.js
if (actorUserId === targetUserId && active === false) {
  err.code = 'SELF_DEACTIVATION_NOT_ALLOWED';
}
```
Yeh page `actor` theek se destructure karta hai (`const { isAdmin, actor } = useAuth()`)
— WorkOrdersPage aur AgenciesPage ke bar-aks.

**`agencyId` ka role gate:**
```js
agencyId: form.role === 'admin' ? null : form.agencyId || null
```
Backend bhi yahi karta hai:
```js
agencyId: input.role === 'admin' ? null : (input.agencyId ?? null)
```
Mirror.

---

# PART 9 — BACKEND CONTRACT MAP

Har endpoint → kaun bulata hai → kahan dikhta hai.

| Endpoint | API fn | Hook | Page |
|---|---|---|---|
| `POST /auth/login` | `authApi.login` | — (direct) | LoginPage |
| `GET /auth/me` | `authApi.me` | — | ⚠️ **backend par nahi, kahin use nahi** |
| `GET /articles` | `articlesApi.list` | `useArticles` | ArticlesPage, WorkOrdersPage — ⚠️ **hamesha bina params**, yani server ke `q`/`vendor`/`overallStatus` filters kabhi use nahi hote |
| `GET /articles/:id` | `articlesApi.getById` | `useArticleDetail`*, Drawer | ArticleDetailDrawer |
| `POST /articles` | `articlesApi.create` | `useCreateArticle` | ArticlesPage (dialog) |
| `PATCH /articles/:id` | `articlesApi.update` | `useUpdateArticleStep`, Drawer | ArticleDetailDrawer (Mark Done) |
| `DELETE /articles/:id` | — | — | ⚠️ frontend se kabhi nahi |
| `GET /users` | `usersApi.list` | `useUsers` | UsersPage |
| `POST /users` | `usersApi.create` | `useCreateUser` | UsersPage dialog |
| `PATCH /users/:id/status` | `usersApi.updateStatus` | `useUpdateUserStatus` | UsersPage toggle |
| `GET /agencies` | `agenciesApi.list` | `useAgencies`, `useAgenciesList` | Agencies, WorkOrders, Users |
| `GET /agencies/:id` | `agenciesApi.getById` | — | ⚠️ use nahi hota (list se nikalta hai) |
| `POST /agencies` | `agenciesApi.create` | `useCreateAgency` | AgenciesPage form |
| `PATCH /agencies/:id` | `agenciesApi.update` | `useUpdateAgency` | AgenciesPage (form + toggle) |
| `DELETE /agencies/:id` | `agenciesApi.remove` | — | ⚠️ use nahi hota |
| `GET /content-types` | `workOrdersApi.getContentTypes` | `useContentTypes` + AgenciesPage inline | ContentTypes, WorkOrders, Agencies |
| `POST /content-types` | `workOrdersApi.createContentType` | `useCreateContentType` | ContentTypesPage |
| `PATCH /content-types/:id` | `workOrdersApi.updateContentType` | `useUpdateContentType` | ContentTypesPage |
| `GET /work-orders` | `workOrdersApi.list` | `useWorkOrders` | WorkOrders, Agencies, Drawer |
| `GET /work-orders/:id` | `workOrdersApi.getById` | — | ⚠️ use nahi hota (list se nikalta hai) |
| `POST /work-orders` | `workOrdersApi.create` | `useCreateWorkOrder` | WorkOrdersPage create |
| `PATCH /work-orders/:id` | `workOrdersApi.update` / `switchAgency` | `useUpdateWorkOrder` | ⚠️ hook hai, page se call nahi |
| `DELETE /work-orders/:id` | `workOrdersApi.remove` | — | ⚠️ use nahi hota |
| `GET /work-orders/social/eligible-articles` | `getEligibleSocialArticles` | `useEligibleSocialArticles` | WorkOrders create |
| `POST /work-orders/:id/social-items` | `addSocialItem` | `useAddSocialItem` | WorkOrders create |
| `PATCH /work-orders/social-items/:itemId` | `updateSocialItem` | `useUpdateSocialItem` | WorkOrders detail (QA) |
| `DELETE /work-orders/social-items/:itemId` | `removeSocialItem` | `useRemoveSocialItem` | ⚠️ hook hai, page se call nahi |
| `GET /work-orders/webshoot/eligible-articles` | `getEligibleShootArticles` | `useEligibleShootArticles` | WorkOrders create |
| `POST /work-orders/:id/shoot-items` | `addShootItem` | `useAddShootItem` | WorkOrders create |
| `PATCH /work-orders/shoot-items/:itemId` | `updateShootItem` | `useUpdateShootItem` | WorkOrders detail (QA) |
| `DELETE /work-orders/shoot-items/:itemId` | `removeShootItem` | `useRemoveShootItem` | ⚠️ hook hai, page se call nahi |
| `GET /social-media-tracker` | `socialMediaTrackerApi.list` | `useSocialMediaTracker` | Tracker, ArticlesPage |
| `GET /work-orders/:id/social-items` | — | — | ⚠️ backend par hai, frontend use nahi karta |
| `GET /work-orders/:id/shoot-items` | — | — | ⚠️ backend par hai, frontend use nahi karta |
| `GET /health`, `/health/ready` | — | — | monitoring ke liye |

\* `useArticleDetail` hook mojood hai par kahin import nahi hota.

**Khulasa:**
- Frontend **items ko kabhi delete nahi karta** — cancel (`qaStatus: 'cancelled'`)
  karta hai. Yeh business asool ka seedha UI hai: history mitti nahi, band hoti hai.
- Frontend `GET /:id` endpoints use nahi karta (articles ke ilawa) — list se
  `find()` kar leta hai, kyunke list pehle se cache mein hoti hai.
- `GET /work-orders/:id/social-items` kabhi use nahi hota kyunke items
  `GET /work-orders` ke response mein pehle se nested aate hain.

### ⚠️ Server-side filtering ka bara khalaa (31 Dec par confirm kiya gaya)

Backend ne `GET /articles` par filters banaye hain (`overallStatus`, `vendor`,
`q`, aur 4 classification filters). Frontend **ek bhi use nahi karta**:

```js
// ArticlesPage.jsx
const { articles = [] } = useArticles();          // koi params nahi

const filteredArticles = useMemo(() => {          // sab kuch browser mein
    const q = search.trim().toLowerCase();
    if (!q) return combinedArticles;
    return combinedArticles.filter((a) => [
        a.skuCode, a.name, a.articleCode, a.articleColor,
        a.articleDepartment, a.articleClass, a.articleSubclass, a.articleType,
    ].some((val) => String(val || '').toLowerCase().includes(q)));
}, [combinedArticles, search]);
```

| | Backend `?q=` | Frontend search box |
|---|---|---|
| Kahan chalta | SQL (9 `ILIKE`) | browser memory |
| Columns | 9 (`vendor` samet) | 8 (`vendor` **nahi**) |
| Pagination | ❌ koi nahi | client-side `slice()` |
| Asal app mein | ❌ kabhi nahi | ✅ hamesha |

**Asar:** har page load par **saare** articles (poore `articleSelect` ke saath —
jis mein har article ke shoot + social items bhi nested hain) ek saath aate
hain. 200–300 SKU tak theek hai; us ke baad yeh pehla scale problem hai. Isi
tarah `useWorkOrders({})` bhi ek **doosri, poori** work-order list laata hai
sirf item-locks calculate karne ke liye (Part 8.3b).

> **Faisla jo lena hoga:** ya to server-side filtering + pagination par jaana
> hoga (phir `combineArticlesWithSocial` aur client-side locking dono ko badalna
> parega), ya saaf likh dena hoga ke yeh app chhote dataset ke liye hai.
> Abhi dono taraf code likha hua hai aur sirf ek chal raha hai.

---

# PART 10 — DUPLICATED LOGIC (sab se bara structural risk)

## 10.1 — Kyun duplicate hai

Frontend ko do cheezein chahiyein jo backend bhi karta hai:
1. **Preview** — submit se pehle price/total dikhana
2. **Pre-validation** — locked items ko disable karna taake 409 na aaye

Dono ka matlab hai: backend ka logic client par dobara likhna.

## 10.2 — Poori list

| Logic | Backend | Frontend | Match? |
|---|---|---|---|
| `buildAgencyRateMaps` | `work-orders-pricing.js` | `hooks/useWorkOrders.js` | ✅ exact |
| Rate card "enabled + priced" check | `resolveItemPrice` | `enabledTypeKeysForAgency` | ⚠️ `enabled` undefined par alag |
| `getLatestItemByType` (lock) | `work-orders.repository.js` | `articleOrderHistory` | ✅ same asool |
| Lock asool (`!== cancelled`) | 5 services | 3 handlers | ✅ |
| WO status derive | `syncWorkOrderSummary` | `getDerivedWorkOrderStatus` | ⚠️ shoot ke liye alag |
| WO totals | `syncWorkOrderSummary` | `getWorkOrder*Amount` | ✅ (server field pehle) |
| WO quantity | `syncWorkOrderSummary` (shoot = 0) | `getWorkOrderTotalQty` (shoot = **1**) | ❌ **alag** |
| WO status (teesri shakal) | — | `AgenciesPage.normalizeWorkOrder` | ❌ **alag labels** |
| WO status (chauthi shakal) | — | `Drawer.normalizeWorkOrderItems` | ❌ **alag** |
| Line total (`qty × price`) | `calculateLineTotal` | `getItemLineTotal` | ✅ |
| `isAgencyScopedUser` | `work-orders.service.js` | `AuthContext.isAgencyScoped` | ✅ exact |
| Content type `key` slugify | `content-types.schema.js` | `ContentTypesPage.slugify` | ✅ exact |
| Username regex | `users.schema.js` | `UsersPage.handleSubmit` | ✅ (case ka chhota farq) |
| Self-deactivation gate | `users.service.js` | `UsersPage` (2 jagah) | ✅ |
| `qaNote` reject par lazmi | `social/shoot-items.schema.js` | `confirmRejectItem` | ✅ |
| Article step 6 gate | `articles.service.js` | ⚠️ frontend par **nahi** | — |
| `agencyId` admin par null | `users.service.js` | `UsersPage.handleSubmit` | ✅ |
| **Rate-card enforcement (strict)** | `resolveItemPrice({ strict })` — item endpoints par flag strip | `handleCreateSubmit` ka `rate?.price == null` check | ❌ **sirf frontend par chalta hai** |
| **Agency category eligibility** (31 Dec) | ❌ backend par hai hi nahi | `isAgencyEligibleForCategory` (4 jagah) | ❌ **sirf frontend** — poora naya rule, server bekhabar |
| Shoot type alias (`web_shoot` → `web_and_ai_shoot`) | `SHOOT_TYPE_ALIAS_MAP` + zod `preprocess` (sirf **agencies** module) | `normalizeShootTypeKey` (WorkOrdersPage) | ⚠️ backend par yeh alias **items** par nahi lagta — isi liye seed tuta hua hai (BACKEND-FLOW 14.10) |
| Classification field normalize (trim, `''`→`null`) | `optionalClassificationFieldSchema` + `normalizeNullableString` | `handleCreateSubmit` ka `if (trimmed)` | ✅ nateeja ek hi (frontend khaali bhejta hi nahi) |
| Article search | `buildWhereClause` ka `q` — 9 columns, SQL | `filteredArticles` memo — 8 fields, memory | ❌ **alag columns, alag jagah; backend wala kabhi chalta hi nahi** |

**Aur ek:** cancelled/rejected ka label ab teen jagah alag-alag banta hai —
`ArticlesPage.findSocialCell` (Cancelled + Rejected, dono grey),
`Drawer.normalizeWorkOrderItems` (Rejected / Cancelled / Completed / In Progress),
aur `SocialMediaTrackerPage.STATUS_META` (jahan `cancelled` hai hi nahi).
Pehli do `22702ba` mein theek hui, teesri reh gayi.

**Sab se khatarnaak chaar:**
1. **WO status ke 4 implementations** (backend + 3 pages) — teen alag label sets
2. **`totalQuantity` shoot ke liye 0 vs 1** — seedha ghalat number
3. **`cancelled` status tracker par handle nahi** — Pending dikhata hai
4. **Do business rules sirf client par hain** — `strictRates` ka asar (purana)
   aur `isAgencyEligibleForCategory` (31 Dec ka naya). Dono soch-samajh kar
   banaye gaye asool hain, magar dono ko server ignore karta hai. Jo asool
   sirf UI mein ho, woh asool nahi — woh suggestion hai.

## 10.3 — Behtar raasta

**Choti fix:** ek `src/utils/workOrderDerive.js` banayein jisme ek hi
`deriveWorkOrderStatus()` aur `deriveWorkOrderTotals()` ho, aur teenon pages
wahi import karein. Backend ke `syncWorkOrderSummary` se exact mirror rakhein,
aur file ke top par comment mein likh dein ke "yeh backend ka mirror hai, dono
saath badlein".

**Behtar fix:** backend ab `status`, `totalAmount`, `totalQuantity`,
`rejectedAmount`, `approvedAmount` **sab bhejta hai**. Frontend ka derive-logic
sirf fallback ke liye chahiye. Agar yeh maan liya jaye ke server hamesha yeh
fields bhejta hai, to teenon implementations delete ho sakti hain aur sirf
`wo.status` / `wo.approvedAmount` padha jaye.

---

# PART 11 — REFERENCE

## 11.1 — Env variables

```
frontend/.env
VITE_API_BASE_URL=http://217.216.77.66:5000/api/v1
```
Sirf ek. Build time par inline ho jaata hai. `VITE_` prefix lazmi hai (Vite
sirf usi prefix wale vars expose karta hai).

## 11.2 — localStorage keys

| Key | Kahan se | Kya |
|---|---|---|
| `sku_tracker_token` | `AuthContext` | JWT string |
| `sku_tracker_actor` | `AuthContext` | `{ id, username, email, name, role, agencyId }` JSON |
| `wo_item_action_audit_v1` | `WorkOrdersPage` | `{ [itemId]: [{ id, editedAt, editedBy, remark }] }` — ⚠️ **likha jaata hai, dikhaya kabhi nahi** |
| `wo_item_edit_audit_v1` | `WorkOrdersPage` | ⚠️ load + save hota hai, par `setEditAuditByItemId` kabhi call hi nahi hota (ESLint error) — yani hamesha khaali `{}` |

### ⚠️ Audit log ka poora sach (31 Dec par trace kiya gaya)

```
appendActionAudit(itemId, remark)      ← 3 jagah se bulaya jaata hai:
   • handleApproveItem   → "Approved"
   • confirmRejectItem   → `Rejected — "<reason>"`
   • handleCancelItem    → "Cancelled"
        ↓
setActionAuditByItemId(...)            ← state badalta hai
        ↓
useEffect → saveStorageMapMerged(...)  ← localStorage mein likh jaata hai
        ↓
            ???                        ← render karne wali KOI line nahi
```

Poore 2261 lines mein `actionAuditByItemId` sirf **do** jagah hai: declare, aur
`useEffect` ki dependency. JSX mein kahin nahi. `editAuditByItemId` ka haal aur
bura hai — `setEditAuditByItemId` kabhi call hi nahi hota.

**Teen asar:**
1. Har user ke browser mein data jama ho raha hai jo koi dekh nahi sakta
   (`MAX_LOGS_PER_ITEM = 20` per item, bina kisi global limit ke)
2. `editedBy` hamesha `'User'` hai — kyunke `useAuth()` se `user` destructure
   hua hai, jab ke context `actor` deta hai (bug #1)
3. Yeh audit **per-browser** hai, per-user nahi — doosre device par kuch nahi
   dikhega, aur ek hi computer par do log ka audit mix ho jaayega

**Faisla lena hoga:** ya to ek `<AuditTrail>` panel banao (data pehle se
mojood hai), ya yeh poora system hata do aur backend par asal audit table
banao (BACKEND-FLOW 14.12 — "audit log table" wahan bhi missing list mein hai).

## 11.3 — Commands

```bash
cd frontend
npm run dev       # vite dev server, port 5180 (strictPort: true)
npm run build     # production build → dist/
npm run preview   # built app ko locally serve karo
npm run lint      # eslint
```

**`strictPort: true` kyun?** Agar 5180 busy ho to Vite doosra port nahi lega,
error dega. Faida: backend ka `CORS_ORIGINS` fix reh sakta hai.

**Build ke baad `dist/` backend serve karta hai:**
```js
// backend/src/app.js
const distPath = path.resolve(__dirname, '../../frontend/dist');
app.use(express.static(distPath));
```
Yani `npm run build` chalaye bina backend start karne par har non-API route par
`ENOENT` aayega.

## 11.4 — Build ka current size

```
dist/index.html                  0.73 kB  (gzip   0.42 kB)
dist/assets/index-BeY046Sj.js  797.43 kB  (gzip 235.74 kB)
```
3233 modules, 3.75 seconds (31 Dec par chalaya; Vite 8.4.1).

**Teen round ka size:**

| Round | Bundle | gzip | Modules |
|---|---|---|---|
| 22 Dec | 793.40 kB | 234.98 kB | 3233 |
| 29 Dec | 792.57 kB | 234.85 kB | 3233 |
| **31 Dec** | **797.43 kB** | **235.74 kB** | 3233 |

Module count teen round se bilkul same hai — yani koi nayi dependency nahi aayi,
sirf mojooda files mein code barha (+801 lines source, +4.9 kB bundle).

> ⚠️ Ek hi ~797 KB chunk. Vite khud warn karta hai (`chunks are larger than
> 500 kB`). Wajah: MUI poora, aur `App.jsx` mein saare pages **static imports**
> hain. `React.lazy()` + dynamic `import()` se har page apna chunk ban jaata —
> pehla load bohot halka ho jaata. Khaas kar `WorkOrdersPage` (2261 lines) aur
> `AgenciesPage` (1425) ko lazy karna sab se zyada faida dega, kyunke landing
> page `/articles` hai aur un dono ki zaroorat foran nahi hoti.

## 11.5 — Mutation state ka pattern (har page mein)

```js
const mutation = useCreateX();

<Button disabled={mutation.isPending}>
  {mutation.isPending ? 'Saving...' : 'Create'}
</Button>

{mutation.error && <Alert severity="error">{mutation.error.message}</Alert>}
```

Aur jahan **ek row** busy honi hai, wahan alag state:
```js
const [togglingId, setTogglingId] = useState(null);   // AgenciesPage, ContentTypes, Users
const [busyItemId, setBusyItemId] = useState(null);   // WorkOrdersPage
```
`mutation.isPending` poore page ko busy batata hai; `togglingId` sirf us ek row
ko. Isi liye dono chahiye.

---

# PART 12 — JO ABHI THEEK NAHI (imandari se)

## 12.1 — ESLint ka current output (9 errors, 1 warning — 31 Dec par chalaya)

```
src/components/ArticleDetailDrawer.jsx
  358:7   error    'socialGridSx' is assigned a value but never used
                   ↳ NAYA (31 Dec) — 4-column grid banaya, use kabhi nahi hua
  423:11  warning  'fallbackList' conditional could make useMemo deps change every render
                   react-hooks/exhaustive-deps

src/context/AuthContext.jsx
  71:17  error  Fast refresh only works when a file only exports components
                react-refresh/only-export-components
                ↳ `useAuth` isi file se export hota hai. Fix: alag file mein nikaalein.

src/layout/Sidebar.jsx
  13:8  error  'Inventory2Icon' is defined but never used
  15:8  error  'SchemaIcon' is defined but never used
                ↳ nav items badalne ke baad purane icons reh gaye

src/pages/AgenciesPage.jsx
  252:9   error  Calling setState synchronously within an effect
                 react-hooks/set-state-in-effect
                 ↳ Part 8.5 masla #3 — form reset ho sakta hai
  760:11  error  'enabledContentRates' is assigned a value but never used
                 ↳ NAYA (31 Dec) — rate chips `activeRateChips` mein move hue,
                   purana variable reh gaya

src/pages/ContentTypesPage.jsx
  134:29  error  Redundant Boolean call  (no-extra-boolean-cast)

src/pages/WorkOrdersPage.jsx
  1431:12  error  'editForm' is assigned a value but never used
  1433:31  error  'setEditAuditByItemId' is assigned a value but never used
```

### Pichle round se farq

| | 29 Dec | 31 Dec |
|---|---|---|
| Errors | 8 | **9** |
| Warnings | 1 | 1 |
| Theek hua | — | `WorkOrdersPage` ka `totalQty` (summary `<Table>` mein move hone se) |
| Naya aaya | — | `socialGridSx`, `enabledContentRates` |

Teenon naye/purane "unused" errors ka ek hi pattern hai: **UI refactor hua,
purana variable delete karna bhool gaye.** Yeh chhoti baat lagti hai, magar in
teenon jagah woh variable kisi **adhoore feature** ki nishani hai (Part 12.2
bug #18 — inline item edit).

## 12.2 — Asal bugs (code se sabit)

| # | Bug | Kahan | Asar |
|---|---|---|---|
| 1 | `useAuth()` se `user` destructure (woh `actor` hai) | `WorkOrdersPage:1411`, `AgenciesPage:918` | audit log mein naam nahi; `canViewPricing` sirf `isAdmin`. (`UsersPage` sahi `actor` use karta hai — yani pattern maloom hai, bas do jagah ghalat hai) |
| 2 | `STATUS_META` mein `cancelled` nahi | `SocialMediaTrackerPage:43` | cancelled cell **"Pending"** dikhata hai (ArticlesPage + Drawer par yeh `22702ba` mein theek ho gaya, Tracker reh gaya) |
| 3 | Optimistic patch array check galat | `WorkOrdersPage.handleCancelItem` | patch aur rollback dono no-op |
| 4 | `getWorkOrderTotalQty` shoot par `1` deta hai | `WorkOrdersPage:281` | backend `0` deta hai — do alag number |
| 5 | `articlesApi.updateStep` mojood nahi | `ArticleDetailDrawer:~400` | pehla `if` hamesha false (dead branch) |
| 6 | `authApi.me()` — backend par route nahi | `auth.api.js:6` | dead code |
| ~~7~~ | ~~Debug `console.log` production mein~~ | ~~`ArticlesPage:610–612`~~ | ✅ **THEEK HO GAYA** — commit `7d8a186` mein nikaal diya gaya |
| 8 | `showHeader` prop ContentTypesPage accept nahi karta | `MasterDataPage:86` | ContentTypes tab par double heading |
| 9 | Client-side WO code sequence race-prone | `WorkOrdersPage.getNextWorkOrderCode` | do log ek saath → 409 CONFLICT |
| 10 | `'manager'` role jo exist hi nahi karta | `AgenciesPage.canViewPricing` | dead condition |
| 11 | `pageTitle` prop Navbar ko kabhi pass nahi hota | `SpaLayout` → `Navbar` | title hamesha "SKU Media Tracker" |
| 12 | `Sidebar` ka `adminOnly` filter bekaar | `Sidebar:38` | koi item par flag set nahi |
| 13 | **`subtitle` prop kahin render hi nahi hota** | `PageHeaderBanner({ title, action })` vs 7 call sites | 6 pages apna subtitle likhte hain (Articles, WorkOrders, Agencies ×2, ContentTypes, Users, Tracker) — screen par ek bhi nahi dikhta |
| 14 | **`strictRates: true` item requests par strip ho jaata hai** | `WorkOrdersPage.handleCreateSubmit` → backend item schemas | rate-card enforcement sirf client par; server par `RATE_DISABLED` kabhi nahi (Part 8.3e) |
| 15 | 🔴 **NAYA — `overallStatus === 'done'` wali har shart murda hai** | `ArticlesPage.NeedsAction`, aur jahan bhi yeh check ho | Step 1 + Step 4 UI se hat gaye, par backend `deriveOverallStatus` abhi bhi 6 steps ginta hai → `overallStatus` hamesha `'pending'`. `GET /articles?overallStatus=done` bhi hamesha khaali (BACKEND-FLOW 14.8) |
| 16 | 🔴 **NAYA — grid ki widths 104% jama hoti hain** | `ArticlesPage:573–586` | `tableLayout: 'fixed'` bacha leta hai, par likhi gayi nisbat nahi milti |
| 17 | **`step1`/`step4` ka comment-shuda code do files mein para hai** | `ArticlesPage:69–70, 97–105, 123–131`, `ArticleDetailDrawer:35–41, 56–62` | 5 comment blocks. Backend mein 3 aur (BACKEND-FLOW 14.7). Wapas lagana ho to **aath** jagah ek saath kholni hongi — warna adhoora gate har web_shoot WO ko 400 de dega |
| 18 | 🔴 **NAYA — item ka inline edit feature aadha bana hua hai** | `WorkOrdersPage:1430–1431` | `editingItemId` sirf `null` set hota hai (teen jagah), `editForm` **kabhi parha nahi jaata**, aur koi "save edit" handler file mein hai hi nahi. Yani detail page par item ki size/color/qty badalne ka raasta **mojood nahi** — halaanke backend `PATCH /work-orders/social-items/:itemId` poora support karta hai |
| 19 | 🔴 **NAYA — audit log sirf likha jaata hai, dikhaya kabhi nahi** | `WorkOrdersPage:1433–1457` | `actionAuditByItemId` har Approve/Reject/Cancel par barhta hai aur `localStorage` (`wo_item_action_audit_v1`) mein save hota hai — magar poore JSX mein use **render karne wali ek line bhi nahi**. `editAuditByItemId` to likha bhi nahi jaata (`setEditAuditByItemId` unused), bas disk par save hota rehta hai. Har user ke browser mein data jama ho raha hai jo koi dekh hi nahi sakta (har item par max 20 entries) |
| 20 | 🔴 **NAYA — classification fields sirf create par set ho sakte hain** | `ArticleDetailDrawer.updateStepMutation` | Drawer in cheh fields ko **dikhata** hai, magar `handleMarkDone` sirf step flags bhejta hai. Backend `PATCH` inhein qubool karta hai. Yani SKU banne ke baad Color/Department/Class badalna UI se **mumkin nahi** |
| 21 | 🔴 **NAYA — `name` ab kisi form mein nahi, aur grid se bhi hat gaya** | `ArticlesPage.INITIAL_FORM`, grid ka pehla column | naye SKU ka `name` hamesha `null`; purane SKU ka `name` ab grid par nazar nahi aata (sirf Drawer header mein). `vendor` ka bhi yahi haal — woh kabhi UI mein tha hi nahi, magar backend uspar filter deta hai |
| 22 | **`SocialMediaTrackerPage` ka koi sidebar link nahi** | `Sidebar.NAV_ITEMS` | route `/social-media-tracker` mojood hai aur chalta hai, magar sidebar ka "Social Media Tracker" link `/articles` par jaata hai. Us page tak pahunchne ka akela raasta URL type karna hai |

## 12.3 — Structural debt

**1. `WorkOrdersPage.jsx` 2080 lines mein 3 screens.**
`WorkOrderCreateFullPage` (577) aur `WorkOrderDetailFullPage` (330) alag files
mein hone chahiyein. Abhi 29 props ek component ko pass hote hain.

**2. "1 + N" create pattern (Part 8.3e).**
Sab se bara functional masla. Backend nested items support karta hai aur atomic
hai — frontend woh raasta use kare.

**3. `DataTable` aur `FilterBar` kahin use nahi hote.**
240 lines dead code, aur 6 pages mein 6 alag table implementations.

**4. WO derive logic ki 4 copies (Part 10.2).**

**5. Font chaos (Part 7.2).**
Theme Calibri, HTML Poppins load karta hai, WorkOrdersPage Inter mangta hai
(jo load hi nahi hoti), headings inline Cormorant Garamond.

**6. Status rang do nizaam mein.**
ArticlesPage hard-coded Material green/orange, Tracker theme tokens.

**7. Hard-coded API IP `.env` mein committed.**
Backend hi frontend serve karta hai, to relative `/api/v1` kaafi hota.

**8. Ek 793 KB chunk, code splitting nahi.**

**9. ArticlesPage ke 4 social columns hard-coded.**
Naya content type grid mein dikhega hi nahi (Tracker page par dikhega).

**10. `useArticleDetail.js` dead file** (45 lines) — Drawer apna likhta hai.

## 12.4 — Jo bilkul mojood nahi

- **Koi test nahi** — na unit, na component, na e2e. (Backend par 7 hain.)
- **Error boundary nahi** — kisi page mein render error poora app safed kar dega.
- **Pagination server-side nahi** — har page poori list fetch kar ke client par
  slice karta hai. 1000 articles par yeh toot jaayega.
- **Optimistic updates sirf 3 jagah** (2 item patch + 1 cancel, jisme se 1 no-op hai).
- **Accessibility pure nahi** — `StatusToggle` mein `role="switch"` + `aria-checked`
  hai (achha), par tables mein `aria-label`/`scope` nahi.
- **`socialColumns` grid mein use nahi** (sirf Drawer ko pass hote hain).
- **Koi `loading.jsx` / Suspense boundary nahi** — har page apna
  "Loading..." text likhta hai.
- **Dark mode nahi** — `tokens` static hain, theme-aware nahi.

---

# EK SAFHE KA KHULASA

```
STACK
  React 19 + Vite 8 + MUI 9 + React Query 5 + React Router 7
  Koi TypeScript, koi test, koi client-state library nahi.

LAYERS
  page → hook → api → client.js → fetch
  Server state = React Query.  UI state = useState.  Bas.

BOOT
  main.jsx → App.jsx
    QueryClient → Theme → CssBaseline → Auth → Router
    (Auth router se BAHAR — logout par tree unmount na ho)

AUTH
  login → { accessToken, user } → localStorage + state
  AuthContext → configureApiClient({ tokenGetter, unauthorizedHandler })
  401 kahin bhi → onUnauthorized() → logout → /login

ROUTING
  ProtectedRoute (guard, bina path ke)
    └── SpaLayout (shell, bina path ke)
          └── 6 pages
  Role gate har page ke andar inline (`if (!isAdmin) return <Alert/>`)

REACT QUERY
  retry: 1,  refetchOnWindowFocus: false   (data-entry app hai, dashboard nahi)
  13 query keys.  Har mutation apne mutaliq keys invalidate karti hai.
  2 mutations cache patch bhi karti hain (QA ka foran feedback).

SAB SE BARI 3 CHEEZEIN JO SAMAJHNI HAIN
  1. articleOrderHistory  — backend ke item-lock ka client mirror
                            (locked checkbox, 409 se pehle hi rok)
  2. combineArticlesWithSocial — do API (articles + tracker) ko jorna
  3. "1 + N" create        — POST /work-orders phir N × POST items
                            ⚠️ atomic nahi; backend nested payload leta hai

ARTICLE GRID (31 Dec ke baad — 9 columns)
  Article Name | Production Received | Web & AI Shoot | Live on Shopify
               | Reel | Story | Post | Carousel | View

  Pehla column:  SKU code  +  articleDepartment   (pehle 'name' tha)
  Step tarteeb:  Production PEHLE (31 Dec se), requiresShootDone: false
  "Sample Received" (step1) aur "Sample Returned" (step4) comment ho chuke:
  ArticlesPage ke ARTICLE_STEPS + MANUAL_STEP_KEYS, aur Drawer ke STEPS_SUMMARY.
  Backend ne bhi isi waqt step1 ka gate hata diya (BACKEND-FLOW 14.7).

ARTICLE KE 6 NAYE FIELDS (31 Dec)
  articleCode, articleColor, articleDepartment,
  articleClass, articleSubclass, articleType
    Create dialog:  5 (articleCode nahi)       → bhara ja sakta hai
    Drawer:         6                          → sirf DIKHTA hai, edit nahi
    Grid:           sirf articleDepartment
    Client search:  8 fields (6 + skuCode + name)
    name / vendor:  ab kisi form mein nahi

SAB SE BARE 6 MASLE
  1. `user` vs `actor` (WorkOrdersPage + AgenciesPage) — audit naam + pricing
     gate toota hua. UsersPage sahi hai, yani pattern maloom hai.
  2. Tracker par `cancelled` → "Pending" dikhta hai
     (ArticlesPage aur Drawer par yeh 29 Dec ko theek ho gaya, Tracker reh gaya)
  3. WO status/totals ke 4 alag implementations (3 frontend + 1 backend)
  4. `strictRates` item requests par strip ho jaata hai → rate-card ka
     enforcement sirf client par hai, server par nahi.
     (31 Dec ne client ka gate aur sakht kiya — `isAgencyEligibleForCategory` —
      magar server ab bhi khula hai)
  5. overallStatus kabhi 'done' nahi hota — UI se 2 steps hata diye, par
     backend ka deriveOverallStatus abhi bhi 6 ginta hai (BACKEND-FLOW 14.8)
  6. Server-side filtering/pagination kabhi use nahi hoti — har load par
     saare articles + do dafa saare work orders aate hain (Part 9)

ADHOORE FEATURES JO CODE MEIN PARE HAIN
  • Item ka inline edit      — editForm likha gaya, parha kabhi nahi
  • Audit log                — localStorage mein save, screen par kabhi nahi
  • DataTable + FilterBar    — bane, kisi page ne use nahi kiye (240 lines)
  • useArticleDetail hook    — Drawer ne logic copy kar liya (45 lines)
  • /social-media-tracker    — route chalta hai, sidebar link nahi

JAB KUCH TOOTE
  Network tab → request gayi? → `error.code` dekho → BACKEND-FLOW Part 12.2
  React Query Devtools nahi laga hua — cache dekhne ke liye
  `queryClient.getQueriesData` console se chalao
```

---

*Yeh file `frontend/src` ko line-by-line padh kar likhi gayi hai. Jo bhi bug ya
gap likha hai, woh code mein mojood hai — andaza nahi.*

*Backend ka naqsha: `BACKEND-FLOW.md`*
