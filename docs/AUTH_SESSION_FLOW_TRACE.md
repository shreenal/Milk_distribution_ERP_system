# Auth and session — end-to-end flow trace

Scope: section 1 of `docs/ROUTE_INDEX.md`. Routes `/login`, the session restore
on a page reload, and the logout control in the header and sidebar.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. `POST /api/auth/login`
3. `POST /api/auth/refresh` and the session restore
4. `POST /api/auth/logout`
5. `POST /api/auth/logout-all`
6. `GET /api/auth/me`

---

## 0. Shared layers

These run for every auth route and for every protected request. Later sections
do not repeat them.

**Two tokens.** The access token is a signed JWT, kept in memory only. The
refresh token is 64 random bytes, sent once to the browser as an httpOnly
cookie. Scripts cannot read it, so an XSS bug cannot steal it.

**Client storage.** `useAuthStore` (zustand, `persist`) keeps `user` and
`isAuthenticated` in `localStorage` under `auth-storage`. `accessToken` is memory
only: `partialize` excludes it. A migration drops the old v0 fields
`accessToken` and `refreshToken`, so an old browser profile cannot keep a token
in storage.

**The client.** `http` (axios) has `withCredentials: true`, so the browser sends
and stores the cookie across origins. A request interceptor adds
`Authorization: Bearer <accessToken>` whenever the store has one. A second,
interceptor-free client is used for refresh, so a failing refresh cannot
recurse.

**One refresh per tab, one per shared cookie.** Concurrent 401s inside one tab
share `refreshInFlight`. Across tabs, `navigator.locks` with the name
`auth-refresh` makes the tabs take turns, because the server rotates the cookie
and a re-used rotated token is a security event.

**Path scope of the cookie.** Name `refresh_token`, path `/api/auth`, so the
browser attaches it only to auth routes. `httpOnly` is always true. `secure`
follows `REFRESH_COOKIE_SECURE`, defaulting to `true` everywhere, and is forced
true when `SameSite=None`. `SameSite` defaults to `lax`. The web app and the API
must be on the same site (C2).

**Origin check.** `AuthCookieService.assertTrustedOrigin` compares the `Origin`
header with the `CORS_ORIGINS` list and refuses an unknown one with 403
`Untrusted origin`. A request with no `Origin` is allowed, because a non-browser
client cannot be a CSRF victim. Login, refresh and logout all call it.

**CORS.** `main.ts` refuses to start when `CORS_ORIGINS` is empty, then allows
exactly those origins with `credentials: true` and exposes `Retry-After` and
`x-request-id`.

**Guards.** `JwtAuthGuard` is a DI guard that reads the bearer token, checks the
signature and expiry once, and reuses the verified payload cached on the request
by `UserThrottlerGuard` (G2). It then loads the user by `sub` with one database
read. A missing user or an inactive user is 401. The returned
`{ id, username, role }` becomes `req.user`. `JwtStrategy` is removed.
`RolesGuard` reads the `@Roles` metadata and compares ranks: `ADMIN` 2,
`EMPLOYEE` 1. A route with no declared role is refused, because the guard
returns false when the metadata is absent.

**Throttling.** One global `UserThrottlerGuard` runs on every route, default 300
a minute. Its key is `user:<id>` when the bearer token verifies, else `req.ip`.
`TRUST_PROXY_HOPS` must be set to the exact number of proxies (default 0), so
Express resolves `req.ip` from the trusted hop (B1). Per-route `@Throttle`
limits replace the default for that route.

**Global pipeline.** Global prefix `api`, body limit 1 MB,
`trust proxy` from `TRUST_PROXY_HOPS`, `helmet`, `StrictParamValidationPipe`
with `whitelist`, `forbidNonWhitelisted` and `transform`,
`AllExceptionsFilter`, and a request-id middleware. Every error body gets the
same shape from the filter, which is why the client can read one message.

**No repository for users on the client.** The only user data the client holds
is what login, refresh or `me` returned: id, username and role.

---

## 1. `POST /api/auth/login`

**Trigger.** Submitting the form on `/login` (`LoginForm.handleLogin`).

**Client chain.**
1. The form trims the username, refuses a second submit while one is in flight,
   and calls `useAuthStore.login(username, password)`.
2. `login` calls `authApi.login`, which posts to `/api/auth/login`.
3. The answer is stored by `setSession`: the access token and the user go into
   the store and `isAuthenticated` becomes true. The refresh cookie is not in
   the body; the browser has already stored it.
