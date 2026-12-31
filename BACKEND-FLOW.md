# SKU Logo Tracker — Backend Flow (First Principles)

> Yeh file aapke apne backend ko line-by-line padh kar likhi gayi hai
> (`backend/src`, `backend/prisma`). Maqsad: ek hi jagah par pura naqsha —
> server start hone se le kar HTTP response tak, har cheez kis se kyun judi hai.
>
> **Aakhri baar code se milaya gaya: 2026-12-31** — commit `188a387`, HEAD.
>
> Padhne ka tareeqa:
> - Part 1–3 → concept + database (foundation) — **Part 3.2b mein poora
>   field-level ERD hai, har column aur har key ke saath**
> - Part 4–7 → code ka naqsha (layers, auth, validation, repository)
> - Part 8–11 → asal end-to-end flows
> - Part 12–14 → reference tables aur imandarana gaps
>
> ✅ Is round ka verification (abhi chala kar, 31 Dec):
> - `npx vitest run` → **2 files / 7 tests pass** (14.35s)
> - `npx eslint .` → ⚠️ **2 errors, 14 warnings** — bilkul pichle round jaisa.
>   Dono errors `work-orders.service.js:81` par hain
>   (`assertStepsReadyForShoot` ke `category` / `article` unused hain, kyunke
>   uska poora jism comment ho chuka hai). 14 warnings pehle jaise
>   `prisma/seed.js` ke `console` hain.
>   **Yani do round se yeh do errors theek nahi hue.**
> - `npx vite build` (frontend) → **pass**, 3233 modules, 3.75s,
>   `dist/assets/index-BeY046Sj.js` 797.43 kB (gzip 235.74 kB)
>   (backend isi `dist/` ko serve karta hai; bundle ~5 kB barha hai — nayi
>   classification UI ki wajah se)
>
> Live database reachable nahi thi, to jo baat sirf DB rows mein hoti hai woh
> yahan nahi likhi — sirf code se jo sabit ho woh likha hai.

---

## Is round mein kya naya hai (31 Dec — SKU ko 6 NAYE CLASSIFICATION FIELDS MILE)

Pichla version commit `72c42e8` par likha gaya tha. Us ke baad backend mein
**do** commits aaye — `ffd5cac` (schema) aur `41dfb4f` (articles module) — aur
dono ne **ek hi kaam** kiya:

> 🟢 **`articles` table ko 6 nayi optional classification columns mil gayi hain.**
> Ab SKU sirf ek code nahi rahi; uske saath uski poori merchandising pehchaan
> bhi save hoti hai.

```
articleCode        → article_code         (String?, max 120)
articleColor       → article_color        (String?, max 120)
articleDepartment  → article_department   (String?, max 120)
articleClass       → article_class        (String?, max 120)
articleSubclass    → article_subclass     (String?, max 120)
articleType        → article_type         (String?, max 120)
```

Chaar files badli, har ek ka alag kaam:

| # | File | Kya hua |
|---|---|---|
| 1 | `prisma/schema.prisma` | 6 nullable columns `Article` model mein (koi index nahi, koi unique nahi) |
| 2 | `articles.schema.js` | naya shared `optionalClassificationFieldSchema`; create + update dono mein 6 fields; list query mein 4 naye filters |
| 3 | `articles.service.js` | naya `CLASSIFICATION_FIELDS` array + `normalizeNullableString()`; create/update dono mein loop; `q` search ab 9 columns par |
| 4 | `articles.repository.js` | `articleSelect` mein 6 fields (yani har article response in ke saath aata hai) |

### Naya validation pattern: `optionalClassificationFieldSchema`

Yeh is round ki sab se saaf cheez hai — ek hi schema 6 jagah reuse hota hai:

```js
const optionalClassificationFieldSchema = z
    .string()
    .trim()                                    // 1. aage-peeche ki space hatao
    .max(120)                                  // 2. hadd
    .transform((val) => (val === '' ? null : val))  // 3. khaali string = null
    .nullable()                                // 4. saaf null bhi qubool
    .optional();                               // 5. bhejna lazmi nahi
```

**Teen alag cheezein ek hi matlab par aati hain** — `""` (khaali input box),
`null` (saaf karne ki niyat), aur `undefined` (field bheji hi nahi).
Zod pehle do ko `null` bana deta hai; `undefined` waisa hi rehta hai, taake
service "is field ko haath hi mat lagao" aur "is field ko khaali kar do" mein
farq kar sake.

### Doosri safety layer: `normalizeNullableString()`

```js
function normalizeNullableString(value) {
    if (value === undefined) return undefined;   // chhuo mat
    if (value === null) return null;             // mita do
    const trimmed = String(value).trim();
    return trimmed === '' ? null : trimmed;      // khaali = mita do
}
```

Sawal: Zod pehle hi trim kar chuka hai, to service phir se kyun kar rahi hai?

**Jawab (first principle):** service ka contract HTTP par nahi, **function call
par** khara hona chahiye. `prisma/seed.js` seedha `createNewArticle()` bulata
hai — koi Zod beech mein nahi. Agar normalize sirf schema mein hota, to seed ya
koi bhi andruni caller gandi value DB mein daal sakta tha. Isliye **do** layer:
HTTP par Zod, service par normalize. Yeh duplication nahi, **defence in depth**
hai.

Aur isi round mein `name` / `vendor` par bhi yeh laga diya gaya — pehle woh
seedha `input.name ?? null` tha, ab `normalizeNullableString(input.name) ?? null`.

### Search ab 9 columns par chalta hai

`buildWhereClause()` ka `q` wala `OR` 3 se barh kar 9 ho gaya:

```
pehle:  skuCode, name, vendor
ab:     skuCode, articleCode, articleColor, articleDepartment,
        articleClass, articleSubclass, articleType, name, vendor
```

Har ek `contains` + `mode: 'insensitive'` ke saath. **Qeemat:** 9 `ILIKE '%...%'`
ek saath, aur in mein se kisi column par **koi index nahi**. Chhote data par
theek hai; 10,000+ rows par yeh poora sequential scan hai (Part 14.9).

### ⚠️ Teen cheezein jo is round ne adhoori chhori hain

**1. Char naye query filters banaye gaye, magar woh kuch karte hi nahi.**

`listArticlesQuerySchema` mein yeh 4 naye filter add hue:
```js
articleDepartment: z.string().trim().min(1).max(120).optional(),
articleClass:      z.string().trim().min(1).max(120).optional(),
articleSubclass:   z.string().trim().min(1).max(120).optional(),
articleType:       z.string().trim().min(1).max(120).optional(),
```

Magar `buildWhereClause()` mein inka **naam tak nahi**. Woh sirf teen cheezein
parhta hai: `overallStatus`, `vendor`, `q`.

> **Asar:** `GET /api/v1/articles?articleClass=Sneakers` → **200 OK, poori
> list**. Na error, na filter. API chup-chaap jhoot bol rahi hai — sab se
> khatarnaak qism ka bug, kyunke client ko lagta hai filter laga hua hai.
>
> **Hal (3 line):** `buildWhereClause` mein
> `for (const f of ['articleDepartment','articleClass','articleSubclass','articleType'])
> if (filters[f]) where[f] = { contains: filters[f], mode: 'insensitive' };`

**2. `articleCode` aur `articleColor` filter nahi ban sake.**
List query mein 4 aaye, 6 mein se do reh gaye. Koi wajah code mein nahi likhi;
lagta hai bhool hai. (`q` se dono dhoonde ja sakte hain, bas exact filter nahi.)

**3. `articleCode` par koi uniqueness nahi.**
`skuCode` `@unique` hai, magar `articleCode` sirf `String?` hai. Agar business
mein article code bhi ek hi hona chahiye, to abhi do SKU wahi code rakh sakti
hain aur DB rok nahi sakti.

### Frontend ne theek isi waqt kya kiya

Yeh ek hi product faisla hai jo dono taraf laga (tafseel `frontend-flow.md`):

- `ArticlesPage` ka "Create Article" dialog ab 5 naye field maangta hai
  (Color, Department, Class, Subclass, Type) — `articleCode` dialog mein nahi hai
- grid ka pehla column ab SKU ke neeche **department** dikhata hai
- `ArticleDetailDrawer` mein naya **"Article Details"** section — cheh ke cheh
  fields
- client-side search ab inhi 8 fields par chalta hai (server ka `q` use **nahi**
  hota — Part 14.9)

---

## Pichle round (29 Dec raat — STEP 1 KA GATE HAT GAYA)

**Yeh 29 December ka round hai — ab bhi mojooda haalat.** Us waqt tak ka
version commit `22702ba` par likha gaya tha; us ke baad teen commits aaye —
`7d8a186`, `53311af`, `72c42e8` — aur teenon ne **ek hi kaam** kiya:

> 🔴 **"Sample Received" (Step 1) ka gate poore backend se nikaal diya gaya hai.**
> Code delete nahi hua — **comment** kar diya gaya hai, taake wapas lagana aasan
> rahe. Yani `step1SampleReceived` column DB mein ab bhi mojood hai, likha bhi
> ja sakta hai (`PATCH /articles/:id`), magar **ab kisi cheez ko rokta nahi.**

Teen jagah se hata (exact):

| # | File | Kya tha | Ab kya hai |
|---|---|---|---|
| 1 | `work-orders.service.js:81` | `assertStepsReadyForShoot()` — `web_shoot` WO banane se pehle `step1SampleReceived` lazmi, warna `400 STEP_1_REQUIRED` | poora jism comment — function ab **khaali** hai, kuch nahi karta |
| 2 | `shoot-items.service.js:112` (add) aur `:197` (update) | shoot item add/update par wahi Step-1 check | dono comment |
| 3 | `work-orders.repository.js:172, 283, 290` | `listShootEligibleArticles` ka `where: { step1SampleReceived: true }` + select | comment — ab **saare** articles shoot ke candidate hain |

### Iska asal, amali matlab

**Pehle:** nayi SKU banao → woh shoot ki list mein **nahi** aati thi jab tak
koi haath se "Sample Received" tick na kare. Yani physical sample aaye bagair
agency ko shoot ka kaam nahi diya ja sakta tha.

**Ab:** SKU banate hi woh `GET /work-orders/webshoot/eligible-articles` mein
**foran** aa jaati hai. Web shoot ka work order bina kisi shart ke ban jaata hai.
Workflow ab yahan se shuru hota hai:

```
PEHLE:  Sample Received → Web & AI Shoot → Sample Returned
          → Production Received → Live on Shopify → (phir social)

AB:     Web & AI Shoot → Production Received → Live on Shopify → (phir social)
        (Step 1 aur Step 4 nikaal diye gaye)
```

Frontend ne bhi theek yahi kiya hai — `ArticlesPage` ke grid aur
`ArticleDetailDrawer` ke step cards se **Step 1 (Sample Received)** aur
**Step 4 (Sample Returned)** dono comment ho gaye hain, aur bachi hui 4
columns ki width barha di gayi hai (tafseel `frontend-flow.md`).

### ⚠️ Teen cheezein jo is tabdeeli ne tori hain

**1. `assertStepsReadyForShoot` ab ek khaali function hai — aur ESLint rok raha hai.**
```js
function assertStepsReadyForShoot(category, article) {
    // ...poora jism comment...
}
```
Dono arguments ab unused hain → `npx eslint .` par **2 errors**. Pehle backend
0 errors par tha. Ya to arguments ko `_category, _article` karein, ya function
ko `assertEligibility` se nikaal dein.

**2. `STEP_1_REQUIRED` ab dead error code hai.**
Poore `src/` mein ab woh kahin throw nahi hota. Agar frontend us code par koi
khaas message dikhata hai to woh branch kabhi nahi chalegi (Part 12.2).

**3. Shoot wali eligible list ab har article dikhati hai.**
`listShootEligibleArticles` ka pehla `where` ab sirf search text hai. Ek hi
filter bacha hai — woh item-lock wala (Part 8.8). Yani 10,000 SKU wale DB par
yeh query ab **poori table** uthaayegi, aur phir memory mein filter karegi.
Pehle Step-1 gate khud-ba-khud ek bara filter tha. Pagination na hone ki wajah
se yeh ab asal performance ka masla hai (Part 14.7).

> ℹ️ Social wala gate **jyun ka tyun hai**: `social_media` work order ke liye
> `step6LiveOnShopify` ab bhi lazmi hai (`STEP_6_REQUIRED`). Sirf shoot wala
> raasta khula hai.

### Aur ek masla jo pichle round mein mila tha (ab bhi mojood hai)

> ⚠️ **`strictRates` aur `preserveManualPrices` item endpoints par chup-chaap
> gir jaate hain.** Dono flags sirf `work-orders.schema.js` mein declared hain.
> `social-items.schema.js` / `shoot-items.schema.js` mein inka zikr hi nahi, aur
> Zod `z.object()` by default anjaan keys **strip** kar deta hai. Yani
> `POST /work-orders/:id/social-items` par `strictRates: true` bhejne ke
> bawajood service ko `input.strictRates === undefined` milta hai →
> `resolveItemPrice({ strict: false })`.
>
> **Asar (yeh theoretical nahi, asal app ka raasta hai):** frontend work order
> "1 + N" tareeqe se banata hai (pehle khaali WO, phir har item alag request) —
> aur items wali requests par strict mode kabhi lagta hi nahi. Matlab asal
> system mein **`RATE_DISABLED` kabhi fire nahi hota**. Agar rate card par type
> band ho, to backend 400 dene ke bajaye frontend ki bheji hui price chup-chaap
> save kar leta hai. Isi tarah `preserveManualPrices` bhi items par bekaar hai.
> Poori tafseel Part 8.5 aur Part 14.6 mein.

Pichle rounds (22 Dec → 29 Dec) ki teen tabdeeliyan, jo ab bhi mojooda haalat hain:

1. **Work order ab 4 paise ke khaane rakhta hai, 2 nahi.**
   `rejectedAmount` aur `approvedAmount` nayi columns hain (`totalAmount` aur
   `totalQuantity` ke saath). `syncWorkOrderSummary()` ab chaaron bharta hai —
   yani "kitna kaam kiya" aur "kitna paisa banta hai" ab DB mein store hai,
   har baar frontend par gina nahi jaata (Part 8.3c).

2. **`rejectedAmount` ka hisaab sirf rejected par nahi — `cancelled` par bhi.**
   Matlab: cancel kiya hua item "paisa nahi banta" wali side par jaata hai,
   lekin phir bhi `totalAmount` (gross) mein ginna jaari rehta hai. Isliye
   `approvedAmount = gross − (rejected + cancelled)` (Part 8.3c).

3. **Eligible-articles ka filter ab "ek bhi khula type" par chalta hai.**
   Pehle "saare types approved to hide" tha; ab iske ilawa `agencyId` ke saath
   yeh bhi check hota hai ke us agency ke **enabled** types mein se **koi ek**
   bhi khula hai ya nahi (Part 8.8).

Do purane masle **jyun ke tyun** hain:

- **`schema.prisma` aur version-control wali `prisma/migrations/` abhi bhi alag
  hain.** 31 Dec ko is machine par ek naya `0_init/` baseline mila hai jo poore
  current schema se match karta hai — **magar woh git mein hai hi nahi**
  (`backend/.gitignore` mein `prisma/` likha hai). Yani yeh masla **sirf is
  machine par hal hua hai**, repo mein nahi. Aur ab ek **naya** masla bhi ban
  gaya hai: `0_init` + purani chain dono ek saath mojood hain, aur fresh DB par
  `migrate deploy` dono chalayega → takraav. Poori verified tafseel Part 14.1
  mein (is round mein poori dobara likhi gayi hai).
- **Login `username` se hota hai, par `seed.js` abhi bhi email par khara hai.**
  `username` schema mein required + unique hai, aur seed use set hi nahi karta
  (Part 14.3, aur naya Part 14.10 — seed ab teen alag wajah se tuta hua hai).

---

## Part 0 — Ek line mein: yeh system karta kya hai?

Ek e-commerce brand ke paas **articles** (SKUs) hain. Har SKU ko bikne se pehle
6 step se guzarna hai (sample aaya → web shoot → AI shoot → sample wapas →
production files → Shopify par live). Us kaam ka kuch hissa bahar ki
**agencies** karti hain. Agency ko kaam dene ke liye ek **work order** banta hai,
jis ke andar **items** hote hain (har item = ek deliverable, apni price aur apna
QA status ke saath).

Backend teen cheezon ka hisaab rakhta hai:

| Sawal | Jawab kahan se aata hai |
|---|---|
| **Har SKU kis step par khara hai?** | `articles` table ke 6 boolean + 6 timestamp |
| **Kis agency ne kya kaam kiya aur kitna paisa banta hai?** | `*_work_order_items` + `work_orders` ke 4 summary columns |
| **Kis cheez ka QA hua, kis ne kiya, kab kiya?** | har item ka `qaStatus` + `qaApprovedBy/At` + `qaRejectedBy/At` |

---

# PART 1 — FIRST PRINCIPLES: 5 bunyadi sawal

Yeh 5 sawal poore backend ki buniyad hain. Har design decision inhi mein se
kisi ek ka jawab hai.

### 1. "Kaam" ki sab se chhoti unit kya hai?
**Ek item** — ek SKU ka ek deliverable (ek Reel, ya ek Web+AI Shoot).
Work order sirf ek **lifafa** hai. Paisa, QA, status — sab item par hai.
Isi liye `work_orders.qaStatus` ab deta nahi hai; asal haqeeqat items mein hai
aur `work_orders.status` un items se **derive** hota hai.

### 2. Price kahan se aati hai?
**Agency ke rate card se**, item ke input se nahi.
`agency_shoot_rates` / `agency_content_rates` mein har agency ka har type ka
`enabled` + `price` hai. Item banate waqt backend rate card dekhta hai; agar
wahan enabled price hai to **wohi** lagti hai, bheji hui price nahi.

### 3. Ek hi kaam do dafa kaise na ho?
**Item locking** — ek article ka ek content type / shoot type kisi bhi waqt
sirf **ek** active (non-cancelled) item mein ho sakta hai. Chahe woh item kisi
bhi work order mein ho, kisi bhi agency ka ho. `cancelled` hi woh chabi hai jo
taala kholti hai (Part 8.3b).

### 4. Konsa data hardcode hai aur konsa configurable?
- **Hardcode (enum)**: Role, OverallStatus, WorkOrderCategory, ShootContentType, QaStatus
- **Configurable (table)**: Content types (`content_types`) — Reel, Story, Post,
  Carousel — admin inhein UI se bana/band kar sakta hai (Part 9).

### 5. Kaun kya dekh sakta hai?
Do parton mein:
- **Role gate** (`authorize('admin','editor')`) — route par
- **Agency scope** (`assertAgencyAccess`) — service ke andar
Agency-scoped user (non-admin + agencyId) sirf apni agency ka data dekhta hai.

---

# PART 2 — LAYERED ARCHITECTURE: har file ka ek hi kaam

```
HTTP request
    │
    ▼
┌──────────────────────────────────────────────────────────┐
│ server.js      → port kholta hai, graceful shutdown       │
│ app.js         → middleware chain + static + SPA fallback │
│ routes/index.js→ /api/v1 ke neeche 8 module mount         │
└──────────────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────────────┐
│ *.routes.js    → URL + method + authenticate + authorize  │
└──────────────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────────────┐
│ *.schema.js    → Zod: shakal check + saaf karna           │
└──────────────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────────────┐
│ *.controller.js→ parse, service bulao, status code chuno  │
│                  (koi business rule yahan NAHI)           │
└──────────────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────────────┐
│ *.service.js   → SAARE business rules, gates, locks,      │
│                  price resolution, transactions           │
└──────────────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────────────┐
│ *.repository.js→ sirf Prisma queries (select/include/where)│
└──────────────────────────────────────────────────────────┘
    │
    ▼
             PostgreSQL (Prisma Client)
```

### Yeh batwara kyun? (first principle)

Har layer ka **ek hi reason to change** hona chahiye:

| Layer | Kab badlega |
|---|---|
| routes | URL ya permission badle |
| schema | input ki shakal badle |
| controller | HTTP status/response ki shakal badle |
| service | **business rule** badle |
| repository | database query/shape badle |

Isi liye agar aapko "kab kya hona chahiye" dhoondhna hai → hamesha
`*.service.js` kholein. Baaki files sirf plumbing hain.

### Dependency ki seedhi line (kabhi ulta nahi)

```
routes → controller → service → repository → prisma
```

**Ek controller kabhi repository ko seedha nahi bulata.**
**Ek repository kabhi service ko nahi bulata.**

Do jagah yeh line jaan-boojh kar cross hoti hai (aur yahi is codebase ke do
"shared core" hain):

1. `social-items.service.js` aur `shoot-items.service.js`
   → `work-orders.repository.js` ka `syncWorkOrderSummary` aur
     `findAgencyWithRatesById` import karte hain.
   **Kyun:** totals hamesha work order par likhne hain, aur rate card hamesha
   ek hi tareeqe se padhna hai.
2. `shoot-items.service.js` → `articles.service.js` ka `updateArticleById`
   **Kyun:** shoot item approve hone par article ka Step 2/3 khud tick hona hai,
   aur woh article ke apne rules (timestamp, overallStatus) se hi guzarna chahiye.

Teesra shared core: `work-orders-pricing.js` — ek module jo kisi layer ka nahi,
sirf pure functions rakhta hai (`buildAgencyRateMaps`, `resolveItemPrice`,
`calculateLineTotal`). Items wale dono services isi se price nikalte hain.

---

# PART 3 — DATABASE: data kaise arrange hai

## 3.1 — 9 tables, 3 families

```
FAMILY 1 — LOG KAUN HAIN (identity)
  agencies            bahar ki companies jo kaam karti hain
  users               log jo system use karte hain

FAMILY 2 — CONFIGURATION (settings-as-data)
  content_types       Reel / Story / Post / Carousel (admin banata hai)
  agency_shoot_rates  har agency ka shoot ka rate card
  agency_content_rates har agency ka content type ka rate card

FAMILY 3 — ASAL KAAM (the work)
  articles                  SKU + uske 6 step
  work_orders               kaam ka lifafa (agency + category)
  social_work_order_items   ek SKU ka ek social deliverable
  shoot_work_order_items    ek SKU ka ek shoot deliverable
```

