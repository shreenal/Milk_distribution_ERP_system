# Route Index — frontend routes to API endpoints

Scope: `client/` (React + React Router) and `server/` (NestJS).
Date: 2026-12-15.
API base path: every backend path below is served under the global prefix `/api`.
Frontend router: `client/src/app/router/routes.tsx` (hash router).

Legend:

- `[ ]` = not reviewed / not verified yet. Tick it when you have checked the row.
- `none` in the route column = the endpoint exists on the server but no screen calls it.
- `(client method only)` = the frontend API client or query hook exists, but no screen calls it today.
- `all screens` = loaded by `PaperProvider`, which wraps every route behind `ProtectedRoute`.
- A row lists the controller method owner and the service classes it delegates to.

---

## 1. Auth and session

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/login` | `POST /api/auth/login` | `AuthController.login` | `AuthService`, `AuthCookieService` |
| [x] | all screens (401 retry, page reload) | `POST /api/auth/refresh` | `AuthController.refresh` | `AuthService`, `AuthCookieService` |
| [x] | header user menu, sidebar "Log out" (auth store) | `POST /api/auth/logout` | `AuthController.logout` | `AuthService`, `AuthCookieService` |
| [x] | none (client method not called) | `POST /api/auth/logout-all` | `AuthController.logoutAll` | `AuthService`, `AuthCookieService` |
| [x] | none (client method not called) | `GET /api/auth/me` | `AuthController.getMe` | `AuthService` |

---

## 2. System and health

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | none | `GET /api/health` | `HealthController.check` | `PrismaService`, `ConfigService` (Redis) |
| [x] | none | `GET /api/health/ready` | `HealthController.ready` | `PrismaService` |
| [x] | none (only when `ENABLE_SWAGGER=true`) | `GET /api/docs` (Swagger UI) | Swagger module in `main.ts` | — |

---

## 3. Daily paper (`/paper`)

The paper context (`PaperProvider`) covers every protected route. The rows marked
`all screens` load on each screen; the rest belong to a page.

### 3.1 Paper context and paper screen

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | all screens | `GET /api/papers` | `PaperController.getPapers` | `PaperService` |
| [x] | all screens | `GET /api/papers/current` | `PaperController.getCurrentPapers` | `PaperService` |
| [x] | `/paper`, `/paper/history` (select a date) | `GET /api/papers/by-date/:date` | `PaperController.getPaperByDate` | `PaperService` |
| [x] | `/paper` (reload after a 409, refresh) | `GET /api/papers/:paperId` | `PaperController.getPaperById` | `PaperService` |
| [x] | `/paper` | `POST /api/papers` (generate / backfill) | `PaperController.generatePaper` | `PaperService`, `PaperValidationService` |
| [x] | `/paper` | `GET /api/papers/:paperId/readiness` | `PaperController.getReadiness` | `PaperService`, `WorkflowStateService` |
| [x] | `/paper` | `GET /api/papers/:paperId/progress` | `PaperController.getProgress` | `PaperService` |
| [x] | `/paper` | `GET /api/papers/:paperId/propagation` | `PaperController.getPropagationStatus` | `PaperService`, `PropagationQueueService` |
| [x] | `/paper` | `POST /api/papers/:paperId/submit-night` | `PaperController.submitNightEntry` | `PaperService` |
| [x] | `/paper` | `POST /api/papers/:paperId/submit-morning` | `PaperController.submitMorningEntry` | `PaperService` |
| [x] | `/paper` | `POST /api/papers/:paperId/finalize` | `PaperController.finalizePaper` | `PaperService`, `WorkflowStateService` |
| [x] | `/paper` | `POST /api/papers/:paperId/reopen` | `PaperController.reopenPaper` | `PaperService`, `WorkflowStateService` |
| [x] | `/paper` | `POST /api/papers/:paperId/revert-morning` | `PaperController.revertMorning` | `PaperService`, `WorkflowStateService` |
| [x] | `/paper` | `PUT /api/papers/:paperId/sheets/no-operation` | `PaperController.setSheetsNoOperation` | `PaperService` |
| [x] | `/paper` | `POST /api/papers/:paperId/sheets/sync` | `PaperController.syncSheets` | `PaperService` |
| [x] | `/paper` | `POST /api/papers/:paperId/void` | `PaperController.voidPaper` | `PaperService` |
| [x] | `/paper` | `POST /api/papers/:paperId/propagation/retry` | `PaperController.retryPropagation` | `PaperService`, `PropagationQueueService` |
| [x] | `/paper` | `POST /api/papers/:paperId/propagation/dismiss` | `PaperController.dismissPropagation` | `PaperService`, `PropagationQueueService` |

### 3.2 Paper history (`/paper/history`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/history` | `GET /api/papers` (filters, paging, sort) | `PaperController.getPapers` | `PaperService` |
| [x] | `/paper/history` | `GET /api/papers/stuck` | `PaperController.getStuckPapers` | `PaperService` |

