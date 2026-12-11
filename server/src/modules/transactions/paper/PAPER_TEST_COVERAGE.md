# Paper: scenario-to-test coverage map

Written against the approved matrix (sections C and F of the discovery) and PAPER_BUSINESS_DECISION.md; where F
(revision 2) differs from C, F wins.

# Revision 6: current run (2026-12-08)

**Run against the test database: every Paper spec passes.** Changes made so the suite matches the implementation:

| Test                                                                                        | Change                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paper.scenario.revision4.spec.ts`                                                          | The CSV reader had lost its `+` characters (`i++`, `i + 1`, `cell +=`), so the whole file failed to parse. Restored. R4-AX-3 now expects a digit cell (`1`) unprefixed: only `= + - @ TAB CR` are neutralised.                                      |
| P-R-17d                                                                                     | The summary is read as ADMIN (the helper's default), so `last_error` is visible. P-R-17e keeps the EMPLOYEE masking.                                                                                                                                |
| P-G-22                                                                                      | `chk_op_dates` ties `sale_date` to `order_date`, so no valid row can occupy the ordering date alone. The unique-violation path is driven by a repository seam (P2002, and the re-query finds no paper).                                             |
| P-MS-5c, P-MS-6, P-MS-16, P-NS-9, P-NS-11, P-RD-1b, P-RD-4a, P-RD-12, P-RD-13, P-F-11, N-F3 | The negative-value "DB seams" can no longer be written (`chk_cc_nonneg`, `chk_osi_qty`). They spy on the owning module's validation service instead, so aggregation, ordering, deduplication and the `Sheet "<route>": ` prefix are still asserted. |

# Revision 5: alignment with the current implementation (PAPER_BUSINESS_DECISION.md revision 4)

**Not run.** The sections below this one are history; where they disagree, this section wins. Frontend files and
specs were not provided and are not covered (open question Q18 in the behavioral specification, section G.5).
Syntax of every changed file was checked; nothing was executed against the test database.

## Harness changes

| File                | Change                                                                                                                                                                                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orders-harness.ts` | `call` accepts `'put'`                                                                                                                                                                                                                                                           |
| `paper-harness.ts`  | `noOp` is PUT; `finalize` takes a body; `problems(token, qs)`; new `byDate`, `stuck`, `sync`, `voidPaper`, `voided`, `auditAll`, `auditExport`, `problemsExport`, `rowRetry`, `rowDismiss`; new `MSG` entries; `cleanup` also purges `paper_void_log` (the app never deletes it) |

## Amended existing specs

| Spec                                               | Scenarios                                                                                                            | Why                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| access                                             | P-AC-1..3 (new endpoints, `put`), P-AC-5 (void, per-row, exports), P-AC-6 (no-op via PUT), new P-AC-6b (sync 20/min) | PA-1.1, PA-1.2, PA-17.5                           |
| generate                                           | P-G-1..25                                                                                                            | response is `{ paper, ... , created }`            |
| reads                                              | P-R-4, 4b, 5, 6, 16, 17 (admin token), new 17e                                                                       | by-date, strict list, masking                     |
| no-operation                                       | P-N-1, 3, 4, 9a; new todo P-N-4b                                                                                     | PUT; audit holds changed ids only (flag PA-14.22) |
| night, morning, finalize, reopen-revert            | success-body assertions use `res.body.paper.*`; P-F-9b                                                               | PA-11.7                                           |
| propagation, propagation-extra, audit, reads-extra | `{ requeued }` / `{ dismissed }` use `toMatchObject` (answers carry `propagation`)                                   | PA-10.4, PA-10.6                                  |
| audit                                              | P-AU-6 now expects the delete to be refused                                                                          | HI-5 (FK RESTRICT)                                |
| concurrency                                        | P-C-2a, P-C-3a assert `Retry-After: 1`                                                                               | PA-11.9                                           |
| reads-extra                                        | N-G6c (page 100000 ok, 100001 is 400), N-A2b (finalize rejects unknown field)                                        | PA-5.4, PA-11.6                                   |
| revision3                                          | P-R-23                                                                                                               | `date` is not a list parameter                    |

Untouched because still correct: readiness, finalize-extra, atomicity, morning, night (except body paths above).

## New file: `paper.scenario.revision4.spec.ts`

| Scenario group                             | Tests | Spec               |
| ------------------------------------------ | ----- | ------------------ |
| R4-S shape                                 | 3     | PA-11.7            |
| R4-B blockedBy                             | 3     | PA-5.10            |
| R4-ST stuck                                | 5     | PA-5.11            |
| R4-E expectedStatus                        | 5     | PA-11.8            |
| R4-M masking                               | 1     | PA-10.10           |
| R4-RA Retry-After                          | 2     | PA-11.9            |
| R4-V void                                  | 8     | PA-21              |
| R4-PR per-row propagation                  | 7     | PA-10.11           |
| R4-PL problems paging / export             | 5     | PA-10.12, PA-10.13 |
| R4-AG cross-paper audit, R4-AX exports     | 6 + 3 | PA-20.6..9         |
| R4-SY sync, R4-H1 / H2 route-name snapshot | 3 + 2 | PA-4.11, HI-1      |
| R4-Q, R4-BD queries, by-date               | 3     | PA-5.2, PA-5.4     |
| R4-A1 role source                          | 2     | PA-4.8             |

## Flags (code kept as is; business decision needed)

| ID             | Point                                                              |
| -------------- | ------------------------------------------------------------------ |
| F-1 / PA-14.22 | No-operation audit cannot tell mark from unmark (`it.todo` P-N-4b) |
| PA-14.23       | Exports stop at 500 / 200 rows without a marker                    |
| PA-14.24       | Void ignores product selections and no-op marks                    |
| PA-14.25       | `Retry-After` depends on message text                              |
| PA-14.26       | Live route name in Paper views                                     |

## Assumptions and risks of the unrun suite

1. R4-ST filters the stuck list to its own papers; it assumes fewer than 100 older unfinished papers in the test database.
2. R4-PL / R4-PR assume the ids of rows seeded back to back are consecutive.
3. `orders-harness.ts` still builds the app with the stock `ValidationPipe`; `main.ts` uses `StrictParamValidationPipe`. Paper reads ids through `RawParam`, so Paper is unaffected, but other modules' id tests would not see the production pipe. Recommended: use the same pipe in the harness.
4. HI-5 refusal of `DELETE user` through the API (`UsersService`) is not tested here (file not provided); P-AU-6 tests the database restriction.
5. The distributor-transfer specs (P-MS-13/14, P-F-11) were not re-read because `DistributorTransferValidationService` was not provided.

