# Collections: cut log (temporary, delete after sign-off)
Source: `COLLECTION_BUSINESS_DECISION.md` (69 defined IDs). Each ID is kept in RULES.md or listed here. Verified by `check_rules_coverage.py`.

| IDs | Disposition | Where the truth lives now |
|---|---|---|
| CD-1.3 | Cut | Unknown fields are 400 (global validation); tests S-07, S-76. |
| CD-2.0, CD-2.3 | Cut | Status matrix is `PAPER_STATUS_DESCRIPTOR` (`canEditNight/Morning/AdminCollections`); messages in `collections.constants.ts`; tests S-24, S-50..S-55. |
| CD-3.1, CD-3.2 | Cut | Payload shape and 404 are pinned by tests S-10, S-13. |
| CD-3.5 | Cut | Totals are computed in `collections.builder.ts`; tests S-17..S-19. |
| CD-3.6 | Cut | `compareClients` collator in `collections.repository.ts`; tests S-20, S-21. |
| CD-3.7 | Cut | Columns are `buildGrid`; test S-22. |
| CD-5.2 | Cut | `COLLECTION_AMOUNT.MAX` and decorators; tests S-37, S-38 (placeholder is OPEN CD-14.1). |
| CD-5.4 | Cut | `@ArrayMaxSize(1000)`, `@IsInt/@Min/@Max`; tests S-43..S-45. |
| CD-6.3 | Moved to AGENTS.md (G-2); limit noted | Atomic, retries, timeout 409. |
| CD-7.3 | Cut | Amendments to PA-8.11 and CS-10.3 were applied in those files. |
| CD-9.1, CD-9.3, CD-9.5, CD-9.7 | Moved to AGENTS.md (G-1) | Shared token rules. Tests S-30..S-34. |
| CD-11.1 | Moved to AGENTS.md (G-9) | Saves answer 200. Test S-130. |
| CD-12.1, CD-12.2 | Cut | `@Roles` on the controller (AC-1); tests S-02..S-04, S-08. |
| CD-13.1, CD-13.3, CD-13.4 | Cut | Design comparison with Orders and Client Trays; code is the result. The one lasting "why" is CD-13.2. |
| CD-14.2, CD-14.6, CD-14.9 | Cut (resolved) | Outcomes live in CD-13.2, the removed numbering gap, CD-7.1. |
| CD-14.5 | Merged into CD-4.2 | |
| CD-14.7 | Cut | One-time destructive migration (remark columns dropped, rename must be `RENAME COLUMN`); already applied, lives in the migration. |
| Discovery doc, `COLLECTIONS_TEST_COVERAGE.md` | Delete | Matrix = tests (titles carry S-ids); INV-/SEC- lists restate CD rules; observations O-/D-/Q- are history. Open items D-20..D-22 survive as CD-14.10. |
| Register B8, B10 | Kept (CD-2.1) / moved to G-5 | |
