# Collections: RULES

Scope: `modules/transactions/collections/`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable (code comments and test titles cite them).
Not repeated here: global rules in `/AGENTS.md` (G-1 token, G-2 atomic, G-5 no-operation, G-7 audit, G-8 access); status matrix in `PAPER_STATUS_DESCRIPTOR`; messages in `collections.constants.ts`; amount limits in `collection-amount.decorator.ts`; grid columns in `collections.builder.ts`.

## Model and phases

- CD-1.1 / 6.5 / 6.6 One row per (sheet, client, category); a client buying both categories has two independent rows. Each phase owns its columns: Night = `office_cash_collection`; Morning = `cash_collection`, `cheque_collection`; Admin = `online_collection`, `bank_deposit`. A phase never writes another phase's columns (a foreign field in an entry = 400). Category comes from the URL, role from the JWT, never from the body. Reopen reopens all three phases.
- CD-1.2 Office cash collection (night) belongs to the employee total but is NOT route cash (CD-7.1).
- CD-1.4 Collections never reads order quantities or bills. A collected amount above a client's bill is accepted.
- CD-1.5 There is no delete. Zeroing a row keeps it, and the client stays visible as "historical" (CD-3.3).

## Input

- CD-2.1 / 5.1 / 14.4 Inside a submitted row EVERY phase column is required: `null` and `""` = 0, an omitted column = 400 (B8). So a cleared cell is stored as 0. The frontend therefore sends the complete phase row for every client it edits (CD-8.3). [Source drift: the old glossary and CD-5.1 say "omitted = blank"; tests S-39, S-64 and the DTOs say 400.]
- CD-2.2 An all-zero row for a client with no stored row is ignored entirely: no row, no client rule (an unknown or ineligible id is not an error), token untouched.
- CD-6.2 A client WITH a stored row stays updatable after deactivation, group move or de-authorization. A client with no row and a positive amount must be active, in this sheet's group and authorized for the category, else 400 (`Client X does not belong to CAT category.`). One bad row fails the whole request.
- CD-5.3 At most 2 decimals, rejected never rounded. Checked with `Decimal`, because class-validator's `maxDecimalPlaces` throws on exponent form such as `1e-7`.
- CD-5.5 / 5.6 Duplicate `clientId` in one request = 400, even if both rows are blank. Shape, range, precision and duplicate checks run before the transaction, so they win over a missing sheet and over a stale token.

## Save

- CD-6.1 Partial saves. Only submitted rows are processed, nothing is deleted by omission, and only rows that differ from the stored ones are written (one bulk `INSERT ... ON CONFLICT` limited to the phase's columns).
- CD-6.4 Order inside the transaction: sheet (404), no-operation (400), status (400), token (409), client rules for new positive rows (400), diff, advance token only if something changed, write, rebuild totals. Status is checked BEFORE the token.
- CD-9.4 / 13.5 A change = a row that is created with a positive amount or differs from the stored row. Identical values are a no-op: token, audit and Cash Settlement untouched. This differs on purpose from Orders, where re-saving an existing line is a change.
- CD-9.2 One token per sheet, shared by the three phases and both categories. A milk save followed by a non-milk save must use the token returned by the first.
- CD-13.2 Why not the Client Trays "recompute and replace" pattern: a save for 5 clients must not touch or reset the other 40, and the module has no delete.
- CD-4.1 / 4.2 Response: `{ success, changed, message, collectionsUpdatedAt, totals }`. `totals` are for the SAVED category only, rebuilt from stored rows (including rows not in the request) after the write, projected by role.
- CD-7.1 Cash Settlement route cash = `cash_collection` only, summed over MILK and NON_MILK. Office cash, cheque, online and bank deposit are in no reconciliation figure. Owner-confirmed; changing it is a Cash Settlement decision.
- CD-7.2 A save that creates a row with positive `cash_collection`, or changes a stored one, also advances `order_paper.updated_at` (Cash Settlement's token) in the same transaction, so an open Cash Settlement screen goes stale. Distributor Transfer shares that token, so its open screen goes stale too (accepted). No other column, no-op or failed save moves it.

## Reads

- CD-3.3 / 3.4 Client rows: active, in-group, authorized clients, plus any client with a row on this sheet and category even if since deactivated, moved or de-authorized (a recorded collection never vanishes). No row = zeros and `collectionId: null`.
- CD-3.8 / 14.3 The BACKEND removes Online, Bank Deposit, Total (Admin) and Grand Total for non-ADMIN callers, from columns, rows, totals and save responses (absent, not null). Frontend-only hiding is not acceptable.

## Gates

- CD-10.1 / 10.2 Submit gates reject only a negative stored amount, which the DTO and `chk_cc_nonneg` make unreachable; it is a safety net. No completeness rule: a sheet with no rows or with blank clients passes, because employees enter only clients who paid.

## Frontend contract (spec: `collections.scenario.ui.spec.tsx`, written, not yet run)

- CD-8.1 to 8.4 Send the last loaded token, never omitted. Milk then non-milk, chained, skipping a category with no edits; the two requests are not atomic together. Send only edited rows, each with every phase field; edits are keyed by category + client. Save Admin is shown only to ADMIN.
- CD-8.5 No refetch on focus or reconnect (the shared `QueryClient` leaves both on, so the query turns them off), so token and rows cannot change under unsaved edits.
- CD-8.6 Current behavior: after every save, success or failure, the grid reloads and ALL unsaved edits are cleared.

## Known limits and open items (do not "fix" without the owner)

CD-9.6 lost-response retry = 409. CD-6.3 timeout = 409. CD-11 throttle is 10 saves per minute per endpoint, counted separately for each of the six. CD-12.3 no per-group scoping.
CD-14.1 OPEN: the 10,000,000 cap is a placeholder. CD-14.10 OPEN (Q16): saving one phase discards edits typed for another; a failed save, even a 400 or the timeout 409, discards all edits; a second-category failure shows a generic error although the first saved. CD-14.8 / 14.11 UNVERIFIED: the Reports module was never checked for the old column names or for admin amounts.

Retired and moved IDs: `docs/refactor/collections.CUTLOG.md` (delete after sign-off).
