# Security Audit — Milk Distribution (repository root)

> **Historical record (2026-12-15).** This file describes the code on 2026-12-09.
> Later changes supersede parts of it: C1 (Swagger only with
> `ENABLE_SWAGGER=true`; refresh cookie Secure by default), C9a (`/health/ready`
> checks only the database and returns only a status; no Redis client), C9b
> (`GET /api` and `AppController` removed), C6 (roles fixed to `ADMIN` and
> `EMPLOYEE`; role write routes removed), and G2 (`JwtStrategy` removed;
> `JwtAuthGuard` re-reads the user). See `docs/DECISION_REGISTER_IMPLEMENTATION.md`
> for current behavior.

Date: 2026-12-09
Scope: `server/` (NestJS API) and `client/` (React + Electron shell), whole repository.
Source ref: commit `e90c1f8`, worktree dirty (many uncommitted edits).
Companion: `server/SECURITY_AUDIT.md` (earlier server-only run, same day). Its three fixes were re-checked in this run and are still in the source.

Method: source reading of the entry surfaces, guards, filters, pipes, bootstrap,
configuration, auth, raw SQL, pagination limits, seed/export scripts, the Electron
main and preload scripts, the renderer HTTP client and storage. One local git
check. No server, database, test suite or build was run. No source file was changed.

**Result: no high or critical vulnerability found.** One low issue is confirmed
from source. Two items need one deployment fact before they can be rated. The
prior three findings are fixed and verified. Findings 1 and 2 were fixed on
2026-12-09 (see the Applied notes); the server typecheck passes.

---

## Confirmed findings

### 1. Low — the unauthenticated readiness probe opens a new Redis connection on every call

**Evidence**

- `server/src/health/health.controller.ts:18-38` — `GET /api/health/ready` is
  public. It has no `@Throttle`, so the global limit applies.
- `server/src/health/health.controller.ts:40-71` — each call runs `SELECT 1`
  against PostgreSQL and builds a new `ioredis` client, connects, pings, then
  disconnects.
- `server/src/app.module.ts:64-68` — the global limit is 300 requests per 60 s.

**Boundary and result.** The lower-trust principal is an anonymous client. One
IP can make about 300 calls per minute. Each call opens a TCP connection to
Redis and a database query, so the probe amplifies one cheap HTTP request into
two backend connections. This is availability pressure on shared services, not
disclosure. The impact is small because the limit holds and the calls are
cheap, so the severity is low.

**Applied on 2026-12-09, later superseded by C9a (2026-12-15).** The readiness
route has `@Throttle({ default: { limit: 30, ttl: 60000 } })`. It now checks only
the database with `SELECT 1` and keeps no Redis client. A down Redis does not
affect it, and the 503 body is `{ status: 'not_ready', requestId }`.

### 2. Informational — the database export writes password and token hashes to a plain file

**Evidence**

- `server/scripts/export-database.ts:265-286` — dumps every row of every table
  to `database-snapshot.md` in the working directory.
- The dump includes `users.password` (bcrypt hashes), `users.email`,
  `refresh_token.token_hash`, and all business data.
- `server/.gitignore:64` now has `/database-snapshot.md`; `git check-ignore`
  confirms the file is ignored. This was fixed in the prior run and still holds.

**Result.** The file no longer reaches git, but it is still an unencrypted copy
of every credential hash on the operator's disk, and the script has no warning
or confirmation step. The prior report already recommends masking those
columns; this run confirms the exposure is still present.

**Applied.** `export-database.ts` now prints `[redacted]` for
`users.password` and `refresh_token.token_hash`, and for any non-null value in a
column named in `SENSITIVE_COLUMNS`. The rest of the dump is unchanged. The
production guard is still recommended but was not part of this fix.

---

## Needs validation (one deployment fact decides each)

### 3. Behind a reverse proxy, all anonymous clients share one rate-limit bucket

**Evidence**

- `server/src/main.ts:25` — `set('trust proxy', …)` is still set.
- `server/src/common/guards/user-throttler.guard.ts:45-52` — after the prior
  fix, an unauthenticated request is keyed on
  `req.socket.remoteAddress`, not `req.ip`.
- `server/src/modules/transactions/auth/auth.controller.ts:40` — login is
  limited to 20 per minute for that key.
