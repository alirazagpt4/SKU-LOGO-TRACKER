# understand.md — Yeh Project Abhi Kaise Chal Raha Hai

> **Kis ke liye:** jab aapko lage "logic samajh nahi aa raha, har baar badal jata hai".
> **Kaise padhein:** Part 0–3 ek baar padh lein (mental model ban jayega). Part 4 tab
> kholein jab data ka shape (`arrays of objects`) confuse kare. Part 6–8 wahan hain
> jahan asal ulajhan ki wajah likhi hai.
> **Kab likha gaya:** 2026-12-24, commit `227dc0c` ka code padh kar.
> **Companion files:** `BACKEND-FLOW.md` (backend ki tafseeli walkthrough),
> `ProjectStatus.md` (health report). Yeh file un dono se chhoti hai aur
> **frontend + backend dono ek saath** samjhati hai.

---

## Part 0 — 60 second mein pura system

Ek brand ke paas **Articles** (SKUs) hain. Har SKU ko bikne tak **6 steps** se
guzarna hai. In mein se kuch kaam bahar ki **Agencies** karti hain. Agency ko kaam
dene ke liye ek **Work Order** banta hai, aur us Work Order ke andar **Items**
hote hain. **Item hi asal kaam ki unit hai** — har item ka apna price hai, apna
QA status hai, apna size/color hai.

```
Article (SKU)  ──▶  Work Order (agency ko diya gaya kaam)  ──▶  Items (asal deliverables)
   6 steps              code, category, agency                  price + QA status
```

**Yaad rakhne wali sab se ahem baat:**

> Work Order sirf ek **lifafa (envelope)** hai. Asal kaam, asal paisa aur asal
> QA status **Item** mein hai. Jab bhi confusion ho — poochhein "yeh cheez Work
> Order ki hai ya Item ki?" 90% confusion isi se khatam ho jata hai.

---

## Part 1 — Request ka safar (architecture map)

Jab aap browser mein koi button dabate hain, yeh hota hai:

```
[Browser / React]
   Page (WorkOrdersPage.jsx)
      ↓ calls
   Hook (hooks/useWorkOrders.js)        ← React Query: cache + invalidate
      ↓ calls
   API wrapper (api/workOrders.api.js)
      ↓ calls
   apiClient (api/client.js)            ← JWT token header yahan lagta hai
      ↓ HTTP
=============================================================
[Express Backend]
   routes/index.js                      ← /api/v1/... ka naqsha
      ↓
   modules/<name>/<name>.routes.js      ← authenticate → authorize → handler
      ↓
   <name>.controller.js                 ← Zod se validate + HTTP status decide
      ↓
   <name>.service.js                    ← ★ SARA BUSINESS LOGIC YAHAN HAI ★
      ↓
   <name>.repository.js                 ← sirf Prisma queries, koi logic nahi
      ↓
   Prisma → PostgreSQL
```

**Layer ka matlab (yeh rule yaad rakh lein):**

| Layer | Kaam | Kya **nahi** hona chahiye |
|---|---|---|
| `routes.js` | URL + kaun access kar sakta hai | koi logic nahi |
| `controller.js` | input validate, response ka shape | business rules nahi |
| `service.js` | **rules, gates, price, lock** | direct `prisma.` call (mostly) |
| `repository.js` | sirf DB read/write | if-else business rules nahi |

Project is rule ko **zyada tar follow karta hai**, lekin 2 jagah tod deta hai —
Part 6 mein likha hai.

---

## Part 2 — Data model aur relationships

### 2.1 Tasveer

```
                      ┌─────────────┐
                      │   Agency    │
                      └──────┬──────┘
          ┌──────────────────┼──────────────────┬─────────────────┐
          │                  │                  │                 │
     ┌────▼────┐     ┌───────▼────────┐  ┌──────▼───────┐  ┌──────▼────────┐
     │  User   │     │ AgencyShoot    │  │ AgencyContent│  │  WorkOrder    │
     │ (login) │     │ Rate           │  │ Rate         │  │               │
     └─────────┘     │ (rate card)    │  │ (rate card)  │  └──────┬────────┘
                     └────────────────┘  └──────┬───────┘         │
                                                │                 │
   ┌────────────┐                        ┌──────▼───────┐         │
   │  Article   │                        │ ContentType  │         │
   │  (SKU)     │                        │ (Reel, Post) │         │
   │  6 steps   │                        └──────┬───────┘         │
   └─────┬──────┘                               │                 │
         │                                      │                 │
         │        ┌─────────────────────────────┴─────────────────┤
         │        │                                               │
         │  ┌─────▼──────────────────┐              ┌─────────────▼────────┐
         └─▶│ SocialWorkOrderItem    │              │ ShootWorkOrderItem   │
            │ size,color,price       │              │ size,color,price     │
            │ qaStatus, postLink     │              │ qaStatus, shootType  │
            └────────────────────────┘              └──────────────────────┘
```

