# Backend Flow: how the boilerplate actually works

Plain-language walkthrough of the backend that exists **today**: the health-check boilerplate, plus the applied first migration. Built up from first principles. No unbuilt features are described here. Scope and rules live in `PRD.md` and `rules.md`; the contract lives in `ApiDesign.md`; this file explains the machinery those documents sit on top of.

Read this before adding your first module. Section 8 is the one part that is not obvious from the code, because migration `20261202090429_init_sku_tracker_sdd` put one business rule inside the database.

---

## 1. First principles: what a backend is

Strip everything away and a backend is one loop:

```
a request arrives  →  we decide what it means  →  we read or write data  →  we send a reply
```

Everything in `backend/src` exists to make one of those four steps **predictable**. Nothing more. If a file does not help one of those steps, it should not exist.

Four questions follow from the loop, and each one is answered by a specific part of the code:

| Question | Answered by |
|---|---|
| Who listens on the network? | `server.js` |
| What happens to every request, no matter the URL? | `app.js` |
| Which code handles *this* URL? | `routes/index.js` → a module |
| What happens when something goes wrong? | `middlewares/errorHandler.js` |

---

## 2. Startup: from `npm run dev` to a listening port

Starting the app is not "run the server". It is a chain of imports, and the order matters because each step refuses to continue if its own preconditions are not met.

```
npm run dev
   │
   ▼
src/server.js          the only file that touches the network
   │  imports
   ▼
src/app.js             builds the Express application (no port, no listening)
   │  imports
   ▼
src/config/env.js      reads .env, validates it, crashes if it is wrong
   │
   ▼
src/config/logger.js   configures pino using the validated env
   │
   ▼
src/config/db.js       creates one PrismaClient
   │
   ▼
src/routes/index.js    mounts the module routers
   │
   ▼
app.listen(env.port)   now the port is open
```

**Why env comes first.** `env.js` parses `process.env` through a zod schema and **throws on failure**:

```js
const parsed = schema.safeParse(process.env);
if (!parsed.success) throw new Error(`Invalid environment variables:\n${problems}`);
```

This is deliberate. A missing `DATABASE_URL` or a 10-character `JWT_SECRET` is a configuration bug, and a configuration bug should kill the process at second zero, loudly, on your machine — not surface at 2 a.m. as a confusing 500 in production. The rest of the code never reads `process.env`; it imports the clean `env` object and trusts it.

**Why `app.js` and `server.js` are separate.** `app.js` exports an Express app that is not listening on anything. That is what makes the integration tests possible — `supertest` drives the app object in memory, with no port and no running server:

```js
const res = await request(app).get('/api/v1/health');
```

`server.js` is the only file that knows about ports and signals. One file owns the network; everything else is just a function that turns a request into a response.

**Shutdown.** On `SIGINT` or `SIGTERM` (Ctrl+C locally, a pm2 restart on the VPS), `server.js` stops accepting new connections, lets in-flight requests finish, disconnects Prisma, then exits. Without this, a deploy can cut a request in half or leak database connections.

---

## 3. The request pipeline in `app.js`

Express runs middleware **in the order it is registered**. `app.js` is therefore not a list of settings — it is a pipeline, and the order is the design:

```
incoming HTTP request
   │
   ▼
1. pino-http      ─ assign a request id, start the timer, log the outcome
   ▼
2. helmet         ─ set security headers
   ▼
3. cors           ─ is this browser origin allowed? if not, stop here
   ▼
4. express.json   ─ parse the JSON body, max 100kb
   ▼
5. /api/v1 router ─ find the matching route, or fall through
   ▼
6. notFound       ─ nothing matched → make a 404 error
   ▼
7. errorHandler   ─ turn any error into the standard JSON error shape
   ▼
HTTP response
```

Why this order:

| Step | Reason it sits here |
|---|---|
| Logging first | It must see every request, including ones later steps reject. It wraps the whole pipeline, so it can also report the status code and duration at the end. |
| helmet and cors before parsing | A request from a disallowed origin should be refused before we spend memory parsing its body. |
| `limit: '100kb'` | An unbounded body parser is a free denial-of-service. Phase 1 sends small JSON, so 100kb is generous. |
| Routes in the middle | By the time a controller runs, the request is already logged, security-checked and parsed. Controllers can assume all of that. |
| `notFound` after the routes | It is only reachable when no route matched. That is exactly what "not found" means. |
| `errorHandler` last | Express treats a 4-argument middleware as the error channel. Registering it last means every error raised anywhere above lands in one place. |