### 3.3 Paper control (`/admin/papers`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/admin/papers` | `GET /api/papers/propagation/problems` | `PaperController.listPropagationProblems` | `PaperService`, `PropagationQueueService` |
| [x] | `/admin/papers` | `GET /api/papers/propagation/problems/export` | `PaperController.exportPropagationProblems` | `PaperService` |
| [x] | `/admin/papers` | `POST /api/papers/propagation/:outboxId/retry` | `PaperController.retryPropagationRow` | `PaperService`, `PropagationQueueService` |
| [x] | `/admin/papers` | `POST /api/papers/propagation/:outboxId/dismiss` | `PaperController.dismissPropagationRow` | `PaperService`, `PropagationQueueService` |
| [x] | `/admin/papers` | `POST /api/papers/:paperId/propagation/retry` | `PaperController.retryPropagation` | `PaperService`, `PropagationQueueService` |
| [x] | `/admin/papers` | `POST /api/papers/:paperId/propagation/dismiss` | `PaperController.dismissPropagation` | `PaperService`, `PropagationQueueService` |
| [x] | `/admin/papers` | `GET /api/papers/voided` | `PaperController.listVoidedPapers` | `PaperService` |
| [x] | `/admin/papers` (audit tab) | `GET /api/papers/audit` | `PaperController.getGlobalAuditLog` | `PaperService` |
| [x] | `/admin/papers` (audit tab) | `GET /api/papers/:paperId/audit` | `PaperController.getAuditLog` | `PaperService` |
| [x] | `/admin/papers` (audit tab) | `GET /api/papers/audit/export` | `PaperController.exportGlobalAuditLog` | `PaperService` |
| [x] | `/admin/papers` (audit tab) | `GET /api/papers/:paperId/audit/export` | `PaperController.exportAuditLog` | `PaperService` |

### 3.4 Audit log (`/admin/audit`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/admin/audit` | `GET /api/papers/by-date/:date` | `PaperController.getPaperByDate` | `PaperService` |
| [x] | `/admin/audit` | `GET /api/papers/audit` | `PaperController.getGlobalAuditLog` | `PaperService` |
| [x] | `/admin/audit` | `GET /api/papers/:paperId/audit` | `PaperController.getAuditLog` | `PaperService` |
| [x] | `/admin/audit` | `GET /api/papers/audit/export` | `PaperController.exportGlobalAuditLog` | `PaperService` |
| [x] | `/admin/audit` | `GET /api/papers/:paperId/audit/export` | `PaperController.exportAuditLog` | `PaperService` |

---

## 4. Sheet-level modules

### 4.1 Orders (`/paper/orders`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/orders` | `GET /api/orders/sheet/:sheetId` | `OrdersController.getSheet` | `OrdersService` |
| [x] | `/paper/orders` | `GET /api/orders/sheet/:sheetId/items` | `OrdersController.getSheetItems` | `OrdersService` |
| [x] | `/paper/orders` | `GET /api/orders/products?category=` | `OrdersController.getAvailableProducts` | `OrdersService` |
| [x] | `/paper/orders` | `POST /api/orders/sheet/:sheetId/night-save` | `OrdersController.saveNightEntries` | `OrdersService`, `NightBillingService`, `OrdersValidationService` |
| [x] | `/paper/orders` | `POST /api/orders/sheet/:sheetId/morning-save` | `OrdersController.saveMorningEntries` | `OrdersService`, `BillingService`, `OrdersValidationService` |
| [x] | `/paper/orders` | `POST /api/orders/sheet/:sheetId/products` | `OrdersController.addProduct` | `OrdersService`, `OrderCommercialService` |
| [x] | `/paper/orders` | `DELETE /api/orders/sheet/:sheetId/products/:productId` | `OrdersController.removeProduct` | `OrdersService` |
| [x] | `/paper/orders` (admin panel) | `POST /api/orders/paper/:paperId/reprice` | `OrdersController.repricePaper` | `OrderRepriceService` |

B6: `GET /api/orders/sheet/:sheetId/items` stays open to EMPLOYEE, but the six
rate and bill amount fields are returned as 0 for non-ADMIN callers. B10: Orders
writes and paper reprice are rejected on a no-operation sheet.

### 4.2 Client trays (`/paper/client-trays`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/client-trays` | `GET /api/client-trays/sheet/:sheetId` | `ClientTraysController.getTraySheet` | `ClientTraysService` |
| [x] | `/paper/client-trays` | `POST /api/client-trays/sheet/:sheetId/save` | `ClientTraysController.saveTrayEntries` | `ClientTraysService`, `ClientTraysValidationService` |
| [x] | `/paper/client-trays` (admin) | `POST /api/client-trays/sheet/:sheetId/reconcile-inactive` | `ClientTraysController.reconcileInactiveTrayTypes` | `ClientTraysService` |
| [x] | `/paper/client-trays` (admin) | `POST /api/client-trays/recalculate` | `ClientTraysController.recalculateRange` | `ClientTraysService`, `ClientTraysPropagationService` |

