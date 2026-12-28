# SKU Logo Tracker — Backend Flow (First Principles)

> Yeh file aapke apne backend ko padh kar likhi gayi hai (`backend/src`, `backend/prisma`).
> Maqsad: aapko ek hi jagah par pura naqsha mile — DB se le kar HTTP response tak,
> har cheez kis se kyun judi hui hai.
>
> Padhne ka tareeqa: Part 1 → 3 concept banate hain, Part 4 → 7 code ka naqsha,
> Part 8 → 11 asal flows (end-to-end), Part 12 reference tables.
>
> **Aakhri baar code se milaya gaya: 2026-12-28** (commit `b713e15`).
>
> Is round (22 Dec → 28 Dec) mein **paanch** bari tabdeeliyan aayi hain. Agar aap
> purana version padh chuke hain, sirf yeh padh lein:
>
> 1. **`web_shoot` + `ai_shoot` ab ek hi cheez hain: `web_and_ai_shoot`.**
>    `ShootContentType` enum mein ab sirf ek value hai. Purane naam API par
>    accept to hote hain (alias), par andar canonical value hi save hoti hai
>    (Part 3.4).
> 2. **Naya QA status: `cancelled`.** Yeh sirf ek status nahi — **pura locking
>    system** isi par khada hai: ek article ka ek content type / shoot type kisi
>    bhi waqt sirf **ek** active (yani non-cancelled) item mein ho sakta hai, chahe
>    woh item kisi bhi work order ya kisi bhi agency ka ho (Part 8.3b).
> 3. **Work order ab apne totals khud rakhta hai** — `status`, `totalQuantity`,
>    `totalAmount` nayi columns hain, aur `syncWorkOrderSummary()` har item
>    write ke baad inhein dobara ginta hai (Part 8.3c).
> 4. **`qty` aaya** social items par (shoot par nahi — shoot per-SKU kaam hai,
>    per-piece nahi). Line total = `qty × price`.
> 5. **Eligible-articles ab agency-aware hain.** `?agencyId=` ke saath yeh
>    endpoints sirf wohi SKU dikhate hain jin par **us agency ke enabled** type
>    ka kaam abhi khula hai (Part 8.8). Pehle yeh sirf "step 6 done" wali seedhi
>    list thi.
>
> Do purane masle **jyun ke tyun** hain:
>
> - **`schema.prisma` aur `prisma/migrations/` ab aur door ho gaye hain.** Aakhri
>   migration 2026-12-08 ki hai; ab us ke baad **do tables aur das columns/enum
>   values** sirf schema mein hain. Fresh DB par yeh code chalega hi nahi — yeh
>   abhi bhi project ka sab se bara masla hai (Part 14 ka pehla section).
> - **Login `username` se hota hai, par switch abhi bhi adhoora hai.** Is round
>   mein `users` module theek hua (`username` field, P2002/P2003 mapping,
>   `publicUserSelect`), lekin `authenticate` aur `seed.js` abhi bhi email par
>   khade hain (Part 14).
>
> ✅ Is round mein `npm run lint` **saaf** ho gaya (0 error, 14 warnings — sab
> `seed.js` ke `console`), aur `npx vitest run` par **2 files / 7 tests pass**.
>
> Live database is baar bhi reachable nahi tha, to jo baat sirf DB mein hai woh
> `ProjectStatus.md` ke purane check se li gayi hai — yahan aisi har baat par
> nishan laga hai.

---

## Part 0 — Ek line mein: yeh system karta kya hai?

Ek e-commerce brand ke paas **articles** (SKUs) hain. Har SKU ko bikne se pehle
6 step se guzarna hai (sample aaya → web shoot → AI shoot → sample wapas →
production files → Shopify par live). Us kaam ka kuch hissa bahar ki
**agencies** karti hain. Agency ko kaam dene ke liye ek **work order** banta hai,
jis ke andar **items** hote hain (har item = ek deliverable, apni price aur apna
QA status ke saath). Backend in teen cheezon ka hisaab rakhta hai:

1. **Kaam ki haalat** — kaunsa SKU kahan atka hai (steps + overallStatus)
2. **Paisa** — kis agency ne kaunsa deliverable kis rate par kiya (rate cards)
3. **Quality gate** — har deliverable approved / rejected / pending

---

# PART 1 — FIRST PRINCIPLES: 5 bunyadi sawal

Har backend sirf 5 sawalon ka jawab hai. Baaki sab in 5 ki packaging hai.

| # | Sawal | Aapke project mein jawab |
|---|-------|--------------------------|
| 1 | **Data kahan rehta hai?** | PostgreSQL — 9 tables, Prisma ke zariye |
| 2 | **Baat kaun kar raha hai?** | JWT token mein user ka `id`, `role`, `agencyId` |
| 3 | **Usey kya karne ka haq hai?** | `authorize('admin','editor')` + agency scoping |
| 4 | **Jo bheja woh sahi shakal mein hai?** | Zod schemas — shape check |
| 5 | **Business rule allow karta hai?** | Service layer — step gates, rate cards, QA rules |

**Sabse ahem farq (yeh zehn mein bitha lein):**

```
Validation  = "SHAPE sahi hai?"     → kya yeh UUID hai? price number hai?
                                      (Zod, schema file)
Business    = "MEANING sahi hai?"   → kya is SKU ka Step 1 ho chuka jo
rule                                  web shoot maang rahe ho?
                                      (Service file)
```

Zod yeh nahi jaanta ke SKU-1001 ka sample aaya ya nahi — usey DB dekhna padega,
aur DB dekhna service ka kaam hai. Isi liye do alag layers hain.

---

# PART 2 — LAYERED ARCHITECTURE: har file ka ek hi kaam

Aapka har module (`backend/src/modules/<name>/`) 5 files mein toota hua hai.
Yeh koi rasm nahi — har layer ka ek hi sawal hai:

```
┌──────────────────────────────────────────────────────────────┐
│ routes.js       "Kaunsa URL? Kis ko andar aane do?"          │
│                 → URL + method + authenticate + authorize    │
├──────────────────────────────────────────────────────────────┤
│ schema.js       "Jo aaya hai, uski shakal theek hai?"        │
│                 → Zod. Sirf shape. DB ko haath nahi lagata.  │
├──────────────────────────────────────────────────────────────┤
│ controller.js   "HTTP ko domain mein tarjuma karo"           │
│                 → req se data nikalo, service bulao,         │
│                   status code + JSON wapas do. NO LOGIC.     │
├──────────────────────────────────────────────────────────────┤
│ service.js      "Business rules. Dimaag yahan hai."          │
│                 → gates, pricing, QA, derived status.        │
│                  HTTP ka pata nahi. req/res kabhi nahi dekhta│
├──────────────────────────────────────────────────────────────┤
│ repository.js   "DB se baat"                                 │
│                 → sirf Prisma queries. Koi `if` business ka  │
│                   nahi. Kaunse columns wapas aayenge woh     │
│                   yahan tay hota hai (`select`).             │
└──────────────────────────────────────────────────────────────┘
```

### Yeh batwara kyun? (first principle)

**Har layer ko sirf ek wajah se badalna chahiye.**

- URL badla? → sirf `routes.js` chhuo
- Naya field aaya? → `schema.js` + `repository.js` ka select
- Rule badla ("ab Step 2 bhi chahiye")? → sirf `service.js`
- Column rename hua? → sirf `repository.js`

Agar sab ek file mein hota, to ek chhoti tabdeeli pure module ko hila deti.

### Dependency ki seedhi line (kabhi ulta nahi)

```
routes → controller → service → repository → prisma → PostgreSQL
```

Service kabhi `req`/`res` nahi chhuti. Repository kabhi business `if` nahi likhta.
Yeh pointer ek taraf chalta hai — isi ko **dependency direction** kehte hain.

---

# PART 3 — DATABASE: data kaise arrange hai

## 3.1 — 9 tables, 3 families

```
IDENTITY FAMILY            CATALOG FAMILY           WORK FAMILY
───────────────            ──────────────           ───────────
agencies                   articles                 work_orders
users                      content_types            social_work_order_items
                           agency_shoot_rates       shoot_work_order_items
                           agency_content_rates
```

## 3.2 — Pura relationship map

```
                          ┌───────────┐
                          │ agencies  │  (bahar ki agency, POC ke saath)
                          └─────┬─────┘
            ┌───────────────────┼───────────────────┬──────────────┐
            │ 1:N               │ 1:N               │ 1:N          │ 1:N
      ┌─────▼─────┐      ┌──────▼──────┐   ┌────────▼────────┐  ┌──▼──────────┐
      │   users   │      │ work_orders │   │agency_shoot_    │  │agency_      │
      │           │      │             │   │rates            │  │content_rates│
      │ username  │      │ agencyId    │   │ web_and_ai_     │  │ (per CT     │
      │ agencyId? │      │ articleId   │   │ shoot ka price  │  │  price)     │
      │ (null =   │      │ category    │   │                 │  │             │
      │  internal)│      │ status      │   └─────────────────┘  └──┬──────────┘
      └───────────┘      │ totalQty    │                          │ N:1
                         │ totalAmount │                          │
                         └──────┬──────┘                          │
                                │                                 │
                  ┌─────────────┴─────────────┐          ┌────────▼───────┐
                  │ 1:N                   1:N │          │ content_types  │
      ┌───────────▼────────────┐   ┌──────────▼────────┐ │ key, label,    │
      │ social_work_order_items│   │shoot_work_order_  │ │ allowLiveLink  │
      │                        │   │items              │ └────────┬───────┘
      │ contentTypeId ─────────┼───┼───────────────────────────────┘ N:1
      │ articleId              │   │ articleId         │
      │ agencyId (apna!)       │   │ agencyId (apna!)  │
      │ size,color,price       │   │ shootType         │
      │ qty  ← naya            │   │ (web_and_ai_shoot)│
      │ qaStatus*, postLink    │   │ size,color,price  │
      │ liveAt                 │   │ qaStatus*         │
      └───────────┬────────────┘   └─────────┬─────────┘
                  │ N:1                      │ N:1
                  └────────────┬─────────────┘
                        ┌──────▼──────┐
                        │  articles   │  (SKU + 6 steps + overallStatus)
                        └─────────────┘
```

> `*` `qaStatus` ki ab **chaar** values hain: `pending | approved | rejected |
> cancelled`. `cancelled` is poore system ka naya markazi concept hai — Part
> 3.4(b) aur Part 8.3b.

## 3.3 — Har table ka maqsad (aur uska "first principle")

### `agencies`
Bahar ka vendor. `active` flag hai — **delete nahi hota, deactivate hota hai**.
Kyun? Kyunki purane work orders usey reference karte hain; delete karne se tareekh
mit jaati. Isi liye `agencies.service.js` ka `deleteAgencyService` asal mein
`updateAgency(id, { active: false })` chalata hai.

**Naya column: `dateLimit DateTime?`** — is agency ko kaam poora karne ki aakhri
tareekh (SLA / deadline). Backend isey **sirf carry karta hai, enforce nahi
karta**: har work-order aur item query ab `agency: { select: { ..., dateLimit } }`
karti hai taake UI "late" badge dikha sake, par kisi service mein `dateLimit` par
koi `if` nahi hai. Yani yeh abhi **display-only** hai.

### `users`
`role` (admin/editor/viewer) + **`agencyId` nullable**. Yeh nullable hona pura
permission system define karta hai:

```
agencyId = null  → INTERNAL user   → sab kuch dekh sakta (role ke mutabiq)
agencyId = <id>  → AGENCY user     → sirf apni agency ka data
```

**Identity ka naya shape (2026-12-22 ki tabdeeli):**

```prisma
username     String   @unique      ← ab yahi LOGIN identity hai (lazmi)
email        String?  @unique      ← ab sirf contact info (optional)
passwordHash String
```

Pehle `email` lazmi aur login identity thi. Ab `username` ne woh jagah le li hai
aur `email` optional ho gaya. Wajah seedhi hai: **internal staff ko login ke liye
email dena zaroori nahi** — ek chhota `username` kaafi hai. Email ab ek attribute
hai, identity nahi.

**2026-12-28 par `users` module theek ho gaya.** Ab yeh kaam karta hai:

```js
// users.schema.js — naya username validator
const usernameSchema = z.string().trim()
    .min(2).max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, ., _, -')
    .toLowerCase();                       // ← identity hamesha lowercase

createUserSchema = {
    name, username: usernameSchema.optional(), email, password, role,
    agencyId: z.preprocess(v => (v === '' ? null : v), uuid.nullable().optional()),
}                                          // ← khali dropdown '' ab null ban jaata hai
```

```js
// users.service.js — teen naye asool
normalizeEmail / normalizeUsername  → dono trim + lowercase (DB hit se PEHLE)
agencyId: input.role === 'admin' ? null : (input.agencyId ?? null)
          ↑ ADMIN KABHI AGENCY-SCOPED NAHI HO SAKTA — service zabardasti null kar deti hai
mapPrismaUserError(err):
    P2002 → 409 CONFLICT  'A user with this email or username already exists'
    P2003 → 400 INVALID_AGENCY 'Referenced agency does not exist'
```

`publicUserSelect` mein ab `username: true` bhi hai, aur `findByEmail` khud email
ko lowercase karke dhoondta hai (taake `Ali@x.com` aur `ali@x.com` do alag user
na ban sakein).

> ⚠️ **Phir bhi do sire khule hain** (Part 14):
>
> 1. **Migration ab bhi nahi bani.** `users` table DB mein abhi bhi
>    `email TEXT NOT NULL UNIQUE` par khadi hai aur `username` column **kisi
>    migration mein nahi**. Fresh DB par login SQL level par fail karega.
> 2. **`username` schema mein `.optional()` hai, DB mein `NOT NULL`.** Agar UI
>    `username` na bheje to Zod chup chaap guzar jayega aur Prisma required-field
>    error dega — jo `mapPrismaUserError` handle **nahi** karta (woh sirf P2002/P2003
>    dekhta hai) → 500. Sahi jagah yeh hai ke `username` required hota.
> 3. **`authenticate` middleware `username` select nahi karta** — `req.user` mein
>    ab bhi `{ id, email, name, role, agencyId }` hai (Part 5.2).
> 4. **`prisma/seed.js` ab bhi email par chalta hai** (`user.upsert({ where: { email } })`,
>    `ensureUser({ email, ... })`) — yani seed naye schema ke saath nahi chalega.

