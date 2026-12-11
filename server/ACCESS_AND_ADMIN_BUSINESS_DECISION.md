# Access and Administration: Business Decisions

**AC-1** Roles `ADMIN` and `EMPLOYEE` are used by name in the role guard and cannot be renamed or deleted (M-5).
**AC-2** The last active administrator cannot be deactivated, demoted or deleted (M-5). Known limit: two administrators changing each other in the same instant can both pass the check; it is an admin-only action and is not wrapped in a serializable transaction.
**AC-3** New passwords are at most 72 bytes (bcrypt limit). Existing longer passwords keep working (L-6).
**AC-4** `POST /auth/login` and `/auth/refresh` answer 200. The refresh endpoint allows 60 per minute per IP (M-3).
**AC-5** The refresh cookie is `Secure` by default when `NODE_ENV=production`; `REFRESH_COOKIE_SECURE=false` overrides it explicitly (M-4).
**AC-6** Swagger (`/api/docs`) is served outside production, and in production only with `ENABLE_SWAGGER=true` (M-4).
**AC-7** The in-memory rate limiter is per process: run one API instance, or add a shared throttler storage (L-7).