4. The form navigates to `/paper` with `replace: true`, so Back does not return
   to the login screen.
5. An error is shown under the fields by `getApiErrorMessage`, which reads the
   server message. The button is disabled while there is no username or
   password.

**Backend chain.**
1. `AuthController.login` is `@HttpCode(200)` and `@Throttle` 20 a minute.
   Twenty is chosen so several staff behind one office address can sign in.
2. `LoginDto` requires a string username and a password of 1 to 72 bytes (C11,
   same limit as user creation). The global pipe strips unknown fields.
3. `assertTrustedOrigin` runs before anything else (403 on a foreign origin).
4. `AuthService.login`:
   a. The username is lowercased before lookup (C10). `UsersRepository.findByUsername`
      reads the user with the password hash, the active flag and the role name.
   b. `bcrypt.compare` runs against the stored hash, or against a fixed dummy
      hash when there is no user. This keeps the timing similar, so the response
      does not reveal which usernames exist.
   c. No user, or a wrong password: 401 `Invalid credentials`.
   d. An inactive user: 403 `This account has been deactivated`. This check
      comes after the password check, so a wrong password never reveals that an
      account exists but is off.
   e. `issueTokenPair` signs a JWT with `sub`, `username` and `role`, valid for
      `ACCESS_TOKEN_TTL` (default 15 minutes). It then makes 64 random bytes,
      hashes them with SHA-256, and stores the hash with `user_id` and
      `expires_at` (default 7 days) in `refresh_token`. Only the hash is stored,
      so a database leak does not hand out working tokens.
5. `AuthCookieService.set` writes the httpOnly cookie with the matching lifetime.
6. The controller returns the session without the refresh token, and without the
   internal row id.

**Thin here.** There is no lockout counter per account, and no record of failed
attempts. The throttle is per IP, so one address shares the budget. The login
itself does not rotate or revoke earlier sessions; a person can hold several.

---

## 2. `POST /api/auth/refresh` and the session restore

**Trigger.** A page reload with a persisted session, and any 401 on a protected
request.

**Client chain, reload.**
1. `AuthProvider` sees `isAuthenticated` true with no access token and sets
   `isRestoring`, so it shows `Loading...` instead of rendering protected pages.
2. It calls `restoreSession`, which runs `refreshAccessToken`; on a 401 it waits
   a short delay and tries once more before clearing the session (C3).
3. Success stores the new session and fetches the user and role again, so a role
   change takes effect on reload.
4. Failure is judged: 401 or 403 clears the session and `ProtectedRoute` sends
   the person to `/login`. A network error or a 429 keeps the session, so a bad
   moment does not log anyone out.
5. When the session ends, `AuthProvider` clears the React Query cache, so one
   user's cached data is never shown to the next user.

**Client chain, 401 retry.**
1. The response interceptor ignores 401s from login, refresh and logout, and
   requests already retried once.
2. If the store already holds a newer token than the one the failed request
   used, it retries with that token and no refresh.
3. Otherwise it refreshes once (on a 401 the refresh is retried once after a
   short delay, C3), sets the new header and repeats the request.
4. A definitive refresh rejection clears the session; any other failure rethrows
   the original error.

**Backend chain.**
1. `@HttpCode(200)`, throttle 60 a minute. A valid 64-byte token cannot be
   guessed, and staff whose tokens expire together must not lock each other out.
2. `assertTrustedOrigin`, then `read` takes the cookie value by hand; a missing
   cookie is 401 `Invalid or expired refresh token`.
3. `AuthService.refresh`:
   a. Hash the token and look it up by hash. Not found: 401.
   b. `expires_at` in the past: 401.
   c. `claimForRotation` flips `revoked_at` only if it is still null. One
      concurrent caller wins; the loser gets count 0. This is the rotation race
      guard.
   d. The loser falls through to reuse detection: if the stored row was revoked
      with a `replaced_by` and that happened more than 15 seconds ago, **every**
      live token of that user is revoked. A re-used rotated token therefore ends
      all sessions of that user. The short grace window absorbs the normal
      multi-tab race.
   e. Both outcomes answer 401 `Invalid or expired refresh token`, so the caller
      cannot tell a stale token from a revoked one.
   f. The winner reloads the user. A missing or inactive user is 401, so
      deactivation takes effect within one access-token lifetime.
   g. A new pair is issued and the old row gets `replaced_by` set to the new row.