### `articles` — system ka dil
Har SKU ki ek row. Khaas baat: **6 steps ka pattern**. Har step ke 2 columns:

```
step1SampleReceived      Boolean    ← kya hua?
step1SampleReceivedAt    DateTime?  ← kab hua?
```

Kyun do? Kyunki `true` bata deta hai ke hua, par **kab** hua yeh audit/SLA ke liye
chahiye. Jab flag `false` hota hai to timestamp `null` kar diya jaata hai — taaki
jhoothi tareekh na rahe.

6 steps:

| # | Flag | Matlab |
|---|------|--------|
| 1 | `step1SampleReceived` | Physical sample office aa gaya |
| 2 | `step2WebShootReceived` | Web shoot ki photos mil gayin |
| 3 | `step3AiShootReceived` | AI shoot ki images mil gayin |
| 4 | `step4SampleReturned` | Sample vendor ko wapas |
| 5 | `step5ProductionReceived` | Final production files aa gayin |
| 6 | `step6LiveOnShopify` | Store par live |

`overallStatus` **store hota hai lekin likha kabhi haath se nahi jaata** — woh
steps se nikala jaata hai (dekho Part 8.2).

### `content_types` — hardcode nahi, data
"Instagram Post", "Reel", "Story", "Shoot" — yeh enum nahi, **table** hain.
Kyun? Kyunki business naya platform add karna chahe to code deploy na karna pade.
Ahem field: `allowLiveLink` — "Shoot" ke liye `false`, kyunki shoot ka koi public
link hota hi nahi; woh approve ho kar hi mukammal hai.

### `agency_shoot_rates` + `agency_content_rates` — RATE CARD
Yeh **junction tables with payload** hain. Sirf "A ka B se rishta hai" nahi
batatin, balki us rishte ki **qeemat** bhi:

```
agency_shoot_rates:    (agencyId, shootType)     → enabled + price
agency_content_rates:  (agencyId, contentTypeId) → enabled + price
```

Dono par `@@unique([agencyId, ...])` hai — ek agency ke ek shoot type ki ek hi
rate ho sakti hai. Isi `@@unique` ki wajah se `upsert` kaam karta hai
(`agencies.repository.js:upsertAgencyPriceList`).

**`enabled` aur `price` do alag cheez kyun?**
- `enabled: false` → "yeh agency yeh kaam karti hi nahi"
- `enabled: true, price: null` → "karti hai par rate tay nahi"

> 🔴 **Yeh dono tables kisi migration mein nahi hain.** Schema mein 2026-12-18 ko
> add hui thin, par `prisma/migrations/` 2026-12-08 par ruki hui hai. Fresh DB par
> `agency_shoot_rates` / `agency_content_rates` exist hi nahi karengi → agencies,
> work orders aur pricing sab fail. Part 14 ka pehla section dekhein.

### `work_orders` — kaam ka lifafa (envelope)
```
workOrderCode  WO-A3F9K2  ← insaan ke padhne wala ID (hamesha UPPERCASE)
category       social_media | web_shoot
articleId      ← "primary" article
agencyId       ← default agency
qaStatus       pending | approved | rejected | cancelled   ← lifafe ki apni QA
─────────────── naye DERIVED columns (2026-12-28) ───────────────
status         not_started | pending | delayed | done   ← items se nikla
totalQuantity  Int    @default(0)    ← sab active social items ke qty ka jor
totalAmount    Float  @default(0)    ← Σ (qty × price)
```

**Yeh teen columns derived hain, input nahi.** Client inhein kabhi nahi bhejta;
`syncWorkOrderSummary()` (repository) har item write ke baad inhein dobara
ginta hai — bilkul waise hi jaise `article.overallStatus` steps se nikalta hai.
Pura hisaab Part 8.3c mein hai.

**Yeh store kyun kiya, har baar gin kyun nahi liya?** Kyunki WO list page par
har row ka total chahiye. Har request par saare items load kar ke jorna N+1
bana deta; ab list query seedhi column padh leti hai. Qeemat yeh hai ke **har
write par sync karna lazmi hai** — ek bhi jagah bhool gaye to total jhoot bolne
lagega.

⚠️ **`qaStatus` ka purana nukta ab bhi qaim hai**: work order ka apna `qaStatus`
field **items aane ke baad update nahi hota**. Asal QA **per-item** hoti hai.
Naya `status` column woh khala bharta hai — par `qaStatus` aur `status` do alag
cheezein hain, aur dono ek saath schema mein maujood hain. Padhte waqt confuse
mat hona:

```
qaStatus  → "lifafe par insaan ne kya thappa lagaya"     (manual, PATCH se)
status    → "andar ke items asal mein kis haal mein hain" (derived, khud-ba-khud)
```

### `social_work_order_items` / `shoot_work_order_items` — asal kaam
Yahi woh jagah hai jahan paisa aur QA rehta hai.

```
@@unique([workOrderId, articleId, contentTypeId])   ← social
@@unique([workOrderId, articleId, shootType])       ← shoot
```

Matlab: ek work order mein ek article ka ek Instagram Post do baar nahi aa sakta.
Yeh **database-level** guarantee hai — code bhool bhi jaye to DB rok dega
(Prisma `P2002` error → controller 409 CONFLICT bana deta hai).

> 🔑 **Ahem: yeh `@@unique` `workOrderId` se SHURU hoti hai.** Yani DB sirf *ek hi
> work order ke andar* duplicate rokti hai. Naya business rule is se kahin zyada
> sakht hai — "ek article ka ek content type **poore system mein** sirf ek active
> item mein" — aur woh rule **DB enforce nahi karti, application karti hai**
> (Part 8.3b). Yeh farq yaad rakhein: yahan DB aakhri defence **nahi** hai.

**Naya field `qty Int @default(1)` — sirf social items par.**

```
social item:  qty × price  = line total      (3 reels = 3 × 1800)
shoot item:   price        = line total      (qty hai hi nahi)
```

Shoot par `qty` kyun nahi? Kyunki shoot **per-SKU** kaam hai, per-piece nahi —
ek article ka web+AI shoot ek hi dafa hota hai. Isi liye `syncWorkOrderSummary`
mein shoot ke liye `totalQuantity` hamesha `0` rehta hai aur `calculateLineTotal`
ka `isShoot: true` branch `qty` ko nazarandaz kar deta hai.

**Item ke paas apna `agencyId` kyun hai jab work order ke paas pehle se hai?**
Kyunki ek work order ke andar alag-alag items alag agency ko di ja sakti hain.
Item ka `agencyId` default work order se aata hai, par baad mein badal sakta hai
(`social-items.service.js` ka comment isi ko explain karta hai).

## 3.4 — Enums: do bari tabdeeliyan (2026-12-28)

### (a) `ShootContentType` — do value se ek value

```prisma
enum ShootContentType {
  web_and_ai_shoot      // ← bas yahi. web_shoot aur ai_shoot KHATAM.
}
```

**Wajah (business):** practice mein koi agency sirf web shoot ya sirf AI shoot
nahi karti — dono ek hi shoot session se nikalte hain. Do alag rate, do alag QA
aur do alag item rakhna kaagzi kaam tha, asal kaam nahi.

**Purane naam kaise handle hue?** Do jagah alias lagaya gaya taake purana
frontend/payload toote nahi:

```js
// agencies.schema.js — Zod ke andar, parse se PEHLE
const shootTypeSchema = z.preprocess(
    (val) => (val === 'web_shoot' || val === 'ai_shoot' ? 'web_and_ai_shoot' : val),
    z.enum(['web_and_ai_shoot']),
);

// agencies.service.js — rate card normalize karte waqt
const SHOOT_TYPE_ALIAS_MAP = {
    web_shoot: 'web_and_ai_shoot',
    ai_shoot:  'web_and_ai_shoot',
    web_and_ai_shoot: 'web_and_ai_shoot',
};
```

Yani **purani do rates ek mein merge ho jaati hain.** Merge ka asool
(`normalizeShootRates`) yeh hai: *"koi bhi enabled tha to natija enabled, aur
enabled wali ki price jeetegi"* —

```js
map.set(canonicalType, {
    enabled: prev?.enabled || enabled,                       // OR
    price:   enabled ? price : (prev?.enabled ? prev.price : null),
});
```

> ⚠️ `work-orders.schema.js` aur `shoot-items.schema.js` ke enums mein yeh alias
> **nahi** hai — wahan sirf `z.enum(['web_and_ai_shoot'])` hai. Yani purana
> `shootType: 'web_shoot'` **rate card par to chal jayega, par item banate waqt
> 400 dega.** Alias sirf agencies module mein hai.

Isi tabdeeli ka ek seedha asar article steps par hai — ek approve se **do** step
tick hote hain (Part 8.6).

### (b) `QaStatus` / `SocialQaStatus` — naya `cancelled`

```prisma
enum QaStatus       { pending  approved  rejected  cancelled }   // work order
enum SocialQaStatus { pending  approved  rejected  cancelled }   // dono item tables
```

`cancelled` baqi teen jaisa ek aur status **nahi** hai — yeh "yeh item ab ginti
mein hi nahi" ka matlab rakhta hai, aur teen jagah iska khaas asar hota hai:

| Jahan | `cancelled` ka asar |
|-------|---------------------|
| **Locking** (Part 8.3b) | Sirf non-cancelled item lock lagata hai. Cancel karne se woh content type dobara khul jaata hai. |
| **Totals** (Part 8.3c) | `activeItems = items.filter(it => it.qaStatus !== 'cancelled')` — cancelled na qty mein ginta, na amount mein. |
| **Agency switch** (Part 8.4) | `if (item.qaStatus === 'cancelled') continue;` — cancelled items ki re-pricing hoti hi nahi. |

**Row delete kyun nahi kar dete?** Kyunki delete se tareekh mit jaati — kis ne,
kab, kis agency ko diya tha, aur phir cancel kyun hua. `cancelled` **soft-delete
with history** hai. Isi liye `getLatestItemByType()` (repository) cancelled rows
ko bhi history mein rakhti hai aur sirf **latest** row ka status dekh kar faisla
karti hai ke type lock hai ya khula.

## 3.5 — `onDelete` policies: kya hoga jab kuch mitaya jaye

Yeh sochne ka tareeqa: **"is cheez ke bina bachche record ka koi matlab hai?"**

| Rishta | Policy | Wajah |
|--------|--------|-------|
| `WorkOrder → Article` | `Cascade` | Article nahi to work order bemaani |
| `Item → WorkOrder` | `Cascade` | Lifafa gaya to andar ka parcha bhi |
| `Item → Article` | `Cascade` | Same |
| `WorkOrder → Agency` | `Restrict` | Agency delete **mat hone do** agar kaam pada hai |
| `Item → ContentType` | `Restrict` | Content type delete mat hone do agar istemaal mein hai |
| `WorkOrder → User (createdBy)` | `SetNull` | User chala gaya, record rahega — bas "kis ne banaya" khali |
| `Rates → Agency` | `Cascade` | Agency gayi to uska rate card bemaani |

**Yeh teen alfaaz:**
- `Cascade` = "mere bagair tera wujood nahi, tu bhi ja"
- `Restrict` = "pehle mujhe istemaal karna band karo, phir delete karna"
- `SetNull` = "tu ja, main rahunga, bas teri jagah khali ho jayegi"

---

# PART 4 — REQUEST KA SAFAR: shuru se aakhir tak

Yeh sab se zaroori diagram hai. Har API call isi raaste se guzarti hai.

```
 BROWSER
    │  fetch('/api/v1/work-orders', { Authorization: 'Bearer eyJ...' })
    ▼
┌─────────────────────────────────────────────────────────────┐
│ 1. pino-http          → request log shuru (app.js)          │
│ 2. helmet             → security headers lagao              │
│ 3. cors               → yeh origin allowed hai? (env se)    │
│ 4. express.json()     → body ko JS object banao (max 100kb) │
└──────────────────────────┬──────────────────────────────────┘
                           ▼
                    app.use('/api/v1', routes)
                           │
                  src/routes/index.js  ← traffic ka chauraha
                           │   /health /auth /users /articles
                           │   /agencies /content-types
                           │   /work-orders /social-media-tracker
                           ▼
                  <module>.routes.js
                           │
            ┌──────────────┴──────────────┐
            ▼                             ▼
     authenticate                   authorize(...roles)
     ─────────────                   ────────────────────
     • Bearer header hai?            • req.user maujood?
     • jwt.verify(token)             • role allowed list mein?
     • DB se user laao               • nahi → 403 FORBIDDEN
     • active hai?
     • req.user = {id,email,
       name,role,agencyId}
     • nahi → 401
            │                             │
            └──────────────┬──────────────┘
                           ▼
                      controller
                      ──────────
                   schema.parse(req.body)     ← Zod. Shape check.
                   schema.parse(req.params)      Fail → ZodError
                   schema.parse(req.query)
                           │
                           ▼
                   service(input, req.user)   ← HTTP yahan khatam
                   ───────────────────────       ab sirf domain
                   • agency scope check
                   • step gates
                   • rate card se price
                   • QA fields banao
                   • derived status
                           │
                           ▼
                      repository
                      ──────────
                   prisma.model.findMany({ where, select })
                           │
                           ▼
                   ┌───────────────┐
                   │  PostgreSQL   │
                   └───────┬───────┘
                           │ rows
                           ▼
                   wapsi: repo → service → controller
                           │
                           ▼
                   res.status(200).json({ workOrders })
                           │
                           ▼
                   pino-http → "GET /api/v1/work-orders 200 34ms"
                           │
                           ▼
                        BROWSER
```

### Agar beech mein error ho gaya?