### 2.2 Har relationship ka matlab (aasan zubaan mein)

| Rishta | Matlab | Technical |
|---|---|---|
| Agency → Users | Ek agency ke kai users | 1-to-many |
| Agency → Rate cards | Agency ka "price list" | 1-to-many, `@@unique([agencyId, shootType])` / `([agencyId, contentTypeId])` |
| Article → Items | Ek SKU par kai deliverables | 1-to-many |
| WorkOrder → Items | Ek order mein kai lines | 1-to-many |
| ContentType → Items | "Reel" type ka item | many-to-1 |
| **WorkOrder → Article** | **Sirf EK article** | many-to-1 — **yahi sab se bara design masla hai, Part 6.1** |

### 2.3 Do alag item tables kyun hain?

Kyunki dono ka shape alag hai:

| | SocialWorkOrderItem | ShootWorkOrderItem |
|---|---|---|
| Type kahan se | `contentTypeId` → DB table (dynamic, admin banata hai) | `shootType` → enum (`web_shoot` \| `ai_shoot`, fixed) |
| Live link | `postLink` + `liveAt` hai | nahi hai |
| Approve hone par | kuch nahi hota | **Article ka step 2 / step 3 auto-tick ho jata hai** |

Yeh tableaux 90% same hain — isi liye code mein bohot duplication hai (Part 6.3).

### 2.4 Unique constraints = silent rules

Yeh DB-level rules hain jo aap ko code padh kar nahi dikhte, lekin error dete hain:

```prisma
SocialWorkOrderItem  @@unique([workOrderId, articleId, contentTypeId])
ShootWorkOrderItem   @@unique([workOrderId, articleId, shootType])
AgencyShootRate      @@unique([agencyId, shootType])
AgencyContentRate    @@unique([agencyId, contentTypeId])
Article.skuCode      @unique
WorkOrder.workOrderCode @unique
Agency.name          @unique
User.username        @unique
```

Matlab: **ek hi work order mein ek article ka ek content type do baar nahi aa sakta.**
Lekin do **alag** work orders mein aa sakta hai — isi liye alag se "lock" logic
likhna para (Part 3.5).

---

## Part 3 — Paanch core concepts

### 3.1 Article ke 6 steps

`backend/src/modules/articles/articles.service.js` mein:

```js
step1SampleReceived      → sample aa gaya          (manual tick)
step2WebShootReceived    → web shoot mil gaya      (AUTO — shoot item approve hone par)
step3AiShootReceived     → AI shoot mil gaya       (AUTO — shoot item approve hone par)
step4SampleReturned      → sample wapas            (manual tick)
step5ProductionReceived  → production files aa gayi (manual tick)
step6LiveOnShopify       → Shopify par live        (manual tick, lekin GATE hai)
```

**`overallStatus` khud calculate hota hai, aap set nahi karte:**

```js
0 steps done      → 'not_started'
sab 6 done        → 'done'
beech mein kuch   → 'pending'
'delayed'         → ❌ enum mein hai lekin kabhi set nahi hota (dead)
```

**Ek hard gate hai** (`articles.service.js`): step 6 (`Live on Shopify`) tab tak
tick nahi hoga jab tak step 2 **aur** step 3 dono done na hon. Baaqi steps aazad
hain — step 4 aur 5 kisi bhi tarteeb mein ho sakte hain.

Frontend (`ArticlesPage.jsx`) ke paas `MANUAL_STEP_KEYS` hai — sirf step 1, 4, 5, 6
clickable hain. Step 2/3 UI mein "Auto" dikhte hain.

### 3.2 Eligibility gate — kaunsa article kis work order mein ja sakta hai

```
Social Media work order  →  article ka step6LiveOnShopify === true  hona ZAROORI
Web Shoot work order     →  article ka step1SampleReceived === true hona ZAROORI
```

Yeh **teen jagah** check hota hai (aur yahi confusion ki ek wajah hai):

1. `work-orders.service.js` → `assertEligibility()` — WO banate waqt
2. `social-items.service.js` / `shoot-items.service.js` — item add karte waqt
3. `work-orders.repository.js` → `listSocialEligibleArticles()` — list dikhate waqt

### 3.3 Rate card — paisa kahan se aata hai

Har agency ke paas ek price list hai: `AgencyShootRate` + `AgencyContentRate`.
Har row mein `enabled` (boolean) + `price` (number ya null) hota hai.

Price decide karne ka rule — `work-orders-pricing.js` → `resolveItemPrice()`:

```
agar  rate.enabled === true  AUR  rate.price != null
        → rate card ka price use karo (manual price IGNORE ho jata hai)

warna  agar strictRates === true
        → 400 RATE_DISABLED error phenk do

warna  manual override price use karo

warna  price = null
```

> **Yeh yaad rakhein:** rate card hamesha jeet-ta hai. Frontend bhi isi liye
> price input ko `disabled` rakhta hai (`updateItemTypeField` mein
> `if (field === 'price') return;`).

