# Cash Settlement: cut log (temporary, delete after sign-off)
Source: `CASH_SETTLEMENT_BUSINESS_DECISION.md` (71 bold-defined IDs, CS-1.1 to CS-14.4, plus CS-16.x and CS-18.x which the source defines in a table and a numbered list, and the amendments B8, B10, F-07/F-08, A1/PA-8.3). Every ID is kept in CASH_SETTLEMENT_RULES.md or listed here.
Note: the stock checker crashes when an ID has a letter suffix (`CS-4.2a`) because its sort key mixes int and str. A local copy with a one-line sort-key fix was used; the skill file itself was not changed. The checker's source list holds only the decision file, because the other three files define no `CS-` IDs.

| IDs | Disposition | Where the truth lives now |
|---|---|---|
| CS-1.1, CS-1.2 | Cut | `@Roles('EMPLOYEE')` and `@Throttle` (10 a minute) on `cash-settlement.controller.ts` (G-8); tests S-01 to S-05. |
| CS-1.3 | Moved to AGENTS.md (G-8) | No per-paper or per-route scoping; test S-07. |
| CS-2.1 | Cut | `PAPER_STATUS_DESCRIPTOR[...].editable` (verified: NIGHT_SUBMITTED all four, REOPENED expenses and denominations only); `workflow.builder`; tests S-12, S-50 to S-52. |
| CS-2.3 | Cut | `EDITING_NOT_ALLOWED` in `cash-settlement.constants.ts`; tests S-52, S-55. |
| CS-3.2..CS-3.4 | Cut | `CashSettlementCalculationService` (`getRouteExpenseTotal`, `getRouteNetCash`, `getDenominationAmount`); tests S-14 to S-16, S-25. Negative net is covered by CS-12.2. |
| CS-4.1, CS-4.3, CS-4.5 | Cut | Service return, builder and response DTO; 404 is G-9 and `PAPER_NOT_FOUND`; tests S-10, S-11, S-24. |
| CS-5.1 | Cut | Global `whitelist` and `forbidNonWhitelisted` pipe (main.ts); test S-06. |
| CS-5.2..CS-5.4 | Converted (already) | DTO decorators plus `CASH_SETTLEMENT_LIMITS`; blank = 0 is B8; zero expense rejected by `MIN_EXPENSE_AMOUNT`; tests S-35 to S-37. Open cap item kept as CS-16.1. |
| CS-5.5 | Cut (superseded) | F-07 / F-08: more than 2 decimals is 400, never rounded (`DecimalNumber`); tests S-36b, S-68, `financial-validation.regression.spec.ts`. The old "database rounds" text is retired. |
| CS-5.6 | Cut | Required eight fields are the DTO; test S-39. |
| CS-5.7, CS-5.8 | Merged into CS-2.2 | Duplicate checks in the validation service before the transaction; tests S-40 to S-42. |
| CS-6.1, CS-7.1, CS-8.1, CS-9.1 | Cut | Status matrix is data (see CS-2.1). |
| CS-8.2 | Cut | `@@unique([order_paper_id, employee_id])` in `schema.prisma` plus `validateNoDuplicateEmployees`; test S-87. One-row-per-employee also stated in kept CS-8.4. |
| CS-9.4 | Cut | `deposit_reference` column no longer in `schema.prisma`; test S-06 rejects the field. |
| CS-10.2 | Cut | `cashSettlementUpdatedAt` in the service return; test S-11. |
| CS-10.4, CS-10.5 | Moved to AGENTS.md (G-1) | Compare first, atomic advance, no-op never advances, new token returned. Code: `touchIfTokenMatches`, `runTransactionSave`; tests S-34, S-44, S-102, S-103, S-116, S-117. |
| CS-10.6 | Moved to AGENTS.md (G-2) | Serializable, 3 attempts; tests S-113 to S-115 (seams). |
| CS-10.7..CS-10.9 | Moved to AGENTS.md (G-1, G-2) | Timeout 409, lost-response 409, token format; tests S-112, S-114, S-33. The null and date-only edges are kept in CS-10.1. |
| CS-11.1 | Cut | `runSave` returns `{ success, changed, cashSettlementUpdatedAt, ...view }`; tests S-100, S-101. Frontend half kept as CS-18.2. |
| CS-11.2 | Moved to AGENTS.md (G-9) | `@HttpCode(200)` on the four POSTs; test S-104. |
| CS-12.1 | Merged into CS-12.4 | `{ message, details[] }` shape is `validateMorningSubmitReadiness` and the constants; tests S-135, S-137. |
| CS-13.1, CS-13.2 | Moved to AGENTS.md (G-9) | 404 and `{ message, details[] }` conventions. |
| CS-14.4 | Moved to AGENTS.md (G-7) | G-7 now names Cash Settlement. Entity `cash_settlement`, action `SAVE_<SECTION>` and the payload as `details` are in `runSave` in `cash-settlement.service.ts`. |
| CS-14.1, CS-14.2 | Cut | One-time destructive migration (remarks and `deposit_reference` dropped), already applied; columns absent from `schema.prisma`. |
| CS-14.3 | Moved to HI-1 | `order_sheet.group_name` snapshot and backfill live in `HISTORICAL_INTEGRITY_BUSINESS_DECISION.md`; the read side is kept as CS-4.6. |
| CS-16.2..CS-16.10 | Cut (resolved) | Outcomes live in kept CS-3.1, CS-6.5, CS-3.7, CS-4.2, CS-10.5 (G-1), CS-12.2, CS-12.3, CS-4.4 / CS-18.3. CS-9.4 is above. CS-16.1 stays open in RULES. |
| CS-17 traceability, glossary (section 0), CS-15 table, change log | Cut | Git history and code names. The six "not applied" outcomes are kept as one bullet under Known limits. |
| DQ1..DQ11, S1..S36 | Cut (resolved) | Outcomes live in the rules they created (DQ1 = CS-6.4 / 9.2, DQ2 = CS-8.4, DQ3 = G-9, DQ4 = G-8, DQ5 / DQ6 = CS-18.6 / 18.8 / 18.9, DQ7 = G-1 / G-2, DQ8 = CS-10.3, DQ9 = CS-3.5). |
| CS-18.1..CS-18.9 | Kept, compressed | Frontend contract in RULES, verified against the page, both hooks and the UI spec. |
| Register B8, F-07 / F-08 | Converted (already) | DTO `blankOrNullToZero` and `DecimalNumber`; `financial-validation.regression.spec.ts`. |
| Register B10, F-04 | Moved to AGENTS.md (G-5) | `validateSheetsBelongToPaper` rejects no-operation sheets; `cash-settlement.no-operation.regression.spec.ts`; repository read filters `no_operation: false`. |
| Register A1 / PA-8.3 | Kept | CS-12.4, CS-12.5. |
| `CASH_SETTLEMENT_BUSINESS_DECISION.md` | Delete (after sign-off) | Source of every CS ID; each is kept above or logged here. Recover from git if needed. |
| `Cash Settlement Module Behavioral Specification Discovery.md` | Delete | Scenario matrix = test titles (`S-nn`); D-1 to D-15 resolved or accepted. Surviving items: D-11 (GET not in a snapshot), D-13 / D-14 (id caps, wording), D-10 (seams), O-10 (dead code, left as is by the owner), O-11 ("count"), the second-observer question; all kept under Known limits except the dead code. |
| `CASH_SETTLEMENT_DISCOVERY_AMENDMENT.md` | Delete | Corrected the S-121 row; the one-way coupling is kept in CS-10.3. |
| `CASH_SETTLEMENT_TEST_COVERAGE.md` | Delete | Coverage map. Pending items kept under Known limits: S-53, submit/finalize in S-119, S-113 to S-115 seams. |
| `docs/CASH_SETTLEMENT_FLOW_TRACE.md` (not one of the four, proposed) | Delete | Flow trace; derivable from code. AGENTS.md already lists flow traces as deleted for good. |
