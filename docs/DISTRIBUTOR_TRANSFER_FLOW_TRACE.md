# Distributor Transfer module — end-to-end flow trace

Scope: section 5.4 of `docs/ROUTE_INDEX.md` (`/paper/distributor-transfer`).
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers (runs before every Distributor Transfer endpoint)
2. `GET /api/distributor-transfer/:paperId`
3. `POST /api/distributor-transfer/:paperId/generate`

---

## 0. Shared layers

These run for every endpoint. Later sections do not repeat them.

**Screen.** `client/src/app/router/routes.tsx` maps `distributor-transfer` under
`/paper` to `DistributorTransferPage`. The page reads `selectedPaperId` from
`PaperContext` and renders one read-only grid per supplier → owner → brand →
product-group pair. There is no grid editing: transfers are generated, not typed.

**Auth on the client.** `http` (`client/src/shared/api/http.ts`) adds the bearer
token to every request. On a 401 it calls `POST /api/auth/refresh` once, then
repeats the request.

**Nest pipeline.** `main.ts` sets the prefix `api`, applies `helmet`, applies
`StrictParamValidationPipe` with `whitelist`, `forbidNonWhitelisted` and
`transform`, and applies `AllExceptionsFilter`.

**Guards.** `DistributorTransferController` is
`@UseGuards(JwtAuthGuard, RolesGuard)`. Both routes are `@Roles('EMPLOYEE')`.
There is no admin-only branch. `ADMIN` passes the `EMPLOYEE` rank.

**Id check.** `ParseIdPipe` accepts only digits from 1 to 2147483647, else 400
`Invalid id`.

**Throttle.** Generate allows 10 calls a minute. The read has no limit.

**What a transfer is.** A transfer line exists when a delivered quantity moved
through a supplier distributor that is **not** the client's owner distributor.
- Source: `order_sheet_items` of the paper, with the client's owner distributor,
  the line's supplier distributor, the product and the frozen `product_label`.
- Only lines with `delivered_qty > 0` count.
- A line whose supplier **is** the owner is skipped: no transfer is needed.
- Grouping key: `supplier + owner + brand + product group`.
- The quantity per product is the sum of the delivered quantities of those lines.

So the whole screen is a projection of the order lines. The module stores its own
copy in `distributor_transfer`, but the read does not use that copy: it rebuilds
from the order lines every time. Only the stored rows feed later steps, such as
audits or exports that read the table.

**Token.** The token is the **paper's** `order_paper.updated_at`, the same one
Cash Settlement uses. There is no separate transfer header.
- `parseExpectedUpdatedAt` turns the text into a `Date`. A malformed value is 400.
- The manual route requires `expectedUpdatedAt`: an omitted field is 400
  `expectedUpdatedAt is required`, and an explicit `null` is 409, because a paper
  always has a token.
- `touchOrderPaperIfTokenMatches` advances it atomically. `count !== 1` is 409
  `distributor transfer data has changed since you last loaded it...`.

**Workflow gate.**
`WorkflowStateService.canEditDistributorTransfers(status)` reads
`DISTRIBUTOR_TRANSFERS` in `PAPER_STATUS_DESCRIPTOR[status].editable`. Only
`REOPENED` lists it. So a manual regeneration needs a reopened paper, and any
other status returns 400
`Distributor transfers can only be manually regenerated while the paper is
REOPENED`.

**Automatic generation.** Normal generation happens at finalize, through
`dependencyOrchestrator.execute(PAPER, ..., )` →
`DistributorTransferPropagationService.propagate`, which calls
`generateTransfer(paperId, { tx, skipAuthorization: true })`. That internal path
skips both the status gate and the token, and runs inside the caller's
transaction. Only the manual route passes authorization and a token.

**Transfer rules.** A pair of supplier and owner distributors needs an active
`distributor_transfer_rule`. Every pair **without** one is reported: one missing
pair returns that message, and several return
`Transfer rules not found for N supplier and owner pairs` plus a `details` list.

**Storage.** `replaceDistributorTransfers` diffs the stored rows against the new
ones on `supplier + owner + product`: it deletes the missing rows, updates a row
whose quantity changed, inserts the new ones. It also fills a missing
`product_label` on a legacy row, and never rewrites one that is already stored.

---

## 1. `GET /api/distributor-transfer/:paperId`

**Trigger.** The user opens `/paper/distributor-transfer`, or the page mounts
after a paper change.

**Client chain.**
1. `useDistributorTransfer(paperId)` runs a React Query with key
   `["distributor-transfer",paperId]` and calls
   `distributorTransferApi.getPaper`.
2. The page shows `No paper selected...`, then `Loading distributor
   transfers...`, then `Failed to load distributor transfers.`, then the toolbar
   and one section per transfer. With no transfer it shows
   `No distributor transfers to display.`
3. `canGenerate` is true only when a paper is selected, `paper.status` is
   `REOPENED`, and no generation is in flight. Otherwise the page says transfers
   are generated automatically at finalize and names the current status.

**Backend chain.**
1. `ParseIdPipe` checks `paperId`.
   `DistributorTransferController.getTransferSummary` calls the service.
2. `runReadSnapshot` opens a `RepeatableRead` transaction. The read never writes.
3. `findOrderPaperById` → 404 `Order paper not found`.
4. `getTransferSourceItems` reads every `order_sheet_items` row of the paper in
   one query, with the sheet and group, the client and its owner distributor, the
   line's supplier distributor, and the product with brand, product group,
   product type and packaging type. The order is group, then client, then
   product.