## First run result

Backend: 352 passed, 2 failed, 4 todo. Frontend: 166 passed, 2 failed, 2 todo.

| Failing test                         | Cause                                  | Action                                     |
| ------------------------------------ | -------------------------------------- | ------------------------------------------ |
| reads P-R-10 `?page=abc`             | Implementation defect D-16             | Fix `paper.controller.ts` (test unchanged) |
| generate P-G-18                      | Stale test setup (not a code defect)   | Create the existing paper past DRAFT       |
| ui-context P-FE-8 retryPropagation   | Implementation defect D-14 (predicted) | Fix `PaperContext.tsx` or amend PA-16.2    |
| ui-context P-FE-8 dismissPropagation | Implementation defect D-14 (predicted) | same as above                              |

## Files (target locations)

| File                                                          | Location                       | Scenarios                                                   |
| ------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| paper.scenario.access.spec.ts                                 | backend, paper/                | P-AC-1..7 (existing)                                        |
| paper.scenario.generate.spec.ts                               | backend                        | P-G-1..25 (existing)                                        |
| paper.scenario.reads.spec.ts                                  | backend                        | P-R-1..18, P-W-1..7 (existing)                              |
| paper.scenario.no-operation.spec.ts                           | backend                        | P-N-1..10 (existing)                                        |
| paper.scenario.night.spec.ts                                  | backend                        | P-NS-1..16 (existing)                                       |
| paper.scenario.morning.spec.ts                                | backend                        | P-MS-1..19 (existing)                                       |
| paper.scenario.finalize.spec.ts                               | backend                        | P-F-1..25, P-AU-8 (existing)                                |
| paper.scenario.reopen-revert.spec.ts                          | backend                        | P-RO-1..10, P-RV-1..6 (existing)                            |
| **paper.scenario.readiness.spec.ts**                          | backend                        | P-RD-1..11                                                  |
| **paper.scenario.propagation.spec.ts**                        | backend                        | P-PR-1..19                                                  |
| **paper.scenario.audit.spec.ts**                              | backend                        | P-AU-1..7                                                   |
| **paper.scenario.concurrency.spec.ts**                        | backend                        | P-C-1..10                                                   |
| **paper-ui.harness.tsx**                                      | frontend, features/paper/test/ | fixtures, context factory, MasterSection stub               |
| **paper.scenario.ui-context.spec.tsx**                        | frontend, features/paper/test/ | P-FE-1, 4, 5, 6, 7, 8, 9, 10, 11, 13                        |
| **paper.scenario.ui-components.spec.tsx**                     | frontend, features/paper/test/ | P-FE-2, 3, 5, 6, 10, 12, 13 (display)                       |
| **paper.scenario.atomicity.spec.ts** (second pass)            | backend                        | N-T1a..i, N-T2, N-T3                                        |
| **paper.scenario.finalize-extra.spec.ts** (second pass)       | backend                        | N-F1..N-F9 (N-F10 is inside P-F-12)                         |
| **paper.scenario.reads-extra.spec.ts** (second pass)          | backend                        | N-G1..N-G4, N-G6..N-G9, N-A2, N-M2                          |
| **paper.scenario.propagation-extra.spec.ts** (second pass)    | backend                        | N-P1..N-P5                                                  |
| **paper.scenario.ui-context-extra.spec.tsx** (second pass)    | frontend, features/paper/test/ | N-U2, N-U3                                                  |
| **paper.scenario.ui-components-extra.spec.tsx** (second pass) | frontend, features/paper/test/ | N-U5                                                        |
| **paper.scenario.api-contract.spec.ts** (second pass)         | frontend, features/paper/test/ | N-U4a..d                                                    |
| **paper.scenario.revision3.spec.ts** (revision 3)             | backend                        | P-R-19..25, P-PG-1..3, P-RD-12..15, P-PR-20..21, P-AU-9..14 |

## New files: scenario -> test

| Scenario                             | Test(s)                                                         | Status                                                  |
| ------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------- |
| P-RD-1                               | 1a, 1b                                                          | implemented                                             |
| P-RD-2                               | 2a, 2b                                                          | implemented                                             |
| P-RD-3                               | 3                                                               | implemented                                             |
| P-RD-4                               | 4a, 4b                                                          | implemented                                             |
| P-RD-5                               | 5                                                               | implemented                                             |
| P-RD-6                               | 6                                                               | implemented                                             |
| P-RD-7                               | 7 x 5 statuses                                                  | implemented                                             |
| P-RD-8                               | 8                                                               | implemented                                             |
| P-RD-9                               | 9                                                               | implemented (seam: spy)                                 |
| P-RD-10                              | 10a, 10b, 10c                                                   | implemented                                             |
| P-RD-11                              | 11                                                              | smoke only (see blockers)                               |
| P-PR-1, 2, 3                         | retry tests (3 uses real processor by hand)                     | implemented                                             |
| P-PR-4..7, 9, 10                     | dismiss / access / missing paper tests                          | implemented                                             |
| P-PR-8                               | 8a, 8b                                                          | implemented                                             |
| P-PR-11..16                          | relay/worker block (real classes, fake queue service)           | implemented (seam)                                      |
| P-PR-17                              | superseded by PA-10.7; asserts the part that still holds        | implemented, reinterpreted                              |
| P-PR-18                              | reopen and finalize with propagation in any state               | implemented                                             |
| P-PR-19                              | supersede rule                                                  | implemented                                             |
| P-AU-1..7                            | audit spec (P-AU-3 generate half is P-G-2; P-AU-8 is in P-F-15) | implemented                                             |
| P-C-1, 2                             | double click, retry x3                                          | implemented                                             |
| P-C-3                                | 3a..3d                                                          | 3e blocked (todo)                                       |
| P-C-4, 5                             | stale tokens CS / DT / Collections                              | implemented; "reverse" direction of PA-8.11 not covered |
| P-C-6, 10                            | invariant tests under real races                                | implemented (non-deterministic by nature)               |
| P-C-7, 8, 9                          | readiness stale, DB error mapping, masked 500, request id       | implemented                                             |
| P-FE-1, 4, 5, 6, 7, 8, 9, 10, 11, 13 | ui-context spec                                                 | implemented                                             |
| P-FE-2, 3, 12                        | ui-components spec                                              | implemented                                             |
| P-FE-5/6/10/13 display               | ui-components spec                                              | implemented                                             |