- `server/src/app.module.ts:64-68` — every other route shares one 300/minute
  bucket for that key.

**The boundary.** If the API is reached through a reverse proxy (the common
deployment, and the reason `trust proxy` is set), every client arrives from the
proxy's socket address. Then all staff share one login bucket of 20 per minute
and one global bucket of 300 per minute. An anonymous attacker who sends 20
login requests each minute blocks every real sign-in, and 300 requests each
minute blocks the whole API for everyone. This is a denial of service with a
real consequence, but only when the proxy deployment is real.

**Missing fact.** Does a proxy front the API, and does it bind the port to
loopback only?

**Smallest fix.** Read the client address only from a configured trusted proxy
list (for example `app.set('trust proxy', ['10.0.0.5'])` plus a per-client
`X-Forwarded-For` parser with a hop limit), or keep socket keying but split the
buckets: a per-username login counter in addition to the per-IP one, and a
separate, higher global bucket. Add a test with two different
`X-Forwarded-For` values through a trusted proxy.

### 4. `NODE_ENV` still defaults to `development` (carried from the prior run)

**Evidence**

- `server/src/config/env.validation.ts:4-6` — `NODE_ENV` defaults to
  `development`.
- `server/src/main.ts:57-60` — Swagger is served at `/api/docs` with no
  authentication unless `NODE_ENV=production` or `ENABLE_SWAGGER=true`.
- `server/src/modules/transactions/auth/auth-cookie.service.ts:81-101` — the
  refresh cookie is `Secure` only when `NODE_ENV=production` (or the env flag
  is set).

**Missing fact.** Does the production start command always set
`NODE_ENV=production`? If it does not, the API docs are public and the refresh
cookie can travel over plain HTTP.

**Smallest fix.** Make `NODE_ENV` required (no default) in the Joi schema, and
add a boot check that rejects `SECRET` shorter than 32 bytes.

### 5. JWT `SECRET` strength is not checked

`server/src/config/env.validation.ts:17` requires `SECRET` to exist but sets no
minimum length. `server/src/modules/transactions/auth/jwt.strategy.ts:31-36`
uses it as the only signature key, and the strategy has no `issuer` or
`audience`. With one issuer and one audience this has no effect. A short or
reused secret would allow token forgery, which is a high impact. Check the
deployed value's length and origin. Fix: `SECRET: Joi.string().min(32).required()`
and add `issuer`/`audience` if another service ever shares the key.

---

## Verified controls (no action needed)

### Authentication and sessions

- Login compares against a dummy bcrypt hash for unknown users, so response
  timing does not reveal valid usernames (`auth.service.ts:41-50`). bcrypt cost
  is 10.
- Access tokens last 15 minutes by default. On every request the strategy
  reloads the user and re-reads the role from the database
  (`jwt.strategy.ts:41-55`), so deactivation and role changes take effect at
  once, and a forged `role` claim in an otherwise valid token has no effect.
  This is also covered by tests (`paper.scenario.revision4.spec.ts:1102-1118`).
- Refresh tokens are 64 random bytes, stored as SHA-256 hashes, rotated with an
  atomic claim, and re-use revokes all sessions for the user
  (`auth.service.ts:60-105`, `refresh-token.repository.ts:40-47`).
- The refresh token lives only in an `httpOnly` cookie scoped to `/api/auth`,
  never in a response body. `refresh` and `logout` also check `Origin` against
  `CORS_ORIGINS` (`auth-cookie.service.ts:66-78`).
- Password change or deactivation revokes all refresh tokens
  (`users.repository.ts:85-106`, `users.service.ts:98-106`).
- The renderer keeps the access token in memory only and drops legacy persisted
  tokens (`client/src/features/auth/store/authStore.ts:10,69-94`). The HTTP
  client refreshes through a cookie, coalesces concurrent 401s and uses the
  browser lock so two tabs do not race the rotation
  (`client/src/shared/api/http.ts:45-145`).

### Authorization

- 40 of 41 controllers declare `@UseGuards(JwtAuthGuard, RolesGuard)`. The
  exception is `HealthController`, which is public by design. `AuthController`
  guards its private routes only.
- `RolesGuard` denies when no `@Roles` metadata exists, so a missing annotation
  fails closed (`roles.guard.ts:27-31`).
