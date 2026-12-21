import { ConflictException, BadRequestException } from '@nestjs/common';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { optimisticConcurrency } from '../../../common/transactions/optimistic-concurrency.service.js';
import { THROTTLE } from '../../../common/http/throttle.constants.js';
import { PaperController } from '../paper/paper.controller.js';
import { GenerateTransferDto } from '../distributor-transfer/dto/generate-transfer.dto.js';
import { SaveMorningEntriesRequestDto } from '../orders/dto/save-morning-entries.dto.js';
import { SaveNightEntriesRequestDto } from '../orders/dto/save-night-entries.dto.js';
import { AddProductDto } from '../orders/dto/add-product.dto.js';
import { SaveMorningCollectionsDto } from '../collections/dto/save-morning-collection.dto.js';
import { SaveNightCollectionsDto } from '../collections/dto/save-night-collection.dto.js';
import { SaveAdminCollectionsDto } from '../collections/dto/save-admin-collection.dto.js';
import { SaveTrayEntriesRequestDto } from '../client-trays/dto/save-trays-entries.dto.js';
import { SaveDairyTrayEntriesDto } from '../dairy-trays/dto/save-dairy-tray-entries.dto.js';
import { SavePurchaseDto } from '../purchase/dto/purchase.dto.js';
import { SaveVehicleAllocationDto } from '../vehicle-allocation/dto/save-vehicle-allocation.dto.js';
import { SaveRouteExpensesDto } from '../cash-settlement/dto/save-route-expense.dto.js';
import { SaveRouteDenominationsDto } from '../cash-settlement/dto/save-route-denominations.dto.js';
import { SaveDirectCollectionsDto } from '../cash-settlement/dto/save-direct-collections.dto.js';
import {
  SaveBankDepositsDto,
  BankDepositDto,
} from '../cash-settlement/dto/save-bank-deposit.dto.js';
import { RouteExpenseDto } from '../cash-settlement/dto/save-route-expense.dto.js';
import { SaveTrayReturnDto } from '../client-trays/dto/save-trays-entries.dto.js';