## Assumptions

1. P-PR-17: the matrix row ("old FAILED row still counts") is superseded by F.3 / PA-10.7. The test asserts that only a DONE row of the SAME paper, type and resume point supersedes.
2. P-PR-4 / P-AU-1b: the spec lists the dismissed row's "error" without naming the JSON key, so tests check id, type and that the error text is present, not the key name.
3. P-PR-11..16 construct `PropagationOutboxRelayService` and `PropagationQueueProcessor` by hand (the harness overrides them with `{}`), with the real outbox repository and a fake queue service.
4. P-C-4: "stale" is asserted as 409 plus message text matching "changed since you last loaded it" (CS and DT messages).
5. Frontend specs follow the Orders UI convention (`@vitest-environment jsdom`, RTL, mocked network module). `usePaperContext` is mocked in the components spec; `PaperProvider` is real in the context spec. The Base UI Switch is assumed to expose `role="switch"`.
6. `MasterSection` is stubbed (another feature, not provided).

## Blockers (reported, not worked around)

| ID                       | Blocker                                                                                                                                                                                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P-C-3e                   | PA-11.3 time limits (10 s / 30 s) are not observable through the API; a spy on `$transaction` would assert internals and the Prisma client is proxy-wrapped. Needs a seam (e.g. an injectable limit provider) or a decision to accept a code-level test. |
| P-RD-11, P-C-6, P-C-10   | Need deterministic interleaving. Implemented as invariants that must hold for any ordering (smoke / race tests); they can pass without hitting the interesting interleaving.                                                                             |
| P-FE-12e (PA-16.3)       | `requiredActions` must drive the Purchase sign-off button. The Purchase page was not provided, and `ReadinessResult` does not read `requiredActions` at all. Provide the Purchase page, or confirm the sign-off button lives only there.                 |
| P-FE-7 display (PA-16.4) | The component that renders `context.error` (PaperLayout) was not provided; only the context's multi-line string is asserted.                                                                                                                             |
| P-C-4 reverse            | "A Cash Settlement save makes an open Distributor Transfer screen stale" needs a CS save that really changes data (expense type, bank, employee master data); not built to keep the harness untouched.                                                   |

## Predicted failing tests / implementation discrepancies

D-14 and D-16 were confirmed by the first run; D-15 is an open question.

| ID                           | Test                                                                             | Expected (spec)                                                                        | Code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-14 (new, confirmed by run) | ui-context `P-FE-8 retryPropagation`, `P-FE-8 dismissPropagation` (409 variants) | PA-16.2 / PA-16 item 2: on ANY 409 the screen reloads the selected paper and `current` | `retryPropagation` and `dismissPropagation` in PaperContext never call `syncAfterConflict`; only the six status actions do. If the business only means status actions, amend PA-16.2 and drop the two cases.                                                                                                                                                                                                                                                                                                |
| D-16 (new, confirmed by run) | reads `P-R-10 ?page=abc`                                                         | PA-5.4: a non-integer `page` is 400                                                    | `GET /papers?page=abc` returns 200. The global `ValidationPipe({transform:true})` turns `'abc'` into `NaN`; `DefaultValuePipe(1)` treats `NaN` as missing and substitutes 1, so `ParseIntPipe` never sees it. `pageSize` has no `DefaultValuePipe` and is rejected correctly (`pageSize=abc`, `page=1.5`, `pageSize=1.5` pass). Fix: `@Query('page', new ParseIntPipe({ optional: true })) page?: number` and drop `DefaultValuePipe` (the service already defaults `page = 1`). Also closes discovery Q12. |
| D-15 (new, ambiguity)        | P-FE-12                                                                          | PA-16.3: "before an irreversible action, call readiness and show problems"             | UI only offers an on-demand "Check readiness" button (query `enabled: false`); submit/finalize are never gated on it. Test asserts the on-demand behaviour; confirm intent.                                                                                                                                                                                                                                                                                                                                 |

### Test-setup correction (not a code defect)

`P-G-18` (existing generate spec) created the "already existing" past paper as DRAFT. Generate then adds sheets for the
other active groups and writes a `GENERATED` audit row with `existingPaper: true`, which is exactly PA-4.4 / Q7 (and
what P-G-4 asserts). Setting the paper past DRAFT makes the test exercise the pure "returned as is, no audit" path:
`ctx.world.newSheet({ saleDate: new Date(PAST), status: 'NIGHT_SUBMITTED' })`. Assertions unchanged. If the intent is
also to cover "an existing DRAFT past paper gets sheets for new groups", P-G-4 already covers it for the ordering date.

Other new tests are written for the specified behaviour and are not predicted to fail. The components spec (Base UI switch role, disabled attributes) and the P-C-4 stale-message wording passed on the first run.

Existing report items D-9, D-11, D-13 remain "no change by decision".

---

# Second-pass review (independent review of the first-pass suite)

**Status (latest): everything that was written has been run and is green. Backend: 16 files, 414 passed, 4 todo (418), after the M1 fix. Frontend: 5 files, 86 passed, 2 todo (88),
including the API contract spec (N-U4).** The first-run table at the top of this file is historical.

The behavioral specification was not changed. Production code was changed once, after the second run, for decision M1 (see "M1 fix" below); the tests themselves still contain no production change.

## Amended existing tests (assertions strengthened, none weakened)

| Test                   | Change                                                                                                                                                                                                                                                 | Why                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| P-AC-3 (access spec)   | "neither 401 nor 403" replaced by the specified status per endpoint on a DRAFT paper (200 for reads, readiness, retry, dismiss, problems, audit; 400 for no-operation with a foreign sheet id, submit-night, submit-morning, finalize, reopen, revert) | The old check also passed on a 5xx. The expected codes are derived from PA-2.2 and PA-17.5 and are unverified. |
| P-AC-7 (access spec)   | Uses two freshly created users instead of `ctx.tokens.emp` / `emp2`; now also proves 10 calls pass, the 11th is 429, the other user is unaffected at the boundary                                                                                      | The old test reused a user already exhausted by P-AC-5, so it did not prove the limit or the independence.     |
| P-F-12 (finalize spec) | Also asserts `warnings` is `[]` (this is scenario N-F10)                                                                                                                                                                                               | A MORNING_SUBMITTED finalize must not report Cash warnings (PA-8.3, PA-8.9).                                   |

## New scenarios

