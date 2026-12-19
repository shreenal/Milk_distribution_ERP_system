# Purchase: cut log (temporary, delete after sign-off)
Source: `PURCHASE_BUSINESS_DECISION.md` (86 defined IDs, PD-1 to PD-86). Every ID is kept in RULES.md, listed here, or parked in PARKED_RULES.md. Verified by `check_rules_coverage.py`.
Note: the source writes IDs as `- **PD-n` bullets and `| PD-n |` table rows, so the checker was run on a normalised copy (bullet and table prefixes stripped); the script itself is unchanged. Some IDs are defined in more than one place in the source (an amendment row plus the original, PD-23 twice in section 2.5, PD-81 only in the change log); they are one rule each.

| IDs | Disposition | Where the truth lives now |
|---|---|---|
| PD-2 | Cut | `@IsInt @Min(1) @Max(PURCHASE_LIMITS.MAX_ID)` in `purchase.dto.ts` and `purchase.constants.ts`; test PU-10. |
| PD-12 | Kept (first-save INSERT part) | RULES "Entry model". The token mechanics are in AGENTS.md (G-1). |
| PD-13, PD-58 | Moved to AGENTS.md (G-1) | Every write uses the same token and the clock-safe `touchIfTokenMatches`; tests PU-15 to PU-17, PU-61 to PU-67, PU-131, PU-134. |
| PD-15 | Cut | One-time pre-check (`diagnostics.sql`, not provided, so not verified). The DB unique key already blocks duplicates and is stricter (RULES PD-14). |
| PD-17 | Cut | A statement that Purchase follows Vehicle Allocation patterns. The outcomes live in G-1, G-2, G-9 and the kept rules. |
| PD-29 | Cut | The service stores the validated quantity and prices from it; test PU-80. |
| PD-31, PD-32 | Cut (superseded) | Replaced by PD-82: purchases carry GST. Nothing in force remains of them. |
| PD-40 | Cut | `fulfillmentPercentage` in `purchase-variance.calculator.ts`; tests PU-35, PU-43. |
| PD-47 | Cut | `morningAllocationPending` is derived in `getPurchases`; test PU-47. |
| PD-49, PD-50, PD-51 | Cut | `buildPurchaseGrids` and `filterPositiveDemand` in `purchase.builder.ts` (columns, rows, allocated products always get a cell); tests PU-31 to PU-34. |
| PD-52 | Cut | `PAPER_STATUS_DESCRIPTOR[...].editable` contains `PURCHASES` (G-3); tests PU-49, PU-60. |
| PD-55 | Cut | 404 `Order paper not found` is G-9 and `PURCHASE_ERROR_MESSAGES`; test PU-07. |
| PD-56 | Cut | `{ message, details[] }` and name-not-id messages are in `purchase.constants.ts` and the validation service; test PU-104. What is reported together is kept as PD-74. |
| PD-57 | Cut | Response shape is the service return; `ignoredEntries[].reason` is the `IgnoredEntry` type; test PU-65. 200 is G-9. |
| PD-59, PD-60 | Cut | Global `forbidNonWhitelisted` pipe (tests PU-08, PU-18); `blankToNull` transform in `purchase.dto.ts` (tests PU-12, PU-13). The meaning of blank is kept as PD-39. |
| PD-71 | Moved to AGENTS.md (G-9) | `@HttpCode(200)` on the three POSTs; test PU-09. |
| PD-72 | Moved to AGENTS.md (G-1, G-2, G-8) | Token format, lost-response 409, timeout 409, any employee any paper; tests PU-17, PU-70, PU-161. |
| PD-80 | Parked (distributor-product-rates) | Same rule as OD-10.8 in PARKED_RULES.md. The consequence for Purchase (reopen, fix the rate, recalculate) is a clause in RULES PD-23. |
| PD-86 | Converted | DB check `chk_pe_gst` (HI-7e, G-4) and the existing `chk_pe_amounts`. [UNVERIFIED: the `chk_pe_gst` migration was not provided; only `chk_pe_amounts` is in the migrations read.] |
| Open items O-1, O-2, O-4 to O-10 | Cut (resolved or covered) | O-1 is PD-14; O-2 is PD-66; O-4 is PD-45; O-5 is PD-48; O-6 is PD-36 (gate also runs on re-finalize); O-7 is PD-34; O-8 is PD-23 (no dairy recalculation); O-9 and O-10 resolved (DT-6.5, PD-77 and PD-78). O-3, O-11 and O-12 stay in RULES "Known limits". |
| Glossary, section 4 HTTP table, section 5 endpoints, section 6 schema, sections 8 and 9 | Cut | Code names; G-9; controller and DTOs; `schema.prisma`; git history. |
| Register B8, B10 | Kept (PD-39) / moved to G-5 | Blank on a saved entry saves 0; no-operation sheets are excluded from requirements (`order-items.repository.ts`, G-5). |
| `purchase-behavioral-spec.md` | Delete | Scenario matrix = test titles (`PU-nn`); D-1 to D-22 and Q1 to Q19 are resolved and their outcomes live in the kept rules. Still open: PU-105, PU-166, PU-210 (kept in RULES). |
| `PURCHASE_TEST_COVERAGE.md` | Delete | Coverage map. Pending items kept in RULES: frontend spec not run, PU-210, PU-105, PU-166. |
| `PURCHASE_FLOW_TRACE.md` | Delete | Flow trace; derivable from code. |
| `PURCHASE_SMALL_PATCHES.md` (if it still exists) | Delete | Patches already applied; not provided here. |