```
koi bhi layer  →  throw err  →  controller ka catch
                                      │
                      ┌───────────────┼───────────────┐
                      ▼               ▼               ▼
                 ZodError        err.statusCode    kuch aur
                 → 400           hai → wahi        → next(err)
                 VALIDATION      status + code          │
                                                       ▼
                                              errorHandler.js
                                              • entity.parse.failed → 400
                                              • entity.too.large    → 413
                                              • ZodError            → 400
                                              • warna statusCode||500
                                              • 500 ho to log karo aur
                                                asli message CHUPA do
```

**500 par message kyun chhupate hain?** Kyunki stack trace / SQL error client ko
dikhana security leak hai. User ko `"Something went wrong"` milta hai, aur asal
tafseel server log mein jaati hai.

---

# PART 5 — AUTH: token se req.user tak

## 5.1 — Login (sirf yahi route khula hai)

```
POST /api/v1/auth/login   { username, password }      ← 2026-12-22: email NAHI
   │
   ├─ validate({ body: loginSchema })      ← yeh wahid route hai jo
   │  username trim + toLowerCase            `middlewares/validate.js`
   │  password min 1                         use karta hai
   │  → req.validated.body
   │
   ├─ auth.controller.login
   │
   ├─ auth.service.login
   │   ├─ username.trim().toLowerCase()     ← Zod ke baad DOBARA normalize
   │   │                                      (defensive — service akele bhi
   │   │                                       bulaya jaye to shape ek rahe)
   │   ├─ repo.findUserByUsername(username) ← passwordHash bhi select
   │   ├─ !user          → 401 INVALID_CREDENTIALS
   │   ├─ bcrypt.compare(password, hash)
   │   │   └─ galat      → 401 INVALID_CREDENTIALS  ← wahi message!
   │   ├─ !user.active   → 403 ACCOUNT_INACTIVE
   │   └─ jwt.sign({ sub, role, agencyId }, secret, { expiresIn: '12h' })
   │
   └─ 200 { accessToken, user: {id,username,email,name,role,agencyId} }
```

**`toLowerCase()` kyun?** Taaki `Ahmad`, `ahmad` aur `AHMAD` ek hi account hon.
Username case-insensitive hona chahiye warna user ko yaad rakhna padta ke usne
sign-up kis case mein kiya tha. Normalize **do jagah** hota hai — Zod schema mein
(`.toLowerCase()`) aur service ke pehle line par. Zod shape ki guarantee hai,
service ki apni; service kisi aur raaste se bhi bulayi ja sakti hai (jaise seed),
isliye woh apni guarantee khud rakhti hai.

**"Invalid username or password" dono cases mein ek jaisa kyun?** Agar alag hota
("username nahi mila" vs "password galat") to hamlawar usernames enumerate kar
sakta. Yeh deliberate hai.

> ⚠️ Ek nukta: `!user.active` ka check **bcrypt.compare ke baad** hai. Yani
> inactive user ko bhi pehle password verify karna padta hai. Security ke lihaz
> se yeh theek hai (inactive account ka pata password jaane bagair nahi chalta),
> par order ka matlab samajh lein: galat password = 401, sahi password magar
> band account = 403.

**Password kabhi plain store nahi hota** — `bcrypt.hash(password, 10)`.
bcrypt one-way hai: hash se password wapas nahi nikal sakta, sirf compare kar
sakte hain. `10` = cost factor (2^10 rounds), jaan bujh kar slow — brute force
mehnga ho jaye.

## 5.2 — Har agle request par

```
Authorization: Bearer eyJhbGciOi...
        │
        ▼
authenticate (middlewares/authenticate.js)
        │
        ├─ header "Bearer " se shuru hota hai?  nahi → 401 UNAUTHORIZED
        ├─ token khali to nahi?                  khali → 401
        ├─ jwt.verify(token, secret)
        │     └─ expired/tampered → 401 INVALID_TOKEN
        ├─ prisma.user.findUnique({ id: payload.sub })   ← DB HIT
        ├─ user nahi ya !active                  → 401 UNAUTHORIZED
        └─ req.user = { id, email, name, role, agencyId }
                            ↑ dhyan: `username` yahan NAHI hai. Login ke baad
                              baqi pura system ab bhi `email` hi carry karta hai
                              (authenticate ka select update nahi hua).
```

**Token mein kya hai aur kya nahi:** payload sirf `{ sub, role, agencyId }` hai —
na username, na email. Identity ka asal source DB hai, token sirf *kis row ko
dekhna hai* batata hai. Isi liye username badalne se purane token nahi tootte.

**Har request par DB kyun check karte hain jab token mein pehle se role hai?**
Kyunki token 12 ghante chalta hai. Agar beech mein admin ne kisi ko deactivate
kiya, ya role badla, to purana token phir bhi valid signature rakhta hai.
DB check se woh foran band ho jaata hai. Qeemat: har request par ek extra query
(trade-off: security > speed, yahan sahi faisla hai).

## 5.3 — Authorization: do parton mein

```
PARAT 1 — ROLE (middlewares/authorize.js)
──────────────────────────────────────────
router.get('/',       authorize('admin','editor','viewer'), list)    ← sab padh sakte
router.post('/',      authorize('admin','editor'),          create)  ← viewer nahi
router.delete('/:id', authorize('admin'),                   remove)  ← sirf admin

PARAT 2 — AGENCY SCOPE (service ke andar)
──────────────────────────────────────────
isAgencyScopedUser(actor) = actor.role !== 'admin' && Boolean(actor.agencyId)

List par  → where.agencyId = actor.agencyId   ← kuch aur dikhega hi nahi
Detail par→ assertAgencyAccess → 403 FORBIDDEN agar doosri agency ka
```

**Do parat kyun?** Role batata hai *kya kar sakte ho*, agencyId batata hai *kis
data par*. Ek agency ka editor edit to kar sakta hai, par sirf apne kaam ko.

Yeh scoping `work-orders.service.js`, `social-items.service.js`,
`shoot-items.service.js`, aur `social-media-tracker.service.js` — chaaron mein
alag-alag likhi gayi hai (duplicate logic, par kaam ek hi).

> 🔴 **Jahan yeh scoping NAHI hai: `articles`.** `articles.service.getAllArticles(filters)`
> `actor` leta hi nahi, aur `articles.routes.js` `viewer` ko bhi list/detail dono
> par allow karta hai. Matlab Agency A ka viewer `GET /api/v1/articles` se
> **har SKU** padh sakta hai, aur `GET /articles/:id` se kisi bhi article ki
> tafseel. Parat 1 (role) lagi hui hai, Parat 2 (agency scope) nahi. Agar agency
> users asal mein bahar ke vendor hain to yeh data leak hai, bug nahi. Tafseel aur
> fix ka tareeqa: `ProjectStatus.md` §4.3.

---

# PART 6 — VALIDATION: do tareeqe jo aapke code mein mojood hain

⚠️ Aapke codebase mein **do patterns chal rahe hain**. Yeh jaanna zaroori hai
kyunki confuse karte hain:

### Pattern A — `validate` middleware (sirf auth istemaal karta hai)
```js
// auth.routes.js
router.post('/login', validate({ body: loginSchema }), controller.login);
// → controller mein: req.validated.body
```
Fayda: route padh kar hi pata chal jaata hai kya expect ho raha hai.

### Pattern B — controller ke andar parse (baaki saare modules)
```js
// do shakalein:
const parsed = schema.safeParse(req.body);     // articles, users — manual check
if (!parsed.success) return res.status(400)...

const input = schema.parse(req.body);          // agencies, work-orders,
                                               // content-types, items — throw
```
`.parse()` fail hone par `ZodError` phenkta hai → controller ka `handleError`
usey 400 bana deta hai.

> **Note aapke liye:** `validate.js` middleware likha to hai par 1 route par
> istemaal ho raha hai. Future cleanup ke liye yeh ek acha candidate hai —
> sab routes ko Pattern A par le aana.

## 6.1 — Zod ki 4 power moves jo aapke code mein hain

```js
// 1. TRANSFORM — validate ke saath saath normalize bhi
skuCode: z.string().trim().min(2).max(64)
         .transform(v => v.toUpperCase())          // "sku-1" → "SKU-1"

key: z.string().trim().min(1).max(50)
     .transform(v => v.toLowerCase()
        .replace(/[^a-z0-9_]+/g,'_')                // "Insta Post!" →
        .replace(/^_+|_+$/g,''))                    // "insta_post"
     .refine(v => v.length > 0, 'key must contain alphanumeric')

// 2. COERCE — HTTP par sab string hota hai, number chahiye
sortOrder: z.coerce.number().int().min(0)           // "5" → 5
PORT:      z.coerce.number().int().positive()       // env.js mein

// 3. PREPROCESS — parse se PEHLE saaf karo
const optionalPriceSchema = z.preprocess(
  v => (v === '' ? null : v),                       // khali input → null
  z.coerce.number().finite().min(0).nullable().optional()
);

// 4. REFINE — object-level (cross-field) rule
.refine(d => Object.keys(d).length > 0,
        { message: 'At least one field must be provided for update' })

.refine(d => d.qaStatus !== 'rejected' || Boolean(d.qaNote?.trim()),
        { message: 'qaNote is required when rejecting', path: ['qaNote'] })
```

Woh aakhri wala khaas hai — **"reject kar rahe ho to wajah likho"**. Yeh ek
cross-field rule hai: akele `qaStatus` ya akele `qaNote` dekh kar faisla nahi
ho sakta, dono ka rishta dekhna padta hai. Isi liye `.refine` object par lagta
hai, field par nahi.

## 6.2 — Environment validation (sabse pehla validation)

`config/env.js` server start hote hi `process.env` ko Zod se check karta hai:

```js
JWT_SECRET: z.string().min(32, 'must be at least 32 characters')
```

Fail → `throw new Error(...)` → **server start hi nahi hota.**

**Yeh fail-fast ka asool hai:** galat config ke saath chalne se behtar hai bilkul
na chale. Warna 3 ghante baad production mein pata chalta ke JWT_SECRET khali tha.

---

# PART 7 — REPOSITORY: data kaise mangwaya jaata hai

## 7.1 — `select` banaam `include`

```js
// select → "sirf yeh columns do" (aapke articles/agencies/content-types mein)
select: { id: true, skuCode: true, name: true }

// include → "poori row do + yeh relation bhi" (aapke work-orders/items mein)
include: { article: {...}, agency: {...}, socialItems: {...} }
```

Dono ka maqsad ek hi hai: **jitna chahiye utna hi laao.** `SELECT *` kabhi nahi.
Khas kar `passwordHash` — woh sirf `auth.repository.findUserByUsername` mein
select hota hai, kahin aur nahi. Baqi har jagah `publicUserSelect` jaisa safe
shape. (`auth.repository.js` mein ek `findUserById` bhi hai jo `passwordHash`
select **nahi** karta — aur usey filhaal koi bulata nahi; woh `GET /auth/me` ke
liye likha gaya tha jo abhi tak exist nahi karta, dekho Part 14. Isey
`users.repository.findUserById` se confuse na karein — woh alag file ka alag
function hai aur `users.service` usey istemaal karta hai.)

## 7.2 — Shared select objects (DRY)

```js
// articles.repository.js
export const articleSelect = { ... }      // har article query yahi use karti hai

// users.repository.js
const publicUserSelect = { id, email, name, role, active, agencyId, createdAt }
// ↑ passwordHash GAYAB hai — yahi iska maqsad hai
//   (par `username` bhi gayab hai — yeh bhool hai, Part 14 dekhein)

// work-orders.repository.js
const workOrderInclude = { article, agency, createdBy, qaApprovedBy,
                           socialItems, shootItems }
```

Faida: har API se ek hi shape nikalta hai → frontend ko surprise nahi milta.

## 7.3 — N+1 problem aur uska hal

```js
// GALAT (N+1): 1 + N queries
const orders = await prisma.workOrder.findMany();
for (const o of orders) {
  o.article = await prisma.article.findUnique({ where: { id: o.articleId } });
}

// SAHI (aapka code): 1 query, Prisma khud join karta hai
prisma.workOrder.findMany({ include: workOrderInclude })
```

Aapka `social-media-tracker.repository.js` isi ki acchi misaal hai: **ek hi query**
items + article + contentType + workOrder + agency sab le aati hai, phir service
memory mein grouping karti hai. 100 rows ke liye 1 query, 401 nahi.

## 7.4 — Transactions: "sab ya kuch nahi"

Aapke code mein 3 jagah `prisma.$transaction` hai:

```js
// 1. agencies.repository.createAgency — agency + uska pura rate card
$transaction(async tx => {
  const created = await tx.agency.create({ data });
  await upsertAgencyPriceList(tx, created.id, shootRates, contentRates);
  return tx.agency.findUnique({ where: { id: created.id }, select: agencySelect });
})

// 2. agencies.repository.updateAgency — same, update ke liye

// 3. work-orders.service.updateWorkOrderById — agency switch
$transaction(async tx => {
  await tx.workOrder.update(...)              // work order ki agency badlo
  for (item of socialItems) tx.socialWorkOrderItem.update(...)  // har item
  for (item of shootItems)  tx.shootWorkOrderItem.update(...)   // ki price
  return tx.workOrder.findUnique(...)         // naya mukammal object
})
```

**Kyun zaroori?** Agency switch ke beech mein agar error aaye, to work order nayi
agency par ho jaye par items purani price par — paisa galat. Transaction ka
matlab: **ya to sab hua, ya kuch nahi hua.** Beech ki haalat mumkin hi nahi.

Note: `tx` pass karna zaroori hai. Agar andar `prisma.` likh dein to woh
transaction se bahar chala jayega.

## 7.5 — Filters: `where` kaise banta hai

Filter banana hamesha **service** ka kaam hai, repository ka nahi:

```js
// articles.service.js — buildWhereClause
if (filters.overallStatus) where.overallStatus = filters.overallStatus;
if (filters.vendor)        where.vendor = { contains: v, mode: 'insensitive' };
if (filters.q)             where.OR = [
                             { skuCode: { contains: q, mode:'insensitive' } },
                             { name:    { contains: q, mode:'insensitive' } },
                             { vendor:  { contains: q, mode:'insensitive' } },
                           ];
```