| ID       | Test file           | Covers                                                                                                                                                                                                                                                                                                       | Spec                                                |
| -------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| N-T1a..i | atomicity           | The audit insert (the last write of each action) fails for generate, submit-night, submit-morning, finalize, reopen, revert, no-operation, retry, dismiss; everything earlier must roll back. N-T1h/i are the review's N-T4.                                                                                 | PA-11.1, PA-20.1, INV-2/3/6                         |
| N-T2     | atomicity           | The Paper status write fails after transfers and both outbox rows were written; all of it is rolled back                                                                                                                                                                                                     | PA-8.7, PA-11.1                                     |
| N-T3     | atomicity           | Call order: client-trays outbox, distributor transfer, dairy-trays outbox                                                                                                                                                                                                                                    | PA-8.7                                              |
| N-F1     | finalize-extra      | Re-finalize rebuilds transfers from the corrected delivered quantity; a zero delivery deletes the row                                                                                                                                                                                                        | PA-8.7.2                                            |
| N-F2     | finalize-extra      | `reopened_at` / `reopen_reason` survive re-finalize; first finalize time only in the audit log                                                                                                                                                                                                               | PA-2.6, PA-8.10                                     |
| N-F3     | finalize-extra      | On REOPENED each of: negative delivered qty, negative morning collection, missing purchase, missing dairy header, dairy return above balance, missing transfer rules still blocks with a 400                                                                                                                 | PA-8.3                                              |
| N-F4     | finalize-extra      | REOPENED, deposit above cash: 200, `Cash settlement: Bank deposit...` warning, same list stored in the audit                                                                                                                                                                                                 | PA-8.9                                              |
| N-F5     | finalize-extra      | REOPENED readiness lists the previous-paper block first and equals the real 409                                                                                                                                                                                                                              | PA-19.3, PA-8.2                                     |
| N-F6     | finalize-extra      | Previous paper MORNING_SUBMITTED or REOPENED: 409                                                                                                                                                                                                                                                            | PA-8.2                                              |
| N-F7     | finalize-extra      | Previous paper not FINALIZED and also FAILED: the "not finalized" 409 wins                                                                                                                                                                                                                                   | PA-8.1 (order of PA-8.2, PA-8.4)                    |
| N-F8     | finalize-extra      | An inactive transfer rule counts as missing                                                                                                                                                                                                                                                                  | PA-7.2.6, PA-8.6                                    |
| N-F9     | finalize-extra      | A DONE row of the same type on another paper does not supersede a FAILED row                                                                                                                                                                                                                                 | PA-10.7                                             |
| N-F10    | finalize (P-F-12)   | MORNING_SUBMITTED finalize returns `warnings: []`                                                                                                                                                                                                                                                            | PA-8.3, PA-8.9                                      |
| N-G1     | reads-extra         | Backfill with `date` = today's delivery paper: EMPLOYEE 403, ADMIN without reason 400, with reason creates it (order date = day before, dairy header, `GENERATED_BACKFILL` audit with sale date and sheet count)                                                                                             | PA-4.1, PA-4.2, PA-4.8                              |
| N-G2     | reads-extra         | `/papers/current` rolls over at 18:30:00Z (IST midnight), not 18:29:59Z                                                                                                                                                                                                                                      | PA-3.1, PA-5.1                                      |
| N-G3     | reads-extra         | `2097-02-29`, `2097-13-01`, `2097-00-10`, `2097-04-31`: 400 Invalid date format; a real leap day (2096-02-29) passes the calendar check and is refused only by the window                                                                                                                                    | PA-3.4, PA-4.9                                      |
| N-G4     | reads-extra         | An existing paper older than the window is returned to an EMPLOYEE with no reason and no audit                                                                                                                                                                                                               | PA-4.3                                              |
| N-G6     | reads-extra         | Paging: pageSize=1 walks without overlap or gap, newest first; pageSize 200 / 201 gives 200; a page beyond the end is 200 with empty items and the real total                                                                                                                                                | PA-5.3, PA-5.4                                      |
| N-G7     | reads-extra         | `/papers/1.0`, `/papers/1e3`, `/papers/0x10`, `?page=1e2`, `?date=...&page=abc` are 400. Failed before the M1 fix (run 2 and 3), regression test for it afterwards; also `?page=0x10`, `?pageSize=1e1`, `?pageSize=1.0`                                                                                      | PA-5.6, PA-5.4, PA-5.2                              |
| N-G8     | reads-extra         | Unmarking an unmarked sheet: 200, no audit                                                                                                                                                                                                                                                                   | PA-17.6                                             |
| N-G9     | reads-extra         | Several foreign sheet ids are all named in the 400; nothing changes                                                                                                                                                                                                                                          | PA-17.5                                             |
| N-A2     | reads-extra         | submit-morning, finalize and retry ignore a body                                                                                                                                                                                                                                                             | PA-11.6                                             |
| N-M2     | reads-extra         | Morning: a deactivated group whose sheet has lines is validated                                                                                                                                                                                                                                              | PA-7.5                                              |
| N-P1a/b  | propagation-extra   | A truncated chunk (`done: false`) is re-queued with the resume id (client and dairy), the row stays PROCESSING and is kept fresh                                                                                                                                                                             | PA-10.1                                             |
| N-P2a/b  | propagation-extra   | Relay: cascade row dispatched with its start sheet; a cascade row without one and an unknown type each count an attempt with the reason                                                                                                                                                                      | PA-10.1                                             |
| N-P3     | propagation-extra   | Two concurrent `claimPending` calls never return the same row (invariant test)                                                                                                                                                                                                                               | PA-10.1                                             |
| N-P4     | propagation-extra   | Problems list: untouched 9 min not listed, 11 min listed                                                                                                                                                                                                                                                     | PA-10.3                                             |
| N-P5     | propagation-extra   | Replaces the P-F-22 todo. Real dairy forward job fails on a later paper's return; row FAILED with the conflict in `last_error`; shown in propagation summary and problems list; after the cause is fixed, retry then the job completes (DONE). The row is seeded directly (seam), not produced by a finalize | PA-4.10, PA-10.1, PA-10.4                           |
| N-U2a..d | ui-context-extra    | `selectDate`: same date not looked up again; other date fetched from the server; 404 = no paper, date kept, no error; other failure = error, current paper kept                                                                                                                                              | PA-5.2, PA-16                                       |
| N-U3     | ui-context-extra    | A failed propagation poll is logged only (no `error`); polling continues to the final state                                                                                                                                                                                                                  | PA-16.6                                             |
| N-U5     | ui-components-extra | Dismiss form: empty reason cannot be confirmed; reason sent trimmed; a failure keeps the form and the text; a success closes it                                                                                                                                                                              | PA-10.6, PA-16.8                                    |
| N-U4a..d | api-contract        | Every one of the 17 `paperApi` functions makes exactly one request with the specified method, URL and body/params and returns `response.data`; bodyless endpoints send no body; the reason is sent unaltered; an HTTP error is passed on unchanged                                                           | PA-1.1, PA-5, PA-8..10, PA-11.6, PA-17.5, PA-18..20 |