### 4.3 Collections (`/paper/collections`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/collections` | `GET /api/collections/sheet/:sheetId` | `CollectionsController.getCollectionGrid` | `CollectionsService` |
| [x] | `/paper/collections` | `POST /api/collections/sheet/:sheetId/milk/night-save` | `CollectionsController.saveMilkNightCollections` | `CollectionsService`, `CollectionsValidationService` |
| [x] | `/paper/collections` | `POST /api/collections/sheet/:sheetId/non-milk/night-save` | `CollectionsController.saveNonMilkNightCollections` | `CollectionsService`, `CollectionsValidationService` |
| [x] | `/paper/collections` | `POST /api/collections/sheet/:sheetId/milk/morning-save` | `CollectionsController.saveMilkMorningCollections` | `CollectionsService`, `CollectionsValidationService` |
| [x] | `/paper/collections` | `POST /api/collections/sheet/:sheetId/non-milk/morning-save` | `CollectionsController.saveNonMilkMorningCollections` | `CollectionsService`, `CollectionsValidationService` |
| [x] | `/paper/collections` (admin) | `POST /api/collections/sheet/:sheetId/milk/admin-save` | `CollectionsController.saveMilkAdminCollections` | `CollectionsService` |
| [x] | `/paper/collections` (admin) | `POST /api/collections/sheet/:sheetId/non-milk/admin-save` | `CollectionsController.saveNonMilkAdminCollections` | `CollectionsService` |

---

## 5. Paper-level modules

### 5.1 Vehicle allocation (`/paper/vehicle-allocation`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/vehicle-allocation` | `GET /api/vehicle-allocations/:paperId/vehicle-allocations?session=` | `VehicleAllocationController.getVehicleAllocations` | `VehicleAllocationService` |
| [x] | `/paper/vehicle-allocation` | `POST /api/vehicle-allocations/:paperId/vehicle-allocations` | `VehicleAllocationController.saveVehicleAllocations` | `VehicleAllocationService`, `VehicleAllocationValidationService` |
| [x] | `/paper/vehicle-allocation` | `POST /api/vehicle-allocations/:paperId/vehicle-allocations/reconcile` | `VehicleAllocationController.reconcileVehicleAllocations` | `VehicleAllocationService`, `VehicleAllocationReconciliationService` |

### 5.2 Purchase (`/paper/purchase`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/purchase` | `GET /api/purchases/:paperId` | `PurchaseController.getPurchases` | `PurchaseService` |
| [x] | `/paper/purchase` | `POST /api/purchases/:paperId` | `PurchaseController.savePurchases` | `PurchaseService`, `PurchaseBillingService`, `PurchaseCommercialService`, `PurchaseValidationService` |
| [x] | `/paper/purchase` (admin) | `POST /api/purchases/:paperId/recalculate-rates` | `PurchaseController.recalculateRates` | `PurchaseAdminService` |
| [x] | `/paper/purchase` | `POST /api/purchases/:paperId/sign-off-zero-allocation` | `PurchaseController.signOffZeroAllocation` | `PurchaseAdminService` |

### 5.3 Dairy trays (`/paper/dairy-trays`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/dairy-trays` | `GET /api/dairy-trays/:paperId` | `DairyTraysController.getDairyTrayGrid` | `DairyTraysService`, `DairyTraysLedgerService` |
| [x] | `/paper/dairy-trays` | `POST /api/dairy-trays/:paperId/save` | `DairyTraysController.saveDairyTrayEntries` | `DairyTraysService`, `DairyTraysValidationService` |
| [x] | `/paper/dairy-trays` (admin) | `POST /api/dairy-trays/:paperId/reconcile-inactive` | `DairyTraysController.reconcileInactive` | `DairyTraysService`, `DairyTraysValidationService` |
| [x] | `/paper/dairy-trays` (admin) | `POST /api/dairy-trays/recalculate` | `DairyTraysController.recalculateRange` | `DairyTraysService`, `DairyTraysPropagationService` |

### 5.4 Distributor transfer (`/paper/distributor-transfer`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/distributor-transfer` | `GET /api/distributor-transfer/:paperId` | `DistributorTransferController.getTransferSummary` | `DistributorTransferService` |
| [x] | `/paper/distributor-transfer` | `POST /api/distributor-transfer/:paperId/generate` | `DistributorTransferController.generateTransfer` | `DistributorTransferService`, `DistributorTransferValidationService`, `DistributorTransferPropagationService` |

### 5.5 Cash settlement (`/paper/cash-settlement`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/paper/cash-settlement` | `GET /api/cash-settlement/:paperId` | `CashSettlementController.getCashSettlement` | `CashSettlementService` |
| [x] | `/paper/cash-settlement` | `POST /api/cash-settlement/:paperId/route-expenses` | `CashSettlementController.saveRouteExpenses` | `CashSettlementService`, `CashSettlementValidationService` |
| [x] | `/paper/cash-settlement` | `POST /api/cash-settlement/:paperId/route-denominations` | `CashSettlementController.saveRouteDenominations` | `CashSettlementService`, `CashSettlementValidationService` |
| [x] | `/paper/cash-settlement` | `POST /api/cash-settlement/:paperId/direct-collections` | `CashSettlementController.saveDirectCollections` | `CashSettlementService`, `CashSettlementValidationService` |
| [x] | `/paper/cash-settlement` | `POST /api/cash-settlement/:paperId/bank-deposits` | `CashSettlementController.saveBankDeposits` | `CashSettlementService`, `CashSettlementValidationService` |

---

## 6. Reports (backend only)

No screen in `client/` calls these. They are reachable from the API only.

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | none | `GET /api/reports/day-report?date=` | `DayReportController.generateDayReport` | `DayReportService` |
| [x] | none | `GET /api/reports/client-statements/:clientId?from=&to=&category=` | `ClientStatementController.generateStatement` | `ClientStatementService` |

