import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DistributorTransferService } from './distributor-transfer.service.js';
import { DistributorTransferRepository } from './distributor-transfer.repository.js';
import { STALE_DATA_MESSAGE } from './distributor-transfer.constants.js';

function setup(paperUpdatedAt: Date) {
  const auditRows: any[] = [];
  const tx = {
    change_audit_log: {
      create: vi.fn(async ({ data }: any) => {
        auditRows.push(data);
        return data;
      }),
    },
  };
  const prisma = {
    $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>) => cb(tx)),
  };
  const repo = {
    findOrderPaperById: vi.fn(async () => ({
      id: 10,
      status: 'REOPENED',
      updated_at: paperUpdatedAt,
    })),
    getTransferSourceItems: vi.fn(async () => []),
    findTransferRules: vi.fn(async () => []),
    planDistributorTransferDiff: vi.fn(),
    touchOrderPaperIfTokenMatches: vi.fn(),
    replaceDistributorTransfers: vi.fn(),
  };
  const builder = {
    buildTransferSummary: vi.fn(() => []),
    buildTransferEntities: vi.fn(() => []),
    buildTransferGrids: vi.fn(() => ({ transfers: [] })),
  };
  const validation = { validateTransferRules: vi.fn() };
  const workflow = { canEditDistributorTransfers: vi.fn(() => true) };
  const service = new DistributorTransferService(
    prisma as never,
    repo as never,
    builder as never,
    validation as never,
    workflow as never,
  );
  return { service, repo, tx, prisma, auditRows };
}