## Tests expected to fail or be fragile on the first run

| Test             | Expectation                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| N-G7             | Failed on the second and third run (M1). Fixed in the controller (see "M1 fix"); expected to pass on the next run.         |
| P-AC-3 (amended) | The expected status per endpoint is derived from the spec, not observed. A wrong entry is a test mistake.                  |
| N-F3             | Finds its paper with "latest REOPENED paper dated 2090 or later"; fragile if another REOPENED paper exists in the test DB. |
| N-P5             | Asserts only that `last_error` contains `10` (the exact dairy RETURN_DISCREPANCY text was not visible).                    |
| N-P3, N-P4       | N-P3 is an invariant test and can pass without hitting the interesting interleaving; N-P4 uses minute-granular `age()`.    |

## Still not covered (carried over from the second-pass review)

| Item                                                                             | Reason                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N-T5 dismiss racing retry (response and audit versus final row state)            | Needs a deterministic interleaving; related to M4                                                                                                                                                                                             |
| N-G5 concurrent re-generate after a new group (one audit row)                    | Needs a deterministic interleaving                                                                                                                                                                                                            |
| P-C-3e time-limit wiring (10 s / 30 s)                                           | Planned approach: mock `TRANSACTION_CONFIG` / `PAPER_TRANSACTION_TIMEOUT_MS` to small distinct values and make a collaborator sleep between them; not written                                                                                 |
| ~~N-U4 contract test of `paper.api.ts`~~                                         | **Done** (see "Fourth run"). Remaining limit: it checks `paper.api.ts` against the backend routes by hand-written expectations, not against the live controller, so a backend route rename is only caught if someone updates the expectations |
| N-U1 `selectDate` stale-response race                                            | Spec silent (PA-16 does not require sequencing)                                                                                                                                                                                               |
| `showPaper` sheet retention                                                      | Spec silent                                                                                                                                                                                                                                   |
| N-U6 `createPaper` when generate succeeds but the reload fails                   | Spec silent; the code reports failure                                                                                                                                                                                                         |
| P-FE-12e (`requiredActions` drives the Purchase sign-off button), P-FE-7 display | Purchase page and PaperLayout not provided (unchanged blockers)                                                                                                                                                                               |
| N-M1 multi-sheet detail ordering                                                 | Blocked by decision M3                                                                                                                                                                                                                        |
| N-A1, N-A3, N-A4                                                                 | Blocked by decisions M5, M6, M2                                                                                                                                                                                                               |
| Fixtures generated from real backend responses (UI fixtures are hand-written)    | Not done                                                                                                                                                                                                                                      |
| Dismiss-audit JSON key name (assumption 2 above)                                 | Spec does not name the key                                                                                                                                                                                                                    |

# Revision 3 (backend support for the new Paper screen)

Production code changed for PA-5.7, PA-5.8, PA-5.9, PA-10.9, PA-19.6 and PA-20.6 (see PAPER_BUSINESS_DECISION.md Section 15). **Not yet run.** Expected result of the next run: the existing 16 files green after the two amendments below, plus the new file.

## Amended existing tests

| Test                     | Change                                        | Why                                                  |
| ------------------------ | --------------------------------------------- | ---------------------------------------------------- |
| P-RD-1a (readiness spec) | `problemItems: []` added to the expected body | PA-19.6 adds the key; the test used a full `toEqual` |
| P-RD-6 (readiness spec)  | same                                          | same                                                 |

No assertion was weakened. P-R-4 and P-R-7 are unchanged because the list summary is opt-in (PA-5.8) and the `?date=` response gained nothing.

## New scenarios (paper.scenario.revision3.spec.ts)

| Scenario | Covers                                                                                                                                         | Spec             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| P-R-19   | Status filter; `total` follows the filter; paging after the filter                                                                             | PA-5.7           |
| P-R-20   | Date range inclusive at both ends; `dateFrom` alone, `dateTo` alone                                                                            | PA-5.7           |
| P-R-21   | `order=asc` / `desc`                                                                                                                           | PA-5.7           |
| P-R-22   | 8 invalid inputs: 400 (bad status, lowercase status, repeated status, impossible date, bad date shape, inverted range, bad order, bad include) | PA-5.7, PA-5.8   |
| P-R-23   | Empty values mean not given; filters ignored for `?date=`                                                                                      | PA-5.7           |
| P-R-24   | `include=summary`: sheet counts and propagation status; absent without it                                                                      | PA-5.8           |
| P-R-25   | `IN_PROGRESS` status in the summary                                                                                                            | PA-5.8           |
| P-PG-1   | Progress: order, flags, counts, timestamps equal the sheet row, totals                                                                         | PA-5.9           |
| P-PG-2   | Progress: 404, 400, 401, readable in any status                                                                                                | PA-5.9, PA-1.1   |
| P-PG-3   | Progress is read-only (snapshot unchanged)                                                                                                     | PA-5.9           |
| P-RD-12  | `problemItems` aligned with `problems`; ORDERS and COLLECTIONS items carry sheet and route                                                     | PA-19.6          |
| P-RD-13  | Previous-paper block is the first item, module PAPER                                                                                           | PA-19.6, PA-8.2  |
| P-RD-14  | PURCHASE, DAIRY_TRAYS, CASH_SETTLEMENT items; strings still equal the real 400                                                                 | PA-19.6, PA-19.3 |
| P-RD-15  | A repeated message is listed once; lists stay the same length (seam: spy)                                                                      | PA-19.6          |
| P-PR-20  | Problems rows carry `paper` (id, sale date, status); old fields untouched                                                                      | PA-10.9          |
| P-PR-21  | Orphan row: `paper` is null (seeded outbox row removed by the test)                                                                            | PA-10.9          |
| P-AU-9   | Audit `action` filter                                                                                                                          | PA-20.6          |
| P-AU-10  | Audit `userId` filter                                                                                                                          | PA-20.6          |
| P-AU-11  | `limit` + `beforeId` walk: no gap, no overlap                                                                                                  | PA-20.6          |
| P-AU-12  | `limit=0` is omitted, negative is 1                                                                                                            | PA-20.6          |
| P-AU-13  | 7 invalid audit parameters: 400                                                                                                                | PA-20.6          |
| P-AU-14  | Filters do not open the log to an EMPLOYEE (403)                                                                                               | PA-20.3          |