B6: both reports stay open to EMPLOYEE, but online/bank collection and purchase
rate/amount are returned as 0 for non-ADMIN callers. E1: client statements show
a client adjustment as its own row. B10: no-operation sheet data is excluded from
sales, collections, client trays, client statements and route cash; purchase and
dairy tray totals in the day report stay paper-level.

---

## 7. Master data — products

### 7.1 Products (`/masters/products`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/products` (page, pageSize, search — G4) | `GET /api/products` | `ProductsController.findAll` | `ProductsService` |
| [x] | `/masters/clients`, `/masters/distributors`, `/masters/groups` | `GET /api/products/active` | `ProductsController.findActive` | `ProductsService` |
| [x] | `/masters/products` (edit modal) | `GET /api/products/:id` | `ProductsController.findById` | `ProductsService` |
| [x] | `/masters/products` (configuration) | `GET /api/products/:id/configuration` | `ProductsController.findConfiguration` | `ProductsService` |
| [x] | `/masters/products` | `POST /api/products` | `ProductsController.create` | `ProductsService` |
| [x] | `/masters/products` | `PATCH /api/products/:id` | `ProductsController.update` | `ProductsService` |
| [x] | `/masters/products` | `DELETE /api/products/:id` | `ProductsController.delete` | `ProductsService` |

### 7.2 Product groups (`/masters/product-groups`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/product-groups`, `/masters/products` (modal), `/masters/distributors` (procurement), `/masters/trays` | `GET /api/product-groups` | `ProductGroupController.findAll` | `ProductGroupService` |
| [x] | `/masters/product-groups` (client method only) | `GET /api/product-groups/:id` | `ProductGroupController.findById` | `ProductGroupService` |
| [x] | `/masters/product-groups` | `POST /api/product-groups` | `ProductGroupController.create` | `ProductGroupService` |
| [x] | `/masters/product-groups` | `PATCH /api/product-groups/:id` | `ProductGroupController.update` | `ProductGroupService` |
| [x] | `/masters/product-groups` | `DELETE /api/product-groups/:id` | `ProductGroupController.delete` | `ProductGroupService` |

### 7.3 Product types (`/masters/product-types`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/product-types`, `/masters/products` (modal), `/masters/trays` | `GET /api/product-types` | `ProductTypesController.findAll` | `ProductTypesService` |
| [x] | `/masters/product-types` (client method only) | `GET /api/product-types/:id` | `ProductTypesController.findById` | `ProductTypesService` |
| [x] | `/masters/product-types` | `POST /api/product-types` | `ProductTypesController.create` | `ProductTypesService` |
| [x] | `/masters/product-types` | `PATCH /api/product-types/:id` | `ProductTypesController.update` | `ProductTypesService` |
| [x] | `/masters/product-types` | `DELETE /api/product-types/:id` | `ProductTypesController.delete` | `ProductTypesService` |

### 7.4 Packaging types (`/masters/packaging-types`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/packaging-types`, `/masters/products` (modal), `/masters/trays` | `GET /api/packaging-types` | `PackagingTypesController.findAll` | `PackagingTypesService` |
| [x] | `/masters/packaging-types` (client method only) | `GET /api/packaging-types/:id` | `PackagingTypesController.findById` | `PackagingTypesService` |
| [x] | `/masters/packaging-types` | `POST /api/packaging-types` | `PackagingTypesController.create` | `PackagingTypesService` |
| [x] | `/masters/packaging-types` | `PATCH /api/packaging-types/:id` | `PackagingTypesController.update` | `PackagingTypesService` |
| [x] | `/masters/packaging-types` | `DELETE /api/packaging-types/:id` | `PackagingTypesController.delete` | `PackagingTypesService` |

### 7.5 Order unit types (`/masters/order-unit-types`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/order-unit-types`, `/masters/products` (modal) | `GET /api/order-unit-types` | `OrderUnitTypesController.findAll` | `OrderUnitTypesService` |
| [x] | `/masters/order-unit-types` (client method only) | `GET /api/order-unit-types/:id` | `OrderUnitTypesController.findById` | `OrderUnitTypesService` |
| [x] | `/masters/order-unit-types` | `POST /api/order-unit-types` | `OrderUnitTypesController.create` | `OrderUnitTypesService` |
| [x] | `/masters/order-unit-types` | `PATCH /api/order-unit-types/:id` | `OrderUnitTypesController.update` | `OrderUnitTypesService` |
| [x] | `/masters/order-unit-types` | `DELETE /api/order-unit-types/:id` | `OrderUnitTypesController.delete` | `OrderUnitTypesService` |

### 7.6 Product order units (`/masters/product-order-units`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/product-order-units`, `/masters/products` (modal) | `GET /api/product-order-units` | `ProductOrderUnitsController.findAll` | `ProductOrderUnitsService` |
| [x] | `/masters/product-order-units` (client method only) | `GET /api/product-order-units/:id` | `ProductOrderUnitsController.findById` | `ProductOrderUnitsService` |
| [x] | `/masters/product-order-units` | `POST /api/product-order-units` | `ProductOrderUnitsController.create` | `ProductOrderUnitsService` |
| [x] | `/masters/product-order-units` | `PATCH /api/product-order-units/:id` | `ProductOrderUnitsController.update` | `ProductOrderUnitsService` |
| [x] | `/masters/product-order-units` | `DELETE /api/product-order-units/:id` | `ProductOrderUnitsController.delete` | `ProductOrderUnitsService` |

