# AGENTS.md: backend rules for AI agents and humans
Milk distribution system. `server/` NestJS + Prisma + PostgreSQL. `client/` React + Electron.
Code is the source of truth for WHAT it does. Rules files are the source of truth for WHY and for what must never change.

## How to work (read first)
1. Read the module's `RULES.md` before changing a module (`server/src/modules/**/RULES.md`). It holds only non-obvious decisions.
2. If a rule and the code disagree, the rule wins: fix the code, or ask. If no rule covers the behavior, STOP and ask. Never infer a business rule from code or from a test.
3. Never edit a rule file to match code. A behavior change needs a new or amended rule ID, approved by the owner, BEFORE the code change.
4. Rule IDs are stable and never reused. Cite them in code comments and test titles (`S-nn` / `OD-n.n`). A retired ID stays retired.
5. Do not add Markdown that describes code (endpoints, DTO shapes, flows, change logs). Put it in a type, a constant, a test, or git history.
6. When a code change touches a rule, update that one `RULES.md` in the same change. No other doc should need an edit.

## Where each kind of truth lives
| Truth | Home |
|---|---|
| Paper statuses, edges, what each status allows | `workflow/constants/workflow-status.constants.ts` (`PAPER_TRANSITIONS`, `PAPER_STATUS_DESCRIPTOR`) |
| Billing formula | `common/utils/line-billing.util.ts` + its spec |
| Error and success messages | the module's `*.constants.ts`, asserted by tests |
| Request shape, ranges, limits | DTO decorators |
| Frozen columns, money checks | DB triggers and `chk_*` constraints (migrations) |
| Behavior of a scenario | test titled with its ID |
| Business decision, invariant, accepted risk, "why" | the module's `RULES.md`, or the files below |

## Cross-module decision files (keep, each small)
`PRICING_AND_GST_BUSINESS_DECISION.md` (PG), `HISTORICAL_INTEGRITY_BUSINESS_DECISION.md` (HI), `ACCESS_AND_ADMIN_BUSINESS_DECISION.md` (AC), `workflow/STATE_MACHINES.md`. Paper (PA) now has `server/src/modules/transactions/paper/RULES.md`; `PAPER_BUSINESS_DECISION.md` is deleted.  Deleted for good: flow traces, discovery docs, coverage maps, implementation summaries (use git).

## Global rules (apply to every module; modules do not repeat them)
- **G-1 Concurrency token.** Every mutation sends `expectedUpdatedAt`. Omitted = 400, never defaulted. Explicit `null` is valid only while the stored token is null; otherwise 409. A value must be ISO-8601 (unparseable = 400) and equal the stored token (else 409; date-only strings are valid ISO and just mismatch). The token is compared BEFORE entry validation and before any no-op shortcut, so a stale token is 409 even for a no-op. It advances once per request that changes data, in the same transaction, and rolls back with it. A no-op returns the current token unchanged. A retry after a lost response is 409 (accepted, no idempotency key). Save responses return the new token. Paper actions have NO token (they use status + serializable transaction, PA-11.2). `ExpectedUpdatedAt` decorator + `optimisticConcurrency`; no `@IsOptional()` on it.
- **G-2 Atomic saves.** One serializable transaction per save, at most 3 attempts on a serialization failure, then 409 "conflicted with another update". A transaction over its limit (10 s; 30 s for Paper submit/finalize) saves nothing and answers 409 "took too long". Always use `runSerializableTransaction`. [verified in `with-serializable-retry.ts`: waits 100 ms x attempt; the max-attempts value is `TRANSACTION_CONFIG.MAX_RETRIES`, documented as 3 (PA-11.4)]
- **G-3 Status gating.** Ask `WorkflowStateService` / `PAPER_STATUS_DESCRIPTOR`. Do not add `status ===` or `!==` tests (STATE_MACHINES.md).
- **G-4 Money.** Only `calculateLineBilling` computes money: round once per line, `total = taxable + gst`. All stored rates are basic (GST-exclusive). GST % is frozen on the line (HI-8). No client may send a price, rate, GST or amount. DB checks `chk_osi_bill`, `chk_pe_gst`, `chk_mp_gst` back it (HI-7e).
- **G-5 No-operation sheets (B10, F-13).** A sheet with `no_operation = true` rejects every Orders, Collections, Client Trays and Cash Settlement write, plus product add/remove and reprice. Its data is excluded from reports, route cash, allocation and purchase requirements, tray propagation. Legacy data on such a sheet is kept, read-only, never auto-deleted. Marking is refused while non-zero Orders or Collections data exists.
- **G-6 Master-data guards and history.** Anything used by a finished transaction is locked or snapshotted (HI-1): replace by "create new, deactivate old". A guard and its write share ONE serializable transaction and every read the guard depends on uses that transaction (HI-3, OD-10.12). Foreign keys of historical data are RESTRICT (HI-2). Master data should not change while a paper is being worked on.
- **G-7 Audit.** Every real save of Orders, Collections, Client Trays, Dairy Trays, Vehicle Allocation and Cash Settlement writes one `change_audit_log` row via `recordChange` in the same transaction (D1). No-op saves write nothing. Audit rows are never purged.
- **G-8 Access.** Roles are exactly `ADMIN` and `EMPLOYEE`; ADMIN passes EMPLOYEE routes. No per-group or per-sheet scoping: any employee may read and edit any sheet (OD-1.3, CD-12.3, PA-1.3). Non-ADMIN callers get the six `/orders/.../items` money fields as 0 (OD-4.2). In both reports, non-ADMIN callers get online/bank collection amounts and purchase rate/amount as 0 (B6). Collections removes its admin columns for non-ADMIN callers; the fields are absent, not 0 (CD-3.8). The Purchase screen shows purchase amounts to every role (PURCHASE_RULES B6).
- **G-9 HTTP.** Business or validation failure 400. Missing sheet/paper 404. Stale token, serialization exhausted, unique/foreign-key/check violation (by SQLSTATE), timeout 409. Saves answer 200, not 201. URL ids are digits only, 1..2147483647, else 400 "Invalid id" (`007` reads as 7). Unexpected errors are masked as 500 with `requestId`.
- **G-10 Dates.** Business dates and rate validity are Asia/Kolkata calendar days. Sale date = order date + 1.
- **G-11 Frozen columns.** Triggers reject UPDATE of frozen columns of `order_sheet_items` and `purchase_entry`. Deliberate maintenance only: `SET LOCAL app.allow_frozen_update = 'on'` in the transaction. [trigger migration not read: list unverified]

## Tests
Specs live next to the module as `<module>.scenario.<area>.spec.ts`, built on `test/helper/<module>-harness.ts`. Every test title starts with its scenario or rule ID so `vitest -t "S-69"` runs one. A rule that can be a test should be one.