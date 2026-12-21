import { describe, expect, it } from 'vitest';
import { THROTTLE, throttleOptions } from './throttle.constants.js';
import { AuthController } from '../../modules/transactions/auth/auth.controller.js';
import { OrdersController } from '../../modules/transactions/orders/orders.controller.js';
import { PaperController } from '../../modules/transactions/paper/paper.controller.js';
import { PurchaseController } from '../../modules/transactions/purchase/purchase.controller.js';
import { CashSettlementController } from '../../modules/transactions/cash-settlement/cash-settlement.controller.js';
import { CollectionsController } from '../../modules/transactions/collections/collections.controller.js';
import { ClientTraysController } from '../../modules/transactions/client-trays/client-trays.controller.js';
import { DairyTraysController } from '../../modules/transactions/dairy-trays/dairy-trays.controller.js';
import { VehicleAllocationController } from '../../modules/transactions/vehicle-allocation/vehicle-allocation.controller.js';
import { DistributorTransferController } from '../../modules/transactions/distributor-transfer/distributor-transfer.controller.js';

type Tier = keyof typeof THROTTLE;

const ROUTES: [name: string, ctor: object, methods: Record<string, Tier>][] = [
  [
    'AuthController',
    AuthController.prototype,
    {
      login: 'AUTH_LOGIN',
      refresh: 'AUTH_REFRESH',
      logout: 'SAVE',
      logoutAll: 'SAVE',
    },
  ],
  [
    'OrdersController',
    OrdersController.prototype,
    {
      saveNightEntries: 'SAVE',
      saveMorningEntries: 'SAVE',
      addProduct: 'SAVE',
      repricePaper: 'ADMIN_HEAVY',
      removeProduct: 'SAVE',
    },
  ],
  [
    'PurchaseController',
    PurchaseController.prototype,
    {
      savePurchases: 'SAVE',
      recalculateRates: 'ADMIN_HEAVY',
      signOffZeroAllocation: 'SAVE',
    },
  ],
  [
    'CashSettlementController',
    CashSettlementController.prototype,
    {
      saveRouteExpenses: 'SAVE',
      saveRouteDenominations: 'SAVE',
      saveDirectCollections: 'SAVE',
      saveBankDeposits: 'SAVE',
    },
  ],
  [
    'CollectionsController',
    CollectionsController.prototype,
    {
      saveMilkNightCollections: 'SAVE',
      saveNonMilkNightCollections: 'SAVE',
      saveMilkMorningCollections: 'SAVE',
      saveNonMilkMorningCollections: 'SAVE',
      saveMilkAdminCollections: 'SAVE',
      saveNonMilkAdminCollections: 'SAVE',
    },
  ],
  [
    'ClientTraysController',
    ClientTraysController.prototype,
    {
      saveTrayEntries: 'SAVE',
      reconcileInactiveTrayTypes: 'ADMIN_HEAVY',
      recalculateRange: 'ADMIN_HEAVY',
    },
  ],
  [
    'DairyTraysController',
    DairyTraysController.prototype,
    {
      recalculateRange: 'ADMIN_HEAVY',
      saveDairyTrayEntries: 'SAVE',
      reconcileInactive: 'ADMIN_HEAVY',
    },
  ],
  [
    'VehicleAllocationController',
    VehicleAllocationController.prototype,
    {
      saveVehicleAllocations: 'SAVE',
      reconcileVehicleAllocations: 'SAVE',
    },
  ],
  [
    'DistributorTransferController',
    DistributorTransferController.prototype,
    { generateTransfer: 'SAVE' },
  ],
  [
    'PaperController',
    PaperController.prototype,
    {
      generatePaper: 'PAPER_ACTION',
      exportPropagationProblems: 'PAPER_ACTION',
      exportGlobalAuditLog: 'PAPER_ACTION',
      // PA-19: BASE had the literal 30/60000 here = PAPER_FINALIZE.
      getReadiness: 'PAPER_FINALIZE',
      exportAuditLog: 'PAPER_ACTION',
      retryPropagation: 'PAPER_ACTION',
      dismissPropagation: 'PAPER_ACTION',
      retryPropagationRow: 'PAPER_ACTION',
      dismissPropagationRow: 'PAPER_ACTION',
      setSheetsNoOperation: 'PAPER_STRUCTURE',
      syncSheets: 'PAPER_STRUCTURE',
      submitNightEntry: 'PAPER_ACTION',
      submitMorningEntry: 'PAPER_ACTION',
      finalizePaper: 'PAPER_ACTION',
      reopenPaper: 'PAPER_ACTION',
      revertMorning: 'PAPER_ACTION',
      voidPaper: 'PAPER_ACTION',
    },
  ],
];

describe('G-12 throttle tiers', () => {
  it('G-12 constants define the approved tiers', () => {
    expect(THROTTLE.SAVE).toEqual({ limit: 60, ttl: 60000 });
    expect(THROTTLE.AUTH_LOGIN).toEqual({ limit: 20, ttl: 60000 });
    expect(THROTTLE.AUTH_REFRESH).toEqual({ limit: 60, ttl: 60000 });
    expect(THROTTLE.PAPER_ACTION).toEqual({ limit: 10, ttl: 60000 });
    expect(THROTTLE.PAPER_STRUCTURE).toEqual({ limit: 20, ttl: 60000 });
    expect(THROTTLE.PAPER_FINALIZE).toEqual({ limit: 30, ttl: 60000 });
    expect(THROTTLE.ADMIN_HEAVY).toEqual({ limit: 5, ttl: 60000 });
    expect(throttleOptions(THROTTLE.SAVE)).toEqual({
      default: { limit: 60, ttl: 60000 },
    });
  });

  it('G-12 every named route carries the metadata of its approved tier', () => {
    for (const [name, proto, methods] of ROUTES) {
      for (const [method, tier] of Object.entries(methods)) {
        const fn = (proto as Record<string, unknown>)[method] as object;
        expect(fn, `${name}.${method} exists`).toBeDefined();
        expect(
          Reflect.getMetadata('THROTTLER:LIMITdefault', fn),
          `${name}.${method} limit`,
        ).toBe(THROTTLE[tier].limit);
        expect(
          Reflect.getMetadata('THROTTLER:TTLdefault', fn),
          `${name}.${method} ttl`,
        ).toBe(THROTTLE[tier].ttl);
      }
    }
  });

  it('C4 PA-19 readiness keeps the BASE throttle (30 per 60 s)', () => {
    const fn = PaperController.prototype.getReadiness as unknown as object;
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', fn)).toBe(30);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', fn)).toBe(60000);
  });
});
