# KeepItSimpleStupidCore.md

> **Yeh document kis ke liye hai:** aap ke liye. Taake aaj ke baad is project ka koi hissa aap ko "jadoo" na lage.
> **Rule:** har cheez pehle **asaan misal** se, phir **asli code** se.
> **Padhne ka tareeqa:** Section 1 se 7 tak seedha padho (30 min). Section 8-11 baad mein reference ke liye khol lena.

---

## 0. Sab se pehle — poora project EK line mein

> **"Joote (SKU) ki photo-shoot aur social media posting ka kaam bahar ki agencies ko diya jata hai. Yeh software us poore kaam ka register hai — kis joote ka kaam kahan tak pohoncha, kis agency ko diya, kitne paise banay, QA ne pass kiya ya reject."**

Bas. Itna hi hai. Baaqi sab is ek line ki detail hai.

---

## 1. Dhaba wali misal (poora system ek dhabe jaisa samjho)

| Dhabe mein | Is project mein | File/Table |
|---|---|---|
| Khana (dish) | **Article** = ek joota/SKU | `articles` |
| Bahar ka cook (contractor) | **Agency** | `agencies` |
| Cook ka rate list (biryani 200, karahi 500) | **Rate Card** | `agency_shoot_rates`, `agency_content_rates` |
| Grahak ka order parcha | **Work Order** | `work_orders` |
| Parche par likhi har dish ki line | **Item** (social item / shoot item) | `social_work_order_items`, `shoot_work_order_items` |
| Dish ke types menu (biryani, karahi) | **Content Type** (reel, story, post) | `content_types` |
| Manager jo chakh kar pass/fail karta hai | **QA** (approve/reject) | item ka `qaStatus` column |
| Dhabe ka staff | **User** (admin/editor/viewer) | `users` |

**Sab se important baat:**
Order ka parcha (**Work Order**) sirf ek lifafa hai.
Asli kaam uske andar ki **lines (Items)** mein hota hai.
QA bhi line-by-line hota hai, poore parche par nahi.

```
Work Order WO-000123  (lifafa — ismein kuch nahi hota)
 ├─ Item 1: SKU-9001 ka "Reel"  → pending
 ├─ Item 2: SKU-9001 ka "Story" → approved  ✅
 └─ Item 3: SKU-9002 ka "Post"  → rejected  ❌
```

Yeh ek concept samajh gaye to 60% project samajh gaye.

---

## 2. Teen dabbe (3 Boxes) — architecture

```
┌──────────────┐    HTTP + JSON    ┌──────────────┐    SQL     ┌─────────────┐
│   BROWSER    │ ────────────────► │   SERVER     │ ─────────► │  DATABASE   │
│  React app   │ ◄──────────────── │  Node+Express│ ◄───────── │ PostgreSQL  │
│ (frontend/)  │     JSON wapis    │  (backend/)  │   rows     │             │
└──────────────┘                   └──────────────┘            └─────────────┘
   Dikhata hai                    Faisle karta hai              Yaad rakhta hai
   (Display)                      (Rules / Logic)               (Memory)
```

**Teenon ka zimma alag:**

- **Browser** — sirf *dikhana* aur *input lena*. Yahan ke rules ko koi bhi bypass kar sakta hai (Postman se). Isliye yahan ke checks sirf **UX ke liye** hain, security ke liye nahi.
- **Server** — **asli maalik.** Har rule yahan lagta hai. Chahe frontend kuch bhi bheje, server mana kar sakta hai.
- **Database** — sirf *yaad* rakhta hai, aur kuch "na-mumkin" cheezein khud rokta hai (jaise duplicate SKU).

> **Golden Rule:** Frontend ka check = politeness. Backend ka check = security. Database ka check = last defence.
> Is project mein teenon jagah same rule teen baar likha gaya hai — yeh galti nahi, yeh **defence in depth** hai.

---

# PART A — DATABASE (yaadasht)

## 3. Database ke 9 register (tables)

Postgres mein 9 tables hain. Har ek ko ek **register (copy)** samjho:

| # | Table | Yeh register kya likhta hai | Misal |
|---|---|---|---|
| 1 | `agencies` | Bahar ki companies jo kaam karti hain | "Studio One", POC: Ali, 0300-xxx |
| 2 | `users` | Login karne wale log | admin@skulogo.local, role=admin |
| 3 | `articles` | **Joote (SKU)** + unke 6 steps | SKU-9001, step1 ✅, step2 ❌ |
| 4 | `work_orders` | Order ka lifafa | WO-000123, social_media, Studio One |
| 5 | `content_types` | Social deliverable ki qisme | reel, story, post, carousel |
| 6 | `agency_shoot_rates` | Agency ka shoot ka rate | Studio One → web_shoot → Rs 1500 |
| 7 | `agency_content_rates` | Agency ka content ka rate | Studio One → reel → Rs 800 |
| 8 | `social_work_order_items` | **Social kaam ki har line** | WO-123 / SKU-9001 / reel / 800 / approved |
| 9 | `shoot_work_order_items` | **Shoot kaam ki har line** | WO-124 / SKU-9001 / web_shoot / 1500 / pending |

File: `backend/prisma/schema.prisma` — yeh poori database ka **naqsha (blueprint)** hai. Ek hi file mein saari tables.

---

## 4. Database ke 5 bunyadi lafz (bahut asaan misal se)

### 4.1 Primary Key (PK) = CNIC number
Har row ka apna **unique** pehchan number.
Is project mein har table mein `id String @id @default(uuid())`.
**UUID** = `a3f2b1c4-9e8d-...` jaisa lamba random number.

**Int (1,2,3) kyun nahi, UUID kyun?**
- Int se guess ho jata hai (`/articles/5` → agle ka data `/articles/6`).
- UUID server par hi ban jata hai, database ko poocha nahi jata.
- Do database merge karo to clash nahi hota.

### 4.2 Foreign Key (FK) = "yeh kiska hai" wala reference
`work_orders.agency_id` → `agencies.id` ki taraf ishara.

> **Misal:** Parche par likha "Cook: Ali". Agar Ali exist hi nahi karta to parcha ghalat hai.
> FK database ko kehta hai: *"aisa parcha banne hi mat do jiska cook register mein na ho."*

Yeh **Referential Integrity** kehlata hai — orphan (yateem) data nahi ban sakta.

### 4.3 Unique = "do ek naam se nahi"
`skuCode String @unique` → do articles ka same SKU nahi ho sakta.
`name String @unique` (agencies) → do agencies ka same naam nahi.

**Composite Unique** (do columns milkar unique) — yeh is project ki **sab se zaroori** cheez hai:

```prisma
@@unique([workOrderId, articleId, contentTypeId])   // social items
@@unique([workOrderId, articleId, shootType])       // shoot items
@@unique([agencyId, contentTypeId])                 // rate card
@@unique([agencyId, shootType])                     // rate card
```

**Matlab:** *"Ek hi work order mein, ek hi joote ka, ek hi content type DO BAAR nahi aa sakta."*
Agar aaye to Postgres khud error `P2002` phenk dega. Yeh **last line of defence** hai.

### 4.4 Index = kitaab ka akhri wala index page
Bina index: 10 lakh rows mein dhoondhne ke liye poori kitaab parhni padegi.
Index ke saath: seedha page number mil jata hai.

```prisma
@@index([articleId])      // "is article ke items jaldi nikalo"
@@index([agencyId])       // "is agency ka kaam jaldi nikalo"
@@index([active, sortOrder])
```

Index un columns par lagta hai jin par aap **baar baar filter/search** karte ho. Yahan har FK par index hai — kyunki har jagah `where: { articleId }` chalta hai.

### 4.5 Enum = fixed drop-down (free text nahi)
```prisma
enum QaStatus { pending  approved  rejected  cancelled }
```
Matlab is column mein sirf yeh 4 lafz aa sakte hain. "Approve", "APPROVED", "apruvd" — sab reject.

**Project ke saare enums:**
| Enum | Values | Kaam |
|---|---|---|
| `Role` | admin, editor, viewer | user ka darja |
| `OverallStatus` | not_started, pending, delayed, done | article ki halat |
| `WorkOrderCategory` | social_media, web_shoot | order kis qism ka |
| `ShootContentType` | web_shoot, ai_shoot | shoot ki qism |
| `QaStatus` / `SocialQaStatus` | pending, approved, rejected, cancelled | QA ka faisla |

---

## 5. RELATIONS — sirf 3 qisme hoti hain

### 5.1 One-to-Many (1 → many) — "ek baap, kai bachhe"
Sab se aam. Is project mein 90% relations yahi hain.

> **Misal:** Ek Agency ke paas kai Work Orders. Lekin ek Work Order sirf ek hi Agency ka.

```
Agency (1) ──────< WorkOrder (many)
```

