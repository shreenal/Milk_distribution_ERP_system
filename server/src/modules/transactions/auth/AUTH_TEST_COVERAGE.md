# Auth module: test coverage map

The Auth module has no approved scenario matrix or business-decision file; the
tests are written directly against the implementation:

| File                          | Source                                                           |
| ----------------------------- | ---------------------------------------------------------------- |
| `auth.controller.ts`          | endpoints, status codes, throttles, cookie handling              |
| `auth.service.ts`             | login, refresh rotation and reuse detection, logout              |
| `auth-cookie.service.ts`      | cookie attributes, `read`, trusted-origin check                  |
| `refresh-token.repository.ts` | claim-for-rotation and revocation                                |
| `jwt.strategy.ts`             | the guard re-reads the user, so a deactivated account is refused |

## Files

| File                            | Tests |
| ------------------------------- | ----- |
| `auth.scenario.session.spec.ts` | 21    |

The spec boots `PrismaModule` + `AuthModule` against the real test database
(`milk_distribution_test`, guarded by `test/helper/db.ts`) with the same global
prefix (`api`), `ValidationPipe` and exception filter as the app. Users are
created with a bcrypt hash of `secret` and removed again afterwards, together
with their `refresh_token` rows.

## What is covered

| Behaviour                                                                                                                                                                                    | Test                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Login returns an access token, the session user and an httpOnly refresh cookie scoped to `/api/auth`; only the sha256 hash is stored                                                         | valid credentials             |
| The access token authenticates `GET /auth/me`                                                                                                                                                | valid credentials             |
| Wrong password and an unknown username fail identically (dummy hash, no user enumeration)                                                                                                    | wrong password / unknown user |
| A deactivated account is refused with 403 and no token is issued                                                                                                                             | deactivated account           |
| DTO validation                                                                                                                                                                               | missing password              |
| Refresh rotates the token: new cookie, old row revoked, `replaced_by` set                                                                                                                    | rotates                       |
| Missing or unknown cookie                                                                                                                                                                    | no cookie / unknown token     |
| Expired refresh row                                                                                                                                                                          | expired token                 |
| CSRF: an Origin outside `CORS_ORIGINS` is 403, a configured one is accepted                                                                                                                  | untrusted Origin              |
| Reuse inside the 15 s grace keeps the rotated token valid                                                                                                                                    | reuse inside grace            |
| Reuse after the grace revokes every token of the user                                                                                                                                        | reuse after grace             |
| A deactivated user cannot refresh, and the claimed token stays consumed                                                                                                                      | deactivated after issue       |
| Logout revokes the cookie token and clears the cookie; a missing cookie is a no-op; an untrusted Origin is 403                                                                               | logout                        |
| Logout-all revokes every session and requires a token                                                                                                                                        | logout-all                    |
| `GET /auth/me` without a token, with a malformed token, and with a token of a since-deactivated user                                                                                         | /me                           |
| Cookie attributes: TTL, path, SameSite, `SameSite=None` forcing `Secure`, `REFRESH_COOKIE_SECURE`, the default-`Secure`-in-every-environment rule (C1), `read` parsing, trusted-origin check | `AuthCookieService`           |

## Not covered (flagged, not assumed)

1. **Rate limiting** (`login` 20/min per IP, `refresh` 60/min) is configured on
   the controller but not asserted: the tests never send enough requests to
   trip the throttler, and the app under test does not register the global
   `UserThrottlerGuard`. Adding it would need a dedicated app boot.
2. **Access-token TTL and refresh TTL** are read from `ACCESS_TOKEN_TTL` /
   `REFRESH_TOKEN_TTL_DAYS`; the tests only assert the TTL the cookie service is
   configured with, not the env-driven default of the running app.
3. **bcrypt cost** is not asserted (the tests hash with cost 4 for speed).
4. **Concurrent refresh** is exercised only as a sequential replay, not as two
   parallel requests; `claimForRotation` makes the race deterministic in the
   database, and the sequential replay covers the loser's branch.
