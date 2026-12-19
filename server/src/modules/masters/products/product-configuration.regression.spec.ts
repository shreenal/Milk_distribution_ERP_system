import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ProductLinksService } from './product-links/product-links.service.js';
import { TrayRulesService } from './tray-rules/tray-rules.service.js';
import { ProcurementRulesService } from '../distribution/procurement-rules/procurement-rules.service.js';
import { DistributorProductPrioritiesService } from '../distribution/distributor-product-priorities/distributor-product-priorities.service.js';

const tx = { change_audit_log: { create: vi.fn() } };
const prisma = {
  $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
} as never;

describe('inactive configuration visibility and reactivation (F-11)', () => {
  it('product link create reactivates an inactive duplicate instead of creating a duplicate', async () => {
    const repo = {
      findDuplicate: vi.fn().mockResolvedValue({ id: 7, is_active: false }),
      update: vi.fn().mockResolvedValue({ id: 7, is_active: true }),
      create: vi.fn(),
    };
    const svc = new ProductLinksService(
      repo as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { findById: vi.fn().mockResolvedValue({ id: 2 }) } as never,
      prisma,
    );
    const out = await svc.create({ distributor_id: 1, product_id: 2 } as never);
    expect(out).toEqual({ id: 7, is_active: true });
    expect(repo.update).toHaveBeenCalledWith(7, { is_active: true });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('tray rule create reactivates an inactive duplicate, warns for wildcard scope, and blocks delete when used', async () => {
    const rule = {
      id: 3,
      product_group_id: 1,
      brand_id: 2,
      product_type_id: null,
      packaging_type_id: null,
      tray_type_id: 4,
      is_active: true,
    };
    const repo = {
      findDuplicate: vi.fn().mockResolvedValue({ ...rule, is_active: false }),
      update: vi.fn().mockResolvedValue(rule),
      create: vi.fn(),
      findById: vi.fn().mockResolvedValue(rule),
      countMatchingOrderItems: vi.fn().mockResolvedValue(1),
      delete: vi.fn(),
    };
    const svc = new TrayRulesService(
      repo as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { findById: vi.fn().mockResolvedValue({ id: 2 }) } as never,
      { findById: vi.fn() } as never,
      { findById: vi.fn() } as never,
      {
        findById: vi
          .fn()
          .mockResolvedValue({ id: 4, brand_id: 2, is_active: true }),
      } as never,
      prisma,
    );
    const out = (await svc.create({
      product_group_id: 1,
      brand_id: 2,
      tray_type_id: 4,
    } as never)) as any;
    expect(repo.update).toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
    expect(out.warnings?.[0]).toContain('wildcard');
    await expect(svc.delete(3)).rejects.toBeInstanceOf(ConflictException);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('procurement rule and priority create reactivate inactive duplicates', async () => {
    const procRepo = {
      findDuplicate: vi.fn().mockResolvedValue({ id: 5, is_active: false }),
      update: vi.fn().mockResolvedValue({ id: 5, is_active: true }),
      create: vi.fn(),
    };
    const proc = new ProcurementRulesService(
      procRepo as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { findById: vi.fn().mockResolvedValue({ id: 2 }) } as never,
      {
        findById: vi.fn().mockResolvedValue({ id: 3, category: 'MILK' }),
      } as never,
      prisma,
    );
    await proc.create({
      distributor_id: 1,
      brand_id: 2,
      product_group_id: 3,
      category: 'MILK',
    } as never);
    expect(procRepo.update).toHaveBeenCalledWith(5, { is_active: true });
    expect(procRepo.create).not.toHaveBeenCalled();

    const prioRepo = {
      findDuplicateByDistributor: vi
        .fn()
        .mockResolvedValue({ id: 9, is_active: false }),
      findDuplicateByPriority: vi.fn().mockResolvedValue({ id: 9 }),
      update: vi.fn().mockResolvedValue({ id: 9, is_active: true }),
      create: vi.fn(),
    };
    const prio = new DistributorProductPrioritiesService(
      prioRepo as never,
      { findById: vi.fn().mockResolvedValue({ id: 1 }) } as never,
      { findById: vi.fn().mockResolvedValue({ id: 2 }) } as never,
      { findById: vi.fn().mockResolvedValue({ id: 3 }) } as never,
    );
    await prio.create({
      group_id: 1,
      product_id: 2,
      distributor_id: 3,
      priority: 1,
    } as never);
    expect(prioRepo.update).toHaveBeenCalledWith(9, { is_active: true });
    expect(prioRepo.create).not.toHaveBeenCalled();
  });
});
