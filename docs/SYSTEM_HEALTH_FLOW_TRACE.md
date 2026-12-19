# System and health — end-to-end flow trace

Scope: section 2 of `docs/ROUTE_INDEX.md`. Three active rows, and no screen calls
any of them.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. `GET /api` (removed — C9b)
3. `GET /api/health`
4. `GET /api/health/ready`
5. `GET /api/docs` (Swagger UI)

---

## 1. Shared layers

These run for every route here. Later sections do not repeat them.

**No client caller.** `paper.api`, `auth.api` and the rest have no method for
any of these paths, and no component fetches them. They are for operators,
load balancers and developers.

**Bootstrap order.** `main.ts`:
1. Creates the Nest app from `AppModule`.
2. Sets the JSON body limit to 1 MB and `trust proxy` from
   `TRUST_PROXY_HOPS` (default 0; set it to the exact number of proxies).
3. Sets the global prefix `api`, so a controller named `health` is served at
   `/api/health`.
4. Applies `helmet`.
5. Applies `StrictParamValidationPipe` with `whitelist`,
   `forbidNonWhitelisted` and `transform`.
6. Applies `AllExceptionsFilter` to every error.
7. Allows only the `CORS_ORIGINS` list, with credentials; it refuses to start
   when the list is empty.
8. Registers Swagger only when `ENABLE_SWAGGER=true` (off by default everywhere).
9. Enables shutdown hooks and listens on `PORT` (default 3000), on every
   interface, because a server binds where the host tells it.

**One global guard.** `AppModule` registers `UserThrottlerGuard` as an
`APP_GUARD` with a default of 300 requests a minute. Its key is the user id when
a bearer token verifies, else `req.ip`. A per-route `@Throttle`
replaces that default for the route.

**Request id.** A request-id middleware runs for the app's routes and gives each
request an id, which the error filter can echo. The client exposes
`x-request-id` through CORS.

**No database layer of their own.** The health routes use `PrismaService`
directly. The root route uses no data at all. No repository, no transaction and
no audit row is involved anywhere in this section.

---

## 2. `GET /api` (removed — C9b)

`AppController` and `AppService` were deleted. The route no longer exists; a
request to `/api` is a 404 through `AllExceptionsFilter`. No screen called it.

---

## 3. `GET /api/health`

**Trigger.** None from the app. A probe or a person can call it.

**Backend chain.**
1. `HealthController.check` is a plain `@Get()` with no guard and no throttle, so
   it answers anonymously and without a database call.
2. It returns `{ status: 'ok', timestamp: <ISO time> }` with 200.
3. It says only that the process is up and routing requests. It does not check
   the database, Redis or any dependency.

**Thin here.** This is a liveness answer, not a readiness one. A server with a
dead database still answers `ok`. The timestamp is generated per call, so it is
not a build or start time.

---

## 4. `GET /api/health/ready`

**Trigger.** None from the app. A probe or a person can call it.

**Backend chain.**
1. `HealthController.ready` is throttled to 30 a minute. It checks only the
   database.
2. `checkDatabase` runs `SELECT 1` through `prisma.$queryRaw`. A throw means
   false; nothing is logged and no error detail is returned.
3. If the database is down, the route throws
   `ServiceUnavailableException` with `{ status: 'not_ready' }`. The filter turns
   it into a 503 and adds `requestId`, so the body is
   `{ status: 'not_ready', requestId }`.
4. Otherwise it returns `{ status: 'ready' }` with 200. Per-dependency detail
   is not returned to anonymous callers (C9a).
5. Redis is not checked here. A Redis outage does not change this answer.

**Thin here.** A 200 proves only that the database answers. A Redis outage does
not fail the route, so a 200 does not promise a working cache or queue. The
check writes nothing.

---

## 5. `GET /api/docs` (Swagger UI)

**Trigger.** None from the app. A developer opens it in a browser.

**Backend chain.**
1. `main.ts` builds the document only when `ENABLE_SWAGGER=true`. Swagger is
   off by default in every environment (C1). Otherwise the route does not exist.
2. `DocumentBuilder` sets the title `Milk Distribution API`, a description,
   version `1.0` and bearer auth, so the UI can send a token.
3. The generated plugin metadata from `metadata.js` is loaded, then the document
   is created from the running app, so the listed routes are the real ones.
4. `SwaggerModule.setup('docs', app, document, { useGlobalPrefix: true })` serves
   the UI at `/api/docs` and the JSON document beside it.
5. The UI itself is unauthenticated: it can be read by anyone who can reach the
   server, while the routes it calls still need a token.

**Thin here.** There is no gate on the docs page, only on when it exists. It is
also a listing of every route and payload, so leaving it on in production is a
choice about exposure, not about function.

## Where each layer is thin or absent

| Endpoint | Thin or absent layer |
| --- | --- |
| `GET /api` | Removed (C9b). |
| `GET /api/health` | No dependency check, no guard, no throttle. |
| `GET /api/health/ready` | Checks only the database; returns `{ status: 'ready' }` or 503 `{ status: 'not_ready', requestId }` (C9a). |
| `GET /api/docs` | Exists only when `ENABLE_SWAGGER=true`; the page itself is unauthenticated. |
| All | No client caller, no repository, no transaction, no audit. |

## Source files read

Server: `main.ts`, `app.module.ts`,
`health/health.controller.ts`, `health/health.module.ts`,
`common/guards/user-throttler.guard.ts`,
`common/pipes/strict-param-validation.pipe.ts`,
`common/filters/all-exceptions.filter.ts`,
`common/middleware/request-id.middleware.ts`.

This document comes from reading the source. Nothing was run.