`mode: 'insensitive'` = PostgreSQL `ILIKE`. `OR` array = "kisi ek mein mil jaye".
Koi filter na ho to `where = {}` — sab kuch.

**SQL injection?** Hoti hi nahi. Prisma parameterized queries banata hai, aap
string jodte hi nahi. (Sirf `$queryRaw` khatarnak hota — aur woh aapke code mein
sirf `SELECT 1` ke liye hai, health check mein.)

---

# PART 8 — ASAL FLOWS: step by step

## 8.1 — Flow: Article banana

```
POST /api/v1/articles    { skuCode: "sku-9001", name: "Hoodie" }
Authorization: Bearer <editor ka token>

1. authenticate  → req.user = { id:'u1', role:'editor', agencyId:null }
2. authorize('admin','editor')  → editor allowed ✓
3. createArticleSchema.safeParse(req.body)
      skuCode "sku-9001" → transform → "SKU-9001"
4. service.createNewArticle(data, 'u1')
      ├─ findArticleBySkuCode("SKU-9001")  → maujood? → 409 CONFLICT
      ├─ initialSteps = { step1..step6: false }
      ├─ deriveOverallStatus(initialSteps) → 'not_started'
      └─ createArticle({ skuCode, name, vendor, ...steps,
                         overallStatus, createdById:'u1', updatedById:'u1' })
5. repo → prisma.article.create({ data, select: articleSelect })
6. 201 { article: { id, skuCode:'SKU-9001', overallStatus:'not_started', ... } }
```

## 8.2 — Flow: Step tick karna (sabse ahem logic)

Yeh `articles.service.updateArticleById` hai. Dhyan se padhein:

```
PATCH /api/v1/articles/:id   { step2WebShootReceived: true }

1. findArticleById(id)  → nahi mila → 404 NOT_FOUND

2. MERGE: naya + purana milao
   for (const { flag, timestamp } of STEP_FIELDS) {
     mergedSteps[flag] = input[flag] !== undefined ? input[flag] : existing[flag];

     // sirf us flag ko likho jo WAQAI badla hai
     if (input[flag] !== undefined && input[flag] !== existing[flag]) {
       data[flag]      = input[flag];
       data[timestamp] = input[flag] ? now : null;   // ← timestamp ka raaz
     }
   }

3. BUSINESS GATE:
   isGoingLive = input.step6LiveOnShopify === true
                 && existing.step6LiveOnShopify !== true
   if (isGoingLive && (!merged.step2 || !merged.step3))
       → 400 "Live on Shopify requires Web Shoot and AI Shoot received first"

4. DERIVE:
   data.overallStatus = deriveOverallStatus(mergedSteps)

   deriveOverallStatus:
     completed = kitne flags true hain
     0  → 'not_started'
     6  → 'done'
     else → 'pending'
     ('delayed' enum mein hai par koi code isey set nahi karta — future ke liye)

5. updateArticle(id, data)   → updatedAt khud-ba-khud (@updatedAt)
6. 200 { article }
```

### Teen asool jo is ek function mein hain

**(a) Derived state kabhi client se nahi aati.**
`overallStatus` update schema mein hai hi nahi — client bhej hi nahi sakta.
Woh hamesha steps se nikalti hai. **Ek sach, ek jagah.** Warna do rows mein
steps kuch aur, status kuch aur — aur koi nahi bata sakta kaunsa theek hai.

**(b) Merge kiye bagair derive karna galat hoga.**
Agar sirf `input` dekh kar status nikalte, to `{ step2: true }` bhejne par baqi
5 steps "false" samajh liye jaate. Isi liye pehle `mergedSteps` banta hai.

**(c) Timestamp flag ke saath bandha hai.**
Flag `true` → `now`. Flag `false` → `null`. Isi liye "aaj mark kiya, kal untick
kiya" karne par purani tareekh nahi reh jaati.

## 8.3 — Flow: Work order banana (sab se bhari)

```
POST /api/v1/work-orders
{
  category: 'web_shoot',
  articleId: 'a1',
  agencyId:  'ag1',
  strictRates: true,
  shootItems: [ { shootType:'web_and_ai_shoot', size:'M', color:'Blue' } ]
}

1. authenticate + authorize('admin','editor')
2. createWorkOrderSchema.parse(req.body)

3. service.createNewWorkOrder(input, actor):

   ┌─ STEP A: CODE banao ──────────────────────────────────────┐
   │ resolveUniqueWorkOrderCode(input.workOrderCode)           │
   │   • diya hua hai → wahi use karo                          │
   │   • nahi → generate:                                      │
   │       crypto.randomBytes(4) → hex → BigInt → base36       │
   │       → uppercase → 6 chars → "WO-A3F9K2"                 │
   │   • 5 baar koshish, har baar DB mein check                │
   │   • phir bhi clash → throw                                │
   │ (DB par @unique bhi hai — aakhri defence → P2002 → 409)    │
   └───────────────────────────────────────────────────────────┘

   ┌─ STEP B: ARTICLE + ELIGIBILITY GATE ──────────────────────┐
   │ article = findArticleSummaryById(articleId)               │
   │   nahi mila → 404                                         │
   │                                                           │
   │ assertEligibility(category, article):                     │
   │   category 'social_media' → step6LiveOnShopify zaroori    │
   │                             warna 400 STEP_6_REQUIRED     │
   │   category 'web_shoot'    → step1SampleReceived zaroori   │
   │                             warna 400 STEP_1_REQUIRED     │
   └───────────────────────────────────────────────────────────┘

   ┌─ STEP C: AGENCY resolve ──────────────────────────────────┐
   │ agency-scoped user hai → zabardasti actor.agencyId        │
   │ warna → input.agencyId                                    │
   │ koi nahi → 400 VALIDATION_ERROR 'agencyId is required'    │
   │ agency = findAgencyWithRatesById(id)  ← RATES KE SAATH    │
   │   nahi mila → 404                                         │
   └───────────────────────────────────────────────────────────┘

   ┌─ STEP D: PRICING (asal kaam) ─────────────────────────────┐
   │ { shootRateMap, contentRateMap } = buildAgencyRateMaps()  │
   │   shootRateMap:   Map<'web_and_ai_shoot', rate>           │
   │   contentRateMap: Map<contentTypeId, rate>                │
   │   ↑ Map isliye: har item par array dhoondhna O(n),        │
   │     Map se O(1). 20 items × 30 rates = farq padta hai.    │
   │                                                           │
   │ har item par resolveItemPrice({ rate, overridePrice,      │
   │                                 label, strict }):         │
   │                                                           │
   │   rate.enabled && rate.price != null                      │
   │        → RATE CARD JEETA. Number(rate.price) wapas.       │
   │                                                           │
   │   warna agar strict === true                              │
   │        → 400 RATE_DISABLED                                │
   │           "X is not enabled on this agency's rate card"   │
   │                                                           │
   │   warna overridePrice khali/null                          │
   │        → null  (price abhi tay nahi)                      │
   │                                                           │
   │   warna Number(overridePrice), check finite && >= 0       │
   │        → wahi, warna 400 VALIDATION_ERROR                 │
   └───────────────────────────────────────────────────────────┘

   ┌─ STEP E: QA audit fields ─────────────────────────────────┐
   │ qaStatus = input.qaStatus ?? 'pending'                    │
   │ approved → { qaApprovedAt: new Date(), qaApprovedById }   │
   │ warna    → { qaApprovedAt: null }                         │
   │            ⚠️ ab qaApprovedById null NAHI hota — purana   │
   │               approver ka naam reh jaata hai (audit trail)│
   └───────────────────────────────────────────────────────────┘

   ┌─ STEP F: DUPLICATE CHECK (request ke andar) ──────────────┐
   │ assertNoDuplicatePairs(socialCreate, articleId:contentTypeId)│
   │ assertNoDuplicatePairs(shootCreate,  articleId:shootType)  │
   │   ek hi payload mein wahi jora do baar → 409 ITEM_LOCKED   │
   │   ↑ DB tak jaane se pehle, memory mein Set se pakda jaata  │
   └───────────────────────────────────────────────────────────┘

4. prisma.$transaction(async (tx) => {
      // F ke baad: DOOSRE work orders ke khilaf LOCK CHECK
      har social item → findActiveSocialItemLock(articleId, contentTypeId, tx)
      har shoot  item → findActiveShootItemLock(articleId, shootType, tx)
          mila → 409 ITEM_LOCKED
                 "... already assigned in an active work order (pending)"

      created = tx.workOrder.create({ data: { ...wo,
                    socialItems: { create: [...] },     ← NESTED WRITE
                    shootItems:  { create: [...] } },
                  include: workOrderInclude })

      return syncWorkOrderSummary(created.id, tx)   ← totals + status bhar do
   })

   ↑ Pehle yeh seedha `createWorkOrder(...)` tha. Ab **explicit $transaction**
     hai, kyunki ab teen kaam ek saath atomic hone chahiye:
     lock check → create → summary sync.

5. catch (P2002):
      target mein 'content_type' ya 'shoot_type' → 409 ITEM_LOCKED
      warna                                     → 409 CONFLICT
                                                   "code already exists"

6. 201 { workOrder: <pura object + totals + items> }
```

> 📝 `resolveUniqueWorkOrderCode` ab code ko **uppercase** bhi karta hai
> (`.trim().toUpperCase()`), aur 5 koshish ke baad `throw new Error(...)` ki
> jagah seedha **409 CONFLICT** phenkta hai. Isi liye `findWorkOrderByCode` ab
> `findUnique` ke bajaye `findFirst` istemaal karti hai — kyunki woh normalized
> (uppercase) value par dhoondti hai, raw unique key par nahi.

### `strictRates` ka matlab (business decision, code decision nahi)

```
strictRates: true   → "sirf rate card ki price chalegi. Agar enabled nahi,
                       to kaam hi mat banao." — paisa control
strictRates: false  → "rate card nahi to manual price le lo, woh bhi nahi
                       to null chhod do" — lachak
```

Frontend `workOrders.api.js` mein `switchAgency` default `strictRates: true`
bhejta hai — yani agency badalte waqt sakhti.

## 8.3b — ITEM LOCKING: naya markazi asool (2026-12-28)

Yeh is round ki **sab se ahem** tabdeeli hai. Agar aap sirf ek naya concept
samajhna chahte hain, yeh wahi hai.

### Asool ek line mein

> **Ek article ka ek content type (ya shoot type) poore system mein sirf EK
> active item mein ho sakta hai** — chahe woh item kisi bhi work order ka ho,
> kisi bhi agency ka ho.

"Active" ka matlab: `qaStatus !== 'cancelled'`. Yani `pending`, `approved` aur
`rejected` — teenon lock lagate hain. Sirf `cancelled` lock khol deta hai.

### Kyun? (first principle)

Lock se pehle yeh mumkin tha:

```
Article SKU-001 ka "Instagram Reel":
   WO-AAA → Agency Alpha ko diya   (pending)
   WO-BBB → Agency Beta  ko diya   (pending)     ← dono valid the!
```

Natija: **ek hi kaam ke do invoice**, do QA, aur yeh sawal ke asal reel kis ne
banayi. DB ki `@@unique([workOrderId, articleId, contentTypeId])` yeh nahi rok
sakti thi — kyunki woh `workOrderId` se shuru hoti hai, aur yahan work order do
alag hain. Isi liye yeh rule **application layer** mein lagana pada.

### Kahan-kahan laga hai (5 jagah)

```
work-orders.repository.js
   findActiveSocialItemLock(articleId, contentTypeId, tx)
   findActiveShootItemLock (articleId, shootType,     tx)
        ↑ dono: where { articleId, <type>, qaStatus: { not: 'cancelled' } }

social-items.repository.js / shoot-items.repository.js
   wahi do functions, par EK EXTRA ARGUMENT ke saath:
   findActiveSocialItemLock(articleId, contentTypeId, excludeItemId, tx)
                                                      ↑ "khud ko mat ginna"
```

| Jagah | Kab chalta hai |
|-------|----------------|
| `createNewWorkOrder` | Har nested item par, create se pehle |
| `addSocialItemToWorkOrder` | Item add karte waqt |
| `addShootItemToWorkOrder` | Item add karte waqt |
| `updateSocialItemById` | **Sirf jab naya status `cancelled` nahi** |
| `updateShootItemById` | Wahi |

Update par condition yeh hai:

```js
const nextStatus = input.qaStatus ?? existing.qaStatus;
if (nextStatus !== 'cancelled') {
    const conflict = await findActiveSocialItemLock(
        effectiveArticleId, effectiveContentTypeId,
        existing.id,                 // ← khud ko exclude karo, warna har update block ho jata
        tx,
    );
    if (conflict) throw 409 ITEM_LOCKED;
}
```

**`excludeItemId` kyun lazmi hai?** Warna item khud ko hi apna lock samajh kar
har update par 409 de deta — `size` badalna bhi namumkin ho jata.

**`cancelled` par check skip kyun?** Kyunki cancel karna lock **khol** raha hai,
laga nahi raha. Cancel karte waqt conflict poochna ulta hai.

### `getLatestItemByType` — "latest status jeetega"

Eligible-articles wali list (Part 8.8) ko yeh faisla karna hota hai ke type lock
hai ya khula — aur wahan ek article ke **kai** purane items ho sakte hain
(cancelled bhi, approved bhi). Us ke liye repository mein yeh helper hai:

```js
// Keep cancelled items in history so true latest status decides lock vs unlock.
function getLatestItemByType(items, getTypeKey) {
    // har type ke liye sirf SAB SE NAYA item rakho
    // naya = bada updatedAt (updatedAt na ho to createdAt)
    // tie → bada createdAt jeetega
}
```

Phir faisla sirf us latest row ke status par:

```
latest.qaStatus === undefined   → kabhi assign hi nahi hua  → KHULA
latest.qaStatus === 'cancelled' → cancel ho chuka            → KHULA
warna (pending/approved/rejected)                            → LOCKED
```

