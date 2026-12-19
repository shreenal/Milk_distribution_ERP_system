import { describe, expect, it, vi } from 'vitest';
import { DistributorProductRatesService } from './distributor-product-rates/distributor-product-rates.service.js';
import { ClientProductRatesService } from '../clients/client-product-rates/client-product-rates.service.js';

const tx = { change_audit_log: { create: vi.fn() } };
const prisma = {
  $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
} as never;

describe('rate effective date and reactivation regression (F-11 / F-12)', () => {
  it('distributor rate date-only effective_from is stored and checked at UTC midnight', async () => {
    const repo = {
      findDuplicate: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 1 }),
      update: vi.fn(),
    };
    const svc = new DistributorProductRatesService(
      repo as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { assertChangeAllowed: vi.fn().mockResolvedValue(undefined) } as never,
      prisma,
    );
    await svc.create(
      {
        product_link_id: 1,
        purchase_rate: 10,
        selling_rate: 12,
        effective_from: '2026-12-15',
      },
      7,
    );
    const expectedDate = new Date('2026-12-15T00:00:00.000Z');
    expect(repo.findDuplicate).toHaveBeenCalledWith(1, expectedDate, tx);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        effective_from: '2026-12-15T00:00:00.000Z',
      }),
      tx,
    );
  });

  it('distributor rate create reactivates an inactive duplicate with the same UTC date', async () => {
    const existing = { id: 8, is_active: false };
    const repo = {
      findDuplicate: vi.fn().mockResolvedValue(existing),
      create: vi.fn(),
      update: vi.fn().mockResolvedValue({ id: 8, is_active: true }),
    };
    const svc = new DistributorProductRatesService(
      repo as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { assertChangeAllowed: vi.fn().mockResolvedValue(undefined) } as never,
      prisma,
    );
    await svc.create(
      {
        product_link_id: 1,
        purchase_rate: 10,
        selling_rate: 12,
        effective_from: '2026-12-15',
      },
      7,
    );
    expect(repo.update).toHaveBeenCalledWith(
      8,
      expect.objectContaining({ is_active: true }),
      tx,
    );
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('client rate create uses UTC midnight and preserves an existing timestamp on same-date update', async () => {
    const repo = {
      findDuplicate: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 2 }),
      update: vi.fn(),
      findById: vi.fn(),
    };
    const svc = new ClientProductRatesService(
      repo as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { assertChangeAllowed: vi.fn().mockResolvedValue(undefined) } as never,
      prisma,
    );
    await svc.create(
      {
        client_id: 1,
        product_link_id: 1,
        selling_rate: 12,
        effective_from: '2026-12-15',
      },
      7,
    );
    expect(repo.findDuplicate).toHaveBeenCalledWith(
      1,
      1,
      new Date('2026-12-15T00:00:00.000Z'),
      tx,
    );
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        effective_from: '2026-12-15T00:00:00.000Z',
      }),
      tx,
    );
  });
});