Two details in the logging config worth knowing: health-check URLs are excluded from automatic logging (`autoLogging.ignore`), because an uptime monitor hitting `/health` every 10 seconds would otherwise drown the log; and `Authorization` and `Cookie` headers are redacted in `logger.js`, so tokens never reach disk.

---

## 4. The four layers inside a module

Routes, controllers, services and repositories are not ceremony. They exist because a request mixes four different kinds of concern, and mixing them in one function is what makes a backend unmaintainable. Each layer knows about the one below it and nothing about the one above.

| Layer | Job | Knows about `req`/`res`? | Knows about the database? |
|---|---|---|---|
| `*.routes.js` | map method + path to a controller, attach middleware | — | no |
| `*.controller.js` | read the request, call **one** service function, send the reply | yes | no |
| `*.service.js` | all business rules, transactions, audit | **no** | only through the repository |
| `*.repository.js` | Prisma queries, nothing else | no | yes |

The payoff: business rules live in plain functions that take values and return values. A rule test needs no HTTP server and no mocked `req`. And a query can be rewritten without a rule changing.

The health module is the reference implementation, four tiny files:

```
GET /api/v1/health/ready
   │
   ▼ health.routes.js      router.get('/ready', controller.ready)
   │
   ▼ health.controller.js  calls service.getReadiness()
   │                       picks the status code: 200 if ok, 503 if not
   │
   ▼ health.service.js     times the ping, reads uptime and memory,
   │                       decides 'ok' vs 'degraded'
   │
   ▼ health.repository.js  runs SELECT 1 through prisma
```

Note how the decision — *is a dead database "degraded"?* — lives in the service, and the translation of that decision into an HTTP status code lives in the controller. That split is the whole point.

**Liveness vs readiness**, since the two endpoints look alike:

| Endpoint | Question | Touches the database? |
|---|---|---|
| `GET /api/v1/health` | Is the process alive? | no |
| `GET /api/v1/health/ready` | Can it actually serve traffic? | yes |

A process can be alive but unable to work. Separating the two means a monitor can restart a hung process without restarting a healthy one that is merely waiting on Postgres.

---

## 5. Routing: how a URL finds its module

Mounting happens in two hops, so no file holds the full URL string.

```js
// app.js
app.use('/api/v1', routes);

// routes/index.js
router.use('/health', healthRoutes);

// modules/health/health.routes.js
router.get('/ready', controller.ready);
```

`/api/v1` + `/health` + `/ready` = `/api/v1/health/ready`.

Each hop owns one segment. The version prefix is set once; a module never knows or cares that it lives under `/api/v1`, so moving to `/api/v2` is a one-line change. Adding a module is also one line in `routes/index.js` — which is why `routes/index.js` is called out in the TRD as a shared file, changed in small pull requests.

---

## 6. Validation: the boundary where untrusted input stops

Everything arriving over HTTP is untrusted: body, query string, URL parameters. Rather than checking it in every controller, it is checked once at the edge, declaratively.

`validate.js` takes zod schemas per request part and returns a middleware:

```js
router.post('/', validate({ body: createArticleSchema }), controller.create);
```

Three design choices in it:

1. **It checks `params`, `query` and `body` and collects *all* problems**, then reports them together. One round trip tells the frontend everything that is wrong, instead of fixing one field at a time.
2. **Cleaned data goes on `req.validated`**, not back onto `req.body`. Using `req.validated.body` is a visible promise that the value passed through the schema. Reading `req.body` means you are reading raw input — which should now look wrong in review.
3. **A failure calls `next(new AppError(..., 400, 'VALIDATION'))`** rather than responding itself. Only one place in the codebase formats errors.

Schemas use `.strict()`, so unknown fields are rejected instead of silently ignored. That is the `ApiDesign.md` convention "unknown fields → 400 VALIDATION", and it catches a frontend typo like `skuCode` vs `sku_code` immediately instead of dropping the value.

Where validation stops and rules begin: validation answers *is this well-formed?* (a uuid, a non-empty string, a value in the enum). Business rules answer *is this allowed right now?* (step 4 needs steps 2 and 3 done). The first is zod in a schema file; the second is code in a service. Keeping them apart is why `rules.md` can be read as a checklist against the service layer.

---