> 🔴 **Yahan ek asal race condition hai.** Lock check aur insert ek hi
> `$transaction` mein to hain, par Postgres ka default isolation level
> **Read Committed** hai — do request ek hi waqt par aayein to dono ka
> `findFirst` khali aa sakta hai, aur dono insert kar lenge. DB par is rule ka
> koi constraint **nahi** hai (`@@unique` `workOrderId`-scoped hai), to DB bhi
> nahi rokegi. `catch (P2002)` wala ITEM_LOCKED sirf **ek hi WO ke andar** wale
> duplicate par chalta hai, cross-WO par nahi.
>
> Theek karne ka asal tareeqa: ek **partial unique index** —
> `CREATE UNIQUE INDEX ... ON social_work_order_items (article_id, content_type_id) WHERE qa_status <> 'cancelled';`
> — jo rule ko DB par le jaye. Abhi yeh maujood nahi (Part 14).

## 8.3c — `syncWorkOrderSummary`: totals kaise bhare jaate hain

Nayi repository function (`work-orders.repository.js`) jo WO ke teen derived
columns dobara ginti hai. **Har item write ke baad chalti hai.**

```js
export async function syncWorkOrderSummary(workOrderId, tx = prisma) {
    const wo = await tx.workOrder.findUnique({ ... items with qty/price/qaStatus/liveAt ... });

    const isShoot     = wo.category === 'web_shoot';
    const items       = isShoot ? wo.shootItems : wo.socialItems;
    const activeItems = items.filter(it => it.qaStatus !== 'cancelled');   // ← cancelled bahar

    totalQuantity = isShoot ? 0 : Σ (qty || 1)
    totalAmount   = Σ ( isShoot ? price : qty × price )      // NaN/null → 0

    status = activeItems.length === 0        → 'pending'
             koi bhi item 'rejected'          → 'delayed'
             har item done                    → 'done'
             warna                            → 'pending'

    //  "done" ka matlab category par depend karta hai:
    //    shoot  → qaStatus === 'approved'
    //    social → qaStatus === 'approved'  YA  (liveAt ya postLink maujood)
    return tx.workOrder.update({ data: { totalQuantity, totalAmount, status },
                                 include: workOrderInclude });
}
```

**Social par `liveAt || postLink` bhi "done" kyun?** Kyunki social ka asal saboot
**live post** hai. Agar reel live ho chuki hai to woh kaam ho gaya, bhale QA ka
thappa abhi baqi ho. Shoot ka koi public link hota hi nahi, is liye wahan sirf
`approved` chalta hai.

**`delayed` ka pehla asal istemaal.** Purane doc mein likha tha ke `delayed`
enum mein hai par koi code isey set nahi karta — ab `syncWorkOrderSummary`
`hasRejected` par isey set karta hai. (Article ka `overallStatus` ab bhi
`delayed` kabhi nahi deta — woh alag function hai, Part 8.2.)

### Kaun-kaun bulata hai

| Flow | Sync hota hai? |
|------|----------------|
| `createNewWorkOrder` | ✅ create ke baad, usi tx mein |
| `addSocialItemToWorkOrder` / `addShootItemToWorkOrder` | ✅ usi tx mein |
| `updateSocialItemById` / `updateShootItemById` | ✅ usi tx mein |
| `removeSocialItemById` / `removeShootItemById` | ✅ delete ke baad, usi tx mein |
| `updateWorkOrderById` **jab agency badli** | ✅ re-pricing ke aakhir mein |
| `updateWorkOrderById` **jab agency nahi badli** | 🔴 **NAHI** — `updateWorkOrderAndArticleStep` seedha chalta hai |

> ⚠️ Aakhri row ka asar: sirf `category` badlein (social ↔ web_shoot) to totals
> **purani category ke hisaab se atke reh jaate hain**, kyunki `syncWorkOrderSummary`
> chalta hi nahi. Items na badlein to farq nahi padta, par category switch par
> padta hai.

> ⚠️ `work-orders-pricing.js` mein ek `calculateLineTotal({ price, qty, isShoot })`
> export hua hai jo bilkul yahi hisaab karta hai — par **koi usey import nahi
> karta**. `syncWorkOrderSummary` ne wahi math apne andar dobara likha hua hai.
> Yani yeh dead code hai aur do jagah ek hi rule — ek badlo, doosra bhool jao.

## 8.4 — Flow: Agency switch karna (sab se nazuk)

```
PATCH /api/v1/work-orders/:id   { agencyId:'ag2', strictRates:true,
                                   preserveManualPrices:false }

1. findWorkOrderById(id)   → 404 agar nahi
2. assertAgencyAccess(actor, existing.agencyId)   → 403 agar bahar ka
3. effectiveCategory = input.category ?? existing.category
   article = findArticleSummaryById(existing.articleId)
   assertEligibility(effectiveCategory, article)   ← gate dobara check!

4. agencyChanged = input.agencyId !== undefined
                   && input.agencyId !== existing.agencyId

   agar NAHI badli:
      → updateWorkOrderAndArticleStep(id, data, articleId, null)
        (seedha update, koi re-pricing nahi)

   agar BADLI → $transaction:
      ├─ workOrder.update({ agencyId: nayi })
      ├─ har socialItem:
      │     if (item.qaStatus === 'cancelled') continue;   ← NAYA: cancelled chhoro
      │     nextPrice = resolveItemPrice({
      │       rate: nayi agency ka contentRateMap.get(item.contentTypeId),
      │       overridePrice: preserveManualPrices ? item.price : null,
      │       strict: strictRates
      │     })
      │     update({ agencyId: nayi, price: nextPrice })
      ├─ har shootItem: same (cancelled skip + shootRateMap)
      └─ return syncWorkOrderSummary(id, tx)      ← NAYA: 60 line ka dobara
                                                    likha hua findUnique hat gaya
```

> 📝 Pehle is function ke aakhir mein pura `include` block dobara likha hua tha
> (~60 line). Ab woh `workOrderInclude` constant ban kar export hota hai aur
> `syncWorkOrderSummary` wahi istemaal karta hai — ek hi jagah par shape.

### `preserveManualPrices` ka asal matlab

```
false → "nayi agency ke rate card ki price lo. Agar us ka rate nahi hai to
         null kar do." (purani agency ki price bekaar hai — woh us agency
         ki thi, is ki nahi)

true  → "nayi agency ka rate pehle dekho. Nahi hai to purani manual price
         rehne do." (jab aap jaante hain ke price negotiate ho chuki hai)
```

**Kyun zaroori hai?** Agency A ka Reel ₹1800 ka hai, Agency B ka ₹2500.
Agency switch karte waqt agar price na badlein, to invoice galat banega.

## 8.5 — Flow: Social item add karna

```
POST /api/v1/work-orders/:id/social-items
{ articleId, contentTypeId, size:'M', color:'Blue', postLink? }

service.addSocialItemToWorkOrder:
 1. findWorkOrderForSocial(id)         → 404
 2. assertAgencyAccess(actor, wo.agencyId) → 403
 3. wo.category !== 'social_media'     → 400 INVALID_CATEGORY
 4. findArticleGateInfo(articleId)     → 404
    !article.step6LiveOnShopify        → 400 STEP_6_REQUIRED
 5. findActiveContentTypeById()        → 404 / 400 INACTIVE_CONTENT_TYPE
 6. resolvedAgencyId = input.agencyId ?? wo.agencyId
    (input.agencyId diya to uska bhi scope check)
 7. findAgencyWithRatesById → contentRateMap → resolveItemPrice
    ⚠️ service `strict: Boolean(input.strictRates)` padhti hai, par
       createSocialItemSchema mein yeh field hai hi nahi → Zod usey gira
       deta hai → item level par strictRates HAMESHA false (Part 14)
 8. normalizedQty = normalizePositiveQty(input.qty, 'qty')      ← NAYA
      undefined/null/'' → 1
      non-integer ya < 1 → 400 VALIDATION_ERROR 'qty must be a positive integer'
      (Zod bhi yahi check karta hai — yeh doosri deewar hai)
 9. LIVE LINK RULE:
      parsedLiveAt    = input.liveAt ? new Date(input.liveAt) : null
      effectiveLiveAt = parsedLiveAt ?? (input.postLink ? new Date() : null)
                        ↑ link diya par liveAt nahi → abhi live maan lo
      if (effectiveLiveAt && !input.postLink)
           → 400 LIVE_LINK_REQUIRED
10. prisma.$transaction(async (tx) => {                        ← NAYA
       findActiveSocialItemLock(articleId, contentTypeId, null, tx)
           mila → 409 ITEM_LOCKED
                  'Content type "Reel" is already assigned in an
                   active work order (pending)'
       created = createSocialItem({ ..., qty: normalizedQty }, tx)
       await syncWorkOrderSummary(workOrderId, tx)
       return created
    })
11. catch P2002 → 409 ITEM_LOCKED
```

> 🔑 Yahan dekhein ke **har repository function ab `tx = prisma` default leta
> hai**: `createSocialItem(data, tx)`, `findSocialItemById(id, tx)`,
> `findWorkOrderForSocial(id, tx)` — sab. Yeh is round ka ek refactor hai aur
> is ka faida seedha hai: wahi function transaction ke andar bhi chalta hai aur
> bahar bhi, bina do copy likhe. Pattern:
>
> ```js
> export function createSocialItem(data, tx = prisma) {
>     return tx.socialWorkOrderItem.create({ data, include: socialItemInclude });
> }
> ```
>
> Agar aap naya repository function likhein to **yeh default zaroor dein**,
> warna woh transaction ke andar se bulane par alag connection par chalega aur
> atomicity toot jayegi.

**Live link rule ka asool:** "live" ka dawa saboot ke bagair nahi. `liveAt` tabhi
set ho sakta hai jab `postLink` mojood ho. Update mein bhi yahi check
(`effectiveLiveAt && !effectivePostLink` → 400).

## 8.6 — Flow: QA approve/reject karna

```
PATCH /api/v1/work-orders/social-items/:itemId   { qaStatus:'rejected',
                                                    qaNote:'Blurry' }

Zod .refine: rejected hai par qaNote khali → 400 (DB tak baat hi nahi jaati)

buildSocialQaFields('rejected', actorId):
  { qaStatus:'rejected',
    qaRejectedAt: now,  qaRejectedById: actorId,
    qaApprovedAt: null, qaApprovedById: null }    ← ulti side saaf

buildSocialQaFields('approved', actorId):
  { qaStatus:'approved',
    qaApprovedAt: now,  qaApprovedById: actorId,
    qaRejectedAt: null, qaRejectedById: null,
    qaNote: null }                                 ← purani wajah mitao

buildSocialQaFields('pending', actorId):
  { qaStatus:'pending', saare 4 audit fields null, qaNote: null }
  (size/colour/price ko haath nahi lagta)

buildSocialQaFields('cancelled', actorId):          ← NAYA (2026-12-28)
  { qaStatus:'cancelled',
    qaApprovedAt: null, qaApprovedById: null,
    qaRejectedAt: null, qaRejectedById: null }
    ↑ gaur karein: qaNote ko HAATH NAHI LAGTA —
      cancel karne ki wajah likhi hui reh jaati hai (yahi maqsad hai)
```

**`cancelled` par poora PATCH ab transaction mein hai**, aur do kaam hote hain:

```js
return prisma.$transaction(async (tx) => {
    if (nextStatus !== 'cancelled') { /* lock conflict check — Part 8.3b */ }
    const saved = await updateSocialItem(itemId, data, tx);
    await syncWorkOrderSummary(existing.workOrderId, tx);   // totals se nikal jao
    return saved;
});
```

Yani ek item cancel karte hi: (1) uska content type dobara **khul** jaata hai
doosre work order ke liye, aur (2) WO ka `totalAmount` / `totalQuantity` apne aap
ghat jaata hai. Ek PATCH, do asar.

**Dono side kyun saaf karte hain?** Warna aisi row ban sakti hai jo kahe
"approved" par uske andar `qaRejectedAt` bhi bhara ho — data jhooth bolne lagta
hai. Har state transition par poori QA state consistent reh jaati hai.

### Shoot item approve → Article step khud update

Yeh aapke system ka **ek khoobsurat connection** hai
(`shoot-items.service.js`):

```js
const updated = await updateShootItem(itemId, data);

if (input.qaStatus === 'approved') {
  await syncArticleStepOnApproval(effectiveArticleId, effectiveShootType, actor.id);
}

// syncArticleStepOnApproval — 2026-12-28 par BADAL GAYA:
//   shootType 'web_and_ai_shoot' → { step2WebShootReceived: true,
//                                    step3AiShootReceived:  true }   ← DONO!
//   koi aur value                → { step2WebShootReceived: true }   ← fallback
//   await updateArticleById(articleId, stepData, actorId)
//                           ↑ articles.service ka function!
```

**Yeh kya hua?** Agency ka shoot QA approve hote hi Article ke **step 2 aur step 3
dono** apne aap tick ho jaate hain (pehle sirf ek hota tha), aur
`updateArticleById` chalne se `overallStatus` bhi automatically recalculate ho
jaata hai.

```
shoot item approve   (shootType = web_and_ai_shoot)
      ↓
step2WebShootReceived = true   +  step3AiShootReceived = true   (+ timestamps)
      ↓
deriveOverallStatus() dobara chalta hai
      ↓
article.overallStatus 'pending' → shayad 'done'
```

**Dono ek saath kyun?** Kyunki ab shoot type hi ek hai (Part 3.4a). Jab web aur
AI shoot ek hi deliverable hain to unka article-level step bhi ek saath poora
hona chahiye — warna article hamesha step 3 par atka rehta aur kabhi `done` na
hota.

Yani: **item QA aur article progress ek doosre se bandhe hue hain.** Human ko
dobara manually tick nahi karna padta.

> ⚠️ Chhota nukta: yeh `updateShootItem` ke **baad** chalta hai, ek hi
> `$transaction` mein nahi. Agar beech mein crash ho to item approved ho jayega
> par article step nahi. Agar yeh aapke liye ahem hai to dono ko ek
> transaction mein lapetna future improvement hai.