## 3.2 — Pura relationship map

```
                          ┌─────────────┐
                          │  agencies   │
                          └──────┬──────┘
             ┌───────────────────┼───────────────────┐
             │                   │                   │
             ▼                   ▼                   ▼
     ┌──────────────┐  ┌──────────────────┐  ┌────────────────────┐
     │    users     │  │agency_shoot_rates│  │agency_content_rates│
     └──────┬───────┘  └──────────────────┘  └─────────┬──────────┘
            │                                           │
            │ createdBy / updatedBy /                   │ contentTypeId
            │ qaApprovedBy / qaRejectedBy               ▼
            │                                   ┌───────────────┐
            │                                   │ content_types │
            │                                   └───────┬───────┘
            │                                           │
            ▼                                           │
     ┌─────────────┐                                    │
     │  articles   │                                    │
     └──────┬──────┘                                    │
            │ articleId                                 │
            ├──────────────────┬────────────────────────┤
            │                  │                        │
            ▼                  ▼                        │
  ┌──────────────────┐  ┌──────────────────────────┐    │
  │   work_orders    │  │ shoot_work_order_items   │    │
  │ (articleId,      │  │ (articleId, workOrderId, │    │
  │  agencyId)       │◄─┤  agencyId, shootType)    │    │
  └────────┬─────────┘  └──────────────────────────┘    │
           │                                            │
           │            ┌──────────────────────────┐    │
           └───────────►│ social_work_order_items  │◄───┘
                        │ (articleId, workOrderId, │
                        │  agencyId, contentTypeId)│
                        └──────────────────────────┘
```

**Ek ahem nukta jo aksar confuse karta hai:**
Item par `articleId` hota hai — work order ke `articleId` se **alag** ho sakta hai.
`work_orders.articleId` sirf "primary / pehla" article hai; items kisi bhi
article ke ho sakte hain. Isi liye "is article ke work orders" hamesha
**items se** nikaale jaate hain, `Article.workOrders` relation se nahi
(`articles.repository.js` ka comment bhi yahi kehta hai).

## 3.2b — Poora field-level ERD (schema.prisma se, 31 Dec)

Upar wala naqsha sirf "kaun kis se juda hai" batata hai. Yeh neeche wala har
column, har key aur har `onDelete` dikhata hai. Padhne ka tareeqa:
**PK** = primary key, **FK** = foreign key, **U** = unique, **UQ(...)** =
composite unique, **IX** = index.

```mermaid
erDiagram
    agencies ||--o{ users                   : "employs (SetNull default)"
    agencies ||--o{ work_orders             : "assigned (Restrict)"
    agencies ||--o{ agency_shoot_rates      : "rate card (Cascade)"
    agencies ||--o{ agency_content_rates    : "rate card (Cascade)"
    agencies ||--o{ social_work_order_items : "bills (Restrict)"
    agencies ||--o{ shoot_work_order_items  : "bills (Restrict)"

    users    ||--o{ articles                : "createdBy / updatedBy"
    users    ||--o{ work_orders             : "createdBy / qaApprovedBy"
    users    ||--o{ content_types           : "createdBy (SetNull)"
    users    ||--o{ social_work_order_items : "qaApproved / qaRejected (SetNull)"
    users    ||--o{ shoot_work_order_items  : "qaApproved / qaRejected (SetNull)"

    articles ||--o{ work_orders             : "primary article (Cascade)"
    articles ||--o{ social_work_order_items : "real work (Cascade)"
    articles ||--o{ shoot_work_order_items  : "real work (Cascade)"

    work_orders ||--o{ social_work_order_items : "contains (Cascade)"
    work_orders ||--o{ shoot_work_order_items  : "contains (Cascade)"

    content_types ||--o{ agency_content_rates    : "priced per agency (Cascade)"
    content_types ||--o{ social_work_order_items : "typed (Restrict)"

    agencies {
        uuid     id          PK
        string   name        U
        string   pocName     "nullable"
        string   pocPhone    "nullable"
        boolean  active      "default true"
        datetime dateLimit   "nullable, LIKHA KAHIN NAHI JAATA"
        datetime createdAt
    }

    users {
        uuid     id           PK
        string   username     U "login isi se hota hai"
        string   email        U "nullable"
        string   passwordHash
        string   name
        enum     role         "admin | editor | viewer"
        uuid     agencyId     FK "nullable, IX"
        boolean  active       "default true"
        datetime createdAt
        datetime updatedAt
    }

    articles {
        uuid     id                      PK
        string   skuCode                 U "hamesha UPPERCASE"
        string   articleCode             "nullable, 31 Dec, NO unique"
        string   articleColor            "nullable, 31 Dec"
        string   articleDepartment       "nullable, 31 Dec"
        string   articleClass            "nullable, 31 Dec"
        string   articleSubclass         "nullable, 31 Dec"
        string   articleType             "nullable, 31 Dec"
        string   name                    "nullable"
        string   vendor                  "nullable"
        date     dateAdded
        boolean  step1SampleReceived     "DEPRECATED, gate hata"
        datetime step1SampleReceivedAt
        boolean  step2WebShootReceived   "shoot approve se auto-set"
        datetime step2WebShootReceivedAt
        boolean  step3AiShootReceived    "shoot approve se auto-set"
        datetime step3AiShootReceivedAt
        boolean  step4SampleReturned     "DEPRECATED, UI se hata"
        datetime step4SampleReturnedAt
        boolean  step5ProductionReceived
        datetime step5ProductionReceivedAt
        boolean  step6LiveOnShopify      "social WO ka gate"
        datetime step6LiveOnShopifyAt
        boolean  articleQaDone           "LIKHA KAHIN NAHI JAATA"
        datetime articleQaDoneAt         "LIKHA KAHIN NAHI JAATA"
        enum     overallStatus           "derived, 6 steps se"
        uuid     createdById             FK
        uuid     updatedById             FK
        datetime createdAt
        datetime updatedAt
    }

    work_orders {
        uuid     id             PK
        string   workOrderCode  U
        enum     category       "social_media | web_shoot"
        uuid     articleId      FK "IX, sirf PRIMARY article"
        uuid     agencyId       FK "IX"
        enum     qaStatus       "pending|approved|rejected|cancelled, STALE"
        datetime qaApprovedAt
        uuid     qaApprovedById FK
        enum     status         "syncWorkOrderSummary bharta hai"
        int      totalQuantity  "sync, shoot par hamesha 0"
        float    totalAmount    "sync, GROSS"
        float    rejectedAmount "sync, rejected + cancelled"
        float    approvedAmount "sync, gross - rejected"
        uuid     createdById    FK
        datetime createdAt
        datetime updatedAt
    }

    content_types {
        uuid     id            PK
        string   key           U "snake_case, auto-slug"
        string   label         "case-insensitive unique SERVICE mein"
        string   description   "nullable"
        boolean  allowLiveLink "default true"
        boolean  active        "default true"
        int      sortOrder     "default 0, IX(active,sortOrder)"
        uuid     createdById   FK
        datetime createdAt
    }

    agency_shoot_rates {
        uuid     id        PK
        uuid     agencyId  FK "IX"
        enum     shootType "web_and_ai_shoot (sirf 1 value)"
        boolean  enabled   "default false"
        float    price     "nullable"
        datetime createdAt
        datetime updatedAt
    }

    agency_content_rates {
        uuid     id            PK
        uuid     agencyId      FK "IX"
        uuid     contentTypeId FK "IX"
        boolean  enabled       "default false"
        float    price         "nullable"
        datetime createdAt
        datetime updatedAt
    }

    social_work_order_items {
        uuid     id             PK
        uuid     workOrderId    FK "IX"
        uuid     articleId      FK "IX"
        uuid     contentTypeId  FK "IX"
        uuid     agencyId       FK "IX, denormalized"
        string   size           "nullable in DB, REQUIRED in zod"
        string   color          "nullable"
        int      qty            "default 1"
        float    price          "nullable"
        enum     qaStatus       "pending|approved|rejected|cancelled"
        datetime qaApprovedAt
        uuid     qaApprovedById FK
        datetime qaRejectedAt
        uuid     qaRejectedById FK
        string   qaNote         "rejected par lazmi (zod refine)"
        string   postLink       "nullable"
        datetime liveAt         "postLink ke bagair nahi lag sakta"
        datetime createdAt
        datetime updatedAt
    }

    shoot_work_order_items {
        uuid     id             PK
        uuid     workOrderId    FK "IX"
        uuid     articleId      FK "IX"
        uuid     agencyId       FK "IX, denormalized"
        enum     shootType      "web_and_ai_shoot"
        string   size           "nullable in DB, REQUIRED in zod"
        string   color          "nullable"
        float    price          "nullable"
        enum     qaStatus       "SocialQaStatus reuse!"
        datetime qaApprovedAt
        uuid     qaApprovedById FK
        datetime qaRejectedAt
        uuid     qaRejectedById FK
        string   qaNote
        datetime createdAt
        datetime updatedAt
    }
```

### Composite unique constraints (teen, aur teenon ahem hain)

| Table | Constraint | Yeh kya rokta hai |
|---|---|---|
| `agency_shoot_rates` | `UQ(agencyId, shootType)` | ek agency ke ek shoot type ke do rate |
| `agency_content_rates` | `UQ(agencyId, contentTypeId)` | ek agency ke ek content type ke do rate |
| `social_work_order_items` | `UQ(workOrderId, articleId, contentTypeId)` | **ek hi WO** mein ek SKU ka wahi content type do baar |
| `shoot_work_order_items` | `UQ(workOrderId, articleId, shootType)` | **ek hi WO** mein ek SKU ka wahi shoot type do baar |

> 🔴 **Yahan dhyan dein:** item wale do constraints mein `workOrderId` shaamil
> hai. Yani DB **sirf ek work order ke andar** duplicate rokta hai. "Ek SKU ka
> ek content type sirf ek hi active work order mein ho" wala asal business rule
> DB **enforce nahi karta** — woh application code mein
> `findActiveSocialItemLock` / `findActiveShootItemLock` se lagta hai
> (Part 8.3b), aur isi liye us par race condition mumkin hai (Part 14.2).

### Ek baat jo ERD se foran nazar aati hai

`shoot_work_order_items.qaStatus` ki type `SocialQaStatus` hai, `QaStatus`
nahi — halaanke dono enums ki values **bilkul ek jaisi** hain
(`pending | approved | rejected | cancelled`). Teen enums ek hi kaam kar rahe
hain. Yeh purane merge (`20261208101518_merge_shoot_categories`) ki nishani hai.
Nuqsan abhi koi nahi, magar jis din QA ke statuses badlein, teenon jagah
badalna yaad rakhna hoga.

## 3.3 — Har table ka maqsad

### `agencies`
```
id, name (unique), pocName, pocPhone, active, dateLimit, createdAt
```
`active = false` hi "delete" hai — `DELETE /agencies/:id` record mitata nahi,
sirf `active: false` karta hai (Part 8.9). Kyun? Kyunke purane work orders ka
agency reference `onDelete: Restrict` hai; asli delete toot jaata.

> ⚠️ `dateLimit` column schema mein hai aur har jagah **select** hoti hai
> (work order, items, agency summary), magar koi schema/service use **likhta**
> nahi. Yani woh hamesha `null` rahegi. (Part 14.5)

### `users`
```
id, username (unique), email (unique, nullable), passwordHash,
name, role, agencyId, active, createdAt, updatedAt
```
- `role`: `admin` | `editor` | `viewer`
- `agencyId` null → "company ka banda" (sab kuch dekhta hai)
- `agencyId` set + role ≠ admin → "agency ka banda" (sirf apni agency)
- `active = false` → token hote hue bhi `authenticate` 401 de deta hai

**Password kabhi response mein nahi jaata** — `publicUserSelect` mein
`passwordHash` hai hi nahi.

### `articles` — system ka dil
```
IDENTITY
skuCode (unique, hamesha UPPERCASE)

CLASSIFICATION (sab optional, sab String? max 120) ← 31 Dec se naya
articleCode        article_code
articleColor       article_color
articleDepartment  article_department
articleClass       article_class
articleSubclass    article_subclass
articleType        article_type

name, vendor, dateAdded

LIFECYCLE (6 boolean + 6 timestamp)
step1SampleReceived      + step1SampleReceivedAt      ← ab deprecated (29 Dec)
step2WebShootReceived    + step2WebShootReceivedAt
step3AiShootReceived     + step3AiShootReceivedAt
step4SampleReturned      + step4SampleReturnedAt      ← ab deprecated (UI se hata)
step5ProductionReceived  + step5ProductionReceivedAt
step6LiveOnShopify       + step6LiveOnShopifyAt

articleQaDone + articleQaDoneAt
overallStatus (derived)
createdById / updatedById
```

> 🔴 **Step 1 aur Step 4 ab "zinda magar bekaar" hain (29 Dec).**
> Dono columns DB mein mojood hain aur `PATCH /articles/:id` abhi bhi inhein
> set kar sakta hai (`updateArticleSchema` mein dono optional flags hain).
> Magar:
> - **Step 1 ka koi gate nahi raha** — backend mein jahan jahan
>   `step1SampleReceived` kuch rokta tha, woh teenon jagah comment ho chuki hain.
> - **Step 4 ka kabhi koi gate tha hi nahi** — woh hamesha sirf ek tick tha.
> - **Frontend dono ko dikhata hi nahi** — `ArticlesPage` ke `ARTICLE_STEPS` aur
>   Drawer ke `STEPS_SUMMARY` se dono comment ho chuke hain.
>
> **Ek chupa hua asar:** `deriveOverallStatus()` abhi bhi **cheh ke cheh** steps
> ginta hai (`STEP_FIELDS` array mein koi tabdeeli nahi aayi). Yani
> `overallStatus === 'done'` ke liye Step 1 aur Step 4 ka bhi `true` hona lazmi
> hai — aur UI mein inhein tick karne ka **koi raasta hi nahi bacha**. Nateeja:
> **ab koi article normal UI se kabhi `done` nahi ho sakta**; woh hamesha
> `pending` par atka rahega (tafseel Part 8.2 aur Part 14.8).

> 🟢 **Cheh classification columns (31 Dec).** Yeh **pure data** hain — koi
> business logic inhein nahi parhti. Na koi gate, na koi derived status, na
> koi index, na koi unique constraint. Teen hi jagah inka zikr hai:
> `articles.schema.js` (validation), `articles.service.js` (normalize +
> `q` search), `articles.repository.js` (`articleSelect`).
>
> **Design ka faisla:** yeh `Article` par **flat columns** hain, alag
> `departments` / `classes` lookup tables nahi. Matlab:
> - ✅ sasta: koi join nahi, koi migration nahi jab nayi class aaye
> - ❌ koi referential integrity nahi: `"Sneakers"`, `"sneakers"` aur
>   `"Snekers"` teen alag values hain, aur DB khush rahegi
> - ❌ "saari classes ki list do" wala endpoint mumkin nahi — uske liye
>   `SELECT DISTINCT` chahiye, jo abhi kahin nahi hai
>
> Jab tak yeh sirf display + search ke liye hain, flat theek hai. Jis din in par
> reporting ya dropdown chahiye hoga, lookup table lazmi ho jaayegi.

**Boolean + timestamp ka jora kyun?**
Boolean = "hua ke nahi" (query karne ke liye tez).
Timestamp = "kab hua" (audit ke liye).
Service in dono ko hamesha **ek saath** set karti hai — kabhi ek, kabhi doosra
nahi. Jab flag `true` hua to timestamp `now()`, jab `false` hua to `null`.

> ⚠️ `articleQaDone` / `articleQaDoneAt` kai jagah **select** hote hain
> (work order include, item include, gate info) magar poore `src/` mein inhein
> koi **likhta nahi**. Yani yeh hamesha `false` / `null` hain. (Part 14.5)

### `content_types` — hardcode nahi, data
```
key (unique, snake_case), label, description,
allowLiveLink, active, sortOrder, createdById
```
`allowLiveLink` = "kya is type par post link lag sakta hai?"
Yeh sirf tracker ke status calculation mein use hota hai (Part 8.7).

### `agency_shoot_rates` + `agency_content_rates` — RATE CARD
```
agency_shoot_rates:   (agencyId, shootType)     unique, enabled, price
agency_content_rates: (agencyId, contentTypeId) unique, enabled, price
```

Teen haalat, teen matlab:

| enabled | price | Matlab |
|---|---|---|
| `true` | number | ✅ Yeh agency yeh kaam karti hai, is rate par |
| `true` | `null` | ⚠️ Adhoora: enabled hai par rate nahi — code isko "no card price" treat karta hai |
| `false` | — | ❌ Yeh agency yeh kaam nahi karti |

`resolveItemPrice()` ka pehla check exactly yahi hai:
```js
const hasEnabledCardPrice = rate?.enabled && rate.price !== null && rate.price !== undefined;
```

### `work_orders` — kaam ka lifafa
```
workOrderCode (unique), category, articleId, agencyId,
qaStatus, qaApprovedAt, qaApprovedById,

status           ← derived (items se)
totalQuantity    ← derived (items se)
totalAmount      ← derived (items se)  [GROSS]
rejectedAmount   ← derived (items se)  [rejected + cancelled]
approvedAmount   ← derived (items se)  [gross − rejected]

createdById, createdAt, updatedAt
```

**Ahem:** `qaStatus` (purana field) aur `status` (naya derived field) do alag
cheezein hain:
- `qaStatus` — sirf tab likha jaata hai jab koi `PATCH /work-orders/:id` mein
  `qaStatus` bheje. Items change hone par yeh **kabhi update nahi hota** → stale.
- `status` — har item write ke baad `syncWorkOrderSummary()` se dobara ginaa
  jaata hai. **Yahi bharosemand hai.**

### `social_work_order_items` / `shoot_work_order_items` — asal kaam

Social item:
```
workOrderId, articleId, contentTypeId, agencyId
size, color, qty (default 1), price
qaStatus (pending|approved|rejected|cancelled)
qaApprovedAt/By, qaRejectedAt/By, qaNote
postLink, liveAt
@@unique([workOrderId, articleId, contentTypeId])
```

Shoot item:
```
workOrderId, articleId, agencyId, shootType
size, color, price          ← qty NAHI
qaStatus, qaApprovedAt/By, qaRejectedAt/By, qaNote
@@unique([workOrderId, articleId, shootType])
```

**Shoot par `qty` kyun nahi?**
Shoot per-SKU kaam hai — ek SKU ka shoot ek dafa hota hai. Social per-piece hai —
ek SKU ke 3 Reels ban sakte hain. Isi liye:
```
social line total = qty × price
shoot line total  = price
```
Yeh farq `calculateLineTotal({ isShoot })` aur `syncWorkOrderSummary()` dono
mein hard-coded hai.

**`@@unique` sirf ek work order ke andar duplicate rokta hai.**
Cross-work-order duplicate rokne ka kaam yeh unique **nahi** karta — woh
application-level lock karta hai (Part 8.3b). Yeh farq samajhna zaroori hai.

## 3.4 — Enums

```prisma
enum Role              { admin, editor, viewer }
enum OverallStatus     { not_started, pending, delayed, done, cancelled }
enum WorkOrderCategory { social_media, web_shoot }
enum ShootContentType  { web_and_ai_shoot }        ← sirf EK value
enum QaStatus          { pending, approved, rejected, cancelled }
enum SocialQaStatus    { pending, approved, rejected, cancelled }
```

### (a) `ShootContentType` — do value se ek value

Pehle `web_shoot` aur `ai_shoot` alag the. Ab **ek hi** value hai:
`web_and_ai_shoot`.

Purane naam API par abhi bhi accept hote hain — lekin **sirf agency rate card
par**, `agencies.schema.js` ke preprocess se:
```js
if (val === 'web_shoot' || val === 'ai_shoot') return 'web_and_ai_shoot';
```
Aur `agencies.service.js` mein phir se:
```js
const SHOOT_TYPE_ALIAS_MAP = {
  web_shoot: 'web_and_ai_shoot',
  ai_shoot: 'web_and_ai_shoot',
  web_and_ai_shoot: 'web_and_ai_shoot',
};
```
**Do dafa kyun?** Schema shakal theek karta hai, service duplicate rows ko
merge bhi karta hai (agar frontend dono purane naam bheje to ek hi row banti hai,
aur `enabled` OR ho jaata hai). Ek bachaav do layer par.

> ⚠️ `shoot-items.schema.js` aur `work-orders.schema.js` mein **yeh alias nahi
> hai** — wahan sirf `z.enum(['web_and_ai_shoot'])` hai. Yani item banate waqt
> purana naam bhejna = 400 VALIDATION_ERROR. Yeh jaan-boojh kar hai: rate card
> purana data accept kare, naya kaam sirf naye naam se bane.

Ek aur bachi hui nishani: `shoot-items.service.js` mein
```js
const stepData = shootType === 'web_and_ai_shoot'
  ? { step2WebShootReceived: true, step3AiShootReceived: true }
  : { step2WebShootReceived: true };          // ← yeh branch ab kabhi nahi chalti
```
Enum mein doosri value hai hi nahi, to `else` dead code hai.

### (b) `cancelled` — naya status, aur locking ki buniyad

`cancelled` sirf ek label nahi — **pura locking system isi par khara hai**:

```
qaStatus = cancelled  →  yeh item "active" nahi raha
                      →  us (article, type) ka taala khul gaya
                      →  wohi kaam dobara (kisi aur agency ko) diya ja sakta hai
```

`cancelled` ke 4 asar:
1. **Lock check**: `qaStatus: { not: 'cancelled' }` — sirf non-cancelled items taala lagate hain
2. **Totals**: `activeItems = items.filter(it => it.qaStatus !== 'cancelled')`
3. **Rejected amount**: cancelled bhi `rejectedAmount` mein ginaa jaata hai
4. **WO status**: agar saare items cancelled → `status = 'cancelled'`