## Not covered / assumptions

| Item                                            | Reason                                                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Money totals, free-text search, void paper      | Not built (decisions above)                                                                                                                                        |
| Progress timestamp meaning                      | The tests compare the reported values with the sheet row; they do not prove that Orders / Trays / Collections write them at the right moments (their own specs do) |
| `groupActive: false` in progress                | Needs a deactivated group; `deactivateAllGroups` would affect every group, so not written                                                                          |
| P-RD-12 vehicle-allocation item                 | Which gate reports the missing allocation was not asserted (only ORDERS and COLLECTIONS are)                                                                       |
| Audit `limit` above 500                         | Would need 501 rows; P-AU-4b already covers the 500 cap                                                                                                            |
| Query parameters from a real browser (encoding) | Plain ASCII values only                                                                                                                                            |

## Specification decisions that still block tests

| ID  | Decision needed                                                                                                                                    | Blocks                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| M1  | **RESOLVED (code fixed, spec unchanged, not yet re-run).** PA-5.6 / PA-5.4 already required digits only / 400; the code now matches. See "M1 fix". | N-G7 (now a regression test) |
| M2  | Is a blank or over-length `reason` on a non-backfill generate a 400 (DTO today, and a non-admin gets 400 before 403) or ignored (PA-4.8, P-G-23)?  | N-A4                         |
| M3  | Detail order for several sheets: grouped by gate (PA-7.2 reading) or interleaved per sheet (code)?                                                 | N-M1                         |
| M4  | Under a retry/dismiss race, should `{dismissed:n}` and the audit list reflect the rows read first or the rows actually updated?                    | N-T5                         |
| M5  | PA-4.8 says the role is read from the JWT; `JwtStrategy` reads it from the database. Which is intended?                                            | N-A1                         |
| M6  | Does "1000 characters" for a reason mean UTF-16 code units or Unicode characters (emoji, zero-width space)?                                        | N-A3                         |
| M7  | Is `0000-01-01` a real calendar date under PA-3.4?                                                                                                 | date table                   |
| M8  | What should `page=2147483647` return (spec silent; a masked 500 is expected)?                                                                      | paging boundary              |

## Infrastructure notes

- Run the Paper integration specs with file parallelism off. `createWorld()` deletes every paper dated 2091 to 2099 on each
  context creation, and `cleanup()` deletes everything from 2090. The vitest config was not provided, so it was not changed;
  please pin `fileParallelism: false` for the integration project.
- Correction to the second-pass review: the P-W-6 date-collision claim (`saleDateOf(-1)` = 2096-12-31 versus the Dairy
  Trays helper range) was overstated. It would need dairy day index 365. The real risk is the shared purge above.
- N-T1a freezes `Date` (via `ctx.pp.freeze`) and N-G1/N-G2 depend on it; the reads-extra spec freezes in `beforeEach`.

## Second run result (backend)

Command: `npx vitest run src/modules/transactions/paper/` (run serially by the owner). **16 files: 15 passed, 1 failed. 404 tests passed, 7 failed, 4 todo (415).**

| File                                                                                                                             | Result              |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| access (amended P-AC-3, P-AC-7), finalize (amended P-F-12), atomicity (11), finalize-extra (15), propagation-extra (7)           | all passed          |
| every first-pass file (generate, reads, night, morning, readiness, propagation, concurrency, reopen-revert, no-operation, audit) | all passed          |
| reads-extra (24)                                                                                                                 | 17 passed, 7 failed |

### The 7 failures

| Test                 | Observed           | Cause                                                                                                                                   | Action                                                               |
| -------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| N-G7 `/papers/1.0`   | 200                | **Mismatch M1.** `ValidationPipe({transform:true})` coerces `"1.0"` to `1` before `ParseIdPipe`, so it is read as id 1                  | fixed in the controller after the third run (see "M1 fix")           |
| N-G7 `/papers/1e3`   | 404 (id 1000)      | same                                                                                                                                    | same                                                                 |
| N-G7 `/papers/0x10`  | 404 (id 16)        | same                                                                                                                                    | same                                                                 |
| N-G7 `?page=1e2`     | 200                | same mechanism for `page`                                                                                                               | same                                                                 |
| N-A2a submit-morning | 401 in `seedNight` | **Test mistake.** `beforeEach` freezes the clock at 2097; the real-time `ctx.tokens` JWTs used by the Orders setup are expired under it | fixed: the test switches to the real clock before building its scene |
| N-A2b finalize       | 401 in `seedNight` | same                                                                                                                                    | same                                                                 |
| N-M2                 | 401 in `seedNight` | same                                                                                                                                    | same                                                                 |

The three test mistakes were fixed and confirmed on the third run (below).

### Observations

- **M1 is confirmed for ids and for the `page` query.** `?date=2097-01-01&page=abc` returns 400 (passes), and the first-pass P-R-10 (`?page=abc`) now passes, so the first-run defect D-16 appears to have been fixed in the code since the first run. The first-run table at the top is therefore out of date for that row.
- Newly passing, so the earlier review hypotheses are NOT bugs: the audit-write rollback for all 10 actions (N-T1), the finalize call order (N-T3), transfer rebuild on re-finalize (N-F1), the REOPENED completion gates (N-F3), supersede scoping (N-F9), backfill of today's paper (N-G1), the IST rollover on `/papers/current` (N-G2), paging (N-G6), the real dairy forward failure and retry (N-P5), the truncated-chunk re-queue (N-P1).
- A pass shows the behaviour holds today; it does not show the test can fail. If you want that evidence for the P0 tests, do a quick mutation check, for example: write the audit row outside the transaction (N-T1), swap the two `enqueue` calls in the register order (N-T3), drop the `is_active` filter in `findTransferRules` (N-F8). Each should turn the matching test red.

## Third run (backend)

