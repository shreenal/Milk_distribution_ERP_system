# State machines in this app

This is the inventory of state that moves between named values. It is written
for people and for agents: each entry says where the truth lives, which writes
move the state, and whether the machine is explicit.

Rule of thumb: a machine is **explicit** when its states, allowed transitions and
per-state permissions are data in one file. A code path that tests a status with
`===` and makes its own decision is **implicit** and must not be added.

| #   | Machine                    | States                                | Status                             | Owner                                                                                      |
| --- | -------------------------- | ------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| 1   | Paper lifecycle            | `OrderPaperStatus`                    | Explicit                           | `workflow/constants/workflow-status.constants.ts`                                          |
| 2   | Propagation outbox         | `PROPAGATION_OUTBOX_STATUS`           | Centralized writes, implicit edges | `propagation-queue/propagation-outbox.repository.ts`                                       |
| 3   | Vehicle allocation anomaly | `VehicleAllocationAnomalyStatus`      | Centralized writes                 | `vehicle-allocation/vehicle-allocation.repository.ts`                                      |
| 4   | Product configuration      | `ProductConfigurationStatus`          | Derived (not a transition machine) | `masters/products/products/products.service.ts`                                            |
| 5   | Purchase variance          | `PurchaseVarianceStatus`              | Derived per calculation            | `common/calculators/purchase-variance.calculator.ts`                                       |
| 6   | Client auth session        | anonymous, restoring, authenticated   | Implicit UI machine                | `client/src/features/auth/store/authStore.ts`, `client/src/app/providers/AuthProvider.tsx` |
| 7   | Master create/edit modal   | closed, creating, editing, submitting | Implicit UI machine                | each `client/src/features/**/pages/*Page.tsx`                                              |
| 8   | Auth refresh token         | active, rotated, revoked              | Centralized writes                 | `auth/refresh-token.repository.ts`                                                         |
| 9   | Dairy tray header          | missing, generated                    | Created once, never deleted        | `dairy-trays/dairy-trays.repository.ts`                                                    |
| 10  | Zero-allocation sign-off   | pending, signed                       | Single column write                | `purchase/purchase.repository.ts`                                                          |

## 1. Paper lifecycle (explicit)

States and edges live in `PAPER_TRANSITIONS`; what a state allows lives in
`PAPER_STATUS_DESCRIPTOR`. Both are in
`constants/workflow-status.constants.ts`.

```
DRAFT --night--> NIGHT_SUBMITTED --morning--> MORNING_SUBMITTED --finalize--> FINALIZED
                                                       ^                          |
                                                       |                          | reopen
                                                  revert morning                  v
                                                       +-------------------- REOPENED
                                                                                 |
                                                                       finalize  |
                                                                                 v
                                                                             FINALIZED
```

Consumers:

- `guards/workflow-status.guard.ts` — `canTransition`, `allowedTransitions`.
- `workflow-state.service.ts` — every edit guard; it reads the descriptor.
- `workflow.builder.ts` — `PaperWorkflow` flags; it reads the descriptor.
- `client/src/features/paper/utils/paperStatus.ts` — client mirror for label,
  colour, stepper progress and phase copy.

To add a status or change an edge: edit the two server tables, then the client
mirror. Nothing else should need a `status ===` test.

## 2. Propagation outbox

State is `propagation_outbox.status`, the Prisma enum `PropagationOutboxStatus`, mirrored by `PROPAGATION_OUTBOX_STATUS` in `propagation-queue.constants.ts`.

```
PENDING --claim--> PROCESSING --done--> DONE
   ^                   |  \--failure--> FAILED --dismiss--> DISMISSED
   |                   |                      |
   +----stuck resets---+                      +--requeue--> PENDING
   +--dispatch failure (attempts < max)-------+
DONE also dismisses older FAILED rows of the same key.
```

All status writes pass through named methods in
`propagation-outbox.repository.ts` (`claimPending`, `markDone`, `markFailed`,
`resetToPending`, `requeueProblemRow`, `dismissProblemRow`, ...). That is the
single write path. There is no transition table yet; add one only if a second
write path appears.

A row stuck in PROCESSING that is requeued counts as one attempt. At max
attempts (5) it becomes FAILED with a stuck reason instead of PENDING (owner
approved 2026-12-18; `requeueStuckProcessing`).

## 3. Vehicle allocation anomaly

`FLAGGED -> RECONCILED` (and `reconciled_at` is set). Writes are in
`vehicle-allocation.repository.ts`; `markReconciled` is the only path to
`RECONCILED`.

## 4 and 5. Derived statuses

`ProductConfigurationStatus` and `PurchaseVarianceStatus` are computed from the
current data every time. They are not stored transition machines, so they need
no table. Keep them derived.

## 6. Client auth session

`anonymous -> restoring -> authenticated` (reload) and
`authenticated -> anonymous` (logout or rejected refresh). The store and
`AuthProvider` own it. The persisted `isAuthenticated` hint plus the httpOnly
refresh cookie are the only sources; never persist the access token.

## 7. Master create/edit modal

Each masters page has the same shape: `closed -> creating | editing ->
submitting -> closed`. It is repeated, not shared. A future `useEntityEditor`
hook would make this explicit; until then, follow the existing page pattern.

## 8. Auth refresh token

`active` (`revoked_at` is null) -> `rotated` (`revoked_at` set and
`replaced_by` set) -> reuse of a rotated token outside
`REFRESH_REUSE_GRACE_MS` revokes the whole family. Logout and "revoke all"
set `revoked_at` with no `replaced_by`.

All writes are in `auth/refresh-token.repository.ts` (`claimForRotation`,
`rotate`, `revoke`, `revokeAllForUser`). `rotate` creates the new token and
sets `replaced_by` in one transaction. Do not write `revoked_at` anywhere else.

## 9. Dairy tray header

`dairy_tray_paper` is created once per order paper (paper generation, a
successful zero-allocation sign-off, or a job) and is never deleted. There is
no transition after creation; the meaningful state is "missing", which the
submit gate reports. Creation goes through
`dairy-trays/dairy-trays.repository.ts` `getOrCreateDairyTrayPaper`.

## 10. Zero-allocation sign-off

`pending` (`signed_off_at` is null) -> `signed`. Only possible while purchases
are editable and only when no allocation above 0 exists. The write is
`signed_off_at` + `signed_off_by` in `purchase/purchase.repository.ts`; the
read test is `PurchaseValidationService.isZeroAllocationSignOffPending`, which
the Paper readiness check also uses.

## Module coverage

All thirteen modules under `modules/transactions/` were checked: `auth`,
`cash-settlement`, `client-trays`, `collections`, `dairy-trays`,
`dependencies`, `distributor-transfer`, `orders`, `paper`,
`propagation-queue`, `purchase`, `vehicle-allocation`, `workflow`.

Modules that hold no status machine of their own, because their state is the
paper status plus derived data: `orders`, `collections`, `cash-settlement`,
`client-trays`, `dairy-trays`, `distributor-transfer`, `dependencies`. They all
gate edits through `WorkflowStateService` and hold per-row values, not states.