## 7. Errors: one path, one shape

Any layer can fail. Without a convention, each failure invents its own status code and JSON body, and the frontend ends up guessing.

The convention is two pieces. First, a tiny error class that carries the HTTP meaning with the error:

```js
new AppError('Step 4 requires steps 2 and 3', 409, 'STEP_PREVIOUS_NOT_DONE');
```

Second, one handler that is the **only** place a response body is written for a failure. The flow:

```
service throws AppError                 ─┐
controller catches and calls next(err)   │
notFound calls next(AppError 404)        ├─►  errorHandler  ─►  { error: { code, message } }
express.json throws on bad JSON          │
an unexpected bug throws TypeError      ─┘
```

`errorHandler` applies four rules:

| Situation | Response |
|---|---|
| Malformed JSON (`entity.parse.failed`) | 400 `VALIDATION` |
| Body over 100kb (`entity.too.large`) | 413 `PAYLOAD_TOO_LARGE` |
| An `AppError` | its own `statusCode` and `code`, its own message |
| Anything else | 500 `INTERNAL_ERROR`, message "Something went wrong", full error logged |

The 500 case is the important one. A real message like `invalid input syntax for type uuid` leaks schema and library details to anyone probing the API, so the client gets a generic sentence while the stack trace goes to the log with the request id. You lose nothing in debugging and give away nothing to an attacker.

`code` is a stable machine-readable string; `message` is for humans. The frontend branches on `code`. Codes are listed in `rules.md` section 9, which is what makes them a contract instead of strings invented per endpoint.

Async controllers must wrap their service call in `try/catch` and call `next(err)` — Express does not catch a rejected promise for you. The health controller shows the pattern.

---

## 8. Database access

```
service  ──►  repository  ──►  prisma (src/config/db.js)  ──►  PostgreSQL
```

`db.js` exports a single `PrismaClient`. One instance per process, because each one owns a connection pool; creating clients per request would exhaust Postgres connections. It is imported, never constructed elsewhere.

Only repositories import `prisma`. That single constraint is what makes the layering real rather than aspirational: if a service file imports `prisma`, the boundary has been crossed and you can see it in the import list during review.

Transactions belong to the service, because only the service knows which steps must succeed or fail together. The service opens `prisma.$transaction(async (tx) => ...)` and passes `tx` down to repository functions, so the repository stays a dumb query runner either way.

`prisma/schema.prisma` now declares the real models. Migration `20261202090429_init_sku_tracker_sdd` is applied and created four tables — `agencies`, `users`, `articles`, `work_orders` — four enums, and one thing Prisma knows nothing about.

### The part of the backend that is not in the backend

The migration ends with raw SQL that installs a trigger:

```
UPDATE work_orders SET qa_status = 'approved' ...
   │
   ▼  Postgres fires trg_work_orders_qa_approval_sync (AFTER UPDATE OF qa_status)
   │
   ▼  UPDATE articles SET step_2_web_shoot_received = TRUE, ... (same transaction)
```

This is worth stopping on, because it breaks the pattern the rest of this document describes. Every other rule is a JavaScript function you can read, test and step through. This one is a database object. Nothing in `schema.prisma`, in any service, or in any import list hints that it exists — a developer who reads only the code will conclude that nothing sets steps 2 and 3, because nothing in the code does.

Why it was done this way: the write then cannot be bypassed. Not by a second client, not by a script, not by someone running `psql`. The old design put this rule in a service and guarded it with a convention; a trigger makes it structural.

What it costs: three things you have to know rather than discover.

1. **The approve service must not write steps 2 or 3.** It updates `qa_status` and lets the trigger do the rest. If it also wrote the step, the two writes would race over the timestamp.
2. **It must re-read the article after its own update** to see the new step, because the trigger's write happened inside the same transaction but not inside the same Prisma call.
3. **It must recompute `articles.overall_status` itself**, because the trigger does not. The column is stored, so forgetting this leaves the tracker showing a stale status with no error anywhere.

`Database.md` section 7 is the full description, including the five things the trigger does not do. Read it before writing the work order module, not after.

The general principle: when a rule lives in the database, the documentation is the only place a reader can find out. That is why the rule is written down in three places (`Database.md`, `rules.md` QA-3 to QA-5, and `Agents.md` H1) rather than one.

---

## 9. Configuration and secrets