### (c) `OverallStatus` ka adhoora istemaal

Enum mein 5 values hain, par `deriveOverallStatus()` sirf 3 deta hai:
```js
0 steps done           → 'not_started'
all 6 steps done       → 'done'
warna                  → 'pending'
```
`delayed` aur `cancelled` article par **kabhi set nahi hote**.
(`work_orders.status` par dono set hote hain — wahan paanchon use hoti hain.)
Aur `articles.schema.js` ka `overallStatusSchema` filter ke liye sirf 4 accept
karta hai (`cancelled` nahi) — to `?overallStatus=cancelled` 400 dega.

## 3.5 — `onDelete` policies: kya hoga jab kuch mitaya jaye

| Parent mita | Child ka kya hoga | Policy | Kyun |
|---|---|---|---|
| Article | uske work orders + saare items | **Cascade** | Article hi nahi raha to uska kaam bhi nahi |
| Work order | uske saare items | **Cascade** | Lifafa gaya to andar ka kaagaz bhi |
| Agency | work order / item | **Restrict** ❌ | Paise ka record nahi toot sakta → isi liye soft-delete |
| Content type | social item | **Restrict** ❌ | Purana deliverable ka naam zinda rehna chahiye → isi liye `active: false` |
| Content type | agency rate | **Cascade** | Rate card entry ka akela wajood nahi |
| User | banayi hui cheezein | **SetNull** | Banda chala gaya, kaam reh gaya |
| Agency | uske rate cards | **Cascade** | Rate card agency ka hissa hai |

**Nateeja (bohot ahem):**
`DELETE /articles/:id` **chalta hai** aur chup-chaap us article ke saare work
orders aur items le uddta hai. `DELETE /agencies/:id` jaan-boojh kar soft-delete
hai. Yeh farq accident nahi — design hai.

---

# PART 4 — REQUEST KA SAFAR: shuru se aakhir tak

## 4.1 — Server start (process shuru hone se port khulne tak)

```
node src/server.js
    │
    ├─ import app.js
    │     ├─ import config/env.js
    │     │     ├─ dotenv/config  → .env load
    │     │     └─ Zod parse process.env
    │     │           ❌ galat/missing → THROW (process marta hai, port khulta hi nahi)
    │     │           ✅ theek         → export env {}
    │     ├─ import config/logger.js  → pino (development mein pino-pretty)
    │     ├─ import routes/index.js   → 8 module ke routers
    │     └─ middleware chain banti hai
    │
    ├─ import config/db.js  → new PrismaClient()   (abhi connect nahi hota)
    │
    └─ app.listen(env.port)
          └─ logger.info('Server running on port 5000')
```

**Yahan ka first principle: fail fast.**
Agar `JWT_SECRET` 32 characters se chhota hai, to server **start hi nahi hota**.
Iska ulta — start ho jaana aur phir pehle login par crash hona — bohot bura hai.
Env validation isi liye module ke top-level par hai, kisi function ke andar nahi.

**Graceful shutdown:**
```js
SIGINT / SIGTERM
  → server.close(...)        // naye requests band, chalte hue poore honay do
      → prisma.$disconnect() // DB pool saaf
      → process.exit(0)
```

## 4.2 — Middleware chain (`app.js` ka exact order)

Order **matter karta hai** — yahi reason hai ke yeh is tarteeb mein hain:

```
1. pinoHttp
   ↳ sab se pehle, taake har request log ho (error wali bhi)
   ↳ /api/v1/health ko autoLogging se nikaal diya (noise bohot thi)
   ↳ status ≥ 500 → 'error', ≥ 400 → 'warn', warna 'info'

2. helmet
   ↳ security headers
   ↳ crossOriginOpenerPolicy: false    (SPA ke liye)
   ↳ CSP se 'upgrade-insecure-requests' hata diya (HTTP dev par toot raha tha)

3. cors
   ↳ origin: env.corsOrigins ki list, aur agar list khaali ho to `false`
   ↳ `false` ka matlab: koi cross-origin allowed nahi
   ↳ Isi liye prod par CORS_ORIGINS set karna lazmi hai

4. express.json({ limit: '100kb' })
   ↳ body parse. 100kb se bara → err.type === 'entity.too.large'
   ↳ toota JSON → err.type === 'entity.parse.failed'
   ↳ dono errorHandler mein alag handle hote hain

5. app.use('/api/v1', routes)
   ↳ API ka sara kaam yahan

6. express.static(frontend/dist)
   ↳ JS/CSS/images seedhe disk se

7. SPA fallback
   ↳ agar path /api se shuru nahi hota → index.html bhej do
   ↳ yani /articles, /work-orders jaise routes React Router handle karega

8. notFound
   ↳ ab sirf /api/... wale unknown routes yahan pohnchte hain
   ↳ AppError(404, 'NOT_FOUND')

9. errorHandler
   ↳ sab kuch yahan khatam hota hai
```

**Nukta:** step 7 ke baad sirf `/api` wale requests next() karte hain, isi liye
`notFound` ab sirf API ke liye hai. Agar step 7 step 8 ke baad hota, to har
unknown frontend route 404 JSON deta — SPA toot jaata.

## 4.3 — Ek asal request ka safar

Misaal: `POST /api/v1/work-orders/<id>/social-items`

```
1  Express body parse karta hai (JSON → req.body)
       │
2  Router: /api/v1 → work-orders → router.use(authenticate)
       │
3  authenticate
       ├─ Authorization header hai? "Bearer " se shuru? warna 401 UNAUTHORIZED
       ├─ jwt.verify(token, JWT_SECRET)   → expire/galat to 401 INVALID_TOKEN
       ├─ DB se user padho (payload.sub se)   ← har request par ek query
       ├─ user nahi ya !active → 401 UNAUTHORIZED
       └─ req.user = { id, email, name, role, agencyId }
       │
4  authorize('admin', 'editor')
       ├─ req.user nahi → 401
       ├─ role list mein nahi → 403 FORBIDDEN
       └─ next()
       │
5  Controller (social-items.controller.js)
       ├─ workOrderIdParamSchema.parse(req.params)   → UUID check
       ├─ createSocialItemSchema.parse(req.body)     → shakal + saaf
       └─ service bulao
       │
6  Service (social-items.service.js) — asal dimagh
       ├─ work order mojood hai?            → 404
       ├─ assertAgencyAccess(actor, wo.agencyId) → 403
       ├─ wo.category === 'social_media'?   → 400 INVALID_CATEGORY
       ├─ article mojood + Step 6 done?     → 404 / 400 STEP_6_REQUIRED
       ├─ content type mojood + active?     → 404 / 400 INACTIVE_CONTENT_TYPE
       ├─ agency + rate card padho
       ├─ resolveItemPrice(...)             → rate card se price (ya 400 RATE_DISABLED)
       ├─ qty normalize (>=1 integer)
       ├─ liveAt/postLink ka jora check     → 400 LIVE_LINK_REQUIRED
       └─ prisma.$transaction:
             ├─ findActiveSocialItemLock → mila to 409 ITEM_LOCKED
             ├─ createSocialItem
             └─ syncWorkOrderSummary(workOrderId, tx)
       │
7  Controller → res.status(201).json({ item })
       │
8  pinoHttp log: "POST /api/v1/work-orders/.../social-items 201 48ms"
```

### Agar beech mein error ho gaya?

Do raaste hain is codebase mein — aur dono mojood hain:

**Raasta A — controller khud handle karta hai** (zyada modules):
```js
catch (err) { return handleError(err, res, next); }
```
`handleError` Prisma codes (P2002/P2025) aur `err.statusCode` ko seedha JSON
mein badal deta hai. Sirf anjaan error `next(err)` hota hai.

**Raasta B — `next(err)` → global errorHandler** (auth, health, agencies):
```js
catch (err) { next(err); }
```

`errorHandler` ka order:
```js
entity.parse.failed  → 400 VALIDATION        'Invalid JSON body'
entity.too.large     → 413 PAYLOAD_TOO_LARGE
ZodError             → 400 VALIDATION_ERROR  (pehla issue ka message)
warna                → err.statusCode || 500
                        statusCode 500 → log + "Something went wrong"
                                          (asal message chhupa diya jaata hai)
```

**Yeh "message chhupana" jaan-boojh kar hai**: 500 ka matlab hai "hamari galti,
jo user ko nahi bataani" (SQL error, stack trace). 4xx ka matlab "aapki galti,
jo aapko batani chahiye".

> ⚠️ `agencies.service.js` ke errors mein `code` nahi hota (sirf `statusCode`),
> isi liye unka response `code: 'INTERNAL_ERROR'` deta hai 404/409 ke saath.
> (Part 14.5)

---

# PART 5 — AUTH: token se `req.user` tak

## 5.1 — Login (sirf yahi route khula hai)

`POST /api/v1/auth/login` — poore API mein **akela** route jis par
`authenticate` nahi lagta (health ke ilawa).

Yeh akela module bhi hai jo `validate` middleware use karta hai:
```js
router.post('/login', validate({ body: loginSchema }), controller.login);
```

```
username + password
    │
1  loginSchema (Zod)
      ├─ username: trim → min(1) → toLowerCase()
      └─ password: min(1)
      ↳ validated data req.validated.body par
    │
2  service.login()
      ├─ username phir se normalize (trim + lowercase)   ← double safety
      ├─ repo.findUserByUsername()
      │     ❌ nahi mila → 401 INVALID_CREDENTIALS
      ├─ bcrypt.compare(password, user.passwordHash)
      │     ❌ galat → 401 INVALID_CREDENTIALS  ← bilkul wahi message
      ├─ !user.active → 403 ACCOUNT_INACTIVE
      └─ jwt.sign({ sub: id, role, agencyId }, secret, { expiresIn: '12h' })
    │
3  Response:
   {
     accessToken: "eyJ...",
     user: { id, username, email, name, role, agencyId }
   }
```

**Do baatein jo security ke liye ahem hain:**

1. **"User nahi mila" aur "password galat" ka message bilkul ek jaisa hai** —
   `Invalid username or password`. Kyun? Taake koi yeh na pata kar sake ke
   konsa username mojood hai (user enumeration attack).

2. **Inactive check password ke BAAD hai.** Pehle password verify hota hai,
   phir `active` dekha jaata hai. Agar ulta hota, to galat password dene wale
   ko bhi pata chal jaata ke account mojood hai.

## 5.2 — Har agle request par

```
Authorization: Bearer eyJ...
    │
    ├─ header missing / "Bearer " se shuru nahi  → 401 UNAUTHORIZED
    ├─ token khaali                               → 401 UNAUTHORIZED
    ├─ jwt.verify fail (expired ya tampered)      → 401 INVALID_TOKEN
    ├─ DB: prisma.user.findUnique({ id: payload.sub })
    │     ├─ user nahi → 401 UNAUTHORIZED
    │     └─ !active   → 401 UNAUTHORIZED
    └─ req.user = { id, email, name, role, agencyId }
```

**Har request par DB query kyun? Token mein to sab kuch hai?**

Kyunke token 12 ghante zinda rehta hai. Agar admin kisi user ko abhi deactivate
kare, to token-only check use agle 12 ghante tak andar aane deta. DB check ka
matlab: **deactivate turant asar karta hai**. Qeemat: har request par ek
chhoti indexed primary-key query. Yeh trade-off jaan-boojh kar liya gaya hai.

> ⚠️ `authenticate` `username` select **nahi** karta — sirf `email`. Isi liye
> `req.user.username` kahin available nahi, halaanke login response mein hai.
> (Part 14.3)

## 5.3 — Authorization: do parton mein

### Part A — Role gate (route par, mota filter)

```js
router.get('/',    authorize('admin','editor','viewer'), list);    // sab padh sakte
router.post('/',   authorize('admin','editor'),          create);  // banane wale
router.delete('/:id', authorize('admin'),                remove);  // sirf admin
```

Pura naqsha:

| Module | GET | POST | PATCH | DELETE |
|---|---|---|---|---|
| articles | a/e/v | a/e | a/e | **admin** |
| agencies | a/e/v | **admin** | **admin** | **admin** |
| content-types | a/e/v | **admin** | **admin** | — |
| work-orders | a/e/v | a/e | a/e | **admin** |
| social/shoot items | a/e/v | a/e | a/e | a/e |
| users | **admin** | **admin** | **admin** | — |
| social-media-tracker | a/e/v | — | — | — |

(`users` par `router.use(authenticate, authorize('admin'))` — poora module admin-only.)

### Part B — Agency scope (service ke andar, baareek filter)

Role gate yeh nahi keh sakta ke "yeh tumhari agency ka kaam nahi hai". Woh
kaam service karti hai:

```js
function isAgencyScopedUser(actor) {
  return actor?.role !== 'admin' && Boolean(actor?.agencyId);
}

function assertAgencyAccess(actor, targetAgencyId) {
  if (isAgencyScopedUser(actor) && targetAgencyId !== actor.agencyId) {
    throw createHttpError(403, 'FORBIDDEN', 'Forbidden: outside your agency scope');
  }
}
```

Teen haalat:

| User | `isAgencyScopedUser` | Kya dekhta hai |
|---|---|---|
| admin (agencyId null ya set) | `false` | **Sab kuch** |
| editor/viewer, agencyId = null | `false` | **Sab kuch** (company staff) |
| editor/viewer, agencyId = X | `true` | Sirf agency X |

Yeh scope **do tareeqe se** lagta hai:

1. **List par (filter)** — `buildListWhere()`:
   ```js
   if (isAgencyScopedUser(actor)) where.agencyId = actor.agencyId;   // force
   else if (filters.agencyId)     where.agencyId = filters.agencyId; // optional
   ```
   Agency wala banda `?agencyId=` bhej kar bhi doosri agency nahi dekh sakta —
   uska filter **override** ho jaata hai.

2. **Single record par (gate)** — `assertAgencyAccess()` 403 throw karta hai.

Aur create/update par teesra tareeqa:
```js
function resolveTargetAgencyId(actor, agencyId) {
  if (agencyId) assertAgencyAccess(actor, agencyId);   // bheji hui check karo
  return isAgencyScopedUser(actor) ? actor.agencyId : agencyId || null;
}
```
Agency wala banda chahe kuch bhi bheje, uski apni agency hi lagegi.

---

# PART 6 — VALIDATION: do tareeqe jo aapke code mein hain

Aapka codebase do patterns use karta hai. Yeh jaan-boojh kar nahi — waqt ke
saath aaya hai. Dono kaam karte hain, bas response thora alag hota hai.

### Pattern A — `validate` middleware (sirf `auth` istemaal karta hai)

```js
router.post('/login', validate({ body: loginSchema }), controller.login);
```

Middleware `params`, `query`, `body` teenon parse karta hai, **saari** galtiyan
jama karta hai, aur ek `AppError(400, 'VALIDATION')` deta hai jis mein sab
ek saath hoti hain:
```
"body.username: Username is required; body.password: Password is required"
```
Saaf data `req.validated.{params,query,body}` par rakhta hai — `req.body` ko
chhoota nahi.

### Pattern B — controller ke andar parse (baaki saare modules)

Do shakalein:

**B1 — `safeParse` + manual response** (users, articles):
```js
const parsed = createArticleSchema.safeParse(req.body);
if (!parsed.success) {
  return res.status(400).json({
    error: { code: 'VALIDATION_ERROR', message: 'Invalid article payload',
             details: parsed.error.flatten() },
  });
}
```
Isme `details` hoti hai (field-wise) — frontend ke liye sab se useful.

**B2 — `.parse()` + try/catch** (work-orders, content-types, items, agencies):
```js
const input = createWorkOrderSchema.parse(req.body);   // throw karega
// ...
catch (err) { return handleError(err, res, next); }    // ZodError pakra jaata hai
```

**Nateeja — ek hi API par 3 alag validation error shakalein:**

| Kahan se | code | details |
|---|---|---|
| `validate` middleware | `VALIDATION` | ❌ (sab message mein joad diya) |
| controller `safeParse` | `VALIDATION_ERROR` | ✅ `flatten()` |
| controller `.parse()` → handleError | `VALIDATION_ERROR` | ✅ `err.issues` |
| global errorHandler (ZodError) | `VALIDATION_ERROR` | ❌ (pehla message) |

Frontend ka `client.js` sirf `payload.error.message` padhta hai, isi liye yeh
farq abhi dikhta nahi — lekin field-wise error dikhane ke liye yeh ek rukawat hai.

## 6.1 — Zod ki 6 power moves jo aapke code mein hain

**1. `transform` — saaf karo, sirf check mat karo**
```js
skuCode: z.string().trim().min(2).max(64).transform(v => v.toUpperCase())
```
`"  ab-123  "` → `"AB-123"`. Service ko hamesha saaf data milta hai, isi liye
service mein "kya yeh uppercase hai?" check karne ki zaroorat nahi.

Sab se mazboot misaal content type key ki hai:
```js
key: z.string().trim().min(1).max(50)
  .transform(v => v.toLowerCase()
                   .replace(/[^a-z0-9_]+/g, '_')
                   .replace(/^_+|_+$/g, ''))
  .refine(v => v.length > 0, 'key must contain alphanumeric characters')
```
`"Instagram Reel!!"` → `"instagram_reel"`. Aur `refine` **transform ke baad**
chalta hai — yani `"!!!"` → `""` → reject. Order ahem hai.

**2. `preprocess` — parse se PEHLE badlo**
```js
const optionalPriceSchema = z.preprocess(
  v => (v === '' ? null : v),
  z.coerce.number().finite().min(0).nullable().optional(),
);
```
HTML form khaali field par `""` bhejta hai, `null` nahi. `preprocess` isko
pehle `null` banata hai, phir number schema chalta hai.

**3. `refine` — object-level rules**
```js
.refine(data => Object.keys(data).length > 0, {
  message: 'At least one field must be provided for update',
})
```
Khaali PATCH body rokta hai. Har update schema par hai.

Aur sab se zaroori business refine:
```js
.refine(
  data => data.qaStatus !== 'rejected' || Boolean(data.qaNote?.trim()),
  { message: 'qaNote is required when rejecting a content type', path: ['qaNote'] },
)
```
**Reject karte waqt wajah likhna lazmi hai.** Yeh business rule schema mein hai,
service mein nahi — kyunke yeh "input ki shakal" ka rule hai, "system ki haalat"
ka nahi.

**4. `z.union` — do shakalein qubool karo**
```js
price: z.union([z.number().min(0), z.string(), z.null()]).optional()
```
Frontend kabhi `250`, kabhi `"250"`, kabhi `null` bhejta hai. Yahan teenon
qubool, aur **service** phir `normalizePrice()` se asal number banati hai.

**5. `z.coerce` — string se number**
```js
sortOrder: z.coerce.number().int().min(0).optional().default(0)
qty: z.coerce.number().int().min(1).optional()
```
Query string hamesha text hoti hai, `coerce` usko number bana deta hai.

**6. Shared field schema — ek schema, cheh jagah (31 Dec se naya)**
```js
const optionalClassificationFieldSchema = z
    .string()
    .trim()
    .max(120)
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .optional();
```
Phir create aur update dono mein:
```js
articleCode:       optionalClassificationFieldSchema,
articleColor:      optionalClassificationFieldSchema,
articleDepartment: optionalClassificationFieldSchema,
articleClass:      optionalClassificationFieldSchema,
articleSubclass:   optionalClassificationFieldSchema,
articleType:       optionalClassificationFieldSchema,
```

Yeh poore codebase mein **pehli dafa** hai ke ek field-level schema ko naam
de kar reuse kiya gaya hai (baaki jagah har field inline likha hai). Faida saaf
hai: "max 120" ya "khaali = null" ka faisla **ek jagah** hai, 12 jagah nahi
(cheh fields × do schemas).

**`.nullable().optional()` ka order yaad rakhein.** Teen alag inputs, teen alag
nateeje:
```
""         → transform → null        (user ne box khaali kiya)
null       → nullable  → null        (user ne saaf karne ko kaha)
(missing)  → optional  → undefined   (field bheji hi nahi)
```
Service isi `undefined` banaam `null` ke farq par chalti hai: `undefined` = "is
column ko haath mat lagao", `null` = "is column ko mita do". Agar
`.nullable()` na hota, to saaf `null` bhejna 400 deta.

## 6.2 — Environment validation (sab se pehla validation)

```js
const schema = z.object({
  NODE_ENV: z.enum(['development','test','production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  CORS_ORIGINS: z.string().default(''),
  LOG_LEVEL: z.enum([...]).default('info'),
});
```

`JWT_SECRET: min(32)` — yeh ek **security rule code mein likh diya gaya** hai.
Chhota secret brute-force ho sakta hai, aur yeh code usey chalne hi nahi deta.

`CORS_ORIGINS` comma-separated string hai jo array ban jaata hai:
```js
corsOrigins: e.CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
```

Aur tests apna env `vitest.config.js` se dete hain, taake test kabhi asal DB
ko na chhuye:
```js
env: {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
  JWT_SECRET: 'test_secret_test_secret_test_secret_123',
  LOG_LEVEL: 'silent',
}
```

---

# PART 7 — REPOSITORY: data kaise mangwaya jaata hai

## 7.1 — `select` banaam `include`

| | Matlab | Kahan use hua |
|---|---|---|
| `select` | **sirf yeh** fields do | `articleSelect`, `agencySelect`, `publicUserSelect` |
| `include` | saari fields + yeh relations | `workOrderInclude`, `socialItemInclude` |

**`select` zyada mehfooz hai** — naya column add karne par woh khud-ba-khud
API mein leak nahi hota. `include` aasaan hai par "sab kuch" deta hai.

Isi liye `users` module poora `select` par hai (password leak na ho), aur
`work_orders` `include` par (wahan sab kuch chahiye hi).

## 7.2 — Shared select objects (DRY)

Har repository mein ek top-level constant hota hai:

```js
// users.repository.js
const publicUserSelect = { id, username, email, name, role, active, agencyId, createdAt };
//  ↑ passwordHash yahan hai hi nahi — isi liye kabhi leak nahi hota

// articles.repository.js
export const articleSelect = { ...6 steps..., shootWorkOrderItems, socialWorkOrderItems, _count };

// agencies.repository.js
export const agencySelect = { ...fields, _count: { workOrders, users }, shootRates, contentRates };

// work-orders.repository.js
const workOrderInclude = { article, agency, createdBy, qaApprovedBy, socialItems, shootItems };
```

**Faida:** `findById`, `list`, `create`, `update` — chaaron **exact ek jaisi
shakal** wapis karte hain. Frontend ko kabhi yeh sochna nahi parta ke "create
ke response mein agency hai ya nahi".

## 7.3 — N+1 problem aur uska hal

**Masla (agar galat likha jaye):**
```
100 articles ki list  → 1 query
har article ke items  → 100 queries
                        ────────────
                        101 queries 💀
```

**Hal — nested select ek hi query mein:**
```js
export const articleSelect = {
  // ...
  shootWorkOrderItems: {
    select: { id, shootType, qaStatus, qaApprovedAt,
              workOrder: { select: { id, workOrderCode, category, createdAt,
                                     agency: { select: { id, name } } } } },
  },
  socialWorkOrderItems: { /* same shakal */ },
  _count: { select: { workOrders: true } },
};
```
Prisma isko **ek** nested query mein badal deta hai. 100 articles = 1 query.

**Doosra hal — `in` se batch** (eligible articles mein):
```js
const articles = await prisma.article.findMany({ where: { step6LiveOnShopify: true } });
const items = await prisma.socialWorkOrderItem.findMany({
  where: { articleId: { in: articles.map(a => a.id) } },   // ← ek query, saare items
});
// phir JS mein Map bana kar filter
```
2 queries, chahe 1000 articles hon. Filtering JS mein isi liye hoti hai kyunke
"latest item by type" ka logic SQL mein likhna bohot pechida ho jaata.

## 7.4 — Transactions: "sab ya kuch nahi"

5 jagah `prisma.$transaction` hai, aur har jagah ki apni wajah hai:

**1. Agency banana** (`agencies.repository.js`)
```js
prisma.$transaction(async (tx) => {
  const created = await tx.agency.create({ data, select: { id: true } });
  await upsertAgencyPriceList(tx, created.id, shootRates, contentRates);
  return tx.agency.findUnique({ where: { id: created.id }, select: agencySelect });
});
```
**Kyun:** agency bina rate card ke bekaar hai. Agar rate card insert fail ho jaye
to agency bhi nahi banni chahiye.

**2. Work order banana** (`work-orders.service.js`)
```js
prisma.$transaction(async (tx) => {
  // 1. har item ka lock check
  // 2. work order + nested items create
  // 3. syncWorkOrderSummary
});
```
**Kyun:** lock check aur insert ke darmiyan koi aur insert na kar de (race).

**3. Item add/update/delete** (social + shoot, dono)
```js
prisma.$transaction(async (tx) => {
  const lock = await findActiveSocialItemLock(..., tx);   // check
  const saved = await createSocialItem(data, tx);          // write
  await syncWorkOrderSummary(workOrderId, tx);             // totals
});
```
**Kyun:** item aur uske totals kabhi alag nahi ho sakte.

**4. Agency switch** (`updateWorkOrderById`)
```js
prisma.$transaction(async (tx) => {
  await tx.workOrder.update({ data });            // nayi agency
  for (item of socialItems) tx.socialWorkOrderItem.update(...)  // nayi prices
  for (item of shootItems)  tx.shootWorkOrderItem.update(...)
  return syncWorkOrderSummary(id, tx);
});
```
**Kyun:** adha-switch sab se bura nateeja hai — WO nayi agency ka, items purani
agency ke rate par. Yeh transaction usi ko rokta hai.

**5. `updateWorkOrderAndArticleStep`** — WO + article step ek saath.

**`tx` pass karne ka pattern** — har repository function aisa likha gaya hai:
```js
export function findActiveSocialItemLock(articleId, contentTypeId, excludeItemId = null, tx = prisma) {
  return tx.socialWorkOrderItem.findFirst({ ... });
}
```
`tx = prisma` default — yani wohi function transaction ke andar bhi chalta hai
aur bahar bhi. Yeh is codebase ka sab se saaf pattern hai.

## 7.5 — Filters: `where` kaise banta hai

Service `where` banati hai, repository use chalati hai:

```js
// articles.service.js
function buildWhereClause(filters = {}) {
  const where = {};
  if (filters.overallStatus) where.overallStatus = filters.overallStatus;
  if (filters.vendor) where.vendor = { contains: filters.vendor, mode: 'insensitive' };
  if (filters.q) where.OR = [
    { skuCode: { contains: filters.q, mode: 'insensitive' } },
    { name:    { contains: filters.q, mode: 'insensitive' } },
    { vendor:  { contains: filters.q, mode: 'insensitive' } },
  ];
  return where;
}
```

- `mode: 'insensitive'` → PostgreSQL `ILIKE` (bara/chhota haraf farq nahi karta)
- `OR` array → "in mein se kisi mein bhi mile"
- Jo filter nahi aaya, woh `where` mein hai hi nahi → `findMany({})` = sab kuch

Work orders ka search article tak jaata hai (relation ke andar):
```js
where.OR = [
  { workOrderCode: { contains: q, mode: 'insensitive' } },
  { article: { is: { skuCode: { contains: q, mode: 'insensitive' } } } },
  { article: { is: { name:    { contains: q, mode: 'insensitive' } } } },
];
```
`is:` = "is relation ka record in shartoon par poora utarta ho".

---

# PART 8 — ASAL FLOWS: step by step

## 8.1 — Flow: Article banana (31 Dec par update hua)

`POST /api/v1/articles`
```json
{
  "skuCode": "shoe-001",
  "articleColor": "  Brown  ",
  "articleDepartment": "Footwear",
  "articleClass": "Formal",
  "articleSubclass": "",
  "articleType": null
}
```

```
1  authenticate → authorize('admin','editor')
2  createArticleSchema.safeParse          (controller ke andar, middleware nahi)
      skuCode:      trim → min(2) → max(64) → UPPERCASE   → "SHOE-001"
      articleColor: trim → max(120) → ''?null             → "Brown"
      articleSubclass: trim → '' → null                   → null
      articleType:  null qubool (nullable)                → null
      articleCode:  bheja hi nahi (optional)              → undefined
3  createNewArticle(input, req.user.id)
      ├─ findArticleBySkuCode("SHOE-001")
      │     mila → 409 CONFLICT 'An article with this SKU code already exists'
      ├─ initialSteps = { step1..step6: false }
      ├─ classificationData = 6 fields par normalizeNullableString(...) ?? null
      │     → undefined wale bhi yahan **null** ban jaate hain
      ├─ overallStatus = deriveOverallStatus(initialSteps) = 'not_started'
      └─ createArticle({ skuCode, ...classificationData,
                         name, vendor, ...initialSteps, overallStatus,
                         createdById: actor, updatedById: actor })
4  201 { article }   ← poora articleSelect (6 classification fields +
                       shoot/social items + _count ke saath)
```

**Teen nukte:**

**1. `overallStatus` service hamesha khud calculate karti hai** — API se kabhi
accept nahi karti. Yeh **derived field** hai, input nahi. Isi liye
`createArticleSchema` mein `overallStatus` hai hi nahi.

**2. Create par `undefined` bhi `null` ban jaata hai** (`?? null`), update par
nahi. Yeh farq jaan-boojh kar hai:
```
CREATE: field nahi bheji  → null likho    (row poori banani hai)
UPDATE: field nahi bheji  → chhuo mat     (partial update)
```

**3. Validation do dafa hoti hai** — Zod par (HTTP se aane wale ke liye) aur
`normalizeNullableString` par (service ko seedha call karne walon ke liye, jaise
`prisma/seed.js`). Yeh duplication nahi, **defence in depth** hai: service ka
contract HTTP par nahi, function call par khara hai.

## 8.2 — Flow: Step tick karna (sab se ahem logic)

`PATCH /api/v1/articles/:id` → `{ step6LiveOnShopify: true }`

```js
export async function updateArticleById(id, input, actorUserId) {
  const existing = await findArticleById(id);
  if (!existing) throw 404;

  const now = new Date();
  const data = { updatedById: actorUserId };
  if (input.name   !== undefined) data.name   = input.name;
  if (input.vendor !== undefined) data.vendor = input.vendor;

  // --- (1) mergedSteps: naya input + purani haalat ---
  const mergedSteps = {};
  for (const { flag, timestamp } of STEP_FIELDS) {
    const nextValue = input[flag] !== undefined ? input[flag] : existing[flag];
    mergedSteps[flag] = nextValue;

    // --- (2) sirf ASAL tabdeeli par likho ---
    if (input[flag] !== undefined && input[flag] !== existing[flag]) {
      data[flag] = input[flag];
      data[timestamp] = input[flag] ? now : null;
    }
  }

  // --- (3) business gate ---
  const isGoingLive = input.step6LiveOnShopify === true && existing.step6LiveOnShopify !== true;
  if (isGoingLive && (!mergedSteps.step2WebShootReceived || !mergedSteps.step3AiShootReceived)) {
    throw 400 'Live on Shopify requires Web Shoot and AI Shoot to be received first.';
  }

  // --- (4) derived status ---
  data.overallStatus = deriveOverallStatus(mergedSteps);
  return updateArticle(id, data);
}
```

### Chaar asool jo is ek function mein hain

**(1) Merge, replace nahi.**
PATCH mein sirf ek field aati hai. Lekin `overallStatus` nikaalne ke liye
**saare 6 steps** chahiye. `mergedSteps` = "input jo aaya + jo pehle se tha".

**(2) Idempotent write.**
Agar step pehle se `true` tha aur phir `true` bheja gaya, to `data` mein woh
field **jaati hi nahi** — yani `updatedAt` aur timestamp dobara nahi badalte.
Yeh audit ke liye bohot ahem hai: "kab hua" ka matlab "pehli baar kab hua".

**(3) Business gate merged state par, input par nahi.**
Gate `mergedSteps.step2WebShootReceived` dekhta hai, `input.step2...` nahi.
Isi liye yeh dono case theek chalte hain:
- Sirf step6 bheja, step2/3 pehle se done → ✅ allowed
- step2 + step3 + step6 ek saath bheje → ✅ allowed (merged mein teenon true)

**(4) Status hamesha derived, kabhi input se nahi.**

### Gate ki business wajah (code ka comment)

```
Live on Shopify can't be marked done before the product has actually been shot —
Sample Returned and Production Received stay independent (they can legitimately
happen in parallel with photography), but publishing live requires both shoot
steps to already be received.
```

Yani sirf **step 2 aur 3** step 6 ke liye lazmi hain. Step 4 (sample wapas) aur
5 (production files) parallel chal sakte hain.

> ✅ Yeh gate 29 Dec ki tabdeeli se **bilkul mutasir nahi hua** — woh sirf
> Step 1 ko chhoo kar gayi. "Live on Shopify ke liye shoot lazmi hai" ka asool
> ab bhi poori tarah chal raha hai.

### 🔴 Naya nateeja: `overallStatus` ab kabhi `done` nahi ho sakta

`deriveOverallStatus()` abhi bhi **cheh ke cheh** `STEP_FIELDS` ginta hai:

```js
const completedCount = STEP_FIELDS.filter(({ flag }) => Boolean(steps[flag])).length;
if (completedCount === 0)                  return 'not_started';
if (completedCount === STEP_FIELDS.length) return 'done';     // ← 6 chahiye
return 'pending';
```

Ab sawal yeh hai: **step 1 aur step 4 true kaun karega?**

| Step | Kaun set karta hai | Ab bhi mumkin? |
|---|---|---|
| step1SampleReceived | sirf manual tick | ❌ UI se column hi hat gaya |
| step2WebShootReceived | shoot item approve (`syncArticleStepOnApproval`) | ✅ |
| step3AiShootReceived | wahi, ek saath | ✅ |
| step4SampleReturned | sirf manual tick | ❌ UI se column hi hat gaya |
| step5ProductionReceived | manual tick | ✅ (`MANUAL_STEP_KEYS` mein hai) |
| step6LiveOnShopify | manual tick | ✅ (`MANUAL_STEP_KEYS` mein hai) |

Yani normal UI se zyada se zyada **4/6** steps true ho sakte hain → article
hamesha `'pending'` par atka rahega, `'done'` kabhi nahi.

**Kis par asar parta hai:**
- `GET /articles?overallStatus=done` → hamesha khaali list
- Frontend ka `NeedsAction` badge (`overallStatus === 'done'` par chhupta hai)
  → ab kabhi nahi chhupega
- Koi bhi reporting jo "kitne SKU complete hue" ginti ho

**Do mumkin hal** (dono ek-ek line ke hain, par yeh product ka faisla hai):
1. `STEP_FIELDS` se step 1 aur step 4 nikaal dein → `done` 4/4 par aa jaayega.
   (Purane articles jinhein step 1/4 tick tha, woh bhi theek rahenge.)
2. Ya `deriveOverallStatus` ko "sirf un steps ko gino jo UI dikhata hai" wali
   list de dein, taake dobara steps on/off karna aasan rahe.

Abhi tak **koi bhi** nahi kiya gaya — isi liye yeh Part 14.8 mein darj hai.

## 8.3 — Flow: Work order banana (sab se bhari)

`POST /api/v1/work-orders`
```json
{
  "category": "social_media",
  "articleId": "uuid-A",
  "agencyId": "uuid-X",
  "strictRates": true,
  "socialItems": [
    { "contentTypeId": "ct-reel", "size": "42", "qty": 3, "price": 500 },
    { "contentTypeId": "ct-story", "size": "42" }
  ]
}
```

```
 1  workOrderCode resolve
       bheja gaya?  → trim + UPPERCASE, wohi lo
       nahi bheja?  → generateWorkOrderCode() 5 dafa koshish
                      crypto.randomBytes(4) → base36 → "WO-XXXXXX"
                      har dafa DB check; 5 dafa fail → 409 CONFLICT
 2  findWorkOrderByCode → mila to 409 CONFLICT (dobara check, race safety)
 3  findArticleSummaryById → nahi mila to 404
 4  assertEligibility(category, article)
       social_media → article.step6LiveOnShopify lazmi, warna 400 STEP_6_REQUIRED
       web_shoot    → 🔴 KOI SHART NAHI (29 Dec se).
                      assertStepsReadyForShoot() ka jism comment ho chuka hai.
                      Pehle `step1SampleReceived` lazmi tha (400 STEP_1_REQUIRED).
                      Ab web_shoot ka WO kisi bhi article par ban jaata hai.
 5  resolveTargetAgencyId(actor, input.agencyId)
       agency-scoped user ki apni agency force
       kuch na mile → 400 VALIDATION_ERROR 'agencyId is required'
 6  findAgencyWithRatesById → nahi mili to 404
 7  buildAgencyRateMaps(agency)
       shootRateMap   : Map<shootType, rate>
       contentRateMap : Map<contentTypeId, rate>
 8  socialCreate / shootCreate array banao
       har item par resolveItemPrice({ rate, overridePrice, label, strict })
       har social item par normalizePositiveQty(qty) (default 1)
 9  initialTotalAmount jama karo
       web_shoot    → Σ price
       social_media → Σ (price × qty)
10  assertNoDuplicatePairs
       social: key = `${articleId}:${contentTypeId}`
       shoot : key = `${articleId}:${shootType}`
       duplicate → 409 ITEM_LOCKED 'Duplicate content type in request'
11  qaStatus = input.qaStatus ?? 'pending'
    qaAudit  = buildQaAuditFields(qaStatus, actor.id)
       'approved' → { qaApprovedAt: now, qaApprovedById: actor }
       warna      → { qaApprovedAt: null }
12  prisma.$transaction:
       a) har social item: findActiveSocialItemLock(articleId, contentTypeId, tx)
             mila → 409 ITEM_LOCKED
       b) har shoot item: findActiveShootItemLock(articleId, shootType, tx)
             mila → 409 ITEM_LOCKED
       c) tx.workOrder.create({ data: { ...wo, socialItems: { create: [...] } } })
       d) return syncWorkOrderSummary(created.id, tx)
13  catch P2002:
       target mein 'content_type' ya 'shoot_type' → 409 ITEM_LOCKED
       warna                                       → 409 CONFLICT (code duplicate)
14  201 { workOrder }   ← summary + poore items ke saath
```

### `strictRates` ka matlab (business decision, code decision nahi)

```js
function resolveItemPrice({ rate, overridePrice, label, strict = false }) {
  const hasEnabledCardPrice = rate?.enabled && rate.price != null;

  if (hasEnabledCardPrice) return Number(rate.price);      // (1) card jeet gaya

  if (strict) throw 400 RATE_DISABLED                       // (2) sakht mode
    `${label} is not enabled on this agency's rate card`;

  if (overridePrice == null || overridePrice === '') return null;  // (3) narm, khaali

  const parsed = Number(overridePrice);                     // (4) narm, manual
  if (!Number.isFinite(parsed) || parsed < 0) throw 400 VALIDATION_ERROR;
  return parsed;
}
```

| `strictRates` | Card par rate hai | Card par nahi hai |
|---|---|---|
| `true` | card ki price lagti hai | ❌ 409... nahi, **400 RATE_DISABLED** |
| `false` | card ki price lagti hai | bheji hui price lag jaati hai (ya `null`) |

**Dhyan dein: card hamesha jeetta hai.** `strictRates` chahe `false` ho, agar
card par enabled price hai to bheji hui price **ignore** ho jaati hai. Yeh
"agency ka rate card hi sach hai" wale asool ka seedha nateeja hai.

> ⚠️ **`strictRates` sirf DO raaston par chalta hai:** yeh wala
> (`POST /work-orders` nested items ke saath) aur agency switch
> (`PATCH /work-orders/:id`). Item endpoints
> (`POST /work-orders/:id/social-items` waghaira) par woh Zod se strip ho jaata
> hai — aur frontend asal mein wahi raasta use karta hai. Tafseel Part 8.5 aur
> Part 14.6 mein.

## 8.3b — ITEM LOCKING: markazi asool

### Asool ek line mein

> **Ek article ka ek content type (ya shoot type) kisi bhi waqt sirf EK active
> (non-cancelled) item mein ho sakta hai — chahe woh item kisi bhi work order
> mein ho, kisi bhi agency ka ho.**

```
Article SHOE-001, content type "Reel"
├─ WO-A (Agency X) Reel, qaStatus = pending     ← ACTIVE  → taala laga hua
└─ WO-B (Agency Y) Reel                          ← 409 ITEM_LOCKED

Agar WO-A ka Reel cancelled ho jaye:
├─ WO-A (Agency X) Reel, qaStatus = cancelled   ← taala khul gaya
└─ WO-B (Agency Y) Reel                          ← ✅ ab ban sakta hai
```

### Kyun? (first principle)

Teen wajah:
1. **Paisa do dafa na lage** — ek hi Reel ke do agencies ko paise nahi
2. **QA ka ek hi sach ho** — do jagah approve/reject = confusion
3. **Kaam dobara karwaane ka raasta khula rahe** — cancel karo, naye agency ko do

`@@unique([workOrderId, articleId, contentTypeId])` yeh **nahi** kar sakta,
kyunke woh `workOrderId` par bandha hai. Isi liye yeh lock **application level**
par hai, database level par nahi.

### Kahan-kahan laga hai (5 jagah, aur yeh 5 hi hain)

```
1. createNewWorkOrder()         — nested items banate waqt (tx ke andar)
2. addSocialItemToWorkOrder()   — naya social item (tx ke andar)
3. addShootItemToWorkOrder()    — naya shoot item (tx ke andar)
4. updateSocialItemById()       — agar nextStatus !== 'cancelled' (tx ke andar)
5. updateShootItemById()        — agar nextStatus !== 'cancelled' (tx ke andar)
```

Lock check ka asal query:
```js
tx.socialWorkOrderItem.findFirst({
  where: {
    articleId,
    contentTypeId,
    qaStatus: { not: 'cancelled' },                        // ← yahi chabi hai
    ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
  },
  select: { id, workOrderId, agencyId, qaStatus },
});
```

**`excludeItemId` kyun?** Update par item khud ko lock na kar le. Jab aap
WO-A ka Reel edit kar rahe hain, to WO-A ka wohi Reel "pehle se mojood" to
hai hi — usko ignore karna hai.

**`nextStatus !== 'cancelled'` kyun?** Cancel karna hamesha allowed hona chahiye.
Agar cancel par bhi lock check hota, to aap ek locked item ko cancel bhi na
kar paate — deadlock.

### `getLatestItemByType` — "latest status jeetega"

Lock check "koi bhi non-cancelled" dekhta hai. Lekin **eligible-articles list**
ko ek aur sawal ka jawab chahiye: "is type ki **aakhri** haalat kya thi?"

```js
function getLatestItemByType(items, getTypeKey) {
  const latest = new Map();
  for (const item of items) {
    const typeKey = getTypeKey(item);
    if (!typeKey) continue;
    const prev = latest.get(typeKey);
    if (!prev) { latest.set(typeKey, item); continue; }

    const curTs = toTimestamp(item);     // updatedAt, warna createdAt
    const prevTs = toTimestamp(prev);
    if (curTs > prevTs) latest.set(typeKey, item);
    else if (curTs === prevTs) {
      // tie-break: naya createdAt jeetega
      if (new Date(item.createdAt) >= new Date(prev.createdAt)) latest.set(typeKey, item);
    }
  }
  return latest;
}
```

Repository ke comment mein iski wajah likhi hai:
```
Keep cancelled items in history so true latest status decides lock vs unlock.
```

Yani: cancelled items **query se nikaale nahi jaate**. Woh history mein rehte
hain, taake "latest kya tha" theek se pata chale. Agar aap cancelled ko query
se nikaal dete, to:
```
Reel: [approved (purana), cancelled (naya)]
  → cancelled nikaal diya → latest = approved → "kaam ho chuka" ❌ GALAT
  → cancelled rakha       → latest = cancelled → "kaam dobara ho sakta hai" ✅