## 8.7 — Flow: Social Media Tracker (grid banana)

Yeh module baqi se alag hai — iska kaam **shape badalna** hai, CRUD nahi.

```
GET /api/v1/social-media-tracker

PROBLEM: DB mein items FLAT list hain —
  (article, workOrder, contentType) ka har combo ek row.
  UI ko GRID chahiye — har article×workOrder ek row, har content type ek column.

HAL (service mein, memory mein, ek hi DB query ke baad):

1. where: agency-scoped user → { OR: [ {agencyId}, {workOrder:{agencyId}} ] }
          admin             → {}
   ↑ OR isliye ke item ki agency aur work order ki agency alag ho sakti hain

2. listTrackedSocialItems(where)   ← EK query, sab relations include

3. GROUP: Map<"articleId::workOrderId", { article, workOrder, byType:{} }>
   har group mein us content type ka pehla item rakho

4. COLUMNS: jo content types data mein mile, unique karo, phir sort:
   sortOrder → phir label (alphabetical) se tie-break

5. STATUS compute (computeStatus) — 5 haalatein:
   ┌───────────┬──────────────────────────────────────────────┐
   │ item hi   │ 'pending'    ← kaam shuru hi nahi hua         │
   │ nahi      │                                              │
   │ rejected  │ 'rejected'                                   │
   │ pending   │ 'needs_qa'   ← kaam hua, QA baqi             │
   │ approved  │ allowLiveLink && liveAt && postLink → 'live'  │
   │           │ warna → 'approved'                           │
   └───────────┴──────────────────────────────────────────────┘
   ↑ "Shoot" content type ka allowLiveLink=false hai, isliye woh kabhi
     'live' nahi hoga — approve hona hi uski manzil hai.

6. ROWS banao: { article, workOrderId, workOrderCode, agency,
                 webShoot, aiShoot, columns: { <ctKey>: {...} } }
   har missing cell ke liye bhi placeholder column object
   → frontend ko kabhi `undefined` nahi milta

7. 200 { columns: [{key,label,allowLiveLink}], rows: [...] }
```

**Asool: DB ko normalized rakho, display shape service mein banao.**
Grid ko DB mein store karte to naya content type add karne par schema badalna
padta. Ab sirf ek row insert karni hai `content_types` mein.

---

## 8.8 — Flow: Eligible articles (agency-aware filtering) — NAYA

```
GET /api/v1/work-orders/social/eligible-articles?q=shirt&agencyId=ag1
GET /api/v1/work-orders/webshoot/eligible-articles?q=shirt&agencyId=ag1
```

Pehle yeh endpoint sirf itna tha: *"jin articles ka step 6 (ya step 1) done hai,
woh sab do."* Ek `findMany` aur baat khatam. **Ab yeh 4-query ka filter hai**,
kyunki locking (Part 8.3b) aane ke baad woh seedhi list jhooth bolti thi — usmein
aise SKU bhi aate the jin ka saara kaam pehle se kisi aur work order mein lock
tha, aur banda WO banane jata to 409 milta.

### Nayi parameter: `agencyId`

```js
// controller
const agencyId = typeof req.query.agencyId === 'string' ? req.query.agencyId : null;
const articles = await getSocialEligibleArticles(q, req.user, agencyId);

// service — resolveTargetAgencyId(actor, agencyId)
if (agencyId) assertAgencyAccess(actor, agencyId);        // scope check
return isAgencyScopedUser(actor) ? actor.agencyId : (agencyId || null);
                                   ↑ agency user ki apni agency HAMESHA jeetegi
```

Yani agency user `?agencyId=` se doosri agency ki list nahi dekh sakta — uski
apni agency zabardasti lag jaati hai. Internal (admin/editor) user chahe to
`agencyId` de kar "is agency ke liye kya khula hai" dekh sakta hai, ya chhor kar
company-wide nazar rakh sakta hai.

### Andar ka hisaab (social wala, shoot bhi bilkul yahi)

```
1. articles = findMany({ step6LiveOnShopify: true, ...search })
      search = OR(skuCode, name, vendor) contains q, insensitive
      khali → []  (aage ki queries chalti hi nahi)

2. allActiveTypeIds = contentType.findMany({ active: true })
      khali → []   ← koi content type hi nahi to kuch eligible nahi

3. agencyEnabledTypeIds:
      agencyId nahi diya → allActiveTypeIds (sab)
      diya → agencyContentRate.findMany({ agencyId, enabled: true,
                                          contentType: { active: true } })
             se filter karo
      khali → []   ← is agency ka rate card bilkul band hai to kuch dikhane ko nahi

4. items = socialWorkOrderItem.findMany({ articleId: in(...), contentTypeId: in(...) })
      // Cross-agency lookup: agencyId filter JAAN BOOJH KAR nahi lagaya —
      // doosri agency ka kaam bhi lock ginta hai
      ↑ cancelled bhi uthate hain, taake getLatestItemByType sahi faisla kare

5. har article par faisla:
      latestByType = getLatestItemByType(items of that article)

      (a) agar HAR active company content type ka latest 'approved' hai
            → HIDE  (is SKU ka social kaam mukammal ho chuka)

      (b) agencyId nahi diya → SHOW

      (c) agencyId diya → SHOW sirf tab jab kam az kam EK agency-enabled type
          khula ho:  status === undefined  ya  status === 'cancelled'
```

### Teen asool jo in 5 steps mein chhupe hain

**1. "Hide" ka paimana company-wide hai, agency-wide nahi.**
Step 5(a) `allActiveTypeIds` dekhta hai, `agencyEnabledTypeIds` nahi. Matlab:
article tab tak list mein rehta hai jab tak **poori company** ka saara social
kaam approve na ho jaye — bhale is agency ke paas karne ko kuch na bacha ho.
Comment bhi yahi kehta hai: *"Hide only when EVERY active company content type is
approved."*

**2. "Show" ka paimana agency-wide hai.**
Step 5(c) sirf un types ko dekhta hai jo **is agency ke rate card par enabled**
hain. Agency Alpha sirf Reels karti hai aur SKU ka Reel lock hai → Alpha ko woh
SKU nahi dikhega, chahe uska Story abhi khula ho (woh Story Beta ka kaam hai).

**3. Lock cross-agency hai.**
Step 4 par `agencyId` filter jaan boojh kar nahi lagaya gaya (code mein comment
likha hai). Agar Beta ne SKU-001 ka Reel le rakha hai, to Alpha ko woh khula
nahi dikhega. Yahi locking ka pura maqsad hai.

### Shoot wali list ka farq

Bilkul wahi 5 step, bas:

```
gate              step1SampleReceived (step 6 nahi)
types             requiredShootTypes = ['web_and_ai_shoot']   ← hardcoded array
rate table        agencyShootRate ({ agencyId, enabled: true })
```

> 📝 Gaur karein: shoot ke types **array mein hardcoded** hain
> (`const requiredShootTypes = ['web_and_ai_shoot']`), jab ke social ke types DB
> se aate hain. Wajah: shoot enum hai, content type table. Agar kabhi teesra
> shoot type aaya to yeh array yaad rakhna padega.

> ⚠️ **Performance:** per request ab 4 queries hain (3 + ek `in(...)` wali jo
> saare matching items uthati hai), aur phir filtering **JS mein** hoti hai, SQL
> mein nahi. Pagination kahin nahi hai (Part 14), to 10,000 SKU par yeh query
> poore items table ka bara hissa memory mein le aayegi. Chhote data par theek,
> scale par yeh pehli jagah hai jo tootegi.

---

# PART 9 — CONTENT TYPES: configuration-as-data

Yeh ek chhota module hai par ek bada asool sikhata hai.

```
Agar "Instagram Post" ek ENUM hota:
  → naya platform = schema change + migration + deploy
  → business team developer ka intezaar kare

Content type ek TABLE hai:
  → naya platform = POST /api/v1/content-types (admin)
  → turant sab jagah mojood
```

Flow:
```
POST /api/v1/content-types   { key:'Insta Post!', label:'Instagram Post' }
  (authorize('admin') — sirf admin)

Zod transform: 'Insta Post!' → 'insta_post'
service:
  findContentTypeByKey('insta_post')  → maujood → 409
  findContentTypeByLabel (insensitive) → maujood → 409
       ↑ do check kyun? key machine ke liye, label insaan ke liye.
         Dono unique hone chahiye warna UI mein do "Instagram Post" dikhenge.
  createContentType({ ..., createdById: actor.id })

GET /api/v1/content-types?includeInactive=true
  service: includeInactive = query.includeInactive && actor.role === 'admin'
           ↑ non-admin flag bhej bhi de to ignore. Permission service mein hai,
             query param mein nahi.
```

Yeh akhri nukta ahem hai: **client ki baat par bharosa nahi.** Flag aaya zaroor,
par asar sirf admin ke liye hua.

---

# PART 10 — REQUEST/RESPONSE CONTRACT

## 10.1 — Response ki shakal

```jsonc
// LIST — plural naam ki key
{ "articles":   [ ... ] }
{ "workOrders": [ ... ] }
{ "agencies":   [ ... ] }
{ "items":      [ ... ] }          // social/shoot items

// SINGLE — singular naam ki key
{ "article":     { ... } }
{ "workOrder":   { ... } }
{ "contentType": { ... } }

// LOGIN — khaas shape
{ "accessToken": "eyJ...", "user": { ... } }

// TRACKER — khaas shape
{ "columns": [ { "key":"", "label":"", "allowLiveLink": true } ],
  "rows":    [ { "article": {}, "workOrderId": "", "columns": {} } ] }

// DELETE — jo mita, uska khulasa
{ "deleted": { "id": "...", "skuCode": "..." } }

// ERROR — hamesha, har jagah, ek hi shape
{ "error": { "code": "STEP_6_REQUIRED",
             "message": "Article SKU-1001 must be live on Shopify (Step 6)...",
             "details": [ ] } }
```

**Top-level array kabhi nahi** (`[{...},{...}]`). Hamesha ek object jis mein
named key ho. Kyun? Kal ko `{ articles, total, page }` add karna ho to purane
clients nahi tootenge. Array mein kuch add nahi kar sakte.

## 10.2 — Status codes jo aapka backend bhejta hai

| Code | Kab | Misal |
|------|-----|-------|
| 200 | Mil gaya / update ho gaya / mit gaya | GET, PATCH, DELETE |
| 201 | Naya ban gaya | POST (sab creates) |
| 400 | Client ki galti | VALIDATION_ERROR, STEP_6_REQUIRED, RATE_DISABLED, LIVE_LINK_REQUIRED, INVALID_CATEGORY |
| 401 | Pata hi nahi kaun ho | UNAUTHORIZED, INVALID_TOKEN, INVALID_CREDENTIALS |
| 403 | Pata hai, par haq nahi | FORBIDDEN, ACCOUNT_INACTIVE |
| 404 | Cheez hai hi nahi | NOT_FOUND |
| 409 | Takraav | CONFLICT (duplicate SKU/code/key/item) |
| 413 | Body 100kb se bari | PAYLOAD_TOO_LARGE |
| 503 | DB down | health/ready `degraded` |
| 500 | Hamari galti | INTERNAL_ERROR (message chhupa hua) |

**401 vs 403 ka farq yaad rakhein:**
- 401 = "tum kaun ho?" (token nahi/kharab/expired)
- 403 = "tum ho to sahi, par yeh kaam tumhara nahi"

## 10.3 — Frontend ka doosra sira

`frontend/src/api/client.js` backend ke contract ke theek mutabiq bana hai:

```js
// Token har request mein khud lag jaata hai
const token = getAccessToken?.();              // localStorage: sku_tracker_token
if (token) headers.Authorization = `Bearer ${token}`;

// 401 aaya → global logout trigger
if (response.status === 401) onUnauthorized?.();

// Error ko backend ke shape se padho
const message = payload?.error?.message ?? payload?.message ?? `Request failed...`;
const error = new Error(message);
error.statusCode = response.status;
error.code = payload?.error?.code ?? 'API_ERROR';
throw error;
```

**Isi liye consistent error shape zaroori hai** — frontend ka ek hi function
`payload.error.message` padh kar har API ka error handle kar leta hai. Agar har
module apna shape bhejta to frontend mein 8 alag handlers hote.

## 10.4 — SPA fallback (app.js ka aakhri hissa)

```js
app.use('/api/v1', routes);                      // 1. API pehle

const distPath = path.resolve(__dirname, '../../frontend/dist');
app.use(express.static(distPath));               // 2. built files

app.use((req, res, next) => {                    // 3. baqi sab → index.html
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'));
});

app.use(notFound);                               // 4. /api/... ke liye 404
app.use(errorHandler);                           // 5. error ka aakhri stop
```

**Tarteeb ka matlab:** Express upar se neeche chalta hai. `/api/v1/articles`
pehle hi handle ho gaya. `/work-orders` (browser URL) `index.html` paata hai
taaki React Router usey sambhal le. `/api/v1/kuch-galat` `next()` kar ke
`notFound` tak pohanchta hai → 404 JSON (HTML nahi).

---

# PART 11 — CROSS-MODULE CONNECTIONS (sab kaise jude hain)

Yeh woh naqsha hai jo aapke sawal "cheezain ek doosre se kaise connected hain"
ka seedha jawab hai:

```
┌─────────────────────────────────────────────────────────────────────┐
│ 1. SHOOT QA  →  ARTICLE STEP  →  OVERALL STATUS                     │
│                                                                     │
│   shoot-items.service.updateShootItemById(qaStatus:'approved')      │
│        → syncArticleStepOnApproval()                                │
│        → articles.service.updateArticleById({ step2/3: true })      │
│        → deriveOverallStatus()                                      │
│        → article.overallStatus badal gaya                           │
│                                                                     │
│   (cross-module import: shoot-items → articles.service)             │
├─────────────────────────────────────────────────────────────────────┤
│ 2. AGENCY RATE CARD  →  ITEM PRICE                                  │
│                                                                     │
│   agency_shoot_rates / agency_content_rates                         │
│        → work-orders.repository.findAgencyWithRatesById()           │
│        → work-orders-pricing.buildAgencyRateMaps()                  │
│        → work-orders-pricing.resolveItemPrice()                     │
│        → item.price                                                 │
│                                                                     │
│   (shared module: work-orders-pricing.js — social + shoot dono use  │
│    karte hain. Work order service mein yeh functions DUPLICATE bhi  │
│    hain — same logic do jagah.)                                     │
├─────────────────────────────────────────────────────────────────────┤
│ 3. ARTICLE STEPS  →  ELIGIBILITY GATES                              │
│                                                                     │
│   step1SampleReceived  → web_shoot work order + shoot items allowed │
│   step6LiveOnShopify   → social_media work order + social items     │
│                                                                     │
│   • work-orders.service.assertEligibility()      (WO banate waqt)   │
│   • shoot-items.service  (item add/update waqt)                     │
│   • social-items.service (item add/update waqt)                     │
│   • work-orders.repository.listShootEligibleArticles()  (dropdown)  │
│   • work-orders.repository.listSocialEligibleArticles() (dropdown)  │
│                                                                     │
│   ↑ Gate 5 jagah lagta hai: UI dropdown filter + create + update.   │
│     Yeh "defence in depth" hai — UI bhool jaye to API rok dega.     │
│     Dono dropdown queries ab gate ke SAATH LOCK bhi dekhti hain     │
│     (aur agencyId diya ho to us agency ka rate card bhi) — Part 8.8 │
├─────────────────────────────────────────────────────────────────────┤
│ 4. CONTENT TYPES  →  RATES + ITEMS + TRACKER COLUMNS                │
│                                                                     │
│   content_types                                                     │
│     ├→ agency_content_rates  (price per agency)                     │
│     ├→ social_work_order_items (kaunsa deliverable)                 │
│     └→ tracker ke COLUMNS (sortOrder se tarteeb)                    │
│                                                                     │
│   allowLiveLink=false → tracker mein kabhi 'live' nahi, sirf        │
│                         'approved' tak jaata hai                    │
├─────────────────────────────────────────────────────────────────────┤
│ 5. USER.agencyId  →  HAR LIST + HAR DETAIL                          │
│                                                                     │
│   JWT payload { sub, role, agencyId }                               │
│     → authenticate → req.user                                       │
│     → service → isAgencyScopedUser()                                │
│         ├→ LIST:   where.agencyId = actor.agencyId                  │
│         └→ DETAIL: assertAgencyAccess() → 403                       │
│                                                                     │
│   (work-orders, social-items, shoot-items, tracker — chaaron mein)  │
├─────────────────────────────────────────────────────────────────────┤
│ 6. ITEM WRITE  →  LOCK  +  WORK ORDER TOTALS        🆕 2026-12-28   │
│                                                                     │
│   koi bhi item create / update / delete                             │
│        ├→ findActive{Social,Shoot}ItemLock()   (create/update par)   │
│        │     → 409 ITEM_LOCKED agar woh type pehle se kisi active   │
│        │       item mein hai — CHAHE WOH KISI BHI WO/AGENCY KA HO   │
│        └→ work-orders.repository.syncWorkOrderSummary(woId, tx)     │
│              → work_orders.status / totalQuantity / totalAmount     │
│                                                                     │
│   (cross-module import: social-items + shoot-items dono             │
│    work-orders.repository se syncWorkOrderSummary lete hain —       │
│    yani work order ke totals ka malik work-orders module hai,       │
│    lekin trigger items ke module se aata hai.)                      │
│                                                                     │
│   Aur: item cancel karna LOCK KHOL deta hai → Part 8.8 ki eligible  │
│   list mein woh SKU dobara aa jaata hai. Ek PATCH, teen asar.       │
└─────────────────────────────────────────────────────────────────────┘
```

## 11.1 — Module dependency graph

```
app.js
  └─ routes/index.js
      ├─ health        (koi auth nahi — sirf prisma $queryRaw SELECT 1)
      ├─ auth          → validate middleware, bcrypt, jwt
      ├─ users         (admin only, pura router)
      ├─ articles      ──────────────────┐
      ├─ agencies      → content-types   │ (rates ke liye active CTs)
      ├─ content-types                   │
      ├─ work-orders   → agencies(rates) │
      │    ├─ social-items → work-orders.repository (findAgencyWithRatesById,
      │    │                                         syncWorkOrderSummary 🆕)
      │    │                → work-orders-pricing
      │    └─ shoot-items  → work-orders.repository (dono wahi 🆕)
      │                     → work-orders-pricing
      │                     → articles.service ◄───────┘ (step sync!)
      └─ social-media-tracker  → sirf apni repository

Shared: config/{db,env,logger} · middlewares/* · utils/AppError
```

**Note:** `social-items` aur `shoot-items` ke paas apni `routes.js` **nahi** hai.
Unke handlers `work-orders.routes.js` mein mount hote hain — kyunki URL
`/work-orders/...` ke neeche hai. Yeh deliberate hai: items work order ke
**bachche** hain, apni top-level cheez nahi.

## 11.2 — Route order ka ek ahem nukta

`work-orders.routes.js` mein tarteeb jaan bujh kar aisi hai:

```js
router.get('/social/eligible-articles', ...)     // ← pehle
router.patch('/social-items/:itemId', ...)
router.get('/webshoot/eligible-articles', ...)
router.patch('/shoot-items/:itemId', ...)
router.get('/:id/social-items', ...)
router.get('/', ...)
router.get('/:id', ...)                          // ← baad mein
```

Agar `/:id` upar hota, to `/social/eligible-articles` ko Express
`id = "social"` samajh leta aur galat handler chal jaata.
**Asool: specific routes pehle, dynamic (`:param`) baad mein.**

---

# PART 12 — REFERENCE

## 12.1 — Saari API endpoints

| Method | Path | Roles | Kaam |
|--------|------|-------|------|
| GET | `/api/v1/health` | — | Liveness (uptime) |
| GET | `/api/v1/health/ready` | — | DB ping + memory (503 if down) |
| POST | `/api/v1/auth/login` | — | Token lo — body `{ username, password }` |
| GET | `/api/v1/users` | admin | Sab users |
| POST | `/api/v1/users` | admin | Naya user — `username` ab support hai, par `.optional()` (Part 3.3) |
| PATCH | `/api/v1/users/:id/status` | admin | Active/inactive |
| GET | `/api/v1/articles` | sab | List (`?overallStatus&vendor&q`) |
| GET | `/api/v1/articles/:id` | sab | Ek article + uske items |
| POST | `/api/v1/articles` | admin, editor | Naya SKU |
| PATCH | `/api/v1/articles/:id` | admin, editor | Steps/name/vendor |
| DELETE | `/api/v1/articles/:id` | admin | Mitao (cascade!) |
| GET | `/api/v1/agencies` | sab | List (`?active&search`) |
| GET | `/api/v1/agencies/:id` | sab | Ek agency + rate card |
| POST | `/api/v1/agencies` | admin | Nayi agency + rates |
| PATCH | `/api/v1/agencies/:id` | admin | Update + rates upsert |
| DELETE | `/api/v1/agencies/:id` | admin | **Deactivate** (soft) |
| GET | `/api/v1/content-types` | sab | List (`?includeInactive` admin only) |
| POST | `/api/v1/content-types` | admin | Naya type |
| PATCH | `/api/v1/content-types/:id` | admin | Update |
| GET | `/api/v1/work-orders` | sab | List (`?agencyId&category&qaStatus&articleId&q`) |
| GET | `/api/v1/work-orders/:id` | sab | Ek WO + saare items |
| POST | `/api/v1/work-orders` | admin, editor | Naya WO (+nested items) |
| PATCH | `/api/v1/work-orders/:id` | admin, editor | Update / agency switch |
| DELETE | `/api/v1/work-orders/:id` | admin | Mitao (items cascade) |
| GET | `/api/v1/work-orders/social/eligible-articles` | sab | Step 6 wale SKUs jin ka koi social type khula ho (`?q&agencyId`) — Part 8.8 |
| GET | `/api/v1/work-orders/webshoot/eligible-articles` | sab | Step 1 wale SKUs jin ka shoot khula ho (`?q&agencyId`) — Part 8.8 |
| GET | `/api/v1/work-orders/:id/social-items` | sab | WO ke social items |
| POST | `/api/v1/work-orders/:id/social-items` | admin, editor | Item add |
| PATCH | `/api/v1/work-orders/social-items/:itemId` | admin, editor | Item/QA update |
| DELETE | `/api/v1/work-orders/social-items/:itemId` | admin, editor | Item delete |
| GET | `/api/v1/work-orders/:id/shoot-items` | sab | WO ke shoot items |
| POST | `/api/v1/work-orders/:id/shoot-items` | admin, editor | Item add |
| PATCH | `/api/v1/work-orders/shoot-items/:itemId` | admin, editor | Item/QA (+step sync) |
| DELETE | `/api/v1/work-orders/shoot-items/:itemId` | admin, editor | Item delete |
| GET | `/api/v1/social-media-tracker` | sab | Grid (columns + rows) |

## 12.2 — Saare error codes

| Code | Status | Kahan se |
|------|--------|----------|
| `VALIDATION` | 400 | validate middleware, bad JSON |
| `VALIDATION_ERROR` | 400 | Zod parse, article gate |
| `STEP_1_REQUIRED` | 400 | web_shoot WO / shoot item |
| `STEP_6_REQUIRED` | 400 | social_media WO / social item |
| `RATE_DISABLED` | 400 | strictRates + rate card off |
| `LIVE_LINK_REQUIRED` | 400 | liveAt without postLink |
| `INVALID_CATEGORY` | 400 | galat item galat WO mein |
| `INACTIVE_CONTENT_TYPE` | 400 | band content type |
| `SELF_DEACTIVATION_NOT_ALLOWED` | 400 | admin khud ko band kare |
| `INVALID_AGENCY` | 400 | user create par Prisma `P2003` (agency maujood nahi) |
| `UNAUTHORIZED` | 401 | header nahi / user inactive |
| `INVALID_TOKEN` | 401 | expired / tampered JWT |
| `INVALID_CREDENTIALS` | 401 | username ya password galat |
| `ACCOUNT_INACTIVE` | 403 | login par active=false |
| `FORBIDDEN` | 403 | role ya agency scope |
| `NOT_FOUND` | 404 | record nahi / route nahi |
| `CONFLICT` | 409 | duplicate code / duplicate user (ya Prisma P2002) |
| `ITEM_LOCKED` | 409 | **NAYA** — yeh article+type pehle se kisi active WO mein hai (Part 8.3b). Payload ke andar duplicate jora bhi yahi deta hai. |
| `PAYLOAD_TOO_LARGE` | 413 | body > 100kb |
| `INTERNAL_ERROR` | 500 | unhandled |

> ⚠️ **Ek gotcha: `agencies` module apne errors par `code` set nahi karta.**
> `agencies.service.js` ka `createHttpError(statusCode, message)` sirf do argument
> leta hai (baqi 4 modules teen lete hain: `statusCode, code, message`). Code set
> na hone se `errorHandler` ka `err.code || 'INTERNAL_ERROR'` chalta hai. Natija:
>
> ```jsonc
> // GET /api/v1/agencies/<ghalat-id>  → 404, lekin:
> { "error": { "code": "INTERNAL_ERROR", "message": "Agency not found" } }
> ```
>
> Status code sahi hai, `code` galat. Jo frontend `error.code` par branch karta
> hai woh agencies ke liye kaam nahi karega — sirf `message` par chalega.

## 12.3 — Prisma error codes jo handle hue hain

| Prisma | Matlab | Aapka response |
|--------|--------|----------------|
| `P2002` | Unique constraint toota | 409 CONFLICT |
| `P2025` | Record nahi mila (update/delete) | 404 NOT_FOUND |

Yeh controllers ke `handleError`/`handleControllerError` mein hain.
Yani DB khud aakhri defence hai — code ka check chook jaye to constraint pakad
leta hai, aur user ko phir bhi saaf message milta hai.

## 12.4 — Seed data (demo logins)

`npm run` se nahi, seedha: `node prisma/seed.js`

```
admin@skulogo.local       / Admin@12345     (admin, internal)
editor@skulogo.local      / Editor@12345    (editor, internal)
alpha.viewer@skulogo.local/ Agency@12345    (viewer, Creative Pixel Agency)
beta.viewer@skulogo.local / Agency@12345    (viewer, BrightWave Media)
```

> 🔴 **Yeh credentials ab login nahi karwa sakte.** Seed users ko **email** se
> banata hai (`prisma.user.upsert({ where: { email } })` aur `ensureUser({ email })`),
> par login ab **username** maangta hai aur schema mein `username` required hai.
> Do natije:
>
> - Naye schema ke saath `node prisma/seed.js` chalega hi nahi — Prisma
>   `username` ki kami par create reject karegi.
> - Jo rows purane seed se pehle se maujood hain, unka `username` khali hai, to
>   `findUserByUsername` unhein dhoond nahi payega → har login 401.
>
> Seed ko theek karne ke liye teen cheezein ek saath chahiye: username wali
> migration, `users` module mein `username` field, aur seed ke har
> `ensureUser`/`ensureAdmin` call mein `username`. Tab tak login ke liye user
> haath se banana padega (DB mein seedha, ya users module theek karne ke baad).

Seed ka tareeqa khud sikhane wala hai: woh `prisma.create` seedha nahi chalata,
balki **services ke zariye** data banata hai (`createNewArticle`,
`addShootItemToWorkOrder`, `updateShootItemById`...). Isliye seed data bhi un
hi gates se guzarta hai jin se asal requests. Agar koi rule tootta hai to seed
bhi fail ho jata hai — yani seed ek tarah ka test bhi hai.

Aakhir mein ek safety net bhi hai:
```js
for (const skuCode of Object.keys(articles))
  articles[skuCode] = await updateArticleById(articles[skuCode].id, {}, admin.id);
// khali {} bhejne se overallStatus dobara derive ho jaata hai
```

---

# PART 13 — PADHNE KA TAREEQA (practical)