### 3.4 QA status — kaam ki asal halat

Har item par 4 halat hoti hain:

```
pending    → agency ne kaam kiya, QA baaqi
approved   → QA ne pass kar diya   → qaApprovedAt + qaApprovedById bharte hain
rejected   → QA ne reject kiya     → qaNote ZAROORI hai
cancelled  → yeh line hi cancel    → article dobara available ho jata hai
```

`buildSocialQaFields()` / `buildShootQaFields()` har transition par purane
timestamps saaf kar dete hain — matlab agar approved → rejected karein, to
`qaApprovedAt` null ho jata hai. **History DB mein save nahi hoti** (Part 6.7).

### 3.5 Lock — sab se tricky logic

**Masla:** ek SKU ka "Reel" do alag agencies ko do baar assign na ho jaye.

**Hal:** item banate waqt dekho ke us `(articleId, contentTypeId)` par koi aisa
item to mojood nahi jiska `qaStatus !== 'cancelled'`:

```js
// work-orders.repository.js
findActiveSocialItemLock(articleId, contentTypeId)
  → where: { articleId, contentTypeId, qaStatus: { not: 'cancelled' } }
```

Milay to `409 ITEM_LOCKED`.

**Unlock ka raasta sirf ek hai:** item ko `cancelled` karo.

Aur "article list mein dikhe ya nahi" ka rule alag hai
(`listSocialEligibleArticles`):

```
Article tab chhupta hai jab har active content type ka LATEST item approved ho.
Agency filter lagay to: article tab dikhta hai jab us agency ke enabled types mein
se kam az kam ek type khaali ho (ya uska latest cancelled ho).
```

`getLatestItemByType()` helper `updatedAt` (phir `createdAt`) se "latest" nikalta hai.

---

## Part 4 — "Arrays of objects" — exact shapes

Yeh wo hissa hai jahan sab se zyada confusion hoti hai. Yahan **asal shapes** likhe hain.

### 4.1 Backend hamesha ek object bhejta hai, array nahi

| Endpoint | Response shape |
|---|---|
| `GET /work-orders` | `{ workOrders: [...] }` |
| `GET /articles` | `{ articles: [...] }` |
| `GET /agencies` | `{ agencies: [...] }` |
| `GET /content-types` | `{ contentTypes: [...] }` |
| `GET /users` | `{ users: [...] }` |
| `GET /work-orders/:id` | `{ workOrder: {...} }` |
| `POST /work-orders/:id/social-items` | `{ item: {...} }` |
| `GET /social-media-tracker` | `{ columns: [...], rows: [...] }` |

Isi liye har hook mein yeh "defensive unwrap" likha hai:

```js
function extractList(data, key) {
    if (Array.isArray(data)) return data;        // kabhi aisa nahi hota
    if (Array.isArray(data?.[key])) return data[key];   // ← asal mein yeh chalta hai
    if (Array.isArray(data?.data)) return data.data;    // kabhi aisa nahi hota
    return [];
}
```

> **Note:** 3 mein se 2 branches kabhi nahi chaltin. Yeh "shayad backend aisa
> bhej de" wala defensive code hai — isi se lagta hai ke shape pata hi nahi.
> **Shape pata hai. Woh `{ key: [...] }` hai.**

### 4.2 Ek Work Order object ka pura shape

Jab `GET /work-orders` chalta hai, har row aisi hoti hai
(yeh `workOrderInclude` se banti hai, `work-orders.repository.js` line 3):

```js
{
  id: "uuid",
  workOrderCode: "WO-A3F9K2",
  category: "social_media",          // ya "web_shoot"
  articleId: "uuid",                 // ⚠️ SIRF EK article — Part 6.1 parhein
  agencyId: "uuid",
  qaStatus: "pending",               // ⚠️ WO-level — items ke status se ALAG
  qaApprovedAt: null,
  qaApprovedById: null,
  createdById: "uuid",
  createdAt: "2026-12-20T...",
  updatedAt: "2026-12-20T...",

  article: { id, skuCode, name, vendor, overallStatus,
             step6LiveOnShopify, articleQaDone, articleQaDoneAt },
  agency:  { id, name, active },
  createdBy:    { id, name, email, role },
  qaApprovedBy: { id, name, email, role } | null,

  socialItems: [                     // ← array of objects (sirf social WO mein bharti hai)
    {
      id, workOrderId, articleId, contentTypeId, agencyId,
      size: "42", color: "Black", price: 1500,
      qaStatus: "pending",
      qaApprovedAt, qaApprovedById, qaRejectedAt, qaRejectedById, qaNote,
      postLink: null, liveAt: null,
      createdAt, updatedAt,
      contentType: { id, key, label, active, allowLiveLink, sortOrder },
      agency: { id, name }
    }
  ],

  shootItems: [                      // ← array of objects (sirf web_shoot WO mein)
    {
      id, workOrderId, articleId, agencyId,
      shootType: "web_shoot",        // ya "ai_shoot"
      size, color, price,
      qaStatus, qaApprovedAt, qaRejectedAt, qaNote,
      createdAt, updatedAt,
      agency: { id, name }
    }
  ]
}
```

