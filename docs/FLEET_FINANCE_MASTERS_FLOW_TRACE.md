# Master data — fleet and finance — end-to-end flow trace

Scope: sections 10 and 11 of `docs/ROUTE_INDEX.md`, subsections 10.1 to 10.3 and
11.1 to 11.2. Five modules and 30 rows.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. Vehicles (`/masters/vehicles`)
3. Drivers (`/masters/drivers`)
4. Employees (`/masters/employees`)
5. Banks (`/masters/banks`)
6. Expense types (`/masters/expense-types`)

---

## 0. Shared layers

These run for every route here. Later sections do not repeat them.

**Guards.** Every controller has `@UseGuards(JwtAuthGuard, RolesGuard)` and
`@Roles('ADMIN')` at class level. The three `/active` routes on Banks, Employees
and Expense Types override this with `@Roles('EMPLOYEE', 'ADMIN')`, so both
roles can read the active lists (A2 / F-01). All other routes stay ADMIN-only.

**Validation.** The global pipe applies each DTO with `whitelist` and
`forbidNonWhitelisted`, and `ParseIdPipe` checks every numeric id.

**One pattern, six times.** Each module has the same six routes — list, active,
one, create, update, delete — the same 404 message style
`<X> with ID <id> not found.` or `<X> not found.`, the same case-insensitive name
or number duplicate check, and a delete that only checks the row exists unless
noted below. Three modules add a usage guard on update, inside
`runSerializableTransaction`; the write and the check can then not be separated.

**Client layer.** Each module has `api`, `queries` keyed `["<name>"]`, `mutations`
that toast and invalidate the key, a page, a modal and a table. The pages use
`useMasterCrud` or hold their own modal state. No page has server-side search;
where a search box exists it filters the loaded rows.

---

## 1. Vehicles (`/masters/vehicles`)

- **Create:** `vehicle_number` must be free (409
  `Vehicle with this number already exists.`). There is no name uniqueness rule.
- **Update** (serializable transaction):
  1. Read the vehicle.
  2. `identityChange` is true when `vehicle_number` or `vehicle_name` changes.
     With any transaction usage (allocations, purchases, dairy tray ledgers) that
     is 409: `Vehicle name and number cannot change once the vehicle appears in
     allocations, purchases or dairy tray ledgers. Create a new vehicle and
     deactivate this one instead.`
  3. The merged number must stay free.
  4. Update.
- **Delete:** 409 `Vehicle is assigned to groups or drivers. Reassign them or
  deactivate the vehicle.` when `countAssignments` finds any. Otherwise delete.
- **Client:** the vehicles page; the active list fills the group modal.

**Thin here.** The freeze covers name and number only. Other fields can change
after history exists, and the vehicle can be deactivated even while groups and
drivers still point at it.

---

## 2. Drivers (`/masters/drivers`)

- **Create:** the name must be free (409 `Driver with this name already
  exists.`); a given vehicle must exist (404 `Vehicle not found.`).
- **Update:** the merged name must stay free, and a given or existing vehicle must
  still exist. No transaction and no usage guard, so a driver can be renamed after
  papers exist. Old papers keep their own copies where they matter.
- **Delete:** read, then delete, with no usage check.
- `GET active` and `GET :id` have client methods but no screen call.
- **Client:** the drivers page; the vehicle selector reads the active list.

**Thin here.** No lock on the name, no usage guard, and the delete relies on the
database.

---

## 3. Employees (`/masters/employees`)

- **Create:** name free, else 409 `Employee with this name already exists.`
- **Update** (serializable transaction): a name change is 409 once the employee
  appears in direct collections: `Employee name cannot change once the employee
  appears in direct collections. Create a new employee and deactivate this one
  instead.` The merged name must stay free.
- **Delete:** read, then delete, with no usage check.
- `GET active` and `GET :id` have client methods but no screen call.
- **Client:** the employees page, used also for the direct collection rows of the
  cash settlement screen.

---

## 4. Banks (`/masters/banks`)

- **Create:** name free, else 409 `Bank '<name>' already exists.`
- **Update** (serializable transaction): a name change is 409 once the bank
  appears in bank deposits (`Bank name cannot change once it appears in bank
  deposits. Create a new bank and deactivate this one instead.`); the merged name
  must stay free.
- **Delete:** read, then delete, with no usage check.
- `GET active` and `GET :id` have client methods but no screen call.
- **Client:** the banks page; the active list feeds the bank deposit part of the
  cash settlement screen.

---

## 5. Expense types (`/masters/expense-types`)

- **Create:** name free, else 409 `Expense Type '<name>' already exists.`
- **Update** (serializable transaction): a name change is 409 once the type
  appears in route expenses (`Expense type name cannot change once it appears in
  route expenses. Create a new expense type and deactivate this one instead.`);
  the merged name must stay free.
- **Delete:** read, then delete, with no usage check.
- `GET active` and `GET :id` have client methods but no screen call.
- **Client:** the expense types page; the active list feeds the route expenses of
  the cash settlement screen.

**Thin here.** Two of the five modules free the name after use, three lock it.
Nothing enforces the same rule everywhere, and only vehicles guard the delete.

## Where each layer is thin or absent

| Module | Thin or absent layer |
| --- | --- |
| Vehicles | Only name and number freeze; deactivation ignores group and driver links. |
| Drivers | No transaction, no usage guard, no delete guard. |
| Employees | Name locked by direct collections only. |
| Banks | Name locked by bank deposits only. |
| Expense types | Name locked by route expenses only. |
| All | ADMIN only except the three `/active` lists open to EMPLOYEE too (A2 / F-01); no paging; only vehicle identity changes are audited (D2); active and by-id routes partly unused. |

## Source files read

Server: `modules/masters/fleet/vehicles/vehicles.service.ts`,
`fleet/drivers/drivers.service.ts`, `fleet/employees/employees.service.ts`,
`finance/banks/banks.service.ts`,
`finance/expense-types/expense-types.service.ts`,
`common/transactions/transaction-runner.ts`,
`common/pipes/parse-id.pipe.ts`,
`transactions/auth/{auth.guard.ts,roles.guard.ts,roles.decorator.ts}`.

Client: `features/masters/shared/hooks/useMasterCrud.ts`,
`features/masters/clients/pages/ClientsPage.tsx` (the shared page pattern).

This document comes from reading the source. Nothing was run.