### 7.7 Brands (`/masters/brands`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/brands` | `GET /api/brands` | `BrandsController.findAll` | `BrandsService` |
| [x] | `/masters/trays`, `/masters/product-types`, `/masters/distributors` (procurement) | `GET /api/brands/active` | `BrandsController.findActive` | `BrandsService` |
| [x] | `/masters/brands` (client method only) | `GET /api/brands/:id` | `BrandsController.findById` | `BrandsService` |
| [x] | `/masters/brands` | `POST /api/brands` | `BrandsController.create` | `BrandsService` |
| [x] | `/masters/brands` | `PATCH /api/brands/:id` | `BrandsController.update` | `BrandsService` |
| [x] | `/masters/brands` | `DELETE /api/brands/:id` | `BrandsController.delete` | `BrandsService` |

### 7.8 Dairies (`/masters/dairies`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/dairies` | `GET /api/dairies` | `DairiesController.findAll` | `DairiesService` |
| [x] | `/masters/dairies` (client method only) | `GET /api/dairies/active` | `DairiesController.findActive` | `DairiesService` |
| [x] | `/masters/dairies` (client method only) | `GET /api/dairies/:id` | `DairiesController.findById` | `DairiesService` |
| [x] | `/masters/dairies` | `POST /api/dairies` | `DairiesController.create` | `DairiesService` |
| [x] | `/masters/dairies` | `PATCH /api/dairies/:id` | `DairiesController.update` | `DairiesService` |
| [x] | `/masters/dairies` | `DELETE /api/dairies/:id` | `DairiesController.delete` | `DairiesService` |

### 7.9 Trays and tray rules (`/masters/trays`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/trays`, `/masters/products` (tray config) | `GET /api/tray-types` | `TrayTypesController.findAll` | `TrayTypesService` |
| [x] | `/masters/trays` | `GET /api/tray-types/active` | `TrayTypesController.findActive` | `TrayTypesService` |
| [x] | `/masters/trays` | `GET /api/tray-types/:id` | `TrayTypesController.findById` | `TrayTypesService` |
| [x] | `/masters/trays` | `POST /api/tray-types` | `TrayTypesController.create` | `TrayTypesService` |
| [x] | `/masters/trays` | `PATCH /api/tray-types/:id` | `TrayTypesController.update` | `TrayTypesService` |
| [x] | `/masters/trays` | `DELETE /api/tray-types/:id` | `TrayTypesController.delete` | `TrayTypesService` |
| [x] | `/masters/trays` | `GET /api/tray-rules` | `TrayRulesController.findAll` | `TrayRulesService` |
| [x] | none (client method exists, no screen calls it) | `GET /api/tray-rules/active` | `TrayRulesController.findActive` | `TrayRulesService` |
| [x] | none (client method exists, no screen calls it) | `GET /api/tray-rules/:id` | `TrayRulesController.findById` | `TrayRulesService` |
| [x] | `/masters/trays`, `/masters/products` | `POST /api/tray-rules` | `TrayRulesController.create` | `TrayRulesService` |
| [x] | `/masters/trays`, `/masters/products` | `PATCH /api/tray-rules/:id` | `TrayRulesController.update` | `TrayRulesService` |
| [x] | `/masters/trays`, `/masters/products` | `DELETE /api/tray-rules/:id` | `TrayRulesController.delete` | `TrayRulesService` |

---

## 8. Master data — clients

### 8.1 Clients (`/masters/clients`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/clients`, `/masters/products` (rates panel) | `GET /api/clients` | `ClientsController.findAll` | `ClientsService` |
| [x] | none (client method exists, no screen calls it) | `GET /api/clients/active` | `ClientsController.findActive` | `ClientsService` |
| [x] | `/masters/clients` (client method only) | `GET /api/clients/:id` | `ClientsController.findById` | `ClientsService` |
| [x] | `/masters/clients` | `POST /api/clients` | `ClientsController.create` | `ClientsService` |
| [x] | `/masters/clients` | `PATCH /api/clients/:id` | `ClientsController.update` | `ClientsService` |
| [x] | `/masters/clients` | `DELETE /api/clients/:id` | `ClientsController.delete` | `ClientsService` |

### 8.2 Client categories (`/masters/clients`, category panel)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | none (client method exists, no screen calls it) | `GET /api/client-categories` | `ClientCategoriesController.findAll` | `ClientCategoriesService` |
| [x] | `/masters/clients` (categories panel) | `GET /api/client-categories/client/:clientId` | `ClientCategoriesController.findByClient` | `ClientCategoriesService` |
| [x] | `/masters/clients` (categories panel) | `POST /api/client-categories` | `ClientCategoriesController.create` | `ClientCategoriesService` |
| [x] | `/masters/clients` (categories panel) | `PATCH /api/client-categories/:clientId/:category` | `ClientCategoriesController.update` | `ClientCategoriesService` |
| [x] | `/masters/clients` (categories panel) | `DELETE /api/client-categories/:clientId/:category` | `ClientCategoriesController.delete` | `ClientCategoriesService` |