**Dono arrays hamesha mojood hoti hain** — ek bhari hoti hai, doosri khaali `[]`.
Frontend `getRowItems(row)` se sahi wali chunta hai:

```js
function getRowItems(row) {
    if (row?.category === 'web_shoot') return row.shootItems ?? [];
    return row.socialItems ?? [];
}
```

### 4.3 Agency object ka shape (rate cards ke saath)

```js
{
  id, name, pocName, pocPhone, active, createdAt,
  _count: { workOrders: 5, users: 2 },

  shootRates: [                                        // hamesha 0–2 entries
    { id, shootType: "web_shoot", enabled: true,  price: 2000 },
    { id, shootType: "ai_shoot",  enabled: false, price: null }
  ],

  contentRates: [                                      // har content type ke liye
    { id, contentTypeId, enabled: true, price: 1500,
      contentType: { id, key, label, allowLiveLink, sortOrder, active } }
  ]
}
```

Frontend in arrays ko **Map mein badal deta hai** kyunki lookup chahiye:

```js
// hooks/useWorkOrders.js → buildAgencyRateMaps()
shootRateMap   : Map<"web_shoot" | "ai_shoot", rateObject>
contentRateMap : Map<contentTypeId, rateObject>
```

> **Pattern:** jab bhi aapko "is id ka rate kya hai?" poochhna ho —
> array → `Map` banao. Yeh poore codebase mein 4 jagah hota hai
> (backend service, backend pricing module, frontend hook, frontend page).

### 4.4 Social Media Tracker ka shape (sab se alag)

Yeh ek **pivot table** hai — rows × dynamic columns:

```js
{
  columns: [                                   // content types = columns
    { key: "reel", label: "Reel", allowLiveLink: true },
    { key: "post", label: "Post", allowLiveLink: true }
  ],

  rows: [
    {
      article: { id, skuCode, name, step2WebShootReceived, ... },
      workOrderId, workOrderCode,
      agency: { id, name, pocName, pocPhone },
      assignedAt, completedAt,
      webShoot: true, webShootAssignedAt, webShootCompletedAt,
      aiShoot: false, aiShootAssignedAt, aiShootCompletedAt,

      columns: {                               // ← object, array nahi!
        reel: { status: "live", itemId, qaNote, postLink, liveAt,
                submittedAt, approvedAt, rejectedAt, updatedAt,
                size, color, price },
        post: { status: "pending", itemId: null, ... }   // khaali cell
      }
    }
  ]
}
```

Grouping key hai `` `${articleId}::${workOrderId}` `` — matlab ek article agar do
work orders mein hai to **do alag rows** banengi.

`status` yahan DB ka `qaStatus` **nahi** hai — yeh derive hota hai:

```js
// social-media-tracker.service.js → computeStatus()
qaStatus === 'rejected'                      → 'rejected'
qaStatus === 'pending'                       → 'needs_qa'
allowLiveLink && liveAt && postLink          → 'live'
baaqi                                        → 'approved'
```

### 4.5 Frontend ka apna state shape (`itemSelections`)

Work order banate waqt `WorkOrdersPage.jsx` yeh **nested object** rakhta hai —
array nahi:

```js
itemSelections = {
  "<articleId>": {
    checked: true,
    types: {
      "<contentTypeId ya 'web_shoot'>": {
        checked: true,
        size: "42",
        color: "Black",
        price: "1500",
        priceSource: "rate_card"
      }
    }
  }
}
```

Submit ke waqt yeh **flat array** mein badalta hai:

```js
entries = [
  { articleId, typeKey, checked, size, color, price, priceSource, lockedPrice }
]
```

> **Yeh kyun object hai array nahi?** Kyunki toggle karte waqt `articleId` se
> seedha pohanchna hai. Agar array hota to har click par `.find()` karna parta.
> Yeh **sahi** faisla hai.

### 4.6 Ek nazar mein — kaun si cheez array hai, kaun si Map, kaun si object

| Jagah | Shape | Kyun |
|---|---|---|
| API response | `{ key: [...] }` object | REST convention |
| `socialItems` / `shootItems` | array of objects | tarteeb maayne rakhti hai (`createdAt asc`) |
| `shootRates` / `contentRates` | array of objects | DB rows hain |
| `articlesById`, `agenciesById`, `contentTypesById` | `Map` | id se lookup |
| `shootRateMap`, `contentRateMap` | `Map` | type se price lookup |
| `itemSelections` | nested plain object | id se seedha update |
| `tracker row.columns` | plain object | column key se seedha access |
| `lockedTypeKeys`, `approvedTypeKeys` | `Set` | sirf "hai ya nahi" poochhna hai |

