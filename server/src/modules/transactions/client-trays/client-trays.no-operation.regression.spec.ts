import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ClientTraysService } from './client-trays.service.js';
import { CLIENT_TRAY_ERROR_MESSAGES } from './client-trays.constants.js';
import { ClientTraysPropagationService } from './services/client-trays-propagation.service.js';

const tx = {
  change_audit_log: { create: vi.fn() },
};
const prisma = {
  $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
} as never;

describe('legacy no-operation client tray behavior (F-03 / F-13)', () => {
  it('rejects every tray save and reconcile on a no-operation sheet before status/token checks', async () => {
    const repo = {
      findSheetById: vi.fn().mockResolvedValue({
        id: 10,
        no_operation: true,
        order_paper: { status: 'DRAFT' },
        group_id: 1,
      }),
    };
    const validation = {
      validateNoDuplicateEntries: vi.fn(),
      validateEntries: vi.fn(),
    };
    const svc = new ClientTraysService(
      repo as never,
      {} as never,
      {} as never,
      { canEditClientTrays: vi.fn() } as never,
      {} as never,
      validation as never,
      {} as never,
      {} as never,
      prisma,
    );
    await expect(
      svc.saveTrayEntriesService(10, [], null, {
        reconcileInactive: true,
        actorId: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.saveTrayEntriesService(10, [], null, {
        reconcileInactive: true,
        actorId: 1,
      }),
    ).rejects.toThrow(CLIENT_TRAY_ERROR_MESSAGES.NO_OPERATION_SHEET);
    expect(validation.validateEntries).not.toHaveBeenCalled();
  });

  it('propagation skips no-operation sheets in recalculation and cascade', async () => {
    const repo = {
      findSheetById: vi.fn().mockResolvedValue({
        id: 11,
        no_operation: true,
        group_id: 1,
        order_paper: { sale_date: new Date('2026-12-15') },
      }),
      getSheetItems: vi.fn(),
      getTrayTransactions: vi.fn(),
      getOpeningBalances: vi.fn(),
      replaceTrayTransactions: vi.fn(),
    };
    const svc = new ClientTraysPropagationService(
      repo as never,
      {} as never,
      {} as never,
    );
    await svc.recalculateFromSheet(11, tx as never);
    await (
      svc as never as { cascadeOpeningBalance: Function }
    ).cascadeOpeningBalance(11, tx, 1);
    expect(repo.getTrayTransactions).not.toHaveBeenCalled();
    expect(repo.replaceTrayTransactions).not.toHaveBeenCalled();
  });
});