### 8.3 Client product rates (`/masters/clients`, rates panel)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/clients` (rates panel) | `GET /api/client-product-rates` | `ClientProductRatesController.findAll` | `ClientProductRatesService` |
| [x] | API client method only | `GET /api/client-product-rates/active` | `ClientProductRatesController.findActive` | `ClientProductRatesService` |
| [x] | API client method only | `GET /api/client-product-rates/:id` | `ClientProductRatesController.findById` | `ClientProductRatesService` |
| [x] | `/masters/clients`, `/masters/products` (rates panels) | `POST /api/client-product-rates` | `ClientProductRatesController.create` | `ClientProductRatesService` |
| [x] | `/masters/clients`, `/masters/products` (rates panels) | `PATCH /api/client-product-rates/:id` | `ClientProductRatesController.update` | `ClientProductRatesService` |
| [x] | `/masters/clients`, `/masters/products` (rates panels) | `DELETE /api/client-product-rates/:id` | `ClientProductRatesController.delete` | `ClientProductRatesService` |

### 8.4 Client adjustments (`/masters/clients` — API only, E1)

ADMIN only. No screen calls these today.

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | none (API only) | `GET /api/client-adjustments/:clientId` | `ClientAdjustmentsController.findByClient` | `ClientAdjustmentsService` |
| [x] | none (API only) | `POST /api/client-adjustments` | `ClientAdjustmentsController.create` | `ClientAdjustmentsService` |
| [x] | none (API only) | `DELETE /api/client-adjustments/:id` | `ClientAdjustmentsController.delete` | `ClientAdjustmentsService` |

---

## 9. Master data — distribution

### 9.1 Distributors (`/masters/distributors`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/distributors`, `/masters/groups` | `GET /api/distributors` | `DistributorController.findAll` | `DistributorService` |
| [x] | `/masters/clients`, `/masters/products` (config panels) | `GET /api/distributors/active` | `DistributorController.findActive` | `DistributorService` |
| [x] | `/masters/distributors` (client method only) | `GET /api/distributors/:id` | `DistributorController.findById` | `DistributorService` |
| [x] | `/masters/distributors` | `POST /api/distributors` | `DistributorController.create` | `DistributorService` |
| [x] | `/masters/distributors` | `PATCH /api/distributors/:id` | `DistributorController.update` | `DistributorService` |
| [x] | `/masters/distributors` | `DELETE /api/distributors/:id` | `DistributorController.delete` | `DistributorService` |

### 9.2 Transfer rules (`/masters/distributors`, transfer rules panel)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/distributors` | `GET /api/transfer-rules` | `TransferRulesController.findAll` | `TransferRulesService` |
| [x] | API client method only | `GET /api/transfer-rules/active` | `TransferRulesController.findActive` | `TransferRulesService` |
| [x] | API client method only | `GET /api/transfer-rules/:id` | `TransferRulesController.findById` | `TransferRulesService` |
| [x] | `/masters/distributors` | `POST /api/transfer-rules` | `TransferRulesController.create` | `TransferRulesService` |
| [x] | `/masters/distributors` | `PATCH /api/transfer-rules/:id` | `TransferRulesController.update` | `TransferRulesService` |
| [x] | `/masters/distributors` | `DELETE /api/transfer-rules/:id` | `TransferRulesController.delete` | `TransferRulesService` |

### 9.3 Procurement rules (`/masters/distributors`, `/masters/products`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/distributors` (expanded row) | `GET /api/procurement-rules` | `ProcurementRulesController.findAll` | `ProcurementRulesService` |
| [x] | `/masters/clients` (categories panel) | `GET /api/procurement-rules/active` | `ProcurementRulesController.findActive` | `ProcurementRulesService` |
| [x] | API client method only | `GET /api/procurement-rules/:id` | `ProcurementRulesController.findById` | `ProcurementRulesService` |
| [x] | `/masters/distributors`, `/masters/products` | `POST /api/procurement-rules` | `ProcurementRulesController.create` | `ProcurementRulesService` |
| [x] | `/masters/distributors`, `/masters/products` | `PATCH /api/procurement-rules/:id` | `ProcurementRulesController.update` | `ProcurementRulesService` |
| [x] | `/masters/distributors`, `/masters/products` | `DELETE /api/procurement-rules/:id` | `ProcurementRulesController.delete` | `ProcurementRulesService` |

### 9.4 Distributor product rates (`/masters/distributors`, `/masters/products`)

Note: the products client copy of this API (`features/masters/products/api/distributor-product-rates.api.ts`) points at the same endpoints.

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/distributors` (rates panel) | `GET /api/distributor-product-rates` | `DistributorProductRatesController.findAll` | `DistributorProductRatesService` |
| [x] | API client method only | `GET /api/distributor-product-rates/active` | `DistributorProductRatesController.findActive` | `DistributorProductRatesService` |
| [x] | API client method only | `GET /api/distributor-product-rates/:id` | `DistributorProductRatesController.findById` | `DistributorProductRatesService` |
| [x] | `/masters/distributors`, `/masters/products` | `POST /api/distributor-product-rates` | `DistributorProductRatesController.create` | `DistributorProductRatesService` |
| [x] | `/masters/distributors`, `/masters/products` | `PATCH /api/distributor-product-rates/:id` | `DistributorProductRatesController.update` | `DistributorProductRatesService` |
| [x] | `/masters/distributors`, `/masters/products` | `DELETE /api/distributor-product-rates/:id` | `DistributorProductRatesController.delete` | `DistributorProductRatesService` |

### 9.5 Product links (`/masters/distributors`, `/masters/products`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/distributors`, `/masters/clients` | `GET /api/product-links` | `ProductLinksController.findAll` | `ProductLinksService` |
| [x] | API client method only | `GET /api/product-links/active` | `ProductLinksController.findActive` | `ProductLinksService` |
| [x] | API client method only | `GET /api/product-links/:id` | `ProductLinksController.findById` | `ProductLinksService` |
| [x] | `/masters/distributors`, `/masters/products` | `POST /api/product-links` | `ProductLinksController.create` | `ProductLinksService` |
| [x] | `/masters/distributors`, `/masters/products` | `PATCH /api/product-links/:id` | `ProductLinksController.update` | `ProductLinksService` |
| [x] | `/masters/distributors`, `/masters/products` | `DELETE /api/product-links/:id` | `ProductLinksController.delete` | `ProductLinksService` |

