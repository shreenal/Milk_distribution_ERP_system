# Access and Administration: Business Decisions

**AC-1** Roles `ADMIN` and `EMPLOYEE` are used by name in the role guard and cannot be renamed or deleted (M-5).
**AC-2** The last active administrator cannot be deactivated, demoted or deleted (M-5). Known limit: two administrators changing each other in the same instant can both pass the check; it is an admin-only action and is not wrapped in a serializable transaction.
**AC-3** New passwords are at most 72 bytes (bcrypt limit). Existing longer passwords keep working (L-6).
**AC-4** `POST /auth/login` and `/auth/refresh` answer 200. The refresh endpoint allows 60 per minute per IP (M-3).
**AC-5** The refresh cookie is `Secure` by default in every environment (C1 amendment); `REFRESH_COOKIE_SECURE=false` overrides it explicitly for local HTTP development (M-4).
**AC-6** Swagger (`/api/docs`) is off by default in every environment (C1 amendment); it is served only with `ENABLE_SWAGGER=true` (M-4).
**AC-7** The in-memory rate limiter is per process: run one API instance, or add a shared throttler storage (L-7).

## Decision Register amendments (2026-12-15)

- **A2:** `GET /banks/active`, `GET /employees/active` and `GET /expense-types/active` are open to EMPLOYEE and ADMIN (read-only active lists). Other routes on those controllers stay ADMIN.
- **C1/C2:** Swagger is off by default everywhere (`ENABLE_SWAGGER=true` enables it). Refresh cookie is Secure by default. Web app and API must be on the same site (`SameSite=lax`).
- **C5:** active admin rows are locked with `SELECT ... FOR UPDATE` inside a transaction before the last-admin check.
- **C6:** roles are fixed to ADMIN and EMPLOYEE. Role create, rename and delete are removed; the Roles page is read-only. User create and update accept only ADMIN or EMPLOYEE. The migration moves users on any other role to EMPLOYEE, then deletes unreferenced other roles.
- **C10:** usernames and emails are lowercased on create, update and login; the migration cleans existing data and aborts on collisions.
- **C11:** login password is limited to 72 bytes, same as user creation.
- **D2:** user role, password reset and activation changes are audited in `change_audit_log`.
- **F-01/A2:** `RolesGuard` now accepts any listed role through the hierarchy, so `@Roles('EMPLOYEE','ADMIN')` allows both roles on the three `/active` lists.
- **F-05/F-06:** the migration checks for a missing `EMPLOYEE` role before inserting fixed roles on a database that already has users, and all enum/table/index/FK DDL is idempotent for a second apply.
- **F-14:** unused role write DTOs and `passport-jwt` dependencies are removed.
