# SKU Logo Tracker — Backend Flow (First Principles)

> Yeh file aapke apne backend ko padh kar likhi gayi hai (`backend/src`, `backend/prisma`).
> Maqsad: aapko ek hi jagah par pura naqsha mile — DB se le kar HTTP response tak,
> har cheez kis se kyun judi hui hai.
>
> Padhne ka tareeqa: Part 1 → 3 concept banate hain, Part 4 → 7 code ka naqsha,
> Part 8 → 11 asal flows (end-to-end), Part 12 reference tables.
>
> **Aakhri baar code se milaya gaya: 2026-12-22** (commit `39c4e45`).
>
> Is round mein do baatein ahem hain:
>
> 1. **Login ab email ke bajaye `username` se hota hai** (Part 5.1), aur `users`
>    table ka shape badal gaya (Part 3.3). Yeh tabdeeli **sirf login ke raaste par
>    mukammal hai** — `users` module, seed aur `authenticate` abhi bhi email par
>    hain (Part 14).
> 2. **`schema.prisma` aur `prisma/migrations/` ek doosre se alag ho chuke hain.**
>    Aakhri migration 2026-12-08 ki hai; us ke baad do tables (rate cards) aur
>    chaar columns sirf schema mein add hue hain. Fresh DB par yeh code chalega hi
>    nahi. Yeh is waqt project ka sab se bara masla hai — Part 14 ka pehla section.
>
> Live database is baar reachable nahi tha (`127.0.0.1:5433` down), to jo baat
> sirf DB mein hai woh `ProjectStatus.md` ke 2026-12-09 wale check se li gayi hai —
> yahan aisi har baat par nishan laga hai.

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
      │ agencyId? │      │ agencyId    │   │ (web/ai price)  │  │ (per CT     │
      │ (null =   │      │ articleId   │   │                 │  │  price)     │
      │  internal)│      │ category    │   └─────────────────┘  └──┬──────────┘
      └───────────┘      └──────┬──────┘                          │ N:1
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
      │ qaStatus, postLink     │   │ size,color,price  │
      │ liveAt                 │   │ qaStatus          │
      └───────────┬────────────┘   └─────────┬─────────┘
                  │ N:1                      │ N:1
                  └────────────┬─────────────┘
                        ┌──────▼──────┐
                        │  articles   │  (SKU + 6 steps + overallStatus)
                        └─────────────┘
```

## 3.3 — Har table ka maqsad (aur uska "first principle")

### `agencies`
Bahar ka vendor. `active` flag hai — **delete nahi hota, deactivate hota hai**.
Kyun? Kyunki purane work orders usey reference karte hain; delete karne se tareekh
mit jaati. Isi liye `agencies.service.js` ka `deleteAgencyService` asal mein
`updateAgency(id, { active: false })` chalata hai.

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

> ⚠️ **Yeh tabdeeli abhi adhoori hai — char sire khule hain.** Code padhte waqt
> yeh zehn mein rakhein, warna "schema to username kehta hai, phir yeh email
> kyun?" par waqt zaya hoga:
>
> 1. **Migration bani hi nahi.** `prisma/migrations/` mein aakhri migration
>    2026-12-08 ki hai; `users` table abhi bhi `email TEXT NOT NULL UNIQUE` par
>    khadi hai aur `username` column **kisi migration mein nahi**. Yani fresh DB
>    par `prisma migrate deploy` chalane se jo DB banega usmein `username` hoga
>    hi nahi → login DB level par fail karega.
> 2. **`users` module abhi poora email-based hai.** `createUserSchema` mein
>    `username` field hai hi nahi, `users.service.createNewUser` sirf
>    `findByEmail` se duplicate check karta hai, aur `publicUserSelect` mein
>    `username` shaamil nahi. Matlab `POST /api/v1/users` se banne wale user ke
>    paas `username` hoga hi nahi — Prisma required field maang kar error degi.
> 3. **`authenticate` middleware `username` select nahi karta** — `req.user` mein
>    ab bhi `{ id, email, name, role, agencyId }` hai (Part 5.2).
> 4. **`prisma/seed.js` ab bhi email par chalta hai** (`user.upsert({ where: { email } })`,
>    `ensureUser({ email, ... })`) — yani seed naye schema ke saath nahi chalega.
>
> Sirf **login ka raasta** mukammal badla hai: `auth.schema.js` → `auth.service.js`
> → `auth.repository.findUserByUsername`. Frontend bhi wahi bhejta hai
> (`LoginPage.jsx` → `{ username, password }`), par `UsersPage.jsx` ka
> create-user form abhi bhi `email` bhejta hai.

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
workOrderCode  WO-A3F9K2  ← insaan ke padhne wala ID
category       social_media | web_shoot
articleId      ← "primary" article
agencyId       ← default agency
```

⚠️ **Yahan ek bada nukta hai** (`articles.repository.js` ke comments mein bhi
likha hai): Work order ka apna `qaStatus` field **items aane ke baad update nahi
hota**. Asal QA **per-item** hoti hai. Isi liye kisi article ki asal haalat
`WorkOrder.qaStatus` se nahi, uske **items** se nikali jaati hai.