- The role names `ADMIN` and `EMPLOYEE` cannot be renamed or deleted
  (`roles.service.ts:12,44-74`). The last active administrator cannot be demoted,
  deactivated or deleted (`users.service.ts:74-85,113-129`).
- User deletion is refused when the user appears in an audit log, purchase
  sign-off or void record, so history stays attributable.
- ADMIN-only operations are enforced at the route and again in the service:
  purchase `purgeAll`, tray re-evaluation and rate recalculation
  (`purchase.controller.ts:56-59`), client-tray reconciliation and range
  recalculation (`client-trays.controller.ts:61,81`), paper finalize, reopen,
  revert, void, backfill, audit export and propagation retry/dismiss
  (`paper.controller.ts`).
- `GET /users`, `POST /users`, `PATCH /users/:id` and the role routes are
  class-level `@Roles('ADMIN')`. `UsersRepository` selects an explicit field
  list, so password hashes are never returned by the API
  (`users.repository.ts:11-26`).

### Input, SQL and output

- Pagination limits are clamped in the service (`paper.service.ts:906-919`,
  `1115`; problems list caps at 200, audit at 500).
- Every raw statement uses `Prisma.sql` parameters. The one identifier
  interpolation (`collections.repository.ts:140`) takes a closed union type
  (`AmountColumn`), never request text. Sort order comes from fixed enums.
- CSV cells that start with `= + - @`, tab or CR are quoted, so a spreadsheet
  does not run them as formulas.
- The global pipe uses `whitelist` and `forbidNonWhitelisted`; id paths use a
  strict integer pipe; dates use a strict calendar parser
  (`paper-date.util.ts:6-25`).
- 500 responses return `Internal server error` only; Prisma details stay in the
  server log (`all-exceptions.filter.ts:96-140`). `x-request-id` is validated by
  a strict character set before it is echoed.

### Renderer and Electron

- `client/electron/preload.ts:4-6` exposes three explicit channel allowlists
  through `contextBridge` and strips the IPC event object from listeners. No
  `ipcMain` handler exists for the invoke channels, so they have no effect.
- `client/electron/main.ts:136-142` sets no `nodeIntegration` and no
  `contextIsolation: false`; Electron 44 defaults are `contextIsolation: true`,
  `nodeIntegration: false`, `sandbox: true`.
- No renderer code calls `eval`, `new Function`, `innerHTML`,
  `dangerouslySetInnerHTML` with request data, or `shell.openExternal`. The one
  `dangerouslySetInnerHTML` (`chart.tsx:92`) writes CSS variables built from a
  developer-supplied chart config, not server data.
- No renderer code reads or writes an access or refresh token in
  `localStorage`; only the display user and a session hint are persisted.
- The backend subprocess is spawned with a fixed argument list
  (`main.ts:36-58`), not a shell string, so there is no argument injection.

### Repository hygiene

- `server/.env`, `client/.env`, `server/.env.test.local` and
  `server/prisma/schema.prisma.backup` are all git-ignored; no key, token, PEM
  file, environment file or database snapshot is tracked (`git ls-files`
  checked). `server/database-snapshot.md` is ignored by an anchored rule.
- The seed script refuses `NODE_ENV=production`, requires `SEED_CONFIRM=1` and
  reads the password from `SEED_PASSWORD` (`server/prisma/seed.ts:13-30`).
- No server code uses `child_process`, `eval`, `new Function` or writes files
  at request time. No upload handler or multipart route exists, although
  `multer` is a dependency.

---

## Hardening notes (not findings)

- `client/index.html` has no Content-Security-Policy meta tag and
  `client/electron/main.ts` does not set a `will-navigate` or
  `setWindowOpenHandler` restriction. With local content, context isolation and
  a narrow preload bridge, this is defense in depth. Add a strict CSP
  (`default-src 'self'; connect-src 'self' <api origin>`) before the app loads
  any remote content.
- `electron-builder.json5` still has the template values `YourAppID` and
  `YourAppName`, and production builds do not start the API
  (`client/electron/main.ts:165-172` starts it in development only). Confirm the
  release process separately.
- `server/src/common/crud/base.service.ts`, `base.repository.ts`,
  `common/pagination/index.ts`, `pagination.types.ts` and
  `client/src/shared/components/Grid/AgGrid.tsx` are 0-byte stub files. Nothing
  imports them, so they are dead files, not a security issue. The build was not
  run in this audit.