| File | Role |
|---|---|
| `.env` | real values for this machine; git-ignored, never committed |
| `.env.example` | the list of required keys with safe placeholders; committed |
| `src/config/env.js` | the schema, the defaults, and the crash on invalid input |

The rule: add a key to the zod schema and to `.env.example` in the same commit. The schema makes it required; the example tells the next developer it exists. `env.js` is the only file that reads `process.env`, so the set of settings the app has is one file you can read top to bottom.

`CORS_ORIGINS` is a comma-separated string in the file and becomes an array in `env`. When the list is empty, `app.js` passes `origin: false` to cors — which denies all cross-origin browser requests rather than quietly allowing everything. Forgetting to configure it fails closed.

---

## 10. Testing

```
tests/
├─ unit/          one piece in isolation        (validate.test.js)
└─ integration/   the real app over HTTP        (app.test.js)
```

`vitest.config.js` sets `NODE_ENV`, `DATABASE_URL`, `JWT_SECRET` and `LOG_LEVEL` for the test run. Two reasons: `env.js` would otherwise refuse to load at all, and the override guarantees a test can never point at your development database. `LOG_LEVEL=silent` keeps the output readable.

The integration test asserts the *contract*, not just the happy path — unknown route gives 404 `NOT_FOUND`, bad JSON gives 400 `VALIDATION`. Those tests are what stop the error shape from drifting as modules are added.

Unit tests mount a throwaway Express app around the one middleware under test. No database, no server, milliseconds to run.

---

## 11. Adding a module: the mechanical steps

The boilerplate exists so that this list is short and never involves touching `app.js`.

1. Create `src/modules/<name>` with five files: `*.routes.js`, `*.controller.js`, `*.service.js`, `*.repository.js`, `*.schema.js`.
2. Write the zod schemas in `*.schema.js` (`.strict()`, one per endpoint).
3. Write the queries in `*.repository.js` — Prisma calls only, no `if` that encodes a rule.
4. Write the rules in `*.service.js`, throwing `AppError` with the code from `rules.md`. No `req`, no `res`.
5. Write thin controllers: read `req.validated`, call one service function, send `{ data }`. Wrap async calls in `try/catch` with `next(err)`.
6. Wire the paths in `*.routes.js` with `validate(...)` and the auth middleware.
7. Add one line to `src/routes/index.js`.
8. Add unit tests per `rules.md` ID, plus an integration test for each endpoint.

If the module touches an article step or a QA decision, two more:

9. Import step order, column names and `overallStatusFor` from `src/rules/steps.js`. Do not spell `step_2_web_shoot_received` anywhere else.
10. Add the trigger tests from `TRD.md` section 10. They need a real PostgreSQL; a mocked Prisma client passes while production fails.

Checks before you push: `npm run lint`, `npm test`, `npm run format`.

---

## 12. The non-negotiables

Each one exists because its absence causes a specific, familiar class of bug:

| Rule | What it prevents |
|---|---|
| Only `env.js` reads `process.env` | settings scattered across files, missing config found in production |
| Only repositories import `prisma` | business rules buried in queries, rules that cannot be unit tested |
| Services never touch `req` or `res` | untestable rules, logic duplicated across endpoints |
| Errors only through `AppError` + `errorHandler` | inconsistent error bodies, leaked internals, a guessing frontend |
| Input only through `validate` + `req.validated` | unvalidated input reaching the database |
| New env key → schema **and** `.env.example` together | a teammate's checkout that will not start |
| `routes/index.js` changes stay one line | constant merge conflicts between two developers |
| Only `src/rules/steps.js` names a step column or computes the overall status | the stored `overall_status` drifting from the step booleans, one write path at a time |
| Nothing but the trigger writes steps 2 and 3 | an approval that sets a step twice, with two different timestamps |
| Every write that changes a step recomputes `overall_status` in the same transaction | a tracker that shows "In progress" for a finished article, with no error to notice |

---

## Related documents

| File | Covers |
|---|---|
| `PRD.md` | what is being built and why |
| `TRD.md` | stack, versions, folder structure, security, deployment |
| `ApiDesign.md` | every endpoint, request and response shape |
| `rules.md` | business rules and error codes, by ID |
| `Database.md` | tables, relations, and the QA-approval trigger (section 7) |
| `schema.prisma` | a read-only mirror of the backend's Prisma schema |
| `Implementation Plan.md` | build order and module ownership |
| `UI-UX Design.md` | screens, components and copy |