### `social_work_order_items` / `shoot_work_order_items` — asal kaam
Yahi woh jagah hai jahan paisa aur QA rehta hai.

```
@@unique([workOrderId, articleId, contentTypeId])   ← social
@@unique([workOrderId, articleId, shootType])       ← shoot
```

Matlab: ek work order mein ek article ka ek Instagram Post do baar nahi aa sakta.
Yeh **database-level** guarantee hai — code bhool bhi jaye to DB rok dega
(Prisma `P2002` error → controller 409 CONFLICT bana deta hai).

**Item ke paas apna `agencyId` kyun hai jab work order ke paas pehle se hai?**
Kyunki ek work order ke andar alag-alag items alag agency ko di ja sakti hain.
Item ka `agencyId` default work order se aata hai, par baad mein badal sakta hai
(`social-items.service.js` ka comment isi ko explain karta hai).

## 3.4 — `onDelete` policies: kya hoga jab kuch mitaya jaye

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
  shootItems: [ { shootType:'web_shoot', size:'M', color:'Blue' } ]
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
   │   shootRateMap:   Map<'web_shoot'|'ai_shoot', rate>       │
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
   │ warna    → { qaApprovedAt: null, qaApprovedById: null }   │
   └───────────────────────────────────────────────────────────┘

4. createWorkOrder({ ...wo, shootItems: { create: [...] } })
   ↑ Prisma NESTED WRITE — work order + saare items EK transaction mein.
     Aap ko $transaction likhne ki zarurat nahi, Prisma khud karta hai.

5. 201 { workOrder: <pura object with article, agency, items> }
```

### `strictRates` ka matlab (business decision, code decision nahi)

```
strictRates: true   → "sirf rate card ki price chalegi. Agar enabled nahi,
                       to kaam hi mat banao." — paisa control
strictRates: false  → "rate card nahi to manual price le lo, woh bhi nahi
                       to null chhod do" — lachak
```

Frontend `workOrders.api.js` mein `switchAgency` default `strictRates: true`
bhejta hai — yani agency badalte waqt sakhti.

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
      │     nextPrice = resolveItemPrice({
      │       rate: nayi agency ka contentRateMap.get(item.contentTypeId),
      │       overridePrice: preserveManualPrices ? item.price : null,
      │       strict: strictRates
      │     })
      │     update({ agencyId: nayi, price: nextPrice })
      ├─ har shootItem: same, shootRateMap ke saath
      └─ return mukammal workOrder (dobara findUnique)
```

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
 8. LIVE LINK RULE:
      parsedLiveAt    = input.liveAt ? new Date(input.liveAt) : null
      effectiveLiveAt = parsedLiveAt ?? (input.postLink ? new Date() : null)
                        ↑ link diya par liveAt nahi → abhi live maan lo
      if (effectiveLiveAt && !input.postLink)
           → 400 LIVE_LINK_REQUIRED
 9. createSocialItem({...})
    DB @@unique(workOrderId, articleId, contentTypeId) → dobara → P2002 → 409
```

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
```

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

// syncArticleStepOnApproval:
//   shootType 'web_shoot' → flag 'step2WebShootReceived'
//   shootType 'ai_shoot'  → flag 'step3AiShootReceived'
//   await updateArticleById(articleId, { [flag]: true }, actorId)
//                           ↑ articles.service ka function!
```

**Yeh kya hua?** Agency ka shoot QA approve hote hi Article ka step 2/3 apne aap
tick ho jaata hai, aur `updateArticleById` chalne se `overallStatus` bhi
automatically recalculate ho jaata hai.

```
shoot item approve
      ↓
step2WebShootReceived = true  (+ uska timestamp)
      ↓
deriveOverallStatus() dobara chalta hai
      ↓