- Login has no per-account lockout. bcrypt cost 10 is the only bound besides the
  IP limit. A per-username counter would make password spraying visible.

---

## Coverage of this run

Read in full or in the relevant part: `server/src/main.ts`, `app.module.ts`,
`app.controller.ts`, `config/env.validation.ts`, `health/`, the auth module
(controller, service, cookie, strategy, guard, roles guard, refresh-token
repository), `common/guards/user-throttler.guard.ts`, `common/filters/`,
`common/middleware/request-id.middleware.ts`, `common/pipes/`, `common/dto/`,
`common/crud/`, `lib/pg-adapter.ts`, `prisma/prisma.service.ts`,
`masters/administration/users` and `roles` (controller, service, repository,
DTOs), `masters/clients/clients`, the reports module (both controllers, the
client-statement service and repository, DTOs), `transactions/paper` controller
and repository limits, `transactions/distributor-transfer`,
`transactions/cash-settlement` controller, `transactions/collections`
repository, `prisma/seed.ts`, `scripts/export-database.ts` (tail),
`client/electron/main.ts`, `client/electron/preload.ts`, `client/index.html`,
`client/vite.config.ts`, `client/electron-builder.json5`, the renderer auth
store, HTTP client, router, guards, providers, error mapper, chart component and
CSV download path. All controllers were checked for their guard and role
annotations. `git ls-files` and `git check-ignore` were run for tracked secrets.

Not reviewed in depth: the business rules inside the 30 master CRUD modules
beyond their guards, DTOs and write patterns; the SQL text inside the 99
migrations; the transaction, purchase, orders, client-tray, dairy-tray and
propagation services beyond their access checks and SQL construction; most
feature modules of the renderer; the real proxy, TLS, database and Redis
configuration. No test suite, build, live server or database was run, so every
result here is from source reading.

Read this as a partial, point-in-time review of one commit, not as proof that
the application has no other defects.

---

# Security Audit, run 3 — 2026-12-11 (re-audit)

Scope: whole repository (`server/` and `client/`).
Source ref: commit `e90c1f8`, worktree dirty (the pricing/GST edits are not committed).

Method: source reading. This run re-checked the run-2 fixes and hunted again in
the auth, guard, pipe, filter, raw-SQL, report, CSV, export, Electron and
configuration paths. A local `npm ci` was run in `server/` so the typecheck
could run.

**Result: no critical or high vulnerability found in the source.** One new low
issue is confirmed. Three items still need one deployment fact each. The three
fixes from run 2 are present in the source.

No target process, server, database or browser was run. This machine has no OS
sandbox with network and process limits, so the source was not executed. This
report is a source review, not a penetration test.

---

## Confirmed finding (new)

### 6. Low — the login route sets the refresh cookie without checking `Origin`

**Evidence**

- `server/src/modules/transactions/auth/auth.controller.ts:36-52` —
  `POST /api/auth/login` writes the refresh cookie through
  `this.cookies.set(res, refreshToken)`.
- The same file calls `assertTrustedOrigin` in `refresh` (line 65) and `logout`
  (line 86), but not in `login`.
- `server/src/modules/transactions/auth/auth-cookie.service.ts:72-78` and
  `91-104` — the check allows a missing `Origin` and the `CORS_ORIGINS` list;
  the cookie is `httpOnly`, `SameSite=Lax`, path `/api/auth`.

**Boundary and result.** A browser accepts `Set-Cookie` from a cross-site form
POST, and `SameSite=Lax` does not stop that. An attacker who holds a valid
account can post a form to `/api/auth/login` with the attacker's credentials.
The victim's browser then stores the attacker's refresh cookie. The victim's
next visit runs in the attacker's account, so the work the victim enters is
recorded in the attacker's account. The attacker cannot read the victim's own
data, and needs a valid account and a signed-out victim, so the impact is low.
The other two cookie routes already close this gap.

**Smallest fix.** Call `this.cookies.assertTrustedOrigin(req)` at the start of
`login`, exactly as `refresh` and `logout` do. Add one test: a login with an
`Origin` outside `CORS_ORIGINS` must answer 403 and must not set the cookie.