```

## 8.3c — `syncWorkOrderSummary`: totals kaise bharte hain

Har item write ke **baad** yeh function chalta hai aur work order ke 5 fields
dobara ginta hai. Yeh is codebase ka sab se markazi derived-state function hai.

```js
export async function syncWorkOrderSummary(workOrderId, tx = prisma) {
  if (!workOrderId) return null;

  // 1. Work order + uske items padho
  const wo = await tx.workOrder.findUnique({
    where: { id: workOrderId },
    select: {
      id: true, category: true,
      socialItems: { select: { qty, price, qaStatus, liveAt, postLink } },
      shootItems:  { select: { price, qaStatus } },
    },
  });
  if (!wo) return null;

  // 2. Category ke hisaab se items chuno
  const isShoot = wo.category === 'web_shoot';
  const items = isShoot ? wo.shootItems : wo.socialItems;
  const activeItems = items.filter(it => it.qaStatus !== 'cancelled');

  // 3. Line total: shoot = price, social = qty × price
  const getLineTotal = (it) => {
    const safePrice = Number.isFinite(Number(it.price)) ? Number(it.price) : 0;
    if (isShoot) return safePrice;
    const q = Number(it.qty);
    return (Number.isFinite(q) && q > 0 ? q : 1) * safePrice;
  };

  // 4. totalQuantity: shoot ke liye hamesha 0
  const totalQuantity = isShoot ? 0
    : activeItems.reduce((sum, it) => sum + (Number(it.qty) > 0 ? Number(it.qty) : 1), 0);

  // 5. Paisa: GROSS mein sab kuch, rejected mein rejected + cancelled
  let itemsSum = 0, rejectedAmount = 0;
  for (const it of items) {                       // ← saare items, active nahi
    const lineTotal = getLineTotal(it);
    itemsSum += lineTotal;
    if (it.qaStatus === 'rejected' || it.qaStatus === 'cancelled') {
      rejectedAmount += lineTotal;
    }
  }
  const grossTotal = itemsSum;
  const approvedAmount = Math.max(0, grossTotal - rejectedAmount);

  // 6. Status
  let status = 'pending';
  if (items.length > 0 && activeItems.length === 0) {
    status = 'cancelled';                          // sab cancel ho gaye
  } else if (activeItems.length > 0) {
    const hasRejected = activeItems.some(it => it.qaStatus === 'rejected');
    const allDone = activeItems.every(it =>
      isShoot ? it.qaStatus === 'approved'
              : it.qaStatus === 'approved' || Boolean(it.liveAt || it.postLink));

    if (hasRejected)   status = 'delayed';
    else if (allDone)  status = 'done';
    else               status = 'pending';
  }
  // items.length === 0 → status 'pending' rehta hai

  return tx.workOrder.update({
    where: { id: workOrderId },
    data: { totalAmount: grossTotal, totalQuantity, rejectedAmount, approvedAmount, status },
    include: workOrderInclude,
  });
}
```

### Paanch nukte jo samajhne zaroori hain

**1. `totalAmount` GROSS hai, net nahi.**
Loop `items` par chalta hai, `activeItems` par nahi. Yani cancelled items bhi
`totalAmount` mein hain. Agar aap "asal dene wala paisa" chahte hain to
`approvedAmount` use karein.

**2. `rejectedAmount` mein cancelled bhi hai.**
```js
if (it.qaStatus === 'rejected' || it.qaStatus === 'cancelled') rejectedAmount += lineTotal;
```
Naam thora confusing hai — iska asal matlab "paisa jo nahi banta" hai.

**3. `approvedAmount` sirf ghataao hai, jama nahi.**
```js
approvedAmount = max(0, gross − rejected)
```
Yani `pending` items bhi `approvedAmount` mein hain! Woh "approved" nahi,
balke "abhi tak reject/cancel nahi hue". Naam ka matlab "payable" hai.

**4. Social item do tareeqe se "done" ho sakta hai.**
```js
it.qaStatus === 'approved' || Boolean(it.liveAt || it.postLink)
```
Yani agar post live ho gayi hai (link laga hai), to QA ka intezar nahi — woh
done hai. Shoot item ke liye sirf `approved` chalta hai.

**5. Khaali work order `pending` rehta hai, `done` nahi.**
`items.length === 0` par dono `if` fail hote hain aur `status` apni initial
value `'pending'` par reh jaata hai. Yeh theek hai — khaali WO ka matlab
"abhi kaam add nahi hua".

### Kaun-kaun bulata hai

```
syncWorkOrderSummary()
  ├─ createNewWorkOrder()            (tx)  — banane ke foran baad
  ├─ updateWorkOrderById()           (tx)  — sirf agency switch par
  ├─ addSocialItemToWorkOrder()      (tx)
  ├─ updateSocialItemById()          (tx)
  ├─ removeSocialItemById()          (tx)
  ├─ addShootItemToWorkOrder()       (tx)
  ├─ updateShootItemById()           (tx)
  └─ removeShootItemById()           (tx)
```

**Kahan NAHI bulata (ahem gap):**
`updateWorkOrderById()` mein agar sirf `category` ya `qaStatus` badle (agency
nahi), to `updateWorkOrderAndArticleStep()` chalta hai — jo `syncWorkOrderSummary`
**nahi** bulata. Category badalne ka matlab hai `isShoot` badal gaya, yani totals
bilkul ghalat ho jaate hain (shoot items ke totals social formula se aur ulta).
(Part 14.4)

## 8.4 — Flow: Agency switch karna (sab se nazuk)

`PATCH /api/v1/work-orders/:id` → `{ agencyId: "uuid-Y", strictRates: true, preserveManualPrices: false }`

```js
export async function updateWorkOrderById(id, input, actor) {
  const existing = await findWorkOrderById(id);
  if (!existing) throw 404;
  assertAgencyAccess(actor, existing.agencyId);        // purani agency check

  const effectiveCategory = input.category ?? existing.category;
  const article = await findArticleSummaryById(existing.articleId);
  if (article) assertEligibility(effectiveCategory, article);   // steps phir se check

  const data = {};
  let nextAgencyWithRates = null;

  if (input.category !== undefined) data.category = input.category;

  if (input.agencyId !== undefined) {
    assertAgencyAccess(actor, input.agencyId);         // nayi agency bhi check
    const agency = await findAgencyWithRatesById(input.agencyId);
    if (!agency) throw 404;
    data.agencyId = input.agencyId;
    nextAgencyWithRates = agency;
  }

  if (input.qaStatus !== undefined) {
    data.qaStatus = input.qaStatus;
    Object.assign(data, buildQaAuditFields(input.qaStatus, actor.id));
  }

  // --- Shortcut: agency nahi badli to sirf WO update karo ---
  const agencyChanged = input.agencyId !== undefined && input.agencyId !== existing.agencyId;
  if (!agencyChanged) {
    return updateWorkOrderAndArticleStep(id, data, existing.articleId, null);
  }

  // --- Agency badli: items bhi theek karne hain ---
  const { shootRateMap, contentRateMap } = buildAgencyRateMaps(nextAgencyWithRates);
  const strictRates = Boolean(input.strictRates);

  return prisma.$transaction(async (tx) => {
    await tx.workOrder.update({ where: { id }, data });

    for (const item of existing.socialItems || []) {
      if (item.qaStatus === 'cancelled') continue;          // cancelled ko haath nahi
      const nextPrice = resolveItemPrice({
        rate: contentRateMap.get(item.contentTypeId),
        overridePrice: input.preserveManualPrices ? item.price : null,
        label: item.contentType?.label || 'Content type',
        strict: strictRates,
      });
      await tx.socialWorkOrderItem.update({
        where: { id: item.id },
        data: { agencyId: input.agencyId, price: nextPrice },
      });
    }

    for (const item of existing.shootItems || []) { /* bilkul wahi, shootRateMap se */ }

    return syncWorkOrderSummary(id, tx);
  });
}
```

### Yahan ki 4 ahem baatein

**1. Do dafa agency check.**
Purani agency par `assertAgencyAccess` (kya aap ise chhoo sakte ho?) aur nayi
agency par bhi (kya aap wahan bhej sakte ho?). Agency-scoped user dono tarah
block hota hai.

**2. Items ki `agencyId` bhi badalti hai, sirf WO ki nahi.**
Item par `agencyId` isi liye hai ke "kis ne yeh kaam kiya". Switch par usey
bhi update karna lazmi hai, warna reporting ghalat ho jaati.

**3. Cancelled items chhoote nahi jaate** (`continue`).
Unka historical record (purani agency, purani price) waise ka waisa rehna chahiye.

**4. `preserveManualPrices` ka asal matlab**

```js
overridePrice: input.preserveManualPrices ? item.price : null
```

Yeh **sirf tab** matter karta hai jab nayi agency ke card par woh type **enabled
nahi** hai, aur `strictRates = false` ho:

| strictRates | Nayi agency ke card par hai | preserveManualPrices | Nateeja |
|---|---|---|---|
| — | ✅ enabled + price | — | **nayi card price** |
| `true` | ❌ | — | **400 RATE_DISABLED** (switch ruk gaya) |
| `false` | ❌ | `false` | price → `null` |
| `false` | ❌ | `true` | **purani price barqarar** |

Yani `preserveManualPrices: true` ka matlab hai: "agar nayi agency ka rate
maloom nahi, to purani price rakho — `null` mat karo."

## 8.5 — Flow: Social item add karna

`POST /api/v1/work-orders/:id/social-items`

```
 1  workOrderIdParamSchema.parse(params)      → UUID
 2  createSocialItemSchema.parse(body)
       articleId      : UUID (lazmi)
       contentTypeId  : UUID (lazmi)
       size           : trim, min(1), max(50)   ← LAZMI (create par)
       color          : max(50), nullable
       qty            : coerce int >= 1, optional
       price          : >= 0, nullable
       postLink       : .url(), max(1000)        ← poora URL hona chahiye
       liveAt         : ISO datetime with offset
 3  findWorkOrderForSocial(id) → 404
 4  assertAgencyAccess(actor, wo.agencyId) → 403
 5  wo.category === 'social_media'? → 400 INVALID_CATEGORY
 6  findArticleGateInfo(articleId)
       nahi mila → 404
       !step6LiveOnShopify → 400 STEP_6_REQUIRED
 7  findActiveContentTypeById
       nahi mila → 404
       !active → 400 INACTIVE_CONTENT_TYPE
 8  resolvedAgencyId = input.agencyId ?? wo.agencyId
       input.agencyId diya? → assertAgencyAccess phir se
 9  findAgencyWithRatesById → 404
10  resolveItemPrice({ rate: contentRateMap.get(contentTypeId), ... })
      ⚠️ strict: Boolean(input.strictRates) — par `strictRates` schema mein
         hai hi nahi, to Zod usey strip kar deta hai → strict HAMESHA false
11  normalizePositiveQty(qty) → default 1
12  liveAt ka hisaab:
       parsedLiveAt    = input.liveAt ? new Date(input.liveAt) : null
       effectiveLiveAt = parsedLiveAt ?? (input.postLink ? new Date() : null)
       effectiveLiveAt && !postLink → 400 LIVE_LINK_REQUIRED
13  $transaction:
       findActiveSocialItemLock(articleId, contentTypeId, null, tx) → 409 ITEM_LOCKED
       createSocialItem({ ... })
       syncWorkOrderSummary(workOrderId, tx)
14  catch P2002 → 409 ITEM_LOCKED
15  201 { item }
```

### `liveAt` auto-fill ka logic

```js
const effectiveLiveAt = parsedLiveAt ?? (input.postLink ? new Date() : null);
if (effectiveLiveAt && !input.postLink) throw 400 LIVE_LINK_REQUIRED;
```

Do business rules ek saath:
1. **Post link diya, liveAt nahi? → abhi ka waqt lagao.** Link lag gaya matlab
   post live hai, user ko timestamp likhne ki zaroorat nahi.
2. **liveAt bina link ke nahi ho sakta.** "Live hai" ka dawa bina sabooth
   (link) ke qubool nahi.

Update par yeh aur baareek hai:
```js
if (input.postLink !== undefined) {
  data.postLink = input.postLink;
  if (input.postLink && input.liveAt === undefined && !existing.liveAt) {
    data.liveAt = new Date();          // link laga, pehli dafa → waqt lagao
  } else if (!input.postLink && input.liveAt === undefined) {
    data.liveAt = null;                // link hata → live bhi hata
  }
}
```
Teesri haalat: link laga tha aur `existing.liveAt` pehle se hai → timestamp
dobara nahi badalta (wahi idempotent asool jo Part 8.2 mein tha).

### ⚠️ `strictRates` yahan kaam nahi karta (naya finding)

Service mein yeh likha hai:
```js
// social-items.service.js — addSocialItemToWorkOrder
const resolvedPrice = resolveItemPrice({
  rate: contentRateMap.get(input.contentTypeId),
  overridePrice: input.price,
  label: contentType.label || 'Content type',
  strict: Boolean(input.strictRates),      // ← hamesha false
});
```

Lekin `createSocialItemSchema` mein `strictRates` naam ka koi field **hai hi
nahi**:
```js
export const createSocialItemSchema = z.object({
  articleId, contentTypeId, agencyId, size, color, qty, price, postLink,
  liveAt, qaNote,          // ← bas. strictRates nahi.
});
```

Zod ka `z.object()` default mein **anjaan keys strip** karta hai (`.strict()`
nahi lagaya gaya). Controller parsed value service ko deta hai:
```js
const input = createSocialItemSchema.parse(req.body);   // strictRates ghayab
const item = await addSocialItemToWorkOrder(id, input, req.user);
```

To `input.strictRates` hamesha `undefined` → `strict: false`.

**Bilkul yahi masla 4 jagah hai:**

| Function | Flag jo gir jaata hai | Nateeja |
|---|---|---|
| `addSocialItemToWorkOrder` | `strictRates` | `RATE_DISABLED` kabhi throw nahi hota |
| `updateSocialItemById` | `strictRates`, `preserveManualPrices` | purani price kabhi preserve nahi hoti |
| `addShootItemToWorkOrder` | `strictRates` | wahi |
| `updateShootItemById` | `strictRates`, `preserveManualPrices` | wahi |

**Kyun yeh sirf kaghazi masla nahi:** frontend work order "1 + N" tareeqe se
banata hai — `POST /work-orders` (bina items ke, jahan `strictRates` chalta hai
par kuch karne ko hai nahi), phir har item ke liye alag
`POST /work-orders/:id/social-items` (jahan flag gir jaata hai). Yani **asal app
ke raaste mein strict mode kabhi nahi lagta.**

Asar: agar page khulne ke baad admin rate card par woh type band kar de, to item
add karte waqt backend 400 `RATE_DISABLED` dene ke bajaye frontend ki bheji hui
`price` chup-chaap qubool kar lega (kyunke `hasEnabledCardPrice` false hai aur
`strict` bhi false, to woh `overridePrice` wali branch par chala jaata hai).

**Hal (do line ka):** dono item schemas mein add karein:
```js
strictRates: z.boolean().optional(),
preserveManualPrices: z.boolean().optional(),   // sirf update schemas mein
```

## 8.6 — Flow: QA approve/reject/cancel

`PATCH /api/v1/work-orders/social-items/:itemId` → `{ qaStatus: "approved" }`

`buildSocialQaFields()` chaar mukammal field-sets deta hai — "adha update"
kabhi nahi hota:

```js
approved → { qaStatus: 'approved',
             qaApprovedAt: now, qaApprovedById: actorId,
             qaRejectedAt: null, qaRejectedById: null,
             qaNote: null }                           // ← note saaf ho gaya

rejected → { qaStatus: 'rejected',
             qaRejectedAt: now, qaRejectedById: actorId,
             qaApprovedAt: null, qaApprovedById: null }
             // ← qaNote NAHI chhua (schema ne lazmi kar diya, woh data.qaNote se aata hai)

cancelled → { qaStatus: 'cancelled',
              qaApprovedAt: null, qaApprovedById: null,
              qaRejectedAt: null, qaRejectedById: null }
              // ← qaNote NAHI chhua (cancel ki wajah bach jaati hai)

pending  → { qaStatus: 'pending', saare 4 audit null, qaNote: null }
```

**Kyun poora set?** Agar sirf `qaStatus` badalte, to ek reject ke baad approve
karne par purana `qaRejectedAt` reh jaata — record jhoot bolta. "Har status ka
poora set likho" se yeh masla hi paida nahi hota.

**`qaNote` ka farq:**
- approve/pending → `qaNote: null` (masla hal ho gaya, note ki zaroorat nahi)
- reject → note schema se lazmi hai, `data.qaNote` se aata hai
- cancel → note jaisa tha waisa rehta hai

### Shoot item approve → Article step khud update

Sirf shoot items mein ek extra qadam hai:

```js
const updated = await prisma.$transaction(async (tx) => {
  if (nextStatus !== 'cancelled') { /* lock check */ }
  const saved = await updateShootItem(itemId, data, tx);
  await syncWorkOrderSummary(existing.workOrderId, tx);
  return saved;
});

// ⚠️ transaction ke BAAHAR
if (input.qaStatus === 'approved') {
  await syncArticleStepOnApproval(effectiveArticleId, effectiveShootType, actor.id);
}
```

```js
async function syncArticleStepOnApproval(articleId, shootType, actorId) {
  const stepData = shootType === 'web_and_ai_shoot'
    ? { step2WebShootReceived: true, step3AiShootReceived: true }
    : { step2WebShootReceived: true };
  await updateArticleById(articleId, stepData, actorId);   // ← articles.service
}
```

**Business meaning:** agency ne shoot deliver kiya aur QA ne approve kar diya →
article ka "Web Shoot received" aur "AI Shoot received" **khud ba khud** tick
ho jaate hain. Koi insaan manually tick nahi karta.

**Aur `updateArticleById` se guzarna kyun?** Seedha `prisma.article.update`
bhi likha ja sakta tha. Lekin phir timestamp aur `overallStatus` ka logic
duplicate hota. Article ke rules hamesha article ki service se guzarne chahiyein.

> ⚠️ Yeh transaction ke **bahar** hai. Agar item approve ho jaye aur phir
> article update fail ho jaye, to item approved hai par article ka step nahi
> lagega. Koi retry/rollback nahi hai. (Part 14.4)

**Social items mein yeh nahi hai** — social kaam article ke 6 steps se juda nahi.

## 8.7 — Flow: Social Media Tracker (grid banana)

`GET /api/v1/social-media-tracker` — yeh akela "read-model" endpoint hai.
Iska kaam items ko **grid** mein badalna hai: har row = (article × work order),
har column = ek content type.

```
 1  Scope where:
      agency-scoped user → { OR: [{ agencyId: actor.agencyId },
                                   { workOrder: { agencyId: actor.agencyId } }] }
      warna             → {}
      ↳ OR kyun? Item ki apni agency aur uske WO ki agency alag ho sakti hai
        (agency switch ke adhoore case mein). Dono se match karo.

 2  listTrackedSocialItems(where)
      poore include: article (steps), agency (poc), contentType, workOrder (+agency)
      orderBy: createdAt asc, id asc

 3  Grouping: groupKey = `${articleId}::${workOrderId}`
      har group: { article, workOrder, agency, byType: {} }
      byType[contentType.key] = sab se naya item (isNewerItem → updatedAt compare)
      ↳ ek hi (article, WO, type) ke multiple items ho sakte hain (history),
        grid mein sirf latest dikhana hai

 4  Columns: unique contentTypes jo data mein mile
      sort: sortOrder asc, phir label localeCompare
      ↳ Dhyan: columns DATA se bante hain, content_types table se nahi.
        Jis type ka koi item nahi, woh column dikhega hi nahi.

 5  Har group ke liye har column ka cell banao → toColumn(item, allowLiveLink)
      item nahi → { status: 'pending', baaki sab null }
      item hai  → { status: computeStatus(...), itemId, qaNote, postLink,
                    liveAt, submittedAt, approvedAt, rejectedAt, updatedAt,
                    size, color, price }

 6  completedAt = computeWorkOrderCompletedAt(wo, columnEntries)

 7  Response: { columns: [{key,label,allowLiveLink}], rows: [...] }
