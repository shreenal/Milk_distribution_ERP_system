import { describe, expect, it, vi } from 'vitest';

const { recordChangeMock } = vi.hoisted(() => ({ recordChangeMock: vi.fn() }));
vi.mock('../../../../common/audit/change-audit.js', () => ({
  recordChange: recordChangeMock,
}));

import { ClientsService } from './clients.service.js';

describe('client update audit transaction (F-09)', () => {
  it('writes the owner change audit row inside the same serializable transaction', async () => {
    const tx = { id: 'tx' };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
    };
    const current = {
      id: 4,
      delivery_group_id: 1,
      owner_distributor_id: 1,
      supply_distributor_id: 1,
    };
    const updated = { ...current, owner_distributor_id: 2 };
    const clientsRepo = {
      findById: vi.fn().mockResolvedValue(current),
      update: vi.fn().mockResolvedValue(updated),
    };
    const svc = new ClientsService(
      prisma as never,
      clientsRepo as never,
      { findById: vi.fn() } as never,
      { findById: vi.fn().mockResolvedValue({ id: 2 }) } as never,
    );

    const out = await svc.update(4, { owner_distributor_id: 2 } as never, 99);
    expect(out).toEqual(updated);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(clientsRepo.update).toHaveBeenCalledWith(
      4,
      { owner_distributor_id: 2 },
      tx,
    );
    expect(recordChangeMock).toHaveBeenCalledTimes(1);
    expect(recordChangeMock).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        entity: 'master_client',
        entityId: 4,
        action: 'CLIENT_OWNER_CHANGED',
        userId: 99,
      }),
    );
  });

  it('writes no audit row when the owner does not change', async () => {
    recordChangeMock.mockClear();
    const tx = { id: 'tx2' };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
    };
    const current = { id: 4, delivery_group_id: 1, owner_distributor_id: 1 };
    const clientsRepo = {
      findById: vi.fn().mockResolvedValue(current),
      update: vi.fn().mockResolvedValue(current),
    };
    const svc = new ClientsService(
      prisma as never,
      clientsRepo as never,
      { findById: vi.fn() } as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
    );
    await svc.update(4, { owner_distributor_id: 1 } as never, 99);
    expect(recordChangeMock).not.toHaveBeenCalled();
  });

  it('omits an unchanged owner when only the group changes', async () => {
    recordChangeMock.mockClear();
    const tx = { id: 'tx3' };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
    };
    const current = {
      id: 4,
      delivery_group_id: 1,
      owner_distributor_id: 1,
      supply_distributor_id: 1,
    };
    const clientsRepo = {
      findById: vi.fn().mockResolvedValue(current),
      hasOutstandingTrays: vi.fn().mockResolvedValue(false),
      hasOpenPaperActivity: vi.fn().mockResolvedValue(false),
      update: vi.fn().mockResolvedValue({ ...current, delivery_group_id: 2 }),
    };
    const svc = new ClientsService(
      prisma as never,
      clientsRepo as never,
      { findById: vi.fn().mockResolvedValue({ id: 2 }) } as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
    );

    await svc.update(
      4,
      { delivery_group_id: 2, owner_distributor_id: 1 } as never,
      99,
    );
    expect(recordChangeMock).toHaveBeenCalledTimes(1);
    const details = recordChangeMock.mock.calls[0][1].details;
    expect(details).toEqual({ deliveryGroupId: { from: 1, to: 2 } });
  });
});