Code mein **dono taraf** likha jata hai:
```prisma
// Agency table mein (parent side) — yeh sirf "virtual" hai, DB column nahi
model Agency {
  workOrders  WorkOrder[]        // ← array = "mere kai bachhe"
}

// WorkOrder table mein (child side) — YEH asli column banta hai
model WorkOrder {
  agencyId  String   @map("agency_id")                     // ← asli FK column
  agency    Agency   @relation(fields: [agencyId], references: [id])
}
```

> **Yaad rakho:** FK hamesha **"many" wali side** par baithta hai. Bachhe ke paas baap ka naam hota hai, baap ke paas list nahi.

**Project ke saare 1→Many:**
```
Agency ──< User            (ek agency ke kai users)
Agency ──< WorkOrder
Agency ──< SocialItem, ShootItem, ShootRate, ContentRate
Article ──< WorkOrder
Article ──< SocialItem, ShootItem
WorkOrder ──< SocialItem, ShootItem       ← YEH SAB SE AHEM
ContentType ──< SocialItem
User ──< (createdBy / updatedBy / qaApprovedBy / qaRejectedBy)  ← audit
```

### 5.2 Many-to-Many (many ↔ many) — "beech wali table" se
> **Misal:** Ek Agency kai Content Types ka kaam karti hai. Ek Content Type kai Agencies karti hain.
> Problem: rate bhi to store karna hai! "Studio One ka reel = 800, Studio Two ka reel = 1200."

Yeh kahan rakho? Na Agency mein, na ContentType mein. **Beech mein ek nayi table** banao:

```
Agency ──< AgencyContentRate >── ContentType
           (join / junction table)
           + enabled (boolean)
           + price   (number)
```

```prisma
model AgencyContentRate {
  agencyId       String
  contentTypeId  String
  enabled        Boolean    // ← yeh "extra" data hai, isliye alag table chahiye thi
  price          Float?
  @@unique([agencyId, contentTypeId])   // ek jodi sirf ek baar
}
```

> **Rule:** Jab many-to-many ke saath koi **extra information** bhi ho (price, date, status), to join table zaroori hai. Isko **"Associative Entity"** kehte hain.

Is project mein 2 join tables hain: `agency_content_rates` aur `agency_shoot_rates` — dono **rate card** banati hain.

### 5.3 Self / Named Relations — "ek table se kai raste"
`users` table se `articles` table ko **do** raste jaate hain: `createdBy` aur `updatedBy`.
Prisma confuse ho jata hai ("kaunsa wala?"), isliye naam dena padta hai:

```prisma
createdBy  User?  @relation("ArticleCreatedBy", fields: [createdById], references: [id])
updatedBy  User?  @relation("ArticleUpdatedBy", fields: [updatedById], references: [id])
```

`SocialWorkOrderItem` mein to 2 raste hain: `qaApprovedBy` aur `qaRejectedBy`. Isi liye `User` model mein itni saari lines hain — woh sab **ek hi** cheez ke naam hain, dar ki koi baat nahi.

---

## 6. onDelete — "baap mar gaya to bachhon ka kya hoga?"

Yeh teen lafz poore project mein hain. Bas 3 hi matlab:

| Rule | Matlab | Kahan laga hai | Kyun |
|---|---|---|---|
| **Cascade** | Baap delete → bachhe bhi delete | `WorkOrder → Items`, `Article → Items` | Order hi khatam, to uski lines rakhne ka faida nahi |
| **Restrict** | Bachhe hain to baap delete hi mat karo | `Agency → WorkOrder`, `ContentType → Item` | Agency ka kaam history mein hai — mita diya to hisaab gayab |
| **SetNull** | Baap gaya → bachhe mein `null` likh do | `User → createdBy / qaApprovedBy` | Banda naukri chhod gaya, par uska kiya hua kaam rahega |

```prisma
article  Article  @relation(..., onDelete: Cascade)   // WO delete → items delete
agency   Agency   @relation(..., onDelete: Restrict)  // agency delete block
createdBy User?   @relation(..., onDelete: SetNull)   // user delete → null
```

> **Isi liye** agency "delete" karte waqt code **delete karta hi nahi** — bas `active: false` kar deta hai:
> ```js
> // agencies.service.js
> export async function deleteAgencyService(id) {
>     return updateAgency(id, { active: false });   // ← Soft Delete
> }
> ```
> Isko **Soft Delete** kehte hain. Data kabhi mitao mat, bas chhupa do.

---

## 7. Stored vs Derived data — "likha hua" vs "ginti kar ke nikala hua"

Yeh concept bahut log miss karte hain.

**Stored (likha hua)** — database mein column hai:
```prisma
step1SampleReceived    Boolean   @default(false)
step1SampleReceivedAt  DateTime?       // ← kab hua, uska waqt
```

**Derived (nikala hua)** — code calculate karta hai:
```js
// articles.service.js
export function deriveOverallStatus(steps) {
    const completedCount = STEP_FIELDS.filter(({ flag }) => Boolean(steps[flag])).length;
    if (completedCount === 0) return 'not_started';
    if (completedCount === STEP_FIELDS.length) return 'done';
    return 'pending';
}
```

`overallStatus` database mein **store bhi hota hai** (fast filter ke liye) lekin **hamesha calculate ho kar** store hota hai, user kabhi direct set nahi karta.

> **Lesson:** Jo cheez doosri cheezon se nikl sakti hai, use direct edit mat karne do. Warna do jagah sach ho jata hai aur dono alag hote hain. Isko **Single Source of Truth** kehte hain.

**Har Boolean ke saath ek Timestamp** — yeh project ka ek khoobsurat pattern hai:
```
step1SampleReceived        = true        ("hua hai")
step1SampleReceivedAt      = 2026-12-01  ("kab hua")
```
Jab flag `true` se `false` hota hai, timestamp `null` ho jata hai:
```js
data[flag] = input[flag];
data[timestamp] = input[flag] ? now : null;   // ← dono saath saath
```

---

# PART B — BACKEND (faisle)

## 8. Backend ki 5 manzilein (layers) — "daftar" wali misal

Har request ek daftar se guzarti hai. 5 kamre hain, har kamre ka **ek hi kaam**:

```
   REQUEST aati hai
        │
        ▼
┌───────────────────────────────────────────────────┐
│ 1. ROUTES      (*.routes.js)                      │  ← Chowkidar
│    "URL kaunsa hai? Kaun andar aa sakta hai?"     │
├───────────────────────────────────────────────────┤
│ 2. MIDDLEWARE  (middlewares/*.js)                 │  ← Reception
│    Token check, role check, data shape check      │
├───────────────────────────────────────────────────┤
│ 3. CONTROLLER  (*.controller.js)                  │  ← Clerk
│    req se data nikalo → service ko do → res bhejo │
├───────────────────────────────────────────────────┤
│ 4. SERVICE     (*.service.js)       ★ DIMAAG ★    │  ← Manager
│    SAARE business rules yahan. Decisions.         │
├───────────────────────────────────────────────────┤
│ 5. REPOSITORY  (*.repository.js)                  │  ← Store keeper
│    Sirf Prisma calls. Koi soch nahi.              │
└───────────────────────────────────────────────────┘
        │
        ▼
    Prisma → PostgreSQL
```

### Har layer ki asal file se misal

**1. ROUTES** — `articles.routes.js` (21 lines, bas):
```js
router.use(authenticate);                                          // sab par token lazmi

router.get('/',     authorize('admin','editor','viewer'), listArticlesHandler);
router.post('/',    authorize('admin','editor'),          createArticleHandler);
router.delete('/:id', authorize('admin'),                 deleteArticleHandler);  // sirf admin
```
Bas URL aur permission. Koi kaam nahi.

**2. MIDDLEWARE** — beech mein khada aadmi. 5 hain:

| File | Kaam |
|---|---|
| `authenticate.js` | Token sahi hai? User zinda hai? → `req.user` bhar deta hai |
| `authorize.js` | `req.user.role` allowed list mein hai? → warna 403 |
| `validate.js` | Zod se body/query/params check → `req.validated` |
| `notFound.js` | Koi route match nahi hua → 404 |
| `errorHandler.js` | Kahin bhi error aaya → ek jaisa JSON response |

**3. CONTROLLER** — translator:
```js
export async function createWorkOrderHandler(req, res, next) {
    try {
        const input = createWorkOrderSchema.parse(req.body);      // check
        const workOrder = await createNewWorkOrder(input, req.user);  // manager ko do
        return res.status(201).json({ workOrder });               // jawab
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}
```
3 line ka kaam: nikalo → bhejo → wapis karo.

**4. SERVICE** — yahan sab kuch hota hai. `work-orders.service.js` 471 lines ka hai kyunki **saare rules** yahan hain.