**Applied (2026-12-11).** `auth.controller.ts:41-49` now takes `@Req()` and
calls `assertTrustedOrigin` before the password check. The new case in
`auth.scenario.session.spec.ts` sends `Origin: http://evil.test` and expects
403, the message `Untrusted origin`, no `set-cookie` header and no refresh-token
row; it also checks that `Origin: http://localhost:5173` still answers 200 with
a cookie. `npx tsc --noEmit` passes, and the file runs 22 tests, all passing.
---

## Needs validation (one deployment fact decides each; carried from run 2)

### 3. Behind a reverse proxy, all clients share one rate-limit bucket

`server/src/main.ts:25` sets `trust proxy`, but
`server/src/common/guards/user-throttler.guard.ts` keys an anonymous caller on
`req.socket.remoteAddress`. Behind a proxy every caller has the proxy address,
so the login limit of 20/min (`auth.controller.ts:40`) and the global limit of
300/min (`app.module.ts:66-67`) become one shared bucket. An anonymous attacker
can then block every sign-in. The same file shows the login comment assumes a
shared office NAT, so the design accepts shared buckets on purpose. Missing
fact: is a proxy in front of the API? Smallest fix: key authenticated traffic
by `user.<id>` (already done) and add a per-username login counter, or trust a
fixed proxy address list.

### 4. `NODE_ENV` still defaults to `development`

`server/src/config/env.validation.ts:4-6` defaults `NODE_ENV`.
`server/src/main.ts:59-60` serves Swagger at `/api/docs` without authentication
when `NODE_ENV` is not `production`. `auth-cookie.service.ts:81-88` falls back
to `process.env.NODE_ENV === 'production'` for the `Secure` cookie flag. Missing
fact: does the production start always set `NODE_ENV=production`? If not, the
API docs are public and the refresh cookie can travel over plain HTTP. Smallest
fix: make `NODE_ENV` required with no default, and add a boot check.

### 5. The JWT `SECRET` has no minimum length

`server/src/config/env.validation.ts:16` requires `SECRET` to exist only.
`server/src/modules/transactions/auth/jwt.strategy.ts:24-36` uses it as the only
signing key. A short or reused value allows token forgery. Missing fact: the
length and origin of the deployed value (it is in the untracked `server/.env`,
which this review did not print). Smallest fix:
`SECRET: Joi.string().min(32).required()`, and fail at boot when it is shorter.

---

## Re-checked fixes from run 2 (still present)

- `health.controller.ts` limits `ready` to 30/min and checks only the database;
  it no longer uses Redis (C9a).
- `scripts/export-database.ts:14-27,205-214` prints `[redacted]` for
  `users.password` and `refresh_token.token_hash`.
- `users.repository.ts:9-25` selects an explicit field list, so a password hash
  never leaves the API.

---

## Verified controls (new checks in this run)

### Access

- Every controller except `HealthController` (public by design) declares
  `@UseGuards`. `AppController` was removed (C9b).
- `RolesGuard` (`roles.guard.ts:26-31`) denies when `@Roles` metadata is absent,
  so a missing annotation fails closed. A role name outside the map gets
  `undefined` and is denied.
- Master write routes are class-level `@Roles('ADMIN')`: `products`, `clients`,
  `distributor-product-rates`, `client-product-rates`, `users`, `roles`.
- Purchase rate recalculation, collections `admin-save`, paper finalize, reopen,
  revert, void, audit, backfill and propagation retry/dismiss are `ADMIN`.
- The paper backfill rule is checked in the service too
  (`paper.service.ts:254-283`), not only by the route role.
- Roles are fixed to `ADMIN` and `EMPLOYEE`; role write routes were removed and
  users can be assigned only those two roles (C6). The last active administrator
  is protected in `users.service.ts` with a locking transaction (C5).
- `auth.service.ts:35-49` compares against a dummy bcrypt hash for unknown users,
  so login timing does not reveal a valid username.
- `JwtAuthGuard` reloads the user and the role from the database on every
  request (shared token verification with the throttler, G2), so a deactivated
  user or a forged `role` claim has no effect. `JwtStrategy` was removed.
- Refresh tokens are 64 random bytes, stored as SHA-256, rotated with an atomic
  claim, and a later re-use revokes the user's sessions
  (`auth.service.ts:60-118`, `refresh-token.repository.ts`).
- A password change or a deactivation revokes every refresh token
  (`users.repository.ts:85-107`).

### Input, SQL and output

