# Distributor Transfer: RULES

Scope: `modules/transactions/distributor-transfer/`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable.
Not repeated here: global rules in `/AGENTS.md` (G-1 token, G-2 atomic saves, G-5 no-operation, G-7 audit, G-9 HTTP, G-13 save contract); messages in `distributor-transfer.constants.ts`; request shape in the DTO; grid in the builder.

## Manual generate and finalize path

- DTF-1 (C1) Manual `POST /distributor-transfer/:paperId/generate` is a no-op when the computed transfer set equals the stored set (no create, update or delete). Check order: paper (404), status (400), token read-only compare (409, stale wins even for a no-op), compute and validate rules, diff. If nothing changes: 200, `changed: false`, current token, no write, no token advance, no audit. Otherwise compare-and-advance `order_paper.updated_at` (G-1), write, audit.
- DTF-2 The internal finalize path (`skipAuthorization: true`, called by Paper finalize) is unchanged: no status check, no token check, no separate audit (Paper `FINALIZED` already audits).
- DTF-3 (C3) The transfer source query excludes sheets with `no_operation = true`. This applies to the internal finalize path too, because both paths use the same service.
- DTF-4 (C2) A manual generate that changes data writes one `change_audit_log` row via `recordChange` in the same transaction: action `DISTRIBUTOR_TRANSFER_GENERATED`, entity `distributor_transfer`, paperId set, actor id set. The internal finalize path writes no transfer audit row.
- DTF-5 A no-op generate writes nothing (G-7).
