# Orders: cut log (temporary, delete after sign-off)
Source: `ORDERS_BUSINESS_DECISION.md` (132 defined IDs) + 4 register amendments. Every ID is kept in RULES.md, listed here, or parked in PARKED_RULES.md. Verified by `check_rules_coverage.py`.

| IDs | Disposition | Why it is safe |
|---|---|---|
| OD-1.1, OD-1.2 | Cut | Roles are `@Roles('EMPLOYEE')` on the controller (AC-1; test S-02). Throttle numbers are `@Throttle`. |
| OD-2.1, OD-6.1, OD-7.1 | Cut | The status matrix is data: `PAPER_STATUS_DESCRIPTOR`; tests S-47, S-95, S-103. |
| OD-2.4, OD-11.5 | Cut | Exact messages are in `orders.constants.ts` and the service, asserted by tests. |
| OD-3.3, OD-3.5 | Cut | Sorting and totals are in the repository and builder; test S-21. |
| OD-4.3 | Moved to AGENTS.md (G-9) | Global pipe, not Orders. |
| OD-5.5 | Cut | The DTO decorators (`@ArrayMaxSize(5000)`, `@Min/@Max`); tests S-35, S-45. |
| OD-6.4 | Cut | Same rule as OD-12.8, kept there. |
| OD-6.7..6.9 | Cut | Create / update paths are `BillingService`; new-line and cancel specifics kept in OD-6.5 and OD-6.10. |
| OD-6.14, OD-7.10 | Cut | Response shape is the service return; tests S-30, S-80. |
| OD-7.2, OD-12.1..12.6 | Moved to AGENTS.md (G-1, G-2) | Shared by every module's save. |
| OD-7.9 | Merged into OD-12.8 and OD-3.4 | The flag is set only when something was processed. |
| OD-9.3 | Cut (superseded) | Replaced by OD-9.9. |
| OD-9.9..9.11 | Cut, pointer kept | Formula is `calculateLineBilling` + `line-billing.util.spec.ts`; rate basis is PG-1, PG-2. |
| OD-11.2 | Cut | Order of checks is the service body; tests S-100..S-104. Invariants kept in OD-11.1 / 11.3 / 11.4. |
| OD-13.4 | Cut | Negative-delivered validator exists but cannot fire (DB check `chk_osi_qty`); test S-134. |
| OD-14.1 | Moved to AGENTS.md (G-9) | Global status conventions. OD-14.2 kept. |
| OD-15.1..15.7 | Cut (resolved) | Resolution history. Outcomes live in OD-9.7, OD-8.3, OD-7.6, OD-1.3, etc. OD-15.8 and 15.9 kept. |
| OD-17.7 | Parked (operations runbook) | An operator procedure, not an invariant. |
| OD-9.12, OD-9.13 | Parked to Products | MAX GST 28 and product name/HSN belong to the products module. (OD-9.13 is a duplicate ID in the source; the DB invariant half is HI-7e and PG-10.) |
| OD-8.10, OD-8.11 | Parked to client-categories / procurement-rules / distributors | Master-data guards, not Orders behavior. |
| OD-10.6..10.12, OD-10.14..10.16 | Parked to masters (products, rates, clients, order units, tray rules, tray types) | Guards on master edits. OD-10.12 pattern also in AGENTS.md (G-6). |
| Register B8 | Kept (OD-5.1) | |
| Register B10, F-13 | Kept in AGENTS.md (G-5) and OD-17 | |
| Register D1 | Moved to AGENTS.md (G-7) | |
| Section 0 glossary, section 16 change log | Cut | Git history and the code names are the glossary. |

Source-file level: `Orders Module Behavioral Specification Discovery`, `ORDERS_TEST_COVERAGE.md`, `docs/ORDERS_FLOW_TRACE.md`, `docs/DECISION_REGISTER_IMPLEMENTATION.md` are deleted. Their content is tests, code, or history (see the summary message).