---

## Part 5 — Har page ka logic (ek ek line mein)

### `ArticlesPage.jsx` (911 lines)
- `ARTICLE_STEPS` array se 6 columns banti hain.
- `MANUAL_STEP_KEYS` = step 1, 4, 5, 6 → sirf yeh clickable.
- `getStepDetails()` har step ka status nikalta hai: `done` / `inProgress` (pichla done, yeh nahi) / `Auto` / `Pending`.
- Toggle karne par `PATCH /articles/:id` jata hai sirf ek field ke saath.
- `matchesFilter()` client-side filter — "Live on website", "Web shoot in progress", "Sample received".

### `WorkOrdersPage.jsx` (1627 lines — sab se bara)
Teen modes ek hi component mein: `list` / `create` / `view`.

**Create flow:**
1. Category choose karo (Social ya Web Shoot) → modal.
2. Agency choose karo.
3. `useEligibleSocialArticles(agencyId)` se eligible articles aate hain.
4. `articleOrderHistory` (useMemo) **saare** work orders padh kar har article ke
   locked types nikalta hai — yeh backend ke lock logic ki **client-side copy** hai.
5. Article tick karo → types tick karo → size daalo (price rate card se auto-fill, read-only).
6. Submit par:
   - `POST /work-orders` (khaali WO, `articleId: checkedArticleIds[0]` ← ⚠️)
   - phir **loop** mein har entry ke liye `POST /work-orders/:id/social-items`

**View flow:** items ko SKU ke hisab se group karke dikhata hai; har item par
Approve / Reject / Send back / Cancel / Mark live buttons.

**Audit log:** `localStorage` mein (`wo_item_edit_audit_v1`) — DB mein nahi.

### `SocialMediaTrackerPage.jsx` (951 lines)
Read-only pivot table. `columns` dynamic hain (content types se), `rows` ke andar
`columns` object se har cell milta hai.

### `AgenciesPage.jsx` (1241 lines)
`buildInitialForm()` agency ke mojooda rates ko Map mein daal kar **har** shoot type
aur **har** content type ke liye ek row banata hai (jo nahi hai woh `enabled: false`).
Submit par `{ priceList: { shootRates: [...], contentRates: [...] } }` bhejta hai,
backend `upsert` kar deta hai.

### `MasterDataPage.jsx`
Sirf tabs wrapper — Agencies / Content Types / Users ko ek page mein daalta hai.
Purane routes (`/agencies`, `/users`) yahan redirect hote hain.

---

## Part 6 — Logic ka scorecard: kya sahi hai, kya ulajha hua hai

### ✅ Jo cheezein achhi hain

| Cheez | Kyun achhi hai |
|---|---|
| Module structure (routes→controller→service→repository) | har module ka shape same hai, dhoondhna aasan |
| `resolveItemPrice()` ka rule | ek jagah likha hua saaf rule, `strictRates` flag achha design |
| Lock logic (`qaStatus != cancelled`) | simple aur sahi — cancel hi unlock ka raasta |
| `deriveOverallStatus()` | status kabhi manually set nahi hota, hamesha derive — yeh sahi hai |
| `$transaction` ka istemaal | agency switch par saare item prices ek saath update hote hain |
| Agency scoping (`assertAgencyAccess`) | har service mein consistent |
| `updatedAt` se "latest item" nikalna | cancelled items history mein rehte hain, phir bhi sahi latest milta hai |

### ⚠️ 6.1 — Sab se bara masla: Work Order ka `articleId`

```prisma
model WorkOrder {
  articleId String @map("article_id") @db.Uuid   // ← SIRF EK
}
```

Lekin items ka apna `articleId` hai, aur frontend **kai articles** select karne
deta hai. Submit par:

```js
// WorkOrdersPage.jsx:1176
articleId: checkedArticleIds[0],   // baaqi articles ignore ho gaye
```

**Natija:** agar aap 5 articles select karein, Work Order sirf pehle article se
juda hai, lekin uske andar 5 articles ke items hain.

Isi liye frontend ko yeh ajeeb code likhna para:

```js
function getArticleCount(row) {
    const keys = new Set(getRowItems(row).map(it => it?.articleId).filter(Boolean));
    if (keys.size > 0) return keys.size;
    return row?.articleId ? 1 : 0;        // fallback
}

function getAgencyLabel(row) {
    const names = [...new Set(getRowItems(row).map(it => it.agency?.name))];
    return names.length === 1 ? names[0] : names.length > 1 ? 'Multiple' : '—';
}
```

> **Yahi hai "logic samajh nahi aa raha" ki asal wajah.** Schema kehta hai
> "ek WO = ek article", UI kehta hai "ek WO = kai articles". Dono sach nahi ho sakte.
>
> **Faisla karna parega — sirf do options hain:**
> - **(A)** `WorkOrder.articleId` hata do (nullable karo). WO = "agency ko diya gaya batch". Article sirf item par rahe. — *UI already aisa behave kar raha hai*
> - **(B)** UI mein ek waqt mein ek hi article select karne do. Kai articles = kai work orders. — *schema already aisa kehta hai*
>
> Jab tak yeh faisla nahi hoga, har naya feature isi jagah tootega.