**5. REPOSITORY** — ek dum bewaqoof, sirf Prisma:
```js
export function findArticleById(id) {
    return prisma.article.findUnique({ where: { id }, select: articleSelect });
}
```
**Koi `if` nahi. Koi rule nahi.** Yeh achhi baat hai.

> ### Yeh 5 layers kyun? Ek hi file mein kyun nahi?
> **Jawab:** Kal agar PostgreSQL se MongoDB par jana ho — sirf **repository** badlegi. Service ko pata hi nahi chalega.
> Kal agar REST ki jagah GraphQL — sirf **controller** badlega. Service wahi rahegi.
> Isko **Separation of Concerns** kehte hain. "Har banda apna kaam kare."

---

## 9. Ek request ka poora safar (asli example)

**Scenario:** Editor "Ahmed" SKU-9001 ka reel Studio One ko dena chahta hai.

```
  BROWSER                           SERVER                          DATABASE
     │                                 │                                │
 1.  │ POST /api/v1/work-orders        │                                │
     │ Authorization: Bearer eyJhb...  │                                │
     │ { category:"social_media", ...} │                                │
     ├────────────────────────────────►│                                │
     │                                 │                                │
 2.  │           helmet → cors → express.json → pino (logging)          │
     │                                 │                                │
 3.  │           authenticate.js: token kholo (jwt.verify)              │
     │                                 ├──► "user id abc zinda hai?" ───►│
     │                                 │◄── haan, role=editor ──────────┤
     │                                 │    req.user = {...}            │
     │                                 │                                │
 4.  │           authorize('admin','editor') → editor allowed ✅         │
     │                                 │                                │
 5.  │           controller: Zod se body check ✅                        │
     │                                 │                                │
 6.  │           SERVICE ke 7 checks:                                   │
     │           a) WO code unique?    ├──► SELECT ... ─────────────────►│
     │           b) Article mila?      ├──► SELECT ... ─────────────────►│
     │           c) step6 live hai?    │    (gate check — code mein)     │
     │           d) agency aap ki?     │    (scope check — code mein)    │
     │           e) agency + rates     ├──► SELECT ... ─────────────────►│
     │           f) price nikalo       │    (rate card se)               │
     │           g) duplicate nahi?    │    (Set se check)               │
     │                                 │                                │
 7.  │           TRANSACTION kholo ────├──► BEGIN ──────────────────────►│
     │              lock check         ├──► SELECT (koi active item?) ──►│
     │              WO + items banao   ├──► INSERT, INSERT, INSERT ─────►│
     │                                 ├──► COMMIT ─────────────────────►│
     │                                 │                                │
 8.  │ 201 { workOrder: {...} }        │                                │
     │◄────────────────────────────────┤                                │
     │                                 │                                │
 9.  │ React Query cache refresh → table khud update                    │
```

**Agar kahin bhi check fail hua** → `AppError` throw → `errorHandler.js` pakad leta hai → saaf JSON:
```json
{ "error": { "code": "STEP_6_REQUIRED", "message": "Article SKU-9001 must be live on Shopify..." } }
```

---

## 10. Backend ke 7 ASLI business rules (yeh hi project ki jaan hain)

### Rule 1 — GATES (darwaze): "pehle woh kaam karo, phir yeh"

```js
// work-orders.service.js
function assertStepsReadyForSocial(category, article) {
    if (category === 'social_media' && !article.step6LiveOnShopify) {
        throw createHttpError(400, 'STEP_6_REQUIRED', `Article ${article.skuCode} must be live on Shopify`);
    }
}
function assertStepsReadyForShoot(category, article) {
    if (category === 'web_shoot' && !article.step1SampleReceived) {
        throw createHttpError(400, 'STEP_1_REQUIRED', `Article ${article.skuCode} needs Sample Received`);
    }
}
```

| Kaam | Darwaza | Kyun |
|---|---|---|
| **Shoot** work order | Step 1 (Sample Received) ✅ | Joota aaya hi nahi to photo kis ki khinchoge? |
| **Social** work order | Step 6 (Live on Shopify) ✅ | Website par hai hi nahi to reel mein link kahan doge? |
| **Step 6 mark karna** | Step 2 + Step 3 ✅ | Photo hi nahi to website par kya dalo ge? |

Teesra wala `articles.service.js` mein hai:
```js
const isGoingLive = input.step6LiveOnShopify === true && existing.step6LiveOnShopify !== true;
if (isGoingLive && (!mergedSteps.step2WebShootReceived || !mergedSteps.step3AiShootReceived)) {
    throw ... 'Live on Shopify requires Web Shoot and AI Shoot to be received first.'
}
```

> **Software term:** Yeh **State Machine / Workflow Guard** hai. "Aisi halat mein se aisi halat mein nahi ja sakte."

---

### Rule 2 — LOCKS (taala): "ek kaam do agencies ko nahi"

Ye project ki **sab se zaroori** aur sab se tricky logic hai.

> **Problem:** SKU-9001 ka reel Studio One ko de diya. Ab ghalti se Studio Two ko bhi de diya → **double paisa, double kaam.**

**Hal — 2 jagah taala:**

**(a) Database level** — composite unique:
```prisma
@@unique([workOrderId, articleId, contentTypeId])
```
Yeh sirf *ek hi work order ke andar* duplicate rokta hai.

**(b) Code level** — `findActiveSocialItemLock` — yeh *poore system* mein dekhta hai:
```js
export function findActiveSocialItemLock(articleId, contentTypeId, tx = prisma) {
    return tx.socialWorkOrderItem.findFirst({
        where: {
            articleId,
            contentTypeId,
            qaStatus: { not: 'cancelled' },    // ★ asal jadoo yahan hai
        },
    });
}
```

**Samjho:**
```
SKU-9001 + reel ka item kahin bhi mila?
   ├─ Haan, aur uska status pending/approved/rejected hai  → TAALA 🔒 (409 ITEM_LOCKED)
   ├─ Haan, lekin status "cancelled" hai                   → KHULA 🔓 (dobara de sakte ho)
   └─ Nahi mila                                            → KHULA 🔓
```

> **Isi liye `cancelled` status delete nahi karta — bas taala khol deta hai.** History bhi rehti hai aur kaam dobara bhi assign ho jata hai. Yeh bahut saaf design hai.

**"Latest wins" logic** — agar ek hi cheez ke kai items hain (pehle cancel, phir naya), to **sab se naya** faisla karta hai:
```js
function getLatestItemByType(items, getTypeKey) {
    // updatedAt se compare, barabar ho to createdAt se
    // har type ka sirf SAB SE NAYA item rakho
}
```

---

### Rule 3 — PRICING: "rate card boss hai"

```js
// work-orders-pricing.js
export function resolveItemPrice({ rate, overridePrice, label, strict = false }) {
    const hasEnabledCardPrice = rate?.enabled && rate.price !== null && rate.price !== undefined;

    if (hasEnabledCardPrice) return Number(rate.price);          // 1. Rate card jeeta
    if (strict) throw ... 'RATE_DISABLED';                        // 2. Strict mode → error
    if (overridePrice == null || overridePrice === '') return null; // 3. Kuch nahi → null
    return parsed;                                                // 4. Manual price
}
```

**Faisle ki tarteeb (priority order):**
```
1. Agency ke rate card mein enabled + price hai?  →  WAHI price lo.  (manual ignore)
2. Nahi? Aur strictRates=true hai?               →  ERROR do. Kaam rok do.
3. Nahi? Aur koi manual price nahi?              →  null (TBD)
4. Nahi? Manual price hai?                       →  wahi lo.
```

Frontend hamesha `strictRates: true` bhejta hai — matlab **"rate card ke bahar kuch allow mat karo."** Price manipulation band.

**Agency badalne par price dobara calculate hota hai:**
```js
// work-orders.service.js — updateWorkOrderById
if (!agencyChanged) {
    return updateWorkOrderAndArticleStep(...);   // kuch khaas nahi
}
// agency badli → har item ka price naye rate card se dobara nikalo
for (const item of existing.socialItems || []) {
    if (item.qaStatus === 'cancelled') continue;       // cancelled ko chhodo
    const nextPrice = resolveItemPrice({ rate: contentRateMap.get(item.contentTypeId), ... });
    await tx.socialWorkOrderItem.update({ where: { id: item.id }, data: { agencyId, price: nextPrice } });
}
```

---

### Rule 4 — QA: "4 halaton ka sadaa-bahaar chakkar"

```
       ┌──────────────────────────────────────┐
       │                                      │
   ┌───▼────┐   approve   ┌──────────┐        │
   │PENDING │────────────►│ APPROVED │  (final)
   └───┬────┘             └──────────┘        │
       │                                      │
       │ reject    ┌──────────┐  send back    │
       ├──────────►│ REJECTED │───────────────┘
       │           └──────────┘
       │
       │ cancel    ┌───────────┐
       └──────────►│ CANCELLED │ → taala khul gaya 🔓
                   └───────────┘
```

