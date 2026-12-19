# Administration and routes without an API — end-to-end flow trace

Scope: sections 12 and 13 of `docs/ROUTE_INDEX.md`. Users, roles, the
configuration page and the two navigation-only routes.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. Users (`/admin/users`)
3. Roles (`/admin/roles`)
4. Configuration (`/admin/config`)
5. Routes without an API call

---

## 0. Shared layers

These run for every route in this section. Later sections do not repeat them.

**Client route guard.** `/admin` and `/masters` are children of
`<RequireRole roles={["ADMIN"]}>` inside `ProtectedRoute`. `ProtectedRoute` reads
`isAuthenticated` and redirects to `/login`. `RequireRole` reads
`user.role` from the store and redirects to `/paper` when the role is missing or
not allowed. This is only a screen guard: the store can be edited in a browser,
so the server guard is the real one.

**Server guard.** Both controllers carry
`@UseGuards(JwtAuthGuard, RolesGuard)` and `@Roles('ADMIN')` at class level.
`JwtAuthGuard` verifies the token (shared with the throttler, G2) and loads the
user from the database on every request. It refuses a missing or inactive user,
so deactivation takes effect on the next call, not at token expiry.

**The role ranking.** `RolesGuard` uses `ADMIN` 2 and `EMPLOYEE` 1. A role name
that is not in that map has no rank, and the comparison then fails, so a user
holding a custom role is refused on every guarded route. The same guard returns
false when a route declares no role at all.

**Validation.** The global pipe applies the DTO with `whitelist` and
`forbidNonWhitelisted`; `ParseIdPipe` checks `:id`.

---

## 1. Users (`/admin/users`)

Five rows: list, one, create, update, delete. No screen calls `GET :id`.

**List.** `UsersRepository.findAll` selects id, role id and name, username,
email, first and last name, created and updated time and the active flag, sorted
by id. **The password hash is never selected**, so it cannot leave the server on
this route. No paging, no search on the server; `UsersPage` filters on the client
over username, both names, email and role name.

**Create** (`POST /api/users`):
1. DTO checks: `role_id` is an integer; username 3 to 50 characters; a valid
   email of at most 100; a password of 8 to 72 characters **and** at most 72
   bytes, because bcrypt ignores the rest; first and last name 2 to 50; optional
   `is_active`.
2. The role must exist, else 404 `Role not found`, and its name must be `ADMIN`
   or `EMPLOYEE`, else 400 `Role must be ADMIN or EMPLOYEE` (C6).
3. The username must be free (409 `Username already exists`), and the email must
   be free (409 `Email already exists`).
4. `bcrypt.hash(password, 10)` with cost 10.
5. `create`, returning the safe select, so the hash is not in the answer.