Same command. **16 files: 15 passed, 1 failed. 407 tests passed, 4 failed, 4 todo (415).**
`reads-extra`: 20 of 24 passed. N-A2a, N-A2b and N-M2 now pass (the clock fix worked). The only failures are the same four N-G7 cases
(`/papers/1.0` got 200, `/papers/1e3` and `/papers/0x10` got 404, `?page=1e2` got 200). Every other file is green, including all new
files from the second pass.

## M1 fix (production change, after the third run)

**Decision taken:** fix the code, leave PA-5.6 / PA-5.4 as written (they already say digits only / non-integer is 400). If you would
rather relax the spec, revert the controller and amend those two IDs instead; nothing else depends on this choice.

**Cause (reproduced in a minimal Nest 10 app with the same global pipe settings):** `ValidationPipe({ transform: true })` converts every
`@Param()` / `@Query()` declared `number` with `+value` before a parameter-level pipe runs. `"1.0"`, `"1e3"`, `"0x10"` reached
`ParseIdPipe` as `1`, `1000`, `16`, which are valid ids; `page=1e2` reached `ParseIntPipe` as `100`. This is the same mechanism as the first-run defect D-16.

**Change (Paper only):**

- new `src/common/decorators/raw-request-param.decorator.ts`: `RawParam(name)` and `RawQuery(name)` return the untouched URL string; custom decorators are not
  transformed by the global pipe, so the existing pipes now see the real input.
- `paper.controller.ts`: the 12 `@Param('paperId', ParseIdPipe)` became `@RawParam('paperId', ParseIdPipe)`; `page` and `pageSize` became `@RawQuery(..., new ParseIntPipe({ optional: true }))`;
  the unused `Param` import was removed. Nothing else changed. (`DefaultValuePipe` is still imported and unused; that was already so and was left alone.)

**Verified in the minimal app (not in your repo):** ids `1.0`, `1e3`, `0x10`, `0`, `-1`, `abc`, `2147483648` give 400 `Invalid id`; `7` and `007` give 7;
`page` / `pageSize` values `1e2`, `0x10`, `1.5`, `abc`, `1e1` and a repeated `page=1&page=2` give 400; `2`, `-3`, `0`, `500` are accepted.

**Behaviour change to be aware of:** `?page=` (empty value) is now 400. Before, the global pipe turned it into `0`, which was then treated as page 1.
PA-5.4 does not mention an empty value (open point M9 below).

**Not changed, same defect elsewhere:** every other controller that uses `ParseIdPipe` on a `number` param (for example `distributor-transfer`) still accepts
`1.0` / `1e3` / `0x10`. Out of scope for the Paper spec; the same one-line change applies if you want it.

**Tests for the fix:** N-G7 (3 id cases, 5 query cases: `?page=1e2`, `?page=0x10`, `?pageSize=1e1`, `?pageSize=1.0`, `?date=...&page=abc`), plus the existing
P-R-9, P-R-10, P-R-12 and P-R-13, which must stay green (`007` is still 7, `0`, `-1`, `abc`, `1.5`, `2147483648` are still 400, `pageSize` 0 / -4 / 500 still clamp).

**Next run:** please run the Paper specs again. Expected: 16 files pass, 0 failed, **414 passed, 4 todo (418)**: the 407 that passed, the 4 N-G7 cases that
failed, and 3 N-G7 cases added with this fix (`?page=0x10`, `?pageSize=1e1`, `?pageSize=1.0`). If anything in P-R-9, P-R-10, P-R-12 or P-R-13 turns red, the fix
changed more than intended.

### Open point added

| ID  | Question                                                                                                          | Blocks                               |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| M9  | Should an empty paging value (`?page=` / `?pageSize=`) be 400 (as now) or treated as "omitted"? PA-5.4 is silent. | nothing yet; add a test once decided |

## Fourth run (latest)

**Backend** (`npx vitest run src/modules/transactions/paper/`): 16 files passed, **414 passed, 4 todo (418)**. This is exactly the count predicted for the M1 fix:
`reads-extra` is 27 tests, all green (N-G7 now passes: `1.0`, `1e3`, `0x10`, `?page=1e2`, `?page=0x10`, `?pageSize=1e1`, `?pageSize=1.0`, `?date=...&page=abc` are all 400).
P-R-9, P-R-10, P-R-12, P-R-13 stayed green, so the fix did not change more than intended. M1 is closed.

**Frontend** (`npx vitest run src/features/paper/test/`): 4 files passed, **61 passed, 2 todo (63)**: ui-context (35), ui-components (22, 2 todo), ui-context-extra (5), ui-components-extra (1).
N-U2, N-U3 and N-U5 are therefore confirmed.

**API contract (N-U4)**, written afterwards: 25 tests. Run here in isolation against the uploaded `paper.api.ts` with only `@/shared/api/http` mocked: 25 passed.
Mutation check (each break made on a copy of `paper.api.ts`, each caught): `/revert-morning` renamed to `/revert`; `reason.trim()` added in `revertMorning`;
`params: { date }` renamed to `{ day: date }`; an empty `{}` body added to `finalize`. Reading `paper.api.ts` against `paper.controller.ts`: all 16 backend endpoints are covered
and every method, path and body shape matches, so no change to `paper.api.ts` was needed.
**Confirmed in the client project under the real vitest config and `@/` alias: 5 files, 86 passed, 2 todo (88)** (ui-context 35, ui-components 22 + 2 todo, api-contract 25, ui-context-extra 5, ui-components-extra 1).

## What is still open

- **Spec decisions M2–M9** (see the decision table above): each blocks the tests listed next to it.
- **Not mutation-checked yet on the backend:** the P0 tests (audit-outside-transaction, swapped `enqueue` order, dropped `is_active` filter on transfer rules, dropped previous-paper FAILED check).
  They passed first time, which is consistent with correct code but does not prove the tests can fail. Recommended before treating the suite as finished.
- **Not covered:** the 10 s / 30 s limit wiring (P-C-3e), deterministic dismiss-versus-retry and concurrent re-generate races (N-T5, N-G5), the real queue (Redis/BullMQ is stubbed),
  `requiredActions` -> Purchase sign-off button and the page display of `details[]` (pages not provided).
- **Infrastructure:** pin `fileParallelism: false` for the integration project; P-PR-15a waits about 10 to 20 s of real time and could use fake timers.

# Revision 4 (completeness review). Not yet run.

## Existing scenarios that must be amended (behaviour changed on purpose)