Har status ke saath **audit fields** bhi set/clear hote hain — yeh pattern dono (social + shoot) mein bilkul same hai:
```js
function buildSocialQaFields(qaStatus, actorId) {
    if (qaStatus === 'approved') return {
        qaStatus: 'approved',
        qaApprovedAt: now,  qaApprovedById: actorId,      // set
        qaRejectedAt: null, qaRejectedById: null,         // clear
        qaNote: null,                                     // clear
    };
    if (qaStatus === 'rejected') return {
        qaStatus: 'rejected',
        qaRejectedAt: now,  qaRejectedById: actorId,      // set
        qaApprovedAt: null, qaApprovedById: null,         // clear
        // qaNote rehne dete hain — reject ki wajah chahiye!
    };
    ...
}
```

> **Dekho kitna khoobsurat:** reject par `qaNote` clear **nahi** hota (wajah chahiye), approve par clear ho jata hai (ab purani wajah ka faida nahi).

---

### Rule 5 — AUTO-SYNC: "shoot approve hua → article step khud tick"

Yeh project ka sab se **smart** piece hai:

```js
// shoot-items.service.js
async function syncArticleStepOnApproval(articleId, shootType, actorId) {
    const flag = shootType === 'web_shoot' ? 'step2WebShootReceived' : 'step3AiShootReceived';
    await updateArticleById(articleId, { [flag]: true }, actorId);
}

// ...aur update ke akhir mein:
if (input.qaStatus === 'approved') {
    await syncArticleStepOnApproval(effectiveArticleId, effectiveShootType, actor.id);
}
```

**Matlab:**
```
QA ne web_shoot item approve kiya
      ↓ (khud-ba-khud)
Article ka step2WebShootReceived = true
      ↓ (khud-ba-khud)
step2ReceivedAt = abhi ka waqt
      ↓ (khud-ba-khud)
overallStatus dobara calculate (deriveOverallStatus)
      ↓
Agar step2 + step3 dono ✅ → ab Step 6 (Live) mark kar sakte ho
      ↓
Step 6 ✅ → ab social work order ban sakta hai
```

Ek click, 5 cheezein. Isi liye frontend mein step 2 aur 3 par "Auto" likha aata hai:
```js
// ArticlesPage.jsx
const MANUAL_STEP_KEYS = new Set(['step1SampleReceived','step4SampleReturned',
                                 'step5ProductionReceived','step6LiveOnShopify']);
// step2 aur step3 is list mein NAHI hain → user click hi nahi kar sakta
```

| Step | Kaun tick karta hai |
|---|---|
| 1. Sample Received | **Haath se** (user) |
| 2. Web Shoot | 🤖 **Khud** (QA approve se) |
| 3. AI Shoot | 🤖 **Khud** (QA approve se) |
| 4. Sample Returned | **Haath se** |
| 5. Production Received | **Haath se** |
| 6. Live on Website | **Haath se** (par 2+3 chahiye) |

---

### Rule 6 — AGENCY SCOPING: "apni agency ke bahar mat jhaanko"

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

Aur list karte waqt **chupke se filter** laga deta hai:
```js
function buildListWhere(filters, actor) {
    const where = {};
    if (isAgencyScopedUser(actor)) {
        where.agencyId = actor.agencyId;        // ← user ne maanga ho ya na maanga ho
    } else if (filters.agencyId) {
        where.agencyId = filters.agencyId;
    }
    ...
}
```

> **Yeh "Multi-Tenancy" ka asaan version hai.** Ek hi database, ek hi table — par har agency ko sirf apna hissa dikhta hai.
> Admin ka `agencyId` null hota hai → woh sab dekhta hai.

---

### Rule 7 — TRANSACTION: "ya sab kuch, ya kuch bhi nahi"

```js
return await prisma.$transaction(async (tx) => {
    // 1. Taala check karo
    const lock = await findActiveSocialItemLock(item.articleId, item.contentTypeId, tx);
    if (lock) throw createHttpError(409, 'ITEM_LOCKED', ...);

    // 2. Work order + saare items ek saath banao
    return tx.workOrder.create({
        data: { ..., socialItems: { create: socialCreate } },
    });
});
```

> **Misal:** Bank se paisa transfer. Aap ke account se nikla lekin doosre mein nahi pohoncha → **tabaahi.**
> Transaction kehta hai: *"dono kaam honge, ya ek bhi nahi hoga."*

**Yahan kyun zaroori hai:** Work Order ban gaya lekin items nahi bane → khaali lifafa, database mein kooda. Transaction yeh rokta hai.

**Dhyan do — `tx` pass karna:**
```js
export function findActiveSocialItemLock(articleId, contentTypeId, tx = prisma) {
    return tx.socialWorkOrderItem.findFirst({ ... });    // tx ya prisma, dono chalta hai
}
```
Agar transaction ke andar normal `prisma` use karo to woh transaction ke bahar chala jayega aur lock check bekaar ho jayega. Isliye `tx` andar tak pass hota hai. **Yeh bahut careful code hai.**

---

## 11. Social Media Tracker — "ulta table banane wala" module

Yeh module thoda alag hai. Yeh **kuch likhta nahi**, sirf **shakal badalta hai**.

**Database mein data aisa hai (lambi list / long format):**
```
item1: SKU-9001, WO-123, reel,  approved
item2: SKU-9001, WO-123, story, pending
item3: SKU-9001, WO-123, post,  rejected
```

**Screen par aisa chahiye (chaura table / wide format = PIVOT):**
```
SKU       | WO      | Reel     | Story    | Post
----------|---------|----------|----------|----------
SKU-9001  | WO-123  | approved | needs_qa | rejected
```

`social-media-tracker.service.js` yahi kaam karta hai:

```js
// 1. Group banao: "article + work order" ek row
const groupKey = `${item.articleId}::${item.workOrderId}`;

// 2. Har group mein content type ke hisaab se item rakho (sab se naya jeeta)
if (!group.byType[ctKey] || isNewerItem(item, group.byType[ctKey])) {
    group.byType[ctKey] = item;
}

// 3. Columns = jitne content types mile, sortOrder se tarteeb do
const columns = Array.from(contentTypesByKey.values()).sort((a,b) => orderA - orderB);

// 4. Har cell ka status nikalo
function computeStatus(item, allowLiveLink) {
    if (!item) return 'pending';
    if (item.qaStatus === 'rejected') return 'rejected';
    if (item.qaStatus === 'pending') return 'needs_qa';
    if (allowLiveLink && item.liveAt && item.postLink) return 'live';   // ★ sab se upar
    return 'approved';
}
```

**Columns dynamic hain** — admin naya content type banaye to tracker mein naya column khud aa jata hai. Koi code nahi badalna padta.

**`completedAt` ka hisaab** (kab poora hua):
```js
function computeWorkOrderCompletedAt(wo, columnEntries) {
    const activeEntries = columnEntries.filter(([, cell]) => cell?.itemId || cell?.status !== 'pending');
    if (activeEntries.length === 0) return null;
    const allDone = activeEntries.every(([, cell]) => cell.status === 'approved' || cell.status === 'live');
    if (!allDone) return null;                      // ek bhi baaqi → poora nahi hua
    // sab se aakhri timestamp uthao
    candidates.sort((a, b) => b.ms - a.ms);
    return candidates[0].raw;
}
```

---

# PART C — FRONTEND (shakal)

## 12. Frontend ke 4 stambh (pillars)

```
frontend/src/
├── main.jsx          ← start button (React ko HTML se joro)
├── App.jsx           ← ★ poore app ka naqsha (routes + providers)
├── api/              ← server se baat karne wale (sirf fetch, koi soch nahi)
├── hooks/            ← ★ data laane wale (React Query)
├── context/          ← login ki halat (poore app mein available)
├── components/       ← dobara istemal hone wale tukde (table, filter bar)
├── layout/           ← navbar + sidebar + footer ka dhancha
├── pages/            ← ★ asli screens (Articles, WorkOrders, Tracker, MasterData)
└── theme/            ← rang aur font (ek jagah)
```

### Stambh 1 — ROUTER (kaun sa page kab)
```jsx
// App.jsx
<Route path="/login" element={<PublicOnlyLogin />} />

<Route element={<ProtectedRoute />}>            {/* ← pehla pehra: login hai? */}
  <Route element={<SpaLayout />}>               {/* ← navbar/sidebar har page par */}
    <Route path="/articles" element={<ArticlesPage />} />
    <Route path="/work-orders" element={<WorkOrdersPage />} />
    <Route path="/social-media-tracker" element={<SocialMediaTrackerPage />} />
    <Route path="/master-data" element={<MasterDataPage />} />
  </Route>
</Route>
```