4. `set` writes the new cookie. The cookie is **not** cleared on failure, because
   a loser in a rotation race would otherwise delete the winner's fresh cookie.

**Thin here.** The 15-second grace is a compromise: a stolen token replayed
inside it is not detected. The client lock uses `navigator.locks`, which needs a
secure context; without one, tabs can race, and the server's reuse rule then
revokes the user's sessions.

---

## 3. `POST /api/auth/logout`

**Trigger.** The `Log out` button in `AppUserMenu`, and the logout item in the
sidebar footer. Both call `useAuthStore.logout`.

**Client chain.**
1. `logout` clears the local session first: token, user and the flag.
2. It then calls `authApi.logout()` as a best effort and ignores the result, so a
   network failure cannot keep a person signed in on that screen.
3. `ProtectedRoute` now sees no session and redirects to `/login`. `AuthProvider`
   clears the query cache.

**Backend chain.**
1. `@HttpCode(204)`; no guard, because the cookie is the credential.
2. `assertTrustedOrigin`, `read` the cookie, then `clear` it. The clearing
   options match the setting options, or browsers would ignore the clear.
3. Only if a token was present does `AuthService.logout` hash it, look it up and
   revoke it when it is not already revoked. Another tab's token is untouched.
4. The body is empty.

**Thin here.** Because the client clears first, the server call can be lost, and
the row then stays live until it expires. That is by design for a user action,
but it means logout is not a guarantee of server-side revocation.

---

## 4. `POST /api/auth/logout-all`

**Trigger.** None today. `authApi` has no method for it, so no screen calls it.

**Backend chain.**
1. `@UseGuards(JwtAuthGuard)` only, `@HttpCode(204)`. It needs a valid access
   token; no role is declared, and `RolesGuard` is not on the route.
2. The cookie is cleared first, then `logoutAll(req.user.id)` revokes every live
   refresh token of that user in one update.
3. The body is empty. Existing access tokens stay valid until they expire,
   because the server keeps no deny list.

**Thin here.** It is reachable only by calling it directly with a bearer token.
A user can therefore not end all sessions from the app.

---

## 5. `GET /api/auth/me`

**Trigger.** None today. `authApi.me()` exists, but no screen calls it; the
provider gets the user from login or refresh instead.

**Backend chain.**
1. `@UseGuards(JwtAuthGuard)`, no role.
2. `AuthService.getCurrentUser` loads the user by the id in the token. Missing is
   401 with no message.
3. The answer is `{ id, username, role }`. The password hash and the active flag
   are never returned.

**Thin here.** `JwtAuthGuard` already loaded `{ id, username, role }` for this
request, so this route reads the same user again: two reads. A deactivated user
gets 401 from the guard before this runs.

## Where each layer is thin or absent

| Endpoint | Thin or absent layer |
| --- | --- |
| `login` | IP-based limit only, no account lockout, no failed-attempt record. |
| `refresh` | 15-second reuse grace; a lost refresh call ends the session on the client; the cookie is deliberately not cleared on failure. |
| `logout` | Best effort: the client clears first, the server call may be lost. |
| `logout-all` | No client method, no screen. Access tokens are not revoked. |
| `me` | No client caller, and it re-reads a user the guard already loaded. |
| All | No page or component shows a session list. Tokens are never in storage. |

## Source files read

Client: `app/router/routes.tsx`, `app/router/ProtectedRoute.tsx`,
`app/router/RequireRole.tsx`, `app/providers/AuthProvider.tsx`,
`app/layout/AppUserMenu.tsx`, `app/layout/AppSidebar.tsx`,
`features/auth/api/auth.api.ts`, `features/auth/store/authStore.ts`,
`features/auth/pages/LoginPage.tsx`, `components/LoginForm.tsx`,
`components/LoginCard.tsx`, `features/auth/types/auth.types.ts`,
`shared/api/http.ts`, `shared/api/error.ts`.

Server: `main.ts`, `app.module.ts`, `common/guards/user-throttler.guard.ts`,
`modules/transactions/auth/auth.controller.ts`, `auth.service.ts`,
`auth-cookie.service.ts`, `auth.guard.ts`,
`roles.guard.ts`, `roles.decorator.ts`, `auth.module.ts`,
`common/auth/request-auth.ts`,
`refresh-token.repository.ts`, `dto/login.dto.ts`,
`modules/masters/administration/users/users.repository.ts`.

This document comes from reading the source. Nothing was run.