5. `buildTransferSummary` groups the lines as described in section 0, keeps only
   delivered quantities above 0 where supplier ≠ owner, and sums the quantity per
   `product_<id>` field.
6. `buildTransferGrids` builds one grid per summary:
   - title data: supplier distributor, owner distributor, brand, product group;
   - columns are the shared nested product columns, brand → product group →
     product type → (packaging type for a non-milk product) → size, with every
     leaf field `product_<id>`;
   - one row per summary, holding the summed quantities.
7. The response: `{ paper, distributorTransferUpdatedAt, transfers }`.
   `distributorTransferUpdatedAt` is the paper's `updated_at`, so the client has
   the token the next generate must echo.

**Back on the screen.** The header of each grid reads
`<supplier> → <owner>`, then the brand and the product group. The grid is
read-only. `paper.status` decides whether the Generate button is enabled.

---

## 2. `POST /api/distributor-transfer/:paperId/generate`

**Trigger.** The paper is `REOPENED` and the user clicks `Generate Transfers`.
The button is disabled otherwise, with the tooltip
`Transfers can only be regenerated while the paper is REOPENED`.

**Client chain.**
1. `handleGenerate` returns at once when `canGenerate` is false.
2. `useGenerateDistributorTransfer` posts `{ expectedUpdatedAt }`, taken from
   `data.distributorTransferUpdatedAt` at load time.
3. On success the hook writes the response straight into the query cache with
   `setQueryData`, so the grids and the new token appear without another read.
   The page shows `Distributor transfer generated`.
4. On error the page shows `Failed to generate distributor transfer` with the
   server message. There is no reload and no draft, because nothing is typed.

**Backend chain.**
1. `@HttpCode(200)`, `@Roles('EMPLOYEE')`, throttle 10 a minute.
2. `GenerateTransferDto` holds only `expectedUpdatedAt`, which is required and may
   be an explicit `null` at the pipe. The service then turns that `null` into a
   409.
3. `generateTransfer` runs inside `runSerializableTransaction`, in this order:
   a. `findOrderPaperById` → 404.
   b. `canEditDistributorTransfers(status)` → else 400. A manual generation is
      `REOPENED` only.
   c. Token checks: missing → 400 `expectedUpdatedAt is required`; `null` → 409;
      malformed → 400; mismatch → 409. On success the paper token advances, and
      the new time is what the response reports.
   d. `getTransferSourceItems` reads the paper's order lines.
   e. `buildTransferSummary` groups them.
   f. `findTransferRules` reads the active rules.
   g. `validateTransferRules` refuses every supplier and owner pair without an
      active rule, with a `details` list.
   h. `buildTransferEntities` turns the summaries into store rows: paper,
      supplier, owner, product, quantity, and the frozen product label. Zero and
      negative quantities are dropped.
   i. `replaceDistributorTransfers` diffs the stored rows against these rows and
      deletes, updates and inserts as described in section 0.
   j. `buildTransferGrids` builds the same grids the read returns.
   k. The response reports the **new** token, not the one the paper row still
      holds from before the touch.
4. Response: `{ paper, distributorTransferUpdatedAt, transfers }`.

**The internal path.** `DistributorTransferPropagationService.propagate` calls
the same method with `tx` and `skipAuthorization: true`. Then:
- no status gate, because finalize already knows the paper's state;
- no token, because the caller holds the transaction;
- no new token in the response, and the paper is returned as read.

A failure there, such as a missing transfer rule, rolls back the finalize that
called it.

---

## Where each layer is thin or absent

| Endpoint | Thin or absent layer |
| --- | --- |
| `GET /:paperId` | No token check and no write. It rebuilds from order lines and ignores the stored `distributor_transfer` rows. |
| `POST /generate` | No request body beyond the token, and no editing path at all. It is `REOPENED` only, while the automatic finalize path skips that gate. |
| Storage | A stored label is never rewritten; only a missing one is filled. |

## Source files read

Client: `app/router/routes.tsx`,
`distributor-transfer/api/distributor-transfer.api.ts`,
`pages/DistributorTransferPage.tsx`,
`queries/useDistributorTransfer.ts`,
`mutations/useGenerateDistributorTransfer.ts`,
`components/DistributorTransferToolbar.tsx`, `shared/api/http.ts`.

Server: `distributor-transfer.controller.ts`,
`distributor-transfer.service.ts`, `distributor-transfer.repository.ts`,
`distributor-transfer.builder.ts`, `distributor-transfer.constants.ts`,
`dto/generate-transfer.dto.ts`,
`services/distributor-transfer-validation.service.ts`,
`services/distributor-transfer-propagation.service.ts`,
`dependencies/dependency-orchestrator.service.ts`,
`common/builders/product-columns.builder.ts`,
`common/transactions/transaction-runner.ts`,
`common/transactions/read-snapshot.ts`,
`common/transactions/optimistic-concurrency.service.ts`,
`common/prisma/touch-if-unchanged.util.ts`,
`workflow/workflow-state.service.ts`,
`workflow/constants/workflow-status.constants.ts`,
`common/pipes/parse-id.pipe.ts`,
`common/dto/expected-updated-at.decorator.ts`, `auth/auth.guard.ts`,
`auth/roles.guard.ts`, `main.ts`.

This document comes from reading the source. Nothing was run.
