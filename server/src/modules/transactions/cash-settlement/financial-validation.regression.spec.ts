import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { BankDepositDto } from './dto/save-bank-deposit.dto.js';
import { DirectCollectionDto } from './dto/save-direct-collections.dto.js';
import { RouteDenominationDto } from './dto/save-route-denominations.dto.js';
import { RouteExpenseDto } from './dto/save-route-expense.dto.js';
import { CreateClientAdjustmentDto } from '../../masters/clients/client-adjustments/dto/create-client-adjustment.dto.js';

const errorsOf = async (cls: any, raw: Record<string, unknown>) =>
  validate(plainToInstance(cls, raw));

const notes = {
  note2000: 0,
  note500: 0,
  note200: 0,
  note100: 0,
  note50: 0,
  note20: 0,
  note10: 0,
};

describe('financial DTO validation (F-07 / F-08)', () => {
  it('bank deposit and direct collection blank/null note cells become 0; coins accept 2 decimals only', async () => {
    const bank = plainToInstance(BankDepositDto, {
      bankId: 1,
      ...notes,
      note2000: '',
      note500: null,
      coins: '',
    });
    expect(bank.note2000).toBe(0);
    expect(bank.note500).toBe(0);
    expect(bank.coins).toBe(0);
    expect(
      await errorsOf(BankDepositDto, { bankId: 1, ...notes, coins: 10.55 }),
    ).toHaveLength(0);
    expect(
      await errorsOf(BankDepositDto, { bankId: 1, ...notes, coins: 10.555 }),
    ).not.toHaveLength(0);

    const direct = plainToInstance(DirectCollectionDto, {
      employeeId: 1,
      ...notes,
      note2000: '',
      coins: 1.25,
    });
    expect(direct.note2000).toBe(0);
    expect(
      await errorsOf(DirectCollectionDto, {
        employeeId: 1,
        ...notes,
        coins: 1.255,
      }),
    ).not.toHaveLength(0);
  });

  it('route denominations use the same B8/DecimalNumber rules', async () => {
    const dto = plainToInstance(RouteDenominationDto, {
      sheetId: 1,
      ...notes,
      note2000: null,
      coins: 0.5,
    });
    expect(dto.note2000).toBe(0);
    expect(
      await errorsOf(RouteDenominationDto, {
        sheetId: 1,
        ...notes,
        coins: 1.255,
      }),
    ).not.toHaveLength(0);
  });

  it('route expense accepts 2 decimals, rejects blank/zero and 3 decimals', async () => {
    const base = { sheetId: 1, expenseTypeId: 1 };
    expect(
      await errorsOf(RouteExpenseDto, { ...base, amount: 10.55 }),
    ).toHaveLength(0);
    expect(
      await errorsOf(RouteExpenseDto, { ...base, amount: 10.555 }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(RouteExpenseDto, { ...base, amount: '' }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(RouteExpenseDto, { ...base, amount: 0 }),
    ).not.toHaveLength(0);
  });

  it('client adjustment accepts signed 2-decimal values but rejects zero and 3 decimals', async () => {
    const base = {
      clientId: 1,
      category: 'MILK',
      effectiveDate: '2026-12-15',
      reason: 'Correction',
    };
    expect(
      await errorsOf(CreateClientAdjustmentDto, { ...base, amount: -125.5 }),
    ).toHaveLength(0);
    const zero = await errorsOf(CreateClientAdjustmentDto, {
      ...base,
      amount: 0,
    });
    expect(zero.length).toBeGreaterThan(0);
    expect(JSON.stringify(zero)).toContain('amount must not be zero');
    expect(
      await errorsOf(CreateClientAdjustmentDto, { ...base, amount: 12.345 }),
    ).not.toHaveLength(0);
  });
});