## Naye feature ko samajhne ka order

```
1. routes.js      → URL kya hai, kaun aa sakta hai?
2. schema.js      → kya bhejna hai?
3. service.js     → asal kaam kya hota hai?     ← yahan sab se zyada waqt do
4. repository.js  → DB se kya aata hai?
5. controller.js  → sab se aakhir (sab se kam logic)
```

## Debug karne ka order

```
Response aaya hi nahi?     → CORS (env CORS_ORIGINS), server chal raha?
401 aa raha?               → token hai? expired? user active hai DB mein?
403 aa raha?               → role match? ya agencyId mismatch? (service log)
400 + VALIDATION?          → schema.js padho, details field dekho
400 + custom code?         → service.js ka gate padho (STEP_X_REQUIRED etc.)
404?                       → ID sahi? ya route order ka masla?
409?                       → @@unique / @unique kaunsa toota?
500?                       → server log dekho — message chhupa hua hai
Data ulta-sidha?           → repository ka select/include dekho
```

## Naya module banane ki recipe

```
1. prisma/schema.prisma mein model + relations + @@unique + @@index
2. npx prisma migrate dev --name add_<kuch>
3. src/modules/<name>/ banao:
     <name>.schema.js      → Zod (shape only)
     <name>.repository.js  → Prisma + shared select object
     <name>.service.js     → business rules (req/res kabhi nahi)
     <name>.controller.js  → parse → service → res (logic nahi)
     <name>.routes.js      → authenticate + authorize + handlers
4. src/routes/index.js mein router.use('/<name>', <name>Routes)
5. Error shape wahi rakho: { error: { code, message } }
```

---

# PART 14 — JO ABHI MOJOOD NAHI (imandari se)

Yeh jaanna bhi utna hi zaroori hai ke kya nahi hai:

### Sab se bara masla: SCHEMA aur MIGRATIONS alag ho chuke hain

`prisma/migrations/` ki aakhri migration **2026-12-08** ki hai. Uske baad
`schema.prisma` do baar badla hai, aur **ek bhi migration nahi bani**. Jo cheezein
sirf schema mein hain, DB mein nahi:

| Schema mein hai, migration mein nahi | Is par chalne wala code |
|---|---|
| table `agency_shoot_rates` | `findAgencyWithRatesById`, `upsertAgencyPriceList`, pura `work-orders-pricing.js` |
| table `agency_content_rates` | wahi, plus `ContentType.agencyRates` |
| `agencies.poc_name`, `poc_phone` | `agencySelect`, agencies create/update |
| `users.username` (NOT NULL, unique) | pura login ka raasta |
| `users.email` → nullable | ab `createUserSchema` bhi email optional maanta hai, par DB mein NOT NULL |
| `agencies.date_limit` 🆕 | har WO/item query ka `agency.select` |
| `work_orders.status` 🆕 | `syncWorkOrderSummary` ka `update` |
| `work_orders.total_quantity` 🆕 | wahi |
| `work_orders.total_amount` 🆕 | wahi |
| `social_work_order_items.qty` 🆕 | `createSocialItem`, totals ka pura hisaab |
| enum `ShootContentType` → `web_and_ai_shoot` 🆕 | har shoot item, rate card, eligibility |
| enum `QaStatus` / `SocialQaStatus` → `cancelled` 🆕 | **pura locking system** |

🆕 = is round (2026-12-28) mein add hua. Yani drift **5 columns aur 3 enum
tabdeeliyon se bara ho gaya hai**, aur ab ye koi chhoti baat nahi: `cancelled`
enum value DB mein na hone ka matlab hai ke **har item write `cancelled` wale
`where` clause par Postgres error dega**.

> **Enum ki ek khaas tanbeeh:** `ShootContentType` se `web_shoot` / `ai_shoot`
> **hatana** Postgres mein seedha nahi hota — `ALTER TYPE ... DROP VALUE` hai hi
> nahi. Raasta yeh hai: naya type banao → column ko `USING` ke saath cast karo →
> purana type `DROP` karo. Aur us se pehle maujooda rows ko `web_and_ai_shoot`
> par backfill karna hoga. Yeh migration haath se likhni padegi,
> `prisma migrate dev` ki generated SQL par aankh band kar ke bharosa na karein.

**Matlab:** fresh machine par `prisma migrate deploy` chala kar jo DB banegi, us par
agencies, work orders, items aur login — **sab SQL level par fail karenge**. Jo dev
DB chal rahi hai woh shayad `prisma db push` se bani thi, aur uska koi record nahi.

Theek karne ka tareeqa: `prisma migrate dev --create-only` → generated SQL **padhein**
(`username` ko `NOT NULL UNIQUE` ek hi step mein add nahi kiya ja sakta agar rows
pehle se hain — pehle nullable add karein, phir backfill, phir constraint) → commit
karein → scratch DB par `prisma migrate reset` chala kar app boot karke dekhein.

### Locking / totals ke naye khule sire (2026-12-28)

| Cheez | Haalat |
|-------|--------|
| **Lock ki race condition** | 🔴 `findActiveSocialItemLock` → `create` Read Committed ke tehat atomic **nahi** hai. Do concurrent request ek hi type do WO mein daal sakti hain. Hal: partial unique index `(article_id, content_type_id) WHERE qa_status <> 'cancelled'` (Part 8.3b). |
| **`cancelled` enum DB mein nahi** | 🔴 Migration nahi bani. Jab tak DB `db push` se sync na ho, har lock query Postgres par fail karegi. |
| **`calculateLineTotal` dead code** | 🟠 `work-orders-pricing.js` mein export hua, kisi ne import nahi kiya. Wahi math `syncWorkOrderSummary` ke andar dobara likha hua hai. |
| **Category switch par stale totals** | 🟠 `updateWorkOrderById` mein agency na badle to `syncWorkOrderSummary` chalta hi nahi, to sirf `category` badalne par totals purani family ke reh jaate hain (Part 8.3c). |
| **`work_orders.status` vs `qaStatus`** | 🟠 Do column, dono "haalat" batate hain, dono schema mein. `qaStatus` manual hai, `status` derived. Kisi ek ko retire karne ka faisla abhi baqi hai. |
| **Alias sirf agencies module mein** | 🟠 `web_shoot` / `ai_shoot` ka alias `agencies.schema.js` mein hai, par `work-orders.schema.js` / `shoot-items.schema.js` mein nahi — purana payload rate card par chalta hai, item par 400 deta hai (Part 3.4a). |
| **Eligible-articles ki JS filtering** | 🟠 4 query + memory mein filter + koi pagination nahi (Part 8.8). |

### Username switch ke adhoore sire

| Cheez | Haalat |
|-------|--------|
| **Username ki migration** | 🔴 Upar wali table dekhein — `username` column kisi migration mein nahi. |
| **`users` module** | ✅ **2026-12-28 par theek ho gaya** — `username` field, normalize, P2002/P2003 mapping, `publicUserSelect` mein `username`. (Part 3.3) |
| **`username` optional vs NOT NULL** | 🟠 Zod `.optional()` hai par DB `NOT NULL` — na bheja to Prisma required-field error → unmapped → 500. |
| **`prisma/seed.js`** | 🔴 Ab bhi email par chalta hai (`upsert({ where: { email } })`, `ensureUser({ email })`), naye schema ke saath fail karega (Part 12.4). |
| **`req.user.username`** | 🟠 `authenticate` middleware `username` select nahi karta, to login ke baad pura system ab bhi `email` carry karta hai. |
| **Frontend ka create-user form** | 🟠 `UsersPage.jsx` ka payload check karna baqi hai — backend ab `username` le sakta hai. |

### Purani kamiyan (abhi tak waise hi)

| Cheez | Haalat |
|-------|--------|
| **Pagination** | Koi list paginate nahi hoti. 10,000 articles aaye to sab ek saath. `take`/`skip` kahin nahi (`grep` se 0 natije). |
| **Rate limiting** | `express-rate-limit` package install hai par **kahin use nahi hua**. Login brute-force se khula hai. |
| **Refresh token** | Sirf 12-ghante ka access token. Expire hone par dobara login. |
| **`GET /auth/me`** | Frontend `authApi.me()` call karta hai par **backend par yeh route hai hi nahi** → 404 aayega. (`auth.repository.findUserById` is route ke liye taiyar pada hai, bas route/controller/service nahi.) |
| **`articleQaDone`** | Schema mein hai aur 5 queries isey select karti hain (work-orders, social-items), par **backend code mein koi isey likhta nahi** — iska likhne wala ek DB trigger tha jo kisi migration mein mojood nahi (dekho `ProjectStatus.md` §4.2). `articles.repository.articleSelect` ne ab isey select karna bhi chhod diya hai, to `GET /articles` ke response mein yeh field aati hi nahi. |
| **`delayed` status** | 🟡 Aadha hal ho gaya: `syncWorkOrderSummary` ab `work_orders.status` par `delayed` set karta hai, par **article** ka `deriveOverallStatus` ab bhi kabhi `delayed` nahi deta. |
| **`WorkOrder.qaStatus`** | Create par set hota hai, phir items aane ke baad kabhi reflect nahi karta — asal QA per-item hai. Naya `status` column yahi khala bharta hai (Part 3.3). |
| **Tests** | Sirf 2 files, 7 tests (sab pass — 2026-12-28 par `npx vitest run` se check kiya). Health + error format + validate middleware. Business logic (pricing, gates, derive, **locking**, totals, scoping) poori untested — aur locking is waqt system ka sab se nazuk rule hai. |
| **Articles ki agency scoping** | 🔴 Nahi hai — Part 5.3 ka warning box dekhein. |
| **Audit log** | `createdBy`/`updatedBy` hai, par "kya badla" ki history nahi. |
| **`validate` middleware** | 1 route par (auth), baqi 7 modules controller mein parse karte hain. |
| **Pricing duplication** | `resolveItemPrice` + `buildAgencyRateMaps` `work-orders-pricing.js` mein bhi hain **aur** `work-orders.service.js` (line 108, 118) mein dobara likhe hain. `calculateLineTotal` ka bhi yahi haal (upar dekhein). |
| **Shoot QA + step sync atomicity** | Do alag writes, ek transaction mein nahi. |
| **Lint** | ✅ **Saaf ho gaya** — `npm run lint` par 0 error. Woh bekaar `findAgencySummaryById` import hat gaya. 14 `no-console` warnings baqi hain (sab `seed.js` mein — wahan theek hai, eslint override chahiye). |
| **`strictRates` / `preserveManualPrices` items par** | `social-items.schema.js` aur `shoot-items.schema.js` mein yeh fields **hain hi nahi**, par service unhein `input.strictRates` / `input.preserveManualPrices` se padhti hai. Zod unknown keys chup chaap gira deta hai (`.strict()` nahi lagaya gaya), to item-level par yeh dono hamesha `undefined` → `false` rehte hain. Sirf work-order level par kaam karte hain. |

---

# EK SAFHE KA KHULASA

```
DB                PostgreSQL · 9 tables · Prisma · UUID keys · snake_case @map
LOGIN             username + password (email nahi — 2026-12-22 se)
IDENTITY          JWT (12h) → { sub, role, agencyId } → har request par DB verify
PERMISSION        role (authorize middleware) × agencyId (service scoping)
                  ⚠️ articles par scoping laga hi nahi — Part 5.3
VALIDATION        Zod — shape only (schema.js) · env bhi Zod se, fail-fast
BUSINESS          Service layer — step gates, rate cards, QA fields, derived status
DATA ACCESS       Repository — shared select/include · har function `tx = prisma`
                  default leta hai → wahi code transaction ke andar bhi chalta hai
ERROR             Har jagah { error: { code, message } } · 500 ka message chhupa
DERIVED           overallStatus (article) aur status/totalQuantity/totalAmount
                  (work order) — kabhi client se nahi, hamesha nikale jaate hain
GATES             Step 1 → shoot ka kaam · Step 6 → social ka kaam
LOCKING 🆕        Ek article + ek type = ek hi ACTIVE item, poore system mein.
                  cancelled = lock khula. Rule application mein hai, DB mein nahi.
SHOOT 🆕          web_shoot + ai_shoot ek ho gaye: `web_and_ai_shoot`.
                  Ek approve → article ke step 2 AUR 3 dono tick.
QTY 🆕            Social par qty (line total = qty × price) · shoot par nahi
PRICING           Agency rate card jeetta hai · strictRates = sakhti · null = tay nahi
QA                Per item (WO par nahi) · reject mein note lazmi · dono side saaf
                  · cancelled = soft delete with history
MAGIC LINK        Shoot approve → article step → overallStatus (apne aap)
                  Item write    → syncWorkOrderSummary → WO totals (apne aap)
RESPONSE          Named key (array nahi) · 200/201/400/401/403/404/409/413/500
🔴 SAB SE BARA    schema.prisma ↔ prisma/migrations alag hain (ab 2 table +
   MASLA          5 column + 3 enum tabdeeli). Fresh DB par kuch nahi chalega.
```

**Agar sirf ek cheez yaad rakhni ho:**

> Har request ek **funnel** se guzarti hai:
> *kaun ho* (authenticate) → *kya kar sakte ho* (authorize) → *shakal sahi hai*
> (Zod) → *rule allow karta hai* (service) → *DB* (repository) → *wapas ek hi
> shape mein* (controller).
>
> Har layer sirf apna sawal poochti hai. Isi liye system samajh aata hai,
> test ho sakta hai, aur badla ja sakta hai.

**Aur agar doosri cheez yaad rakhni ho (2026-12-28 se):**

> Ab har item write ke baad **do cheezein khud-ba-khud hoti hain**: lock ka
> hisaab (yeh type ab kisi aur ko mil sakta hai ya nahi) aur work order ke
> totals ka hisaab. Naya item-write ka raasta likhte waqt teen cheez zaroor
> dein, warna system chup chaap jhoot bolega:
>
> 1. `$transaction` ke andar lock check (`cancelled` ho to skip)
> 2. aakhir mein `syncWorkOrderSummary(workOrderId, tx)`
> 3. repository call par `tx` pass karna