### ⚠️ 6.2 — Work Order create atomic nahi hai

```js
const created = await createMutation.mutateAsync({...});   // request 1
for (const entry of entries) {
    await addSocialItemMutation.mutateAsync({...});         // request 2, 3, 4...
}
```

Agar 3rd item par `409 ITEM_LOCKED` aaya, to **work order ban chuka hai** aur 2 items
bhi ban chuke hain. Half-created WO DB mein reh jata hai.

Haalanki backend mein `createNewWorkOrder()` ke andar `socialItems` / `shootItems`
array bhejne ka poora support **pehle se mojood hai** (`createWorkOrderSchema` mein),
jo sab kuch ek `$transaction` mein karta hai. **Frontend us raaste ko use hi nahi kar raha.**

> **Yeh ek chhoti fix hai jo bari behtari degi:** frontend ek hi POST bheje
> `{ articleId, agencyId, category, strictRates, socialItems: [...] }` ke saath.

### ⚠️ 6.3 — Ek hi logic teen jagah likha hua

**Pricing logic — 3 copies:**

| Jagah | Kya hai |
|---|---|
| `work-orders-pricing.js` | asal module — `buildAgencyRateMaps()` + `resolveItemPrice()` |
| `work-orders.service.js` | **wohi do functions dobara copy-paste** (lines 99–135) |
| `hooks/useWorkOrders.js` | `buildAgencyRateMaps()` ka frontend version |

`social-items.service.js` aur `shoot-items.service.js` sahi module import karte hain,
lekin `work-orders.service.js` apni copy use karta hai. **Agar aap pricing rule
badlein, do jagah badalni paregi.**

**Lock/eligibility logic — 2 copies:**

| Jagah | Kya hai |
|---|---|
| `work-orders.repository.js` → `getLatestItemByType()` | backend ka asal logic |
| `WorkOrdersPage.jsx` → `articleOrderHistory` useMemo | **wohi logic dobara frontend mein** |

Frontend ko yeh isliye likhna para kyunki woh `useWorkOrders({})` se **saare**
work orders laa kar khud locks calculate karta hai. Yeh scale par slow bhi hoga.

### ⚠️ 6.4 — Do validation styles ek saath

`middlewares/validate.js` ek saaf middleware hai jo `req.validated` bharta hai.
**Sirf `auth.routes.js` isay use karta hai.** Baaqi 7 modules controller ke andar
manually `schema.parse(req.body)` karte hain aur apna `handleError()` likhte hain.

Natija: 3 alag jagah par same error-handling code (`handleControllerError`,
`handleError`, `errorHandler`) — teenon thoda alag hain.

### ⚠️ 6.5 — Same cheez ke do alag validation rules

| Raasta | `size` ka rule |
|---|---|
| `POST /work-orders` ke andar `socialItems[]` | `size` optional, nullable |
| `POST /work-orders/:id/social-items` | `size` **required**, min 1 char |

| Raasta | `postLink` ka rule |
|---|---|
| WO create ke andar | koi string chalegi, max 500 |
| Item add karte waqt | **URL honi chahiye**, max 1000 |

Matlab ek hi item do raaston se do alag rules ke saath ban sakta hai.

### ⚠️ 6.6 — Mar chuke (dead) fields aur code

| Cheez | Haalat |
|---|---|
| `Article.articleQaDone` / `articleQaDoneAt` | 8 jagah **padha** jata hai, kahin **likha nahi** jata — hamesha `false` |
| `OverallStatus.delayed` | enum mein hai, kabhi set nahi hota |
| `WorkOrder.qaStatus` | set hota hai lekin asal QA item par hai — UI item status se filter karta hai |
| `repository.createWorkOrder()` | export hai, koi call nahi karta |
| `repository.updateWorkOrder()` | export hai, koi call nahi karta |
| `findAgencySummaryById()` | 3 files mein define, kahin use nahi |
| `updateWorkOrderAndArticleStep(..., stepData)` | hamesha `null` pass hota hai — `stepData` branch dead |
| `extractList()` ki 2 branches | `Array.isArray(data)` aur `data.data` kabhi true nahi hote |

### ⚠️ 6.7 — QA history save nahi hoti

Jab item `approved` → `rejected` hota hai, `buildSocialQaFields()` purane
timestamps null kar deta hai. Koi `WorkOrderItemEvent` table nahi hai.

Isi liye frontend ne **localStorage mein audit log** bana liya
(`EDIT_AUDIT_STORAGE_KEY`, `ACTION_AUDIT_STORAGE_KEY`). Yeh:
- dusre browser par nahi dikhega
- dusre user ko nahi dikhega
- cache clear karne par khatam