describe('Save contract safety net (G-1, G-13, U3, U4, U5)', () => {
  const saveDtos: [string, new () => { expectedUpdatedAt: string | null }][] = [
    ['Orders night', SaveNightEntriesRequestDto],
    ['Orders morning', SaveMorningEntriesRequestDto],
    ['Orders add product', AddProductDto],
    ['Collections morning', SaveMorningCollectionsDto],
    ['Collections night', SaveNightCollectionsDto],
    ['Collections admin', SaveAdminCollectionsDto],
    ['Client trays save', SaveTrayEntriesRequestDto],
    ['Dairy trays save', SaveDairyTrayEntriesDto],
    ['Purchase save', SavePurchaseDto],
    ['Vehicle Allocation save', SaveVehicleAllocationDto],
    ['Distributor Transfer generate', GenerateTransferDto],
    ['Cash route expenses', SaveRouteExpensesDto],
    ['Cash route denominations', SaveRouteDenominationsDto],
    ['Cash direct collections', SaveDirectCollectionsDto],
    ['Cash bank deposits', SaveBankDepositsDto],
  ];

  it.each(saveDtos)(
    'U3 %s: a malformed expectedUpdatedAt is 400 "Invalid expectedUpdatedAt" at the DTO',
    async (_name, Dto) => {
      const dto = new Dto();
      dto.expectedUpdatedAt = 'not-a-date';
      const errors = await validate(dto as object);
      const tokenError = errors.find((e) => e.property === 'expectedUpdatedAt');
      expect(tokenError).toBeDefined();
      expect(tokenError?.constraints).toMatchObject({
        isIso8601: 'Invalid expectedUpdatedAt',
      });
    },
  );

  it.each(saveDtos)(
    'U3 %s: an omitted expectedUpdatedAt is rejected at the DTO (no default)',
    async (_name, Dto) => {
      const dto = new Dto();
      const errors = await validate(dto as object);
      expect(errors.some((e) => e.property === 'expectedUpdatedAt')).toBe(true);
    },
  );

  it('3a EntityId out-of-range ids are 400 on Cash RouteExpenseDto.id, BankDepositDto.id, Client Trays clientId and trayTypeId', async () => {
    const expense = new RouteExpenseDto();
    expense.id = 2147483648;
    expense.sheetId = 1;
    expense.expenseTypeId = 1;
    expense.amount = 10;
    const e = await validate(expense);
    expect(e.find((x) => x.property === 'id')?.constraints).toMatchObject({
      max: 'id must not be greater than 2147483647',
    });

    const deposit = new BankDepositDto();
    deposit.id = 2147483648;
    deposit.bankId = 1;
    for (const k of [
      'note2000',
      'note500',
      'note200',
      'note100',
      'note50',
      'note20',
      'note10',
      'coins',
    ]) {
      (deposit as unknown as Record<string, number>)[k] = 0;
    }
    const d = await validate(deposit);
    expect(d.find((x) => x.property === 'id')?.constraints).toMatchObject({
      max: 'id must not be greater than 2147483647',
    });

    const tray = new SaveTrayReturnDto();
    (tray as unknown as Record<string, unknown>).clientId = 2147483648;
    (tray as unknown as Record<string, unknown>).trayTypeId = 2147483648;
    (tray as unknown as Record<string, unknown>).category = 'MILK';
    (tray as unknown as Record<string, unknown>).returned = 0;
    const t = await validate(tray);
    for (const prop of ['clientId', 'trayTypeId']) {
      expect(t.find((x) => x.property === prop)?.constraints).toMatchObject({
        max: `${prop} must not be greater than 2147483647`,
      });
    }
  });

  it('3a shared decorator messages: EntityId 0, Qty2dp blank/negative/decimals, Money2dp negative, SaveArray non-array', async () => {
    const expense = new RouteExpenseDto();
    expense.sheetId = 0;
    expense.expenseTypeId = 1;
    expense.amount = -1;
    const e = await validate(expense);
    expect(e.find((x) => x.property === 'sheetId')?.constraints).toMatchObject({
      min: 'sheetId must not be less than 1',
    });
    expect(e.find((x) => x.property === 'amount')?.constraints).toMatchObject({
      min: 'amount must not be less than 0.01',
    });

    const badExpenses = new SaveRouteExpensesDto();
    (badExpenses as unknown as Record<string, unknown>).expenses = 'nope';
    badExpenses.expectedUpdatedAt = null;
    const b = await validate(badExpenses);
    expect(b.find((x) => x.property === 'expenses')?.constraints).toMatchObject(
      {
        isArray: 'expenses must be an array',
      },
    );
  });

  it('U4 G-1 explicit null is valid only while the stored token is null; generic policy', () => {
    expect(optimisticConcurrency.tokenMatches(null, null)).toBe(true);
    expect(optimisticConcurrency.tokenMatches(new Date(), null)).toBe(false);
    expect(optimisticConcurrency.tokenMatches(null, new Date())).toBe(false);
  });

  it('U4 G-1 cash, dairy and transfer always answer 409 on explicit null', () => {
    const stored = new Date('2026-12-19T10:00:00.000Z');
    for (const allowExplicitNull of [false, undefined]) {
      expect(() =>
        optimisticConcurrency.assertTokenMatches(stored, null, {
          mismatch: () => new ConflictException('stale'),
          allowExplicitNull,
        }),
      ).toThrow(ConflictException);
    }
    // Explicit null is accepted only when the stored token is null (orders,
    // client trays, purchase, VA and collections before their first save).
    expect(
      optimisticConcurrency.assertTokenMatches(null, null, {
        mismatch: () => new ConflictException('stale'),
      }),
    ).toBeNull();
  });

  it('G-1 a malformed token is 400 from the parser, never 409', () => {
    const stored = new Date('2026-12-19T10:00:00.000Z');
    expect(() =>
      optimisticConcurrency.assertTokenMatches(stored, 'abc', {
        mismatch: () => new ConflictException('stale'),
      }),
    ).toThrow(BadRequestException);
  });

  it('U5 propagation retry and dismiss routes use the PAPER_ACTION throttle tier', () => {
    const limitKey = 'THROTTLER:LIMITdefault';
    const ttlKey = 'THROTTLER:TTLdefault';
    for (const method of [
      'retryPropagation',
      'dismissPropagation',
      'retryPropagationRow',
      'dismissPropagationRow',
    ] as const) {
      const fn = PaperController.prototype[method] as object;
      expect(Reflect.getMetadata(limitKey, fn)).toBe(
        THROTTLE.PAPER_ACTION.limit,
      );
      expect(Reflect.getMetadata(ttlKey, fn)).toBe(THROTTLE.PAPER_ACTION.ttl);
    }
  });
});
