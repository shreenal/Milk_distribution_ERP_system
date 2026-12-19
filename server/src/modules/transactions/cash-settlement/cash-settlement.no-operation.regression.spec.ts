import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CashSettlementValidationService } from './services/cash-settlement-validation.service.js';

const makeService = () =>
  new CashSettlementValidationService({} as never, {} as never, {} as never);

describe('cash settlement no-operation route guard (F-04)', () => {
  it('rejects a save that references a no-operation sheet before any write', async () => {
    const db = {
      order_sheet: {
        findMany: async () => [{ id: 5, no_operation: true }],
      },
    };
    await expect(
      makeService().validateSheetsBelongToPaper(1, [5], db as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      makeService().validateSheetsBelongToPaper(1, [5], db as never),
    ).rejects.toThrow('marked as no-operation');
  });

  it('accepts a normal sheet of the same paper', async () => {
    const db = {
      order_sheet: {
        findMany: async () => [{ id: 6, no_operation: false }],
      },
    };
    await expect(
      makeService().validateSheetsBelongToPaper(1, [6], db as never),
    ).resolves.toBeUndefined();
  });
});