| Scenarios                                                                                                          | Change                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| P-R-4, P-R-5, P-R-6, P-R-16, P-R-23, N-G7 (`?date=...&page=abc`)                                                   | Lookup moves to `GET /papers/by-date/:date`; `?date=` on the list is now 400                                                              |
| P-R-10, N-G6, N-G7, P-R-22, P-AU-13                                                                                | Unknown / repeated params are 400; `page` above 100000 and ints above 2147483647 are 400; `?page=` (empty) is now "omitted", not 400 (M9) |
| P-G-1 and every success-body assertion on generate, submit-night, submit-morning, finalize, reopen, revert-morning | Response is `{ paper, workflow, propagation, blockedBy }` (+ `created`, `warnings`) instead of the flat row                               |
| P-N-1..P-N-10, N-G8, N-G9, N-U4 (api contract for `setSheetsNoOperation`)                                          | Method is PUT; P-N-3 audit lists only the changed ids                                                                                     |
| N-A2 (finalize ignores a body)                                                                                     | Finalize declares a body; unknown fields are 400                                                                                          |
| P-PR-1, P-PR-4, N-U4 (retry / dismiss)                                                                             | Responses carry `propagation`                                                                                                             |
| P-PR-8, N-P4, P-PR-20, P-PR-21                                                                                     | Problems list is paged (`limit`, `afterId`)                                                                                               |
| P-R-17, P-C-9                                                                                                      | `last_error` is `null` for EMPLOYEE callers                                                                                               |
| ui-context P-FE-1, 4, 5, 8, 11, 13                                                                                 | Writes no longer refetch the paper or the list; `createPaper` makes 2 calls, not 4                                                        |

## New scenarios to write

| Area                                  | Scenarios                                                                                                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Void (PA-21)                          | DRAFT empty OK + `paper_void_log` row + dates reusable; non-DRAFT 400; with order line / collection row / allocation 409; EMPLOYEE 403; reason rules; rollback if the log insert fails; `GET /papers/voided` |
| Per-row propagation (PA-10.11)        | FAILED row retry/dismiss; stuck PENDING/PROCESSING row; fresh PENDING/DONE/DISMISSED row 409; missing 404; orphan row without audit; audit `scope: ROW`                                                      |
| Cross-paper audit (PA-20.8/20.7/20.6) | `paperId`, `userId`, `action`, `dateFrom`/`dateTo` (IST day edges), paging walk; EMPLOYEE 403                                                                                                                |
| Exports (PA-20.9, PA-10.13)           | headers, row count equals JSON, quote/comma/newline escaping, `=cmd` prefixed                                                                                                                                |
| Sheet sync (PA-4.11)                  | adds sheets for a newly active group, audit once, non-DRAFT 400, nothing to add = 0                                                                                                                          |
| `blockedBy` (PA-5.10)                 | previous paper not finalized / FAILED row / null when not finalize-ready                                                                                                                                     |
| Stuck (PA-5.11)                       | `days` boundary, REOPENED included, FINALIZED excluded, 400 on bad `days`                                                                                                                                    |
| expectedStatus (PA-11.8)              | match passes, mismatch 409 before other checks, invalid value 400                                                                                                                                            |
| Masking (PA-10.10)                    | EMPLOYEE sees `last_error: null` on `/propagation` and in every view; ADMIN sees text                                                                                                                        |
| Retry-After (PA-11.9)                 | header on the timed-out and conflict 409s only                                                                                                                                                               |

## Frontend test alignment (revision 4). Written, not yet run.

| File                                         | Change                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paper-ui.harness.tsx`                       | `paperResponse` carries `blockedBy`; `makeContext` / `contextShowing` carry `selectedPaperBlockedBy`, `syncSheets`, `voidPaper`; `finalizeResult`, `reopenResult` are the paper view; new `generateResult`, `problemRow`, `stuckItem`, `progressResponse`, `MasterDatePickerStub` |
| `paper.scenario.api-contract.spec.ts`        | `put` mocked; `getByDate` route; no-operation is PUT; finalize / reopen with `expectedStatus`; paging on problems; the 10 new functions; N-U4e (no `date` on the list)                                                                                                            |
| `paper.scenario.ui-context.spec.tsx`         | P-FE-4, 5, 10, 11 follow PA-11.7 (no refetch); ACTIONS gain `syncSheets` and `voidPaper` for the 409 table; new P-FE-11b, 14, 15, 16, 17, 18                                                                                                                                      |
| `paper.scenario.ui-components.spec.tsx`      | `getProgress` mocked and a query client around the bare `RoutesCard`; new P-FE-6d, 15, 16, 17                                                                                                                                                                                     |
| `paper.scenario.revision4-ui.spec.tsx` (new) | R4-U1 stuck card, R4-U2 per-row propagation actions, load more, export, R4-U3 audit panel                                                                                                                                                                                         |
| `ui-context-extra`, `ui-components-extra`    | unchanged                                                                                                                                                                                                                                                                         |

Not covered: the voided-papers tab (its tab switching goes through the UI kit's `Tabs`), `PaperHistoryPage` as a whole, `extractBlobErrorMessage` and `downloadBlob` themselves.

### New frontend scenarios to write

| Area          | Scenarios                                                                                                                                                                                                                                                                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Context       | `applyWrite` replaces the selection and its list row; `finalize` / `reopen` send `selectedPaper.status`; 409 "no longer X" reloads; `voidPaper` success shows the "no paper" state for that date and reloads list and `current`; `voidPaper` 409 keeps the paper and shows the message; `syncSheets` returns the count and applies the paper |
| Workflow card | `blockedBy` notice only when `canFinalize`; Void shown to ADMIN on DRAFT only; void form keeps the reason on failure                                                                                                                                                                                                                         |
| Routes card   | "Add missing routes" shown only when `canMarkNoOperation`; message for 0 and for n added                                                                                                                                                                                                                                                     |
| History       | Stuck card hidden when empty, shows `blockedBy`, Open selects the date                                                                                                                                                                                                                                                                       |
| Paper control | Per-row retry / dismiss, "all" shown only with 2 or more failed rows of a paper, load more, export, voided tab                                                                                                                                                                                                                               |
| Audit panel   | Default is all papers; sale date switches to one paper; date range and clear; Paper column only in all-papers mode; export uses the current filters                                                                                                                                                                                          |
| api-contract  | the 12 new `paperApi` functions (method, URL, body / params, Blob export)                                                                                                                                                                                                                                                                    |
| Error util    | `extractBlobErrorMessage` for a JSON Blob, a non-JSON Blob and a non-Blob error                                                                                                                                                                                                                                                              |