```

### `computeStatus` — 5 haalaten, is tarteeb mein

```js
function computeStatus(item, allowLiveLink) {
  if (!item) return 'pending';
  if (item.qaStatus === 'cancelled') return 'cancelled';
  if (item.qaStatus === 'rejected')  return 'rejected';
  if (item.qaStatus === 'pending')   return 'needs_qa';
  if (allowLiveLink && item.liveAt && item.postLink) return 'live';
  return 'approved';
}
```

Order ahem hai:
- `pending` → `needs_qa` (UI ke liye zyada maani-khez naam: "QA karna hai")
- `approved` + link + liveAt + type par link allowed → `live` (sab se oopar ka status)
- `approved` par link nahi → `approved`

`allowLiveLink` content type par hai — yani ek type aisa ho sakta hai jis par
link ka concept hi nahi (mesal: "Product Photography"), aur woh kabhi `live`
nahi dikhega, sirf `approved`.

### `computeWorkOrderCompletedAt` — "kab khatam hua" ka hisaab

```js
function computeWorkOrderCompletedAt(wo, columnEntries) {
  // 1. Sirf un cells par chalo jo asal mein active hain
  const activeEntries = columnEntries.filter(
    ([, cell]) => (cell?.itemId || cell?.status !== 'pending') && cell?.status !== 'cancelled');
  if (activeEntries.length === 0) return null;

  // 2. Saare active approved/live hone chahiyein
  const allDone = activeEntries.every(([, c]) => c.status === 'approved' || c.status === 'live');
  if (!allDone) return null;

  // 3. Sab se aakhri timestamp dhoondo
  const candidates = [wo?.qaApprovedAt,
                      ...activeEntries.map(([, c]) => c.liveAt || c.approvedAt || c.updatedAt)]
    .map(v => ({ raw: v, ms: toMs(v) })).filter(x => x.ms !== null);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.ms - a.ms);
  const latest = candidates[0];

  // 4. Sanity: completed kabhi assigned se pehle nahi ho sakta
  const assignedMs = toMs(wo?.createdAt);
  if (assignedMs !== null && latest.ms < assignedMs) return wo?.createdAt ?? null;

  return latest.raw;
}
```

Step 4 ek **defensive clamp** hai: agar data ganda ho (koi timestamp WO banne se
pehle ka), to UI mein "12 Dec ko assign, 8 Dec ko complete" jaisi bakwaas na
dikhe — us soorat mein `createdAt` hi wapis kar do.

## 8.8 — Flow: Eligible articles (agency-aware filtering)

Yeh woh list hai jo work order banate waqt dikhti hai: "kis SKU par abhi kaam
diya ja sakta hai?"

```
GET /api/v1/work-orders/social/eligible-articles?q=shoe&agencyId=uuid-X
GET /api/v1/work-orders/webshoot/eligible-articles?q=shoe&agencyId=uuid-X
```

> Note: yeh dono routes Zod schema use **nahi** karte. Controller seedha
> `typeof req.query.q === 'string'` check karta hai. Yani galat `agencyId`
> (non-UUID) 400 nahi deta — woh bas Prisma tak jaata hai aur khaali list deta hai.

### `agencyId` ka safar

```js
export async function getSocialEligibleArticles(q, actor = null, agencyId = null) {
  const trimmed = q?.trim() || '';
  const resolvedAgencyId = resolveTargetAgencyId(actor, agencyId);   // ← scope
  return listSocialEligibleArticles(trimmed, { agencyId: resolvedAgencyId });
}
```
Agency-scoped user ke liye `agencyId` force ho jaati hai — woh dikhawe ke liye
koi aur agency nahi bhej sakta.

### Andar ka hisaab (social wala; shoot bilkul yahi hai)

```
STEP 1 — Candidate articles
  where: { step6LiveOnShopify: true, ...searchWhere }
  khaali → return []

STEP 2 — Company ke saare ACTIVE content types
  allActiveTypeIds = contentType.findMany({ active: true }).map(id)
  khaali → return []            // koi type hi nahi to kaam bhi nahi

STEP 3 — Agency ke ENABLED types (sirf jab agencyId diya ho)
  agencyContentRate.findMany({ agencyId, enabled: true, contentType: { active: true } })
  agencyEnabledTypeIds = allActiveTypeIds ∩ enabledSet
  khaali → return []            // yeh agency kuch karti hi nahi

STEP 4 — In articles ke SAARE items (CROSS-AGENCY)
  socialWorkOrderItem.findMany({
    articleId: { in: [...] },
    contentTypeId: { in: allActiveTypeIds },
  })
  ⚠️ agencyId filter JAAN-BOOJH KAR nahi hai:
     "Cross-agency lookup: agencyId filter intentionally omitted so work from
      other agencies counts."
     Kyun? Kyunke lock cross-agency hai (Part 8.3b). Doosri agency ka pending
     Reel bhi is agency ko rokta hai.

STEP 5 — Har article par do sawal
  latestByType = getLatestItemByType(items, it => it.contentTypeId)

  (a) "Company ke saare active types approved ho gaye?"
        allActiveTypeIds.every(id => latestByType.get(id)?.qaStatus === 'approved')
        haan → HIDE (is SKU par kuch bacha hi nahi)

  (b) agencyId nahi diya? → SHOW (bas itna hi check tha)

  (c) "Is agency ke enabled types mein se KOI EK bhi khula hai?"
        agencyEnabledTypeIds.some(id => {
          const st = latestByType.get(id)?.qaStatus;
          return !st || st === 'cancelled';         // kabhi assign nahi hua, ya cancel ho gaya
        })
        haan → SHOW,  nahi → HIDE
```

### Teen asool jo in steps mein chhupe hain

**1. "Hide" ka paimana company-wide hai, agency-wide nahi.**
Step (a) `allActiveTypeIds` dekhta hai. Yani SKU tabhi ghayab hota hai jab
**company ke** saare types ho chuke hon — chahe is agency ne kuch bhi na kiya ho.

**2. "Show" ka paimana agency-wide hai.**
Step (c) `agencyEnabledTypeIds` dekhta hai. Agency X ko sirf woh SKU dikhein
jin par **X kuch kar sakti hai**.

**3. `cancelled` = khula.**
`!st || st === 'cancelled'` — do haalaten "khula" mani jaati hain: kabhi assign
hi nahi hua, ya ho kar cancel ho gaya. Yahi Part 8.3b ka lock ka doosra rukh hai.

### Shoot wali list ka farq

Bilkul wahi dhancha, teen chhote farq:

1. 🔴 **Gate ab hai hi nahi (29 Dec).** Pehle `step1SampleReceived: true` tha.
   Ab STEP 1 ka `where` sirf search text hai:
   ```js
   const articles = await prisma.article.findMany({
       where: {
           // step1SampleReceived: true,     ← comment ho gaya
           ...searchWhere,
       },
       select: baseSelect,
       orderBy: [{ skuCode: 'asc' }],
   });
   ```
   Yani **poore DB ka har article** candidate hai; sirf item-lock wala filter
   (STEP 5) bachta hai. Social wali list ka `step6LiveOnShopify: true` gate
   **jyun ka tyun** hai — sirf shoot wala khula hai.

   > ⚠️ **Performance:** yeh query `take`/`skip` ke bagair poori `articles`
   > table uthaati hai, phir `shootWorkOrderItem` ki ek aur poori query karti
   > hai, phir JS memory mein filter karti hai. Pehle Step-1 gate khud ek bara
   > filter tha jo yeh bojh kam rakhta tha. Ab 10,000 SKU = 10,000 rows har
   > dafa dropdown kholne par (Part 14.7).

2. `requiredShootTypes = ['web_and_ai_shoot']` — hard-coded array, DB se nahi
3. Rate card `agencyShootRate` se aata hai, aur wahan `contentType: { active: true }`
   wala extra check nahi hai (shoot type enum hai, table nahi)

## 8.9 — Flow: Agency banana / badalna / "delete"

### Create — `POST /api/v1/agencies` (admin only)

```
1  createAgencySchema.parse
2  name trim + khaali check → 400
3  findAgencyByName → mila to 409
4  normalizeShootRates(payload.priceList?.shootRates ?? payload.shootRates)
     ├─ alias map se canonical type
     ├─ duplicate rows ko merge (enabled OR, price prefer enabled wali)
     └─ HAMESHA poori list wapis: VALID_SHOOT_TYPES.map(... || { enabled:false, price:null })
5  normalizeContentRates(...)
     ├─ listActiveContentTypes() se valid ID ka Set
     └─ anjaan/inactive contentTypeId chup-chaap SKIP ho jaata hai (error nahi)
6  createAgency(data, { shootRates, contentRates })  ← $transaction
7  201 { agency }
```

**Do shakalein qubool hoti hain:** `{ priceList: { shootRates, contentRates } }`
aur seedhe top-level `{ shootRates, contentRates }`. Dono jagah
`payload.priceList?.X ?? payload.X` likha hai — purane frontend ke liye backward
compatibility.

**Normalize ka sab se ahem hissa:**
```js
const price = enabled ? normalizePrice(item.price, label) : null;
```
Agar `enabled: false` hai to price **zabardasti `null`** ho jaati hai. Yani
"band hai par rate yaad hai" wali haalat ban hi nahi sakti.

### Update — `PATCH /api/v1/agencies/:id`

`updateAgency()` do kaam karta hai, dono optional:
```js
prisma.$transaction(async (tx) => {
  if (data && Object.keys(data).length > 0) await tx.agency.update({ where: { id }, data });
  if (Array.isArray(shootRates) || Array.isArray(contentRates)) {
    await upsertAgencyPriceList(tx, id, shootRates ?? [], contentRates ?? []);
  }
  return tx.agency.findUnique({ where: { id }, select: agencySelect });
});
```
`upsert` use hota hai — yani rate pehle se ho to update, na ho to create.
Kabhi delete nahi hota, bas `enabled: false` ho jaata hai.

### "Delete" — `DELETE /api/v1/agencies/:id`

```js
export async function deleteAgencyService(id) {
  await getAgencyByIdService(id);              // mojood hai? warna 404
  return updateAgency(id, { active: false });  // ← SOFT delete
}
```
Response: `{ message: 'Agency deactivated successfully', agency }`

**Kyun soft?** `onDelete: Restrict` (Part 3.5). Agar asal delete hota to Prisma
P2003 deta aur request fail hoti. Aur business ke lehaz se: purane paise ka
record kabhi nahi mitna chahiye.

---

# PART 9 — CONTENT TYPES: configuration-as-data

Yeh module chhota hai par ek bara asool sikhata hai: **jo cheez kal badal sakti
hai, woh code mein nahi, data mein honi chahiye.**

```
content_types table:  key, label, description, allowLiveLink, active, sortOrder
```

Agar yeh enum hota (`enum ContentType { reel, story, post }`), to naya type add
karne ke liye: schema badlo → migration likho → deploy karo. Table hone se:
admin UI par ek form bharta hai, bas.

### Teen rules jo service enforce karti hai

**1. `key` unique hai aur sirf create par set hota hai**
```js
const existingKey = await findContentTypeByKey(input.key);
if (existingKey) throw 409 CONFLICT `Content type "${input.key}" already exists`;
```
`updateContentTypeSchema` mein `key` hai hi nahi — yani key **kabhi badal nahi
sakti**. Kyun? Kyunke tracker ke columns `key` par bante hain, aur rate cards
`contentTypeId` par. Key badalne se purana data orphan ho jaata.

**2. `label` bhi unique hai (case-insensitive)**
```js
findContentTypeByLabel(label)   // { label: { equals: label, mode: 'insensitive' } }
```
Create par bhi, aur update par bhi — lekin update par ek chalaki ke saath:
```js
if (input.label !== undefined && input.label.toLowerCase() !== existing.label.toLowerCase()) {
  const duplicate = await findContentTypeByLabel(input.label);
  if (duplicate && duplicate.id !== id) throw 409;
}
```
Pehla check: label asal mein badla bhi hai ya nahi (sirf casing badalna allowed).
Doosra: `duplicate.id !== id` — apne aap se conflict na ho.

**3. `includeInactive` sirf admin ke liye**
```js
export async function getAllContentTypes(query, actor) {
  const includeInactive = query.includeInactive && actor?.role === 'admin';
  return listContentTypes({ includeInactive });
}
```
Editor/viewer `?includeInactive=true` bhej bhi dein, to flag chup-chaap `false`
ho jaata hai — 403 nahi milta. **Yeh jaan-boojh kar hai:** "tumhe woh cheez
dikhai nahi degi" aur "tumhe mana kiya gaya" mein farq hai. Inactive types
dekhna koi raaz nahi, bas shor hai.

### Deactivate ka asar (bohot door tak jaata hai)

`PATCH /content-types/:id { active: false }` ke baad:

```
1. GET /content-types            → woh type list mein nahi (non-admin)
2. Naya social item add          → 400 INACTIVE_CONTENT_TYPE
3. Eligible articles             → woh type `allActiveTypeIds` mein nahi,
                                   yani uska hona/na hona hide/show par asar nahi karta
4. Agency rate normalize         → us type ki rate chup-chaap SKIP ho jaati hai
5. PURANE items                  → bilkul zinda rehte hain (onDelete: Restrict)
6. Tracker grid                  → purane items ka column phir bhi dikhega
                                   (columns data se bante hain, active flag se nahi)
```

Yani deactivate ka matlab hai: **"aaj se naya kaam nahi, purana kaam mehfooz"**.

---

# PART 10 — REQUEST/RESPONSE CONTRACT

## 10.1 — Response ki shakal

**Kamyabi — hamesha ek named key ke andar:**
```json
{ "article":      { ... } }
{ "articles":     [ ... ] }
{ "workOrder":    { ... } }
{ "workOrders":   [ ... ] }
{ "item":         { ... } }
{ "items":        [ ... ] }
{ "user":         { ... } }
{ "users":        [ ... ] }
{ "agency":       { ... } }
{ "agencies":     [ ... ] }
{ "contentType":  { ... } }
{ "contentTypes": [ ... ] }
{ "deleted":      { "id": "...", "skuCode": "..." } }
{ "columns": [...], "rows": [...] }                    ← tracker
{ "accessToken": "...", "user": { ... } }              ← login (naked, no wrapper)
{ "message": "Agency deactivated successfully", "agency": {...} }  ← agency delete
```

**Naya key kyun, naked object kyun nahi?** Taake baad mein `meta`, `pagination`
ya `warnings` add ho sake bina breaking change ke.

**Error — hamesha bilkul ek jaisa:**
```json
{ "error": { "code": "MACHINE_READABLE", "message": "Insaan ke parhne ke liye" } }
```
Kabhi-kabhi ek teesri key:
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": { ... } } }
```

**`code` aur `message` ka batwara:**
- `code` — frontend `if/switch` ke liye. Kabhi mat badlein.
- `message` — insaan ke liye. Jab chahe behtar kar lein.

## 10.2 — Status codes jo yeh backend bhejta hai

| Code | Kab | Misaal |
|---|---|---|
| **200** | GET/PATCH/DELETE kamyab | list, update, soft delete |
| **201** | POST se naya bana | article, work order, item, user |
| **400** | Input ya business gate fail | VALIDATION_ERROR, STEP_6_REQUIRED, RATE_DISABLED, LIVE_LINK_REQUIRED, INVALID_CATEGORY, INACTIVE_CONTENT_TYPE |
| **401** | Kaun ho? pata nahi | UNAUTHORIZED, INVALID_TOKEN, INVALID_CREDENTIALS |
| **403** | Pata hai kaun ho, par ijazat nahi | FORBIDDEN, ACCOUNT_INACTIVE |
| **404** | Cheez mojood nahi | NOT_FOUND |
| **409** | Aapas mein takraar | CONFLICT, ITEM_LOCKED |
| **413** | Body 100kb se bari | PAYLOAD_TOO_LARGE |
| **500** | Hamari galti | INTERNAL_ERROR (message chhupa hua) |
| **503** | DB down | health/ready |

**401 vs 403 ka farq (aksar ghalat hota hai):**
- 401 = "tum kaun ho mujhe nahi pata" → login karo
- 403 = "tum kaun ho pata hai, par yeh tumhara kaam nahi" → login se faida nahi

`ACCOUNT_INACTIVE` 403 hai, 401 nahi — kyunke username/password **sahi** the.
Masla identity ka nahi, ijazat ka hai.

**409 ITEM_LOCKED** is API ka sab se khaas code hai — iska matlab hai "yeh kaam
kisi aur jagah pehle se khula hai", aur frontend ko user ko yeh batana chahiye
ke kahan.

## 10.3 — Health endpoints (monitoring ke liye)

```
GET /api/v1/health        → 200 { status: 'ok', uptimeSeconds }
                             DB ko chhoota bhi nahi — sirf "process zinda hai?"

GET /api/v1/health/ready  → 200 agar DB up, 503 agar down
{
  status: 'ok' | 'degraded',
  timestamp, uptimeSeconds,
  database: { status: 'up'|'down', latencyMs },
  memoryMb, nodeVersion
}
```

**Do alag endpoints kyun?**
- `/health` → **liveness**: "kya is container ko restart karna chahiye?" (DB down
  hone par restart se kuch nahi hota, isi liye yeh DB check nahi karta)
- `/health/ready` → **readiness**: "kya is container ko traffic bhejna chahiye?"
  (DB down → traffic mat bhejo, par restart bhi mat karo)

`getReadiness()` kabhi throw nahi karta — DB error pakar kar `'down'` likh deta
hai. Monitoring endpoint ka khud crash hona bekaar hai.

Aur `pinoHttp` mein health ko `autoLogging.ignore` kiya gaya hai, warna har
10 second ke health check se logs bhar jaate.

## 10.4 — SPA fallback (`app.js` ka aakhri hissa)

```js
const distPath = path.resolve(__dirname, '../../frontend/dist');
app.use(express.static(distPath));

app.use((req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'));
});
```

**Matlab:** yeh ek hi Node process **dono** cheezein serve karta hai — API bhi
aur React app bhi. Alag web server (nginx) ki zaroorat nahi.

**Kaam kaise karta hai:** user `/work-orders` par refresh kare →
1. `express.static` mein aisi koi file nahi
2. path `/api` se shuru nahi hota → `index.html` bheja gaya
3. Browser React app load karta hai
4. React Router URL dekh kar WorkOrdersPage render karta hai

**Shart:** `frontend/dist` mojood hona chahiye. `npm run build` chalaye bina
backend start karoge to har non-API route par `ENOENT` error aayega.
(Abhi `dist` mojood hai aur build pass hai.)

---

# PART 11 — CROSS-MODULE CONNECTIONS

Yeh hissa woh dikhata hai jo file structure se nazar nahi aata: konsa module
kis par bharosa karta hai.

```
┌──────────────────────────────────────────────────────────────────────────┐
│  LOGIN                                                                    │
│  auth.service → repo.findUserByUsername → bcrypt → jwt.sign               │
│      ↓ accessToken                                                        │
│  authenticate → prisma.user.findUnique → req.user                        │
│      ↓                                                                    │
│  authorize(...roles) → role gate                                         │
│      ↓                                                                    │
│  service → assertAgencyAccess → agency gate                              │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│  WORK ORDER BANANA                                                        │
│                                                                           │
│  work-orders.service.createNewWorkOrder                                  │
│    ├─ findArticleSummaryById       → steps gate (sirf step6; step1 hata)│
│    ├─ findAgencyWithRatesById      → rate card                           │
│    ├─ buildAgencyRateMaps          → Map banayi                          │
│    ├─ resolveItemPrice             → price fix hui                       │
│    ├─ findActiveSocial/ShootItemLock → cross-WO lock                     │
│    ├─ tx.workOrder.create          → WO + nested items                   │
│    └─ syncWorkOrderSummary         → 5 summary fields                    │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│  SHOOT ITEM APPROVE — sab se lamba chain                                 │
│                                                                           │
│  PATCH /work-orders/shoot-items/:itemId { qaStatus: 'approved' }         │
│    │                                                                      │
│    ├─ shoot-items.service.updateShootItemById                            │
│    │    ├─ buildShootQaFields         → poora audit set                  │
│    │    ├─ findActiveShootItemLock    → lock (cancel ke ilawa)           │
│    │    ├─ updateShootItem            (tx)                                │
│    │    └─ syncWorkOrderSummary       (tx) → WO ka status/paisa          │
│    │                                                                      │
│    └─ syncArticleStepOnApproval       (tx ke BAHAR)                      │
│         └─ articles.service.updateArticleById                            │
│              ├─ step2WebShootReceived = true + timestamp                 │
│              ├─ step3AiShootReceived  = true + timestamp                 │
│              └─ deriveOverallStatus   → article.overallStatus            │
│                                                                           │
│  Asar: ArticlesPage ka Step 2/3, WorkOrdersPage ka status aur paisa,     │
│        aur social eligible-articles list (ab Step 6 ke qareeb hai)       │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│  SOCIAL ITEM LIVE KARNA                                                   │
│                                                                           │
│  PATCH /work-orders/social-items/:itemId { postLink: "https://..." }     │
│    ├─ data.liveAt = now (agar pehle se nahi tha)                         │
│    ├─ updateSocialItem (tx)                                               │
│    └─ syncWorkOrderSummary (tx)                                           │
│         └─ allDone check: qaStatus==='approved' || liveAt || postLink     │
│              → WO status 'done' ho sakta hai BINA QA approve ke          │
│                                                                           │
│  Asar: tracker grid mein cell 'live' (agar allowLiveLink true hai)       │
└──────────────────────────────────────────────────────────────────────────┘
```

## 11.1 — Module dependency graph (asal imports)

```
app.js
 └── routes/index.js
      ├── health.routes          → health.controller → health.service → health.repository
      ├── auth.routes            → [validate] → auth.controller → auth.service → auth.repository
      ├── users.routes           → [authenticate, authorize('admin')] → users.*
      ├── articles.routes        → [authenticate] → articles.*
      ├── agencies.routes        → [authenticate] → agencies.*
      ├── content-types.routes   → [authenticate] → content-types.*
      ├── work-orders.routes     → [authenticate] → work-orders.*
      │                                           ├── social-items.controller
      │                                           └── shoot-items.controller
      └── social-media-tracker.routes → [authenticate] → social-media-tracker.*

SHARED CORE (layer cross karte hain, jaan-boojh kar):
  work-orders-pricing.js  ←── social-items.service
                          ←── shoot-items.service
  work-orders.repository  ←── social-items.service  (syncWorkOrderSummary, findAgencyWithRatesById)
                          ←── shoot-items.service   (wahi dono)
  articles.service        ←── shoot-items.service   (updateArticleById)
```

**Ek ahem baat:** `social-items` aur `shoot-items` ke apne `routes.js` **nahi**
hain. Unke controllers ko `work-orders.routes.js` import karta hai. Kyun?
Kyunke URL `/work-orders/...` ke neeche hi hain — alag router ka faida nahi.

## 11.2 — Route order ka ek ahem nukta

`work-orders.routes.js` mein tarteeb ittefaq nahi hai:

```js
// 1. Khaas (literal) raaste pehle
router.get('/social/eligible-articles', ...);
router.patch('/social-items/:itemId', ...);
router.delete('/social-items/:itemId', ...);
router.get('/webshoot/eligible-articles', ...);
router.patch('/shoot-items/:itemId', ...);
router.delete('/shoot-items/:itemId', ...);

// 2. Nested
router.get('/:id/social-items', ...);
router.post('/:id/social-items', ...);
router.get('/:id/shoot-items', ...);
router.post('/:id/shoot-items', ...);

// 3. Generic sab se AAKHIR mein
router.get('/', ...);
router.get('/:id', ...);          // ← agar yeh oopar hota to sab kuch kha jaata
router.post('/', ...);
router.patch('/:id', ...);
router.delete('/:id', ...);
```