### 9.6 Distributor product priorities (`/masters/groups`, `/masters/products`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/groups` (priorities panel) | `GET /api/distributor-product-priorities` | `DistributorProductPrioritiesController.findAll` | `DistributorProductPrioritiesService` |
| [x] | API client method only | `GET /api/distributor-product-priorities/active` | `DistributorProductPrioritiesController.findActive` | `DistributorProductPrioritiesService` |
| [x] | API client method only | `GET /api/distributor-product-priorities/:id` | `DistributorProductPrioritiesController.findById` | `DistributorProductPrioritiesService` |
| [x] | `/masters/groups`, `/masters/products` | `POST /api/distributor-product-priorities` | `DistributorProductPrioritiesController.create` | `DistributorProductPrioritiesService` |
| [x] | `/masters/groups`, `/masters/products` | `PATCH /api/distributor-product-priorities/:id` | `DistributorProductPrioritiesController.update` | `DistributorProductPrioritiesService` |
| [x] | `/masters/groups`, `/masters/products` | `DELETE /api/distributor-product-priorities/:id` | `DistributorProductPrioritiesController.delete` | `DistributorProductPrioritiesService` |
| [x] | none (client method exists, no screen calls it) | `GET /api/distributor-product-priorities/group/:groupId/product/:productId` | `DistributorProductPrioritiesController.findByGroupAndProduct` | `DistributorProductPrioritiesService` |

### 9.7 Groups (`/masters/groups`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/groups` | `GET /api/groups` | `GroupsController.findAll` | `GroupsService` |
| [x] | `/masters/clients`, `/masters/products` (priorities panel) | `GET /api/groups/active` | `GroupsController.findActive` | `GroupsService` |
| [x] | `/masters/groups` (client method only) | `GET /api/groups/:id` | `GroupsController.findById` | `GroupsService` |
| [x] | `/masters/groups` | `POST /api/groups` | `GroupsController.create` | `GroupsService` |
| [x] | `/masters/groups` | `PATCH /api/groups/:id` | `GroupsController.update` | `GroupsService` |
| [x] | `/masters/groups` | `DELETE /api/groups/:id` | `GroupsController.delete` | `GroupsService` |

---

## 10. Master data — fleet

### 10.1 Vehicles (`/masters/vehicles`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/vehicles` | `GET /api/vehicles` | `VehiclesController.findAll` | `VehiclesService` |
| [x] | `/masters/groups` (group modal) | `GET /api/vehicles/active` | `VehiclesController.findActive` | `VehiclesService` |
| [x] | `/masters/vehicles` (client method only) | `GET /api/vehicles/:id` | `VehiclesController.findById` | `VehiclesService` |
| [x] | `/masters/vehicles` | `POST /api/vehicles` | `VehiclesController.create` | `VehiclesService` |
| [x] | `/masters/vehicles` | `PATCH /api/vehicles/:id` | `VehiclesController.update` | `VehiclesService` |
| [x] | `/masters/vehicles` | `DELETE /api/vehicles/:id` | `VehiclesController.delete` | `VehiclesService` |

### 10.2 Drivers (`/masters/drivers`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/drivers` | `GET /api/drivers` | `DriversController.findAll` | `DriversService` |
| [x] | `/masters/drivers` (client method only) | `GET /api/drivers/active` | `DriversController.findActive` | `DriversService` |
| [x] | `/masters/drivers` (client method only) | `GET /api/drivers/:id` | `DriversController.findById` | `DriversService` |
| [x] | `/masters/drivers` | `POST /api/drivers` | `DriversController.create` | `DriversService` |
| [x] | `/masters/drivers` | `PATCH /api/drivers/:id` | `DriversController.update` | `DriversService` |
| [x] | `/masters/drivers` | `DELETE /api/drivers/:id` | `DriversController.delete` | `DriversService` |

### 10.3 Employees (`/masters/employees`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/employees` | `GET /api/employees` | `EmployeesController.findAll` | `EmployeesService` |
| [x] | `/masters/employees`, cash settlement | `GET /api/employees/active` | `EmployeesController.findActive` | `EmployeesService` |
| [x] | `/masters/employees` (client method only) | `GET /api/employees/:id` | `EmployeesController.findById` | `EmployeesService` |
| [x] | `/masters/employees` | `POST /api/employees` | `EmployeesController.create` | `EmployeesService` |
| [x] | `/masters/employees` | `PATCH /api/employees/:id` | `EmployeesController.update` | `EmployeesService` |
| [x] | `/masters/employees` | `DELETE /api/employees/:id` | `EmployeesController.delete` | `EmployeesService` |