`ProtectedRoute` poore 6 line ka hai:
```jsx
export default function ProtectedRoute() {
    const { isAuthenticated } = useAuth();
    return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />;
}
```
**`<Outlet />`** ka matlab: *"mere andar wale routes yahan dikhao."* Yeh **nesting** hai — isi se navbar/sidebar har page par apne aap aa jate hain, har page mein likhna nahi padta.

### Stambh 2 — CONTEXT (login ki halat sab jagah)
> **Problem:** User ka naam navbar mein chahiye, role sidebar mein chahiye, token API call mein chahiye. Har component tak prop pass karte jao? → **"Prop Drilling" ka azaab.**

**Hal:** Context = poore app ka **common notice board**.
```jsx
// context/AuthContext.jsx
const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
const [actor, setActor] = useState(() => readStoredJson(ACTOR_KEY));
```

Kahin se bhi padh lo:
```jsx
const { isAdmin, actor, logout } = useAuth();      // bas! koi prop nahi
```

**`localStorage` kyun?** Taake page refresh par login na ure. Browser band karke kholo, token wahi mila rahega (12 ghante tak, `JWT_EXPIRES_IN=12h`).

**Ek shandar trick — auto-logout:**
```jsx
useEffect(() => {
    configureApiClient({ tokenGetter: () => token, unauthorizedHandler: logout });
}, [token, logout]);
```
Aur `client.js` mein:
```js
if (response.status === 401) { onUnauthorized?.(); }    // token expire → khud logout
```
Token khatam → server 401 bhejta hai → app khud logout karke login page par bhej deta hai. User ko kuch karna nahi padta.

### Stambh 3 — REACT QUERY (server ka data) ★ sab se ahem ★

**Purana tareeqa (dard):**
```jsx
const [data, setData] = useState([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState(null);
useEffect(() => { fetch(...).then(...).catch(...) }, []);
// aur phir refresh? cache? doosra component bhi yahi data maange?
```

**React Query (sukoon):**
```jsx
export function useArticles(params = {}) {
    const query = useQuery({
        queryKey: ['articles', params],          // ← cache ka naam
        queryFn: () => articlesApi.list(params), // ← kaise laana hai
    });
    return { ...query, articles: extractArticles(query.data) };
}
```

Ek line se milta hai: `data`, `isLoading`, `isError`, `error`, cache, dedupe, background refetch — sab.

#### `queryKey` = fridge par chipka hua label
```js
['articles']                              → saare articles
['articles', { q: 'SKU-9001' }]          → sirf search wale  (ALAG cache)
['work-orders', { category: 'social' }]  → filtered work orders
['eligible-social-articles', agencyId]   → ek agency ke eligible
```

#### `invalidateQueries` = "yeh wala data purana ho gaya, dobara lao"
Yeh project ka sab se zyada istemal hone wala pattern hai:

```js
export function useAddSocialItem() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ workOrderId, payload }) => workOrdersApi.addSocialItem(workOrderId, payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['social-media-tracker'] });
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
        },
    });
}
```

> **Sochne ka tareeqa:** *"Yeh kaam hone se aur kaun kaun sa data purana ho gaya?"*
> Social item add kiya → work orders badle, tracker badla, eligible list badli (ab yeh type lock ho gaya) → **sab ko refresh bolo.**

Isi liye aap ko screen par kuch "refresh" button nahi dabana padta — sab khud update hota hai.

#### Optimistic Update — "pehle dikha do, baad mein confirm karo"
```js
// WorkOrdersPage.jsx — handleCancelItem
const previousQueries = queryClient.getQueriesData({ queryKey: ['work-orders'] });  // backup

queryClient.setQueriesData({ queryKey: ['work-orders'] }, (old) =>      // 1. FORAN dikha do
    old.map((wo) => ({ ...wo, socialItems: wo.socialItems.map(it =>
        it.id === itemId ? { ...it, qaStatus: 'cancelled' } : it) })));

try {
    await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'cancelled' } });  // 2. server
} catch {
    for (const [key, data] of previousQueries) queryClient.setQueryData(key, data);  // 3. fail → wapis
}
```
UI foran badalta hai (tez lagta hai), server fail hua to purana data wapis aa jata hai. **Rollback.**

### Stambh 4 — MUI + Theme (ek jaisi shakal)
```js
// theme/theme.js — ek jagah saare rang
export const tokens = { ink: '...', inkSoft: '...', line: '...', accent: '...' };
```
Har page `tokens.ink` use karta hai. Rang badalna ho to **ek file** badlo, poora app badal jayega. Yeh **Design Tokens** kehlata hai.

---

## 13. Frontend mein data ka safar

```
   PAGE (ArticlesPage.jsx)
      │ const { articles, isLoading } = useArticles({ q: search });
      ▼
   HOOK (hooks/useArticles.js)
      │ useQuery({ queryKey: ['articles', params], queryFn: ... })
      ▼
   API MODULE (api/articles.api.js)
      │ apiClient.get('/articles', params)
      ▼
   CLIENT (api/client.js)
      │ token lagao → fetch → 401 handle karo → error normalize karo
      ▼
   ════ SERVER ════
      │
      ▼ wapis
   CACHE (React Query)
      │ data yaad rakho, dobara nahi mangwao
      ▼
   PAGE dobara render → table bhar gaya
```

**Har layer ka ek hi kaam** — bilkul backend ki tarah:

| Layer | Kaam | Jo YEH nahi karta |
|---|---|---|
| `client.js` | token, fetch, error shape | business logic |
| `*.api.js` | kaun sa URL | loading state |
| `hooks/*` | cache, invalidation | UI/styling |
| `pages/*` | dikhana, form | direct fetch |

---

## 14. Pages ka kaam (1-1 line)

| Page | Kaam | Lines |
|---|---|---|
| `LoginPage` | username + password → token → context mein daalo | 193 |
| `ArticlesPage` | SKU list + 6 steps ke tick + naya SKU banao | 911 |
| `WorkOrdersPage` | 3 modes: list / create / view-items. Create wizard + QA actions | 1662 |
| `SocialMediaTrackerPage` | Pivot table (SKU × content type) — sirf padhne ke liye | 951 |
| `MasterDataPage` | 3 tabs ka khol (Agencies / Content Types / Users) | 98 |
| `AgenciesPage` | Agency + **rate card** editor | 1241 |
| `ContentTypesPage` | reel/story/post manage (admin) | 503 |
| `UsersPage` | user banao, active/inactive (admin) | 704 |

**`MasterDataPage` ka pattern dekhne layak hai** — teen page ek saath, URL se control:
```jsx
const activeTab = searchParams.get('tab');                    // URL hi state hai
{activeTab === 'agencies'      && <AgenciesPage showHeader={false} />}
{activeTab === 'content-types' && isAdmin && <ContentTypesPage showHeader={false} />}
```
`showHeader={false}` → page apna banner chhupa deta hai kyunki parent ne already dikha diya. **Composition.**
Aur purane links tootay nahi:
```jsx
<Route path="/agencies" element={<Navigate to="/master-data" replace />} />
```

---

# PART D — POORA FLOW END-TO-END

## 15. Ek joote (SKU-9001) ki poori kahani