### ⚠️ 6.8 — Filter do jagah lagta hai (aur alag matlab ke saath)

```js
// Frontend server ko bhejta hai:
if (filters.qaStatus !== 'all') p.qaStatus = filters.qaStatus;
// → backend WorkOrder.qaStatus par filter karta hai

// Phir frontend dobara filter karta hai:
if (filters.qaStatus !== 'all' &&
    !getRowItems(row).some(it => (it.qaStatus || 'pending') === filters.qaStatus))
    return false;
// → yeh ITEM ke qaStatus par filter karta hai
```

Do alag cheezon par do filter, ek hi dropdown se. Result ghalat ho sakta hai.

### 🔴 6.9 — Toote hue connections (yeh abhi kaam nahi karte)

**(a) User banana kaam nahi karega.**

```prisma
model User { username String @unique }    // required, no default
```

```js
// users.service.js → createNewUser()
return createUser({ name, email, passwordHash, role, active, agencyId });
//                   ↑ username kahin nahi
```

Prisma required field ke bina create reject kar dega. Aur login `username` maangta
hai — to naye user kabhi login nahi kar payenge. Login ka raasta `username` par
move ho gaya, `users` module `email` par reh gaya.

**(b) `useAuth()` se `user` nahi milta.**

```js
// AuthContext.jsx deta hai: { token, actor, isAuthenticated, isAdmin,
//                             isAgencyScoped, agencyId, setSession, logout }

// WorkOrdersPage.jsx:865
const { isAgencyScoped, agencyId, user } = useAuth();   // user === undefined
// ...
editedBy: user?.name || 'User',    // hamesha "User"
```

Same bug `AgenciesPage.jsx:781` par bhi. Sahi naam `actor` hai (jaise
`UsersPage.jsx` aur `Navbar.jsx` mein likha hai).

**(c) Schema aur migrations alag ho chuke hain.**

Aakhri migration: `20261208112859`. Us ke baad `schema.prisma` mein add hua lekin
**kisi migration mein nahi**:
- `AgencyShootRate` table
- `AgencyContentRate` table
- `Agency.pocName`, `Agency.pocPhone`
- `ShootWorkOrderItem` ke kuch columns

Aap ki local DB chal rahi hai kyunki shayad `db push` hua tha. **Lekin fresh
machine par `prisma migrate deploy` karne se yeh code chalega hi nahi.**

**(d) Cache patch ek aisi key likhta hai jo mojood nahi.**

```js
// useWorkOrders.js → patchWorkOrderItemInCache()
return { ...wo, socialItems: ..., shootItems: ..., items: patchItems(wo.items) };
//                                                  ↑ API mein 'items' key hai hi nahi
```

Har work order object mein `items: undefined` add ho jata hai.

---

## Part 7 — Logic baar baar kyun badalta mehsoos hota hai

Yeh aapki galti nahi hai. Teen structural wajohat hain:

**1. Ek hi sawal ka jawab do jagah likha hai.**
"Is item ka price kya hai?" — backend ka jawab `resolveItemPrice()`, frontend ka
jawab `lookupRateEntry()` + `enabledTypeKeysForAgency`. "Yeh type locked hai?" —
backend `findActiveSocialItemLock()`, frontend `articleOrderHistory`. Ek jagah
badlein to doosri jagah chup chaap purani reh jati hai, aur lagta hai "logic badal gaya".

**2. Schema aur UI ki kahani alag hai.**
Part 6.1. Schema "1 WO = 1 article" kehta hai, UI "1 WO = kai articles" banata hai.
Har naya feature is darz par phisal jata hai.

**3. Kaam feature-by-feature hua, model-first nahi.**
Rate cards baad mein aaye (Dec 17), username login uske baad (Dec 22) — dono baar
sirf ek raasta update hua, poora system nahi. Isi liye `users` module purane
model par hai aur `auth` naye par.

---

## Part 8 — Masail ki list (sab se ahem pehle)

