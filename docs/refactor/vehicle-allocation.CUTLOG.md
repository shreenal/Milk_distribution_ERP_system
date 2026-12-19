# Vehicle Allocation: cut log (temporary, delete after sign-off)
Source: `VEHICLE_ALLOCATION_BUSINESS_DECISION.md`. Each defined ID is kept in RULES.md or listed here. Nothing was parked.

| IDs | Disposition | Where the truth lives now |
|---|---|---|
| VA-1.1, VA-1.2, VA-1.3 | Cut | `@Roles` and `@Throttle` on the controller; tests V-01 to V-04. |
| VA-1.4 | Moved to AGENTS.md (G-8) | No per-group or per-sheet scoping. |
| VA-2.1, VA-2.3 | Cut | `PAPER_STATUS_DESCRIPTOR`, `SESSION_NOT_EDITABLE`; tests V-36, V-54 to V-56. |
| VA-3.1, VA-3.2, VA-3.6 | Cut | `ParseIdPipe`, `ParseEnumPipe`, builder, `findVehicles`; tests V-05 to V-07, V-21, V-27, V-28. |
| VA-4.2, VA-4.3, VA-4.4 | Cut | DTO decorators, `ExpectedUpdatedAt`; tests V-08, V-41, V-49, V-50. |
| VA-5.2 | Moved to AGENTS.md (G-2) | Timeout noted under Known limits. |
| VA-5.11 | Cut | `validateNoDuplicateAllocations` and the unique key; test V-52. Order kept in VA-5.3. |
| VA-5.13 | Merged into VA-5.4 / VA-8.2 | Tests V-51, V-94, V-95. |
| VA-6.2 | Cut | `staleAllocations` / `anomalies` in the service; tests V-30, V-31, V-33. |
| VA-8.5 | Cut | Message builders in the validation service; test V-121. |
| VA-9.3, VA-9.4, VA-9.5 | Cut / G-1 | `STALE_DATA_MESSAGE`, `touchIfTokenMatches`, `advanceToken`; tests V-42, V-140 to V-146. |
| VA-11.1, VA-11.2 | Cut | `schema.prisma`. |
| VA-11.3 | Cut (stale) | Names a removed method. Now `editableExecutionSessions`. |
| Sections 0, 10, 13, 15, 16 | Cut | Code names, G-9, rules above, git history. |
| Amendments B8, B10/F-13, D1, F-10 | Kept | VA-4.1, the B10/F-13 line, VA-12.1. |
| `vehicle-allocation-behavioral-spec.md` | Delete | Scenarios are test titles; Q1 to Q17 are resolved. Open items D-12 and N-5 are in RULES.md. |
| `VEHICLE_ALLOCATION_TEST_COVERAGE.md` | Delete | Coverage map. V-150 and V-190 kept as open items. |
| `VEHICLE_ALLOCATION_FLOW_TRACE.md` | Delete | Derivable from code. |