```
═══════════════════════════════════════════════════════════════════════
  DIN 0 — TAYYARI (sirf ek baar, admin karta hai)
═══════════════════════════════════════════════════════════════════════
  Admin → Master Data → Agencies  → "Studio One" banaya
                                   → Rate card: web_shoot=1500 ✅, ai_shoot=1200 ✅
                                                reel=800 ✅, story=400 ✅
  Admin → Master Data → Content Types → reel, story, post banaye
  Admin → Master Data → Users     → editor@... banaya (agency: Studio One)

  DB mein: agencies + agency_shoot_rates + agency_content_rates + content_types + users
═══════════════════════════════════════════════════════════════════════


  DIN 1 — JOOTA SYSTEM MEIN AAYA
───────────────────────────────────────────────────────────────────────
  Articles page → "Add Article" → SKU-9001, "Black Sneaker"
      POST /api/v1/articles
      → service: SKU duplicate to nahi? (409 warna)
      → 6 steps sab false, overallStatus = 'not_started'
  DB: articles mein 1 row


  DIN 2 — SAMPLE AAYA  (haath se tick)
───────────────────────────────────────────────────────────────────────
  Articles page → Step 1 par click
      PATCH /articles/:id   { step1SampleReceived: true }
      → step1SampleReceived = true
      → step1SampleReceivedAt = abhi
      → overallStatus = 'pending'  (1/6 ho gaya)
  ★ Ab yeh article "shoot eligible" ho gaya → WorkOrders ke create screen par dikhega


  DIN 3 — SHOOT KA KAAM AGENCY KO DIYA
───────────────────────────────────────────────────────────────────────
  Work Orders → "New" → category: web_shoot → agency: Studio One
      → Screen par eligible articles aaye        GET /work-orders/webshoot/eligible-articles
      → SKU-9001 tick kiya, web_shoot + ai_shoot tick kiye, size "42" likha
      → Price khud bhar gaya (1500 / 1200) aur READ-ONLY hai (rate card se)

      POST /work-orders            → WO-000123 bana (lifafa)
      POST /work-orders/:id/shoot-items  × 2   → do items bane
         ├─ gate check: step1 ✅
         ├─ lock check: koi aur active item nahi ✅
         └─ price: rate card se (strictRates: true)
  DB: work_orders 1 row + shoot_work_order_items 2 rows (dono pending)


  DIN 7 — AGENCY NE PHOTO BHEJI, QA NE DEKHI
───────────────────────────────────────────────────────────────────────
  Work Orders → WO-000123 kholo → "web_shoot" item → Approve
      PATCH /work-orders/shoot-items/:itemId   { qaStatus: 'approved' }
      → item: qaStatus=approved, qaApprovedAt=abhi, qaApprovedById=QA ka id
      ★ AUTO-SYNC: syncArticleStepOnApproval()
            → Article.step2WebShootReceived = true
            → step2WebShootReceivedAt = abhi
            → overallStatus dobara calculate (2/6)

  Same "ai_shoot" ke liye → Article.step3AiShootReceived = true  (3/6)


  DIN 8 — SAMPLE WAPIS + PRODUCTION  (haath se)
───────────────────────────────────────────────────────────────────────
  Step 4 tick → sampleReturnedAt set          (4/6)
  Step 5 tick → productionReceivedAt set      (5/6)


  DIN 10 — WEBSITE PAR LIVE
───────────────────────────────────────────────────────────────────────
  Step 6 par click
      PATCH /articles/:id   { step6LiveOnShopify: true }
      → GATE CHECK: step2 ✅ aur step3 ✅ hain?  → haan, allow
        (agar na hotay → 400 "Live on Shopify requires Web Shoot and AI Shoot")
      → overallStatus = 'done'   (6/6) 🎉
  ★ Ab yeh article "social eligible" ho gaya


  DIN 11 — SOCIAL KA KAAM DIYA
───────────────────────────────────────────────────────────────────────
  Work Orders → New → social_media → Studio One
      GET /work-orders/social/eligible-articles
          → step6LiveOnShopify = true wale articles
          → MINUS woh jinke SAARE content types already approved hain
          → MINUS woh types jo agency ke rate card par enabled nahi
      → SKU-9001 + reel + story tick → size 42
      POST /work-orders  → WO-000124
      POST /work-orders/:id/social-items × 2
         ├─ gate: step6 ✅
         ├─ lock: reel/story kahin active nahi ✅
         └─ price: 800 / 400 rate card se
  ★ Ab reel aur story par TAALA 🔒 — koi doosri agency ko nahi mil sakte


  DIN 14 — POST LIVE HUI
───────────────────────────────────────────────────────────────────────
  Item par link daal kar "Mark Live"
      PATCH /work-orders/social-items/:itemId
            { postLink: "https://instagram.com/p/xyz", liveAt: "..." }
      → VALIDATION: liveAt hai lekin postLink nahi? → 400 LIVE_LINK_REQUIRED
      → dono set ho gaye
  QA → Approve
      → qaStatus = approved


  DIN 15 — TRACKER PAR DEKHO
───────────────────────────────────────────────────────────────────────
  Social Media Tracker
      GET /social-media-tracker
      → service ne long→wide pivot banaya:

      SKU       | WO       | Agency     | Web | AI  | Reel  | Story | Post
      ----------|----------|------------|-----|-----|-------|-------|--------
      SKU-9001  | WO-124   | Studio One |  ✅  |  ✅  | live  | live  | pending

      ("post" ka item bana hi nahi → cell "pending" dikhata hai)
═══════════════════════════════════════════════════════════════════════
```

### Agar kaam kharaab aaya to? (reject ka raasta)
```
QA → Reject + wajah likho
    PATCH .../social-items/:id  { qaStatus:'rejected', qaNote:'logo blurry' }
    → qaStatus=rejected, qaRejectedAt, qaRejectedById, qaNote mehfooz
    ★ TAALA ABHI BHI BAND hai (rejected ≠ cancelled)
      → kyun? kyunki kaam abhi usi agency ke paas hai, dobaara karna hai

Do raaste:
  (a) "Send back to pending" → agency dobara banaye → phir QA
  (b) "Cancel"               → TAALA KHUL GAYA 🔓 → kisi aur agency ko de do
```

---

## 16. Kaun kis ko rok raha hai — ek nazar mein (rules table)

| # | Rule | Kahan | Error code |
|---|---|---|---|
| 1 | Shoot WO ke liye Step 1 chahiye | `work-orders.service.js`, `shoot-items.service.js` | `STEP_1_REQUIRED` |
| 2 | Social WO ke liye Step 6 chahiye | `work-orders.service.js`, `social-items.service.js` | `STEP_6_REQUIRED` |
| 3 | Step 6 ke liye Step 2+3 chahiye | `articles.service.js` | `VALIDATION_ERROR` |
| 4 | Ek article+type ka sirf ek active item | `findActiveSocialItemLock` / `findActiveShootItemLock` | `ITEM_LOCKED` (409) |
| 5 | Request mein khud duplicate na ho | `assertNoDuplicatePairs` | `ITEM_LOCKED` (409) |
| 6 | DB level duplicate block | `@@unique` composite | Prisma `P2002` → 409 |
| 7 | Rate card enabled nahi → strict mode mein error | `resolveItemPrice` | `RATE_DISABLED` |
| 8 | Live mark karne ke liye post link chahiye | `social-items.service.js` | `LIVE_LINK_REQUIRED` |
| 9 | Agency-scoped user apni agency tak | `assertAgencyAccess` | `FORBIDDEN` (403) |
| 10 | Social item sirf social_media WO mein | `social-items.service.js` | `INVALID_CATEGORY` |
| 11 | Shoot item sirf web_shoot WO mein | `shoot-items.service.js` | `INVALID_CATEGORY` |
| 12 | Inactive content type use nahi | `social-items.service.js` | `INACTIVE_CONTENT_TYPE` |
| 13 | SKU code duplicate nahi | `articles.service.js` | `CONFLICT` (409) |
| 14 | Agency naam duplicate nahi | `agencies.service.js` | 409 |
| 15 | Admin khud ko deactivate nahi kar sakta | `users.service.js` | `SELF_DEACTIVATION_NOT_ALLOWED` |
| 16 | Galat/expire token | `authenticate.js` | `INVALID_TOKEN` (401) |
| 17 | Role allowed nahi | `authorize.js` | `FORBIDDEN` (403) |

---

## 17. Confusion dur karne wale 10 sawal

**Q1. `workOrder.qaStatus` bhi hai aur `item.qaStatus` bhi — kaun sa asli?**
**Item wala.** Work order ka `qaStatus` purane design ka bacha hua hai, items ban jane ke baad woh update hi nahi hota. Code mein khud comment hai:
```js
// articles.repository.js
// QA approval happens per item, not on the WorkOrder record itself
// (its own qaStatus field is never updated once items exist)
```
Isi liye frontend bhi items se status nikalta hai:
```js
if (filters.qaStatus !== 'all' && !getRowItems(row).some((it) => it.qaStatus === filters.qaStatus)) return false;
```

**Q2. Work order par ek `articleId` hai, phir multiple articles kaise?**
Work order ka `articleId` sirf "primary/pehla" article hai. **Asli articles items par hain** — har item ka apna `articleId`. Isliye ek WO mein kai SKUs aa sakte hain. Isi liye articles ki repository items se unique work orders ginti hai, `Article.workOrders` se nahi.

**Q3. `rejected` aur `cancelled` mein farq?**
- `rejected` = "kaam kharaab, dobara karo" → **taala band** 🔒 (kaam abhi bhi usi agency ka)
- `cancelled` = "yeh assignment khatam" → **taala khula** 🔓 (ab kisi aur ko de sakte ho)

**Q4. Price kabhi `null` kyun hota hai?**
Rate card par woh type enabled nahi tha, aur `strictRates` off tha, aur manual price bhi nahi diya. Matlab "abhi tay nahi" (TBD).

**Q5. Frontend bhi check karta hai, backend bhi — double kaam?**
Nahi. Frontend ka check = user ko foran bataana (achha UX). Backend ka check = security. Frontend ko koi bhi bypass kar sakta hai, backend ko nahi.

**Q6. `SocialQaStatus` aur `QaStatus` same hain, do kyun?**
Dono ki values identical hain. Alag isliye hain ke kal agar social ka workflow badle to work order wala na toote. Thoda extra hai, nuqsan nahi.

**Q7. Eligible articles ki list itni complicated kyun hai?**
Kyunki 3 sawal ek saath poochne padte hain:
1. Step gate pass hua? (`step6LiveOnShopify: true`)
2. Agency ke rate card par koi type enabled hai?
3. Us type par taala to nahi? (latest item cancelled/missing ho to khula)

