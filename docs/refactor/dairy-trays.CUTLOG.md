# Dairy Trays: cut log (temporary, delete after sign-off)
Source: `DAIRY_TRAYS_BUSINESS_DECISION.md` (85 defined IDs) + register amendments B8, G3, F4, D1. Every ID is kept in RULES.md, listed here, or parked in PARKED_RULES.md. Verified by `check_rules_coverage.py`.

| IDs | Disposition | Why it is safe |
|---|---|---|
| DT-1.1, DT-1.2, DT-1.3 | Cut | `@Roles` and `@Throttle` on `dairy-trays.controller.ts` (G-8); tests DY-02, DY-04. |
| DT-1.4 | Moved to AGENTS.md (G-8) | No per-paper or per-group scoping, any employee any paper. |
| DT-2.1, DT-2.2, DT-2.3, DT-2.5 | Cut | Status matrix is `PAPER_STATUS_DESCRIPTOR[...].editable` containing `DAIRY_TRAYS` (G-3); message in `dairy-trays.constants.ts`; tests DY-32, DY-33, DY-40. DT-2.4 kept. |
| DT-3.1, DT-3.2 | Cut | Response shape and 404 / invalid id are the service return, `ParseIdPipe` and constants (G-9); tests DY-20, DY-05, DY-06. |
| DT-3.4, DT-3.5, DT-3.7 | Cut (3.7 reason kept in DT-6.2) | Columns, row order and per-session totals are `dairy-trays.builder.ts`; tests DY-23 to DY-25, DY-31, DY-155. |
| DT-4.2, DT-4.3, DT-4.4 | Cut | DTO decorators (`@Min/@Max`, `@IsEnum`, `@ArrayMinSize(1) @ArrayMaxSize(MAX_SAVE_ENTRIES)`), `duplicateKeys` + `DUPLICATE_ENTRY`; tests DY-10 to DY-14. DT-4.1 kept in DT-5.12. |
| DT-5.1 | Cut | Unique key on `dairy_tray_transaction` in `schema.prisma` (paper, session, vehicle, tray type). |
| DT-5.2 | Moved to AGENTS.md (G-2) | Atomic save, 3 attempts, 409. |
| DT-5.4 | Cut | The DTO carries only returns; opening and taken are recalculated in `DairyTraysLedgerService`; test DY-46. |
| DT-5.8, DT-5.9 | Cut | Write is `replaceTrayTransactions`; response `{ success, changed, message, dairyTraysUpdatedAt }` and 200 are pinned by tests DY-43, DY-07 and G-9. No-op token rule kept in DT-5.13. |
| DT-6.1 | Cut | `DairyTrayKey` in `dairy-trays.types.ts`, `buildDairyTrayKey` in `dairy-trays.util.ts`. |
| DT-6.6 | Parked (tray-rules) | Shared tray-rule resolver; see PARKED_RULES.md. |
| DT-8.1 | Cut | `buildLedger` and `dairy-trays.builder.ts`; tests DY-26, DY-27. 8.2, 8.3, 8.4, 8.5 kept (8.5 in the frontend contract). |
| DT-9.3, DT-9.4, DT-9.5, DT-9.7 | Moved to AGENTS.md (G-1, G-2, G-9) | Stale 409, new token returned, rollback, ISO format, lost-response retry, timeout 409. Stale text in `STALE_DATA_MESSAGE`; tests DY-15, DY-45, DY-122. |
| DT-10.4 | Cut | `PAPER_TO_DAIRY_TRAYS_PROPAGATION` in `dependency-register.ts`; DY-97 not testable in the harness. |
| DT-10.5 | Parked (propagation-queue) | Outbox relay, chunking, retries, no retry on business failures, `last_error` cap. |
| DT-10.7 | Moved to AGENTS.md (G-6) | "Master data does not change while a paper is worked on". The tray-type lock is OD-10.15, already in PARKED_RULES.md. |
| DT-10.8 | Cut | `PROPAGATION_OUTBOX_TYPES.DAIRY_TRAYS_FORWARD` and the `PropagationOutboxType` enum are the only dairy job type. |
| DT-10.9 | Parked (docs/operations runbook) | Mandatory post-deployment admin range recalculation. An operator procedure, not an invariant. |
| DT-11.1, DT-11.2, DT-11.3 | Cut | `RecalculateDairyTraysRangeDto`, `MAX_RECALCULATION_RANGE_DAYS`, `requestRangeRecalculationService`, `propagateFromPaperChunk`; tests DY-16, DY-104 to DY-106. 11.4 and 11.5 kept. |
| DT-14.2 | Cut (superseded by F4) | `dairy_tray_transaction.remarks` is gone from `schema.prisma`. The token column is the existing `dairy_tray_paper.updated_at`. |
| DT-14.1 | Kept, amended by D1 | Saves and reconcile are audited (`DAIRY_TRAYS_SAVED`). Only the range recalculation and the missing reason remain. See RULES. |
| Section 0 glossary, 13 HTTP table, 15 resolved items, 16 traceability, 17 comparison with Client Trays, 18 change log | Cut | Code names, G-9, git history. Outcomes live in the rules they created. |
| Register B8, G3 | Kept (DT-4.6) | |
| Register D1 | Moved to AGENTS.md (G-7); residue in DT-14.1 | |
| Register F4 | Cut | See DT-14.2. |
| `Dairy_Trays_Module_Behavioral_Specification_Discovery.md` | Delete | Scenario matrix = test titles (DY-nn); D-1 to D-19 resolved or accepted (D-9 kept as DT-10.10, D-8 as DT-14.5, F-1 as the open frontend item). |
| `DAIRY_TRAYS_TEST_COVERAGE.md` | Delete | Coverage map. Still pending, kept in RULES: DY-161 to DY-164; not assertable: DY-83, DY-87, DY-94, DY-95, DY-97. |
| `DAIRY_TRAYS_FLOW_TRACE.md` | Delete | Flow trace; derivable from code. |