| # | Masla | Jagah | Asar |
|---|---|---|---|
| 1 | Migration drift — rate cards ki migration nahi | `backend/prisma/migrations/` | 🔴 fresh DB par project chalega hi nahi |
| 2 | `createNewUser()` mein `username` nahi | `users.service.js:21` | 🔴 naya user ban hi nahi sakta |
| 3 | `WorkOrder.articleId` vs multi-article UI | `schema.prisma` + `WorkOrdersPage.jsx:1176` | 🔴 har feature yahan tootega |
| 4 | WO create atomic nahi (N+1 requests) | `WorkOrdersPage.jsx:1172–1205` | 🟠 half-created work orders |
| 5 | `useAuth()` se `user` destructure (hai hi nahi) | `WorkOrdersPage.jsx:865`, `AgenciesPage.jsx:781` | 🟠 audit mein hamesha "User" |
| 6 | Pricing logic 2 jagah copy | `work-orders.service.js:99–135` vs `work-orders-pricing.js` | 🟠 rule badalna khatarnak |
| 7 | Lock logic frontend mein dobara | `WorkOrdersPage.jsx:987–1039` | 🟠 slow + divergence |
| 8 | QA history DB mein nahi, localStorage mein | `WorkOrdersPage.jsx:81–82` | 🟠 audit trail bharosa-mand nahi |
| 9 | `qaStatus` filter do jagah, do matlab | `WorkOrdersPage.jsx:914–920, 1379` | 🟡 ghalat results |
| 10 | Same item ke do validation rules | `work-orders.schema.js` vs `social-items.schema.js` | 🟡 inconsistent data |
| 11 | Dead fields: `articleQaDone`, `delayed` | `schema.prisma` | 🟡 confusion |
| 12 | Dead exports (`createWorkOrder`, etc.) | `work-orders.repository.js:392, 399, 358` | 🟡 shor |
| 13 | `validate.js` middleware sirf auth use karta hai | 7 modules | 🟡 do styles |
| 14 | `items` key cache mein likhna | `useWorkOrders.js:41` | 🟡 fuzool |

---

## Part 9 — Agla qadam (tarteeb se)

Agar logic saaf karna hai, **isi tarteeb** mein karein — har qadam agle ko aasan banata hai:

**Qadam 1 — Pehle sab se bara sawal hal karein (Part 6.1).**
Faisla likh lein: WO = 1 article, ya WO = batch? Baaqi sab is par mabni hai.
Jab tak yeh tay nahi hoga, code saaf karne ka faida nahi.

**Qadam 2 — Migration banayein.**
`npx prisma migrate dev --name add_agency_rate_cards`. Is ke baghair project
sirf aapki machine par chalta hai.

**Qadam 3 — `users` module ko `username` par le aayein.**
`users.schema.js` + `users.service.js` + `UsersPage.jsx` — teenon.

**Qadam 4 — Duplicate logic ko ek jagah karein.**
`work-orders.service.js` se local `buildAgencyRateMaps` / `resolveItemPrice`
delete karein, `work-orders-pricing.js` se import karein. (5 minute ka kaam,
bara faida.)

**Qadam 5 — WO create ko ek request banayein.**
Backend already support karta hai. Frontend ka loop hata kar
`socialItems: [...]` bhejein.

**Qadam 6 — Lock logic frontend se hatayein.**
Backend ko ek endpoint dein jo "is agency + article ke liye locked types" bata de.
Phir `useWorkOrders({})` wali poori list laana band ho jayega.

**Qadam 7 — Audit log DB mein le jayein.**
Ek `WorkOrderItemEvent` table — `itemId, action, note, actorId, createdAt`.

**Qadam 8 — Dead code hatayein.**
Part 6.6 ki list.

---

## Part 10 — Quick reference

### Kahan kya milega

```
backend/src/modules/<name>/
  <name>.routes.js       ← URL + role permissions
  <name>.controller.js   ← validate + HTTP status
  <name>.service.js      ← ★ BUSINESS RULES ★  (yahan dekhein jab "kyun?" poochhna ho)
  <name>.repository.js   ← Prisma queries
  <name>.schema.js       ← Zod shapes (input ka contract)

frontend/src/
  pages/      ← UI + page-level logic (bohot bari files)
  hooks/      ← React Query — cache keys + invalidation
  api/        ← patla HTTP wrapper
  context/    ← AuthContext (token + actor)
```

### "Mujhe X samajhna hai" → kahan dekhein

| Sawal | File |
|---|---|
| Price kaise tay hota hai? | `work-orders-pricing.js` |
| Article kab eligible hai? | `work-orders.repository.js` → `listSocialEligibleArticles()` |
| Type kab locked hai? | `work-orders.repository.js` → `findActiveSocialItemLock()` |
| Step kab tick hota hai? | `articles.service.js` → `updateArticleById()` |
| Step 2/3 auto kaise hote hain? | `shoot-items.service.js` → `syncArticleStepOnApproval()` |
| QA timestamps kaise bharte hain? | `social-items.service.js` → `buildSocialQaFields()` |
| Tracker ka status kahan bana? | `social-media-tracker.service.js` → `computeStatus()` |
| Agency scoping kahan lagti hai? | har service ka `assertAgencyAccess()` |

### Teen cheezein jo hamesha yaad rakhein

1. **Item asal unit hai, Work Order sirf lifafa hai.** Price, QA, size — sab item par.
2. **Rate card manual price se hamesha jeet-ta hai.** `enabled + price != null` → wohi chalega.
3. **Unlock ka sirf ek raasta hai: `cancelled`.** Delete nahi, cancel.

---

*Yeh file code padh kar likhi gayi hai, kisi plan ya purane doc se nahi. Jo baat
yahan likhi hai, uska source file aur line diya gaya hai — khud kholein aur
milayein. Agar code badle to yeh file purani ho jayegi.*