**Update** (`PATCH /api/users/:id`, the controller passes the caller's id):
1. Read the user. A missing user is 404 `User not found`.
2. If a new role is given it must exist, else 404 `Role not found`, and its name
   must be `ADMIN` or `EMPLOYEE`, else 400 `Role must be ADMIN or EMPLOYEE` (C6).
3. **Last admin rule (M-5/C5):** when the user is an active ADMIN and the change
   would deactivate them or move them to another role, `withActiveAdminLock`
   locks the active admin rows with `SELECT ... FOR UPDATE` inside a transaction
   and counts the other active admins. Zero is 409 `This is the last active
   administrator. Create or activate another administrator first.`
4. A changed username or email must be free.
5. **Admin password rule:** an ADMIN cannot set the password of another ADMIN:
   403 `Admins cannot change the password of another admin.` A person can still
   change their own.
6. A new password is hashed the same way.
7. `revokeSessions` is true when a password was set **or** the account is being
     deactivated. The update runs in one transaction: update the user, revoke live
   refresh tokens if needed, and write the `USER_SECURITY_CHANGED` audit row when
   role, password or activation changed (D2). On the last-admin path the update
   and audit row share the locked transaction. That person is signed out on the
   next refresh; their current access token still works until it expires, but the
   guard re-reads the user, so a deactivated account is 401 at once.

**Delete:** read the user; an active ADMIN goes through the last-admin count; a
user who appears in `paper_audit_log`, as `purchase_paper.signed_off_by`, in
`paper_void_log` or in `change_audit_log` is 409 `This user appears in the audit
log, a purchase sign-off or a void record, so it cannot be deleted. Deactivate
the user instead.` Otherwise delete.

**Client.** `UsersPage` uses `useUsers`, `useRoles` and `useMasterCrud`. The
modal is `UserModal` with the role selector; the page passes the current user's
id to it. On create the form requires a password. `GET :id` has a client method
but no caller.

**Thin here.** No password policy beyond length, no reset flow, no email
verification. `findAll` sends every user's email to the admin screen. Role,
password-reset and activation changes write a `USER_SECURITY_CHANGED` audit row
(D2). The `updated_at` column exists but no endpoint returns it as a token for
optimistic locking, so two admins can overwrite each other.

---

## 2. Roles (`/admin/roles`)

Two rows: list and one. `/admin/roles` and the user modal both read the list.

- **C6 (2026-12-15):** roles are fixed to `ADMIN` and `EMPLOYEE`. Role create,
  rename and delete routes and service methods are removed; only list and
  find-by-id remain. `GET :id` has a client method but no caller.
- **Client.** `RolesPage` and `RolesTable` are read-only; there are no create,
  edit or delete controls.
  - **Assignment.** User create and update accept only `ADMIN` or `EMPLOYEE`. The
  migration moves users on any other role to `EMPLOYEE` and deletes unreferenced
  other roles.
- **D2:** user role, password reset and activation changes are audited in
  `change_audit_log`. **C10:** usernames and emails are lowercased on create,
  update and login. **C5:** active admin rows are locked before the last-admin
  checks.
- **A2:** `GET /banks/active`, `/employees/active` and `/expense-types/active`
  are open to EMPLOYEE and ADMIN; other routes on those controllers stay ADMIN.

**Thin here.** The role list has no permission matrix; the rules live in code.

---

## 3. Configuration (`/admin/config`)

`ConfigPage` returns one heading, `Configuration`, inside a padded box. There is
no hook, no query, no API client and no route on the server. The section row in
the index says `none` for endpoint, controller and services, and the source
agrees.

**Thin here.** The whole screen. An admin who expects settings finds a title.

---

## 4. Routes without an API call

Two rows, both screens that render text only.

- **`/`**: the index child of `ProtectedRoute` is
  `<Navigate to="/paper" replace />`. So an authenticated visitor to the root
  lands on the paper screen with no history entry for `/`. An unauthenticated
  visitor never reaches it: `ProtectedRoute` sends them to `/login` first.
- **`/masters`**: `MastersWorkspace` returns one heading, `Masters Workspace`,
  and a paragraph-free box. It is the index child of the `/masters` route, which
  is wrapped in `RequireRole roles={["ADMIN"]}`. No data, no navigation cards; the
  sidebar is the only way to the master pages.
- Routing detail: the router is a **hash router**
  (`createHashRouter`), so every path sits after `#` in the address bar.

**Thin here.** `/masters` is a placeholder, so the ADMINS-only area has no
landing content. `/` is a redirect with no screen of its own.

## Where each layer is thin or absent

| Route | Thin or absent layer |
| --- | --- |
| Users | No reset flow, no concurrency token; list sends all emails. |
| Roles | Fixed roles; no write route; the role list has no permission matrix. |
| Configuration | Static heading, no API, no settings. |
| `/`, `/masters` | No API and no content; `/` is a redirect. |
| All | The client role guard is cosmetic; the server guard is the real one. |

## Source files read

Server: `modules/masters/administration/users/{users.controller.ts,users.service.ts,users.repository.ts,dto/create-user.dto.ts}`,
`administration/roles/{roles.controller.ts,roles.service.ts,roles.repository.ts}`,
`transactions/auth/{auth.guard.ts,roles.guard.ts,roles.decorator.ts}`,
`common/pipes/parse-id.pipe.ts`.

Client: `app/router/routes.tsx`, `app/router/ProtectedRoute.tsx`,
`app/router/RequireRole.tsx`, `features/admin/users/pages/UsersPage.tsx`,
`features/admin/roles/pages/RolesPage.tsx`,
`features/admin/config/pages/ConfigPage.tsx`,
`features/masters/pages/MastersWorkspace.tsx`,
`features/masters/shared/hooks/useMasterCrud.ts`.

This document comes from reading the source. Nothing was run.
