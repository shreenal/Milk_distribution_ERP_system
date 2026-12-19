# Paper: cut log (temporary, delete after sign-off)
Source: `PAPER_BUSINESS_DECISION.md` revision 5 (118 IDs defined as bold line starts, PA-1.1 to PA-21.5; the PA-12 table, the PA-14.x open and resolved tables and the PA-16 list are not bold IDs and are logged below too). Every ID is kept in RULES.md, listed here, or parked in PARKED_RULES.md.
Note: the decision file was not on disk, so the checker ran on a stub listing those 118 IDs, and its code-citation check (FAIL 2 / 2b) was NOT run. Citations were read by eye in `paper.service.ts` and `paper-validation.service.ts` only. Cited `PA-8.10` in the validation service (transfer rule check) is a mis-cite: PA-8.10 is `finalized_at`; the transfer check is PA-8.6 / 8.11.

| IDs | Disposition | Where the truth lives now |
|---|---|---|
| PA-1.1, PA-1.2 | Cut | Role decorators and throttles on `paper.controller.ts`; tests P-AC-1 to P-AC-7. |
| PA-1.3 | Moved to AGENTS.md (G-8) | Any employee reads any paper. |
| PA-2.1..2.4 | Cut | `PAPER_TRANSITIONS`, `PAPER_STATUS_DESCRIPTOR` (verified matches the matrix, including revert); "409 already done / 400 wrong stage / 404 missing" is G-9 plus `ERROR_MESSAGES`; unlock table is `editable` in the descriptor and each module's own rules. |
| PA-3.1, PA-3.2 | Moved to AGENTS.md (G-10) | IST days; sale date = order date + 1 (`DATE_CONFIG`, DB `chk_op_dates`); tests N-G2. |
| PA-3.3 | Cut | Folded into kept PA-5.1. |
| PA-3.4 | Cut | `parseStrictDate` in `paper-date.util.ts`; tests N-G3. |
| PA-3.5 | Cut, CONVERT task | Dead constants (`MAX_FUTURE_DAYS`, `SUCCESS_MESSAGES`, `INVALID_PAPER_ID`, `NO_PAPERS_FOUND`) are in `paper.constants.ts` and unused in `paper.service.ts`. Task: delete them (production code, needs owner approval). |
| PA-4.7 | Cut | Response shape is `{ ...paperView, created }`; HTTP 200 is G-9; test R4-S. |
| PA-4.9 | Kept as limit | RULES PA-4.8 (constant) and PA-14.10. |
| PA-5.2..5.8, PA-5.11 | Cut | `getPaperByDateService`, `getPapersService`, `parseListFilters`, `buildListSummaries`, `getStuckPapersService`, `parseQueryInt`; tests P-R-4..22, N-G6, N-G7, R4-ST, R4-Q, R4-BD. |
| PA-5.6 | Moved to AGENTS.md (G-9) | Digits-only ids via `RawParam` + `ParseIdPipe`; test N-G7. |
| PA-5.10 | Cut | `blockedByFor` in `paper.service.ts`; test R4-B; advisory nature kept in PA-13.2. |
| PA-6.1, PA-6.2 | Cut | `validateNightSubmitReadiness`, `collectNightFailures`; test titles P-NS-*. |
| PA-7.1..7.3 | Cut | `validateMorningSubmitReadiness`, `runCompletionValidations`; tests P-MS-*; delivered 0 / over-delivery belong to Orders (OD-7.4, OD-7.5). |
| PA-8.1 | Cut | `validateFinalizeReadiness`; the part that changes outcomes is in RULES PA-8.4. |
| PA-8.5 | Cut | Response is `{ ...paperView, warnings }`; test R4-S. |
| PA-9.1, PA-9.2, PA-9.4, PA-9.5 | Cut | `PaperReasonDto` / `ReopenPaperDto`; `reopenPaperService`; descriptor `editable`; tests P-RO-*. |
| PA-10.2, PA-10.3, PA-10.5, PA-10.9, PA-10.12, PA-10.13 | Cut | `summarizeForPaper`, `listProblems`, `PROPAGATION_OUTBOX_PROBLEM_AFTER_MS`, `listPropagationProblemsService`, `exportPropagationProblemsCsvService`; route order covered by test P-PR-8; tests P-PR-20, 21, R4-PL. |
| PA-11.3, PA-11.4, PA-11.5 | Moved to AGENTS.md (G-2, G-9) | Limits: `TRANSACTION_CONFIG`, `PAPER_TRANSACTION_TIMEOUT_MS` (kept in RULES PA-14.1, PA-8.7). |
| PA-11.7 | Cut | `paperView` in `paper.service.ts`; test R4-S. |
| PA-11.9 | Cut | Test R4-RA; fragility kept as PA-14.21 / 14.25. |
| PA-12 (table) | Cut | G-9. |
| PA-13.1 | Cut | `PAPER_STATUS_DESCRIPTOR` actions (verified identical to the table). |
| PA-14.23 | Cut (resolved: doc was stale) | RULES PA-20.9. |
| PA-14.12 | Cut | Amended by B10; now G-5 and RULES PA-17.4 to 17.6. |
| PA-14.2..14.9, PA-14.14..14.18 | Cut (resolved) | Outcomes live inside PA-11.1, 6.3, 8.2 to 8.4, 2.5, 20.1, 4.1, 4.8, 9.3, 18, 21, 5.1, 10.7, 10.8. |
| PA-14.15 | Cut (resolved) | Void built, PA-21 (RULES PA-21.3 / 21.5). |
| PA-15 change log | Cut | Git history. |
| PA-16 items 1 to 20 | Cut except one line | RULES "Frontend contract". The rest is UI behavior covered by the UI specs. |
| PA-17.1, PA-17.7 | Cut | Purpose; `order_sheet.no_operation` in `schema.prisma`. |
| PA-18.2 | Cut | `revertMorningSubmitService`; test P-RV-*. |
| PA-19.1, PA-19.2, PA-19.6 | Cut | `getReadiness`, `PaperReadiness`, `PaperProblemItem` / `PaperModule` types; tests P-RD-*. |
| PA-20.3..20.8 | Cut | Controller (ADMIN), `parseAuditFilters`, `PaperAuditAction` enum, migration `20261022_paper_lifecycle_audit`; tests P-AU-*, R4-AG. |
| PA-21.1, PA-21.2, PA-21.4 | Cut | `voidPaperService`, `listVoidedPapersService`; tests R4-V. |
| PA-8.11 (Distributor Transfer part) | Parked (distributor-transfer) | PARKED_RULES.md. The token coupling stays in RULES PA-8.11. |
| Register B10, Q4 (2026-12-16) | Moved to AGENTS.md (G-5) | Legacy no-operation sheets, `server/scripts/no-operation-impact.sql`. |
| Register F1, F2, F4, D3 | Cut | Raw migration + startup check; DB enums; schema; FK Restrict migration. |
| Register F3 | Parked (retention / propagation-queue) | PARKED_RULES.md. |
| Register Q3 | Parked (client-trays) | PARKED_RULES.md. [UNVERIFIED against code.] |
| `PAPER_BUSINESS_DECISION.md` | Deleted (owner sign-off 2026-12-18) | Source of all PA IDs; every ID is kept in RULES.md, logged above, or parked. Recover from git history if needed. |
| `Paper Module Behavioral Specification Discovery.md` | Deleted (owner sign-off 2026-12-18) | Scenario matrix = test titles. Its open decisions were settled by "the code is the source of truth" and recorded in RULES: M2 (reason on generate), M3 (detail order = PA-7.2), M4 (race, PA-10.4 / 10.6), M6 (UTF-16 units), M7 (years before 0100 are 400), M8 (`page` above 100000 is 400), Q14 (PA-6.5 / 7.5), Q19 flags (PA-14.22 to 14.26 stay as accepted limits). M1, M5, M9 were already resolved. Discovery D-1 to D-13 are fixed or closed in its section F. |
| `PAPER_TEST_COVERAGE.md` | Deleted (owner sign-off 2026-12-18) | Coverage map. Pending tests and the `fileParallelism: false` note are in RULES "Known limits"; D-14 and D-15 are in RULES "Frontend contract". |
| `PAPER_SCREEN_FLOW_TRACE.md`, `PAPER_CONTROL_FLOW_TRACE.md`, `PAPER_AUDIT_FLOW_TRACE.md`, `PAPER_HISTORY_FLOW_TRACE.md` | Deleted (owner sign-off 2026-12-18) | Flow traces; derivable from code. |
| Doc-vs-code decisions (2026-12-18) | Code wins | PA-7.5 / 17.3 (marked sheets skipped at morning regardless of lines), PA-14.23 (exports 413 above `PAPER_EXPORT_HARD_LIMIT`, so the open item is retired), PA-17.4 (G-5), D-14 / D-15 (UI as implemented). Code smells left untouched by instruction. |