# Client Trays: cut log (temporary, delete after sign-off)
Source: `CLIENT_TRAYS_BUSINESS_DECISION.md` (84 defined IDs). Every ID is kept in RULES.md, listed here, or parked in PARKED_RULES.md. Verified by `check_rules_coverage.py`.

| IDs | Disposition | Where the truth lives now |
|---|---|---|
| CT-1.1, CT-1.2 | Cut | `@Roles` on `client-trays.controller.ts` (G-8); tests in `client-trays.scenario.access.spec.ts`. |
| CT-1.3 | Cut | `@Throttle` decorators on the controller (10 save, 5 recalculate, 5 reconcile per minute). |
| CT-2.1 to CT-2.4 | Cut | Status matrix is `PAPER_STATUS_DESCRIPTOR` and `workflow.builder` (`editable` flag, G-3); status 400 in the service. The ordered-versus-delivered part is kept as CT-6.5. |
| CT-3.1, CT-3.2, CT-3.3, CT-3.4, CT-3.6 | Cut | Response shape, 404, columns, row order and totals are `client-trays.builder.ts` and `client-trays.scenario.reads.spec.ts`; UI columns T-120. Visibility kept as CT-8.1. |
| CT-4.1 | Cut (limit kept as CT-5.12) | `@IsInt @Min(0) @Max(MAX_RETURNED_TRAYS)` in `save-trays-entries.dto.ts`; constant is 2000. |
| CT-4.2, CT-4.3 | Cut | `@IsInt @Min(1)`, `@IsIn` category, `@ArrayMinSize(1) @ArrayMaxSize(5000)` in the DTO. |
| CT-4.4 | Cut | `common/transactions/validation/duplicate-entry.ts`; save spec. |
| CT-4.7 | Merged into CT-5.3 | Validation order is the first item of CT-5.3. |
| CT-5.2 | Moved to AGENTS.md (G-2) | Atomic, 3 attempts, 10 s timeout = 409. Accepted limit noted in RULES. |
| CT-5.6 | Merged into CT-5.5 | "Tray row not found" and the zero-entry edge are in CT-5.5. |
| CT-5.8, CT-5.9 | Cut | Write is `replaceTrayTransactions` (restricted to the sheet, CT-7.3); response shape and 200 are pinned by tests and G-9; no-op token is in CT-5.14. |
| CT-6.2 | Converted | `chk_ctt_closing` and `chk_ctt_nonneg` (migration `20261206143446_integrity_hardening_raw`, validated by `20261208150000_validate_integrity_checks`). |
| CT-8.3 | Merged into CT-8.1 | |
| CT-8.4 | Merged into CT-5.7 / CT-8.1 | Read-only inactive column; UI test T-120. |
| CT-8.5 | Cut | `client-trays.builder.ts`. |
| CT-9.2, CT-9.3, CT-9.4, CT-9.5 | Moved to AGENTS.md (G-1, G-2) | Token mandatory, stale 409, new token returned, rollback. Tests in `client-trays.scenario.concurrency.spec.ts`. |
| CT-10.5 | Cut | `dependency-register.ts` and `dependency-orchestrator.service.ts`; PA-8.7 step 1. |
| CT-10.6 | Parked (propagation-queue) | Outbox, relay every 5 s, chunks of 20, 5 retries, 2-minute re-queue, fixed sheet order. Also stated in PA-10.1. |
| CT-11.1, CT-11.2 | Cut | `recalculate-client-trays.dto.ts`, `MAX_RECALCULATION_RANGE_DAYS = 31`; `client-trays.scenario.recalc.spec.ts`. Effect kept as CT-11.3. |
| CT-12.1 | Cut (dead-code note kept) | PA-6.3 supersedes it. The unused functions are noted under Known limits. |
| CT-12.2 | Merged into CT-4.6 | |
| CT-12.3 | Cut | Restates CT-5.5 and CT-6.6. |
| CT-14.1 | Superseded | D1: every real save writes `CLIENT_TRAYS_SAVED` (`client-trays.service.ts`, G-7). The "no audit trail" text is stale. |
| CT-14.2, CT-14.3 | Cut | One-time migrations, already applied. `schema.prisma` has `category` required and no `remarks` or `expected_trays_taken`. |
| CT-14.5 | Parked (tray-rules) | Rule matching: brand, group, type wildcard; packaging only if `applies_to_packaging`; most specific wins; lowest id breaks ties. |
| CT-13 | Cut | HTTP table. G-9 and the tests. |
| CT-15.1 to CT-15.7 | Cut (resolved) | Outcomes live in CT-6.6, CT-7.2, CT-11.4/11.5, CT-4.6, CT-5.7/5.11, CT-5.12, CT-6.3. |
| CT-15.8 | Cut (resolved) | Superseded by CT-6.7 (the move is refused). Implemented in `clients.service.ts`. |
| CT-15.9 | Kept as open item | Under CT-10.9 / 10.10 in RULES. |
| Discovery doc | Delete | Scenario matrix = test titles; D-1 to D-15 resolved; Q1 to Q16 are history. D-16 resolved by CT-6.7; D-17 kept in the Frontend contract. |
| `CLIENT_TRAYS_TEST_COVERAGE.md` | Delete | Coverage map. Still pending: tests T-158 to T-162 (kept in CT-5.10) and the stale T-157 `it.todo`. |
| `CLIENT_TRAYS_FLOW_TRACE.md` | Delete | Flow trace; derivable from code. |
| Register B8, B10, D1, G3, F-13 | Kept (CT-4.6) / moved to G-5 / G-7 | G3 (client sends only edited cells) is in CT-4.8. |