```js
// Hide only when EVERY active company content type is approved
const allCompanyActiveApproved = allActiveTypeIds.every(
    (typeId) => latestByType.get(typeId)?.qaStatus === 'approved');
if (allCompanyActiveApproved) return false;
// Show if at least one agency-enabled type is unlocked
return agencyEnabledTypeIds.some((typeId) => {
    const status = latestByType.get(typeId)?.qaStatus;
    return !status || status === 'cancelled';
});
```
Aur yeh lookup **jaan boojh kar cross-agency** hai (comment code mein hai) — taake doosri agency ka kaam bhi ginti mein aaye.

**Q8. `$transaction` aur `tx` ka chakkar kya hai?**
`$transaction` ek "all-or-nothing" dabba hai. Uske andar har DB call `tx` se honi chahiye, warna woh dabbe ke bahar chali jayegi. Isliye `findActiveSocialItemLock(a, b, tx)` mein `tx` pass hota hai.

**Q9. Express frontend ko bhi serve karta hai?**
Haan. `app.js` mein:
```js
const distPath = path.resolve(__dirname, '../../frontend/dist');
app.use(express.static(distPath));
app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));     // ← SPA fallback
});
```
Matlab production mein **ek hi server**: `/api/*` → API, baaqi sab → React app. Yeh "SPA fallback" zaroori hai kyunki `/work-orders` par refresh karo to server ke paas woh file nahi hoti — `index.html` bhej do, React khud route sambhal lega.

**Q10. `select` aur `include` mein farq?**
- `select` = "sirf yeh columns do" (chhota, tez)
- `include` = "poori row + yeh relations bhi do"

Project mein `articleSelect`, `workOrderInclude`, `agencySelect` jaise **constants** bane hain — ek baar likho, har jagah use karo. Isse har endpoint ka response ek jaisa rehta hai.

---

## 18. Imandari se — 3 cheezein jo abhi adhoori hain

Yeh code parhne se mili hain. Aap ka faisla ke theek karni hain ya nahi:

**1. `POST /users` chalega hi nahi.**
`users` table mein `username String @unique` **required** hai (default bhi nahi), lekin:
- `createUserSchema` mein `username` ka field hai hi nahi
- `users.service.js` sirf `name, email, passwordHash, role, agencyId` bhejta hai
- Frontend `UsersPage.jsx` bhi sirf email/password bhejta hai

→ Prisma DB-level error dega. Aur login `username` se hota hai (`findUserByUsername`), to naya user login bhi nahi kar payega.
**Hal:** ya to schema mein `username` add karo, ya DB mein `username` optional kar do / email se bhar do.

**2. `useAuth()` se `user` nikal rahe ho, lekin woh exist hi nahi karta.**
```js
// WorkOrdersPage.jsx:865  aur  AgenciesPage.jsx:781
const { isAgencyScoped, agencyId, user } = useAuth();   // ← 'user' undefined
```
`AuthContext` `actor` deta hai, `user` nahi. Isliye audit log mein hamesha fallback chalta hai:
```js
editedBy: user?.name || 'User'     // hamesha 'User' aata hai
```
**Hal:** `user` ko `actor` kar do (1 lafz, 2 jagah).

**3. Audit history sirf browser mein hai, database mein nahi.**
```js
const EDIT_AUDIT_STORAGE_KEY = 'wo_item_edit_audit_v1';     // localStorage
const ACTION_AUDIT_STORAGE_KEY = 'wo_item_action_audit_v1';
```
Item ke edits/actions ki history `localStorage` mein save hoti hai. Matlab: **doosre browser ya doosre user ko yeh history nahi dikhegi**, aur browser data clear karne par ur jayegi.
**Hal (jab zaroorat ho):** ek `audit_logs` table banao aur server par likho.

**Chhoti baat:** `OverallStatus` enum mein `delayed` hai lekin `deriveOverallStatus()` kabhi set nahi karta (sirf not_started / pending / done). Future ke liye rakha hai.

---

## 19. Agar yaad rakhna hai to sirf yeh 10 lines

1. **Work Order ek khaali lifafa hai. Asli kaam Items mein hai. QA bhi Items par.**
2. **Articles ke 6 steps hi poore system ke darwaze (gates) hain.**
3. **Step 2 aur 3 khud tick hote hain (shoot QA approve se). Baaqi 4 haath se.**
4. **Taala = "is article + is type ka koi non-cancelled item hai?" Bas yahi.**
5. **`cancelled` = taala khula. `rejected` = taala band.**
6. **Price hamesha rate card se. `strictRates: true` = manual price mana.**
7. **Backend 5 layers: routes → middleware → controller → service → repository.** Dimaag sirf **service** mein.
8. **Frontend 4 layers: page → hook → api → client.** Fetch sirf **client** mein.
9. **React Query = server data ka fridge.** Kuch badla → `invalidateQueries` se purana nikal do.
10. **Agency-scoped user ko sirf apni agency dikhti hai. Admin ko sab.**

---

# PART E — CORE SOFTWARE FUNDAMENTALS KI LIST

> Aap ne kaha tha "akhir mein un core cheezon ki list jo software fundamentals ke lehaz se use hui hain." Yeh rahi — har ek ke saath **is project mein kahan** hai.

## A. Database / Data Modelling

| # | Fundamental | Is project mein kahan |
|---|---|---|
| 1 | **Relational Model (RDBMS)** | PostgreSQL, 9 normalized tables |
| 2 | **Primary Key** | har table: `id String @id` |
| 3 | **Surrogate Key (UUID)** | `@default(uuid()) @db.Uuid` — business value se alag |
| 4 | **Foreign Key / Referential Integrity** | `articleId`, `agencyId`, `workOrderId`, `contentTypeId` |
| 5 | **Unique Constraint** | `skuCode`, `username`, `email`, agency `name`, `workOrderCode` |
| 6 | **Composite Unique Constraint** | `@@unique([workOrderId, articleId, contentTypeId])` — concurrency ka asli bachao |
| 7 | **Index / Query Optimization** | `@@index([articleId])`, `@@index([active, sortOrder])` |
| 8 | **Normalization (3NF)** | rate card alag table mein, agency mein nahi |
| 9 | **Associative / Junction Entity** | `AgencyContentRate`, `AgencyShootRate` (many-to-many + extra data) |
| 10 | **Cardinality (1:1, 1:N, M:N)** | Agency 1:N WorkOrder, Agency M:N ContentType (join se) |
| 11 | **Named / Multiple Relations** | `ArticleCreatedBy` vs `ArticleUpdatedBy` |
| 12 | **Referential Actions** | `onDelete: Cascade / Restrict / SetNull` |
| 13 | **Enum / Domain Constraint** | `Role`, `QaStatus`, `WorkOrderCategory` |
| 14 | **Nullable vs NOT NULL** | `String?` = optional, `String` = lazmi |
| 15 | **Default Values** | `@default(false)`, `@default(now())`, `@default(pending)` |
| 16 | **Timezone-aware timestamps** | `@db.Timestamptz(6)` — UTC store, local dikhao |
| 17 | **Soft Delete** | agency delete = `active: false` |
| 18 | **Audit Columns** | `createdAt`, `updatedAt`, `createdById`, `updatedById` |
| 19 | **Who-did-what Audit Trail** | `qaApprovedById`, `qaRejectedById`, `qaApprovedAt`, `qaRejectedAt` |
| 20 | **Denormalized / Derived Column** | `overallStatus` (nikala bhi jata hai, store bhi hota hai) |
| 21 | **Schema Migrations (versioned)** | `prisma/migrations/` — 6 timestamped folders |
| 22 | **Seeding** | `prisma/seed.js` — idempotent (`ensureX` pattern, upsert) |
| 23 | **ORM / Data Mapper** | Prisma Client |
| 24 | **Projection (select/include)** | `articleSelect`, `workOrderInclude` constants |
| 25 | **Pivot / Long→Wide transform** | `social-media-tracker.service.js` |

## B. Backend / Architecture