Agar `GET /:id` pehle hota, to `GET /social/eligible-articles` ko Express
`id = "social"` samajh kar `getWorkOrderById("social")` chala deta → 404 ya
Prisma error. **Express pehla match leta hai, best match nahi.**

---

# PART 12 — REFERENCE

## 12.1 — Saari API endpoints

**Health (khula)**
```
GET    /api/v1/health                              liveness
GET    /api/v1/health/ready                        readiness (DB ping)
```

**Auth (khula)**
```
POST   /api/v1/auth/login                          { username, password }
```

**Users (admin only, poora module)**
```
GET    /api/v1/users
POST   /api/v1/users                               { name, username?, email, password, role, agencyId? }
PATCH  /api/v1/users/:id/status                    { active: boolean }
```

**Articles** (31 Dec par 6 classification fields add hue)
```
GET    /api/v1/articles                            a/e/v
       ?overallStatus=   ✅ chalta hai  (not_started|pending|delayed|done)
       ?vendor=          ✅ chalta hai  (contains, case-insensitive)
       ?q=               ✅ chalta hai  (9 columns par OR)
       ?articleDepartment=  ❌ accept hota hai, LAGTA NAHI  (Part 14.9a)
       ?articleClass=       ❌ accept hota hai, LAGTA NAHI
       ?articleSubclass=    ❌ accept hota hai, LAGTA NAHI
       ?articleType=        ❌ accept hota hai, LAGTA NAHI

GET    /api/v1/articles/:id                        a/e/v
POST   /api/v1/articles                            a/e
       { skuCode,                                   ← lazmi, 2–64, UPPERCASE
         articleCode?, articleColor?,               ← sab optional, max 120
         articleDepartment?, articleClass?,            '' aur null dono → null
         articleSubclass?, articleType?,
         name?, vendor? }
PATCH  /api/v1/articles/:id                        a/e
       { articleCode?, articleColor?, articleDepartment?, articleClass?,
         articleSubclass?, articleType?, name?, vendor?,
         step1..step6? }
       ↑ (a) kam az kam ek field lazmi (`.refine`)
         (b) schema abhi bhi step1 + step4 qubool karta hai, magar UI inhein
             bhejta nahi — API se seedha bhejna hi akela raasta hai (Part 8.2)
         (c) step6 par gate: step2 + step3 dono lazmi, warna 400 VALIDATION_ERROR
DELETE /api/v1/articles/:id                        admin  ⚠️ CASCADE
```

**Agencies**
```
GET    /api/v1/agencies?active=&search=            a/e/v
GET    /api/v1/agencies/:id                        a/e/v
POST   /api/v1/agencies                            admin  { name, pocName?, pocPhone?, active?, priceList? }
PATCH  /api/v1/agencies/:id                        admin
DELETE /api/v1/agencies/:id                        admin  ⚠️ SOFT (active: false)
```

**Content types**
```
GET    /api/v1/content-types?includeInactive=true  a/e/v  (flag sirf admin ke liye chalta hai)
POST   /api/v1/content-types                       admin  { key, label, description?, allowLiveLink?, sortOrder?, active? }
PATCH  /api/v1/content-types/:id                   admin  { label?, description?, allowLiveLink?, sortOrder?, active? }
```

**Work orders**
```
GET    /api/v1/work-orders/social/eligible-articles?q=&agencyId=     a/e/v
GET    /api/v1/work-orders/webshoot/eligible-articles?q=&agencyId=   a/e/v
GET    /api/v1/work-orders?agencyId=&category=&qaStatus=&articleId=&q=  a/e/v
GET    /api/v1/work-orders/:id                     a/e/v
POST   /api/v1/work-orders                         a/e
PATCH  /api/v1/work-orders/:id                     a/e    { category?, agencyId?, qaStatus?, strictRates?, preserveManualPrices? }
DELETE /api/v1/work-orders/:id                     admin  ⚠️ CASCADE (items)
```

**Social items** (⚠️ `strictRates` / `preserveManualPrices` yahan accept nahi hote — Part 14.6)
```
GET    /api/v1/work-orders/:id/social-items        a/e/v
POST   /api/v1/work-orders/:id/social-items        a/e    { articleId, contentTypeId, agencyId?, size, color?, qty?, price?, postLink?, liveAt?, qaNote? }
PATCH  /api/v1/work-orders/social-items/:itemId    a/e    (saare fields optional + qaStatus; reject par qaNote lazmi)
DELETE /api/v1/work-orders/social-items/:itemId    a/e
```

**Shoot items** (⚠️ wahi flag masla)
```
GET    /api/v1/work-orders/:id/shoot-items         a/e/v
POST   /api/v1/work-orders/:id/shoot-items         a/e    { articleId, shootType, agencyId?, size, color?, price?, qaNote? }
PATCH  /api/v1/work-orders/shoot-items/:itemId     a/e    (saare fields optional + qaStatus; reject par qaNote lazmi)
DELETE /api/v1/work-orders/shoot-items/:itemId     a/e
```

**Tracker**
```
GET    /api/v1/social-media-tracker                a/e/v   → { columns, rows }
```

## 12.2 — Saare error codes

| Code | Status | Kahan se |
|---|---|---|
| `UNAUTHORIZED` | 401 | authenticate (header/user/active) |
| `INVALID_TOKEN` | 401 | authenticate (jwt verify fail) |
| `INVALID_CREDENTIALS` | 401 | auth.service (user ya password galat) |
| `ACCOUNT_INACTIVE` | 403 | auth.service |
| `FORBIDDEN` | 403 | authorize + assertAgencyAccess |
| `NOT_FOUND` | 404 | notFound + har service ka existence check |
| `CONFLICT` | 409 | duplicate SKU / agency name / WO code / content type key / user email |
| `ITEM_LOCKED` | 409 | cross-WO item lock + request ke andar duplicate |
| `VALIDATION` | 400 | validate middleware + toota JSON |
| `VALIDATION_ERROR` | 400 | controller Zod parse + galat price + galat qty |
| ~~`STEP_1_REQUIRED`~~ | ~~400~~ | 🔴 **DEAD (29 Dec se)** — pehle web_shoot bina Sample Received ke rokta tha; ab teenon throw sites comment ho chuki hain, yeh code kabhi nahi aata |
| `STEP_6_REQUIRED` | 400 | social bina Live on Shopify ke |
| `RATE_DISABLED` | 400 | strictRates + card par type enabled nahi (⚠️ sirf `POST /work-orders` nested items aur agency-switch se — item endpoints par flag strip ho jaata hai, Part 14.6) |
| `INVALID_CATEGORY` | 400 | social item web_shoot WO mein (ya ulta) |
| `INACTIVE_CONTENT_TYPE` | 400 | band content type ka item |
| `LIVE_LINK_REQUIRED` | 400 | liveAt bina postLink ke |
| `INVALID_AGENCY` | 400 | users.service P2003 mapping |
| `SELF_DEACTIVATION_NOT_ALLOWED` | 400 | admin apne aap ko band kar raha ho |
| `PAYLOAD_TOO_LARGE` | 413 | body > 100kb |
| `INTERNAL_ERROR` | 500 | errorHandler default (aur agencies.service ke errors) |

## 12.3 — Prisma error codes jo handle hue hain

| Prisma | Matlab | Kahan pakra gaya | Banta hai |
|---|---|---|---|
| `P2002` | unique constraint toota | work-orders, social-items, shoot-items, content-types, users | 409 CONFLICT / 409 ITEM_LOCKED |
| `P2025` | record nahi mila (update/delete par) | work-orders, social-items, shoot-items, content-types | 404 NOT_FOUND |
| `P2003` | foreign key toota | users.service | 400 INVALID_AGENCY |

`createNewWorkOrder` ka P2002 handling sab se zehen-mand hai:
```js
const target = Array.isArray(err?.meta?.target) ? err.meta.target.join(',') : String(err?.meta?.target || '');
if (target.includes('content_type') || target.includes('shoot_type')) throw 409 ITEM_LOCKED;
throw 409 CONFLICT `Work order with code "${workOrderCode}" already exists`;
```
Ek hi P2002 do bilkul alag wajahon se aa sakta hai (duplicate WO code, ya
duplicate item), aur yeh code `meta.target` dekh kar faisla karta hai.

## 12.4 — Seed data (demo logins)

`prisma/seed.js` yeh banata hai:

| Email | Password | Role | Agency |
|---|---|---|---|
| `admin@skulogo.local` | `Admin@12345` | admin | — |
| `editor@skulogo.local` | `Editor@12345` | editor | — |
| `alpha.viewer@skulogo.local` | `Agency@12345` | viewer | Creative Pixel Agency |
| `beta.viewer@skulogo.local` | `Agency@12345` | viewer | BrightWave Media |

Plus: 2 agencies, content types, articles, work orders, items.

> 🔴 **Yeh seed fresh DB par chalta nahi — teen alag wajah se** (31 Dec par
> dobara jaancha gaya, poori tafseel Part 14.10):
> 1. `ensureAdmin()` ka `upsert` `username` bhejta hi nahi, jab ke woh schema
>    mein required hai → pehle hi qadam par Prisma validation error.
> 2. `createNewUser` bina username ke `''` bana deta hai; doosre user par
>    `username` ka unique constraint `P2002` dega. Seed mein 4 users hain.
> 3. Shoot item defs abhi bhi `'web_shoot'` / `'ai_shoot'` bhejte hain, jab ke
>    `ShootContentType` mein ab sirf `'web_and_ai_shoot'` hai → invalid enum.
>
> Aur upar wali table bhi gumraah kar sakti hai: woh **emails** dikhati hai,
> magar `POST /auth/login` ka body `{ username, password }` hai. Seed ko theek
> karte waqt har user ke liye ek `username` bhi decide karna padega.

**Seed ka ek achha pattern (aur isi ki wajah se woh tuta bhi hai):** woh
`prisma.*.create` seedha nahi karta, balke apni hi services bulata hai:
```js
import { createNewArticle, updateArticleById } from '../src/modules/articles/articles.service.js';
import { createNewWorkOrder } from '../src/modules/work-orders/work-orders.service.js';
import { addSocialItemToWorkOrder, updateSocialItemById } from '../src/modules/social-items/social-items.service.js';
```
**Faida:** seed data wahi rules follow karta hai jo asal app follow karta hai —
yani seed khud ek integration test ka kaam deta hai. Item-lock, rate resolution,
`syncWorkOrderSummary`, `syncArticleStepOnApproval` — sab seed chalate waqt sach
mein chalte hain.

**Nuqsan (jo abhi saamne aaya):** services ke neeche **Zod nahi hota**. Seed
service ko seedha call karta hai, isliye `shootTypeEnum` ya
`createShootItemSchema` ka koi gate us par nahi lagta — galat value Prisma tak
pahunch jaati hai. Isi liye `'web_shoot'` wali ghalti seed mein zinda reh gayi
jab ke API par woh kabhi na chalti. **Sabak:** jo normalization/validation
service ke andar hai (jaise `normalizeNullableString`, `normalizePositiveQty`)
woh seed ko bhi bachaati hai; jo sirf schema mein hai, woh nahi.

---

# PART 13 — PADHNE KA TAREEQA (practical)

## Naye feature ko samajhne ka order

```
1. *.routes.js      → URL kya hai, kaun bula sakta hai
2. *.schema.js      → input kaisa hona chahiye
3. *.service.js     → ASAL LOGIC (90% waqt yahi chahiye hota hai)
4. *.repository.js  → DB se kya aa raha hai
5. schema.prisma    → us data ki asal shakal
```

## Debug karne ka order

```
1. Response ka `error.code` padho
      → Part 12.2 ki table mein dhoondo → seedha us function par jao

2. Server log dekho
      pino line: "POST /api/v1/... 409 23ms"
      500 ho to poora stack `err` ke andar hoga

3. Layer by layer:
      401/403  → authenticate / authorize / assertAgencyAccess
      400      → schema (Zod) ya service ka gate
      404      → service ka existence check
      409      → lock check ya unique constraint
      500      → service/repository (asal message log mein hai, response mein nahi)

4. Lock ka shak ho to yeh query chalao:
      SELECT id, work_order_id, agency_id, qa_status
      FROM social_work_order_items
      WHERE article_id = '...' AND content_type_id = '...' AND qa_status <> 'cancelled';
```

## Naya module banane ki recipe

```
src/modules/<naam>/
  <naam>.routes.js       authenticate + authorize + handler mapping
  <naam>.schema.js       Zod: params, query, body
  <naam>.controller.js   parse → service → status code
  <naam>.service.js      gates, rules, transactions
  <naam>.repository.js   Prisma + shared select/include constant

Phir: routes/index.js mein router.use('/<naam>', <naam>Routes)
```

**Checklist jo is codebase ke patterns se mail khaye:**
- [ ] Repository mein ek shared `select`/`include` constant ho
- [ ] Har repository function `tx = prisma` default le
- [ ] Service HTTP se bilkul anjaan ho (sirf `err.statusCode` + `err.code` set kare)
- [ ] Controller mein koi `if` business rule ka na ho
- [ ] Jo cheezein ek saath badalni hain, woh ek `$transaction` mein hon
- [ ] Derived fields (status, totals) hamesha service calculate kare, input se na le
- [ ] Agar items ko chhoo rahe ho to `syncWorkOrderSummary` bulana na bhoolein

---

# PART 14 — JO ABHI MOJOOD NAHI (imandari se)

Yeh hissa sab se ahem hai. Yahan woh cheezein hain jo code padhne se sabit
hoti hain — andaza nahi.

## 14.1 — Sab se bara masla: MIGRATIONS (31 Dec par poori tarah dobara jaanchi gayi)

Pichle version mein likha tha: "schema aur migrations bilkul alag ho chuke
hain." **Us tasveer ka aadha hissa ab badal chuka hai, aur ek naya masla bhi
paida ho gaya hai.** Yeh poora section is round mein dobara likha gaya hai.

### Jo is machine par mila (verified)

```
backend/prisma/migrations/
├── 0_init/                                        ← 333 lines, NAYA
├── 20261202090429_init_sku_tracker_sdd/           ← 162 lines
├── 20261208073818_add_content_types_and_social_items/   ← 75
├── 20261208083546_add_social_item_size_color_price/     ← 4
├── 20261208095758_add_social_item_agency/               ← 14
├── 20261208101518_merge_shoot_categories/               ← 62
├── 20261208112859_add_content_type_description_and_live_link/ ← 3
└── migration_lock.toml
```

`0_init/migration.sql` ek **poora baseline** hai jo mojooda `schema.prisma` se
match karta hai. Line-by-line check kar ke dekha gaya:

| Cheez jo pehle missing thi | `0_init` mein? |
|---|---|
| `agency_shoot_rates` + `agency_content_rates` tables | ✅ hain |
| `users.username` (required, unique) | ✅ hai |
| `agencies.date_limit` | ✅ hai (line 29) |
| `work_orders.total_quantity / total_amount / rejected_amount / approved_amount` | ✅ chaaron hain |
| `social_work_order_items.qty` | ✅ hai |
| `articles.article_qa_done` + `_at` | ✅ hain (line 76–77) |
| `cancelled` in `QaStatus` / `SocialQaStatus` / `OverallStatus` | ✅ teenon mein |
| `ShootContentType = ('web_and_ai_shoot')` | ✅ sahi value |
| 31 Dec wale 6 classification columns | ✅ hain (line 55–60) |

**Yani schema ↔ baseline ka farq ab zero hai.** Pichla sab se bara masla —
"fresh DB par code chalega hi nahi" — is machine par hal ho chuka hai.

### 🔴 Magar do nayi, bari baatein

**(a) `0_init/` git mein hai hi nahi.**

```
$ git ls-files backend/prisma/
backend/prisma/migrations/20261202090429_init_sku_tracker_sdd/migration.sql
backend/prisma/migrations/20261208073818_.../migration.sql
... (5 aur purani migrations)
backend/prisma/migrations/migration_lock.toml
backend/prisma/schema.prisma
backend/prisma/seed.js

$ git status --porcelain --ignored backend/prisma/
!! backend/prisma/migrations/0_init/          ← IGNORED
```

Wajah `backend/.gitignore` mein hai:
```
prisma/
```

Yeh ek line poori `prisma/` folder ko ignore karti hai. `schema.prisma` aur
`seed.js` sirf isliye tracked hain kyunke woh **is line se pehle** add ho chuki
thin (git already-tracked files par gitignore nahi lagata). Har **nayi** file
us folder mein — jaise `0_init/` — chup-chaap ignore ho jaati hai.

> **Asar:** jo kaam is machine par ho chuka hai, woh kisi doosre developer,
> CI, ya production tak **kabhi nahi pahunchega**. Repo clone karne wale ko
> ab bhi wahi purana, tuta hua chain milega. Yani masla "hal" nahi hua — woh
> **chhup gaya hai**, aur sirf isi laptop par.

**(b) Ab `0_init` aur purani chain ek saath mojood hain → takraav.**

Prisma migrations ko **folder ke naam ke lexicographic order** mein chalata hai.
`'0' (0x30) < '2' (0x32)`, isliye:

```
1. 0_init                                 → CREATE TYPE "Role" ...   ✅ ban gaya
2. 20261202090429_init_sku_tracker_sdd    → CREATE TYPE "Role" ...   ❌ ERROR
                                             type "Role" already exists
```

Purani migrations mein `IF NOT EXISTS` nahi hai (dekha: `CREATE TYPE "Role" AS
ENUM (...)` seedha). Yani:

| Situation | Kya hoga |
|---|---|
| Mojooda dev DB (jahan `_prisma_migrations` pehle se bhari hai) | ✅ chalti rahegi |
| **Fresh DB + `prisma migrate deploy`** | ❌ doosri migration par crash |
| `prisma migrate reset` | ❌ wahi crash |
| Naya developer (repo clone) | ❌ `0_init` milega hi nahi → purana tuta chain |

### Hal (teen qadam, isi tarteeb mein)

**1. `.gitignore` theek karein — yeh sab se pehle.**
```diff
- prisma/
+ prisma/migrations/dev.db
+ /generated/prisma
```
`prisma/` ko poora ignore karna ghalat hai: `schema.prisma`, `migrations/` aur
`seed.js` — teenon ko version control mein hona **chahiye**. Woh aapke DB ka
source of truth hain.

**2. Purani chain hatayein, sirf baseline rakhein.**
Kyunke `0_init` mein poora current schema hai, purani 6 migrations ki ab koi
zaroorat nahi — aur woh sirf takraav paida kar rahi hain:
```bash
cd backend/prisma/migrations
rm -rf 20261202090429_init_sku_tracker_sdd \
       20261208073818_add_content_types_and_social_items \
       20261208083546_add_social_item_size_color_price \
       20261208095758_add_social_item_agency \
       20261208101518_merge_shoot_categories \
       20261208112859_add_content_type_description_and_live_link
```

**3. Mojooda DB par baseline ko "pehle se applied" mark karein.**
(Warna Prisma `0_init` ko dobara chalane ki koshish karegi.)
```bash
cd backend
npx prisma migrate resolve --applied 0_init
git add -f prisma/migrations prisma/schema.prisma prisma/seed.js
```

**4. Verify karein ke fresh DB par ab sach mein chalta hai.**
```bash
# throwaway DB par
npx prisma migrate deploy   # sirf 0_init chalni chahiye, bina error
npx prisma migrate status   # "Database schema is up to date"
```

> Yeh teen qadam jab tak nahi hote, is project ka deploy story **mojood nahi
> hai** — chaahe code kitna hi theek ho.

## 14.2 — Locking / totals ke khule sire

**(a) Lock race condition abhi bhi mumkin hai.**
`findFirst` + `create` ek transaction mein hain, lekin PostgreSQL ka default
isolation level **Read Committed** hai. Do requests bilkul ek waqt par aayein to
dono ka `findFirst` khaali aa sakta hai, aur dono insert ho jaate hain.
**Asal hal:** ek partial unique index:
```sql
CREATE UNIQUE INDEX social_item_active_lock
  ON social_work_order_items (article_id, content_type_id)
  WHERE qa_status <> 'cancelled';
```
Phir P2002 pakra jaayega (woh handling pehle se likhi hui hai).

**(b) `work_orders.qaStatus` stale hai.**
Items badalne par yeh kabhi update nahi hota. `GET /work-orders?qaStatus=approved`
isi stale field par filter karta hai — yani woh filter ghalat jawab dega.
`status` (derived) par filter karne ka koi option hi nahi hai.

**(c) `totalAmount` gross hai.** Agar koi report "total" ko "payable" samajh le
to ghalti hogi. Payable = `approvedAmount`.

**(d) `rejectedAmount` mein cancelled bhi hai.** Naam se nahi pata chalta.

## 14.3 — Username switch ke adhoore sire

| Kahan | Haalat |
|---|---|
| `schema.prisma` | ✅ `username String @unique` (required) |
| `auth.schema.js` | ✅ `username` leta hai |
| `auth.repository.js` | ✅ `findUserByUsername` |
| `auth.service.js` | ✅ username se login, response mein username |
| `users.schema.js` | ⚠️ `username` **optional** hai |
| `users.service.js` | ⚠️ `normalizeUsername(undefined)` → `''` |
| `users.repository.js` | ⚠️ duplicate check sirf **email** par hai |
| `authenticate.js` | ❌ `username` select **nahi** karta |
| `prisma/seed.js` | ❌ sirf `email` set karta hai |

**Do asal bugs:**