- The global pipe sets `whitelist` and `forbidNonWhitelisted`, and
  `ParseIdPipe` accepts plain digits only (`parse-id.pipe.ts:5-11`).
  `StrictParamValidationPipe` stops the stock pipe from coercing URL ids before
  that check.
- Every raw statement uses `Prisma.sql` parameters. The one identifier
  interpolation (`collections.repository.ts:140`) takes a closed `AmountColumn`
  union, never request text. No `$queryRawUnsafe` or `$executeRawUnsafe` exists.
- `toCsv` (`paper-query.util.ts:37-67`) prefixes text cells that start with
  `= + - @`, tab or CR, and quotes cells with a comma, quote or newline.
- `x-request-id` is echoed only when it matches
  `^[A-Za-z0-9._-]{1,128}$` (`request-id.middleware.ts:6,17-20`).
- The exception filter returns `Internal server error` for a 500 and keeps the
  Prisma detail in the server log only (`all-exceptions.filter.ts:96-147`).

### Renderer and Electron

- `client/index.html` has no CSP, and `client/electron/main.ts` sets no
  `will-navigate` or `setWindowOpenHandler` rule. The window loads only local
  content in production, and the preload bridge is narrow, so this is hardening,
  not a finding. Add a CSP before the app loads any remote content.
- `client/electron/preload.ts` exposes three allowlists through
  `contextBridge`, and strips the IPC event. No `ipcMain` handler exists in
  `client/`, so the invoke channels have no effect.
- `BrowserWindow` sets only `preload`; Electron 44 then uses
  `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- The renderer keeps the access token in memory only and drops the old stored
  tokens on migration (`authStore.ts:77-94`). The refresh token stays in an
  `httpOnly` cookie.

### Repository hygiene

- `git ls-files` shows no `.env`, key, PEM, credential or database snapshot.
  `server/.env`, `server/.env.test.local` and `client/.env` are ignored.
- `prisma/seed.ts:12-30` refuses `NODE_ENV=production`, needs `SEED_CONFIRM=1`
  and reads the password from `SEED_PASSWORD`.
- No server code uses `child_process`, `eval`, `new Function`, or a multipart
  upload route. The Electron parent starts the backend with a fixed argument
  list.

---

## Hardening notes (not findings)

- The throttler is in memory (`ACCESS_AND_ADMIN_BUSINESS_DECISION.md` AC-7), so
  run one API process or add shared storage.
- Login has no per-account lockout. The 20/min IP limit and bcrypt cost 10 are
  the only bounds, so password spraying is quiet.
- The readiness route is public and now returns only `ready` or `not_ready`
  (plus `requestId` on 503), so it discloses little service state (C9a).
- Dependencies were not audited. `npm audit` needs registry access and was not
  run, so the supply chain is outside this review.
- `client/electron-builder.json5` still holds template values and production
  builds do not start the API. Confirm the release process separately.

---

## Coverage of this run

Read: `server/src/main.ts`, `app.module.ts`, `app.controller.ts`,
`config/env.validation.ts`, `health/`, the full auth module, `roles.guard.ts`,
`user-throttler.guard.ts`, `all-exceptions.filter.ts`,
`request-id.middleware.ts`, the strict pipes, `users` (controller, service,
repository, DTOs), `roles.service.ts`, `products`, `clients`,
`distributor-product-rates`, `client-product-rates` controllers, `paper`
controller, service date and backfill paths and `paper-query.util.ts`,
`purchase` controller, `collections` controller and repository, cash-settlement
roles, both report controllers and the client-statement service,
`prisma/seed.ts`, `scripts/export-database.ts`, `read-snapshot.ts`,
`client/electron/main.ts`, `client/electron/preload.ts`, `client/index.html`,
the auth store, `http.ts`, `env.ts` and the chart component.

All 41 controllers were checked for their guard annotations. `git ls-files` and
`git check-ignore` were run for tracked secrets. `npx tsc --noEmit` in `server/`
passed after the earlier test-fixture edit; it is not a security result.

Not reviewed in depth: the business rules inside the transaction and master
services beyond their access checks and SQL construction; the SQL text inside
the migrations; the dependency tree; most renderer features; the real proxy,
TLS, database, Redis and Electron packaging configuration. No test, build,
live server or browser was run.

Treat this as a partial, point-in-time review of one dirty worktree, not proof
that the application has no other defects.