| # | Fundamental | Kahan |
|---|---|---|
| 26 | **Layered Architecture** | routes → middleware → controller → service → repository |
| 27 | **Separation of Concerns** | har layer ka ek hi kaam |
| 28 | **Single Responsibility Principle (SRP)** | repository mein koi `if` nahi, service mein koi SQL nahi |
| 29 | **Repository Pattern** | `*.repository.js` — DB ko chhupata hai |
| 30 | **Service Layer Pattern** | `*.service.js` — saari business logic |
| 31 | **Modular Monolith (feature folders)** | `modules/articles`, `modules/work-orders`... |
| 32 | **Dependency Direction** | controller → service → repository (ulta kabhi nahi) |
| 33 | **DRY (Don't Repeat Yourself)** | `work-orders-pricing.js` do modules share karte hain |
| 34 | **Pure Functions** | `deriveOverallStatus`, `resolveItemPrice`, `computeStatus` — test karna asaan |
| 35 | **Guard Clauses / Fail Fast** | `assertEligibility`, `assertAgencyAccess` — shuru mein hi rok do |
| 36 | **Factory Function** | `createHttpError(status, code, message)` |
| 37 | **REST API Design** | `/api/v1/<resource>`, noun-based URLs |
| 38 | **API Versioning** | `/api/v1` |
| 39 | **Correct HTTP Verbs** | GET padho, POST banao, PATCH badlo, DELETE hatao |
| 40 | **Correct HTTP Status Codes** | 200, 201, 400, 401, 403, 404, 409, 413, 500 |
| 41 | **Nested Resources** | `/work-orders/:id/social-items` |
| 42 | **Middleware / Chain of Responsibility** | authenticate → authorize → validate → handler |
| 43 | **Centralized Error Handling** | `errorHandler.js` — ek shakal ka error JSON |
| 44 | **Custom Error Class** | `AppError extends Error` (statusCode + code) |
| 45 | **Input Validation at Boundary** | Zod schemas (`*.schema.js`) |
| 46 | **Schema-first Config Validation** | `config/env.js` — galat env par app start hi nahi hota |
| 47 | **ACID Transactions** | `prisma.$transaction(...)` — WO + items atomic |
| 48 | **Atomicity** | ya sab items bane, ya WO bhi nahi |
| 49 | **Race Condition Handling** | lock check *transaction ke andar* + DB unique as backstop |
| 50 | **Idempotency** | seed script, `upsert` for rate cards |
| 51 | **Structured Logging** | `pino` + `pino-http`, health routes ignored |
| 52 | **Graceful Shutdown** | SIGINT/SIGTERM → `prisma.$disconnect()` |
| 53 | **Health Check Endpoint** | `/api/v1/health` |
| 54 | **Environment-based Config (12-factor)** | `.env`, kabhi hard-code nahi |
| 55 | **Static File Serving + SPA Fallback** | `express.static(dist)` + `index.html` catch-all |

## C. Security

| # | Fundamental | Kahan |
|---|---|---|
| 56 | **Authentication (kaun ho)** | JWT Bearer token, `/auth/login` |
| 57 | **Authorization (kya kar sakte ho)** | `authorize('admin','editor')` |
| 58 | **RBAC (Role-Based Access Control)** | admin / editor / viewer |
| 59 | **Password Hashing** | `bcrypt.hash(password, 10)` — plain kabhi store nahi |
| 60 | **Salted + Slow Hash** | bcrypt (cost factor 10) |
| 61 | **Timing-safe compare** | `bcrypt.compare()` |
| 62 | **Stateless Auth + Expiry** | `JWT_EXPIRES_IN=12h` |
| 63 | **Token Re-verification** | `authenticate.js` har request par DB se `active` check karta hai |
| 64 | **Principle of Least Privilege** | delete sirf admin, create admin+editor, read sab |
| 65 | **Multi-tenancy / Row-level Scoping** | `assertAgencyAccess` + auto `where.agencyId` |
| 66 | **Defence in Depth** | wahi rule frontend + backend + DB — teenon jagah |
| 67 | **Generic Error Messages** | "Invalid username or password" (user exist karta hai ya nahi — nahi batate) |
| 68 | **Information Hiding in 500s** | `statusCode === 500 ? 'Something went wrong' : err.message` |
| 69 | **Security Headers** | `helmet()` + CSP |
| 70 | **CORS Allow-list** | `env.corsOrigins`, khali ho to `false` (sab band) |
| 71 | **Payload Size Limit** | `express.json({ limit: '100kb' })` → 413 |
| 72 | **SQL Injection Protection** | Prisma parameterized queries (raw SQL nahi) |
| 73 | **Secrets out of code** | `.env` + `.gitignore`, `JWT_SECRET` min 32 chars |
| 74 | **Self-lockout Prevention** | admin khud ko deactivate nahi kar sakta |

## D. Frontend

| # | Fundamental | Kahan |
|---|---|---|
| 75 | **SPA (Single Page Application)** | React + Vite |
| 76 | **Component-Based Architecture** | `components/`, `layout/`, `pages/` |
| 77 | **Declarative UI** | state badlo → UI khud badalta hai |
| 78 | **Client-side Routing** | react-router-dom v7 |
| 79 | **Nested Routes + Layout Routes** | `<Outlet />` se navbar/sidebar inherit |
| 80 | **Route Guards** | `ProtectedRoute`, `PublicOnlyLogin` |
| 81 | **Global State via Context** | `AuthContext` — prop drilling se bachao |
| 82 | **Custom Hooks (logic reuse)** | `useArticles`, `useWorkOrders`, `useAuth` |
| 83 | **Server State vs Client State** | React Query (server) vs useState (UI) — **ahem farq** |
| 84 | **Caching + Cache Keys** | `queryKey: ['articles', params]` |
| 85 | **Cache Invalidation** | `invalidateQueries` har mutation ke baad |
| 86 | **Optimistic Updates + Rollback** | `handleCancelItem` mein backup → update → catch → restore |
| 87 | **Memoization** | `useMemo`, `useCallback` — faltu calculation band |
| 88 | **Lookup Maps (O(1) access)** | `new Map(articles.map(a => [a.id, a]))` |
| 89 | **Controlled Components** | har `TextField` ka value + onChange |
| 90 | **Lifting State Up** | `MasterDataPage` tab state → child pages |
| 91 | **Composition over Inheritance** | `showHeader={false}` prop |
| 92 | **URL as State** | `useSearchParams` — tab URL mein |
| 93 | **Loading / Empty / Error States** | `isLoading`, `emptyMessage`, `<Alert>`, skeleton rows |
| 94 | **Pagination** | `page`, `rowsPerPage`, `slice()` |
| 95 | **Client-side Filtering + Debounce-free search** | `filteredArticles` useMemo |
| 96 | **Design Tokens / Theming** | `theme/theme.js` → `tokens` |
| 97 | **Accessibility (a11y)** | `role="switch"`, `aria-checked`, `aria-label` in `StatusToggle` |
| 98 | **Client-side Persistence** | `localStorage` for token + actor |
| 99 | **API Client Abstraction** | `api/client.js` — ek jagah fetch, token, error |
| 100 | **Interceptor Pattern** | 401 → auto logout via `onUnauthorized` |

## E. Engineering Practices

| # | Fundamental | Kahan |
|---|---|---|
| 101 | **Version Control (Git)** | branch `main`, descriptive commits |
| 102 | **Dependency Management + Lockfile** | `package.json` + `package-lock.json` |
| 103 | **Build Tooling / Bundling** | Vite (`dist/`) |
| 104 | **Linting** | ESLint (dono taraf) |
| 105 | **Code Formatting** | Prettier |
| 106 | **Unit + Integration Testing** | `tests/unit/validate.test.js`, `tests/integration/app.test.js`, Vitest + Supertest |
| 107 | **Containerization** | `docker-compose.yml` |
| 108 | **Environment Parity** | `.env.example` |
| 109 | **Node Version Pinning** | `.nvmrc`, `engines: node >= 20` |
| 110 | **Hot Reload / DX** | `nodemon`, `vite dev` |
| 111 | **Documentation as Code** | `docs/`, `BACKEND-FLOW.md`, `ProjectStatus.md`, yeh file |
| 112 | **Self-documenting Code Comments** | "why" wale comments (`// Cross-agency lookup: agencyId filter intentionally omitted`) |
| 113 | **Consistent Naming Convention** | camelCase (JS) ↔ snake_case (DB) via `@map` |
| 114 | **Feature-based Folder Structure** | technical layers ke bajaye feature folders |
| 115 | **ES Modules** | `"type": "module"`, import/export |
| 116 | **Async/Await + Error Propagation** | har service async, `next(err)` se bubble up |

---

## 20. Aakhri baat

Yeh project ka poora dimaag sirf **3 jumlon** mein:

> **1.** Article ke 6 steps ek **seerhi** hain — har kaam ki apni seerhi ki height chahiye.
> **2.** Work Order ek **lifafa** hai — asli kaam, QA, aur paisa sab **Items** par hai.
> **3.** Ek article + ek type ka sirf **ek** zinda (non-cancelled) item ho sakta hai — yahi **taala** hai jo double-kaam aur double-paisa rokta hai.

Baaqi 10,000 lines sirf in teen jumlon ko **mazbooti se, mehfooz tareeqe se, aur khoobsurti se** lagoo karti hain.

---

*Banaya gaya: 24 December 2026 — code parh kar, andaze se nahi.*
*Source files: `backend/prisma/schema.prisma`, `backend/src/**`, `frontend/src/**`*