1. **Bina username ke user banana silently tootta hai.**
   `createUserSchema` mein `username` optional hai. `normalizeUsername(undefined)`
   `''` deta hai. Pehla aisa user ban jaayega (`username: ''`), doosra P2002 →
   409 "A user with this email or username already exists" — jo confusing hai,
   kyunke email to alag tha.
   **Hal:** `users.schema.js` mein `username` ko required karein (jaisa frontend
   pehle se bhejta hai).

2. **Seed chalega nahi.** Upar wali hi wajah se.
   **Hal:** `ensureAdmin` / `ensureUser` mein `username` add karein, aur
   `findByEmail` ke saath `findByUsername` bhi check karein.

3. **`req.user.username` kahin nahi hai.** `authenticate` sirf `email` leta hai.
   Agar frontend header mein username dikhana chahe to woh sirf login ke waqt
   wale localStorage data se hi mil sakta hai.

## 14.4 — Sync ke do khule sire

**(a) Category badalne par totals sync nahi hote.**
```js
if (!agencyChanged) {
  return updateWorkOrderAndArticleStep(id, data, existing.articleId, null);
  //     ↑ syncWorkOrderSummary NAHI bulata
}
```
`PATCH /work-orders/:id { category: 'web_shoot' }` → `isShoot` badal gaya, par
`totalAmount` / `totalQuantity` / `status` purane formula par reh gaye.
**Hal:** `updateWorkOrderAndArticleStep` ke baad bhi `syncWorkOrderSummary`
bulayein (ya usey us function ke andar daal dein).

**(b) Article step sync transaction ke bahar hai.**
```js
const updated = await prisma.$transaction(...);     // item approved + totals
if (input.qaStatus === 'approved') {
  await syncArticleStepOnApproval(...);             // ← bahar
}
```
Beech mein fail ho jaye to item approved hai par article ka step nahi laga.
Koi retry nahi, koi log nahi.
**Hal:** ya to `tx` ke andar le aayein (phir `articles.service` ko bhi `tx`
lena hoga), ya kam az kam fail hone par `logger.error` karein.

## 14.5 — Chhoti cheezein jo code mein likhi hain par chalti nahi

| Cheez | Haalat |
|---|---|
| `express-rate-limit` | `package.json` mein hai, `src/` mein **kahin use nahi** — login brute-force par koi rok nahi |
| `agencies.dateLimit` | har jagah **select** hoti hai, koi schema/service use **set** nahi karta → hamesha `null` |
| `articles.articleQaDone` / `articleQaDoneAt` | kai jagah select, poore `src/` mein koi write nahi → hamesha `false`/`null` |
| `OverallStatus.delayed` / `.cancelled` | article par kabhi set nahi hote (`deriveOverallStatus` sirf 3 deta hai) |
| `work-orders.repository.createWorkOrder` / `updateWorkOrder` | export hain, koi service inhein nahi bulati (dead code) |
| `assertStepsReadyForShoot()` | 🔴 **naya** — jism poora comment, function khaali; `assertEligibility` abhi bhi isey bulata hai (no-op) aur ESLint 2 errors deta hai |
| `STEP_1_REQUIRED` error code | 🔴 **naya** — teenon throw sites comment; code kabhi nahi bheja jaata |
| `articles.step1SampleReceived` / `step4SampleReturned` | 🔴 **naya** — DB column + Zod field zinda, magar UI inhein na dikhata hai na bhejta hai; `deriveOverallStatus` phir bhi inhein ginta hai (Part 14.8) |
| `shoot-items.repository.findArticleGateInfo` ka `step1SampleReceived` select | 🔴 **naya** — select to hota hai, magar jo `if` usey padhta tha woh comment ho chuka hai |
| `findAgencySummaryById` | **teenon** repositories (work-orders, social-items, shoot-items) mein export hai, kisi ko bhi koi nahi bulata |
| `work-orders-pricing.calculateLineTotal` | export hai, koi import nahi karta (`syncWorkOrderSummary` ne apna hi `getLineTotal` likh rakha hai) |
| `shoot-items.service` ka `else` branch | `ShootContentType` mein ek hi value hai → dead code |
| `agencies.service` ke errors | sirf `statusCode` set karte hain, `code` nahi → response mein `code: 'INTERNAL_ERROR'` 404/409 ke saath |
| `eligible-articles` ke query params | Zod se nahi guzarte — galat `agencyId` 400 ki jagah khaali list deta hai |
| `GET /auth/me` | frontend `auth.api.js` mein mojood hai, **backend par hai hi nahi** |
| Pagination | koi endpoint pagination support nahi karta — `findMany` hamesha poori list deta hai |
| Test coverage | sirf 7 tests: health, 404, toota JSON, aur `validate` middleware. **Kisi business rule ka test nahi** |

## 14.6 — Zod strip ki wajah se marte hue flags (naya)

Yeh masla Part 8.5 mein poora likha hai; yahan sirf khulasa:

| Jagah | Flag | Declared kahan hai | Item schema mein? | Nateeja |
|---|---|---|---|---|
| `addSocialItemToWorkOrder` | `strictRates` | sirf `work-orders.schema.js` | ❌ | `strict: false` hamesha |
| `addShootItemToWorkOrder` | `strictRates` | sirf `work-orders.schema.js` | ❌ | `strict: false` hamesha |
| `updateSocialItemById` | `strictRates` + `preserveManualPrices` | sirf `work-orders.schema.js` | ❌ | strict off, preserve off |
| `updateShootItemById` | `strictRates` + `preserveManualPrices` | sirf `work-orders.schema.js` | ❌ | strict off, preserve off |

**Jar (root cause):** `z.object()` bina `.strict()` ke anjaan keys chup-chaap
hata deta hai. Service ko `input` parsed value milti hai, `req.body` nahi.

**Do asar:**
1. `RATE_DISABLED` (400) asal app ke raaste se kabhi nahi aata — kyunke frontend
   items hamesha item endpoints se banata hai (Part 8.5).
2. `preserveManualPrices` items par bekaar hai. Agency switch wale raaste
   (`PATCH /work-orders/:id`) par woh theek chalta hai, kyunke wahan schema mein
   declared hai.

**Nukta jo yahan se seekhne wala hai:** jo flag service padhti hai, woh us
module ke apne schema mein hona chahiye — warna woh flag "code mein likha hua
par kabhi na chalne wala" ban jaata hai, aur test na hone ki wajah se koi pakrta
bhi nahi.

## 14.7 — Step-1 gate hatne ke baad ke khule sire (naya, 29 Dec)

Gate hatana ek jaa'iz product faisla hai. Masla yeh hai ke woh **sirf teen
`if` comment kar ke** kiya gaya, aur us ke aas-paas ka code waise ka waisa reh
gaya. Jo cheezein peeche reh gayi hain:

| # | Khula sira | Kahan | Asar |
|---|---|---|---|
| 1 | `assertStepsReadyForShoot(category, article)` ka jism khaali hai | `work-orders.service.js:81` | **ESLint 2 errors** (unused args) — build pipeline mein lint ho to woh fail hoga. Pehle backend 0 errors par tha |
| 2 | `listShootEligibleArticles` ab **poori** `articles` table uthaata hai | `work-orders.repository.js:290` | `where` mein sirf search text bacha (aur woh khaali bhi ho sakta hai), `take`/`skip` kahin nahi. Phir in sab articles par ek aur poori `shootWorkOrderItem` query. Dono JS memory mein filter hoti hain. Pehle Step-1 gate yeh bojh kam rakhta tha |
| 3 | `findArticleGateInfo` abhi bhi `step1SampleReceived` select karta hai | `shoot-items.repository.js:44` | bekaar column DB se aa raha hai, use koi nahi karta |
| 4 | `findArticleSummaryById` se `step1SampleReceived` nikaal diya gaya | `work-orders.repository.js:172` | theek hai — par iska matlab `assertStepsReadyForShoot` wapas lagate waqt **yeh select bhi wapas lagana hoga**, warna `article.step1SampleReceived` `undefined` hoga aur gate har article ko rok dega |
| 5 | `STEP_1_REQUIRED` ka koi throw site nahi bachi | poora `src/` | dead error code (Part 12.2) |

**Nukta 4 sab se khatarnaak hai.** Agar kal koi sirf `work-orders.service.js`
ka comment khol de (jo sab se qudrati kaam hai), to gate har `web_shoot` work
order ko **400** de dega — kyunke `article.step1SampleReceived` select hi nahi
ho raha, yani hamesha `undefined` (falsy). Comment kholne wale ko **teenon
backend files** (`work-orders.service.js`, `shoot-items.service.js` ×2,
`work-orders.repository.js` ke 3 select/where) ek saath kholni hongi — aur
frontend ke 5 blocks bhi, agar step wapas UI par lana ho (frontend-flow
Part 12.2, bug #17).

**Saaf hal:** ya to yeh code poori tarah nikaal dein (git history mein mehfooz
hai), ya ek feature flag bana dein:
```js
const SAMPLE_GATE_ENABLED = false;   // ek jagah se on/off
```
Aadha-comment wali haalat sab se buri hai — na code saaf hai, na wapas lagana
mehfooz.

## 14.8 — `overallStatus` ab `done` nahi ho sakta (naya, 29 Dec)

`deriveOverallStatus()` cheh steps ginta hai, magar UI se sirf chaar bhare ja
sakte hain (Part 8.2 mein poori table hai). Yani:

```
completedCount hamesha ≤ 4,  aur  'done' ke liye 6 chahiye
→ har article hamesha 'pending'
```

**Asar:**
- `GET /api/v1/articles?overallStatus=done` → hamesha khaali
- Frontend ka `NeedsAction` badge kabhi nahi chhupta
- "Kitne SKU complete hue" ka koi sahi jawab nahi

**Hal (ek line):** `articles.service.js` ke `STEP_FIELDS` array se step 1 aur
step 4 ki entries nikaal dein. Purane articles jin par woh tick thay, un par
bhi koi farq nahi parega, kyunke `deriveOverallStatus` sirf baqi chaar dekhegi.

> ⚠️ Yeh backend aur frontend ki **asymmetry** ki misaal hai: UI se step hataye
> gaye, par us step ko ginne wala backend formula waise ka waisa reh gaya. Jab
> bhi koi step on/off karein, **do** jagah dekhni hain: UI ki step list, aur
> `STEP_FIELDS`.

## 14.9 — Classification fields ke khule sire (naya, 31 Dec)

**(a) Chaar query filters "declared but not wired" hain.**

| Filter | Schema mein | `buildWhereClause` mein |
|---|---|---|
| `overallStatus` | ✅ | ✅ |
| `vendor` | ✅ | ✅ |
| `q` | ✅ | ✅ (9 columns) |
| `articleDepartment` | ✅ | ❌ **ignore** |
| `articleClass` | ✅ | ❌ **ignore** |
| `articleSubclass` | ✅ | ❌ **ignore** |
| `articleType` | ✅ | ❌ **ignore** |
| `articleCode` | ❌ | ❌ |
| `articleColor` | ❌ | ❌ |

`GET /articles?articleClass=Sneakers` **200 ke saath poori list** deta hai.
Yeh "silent wrong answer" hai — error se bura, kyunke client ko pata hi nahi
chalta.

**Hal (`articles.service.js` mein 4 line):**
```js
const CLASSIFICATION_FILTERS = [
    'articleDepartment', 'articleClass', 'articleSubclass', 'articleType',
];
for (const f of CLASSIFICATION_FILTERS) {
    if (filters[f]) where[f] = { contains: filters[f], mode: 'insensitive' };
}
```

**(b) `q` ab 9 `ILIKE '%...%'` chalata hai, bina kisi index ke.**
```sql
WHERE sku_code ILIKE '%x%' OR article_code ILIKE '%x%' OR article_color ILIKE '%x%'
   OR article_department ILIKE '%x%' OR article_class ILIKE '%x%'
   OR article_subclass ILIKE '%x%' OR article_type ILIKE '%x%'
   OR name ILIKE '%x%' OR vendor ILIKE '%x%'
```
Leading `%` ki wajah se B-tree index kaam nahi aata — chahe bana bhi lein.
Asal hal `pg_trgm` GIN index ya ek `tsvector` column hai. Abhi na index hai,
na pagination (`listArticles` sab rows uthata hai) — yeh dono milkar is endpoint
ko sab se pehla scale problem bana dete hain.

**(c) Frontend server ka `q` use hi nahi karta.**
`ArticlesPage` `useArticles()` ko **bina params** bulata hai aur search apne
`filteredArticles` memo mein client par karta hai. Yani yeh 9-column `OR` query
asal app mein **kabhi chalti hi nahi** — sirf API se seedha call karne par.
Dono taraf ka search alag hai:

| | Backend `q` | Frontend search box |
|---|---|---|
| Columns | 9 (incl. `vendor`) | 8 (`vendor` nahi) |
| Kahan chalta | SQL | browser memory |
| Asal app mein | ❌ nahi | ✅ haan |

**(d) `articleCode` par uniqueness nahi.**
Business mein agar article code bhi unique hona chahiye, to abhi do SKU wahi
code rakh sakti hain. `skuCode` `@unique` hai, `articleCode` nahi.

## 14.10 — `prisma/seed.js` ab teen alag wajah se tuta hua hai (naya, 31 Dec)

Pichle version mein sirf `username` wala masla likha tha. Code padhne par ab
**teen** nikle, aur teenon fresh DB par seed ko rok dete hain:

**(1) `ensureAdmin()` `username` bhejta hi nahi.**
```js
return prisma.user.upsert({
    where: { email },
    create: { email, passwordHash, name: 'System Admin', role: 'admin', active: true },
    //        ^^^ username missing — magar schema mein woh REQUIRED hai
});
```
→ Prisma validation error, pehle hi qadam par.

**(2) `createNewUser` khaali username banata hai → doosre user par P2002.**
```js
const username = normalizeUsername(input?.username);  // undefined → ''
```
Seed kisi user ke liye `username` nahi bhejta. Pehla user `username = ''` ke
saath ban jaayega; **doosra** user bhi `''` chahega → `username` unique hai →
`P2002`. Seed mein 4 users hain, to yeh yaqeeni hai.

**(3) Shoot items purane enum values bhejte hain.**
```js
items: [{ shootType: 'web_shoot', ... }]   // WO-DEMO01, 02, 05, 08, 10
items: [{ shootType: 'ai_shoot',  ... }]   // WO-DEMO03, 04, 08, 10
```
Magar `ShootContentType` enum mein ab **sirf** `web_and_ai_shoot` hai. Seed
service layer ko seedha bulata hai (`addShootItemToWorkOrder`), yani
`shootTypeEnum` wala Zod gate **bypass** ho jaata hai — aur error Prisma se
aata hai: invalid enum value.

> Dilchasp baat: `agencies.schema.js` mein in dono purane names ke liye alias
> preprocess mojood hai (`web_shoot | ai_shoot → web_and_ai_shoot`), aur
> `agencies.service.js` mein `SHOOT_TYPE_ALIAS_MAP` bhi. Yani rate card wali
> taraf backward-compatible hai, **item wali taraf nahi**. Seed ko theek karne
> ka sab se chhota tareeqa: seed ke defs mein `'web_and_ai_shoot'` likh dena,
> aur duplicate items (jahan ek hi SKU par web + ai dono the) merge kar dena —
> kyunke ab woh ek hi type hai aur item-lock unhein rok dega.

**Natija:** `node prisma/seed.js` fresh DB par **chalta nahi**. Doc mein jo demo
logins likhe hain (Part 12.4) woh bhi email par hain, jab ke `/auth/login`
`username` maangta hai.

## 14.11 — Chhoti cheezein jo is round mein nazar aayin

| # | Cheez | Tafseel |
|---|---|---|
| 1 | `express-rate-limit` install hai, use nahi | `package.json` dependency, magar `grep -rn "rateLimit" src/` khaali. Login par brute-force ka koi bachaav nahi. |
| 2 | `.env` aur `docker-compose.yml` ka port alag | `.env`/`.env.example` → `127.0.0.1:5433`; compose → `"5434:5432"`. Compose se DB uthane par connection fail hoga jab tak `.env` badla na jaaye. |
| 3 | `overallStatusSchema` mein `cancelled` nahi | Prisma enum mein 5 values hain, list filter wale zod enum mein 4. `?overallStatus=cancelled` → 400. (Waise WO status `cancelled` ho sakta hai, article ka nahi — to amli nuqsan nahi.) |
| 4 | `work-orders-pricing.js` duplicate hai | `buildAgencyRateMaps` aur `resolveItemPrice` dono `work-orders.service.js` ke andar **dobara** likhe hue hain. Items wale modules shared file se import karte hain, `work-orders.service.js` apni local copy use karta hai. Logic abhi same hai — badalne par **do jagah** badalna padega. |
| 5 | `findAgencySummaryById` teen jagah, teenon unused | `work-orders.repository.js`, `social-items.repository.js`, `shoot-items.repository.js` — teenon mein export hai, kisi ko import koi nahi karta. |
| 6 | `auth.repository.findUserById` unused | `authenticate` middleware apni `prisma.user.findUnique` khud karta hai. |
| 7 | `/auth/me` frontend maangta hai, backend deta nahi | `frontend/src/api/auth.api.js` mein `me: () => apiClient.get('/auth/me')` hai; `auth.routes.js` mein sirf `POST /login`. Woh function abhi kahin se bulaya nahi jaata (Part 12.1). |
| 8 | `shoot-items.repository` ka gate select ab bekaar hai | `findArticleGateInfo` sirf `step1SampleReceived` select karta hai — aur us par chalne wala check 29 Dec se comment hai. |

## 14.12 — Jo bilkul mojood nahi

- **Refresh tokens** — 12 ghante baad dobara login
- **Password reset / change password** — koi endpoint nahi
- **Audit log table** — kaun ne kab kya badla, yeh sirf `updatedById` tak mehdood
- **File/image upload** — shoot ki tasveerein system mein nahi aatin
- **Notifications** — QA pending ki koi ittila nahi
- **Soft delete articles ke liye** — `DELETE /articles/:id` cascade karta hai
- **Bulk operations** — ek dafa mein ek hi item

---

# EK SAFHE KA KHULASA

```
SHAKAL
  routes → schema (Zod) → controller → service → repository → Prisma
  Business rule hamesha SERVICE mein. Baaki sab plumbing.

PAANCH BUNYADI ASOOL
  1. Kaam ki unit = ITEM.  Work order sirf lifafa hai.
  2. Price = AGENCY KE RATE CARD se.  Card hamesha jeetta hai.
  3. Ek (article, type) = sirf EK active item, poore system mein.
  4. Configuration = DATA (content_types), code nahi.
  5. Derived fields (status, totals, overallStatus) kabhi input se nahi aate.

LOCKING
  qaStatus !== 'cancelled'  →  taala laga hai
  cancelled                 →  taala khula
  5 jagah check hota hai, hamesha transaction ke andar.

TOTALS (syncWorkOrderSummary — har item write ke baad)
  totalAmount     = Σ saare items (GROSS, cancelled bhi)
  rejectedAmount  = Σ rejected + cancelled
  approvedAmount  = max(0, gross − rejected)         ← asal payable
  totalQuantity   = Σ active qty  (shoot = 0)
  status          = cancelled / delayed / done / pending

AUTH
  login(username) → JWT 12h → har request par DB check (deactivate turant)
  authorize(roles) route par  +  assertAgencyAccess service mein

ARTICLE KA DATA (31 Dec ke baad)
  IDENTITY        skuCode (unique, UPPERCASE)
  CLASSIFICATION  articleCode, articleColor, articleDepartment,
                  articleClass, articleSubclass, articleType
                  → sab optional, sab max 120, koi index/unique nahi
                  → koi business logic in par nahi, sirf display + q search
  LIFECYCLE       6 boolean + 6 timestamp  (step1 aur step4 deprecated)
  DERIVED         overallStatus  (deriveOverallStatus, 6 steps ginta hai)

STEP GATES (31 Dec par bhi waise hi)
  social_media WO  →  step6LiveOnShopify lazmi    ✅ chal raha hai
  web_shoot WO     →  KOI SHART NAHI              🔴 step1 ka gate comment ho gaya
  step6 tick       →  step2 + step3 lazmi          ✅ chal raha hai
  shoot approve    →  step2 + step3 dono auto-true (syncArticleStepOnApproval)
  UI par steps     →  sirf 4 (shoot, production, live + social)
                      step1 "Sample Received" aur step4 "Sample Returned" hata diye

CHHE SAB SE BARE MASLE (31 Dec par verify kiye gaye)
  1. MIGRATIONS: 0_init baseline is machine par sahi hai, magar git mein
     NAHI (.gitignore mein 'prisma/') — aur 0_init + purani chain ek saath
     hone se fresh 'migrate deploy' doosri migration par crash karega  (14.1)
  2. seed.js teen wajah se tuta hai: username missing, khaali username par
     P2002, aur purane shootType enum values ('web_shoot'/'ai_shoot')  (14.10)
  3. strictRates / preserveManualPrices item schemas mein nahi → Zod strip
     kar deta hai → asal app ke raaste mein RATE_DISABLED kabhi fire nahi hota
  4. overallStatus kabhi 'done' nahi hota — deriveOverallStatus 6 steps ginta
     hai, UI sirf 4 bhar sakta hai  (14.8)
  5. Step-1 gate aadha-comment hai: assertStepsReadyForShoot khaali par bulaya
     jaa raha (ESLint 2 errors), aur uska select bhi hat chuka — comment wapas
     kholna ab seedha 400 dega  (14.7)
  6. Articles ke 4 naye query filters accept to hote hain, lagte nahi —
     ?articleClass=X poori list deta hai, 200 ke saath  (14.9a)

JAB KUCH TOOTE
  error.code padho → Part 12.2 → seedha us service function par jao
```

---

*Yeh file `backend/src` aur `backend/prisma` ko line-by-line padh kar likhi gayi
hai. Jo baat sirf chalti hui DB se sabit hoti hai, woh is round mein verify
nahi ho saki aur isi liye yahan dawe ke taur par nahi likhi gayi.*

*Frontend ka isi tarah ka naqsha: `frontend-flow.md`*