describe('Distributor Transfer C1/C2/C3 rules', () => {
  it('DTF-1 / DTF-5 unchanged output is a no-op: no write, no token advance, no audit; stale token still 409', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const { service, repo, auditRows } = setup(t0);
    repo.planDistributorTransferDiff.mockResolvedValue({
      changed: false,
      toDelete: [],
      toInsert: [],
      toUpdate: [],
    });

    const res = await service.generateTransfer(10, {
      expectedUpdatedAt: t0.toISOString(),
      actorId: 7,
    });
    expect(res).toMatchObject({
      success: true,
      changed: false,
      token: t0.toISOString(),
      distributorTransferUpdatedAt: t0.toISOString(),
    });
    expect(repo.touchOrderPaperIfTokenMatches).not.toHaveBeenCalled();
    expect(repo.replaceDistributorTransfers).not.toHaveBeenCalled();
    expect(auditRows).toHaveLength(0);

    await expect(
      service.generateTransfer(10, {
        expectedUpdatedAt: '2020-01-01T00:00:00.000Z',
        actorId: 7,
      }),
    ).rejects.toThrow(ConflictException);
    expect(repo.planDistributorTransferDiff).toHaveBeenCalledTimes(1);
  });

  it('DTF-1 / DTF-4 changed output advances token, replaces rows and writes DISTRIBUTOR_TRANSFER_GENERATED in the same tx', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const t1 = new Date('2026-12-19T10:00:01.000Z');
    const { service, repo, auditRows } = setup(t0);
    repo.planDistributorTransferDiff.mockResolvedValue({
      changed: true,
      toDelete: [{ id: 1 }],
      toInsert: [{ order_paper_id: 10 }],
      toUpdate: [],
    });
    repo.touchOrderPaperIfTokenMatches.mockResolvedValue({
      count: 1,
      touchedAt: t1,
    });

    const res = await service.generateTransfer(10, {
      expectedUpdatedAt: t0.toISOString(),
      actorId: 7,
    });
    expect(res).toMatchObject({
      success: true,
      changed: true,
      token: t1.toISOString(),
      distributorTransferUpdatedAt: t1.toISOString(),
    });
    expect(repo.replaceDistributorTransfers).toHaveBeenCalledTimes(1);
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]).toMatchObject({
      entity: 'distributor_transfer',
      order_paper_id: 10,
      action: 'DISTRIBUTOR_TRANSFER_GENERATED',
      user_id: 7,
    });
    expect(auditRows[0].details).toEqual({
      created: 1,
      updated: 0,
      deleted: 1,
    });
  });

  it('G-1 / A2 omitted token at service level is 400 "expectedUpdatedAt is required" (BASE text), no work read', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const { service, repo } = setup(t0);
    await expect(
      service.generateTransfer(10, {
        expectedUpdatedAt: undefined as never,
        actorId: 7,
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'expectedUpdatedAt is required',
    });
    expect(repo.getTransferSourceItems).not.toHaveBeenCalled();
  });

  it('DTF-2 internal finalize path skips status/token and writes no transfer audit row', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const { service, repo, tx, auditRows } = setup(t0);
    repo.planDistributorTransferDiff.mockResolvedValue({
      changed: true,
      toDelete: [],
      toInsert: [{ order_paper_id: 10 }],
      toUpdate: [],
    });

    const res = await service.generateTransfer(10, {
      tx: tx as never,
      skipAuthorization: true,
    });
    expect(res).toMatchObject({ changed: true, token: t0.toISOString() });
    expect(repo.touchOrderPaperIfTokenMatches).not.toHaveBeenCalled();
    expect(repo.replaceDistributorTransfers).toHaveBeenCalledTimes(1);
    expect(auditRows).toHaveLength(0);
  });

  it('DTF-2 skipAuthorization with no tx opens its own serializable transaction and works', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const { service, repo, prisma, auditRows } = setup(t0);
    repo.planDistributorTransferDiff.mockResolvedValue({
      changed: false,
      toDelete: [],
      toInsert: [],
      toUpdate: [],
    });

    const res = await service.generateTransfer(10, { skipAuthorization: true });
    expect(res).toMatchObject({
      success: true,
      changed: false,
      token: t0.toISOString(),
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(repo.replaceDistributorTransfers).not.toHaveBeenCalled();
    expect(repo.touchOrderPaperIfTokenMatches).not.toHaveBeenCalled();
    expect(auditRows).toHaveLength(0);
  });

  it('G-1 omitted manual token is 400, never defaulted', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const { service, repo } = setup(t0);

    await expect(
      service.generateTransfer(10, {
        expectedUpdatedAt: undefined as never,
        actorId: 7,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repo.planDistributorTransferDiff).not.toHaveBeenCalled();
  });

  it('G-1 explicit null manual token is 409 (stale), even when output would be a no-op', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const { service, repo } = setup(t0);

    await expect(
      service.generateTransfer(10, { expectedUpdatedAt: null, actorId: 7 }),
    ).rejects.toThrow(ConflictException);
    expect(repo.planDistributorTransferDiff).not.toHaveBeenCalled();
  });

  it('DTF-2 manual and finalize paths compute the same transfer set from the same fixture', async () => {
    const t0 = new Date('2026-12-19T10:00:00.000Z');
    const t1 = new Date('2026-12-19T10:00:01.000Z');
    const { service, repo } = setup(t0);
    const entities = [{ order_paper_id: 10, transfer_qty: 4 }];
    repo.planDistributorTransferDiff.mockResolvedValue({
      changed: true,
      toDelete: [],
      toInsert: entities,
      toUpdate: [],
    });
    repo.touchOrderPaperIfTokenMatches.mockResolvedValue({
      count: 1,
      touchedAt: t1,
    });

    await service.generateTransfer(10, {
      expectedUpdatedAt: t0.toISOString(),
      actorId: 7,
    });
    await service.generateTransfer(10, { skipAuthorization: true });

    expect(repo.planDistributorTransferDiff).toHaveBeenCalledTimes(2);
    expect(repo.planDistributorTransferDiff.mock.calls[0][1]).toEqual(
      repo.planDistributorTransferDiff.mock.calls[1][1],
    );
    expect(repo.replaceDistributorTransfers).toHaveBeenCalledTimes(2);
    expect(repo.replaceDistributorTransfers.mock.calls[0][1]).toEqual(
      repo.replaceDistributorTransfers.mock.calls[1][1],
    );
  });

  it('DTF-3 source query filters no_operation = false', async () => {
    const findMany = vi.fn(async () => []);
    const repo = new DistributorTransferRepository({} as never);

    await repo.getTransferSourceItems(10, {
      order_sheet_items: { findMany },
    } as never);
    expect(findMany).toHaveBeenCalledTimes(1);
    const args = (findMany.mock.calls[0] as unknown[])[0] as any;
    expect(args.where.order_sheet).toMatchObject({
      order_paper_id: 10,
      no_operation: false,
    });
  });

  it('DTF stale wording is the existing lower-case message', () => {
    expect(STALE_DATA_MESSAGE).toBe(
      'distributor transfer data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.',
    );
  });
});
