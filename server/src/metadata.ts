/* eslint-disable */
export default async () => {
  const t = {
    ['./modules/transactions/orders/dto/save-morning-entries.dto.js']:
      await import('./modules/transactions/orders/dto/save-morning-entries.dto.js'),
    ['./modules/transactions/orders/dto/save-night-entries.dto.js']:
      await import('./modules/transactions/orders/dto/save-night-entries.dto.js'),
    ['./modules/transactions/client-trays/dto/save-trays-entries.dto.js']:
      await import('./modules/transactions/client-trays/dto/save-trays-entries.dto.js'),
    ['./modules/transactions/dairy-trays/dto/save-dairy-tray-entry.dto.js']:
      await import('./modules/transactions/dairy-trays/dto/save-dairy-tray-entry.dto.js'),
    ['./modules/transactions/collections/dto/save-admin-collection.dto.js']:
      await import('./modules/transactions/collections/dto/save-admin-collection.dto.js'),
    ['./modules/transactions/collections/dto/save-night-collection.dto.js']:
      await import('./modules/transactions/collections/dto/save-night-collection.dto.js'),
    ['./modules/transactions/collections/dto/save-morning-collection.dto.js']:
      await import('./modules/transactions/collections/dto/save-morning-collection.dto.js'),
    ['./modules/transactions/vehicle-allocation/dto/save-vehicle-allocation.dto.js']:
      await import('./modules/transactions/vehicle-allocation/dto/save-vehicle-allocation.dto.js'),
    ['./modules/transactions/purchase/dto/purchase.dto.js']:
      await import('./modules/transactions/purchase/dto/purchase.dto.js'),
    ['./modules/transactions/cash-settlement/dto/save-route-expense.dto.js']:
      await import('./modules/transactions/cash-settlement/dto/save-route-expense.dto.js'),
    ['./modules/transactions/cash-settlement/dto/save-route-denominations.dto.js']:
      await import('./modules/transactions/cash-settlement/dto/save-route-denominations.dto.js'),
    ['./modules/transactions/cash-settlement/dto/save-direct-collections.dto.js']:
      await import('./modules/transactions/cash-settlement/dto/save-direct-collections.dto.js'),
    ['./modules/transactions/cash-settlement/dto/save-bank-deposit.dto.js']:
      await import('./modules/transactions/cash-settlement/dto/save-bank-deposit.dto.js'),
  };
  return {
    '@nestjs/swagger': {
      models: [
        [
          import('./modules/transactions/orders/dto/save-morning-entries.dto.js'),
          {
            SaveMorningEntriesDto: {
              clientId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              productId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              deliveredQty: {
                required: false,
                type: () => Number,
                nullable: true,
                minimum: 0,
              },
            },
            SaveMorningEntriesRequestDto: {
              entries: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/orders/dto/save-morning-entries.dto.js'
                  ].SaveMorningEntriesDto,
                ],
                minItems: 1,
                maxItems: 5000,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/orders/dto/save-night-entries.dto.js'),
          {
            SaveNightEntriesDto: {
              clientId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              productId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              orderedQty: {
                required: false,
                type: () => Number,
                nullable: true,
                minimum: 0,
              },
            },
            SaveNightEntriesRequestDto: {
              entries: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/orders/dto/save-night-entries.dto.js'
                  ].SaveNightEntriesDto,
                ],
                minItems: 1,
                maxItems: 5000,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/orders/dto/add-product.dto.js'),
          {
            AddProductDto: {
              productId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/orders/dto/reprice-orders.dto.js'),
          {
            RepriceOrdersDto: {
              reason: { required: true, type: () => String, maxLength: 1000 },
              dryRun: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/transactions/client-trays/dto/save-trays-entries.dto.js'),
          {
            SaveTrayReturnDto: {
              clientId: { required: true, type: () => Number, minimum: 1 },
              trayTypeId: { required: true, type: () => Number, minimum: 1 },
              category: { required: true, enum: ['MILK', 'NON_MILK'] },
              returned: { required: true, type: () => Number, minimum: 0 },
            },
            SaveTrayEntriesRequestDto: {
              entries: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/client-trays/dto/save-trays-entries.dto.js'
                  ].SaveTrayReturnDto,
                ],
                minItems: 1,
                maxItems: 5000,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/client-trays/dto/recalculate-client-trays.dto.js'),
          {
            RecalculateClientTraysRangeDto: {
              fromDate: {
                required: true,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
              toDate: {
                required: true,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
            },
          },
        ],
        [
          import('./modules/transactions/dairy-trays/dto/save-dairy-tray-entry.dto.js'),
          {
            SaveDairyTrayEntryDto: {
              vehicleId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              trayTypeId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              deliverySession: { required: true, enum: ['NIGHT', 'MORNING'] },
              returned: { required: true, type: () => Number, minimum: 0 },
            },
          },
        ],
        [
          import('./modules/transactions/dairy-trays/dto/save-dairy-tray-entries.dto.js'),
          {
            SaveDairyTrayEntriesDto: {
              entries: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/dairy-trays/dto/save-dairy-tray-entry.dto.js'
                  ].SaveDairyTrayEntryDto,
                ],
                minItems: 1,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/dairy-trays/dto/recalculate-dairy-trays.dto.js'),
          {
            RecalculateDairyTraysRangeDto: {
              fromDate: {
                required: true,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
              toDate: {
                required: true,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
            },
          },
        ],
        [
          import('./modules/transactions/distributor-transfer/dto/generate-transfer.dto.js'),
          {
            GenerateTransferDto: {
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/collections/dto/save-admin-collection.dto.js'),
          {
            AdminCollectionEntryDto: {
              clientId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              onlineCollection: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              bankDeposit: {
                required: false,
                type: () => Number,
                nullable: true,
              },
            },
            SaveAdminCollectionsDto: {
              entries: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/collections/dto/save-admin-collection.dto.js'
                  ].AdminCollectionEntryDto,
                ],
                maxItems: 1000,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/collections/dto/save-night-collection.dto.js'),
          {
            NightCollectionEntryDto: {
              clientId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              officeCashCollection: {
                required: false,
                type: () => Number,
                nullable: true,
              },
            },
            SaveNightCollectionsDto: {
              entries: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/collections/dto/save-night-collection.dto.js'
                  ].NightCollectionEntryDto,
                ],
                maxItems: 1000,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/collections/dto/save-morning-collection.dto.js'),
          {
            MorningCollectionEntryDto: {
              clientId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              cashCollection: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              chequeCollection: {
                required: false,
                type: () => Number,
                nullable: true,
              },
            },
            SaveMorningCollectionsDto: {
              entries: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/collections/dto/save-morning-collection.dto.js'
                  ].MorningCollectionEntryDto,
                ],
                maxItems: 1000,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/masters/administration/users/dto/create-user.dto.js'),
          {
            CreateUserDto: {
              role_id: { required: true, type: () => Number },
              username: {
                required: true,
                type: () => String,
                minLength: 3,
                maxLength: 50,
              },
              email: {
                required: true,
                type: () => String,
                maxLength: 100,
                format: 'email',
              },
              password: {
                required: true,
                type: () => String,
                minLength: 8,
                maxLength: 72,
              },
              first_name: {
                required: true,
                type: () => String,
                minLength: 2,
                maxLength: 50,
              },
              last_name: {
                required: true,
                type: () => String,
                minLength: 2,
                maxLength: 50,
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/administration/users/dto/update-user.dto.js'),
          { UpdateUserDto: {} },
        ],
        [
          import('./modules/transactions/auth/dto/login.dto.js'),
          {
            LoginDto: {
              username: { required: true, type: () => String },
              password: {
                required: true,
                type: () => String,
                minLength: 1,
                maxLength: 128,
              },
            },
          },
        ],
        [
          import('./modules/masters/administration/roles/dto/create-roles.dto.js'),
          {
            CreateRolesDto: {
              name: {
                required: true,
                type: () => String,
                minLength: 2,
                maxLength: 50,
              },
            },
          },
        ],
        [
          import('./modules/masters/administration/roles/dto/update-roles.dto.js'),
          { UpdateRolesDto: {} },
        ],
        [
          import('./modules/transactions/vehicle-allocation/dto/save-vehicle-allocation.dto.js'),
          {
            VehicleAllocationItemDto: {
              vehicleId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              distributorId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              category: { required: true, enum: ['MILK', 'NON_MILK'] },
              productId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              allocatedQty: { required: true, type: () => Number, minimum: 0 },
            },
            SaveVehicleAllocationDto: {
              allocations: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/vehicle-allocation/dto/save-vehicle-allocation.dto.js'
                  ].VehicleAllocationItemDto,
                ],
              },
              session: { required: true, enum: ['NIGHT', 'MORNING'] },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
              confirmDeletions: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/transactions/vehicle-allocation/dto/reconcile-vehicle-allocation.dto.js'),
          {
            ReconcileVehicleAllocationDto: {
              session: { required: true, enum: ['NIGHT', 'MORNING'] },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/purchase/dto/purchase.dto.js'),
          {
            PurchaseEntryDto: {
              vehicleId: { required: true, type: () => Number, minimum: 1 },
              deliverySession: { required: true, enum: ['NIGHT', 'MORNING'] },
              distributorId: { required: true, type: () => Number, minimum: 1 },
              category: { required: true, enum: ['MILK', 'NON_MILK'] },
              productId: { required: true, type: () => Number, minimum: 1 },
              purchasedQty: {
                required: false,
                type: () => Number,
                nullable: true,
                minimum: 0,
              },
              sourceAllocationId: {
                required: false,
                type: () => Number,
                minimum: 1,
              },
              sourceAllocatedQty: {
                required: false,
                type: () => Number,
                minimum: 0,
              },
            },
            SavePurchaseDto: {
              entries: {
                required: true,
                type: () => [
                  t['./modules/transactions/purchase/dto/purchase.dto.js']
                    .PurchaseEntryDto,
                ],
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
              deletedEntryIds: {
                required: false,
                type: () => [Number],
                minimum: 1,
                uniqueItems: true,
              },
              purgeAll: { required: false, type: () => Boolean },
              purgeScope: { required: false, enum: ['PAPER'] },
              reevaluateTrays: { required: false, type: () => Boolean },
              shortfallComment: {
                required: false,
                type: () => String,
                maxLength: 1000,
              },
              reason: { required: false, type: () => String, maxLength: 1000 },
            },
          },
        ],
        [
          import('./modules/transactions/cash-settlement/dto/save-route-expense.dto.js'),
          {
            RouteExpenseDto: {
              id: { required: false, type: () => Number, minimum: 1 },
              sheetId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              expenseTypeId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              amount: { required: true, type: () => Number },
            },
            SaveRouteExpensesDto: {
              expenses: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/cash-settlement/dto/save-route-expense.dto.js'
                  ].RouteExpenseDto,
                ],
              },
              deletedExpenseIds: {
                required: false,
                type: () => [Number],
                minimum: 1,
                uniqueItems: true,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/cash-settlement/dto/save-route-denominations.dto.js'),
          {
            SaveRouteDenominationsDto: {
              denominations: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/cash-settlement/dto/save-route-denominations.dto.js'
                  ].RouteDenominationDto,
                ],
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
            RouteDenominationDto: {
              sheetId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              note2000: { required: true, type: () => Number, minimum: 0 },
              note500: { required: true, type: () => Number, minimum: 0 },
              note200: { required: true, type: () => Number, minimum: 0 },
              note100: { required: true, type: () => Number, minimum: 0 },
              note50: { required: true, type: () => Number, minimum: 0 },
              note20: { required: true, type: () => Number, minimum: 0 },
              note10: { required: true, type: () => Number, minimum: 0 },
              coins: { required: true, type: () => Number, minimum: 0 },
            },
          },
        ],
        [
          import('./modules/transactions/cash-settlement/dto/save-direct-collections.dto.js'),
          {
            DirectCollectionDto: {
              employeeId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              note2000: { required: true, type: () => Number, minimum: 0 },
              note500: { required: true, type: () => Number, minimum: 0 },
              note200: { required: true, type: () => Number, minimum: 0 },
              note100: { required: true, type: () => Number, minimum: 0 },
              note50: { required: true, type: () => Number, minimum: 0 },
              note20: { required: true, type: () => Number, minimum: 0 },
              note10: { required: true, type: () => Number, minimum: 0 },
              coins: { required: true, type: () => Number, minimum: 0 },
            },
            SaveDirectCollectionsDto: {
              directCollections: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/cash-settlement/dto/save-direct-collections.dto.js'
                  ].DirectCollectionDto,
                ],
              },
              deletedEmployeeIds: {
                required: false,
                type: () => [Number],
                minimum: 1,
                uniqueItems: true,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/cash-settlement/dto/save-bank-deposit.dto.js'),
          {
            BankDepositDto: {
              id: { required: false, type: () => Number, minimum: 1 },
              bankId: {
                required: true,
                type: () => Number,
                minimum: 1,
                maximum: 2147483647,
              },
              note2000: { required: true, type: () => Number, minimum: 0 },
              note500: { required: true, type: () => Number, minimum: 0 },
              note200: { required: true, type: () => Number, minimum: 0 },
              note100: { required: true, type: () => Number, minimum: 0 },
              note50: { required: true, type: () => Number, minimum: 0 },
              note20: { required: true, type: () => Number, minimum: 0 },
              note10: { required: true, type: () => Number, minimum: 0 },
              coins: { required: true, type: () => Number, minimum: 0 },
            },
            SaveBankDepositsDto: {
              bankDeposits: {
                required: true,
                type: () => [
                  t[
                    './modules/transactions/cash-settlement/dto/save-bank-deposit.dto.js'
                  ].BankDepositDto,
                ],
              },
              deletedDepositIds: {
                required: false,
                type: () => [Number],
                minimum: 1,
                uniqueItems: true,
              },
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/transactions/cash-settlement/dto/cash-settlement-response.dto.js'),
          {
            CashSettlementResponseDto: {
              routeSettlements: { required: true, type: () => [Object] },
              routeExpenses: { required: true, type: () => [Object] },
              routeDenominations: { required: true, type: () => [Object] },
              directCollections: { required: true, type: () => [Object] },
              bankDeposits: { required: true, type: () => [Object] },
              summary: { required: true, type: () => Object },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/generate-paper.dto.js'),
          {
            GeneratePaperDto: {
              date: {
                required: false,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
              reason: { required: false, type: () => String, maxLength: 1000 },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/paper-list-query.dto.js'),
          {
            PaperListQueryDto: {
              page: { required: false, type: () => String },
              pageSize: { required: false, type: () => String },
              status: { required: false, type: () => String },
              dateFrom: { required: false, type: () => String },
              dateTo: { required: false, type: () => String },
              order: { required: false, type: () => String },
              include: { required: false, type: () => String },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/paper-audit-query.dto.js'),
          {
            PaperAuditQueryDto: {
              action: { required: false, type: () => String },
              userId: { required: false, type: () => String },
              limit: { required: false, type: () => String },
              beforeId: { required: false, type: () => String },
              dateFrom: { required: false, type: () => String },
              dateTo: { required: false, type: () => String },
            },
            GlobalAuditQueryDto: {
              paperId: { required: false, type: () => String },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/propagation-problems-query.dto.js'),
          {
            PropagationProblemsQueryDto: {
              limit: { required: false, type: () => String },
              afterId: { required: false, type: () => String },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/paper-stuck-query.dto.js'),
          {
            PaperStuckQueryDto: {
              days: { required: false, type: () => String },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/set-sheets-no-operation.dto.js'),
          {
            SetSheetsNoOperationDto: {
              sheetIds: {
                required: true,
                type: () => [Number],
                minimum: 1,
                maximum: 2147483647,
                uniqueItems: true,
                minItems: 1,
                maxItems: 200,
              },
              noOperation: { required: true, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/reopen-paper.dto.js'),
          {
            ReopenPaperDto: {
              reason: { required: true, type: () => String, maxLength: 1000 },
              expectedStatus: {
                required: false,
                enum: [
                  'NIGHT_SUBMITTED',
                  'MORNING_SUBMITTED',
                  'FINALIZED',
                  'REOPENED',
                  'DRAFT',
                ],
              },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/paper-reason.dto.js'),
          {
            PaperReasonDto: {
              reason: { required: true, type: () => String, maxLength: 1000 },
            },
          },
        ],
        [
          import('./modules/transactions/paper/dto/expected-status.dto.js'),
          {
            ExpectedStatusDto: {
              expectedStatus: {
                required: false,
                enum: [
                  'NIGHT_SUBMITTED',
                  'MORNING_SUBMITTED',
                  'FINALIZED',
                  'REOPENED',
                  'DRAFT',
                ],
              },
            },
          },
        ],
        [
          import('./modules/transactions/purchase/dto/recalculate-purchase-rates.dto.js'),
          {
            RecalculatePurchaseRatesDto: {
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
              reason: { required: true, type: () => String, maxLength: 1000 },
              dryRun: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/transactions/purchase/dto/sign-off-zero-allocation.dto.js'),
          {
            SignOffZeroAllocationDto: {
              expectedUpdatedAt: {
                required: true,
                type: () => String,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/masters/finance/banks/dto/create-bank.dto.js'),
          {
            CreateBankDto: {
              name: { required: true, type: () => String },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/finance/banks/dto/update-bank.dto.js'),
          { UpdateBankDto: {} },
        ],
        [
          import('./modules/masters/finance/expense-types/dto/create-expense-type.dto.js'),
          {
            CreateExpenseTypeDto: {
              name: { required: true, type: () => String },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/finance/expense-types/dto/update-expense-type.dto.js'),
          { UpdateExpenseTypeDto: {} },
        ],
        [
          import('./modules/masters/products/brands/dto/create-brand.dto.js'),
          {
            CreateBrandDto: {
              name: { required: true, type: () => String },
              dairy_id: { required: true, type: () => Number },
              is_active: { required: false, type: () => Boolean },
              gatepass_date_policy: {
                required: false,
                enum: ['PREVIOUS_DAY', 'SAME_DAY'],
              },
            },
          },
        ],
        [
          import('./modules/masters/products/brands/dto/update-brand.dto.js'),
          { UpdateBrandDto: {} },
        ],
        [
          import('./modules/masters/products/dairies/dto/create-dairy.dto.js'),
          {
            CreateDairyDto: {
              name: { required: true, type: () => String },
              city: {
                required: false,
                type: () => String,
                nullable: true,
                maxLength: 100,
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/products/dairies/dto/update-dairy.dto.js'),
          { UpdateDairyDto: {} },
        ],
        [
          import('./modules/masters/products/product-types/dto/create-product-type.dto.js'),
          {
            CreateProductTypeDto: {
              brand_id: { required: true, type: () => Number },
              name: { required: true, type: () => String },
            },
          },
        ],
        [
          import('./modules/masters/products/product-types/dto/update-product-type.dto.js'),
          { UpdateProductTypeDto: {} },
        ],
        [
          import('./modules/masters/products/tray-types/dto/create-tray-type.dto.js'),
          {
            CreateTrayTypeDto: {
              brand_id: { required: true, type: () => Number },
              color: { required: true, type: () => String },
              description: {
                required: false,
                type: () => String,
                nullable: true,
                maxLength: 255,
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/products/tray-types/dto/update-tray-type.dto.js'),
          { UpdateTrayTypeDto: {} },
        ],
        [
          import('./modules/masters/products/product-groups/dto/create-product-group.dto.js'),
          {
            CreateProductGroupDto: {
              name: { required: true, type: () => String },
              category: { required: true, enum: ['MILK', 'NON_MILK'] },
            },
          },
        ],
        [
          import('./modules/masters/products/product-groups/dto/update-product-group.dto.js'),
          { UpdateProductGroupDto: {} },
        ],
        [
          import('./modules/masters/products/packaging-types/dto/create-packaging-type.dto.js'),
          {
            CreatePackagingTypeDto: {
              name: { required: true, type: () => String },
            },
          },
        ],
        [
          import('./modules/masters/products/packaging-types/dto/update-packaging-type.dto.js'),
          { UpdatePackagingTypeDto: {} },
        ],
        [
          import('./modules/masters/products/order-unit-types/dto/create-order-unit-type.dto.js'),
          {
            CreateOrderUnitTypeDto: {
              name: { required: true, type: () => String },
            },
          },
        ],
        [
          import('./modules/masters/products/order-unit-types/dto/update-order-unit-type.dto.js'),
          { UpdateOrderUnitTypeDto: {} },
        ],
        [
          import('./modules/masters/products/product-order-unit/dto/create-product-order-unit.dto.js'),
          {
            CreateProductOrderUnitDto: {
              order_unit_type_id: {
                required: true,
                type: () => Number,
                minimum: 1,
              },
              units_per_order_unit: {
                required: true,
                type: () => Number,
                minimum: 1,
              },
              pricing_quantity: { required: true, type: () => Number },
              pricing_unit: { required: true, enum: ['L', 'KG'] },
            },
          },
        ],
        [
          import('./modules/masters/products/product-order-unit/dto/update-product-order-unit.dto.js'),
          { UpdateProductOrderUnitDto: {} },
        ],
        [
          import('./modules/masters/products/products/dto/create-product.dto.js'),
          {
            CreateProductDto: {
              brand_id: { required: true, type: () => Number },
              product_group_id: { required: true, type: () => Number },
              product_type_id: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              packaging_type_id: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              packaging_size: { required: true, type: () => Number },
              packaging_unit: {
                required: true,
                type: () => String,
                maxLength: 20,
              },
              product_order_unit_id: {
                required: true,
                type: () => Number,
                minimum: 1,
              },
              gst_percentage: { required: false, type: () => Number },
              is_active: { required: false, type: () => Boolean },
              show_by_default: { required: false, type: () => Boolean },
              display_order: {
                required: false,
                type: () => Number,
                nullable: true,
              },
            },
          },
        ],
        [
          import('./modules/masters/products/products/dto/update-product.dto.js'),
          { UpdateProductDto: {} },
        ],
        [
          import('./modules/masters/products/products/dto/product-configuration-query.dto.js'),
          {
            ProductConfigurationQueryDto: {
              asOf: { required: false, type: () => String },
              clientId: { required: false, type: () => Number, minimum: 1 },
            },
          },
        ],
        [
          import('./modules/masters/distribution/distributors/dto/create-distributor.dto.js'),
          {
            CreateDistributorDto: {
              name: { required: true, type: () => String },
              contact: { required: false, type: () => String, maxLength: 20 },
              email: {
                required: false,
                type: () => String,
                maxLength: 100,
                format: 'email',
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/distribution/distributors/dto/update-distributor.dto.js'),
          { UpdateDistributorDto: {} },
        ],
        [
          import('./modules/masters/fleet/employees/dto/create-employee.dto.js'),
          {
            CreateEmployeeDto: {
              name: { required: true, type: () => String },
              contact: { required: false, type: () => String, maxLength: 20 },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/fleet/employees/dto/update-employee.dto.js'),
          { UpdateEmployeeDto: {} },
        ],
        [
          import('./modules/masters/fleet/vehicles/dto/create-vehicle.dto.js'),
          {
            CreateVehicleDto: {
              vehicle_number: { required: true, type: () => String },
              vehicle_name: {
                required: false,
                type: () => String,
                nullable: true,
                maxLength: 100,
              },
              capacity: {
                required: false,
                type: () => Number,
                nullable: true,
                minimum: 0,
                maximum: 2147483647,
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/fleet/vehicles/dto/update-vehicle.dto.js'),
          { UpdateVehicleDto: {} },
        ],
        [
          import('./modules/masters/fleet/drivers/dto/create-driver.dto.js'),
          {
            CreateDriverDto: {
              name: { required: true, type: () => String },
              contact: {
                required: false,
                type: () => String,
                nullable: true,
                maxLength: 20,
              },
              vehicle_id: {
                required: false,
                type: () => Number,
                nullable: true,
                minimum: 1,
                maximum: 2147483647,
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/fleet/drivers/dto/update-driver.dto.js'),
          { UpdateDriverDto: {} },
        ],
        [
          import('./modules/masters/clients/groups/dto/create-group.dto.js'),
          {
            CreateGroupDto: {
              name: { required: true, type: () => String },
              vehicle_id: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              delivery_session: { required: false, enum: ['NIGHT', 'MORNING'] },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/clients/groups/dto/update-group.dto.js'),
          { UpdateGroupDto: {} },
        ],
        [
          import('./modules/masters/clients/clients/dto/create-client.dto.js'),
          {
            CreateClientDto: {
              name: { required: true, type: () => String },
              contact: {
                required: false,
                type: () => String,
                nullable: true,
                maxLength: 30,
              },
              shop_name: {
                required: false,
                type: () => String,
                nullable: true,
                maxLength: 100,
              },
              delivery_group_id: { required: true, type: () => Number },
              owner_distributor_id: { required: true, type: () => Number },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/clients/clients/dto/update-client.dto.js'),
          { UpdateClientDto: {} },
        ],
        [
          import('./modules/masters/clients/client-categories/dto/create-client-category.dto.js'),
          {
            CreateClientCategoryDto: {
              client_id: { required: true, type: () => Number },
              category: { required: true, enum: ['MILK', 'NON_MILK'] },
              supplier_distributor_id: { required: true, type: () => Number },
            },
          },
        ],
        [
          import('./modules/masters/clients/client-categories/dto/update-client-category.dto.js'),
          {
            UpdateClientCategoryDto: {
              supplier_distributor_id: { required: true, type: () => Number },
            },
          },
        ],
        [
          import('./modules/masters/products/product-links/dto/create-product-links.dto.js'),
          {
            CreateProductLinksDto: {
              distributor_id: { required: true, type: () => Number },
              product_id: { required: true, type: () => Number },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/products/product-links/dto/update-product-links.dto.js'),
          {
            UpdateProductLinksDto: {
              is_active: { required: true, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/clients/client-product-rates/dto/create-client-product-rate.dto.js'),
          {
            CreateClientProductRateDto: {
              client_id: { required: true, type: () => Number },
              product_link_id: { required: true, type: () => Number },
              selling_rate: { required: true, type: () => Number },
              effective_from: { required: false, type: () => String },
              effective_to: {
                required: false,
                type: () => String,
                nullable: true,
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/clients/client-product-rates/dto/update-client-product-rate.dto.js'),
          { UpdateClientProductRateDto: {} },
        ],
        [
          import('./modules/masters/products/distributor-product-rates/dto/create-distributor-product-rates.dto.js'),
          {
            CreateDistributorProductRatesDto: {
              product_link_id: { required: true, type: () => Number },
              purchase_rate: { required: true, type: () => Number },
              selling_rate: { required: true, type: () => Number },
              effective_from: { required: false, type: () => String },
              effective_to: {
                required: false,
                type: () => String,
                nullable: true,
              },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/products/distributor-product-rates/dto/update-distributor-product-rates.dto.js'),
          { UpdateDistributorProductRatesDto: {} },
        ],
        [
          import('./modules/masters/products/tray-rules/dto/create-tray-rule.dto.js'),
          {
            CreateTrayRuleDto: {
              product_group_id: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              brand_id: { required: false, type: () => Number, nullable: true },
              product_type_id: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              packaging_type_id: {
                required: false,
                type: () => Number,
                nullable: true,
              },
              tray_type_id: { required: true, type: () => Number },
              applies_to_packaging: { required: false, type: () => Boolean },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/products/tray-rules/dto/update-tray-rule.dto.js'),
          { UpdateTrayRuleDto: {} },
        ],
        [
          import('./modules/masters/distribution/procurement-rules/dto/create-procurement-rules.dto.js'),
          {
            CreateProcurementRuleDto: {
              distributor_id: { required: true, type: () => Number },
              brand_id: { required: true, type: () => Number },
              product_group_id: { required: true, type: () => Number },
              category: { required: true, enum: ['MILK', 'NON_MILK'] },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/distribution/procurement-rules/dto/update-procurement-rules.dto.js'),
          { UpdateProcurementRuleDto: {} },
        ],
        [
          import('./modules/masters/distribution/transfer-rules/dto/create-transfer-rule.dto.js'),
          {
            CreateTransferRuleDto: {
              supplier_distributor_id: { required: true, type: () => Number },
              owner_distributor_id: { required: true, type: () => Number },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/distribution/transfer-rules/dto/update-transfer-rule.dto.js'),
          { UpdateTransferRuleDto: {} },
        ],
        [
          import('./modules/masters/distribution/distributor-product-priorities/dto/create-distributor-product-priority.dto.js'),
          {
            CreateDistributorProductPriorityDto: {
              group_id: { required: true, type: () => Number },
              product_id: { required: true, type: () => Number },
              distributor_id: { required: true, type: () => Number },
              priority: { required: true, type: () => Number, minimum: 1 },
              is_active: { required: false, type: () => Boolean },
            },
          },
        ],
        [
          import('./modules/masters/distribution/distributor-product-priorities/dto/update-distributor-product-priority.dto.js'),
          { UpdateDistributorProductPriorityDto: {} },
        ],
        [
          import('./modules/reports/client-statement/dto/client-statment-query.dto.js'),
          {
            ClientStatementQueryDto: {
              from: {
                required: true,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
              to: {
                required: true,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
              category: { required: true, enum: ['MILK', 'NON_MILK'] },
            },
          },
        ],
        [
          import('./modules/reports/day-report/dto/day-report-query.dto.js'),
          {
            DayReportQueryDto: {
              date: {
                required: true,
                type: () => String,
                pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              },
            },
          },
        ],
        [
          import('./modules/reports/common/dto/date-range.dto.js'),
          {
            DateRangeDto: {
              from: { required: true, type: () => String },
              to: { required: true, type: () => String },
            },
          },
        ],
      ],
      controllers: [
        [
          import('./app.controller.js'),
          { AppController: { getHello: { type: String } } },
        ],
        [
          import('./health/health.controller.js'),
          { HealthController: { check: {}, ready: {} } },
        ],
        [
          import('./modules/transactions/orders/orders.controller.js'),
          {
            OrdersController: {
              getSheet: {},
              getAvailableProducts: { type: [Object] },
              getSheetItems: { type: [Object] },
              saveNightEntries: {},
              saveMorningEntries: {},
              addProduct: {},
              repricePaper: {},
              removeProduct: {},
            },
          },
        ],
        [
          import('./modules/transactions/client-trays/client-trays.controller.js'),
          {
            ClientTraysController: {
              getTraySheet: {},
              saveTrayEntries: {},
              reconcileInactiveTrayTypes: {},
              recalculateRange: {},
            },
          },
        ],
        [
          import('./modules/transactions/dairy-trays/dairy-trays.controller.js'),
          {
            DairyTraysController: {
              recalculateRange: {},
              getDairyTrayGrid: {},
              saveDairyTrayEntries: {},
              reconcileInactive: {},
            },
          },
        ],
        [
          import('./modules/transactions/distributor-transfer/distributor-transfer.controller.js'),
          {
            DistributorTransferController: {
              getTransferSummary: {},
              generateTransfer: {},
            },
          },
        ],
        [
          import('./modules/transactions/collections/collections.controller.js'),
          {
            CollectionsController: {
              getCollectionGrid: {},
              saveMilkNightCollections: {},
              saveNonMilkNightCollections: {},
              saveMilkMorningCollections: {},
              saveNonMilkMorningCollections: {},
              saveMilkAdminCollections: {},
              saveNonMilkAdminCollections: {},
            },
          },
        ],
        [
          import('./modules/transactions/auth/auth.controller.js'),
          {
            AuthController: {
              login: {},
              refresh: {},
              logout: {},
              logoutAll: {},
              getMe: {},
            },
          },
        ],
        [
          import('./modules/masters/administration/roles/roles.controller.js'),
          {
            RolesController: {
              findAll: { type: Object },
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/administration/users/users.controller.js'),
          {
            UsersController: {
              findAll: { type: Object },
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/transactions/vehicle-allocation/vehicle-allocation.controller.js'),
          {
            VehicleAllocationController: {
              getVehicleAllocations: {},
              saveVehicleAllocations: {},
              reconcileVehicleAllocations: {},
            },
          },
        ],
        [
          import('./modules/transactions/paper/paper.controller.js'),
          {
            PaperController: {
              generatePaper: {},
              getCurrentPapers: {},
              listPropagationProblems: {},
              exportPropagationProblems: { type: String },
              getStuckPapers: {},
              listVoidedPapers: {},
              getGlobalAuditLog: { type: [Object] },
              exportGlobalAuditLog: { type: String },
              getPaperByDate: {},
              getPapers: {},
              getPaperById: {},
              getPropagationStatus: {},
              getReadiness: { type: Object },
              getProgress: {},
              getAuditLog: { type: [Object] },
              exportAuditLog: { type: String },
              retryPropagation: {},
              dismissPropagation: {},
              retryPropagationRow: {},
              dismissPropagationRow: {},
              setSheetsNoOperation: {},
              syncSheets: {},
              submitNightEntry: {},
              submitMorningEntry: {},
              finalizePaper: {},
              reopenPaper: {},
              revertMorning: {},
              voidPaper: {},
            },
          },
        ],
        [
          import('./modules/transactions/purchase/purchase.controller.js'),
          {
            PurchaseController: {
              getPurchases: {},
              savePurchases: {},
              recalculateRates: { type: Object },
              signOffZeroAllocation: {},
            },
          },
        ],
        [
          import('./modules/transactions/cash-settlement/cash-settlement.controller.js'),
          {
            CashSettlementController: {
              getCashSettlement: {},
              saveRouteExpenses: {},
              saveRouteDenominations: {},
              saveDirectCollections: {},
              saveBankDeposits: {},
            },
          },
        ],
        [
          import('./modules/masters/finance/banks/banks.controller.js'),
          {
            BanksController: {
              findAll: {},
              findActive: {},
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/finance/expense-types/expense-types.controller.js'),
          {
            ExpenseTypesController: {
              findAll: {},
              findActive: {},
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/brands/brands.controller.js'),
          {
            BrandsController: {
              findAll: { type: [Object] },
              findActive: { type: [Object] },
              findById: { type: Object },
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/dairies/dairies.controller.js'),
          {
            DairiesController: {
              findAll: {},
              findActive: {},
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/product-types/product-types.controller.js'),
          {
            ProductTypesController: {
              findAll: { type: [Object] },
              findById: { type: Object },
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/tray-types/tray-types.controller.js'),
          {
            TrayTypesController: {
              findAll: { type: [Object] },
              findActive: { type: [Object] },
              findById: { type: Object },
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/product-groups/product-group.controller.js'),
          {
            ProductGroupController: {
              findAll: {},
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/packaging-types/packaging-types.controller.js'),
          {
            PackagingTypesController: {
              findAll: {},
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/order-unit-types/order-unit-types.controller.js'),
          {
            OrderUnitTypesController: {
              findAll: {},
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/product-order-unit/product-order-units.controller.js'),
          {
            ProductOrderUnitsController: {
              findAll: { type: [Object] },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/products/products.controller.js'),
          {
            ProductsController: {
              findAll: { type: [Object] },
              findActive: { type: [Object] },
              findConfiguration: {},
              findById: { type: Object },
              create: { type: Object },
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/distribution/distributors/distributor.controller.js'),
          {
            DistributorController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/fleet/employees/employees.controller.js'),
          {
            EmployeesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/fleet/vehicles/vehicles.controller.js'),
          {
            VehiclesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: {},
              create: {},
              update: {},
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/fleet/drivers/drivers.controller.js'),
          {
            DriversController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/clients/groups/groups.controller.js'),
          {
            GroupsController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/clients/clients/clients.controller.js'),
          {
            ClientsController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/clients/client-categories/client-categories.controller.js'),
          {
            ClientCategoriesController: {
              findAll: { type: Object },
              findByClient: { type: [Object] },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/product-links/product-links.controller.js'),
          {
            ProductLinksController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/clients/client-product-rates/client-product-rates.controller.js'),
          {
            ClientProductRatesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/distributor-product-rates/distributor-product-rates.controller.js'),
          {
            DistributorProductRatesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/products/tray-rules/tray-rules.controller.js'),
          {
            TrayRulesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/distribution/procurement-rules/procurement-rules.controller.js'),
          {
            ProcurementRulesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/distribution/transfer-rules/transfer-rules.controller.js'),
          {
            TransferRulesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
            },
          },
        ],
        [
          import('./modules/masters/distribution/distributor-product-priorities/distributor-product-priorities.controller.js'),
          {
            DistributorProductPrioritiesController: {
              findAll: { type: Object },
              findActive: { type: Object },
              findById: { type: Object },
              create: { type: Object },
              update: { type: Object },
              delete: {},
              findByGroupAndProduct: { type: Object },
            },
          },
        ],
        [
          import('./modules/reports/client-statement/client-statement.controller.js'),
          {
            ClientStatementController: { generateStatement: { type: Object } },
          },
        ],
        [
          import('./modules/reports/day-report/day-report.controller.js'),
          { DayReportController: { generateDayReport: {} } },
        ],
      ],
    },
  };
};