article.overallStatus 'pending' → shayad 'done'
```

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
      │    ├─ social-items → work-orders.repository (findAgencyWithRatesById)
      │    │                → work-orders-pricing
      │    └─ shoot-items  → work-orders.repository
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
| POST | `/api/v1/users` | admin | Naya user — 🔴 abhi toota hua (username field nahi, Part 14) |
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
| GET | `/api/v1/work-orders/social/eligible-articles` | sab | Step 6 wale SKUs |
| GET | `/api/v1/work-orders/webshoot/eligible-articles` | sab | Step 1 wale SKUs |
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
| `UNAUTHORIZED` | 401 | header nahi / user inactive |
| `INVALID_TOKEN` | 401 | expired / tampered JWT |
| `INVALID_CREDENTIALS` | 401 | username ya password galat |
| `ACCOUNT_INACTIVE` | 403 | login par active=false |
| `FORBIDDEN` | 403 | role ya agency scope |
| `NOT_FOUND` | 404 | record nahi / route nahi |
| `CONFLICT` | 409 | duplicate (ya Prisma P2002) |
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
| `users.email` → nullable | `createUserSchema` abhi bhi required maangta hai |

**Matlab:** fresh machine par `prisma migrate deploy` chala kar jo DB banegi, us par
agencies, work orders, items aur login — **sab SQL level par fail karenge**. Jo dev
DB chal rahi hai woh shayad `prisma db push` se bani thi, aur uska koi record nahi.

Theek karne ka tareeqa: `prisma migrate dev --create-only` → generated SQL **padhein**
(`username` ko `NOT NULL UNIQUE` ek hi step mein add nahi kiya ja sakta agar rows
pehle se hain — pehle nullable add karein, phir backfill, phir constraint) → commit
karein → scratch DB par `prisma migrate reset` chala kar app boot karke dekhein.

### Username switch ke adhoore sire (2026-12-22)

| Cheez | Haalat |
|-------|--------|
| **Username ki migration** | 🔴 Upar wali table dekhein — `username` column kisi migration mein nahi. |
| **`users` module** | 🔴 `createUserSchema`, `createNewUser`, `publicUserSelect` — teenon abhi email-only hain. `POST /api/v1/users` naya user bana hi nahi sakta (required `username` missing). |
| **`prisma/seed.js`** | 🔴 Email par chalta hai, naye schema ke saath fail karega (Part 12.4). |
| **`req.user.username`** | 🟠 `authenticate` middleware `username` select nahi karta, to login ke baad pura system ab bhi `email` carry karta hai. |
| **Frontend ka create-user form** | 🟠 `UsersPage.jsx` abhi `{ name, email, password, role }` bhejta hai — username ka field hai hi nahi. (Login wala form theek hai.) |

### Purani kamiyan (abhi tak waise hi)

| Cheez | Haalat |
|-------|--------|
| **Pagination** | Koi list paginate nahi hoti. 10,000 articles aaye to sab ek saath. `take`/`skip` kahin nahi (`grep` se 0 natije). |
| **Rate limiting** | `express-rate-limit` package install hai par **kahin use nahi hua**. Login brute-force se khula hai. |
| **Refresh token** | Sirf 12-ghante ka access token. Expire hone par dobara login. |
| **`GET /auth/me`** | Frontend `authApi.me()` call karta hai par **backend par yeh route hai hi nahi** → 404 aayega. (`auth.repository.findUserById` is route ke liye taiyar pada hai, bas route/controller/service nahi.) |
| **`articleQaDone`** | Schema mein hai aur 5 queries isey select karti hain (work-orders, social-items), par **backend code mein koi isey likhta nahi** — iska likhne wala ek DB trigger tha jo kisi migration mein mojood nahi (dekho `ProjectStatus.md` §4.2). `articles.repository.articleSelect` ne ab isey select karna bhi chhod diya hai, to `GET /articles` ke response mein yeh field aati hi nahi. |
| **`delayed` status** | Enum mein hai, `deriveOverallStatus` kabhi return nahi karta. |
| **`WorkOrder.qaStatus`** | Create par set hota hai, phir items aane ke baad kabhi reflect nahi karta — asal QA per-item hai. |
| **Tests** | Sirf 2 files, 7 tests (sab pass — 2026-12-22 par chala kar dekha). Health + error format + validate middleware. Business logic (pricing, gates, derive, scoping) poori untested. |
| **Articles ki agency scoping** | 🔴 Nahi hai — Part 5.3 ka warning box dekhein. |
| **Audit log** | `createdBy`/`updatedBy` hai, par "kya badla" ki history nahi. |
| **`validate` middleware** | 1 route par (auth), baqi 7 modules controller mein parse karte hain. |
| **Pricing duplication** | `resolveItemPrice` + `buildAgencyRateMaps` `work-orders-pricing.js` mein bhi hain **aur** `work-orders.service.js` mein dobara likhe hain. |
| **Shoot QA + step sync atomicity** | Do alag writes, ek transaction mein nahi. |
| **Lint saaf nahi** | `npm run lint` par **1 error**: `work-orders.service.js:6` mein `findAgencySummaryById` import hua par istemaal nahi hua (pricing `work-orders-pricing.js` mein shift hone ke baad bacha hua). Plus 14 `no-console` warnings (sab `seed.js` mein — wahan theek hai, eslint override chahiye). |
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
DATA ACCESS       Repository — shared select/include · $transaction jahan zaroori
ERROR             Har jagah { error: { code, message } } · 500 ka message chhupa
DERIVED           overallStatus kabhi client se nahi — hamesha steps se nikla
GATES             Step 1 → web shoot ka kaam · Step 6 → social ka kaam
PRICING           Agency rate card jeetta hai · strictRates = sakhti · null = tay nahi
QA                Per item (WO par nahi) · reject mein note lazmi · dono side saaf
MAGIC LINK        Shoot approve → article step → overallStatus (apne aap)
RESPONSE          Named key (array nahi) · 200/201/400/401/403/404/409/413/500
```

**Agar sirf ek cheez yaad rakhni ho:**

> Har request ek **funnel** se guzarti hai:
> *kaun ho* (authenticate) → *kya kar sakte ho* (authorize) → *shakal sahi hai*
> (Zod) → *rule allow karta hai* (service) → *DB* (repository) → *wapas ek hi
> shape mein* (controller).
>
> Har layer sirf apna sawal poochti hai. Isi liye system samajh aata hai,
> test ho sakta hai, aur badla ja sakta hai.