---

## 11. Master data — finance

### 11.1 Banks (`/masters/banks`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/banks` | `GET /api/banks` | `BanksController.findAll` | `BanksService` |
| [x] | `/masters/banks`, cash settlement | `GET /api/banks/active` | `BanksController.findActive` | `BanksService` |
| [x] | `/masters/banks` (client method only) | `GET /api/banks/:id` | `BanksController.findById` | `BanksService` |
| [x] | `/masters/banks` | `POST /api/banks` | `BanksController.create` | `BanksService` |
| [x] | `/masters/banks` | `PATCH /api/banks/:id` | `BanksController.update` | `BanksService` |
| [x] | `/masters/banks` | `DELETE /api/banks/:id` | `BanksController.delete` | `BanksService` |

### 11.2 Expense types (`/masters/expense-types`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/masters/expense-types` | `GET /api/expense-types` | `ExpenseTypesController.findAll` | `ExpenseTypesService` |
| [x] | `/masters/expense-types`, cash settlement | `GET /api/expense-types/active` | `ExpenseTypesController.findActive` | `ExpenseTypesService` |
| [x] | `/masters/expense-types` (client method only) | `GET /api/expense-types/:id` | `ExpenseTypesController.findById` | `ExpenseTypesService` |
| [x] | `/masters/expense-types` | `POST /api/expense-types` | `ExpenseTypesController.create` | `ExpenseTypesService` |
| [x] | `/masters/expense-types` | `PATCH /api/expense-types/:id` | `ExpenseTypesController.update` | `ExpenseTypesService` |
| [x] | `/masters/expense-types` | `DELETE /api/expense-types/:id` | `ExpenseTypesController.delete` | `ExpenseTypesService` |

---

## 12. Administration

### 12.1 Users (`/admin/users`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/admin/users` | `GET /api/users` | `UsersController.findAll` | `UsersService` |
| [x] | `/admin/users` (client method only) | `GET /api/users/:id` | `UsersController.findById` | `UsersService` |
| [x] | `/admin/users` | `POST /api/users` | `UsersController.create` | `UsersService` |
| [x] | `/admin/users` | `PATCH /api/users/:id` | `UsersController.update` | `UsersService` |
| [x] | `/admin/users` | `DELETE /api/users/:id` | `UsersController.delete` | `UsersService` |

### 12.2 Roles (`/admin/roles`)

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/admin/roles`, `/admin/users` (user modal) | `GET /api/roles` | `RolesController.findAll` | `RolesService` |
| [x] | `/admin/roles` (client method only) | `GET /api/roles/:id` | `RolesController.findById` | `RolesService` |

Role create, rename and delete are removed (C6): roles are fixed to `ADMIN` and `EMPLOYEE`. The Roles page is read-only.

### 12.3 Configuration (`/admin/config`)

No API call. The page renders a static heading.

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/admin/config` | none | none | none |

---

## 13. Navigation routes without an API call

| Done | Frontend route | Backend endpoint | Controller | Services touched |
| --- | --- | --- | --- | --- |
| [x] | `/` (index redirect) | none | none | none |
| [x] | `/masters` (`MastersWorkspace`) | none | none | none |

---

## Summary counts

Counted from the tables above. A row is one endpoint as one screen calls it, so a
shared endpoint appears under each screen that calls it (for example the paper
list and the audit log).

| Area | Rows |
| --- | --- |
| Auth | 5 |
| System / health / docs | 3 |
| Papers (screen, history, control, audit) | 36 |
| Orders and collections and client trays | 19 |
| Vehicle allocation, purchase, dairy trays, distributor transfer, cash settlement | 18 |
| Reports (no UI) | 2 |
| Master data — products | 56 |
| Master data — clients | 20 |
| Master data — distribution | 43 |
| Master data — fleet | 18 |
| Master data — finance | 12 |
| Administration (users, roles, config) | 8 |
| Routes without an API call | 2 |
| **Total rows** | **242** |
| **Endpoint rows** (the 3 `none` rows removed) | **239** |

Frontend routes: 35 defined (1 login, 1 index redirect, 10 daily-paper paths,
18 master paths including the workspace, 5 admin paths).

---

## Implementation notes (Decision Register, 2026-12-15)

- A2: `GET /api/banks/active`, `GET /api/employees/active` and `GET /api/expense-types/active` are open to EMPLOYEE and ADMIN. All other routes on those controllers stay ADMIN.
- C6: role write routes (`POST/PATCH/DELETE /api/roles`) are removed. User create/update accept only ADMIN or EMPLOYEE; the migration moves users on other roles to EMPLOYEE and deletes unreferenced other roles.
- C9b: `GET /api` is removed.
- E1: client adjustment routes are added (section 8.4).
- G4: `GET /api/products` accepts `page`, `pageSize` (default 50, max 200) and `search`, and returns `{ items, total, page, pageSize }`. `search` matches name, code, HSN code, brand, product group, product type and packaging type names.
- G3/B8: Client Trays send only edited cells; a blank edited numeric cell is sent as 0. Cash Settlement DTOs also turn blank/null into 0.
