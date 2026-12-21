/**
 * DTF-1/3/4 + G-14 at DB level: manual generate no-op/change/audit,
 * no_operation exclusion, shared order_paper.updated_at token, finalize path.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  createOrdersTestContext,
  n,
  type OrdersCtx,
} from '../../../../test/helper/orders-harness.js';
import { DistributorTransferModule } from './distributor-transfer.module.js';
import { DistributorTransferService } from './distributor-transfer.service.js';

describe('G-14 / DTF-1 / DTF-3 / DTF-4 Distributor Transfer at DB level', () => {
  let ctx: OrdersCtx;
  beforeAll(async () => {
    ctx = await createOrdersTestContext({
      modules: [DistributorTransferModule],
    });
  });
  afterAll(() => ctx.close());
  afterEach(async () => {
    await ctx.db.distributor_transfer_rule.deleteMany({
      where: {
        supplier_distributor_id: {
          in: [ctx.world.distA.id, ctx.world.distB.id],
        },
        owner_distributor_id: { in: [ctx.world.distA.id, ctx.world.distB.id] },
      },
    });
    await ctx.world.deletePapers();
  });

  const gen = (paperId: number, expected: string | null | undefined) =>
    ctx.call(
      'post',
      `/distributor-transfer/${paperId}/generate`,
      ctx.tokens.emp,
      {
        expectedUpdatedAt: expected,
      },
    );

  const paperToken = async (paperId: number) =>
    (
      await ctx.db.order_paper.findUniqueOrThrow({ where: { id: paperId } })
    ).updated_at.toISOString();

  async function transferScene() {
    const s = await ctx.world.scene({
      clientOpts: {
        owner: ctx.world.distB,
        categories: [
          { category: 'MILK', supplier: ctx.world.distA },
          { category: 'NON_MILK', supplier: ctx.world.distA },
        ],
      },
      products: [{ distributors: [{ dist: ctx.world.distA }] }],
    });
    const [c] = s.clients;
    const [p] = s.products;
    const saved = await ctx.api.night(s.sheet.sheetId, [n(c, p, 4)], null);
    expect(saved.status, JSON.stringify(saved.body)).toBeLessThan(300);
    await ctx.db.order_sheet_items.updateMany({
      where: { order_sheet_id: s.sheet.sheetId },
      data: { delivered_qty: 4 },
    });
    await ctx.setStatus(s.sheet, 'REOPENED');
    const item = await ctx.db.order_sheet_items.findFirstOrThrow({
      where: { order_sheet_id: s.sheet.sheetId },
    });
    const ruleExists = await ctx.db.distributor_transfer_rule.count({
      where: {
        supplier_distributor_id: item.supplier_distributor_id,
        owner_distributor_id: item.owner_distributor_id,
      },
    });
    if (ruleExists === 0) {
      await ctx.db.distributor_transfer_rule.create({
        data: {
          supplier_distributor_id: item.supplier_distributor_id,
          owner_distributor_id: item.owner_distributor_id,
          is_active: true,
        },
      });
    }
    return { ...s, paperId: s.sheet.paperId, item };
  }

  const audits = (paperId: number) =>
    ctx.db.change_audit_log.findMany({
      where: {
        order_paper_id: paperId,
        action: 'DISTRIBUTOR_TRANSFER_GENERATED',
      },
    });

  it('G-14 / DTF-1 a manual generate that changes data writes one row, advances order_paper.updated_at and audits in the same request', async () => {
    const s = await transferScene();
    const t0 = await paperToken(s.paperId);
    const first = await gen(s.paperId, t0);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body).toMatchObject({
      success: true,
      changed: true,
      distributorTransferUpdatedAt: first.body.token,
    });
    const t1 = await paperToken(s.paperId);
    expect(t1).not.toBe(t0);
    expect(first.body.token).toBe(t1);
    const rows = await audits(s.paperId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entity: 'distributor_transfer',
      user_id: ctx.users.emp.id,
    });
    expect(rows[0].details).toEqual({ created: 1, updated: 0, deleted: 0 });
  });

  it('G-14 / DTF-1 a no-op generate returns changed false, leaves order_paper.updated_at unchanged and writes no audit; a stale token is 409', async () => {
    const s = await transferScene();
    const t0 = await paperToken(s.paperId);
    const first = await gen(s.paperId, t0);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    const t1 = await paperToken(s.paperId);
    const noop = await gen(s.paperId, t1);
    expect(noop.status, JSON.stringify(noop.body)).toBe(200);
    expect(noop.body).toMatchObject({
      success: true,
      changed: false,
      token: t1,
      distributorTransferUpdatedAt: t1,
    });
    expect(await paperToken(s.paperId)).toBe(t1);
    expect(await audits(s.paperId)).toHaveLength(1);

    const stale = await gen(s.paperId, t0);
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('STALE');
  });

  it('DTF-2 finalize path (skipAuthorization, no tx) builds the same set as manual and writes no transfer audit row', async () => {
    const manual = await transferScene();
    const t0 = await paperToken(manual.paperId);
    const generated = await gen(manual.paperId, t0);
    expect(generated.status, JSON.stringify(generated.body)).toBe(200);
    const manualRows = await ctx.db.distributor_transfer.findMany({
      where: { order_paper_id: manual.paperId },
      orderBy: { id: 'asc' },
    });
    expect(manualRows).toHaveLength(1);

    // Clear the rows, then run the finalize path on the SAME fixture.
    await ctx.db.distributor_transfer.deleteMany({
      where: { order_paper_id: manual.paperId },
    });
    const svc = ctx.app.get(DistributorTransferService, { strict: false });
    const result = await svc.generateTransfer(manual.paperId, {
      skipAuthorization: true,
    });
    expect(result.changed).toBe(true);
    const finalizeRows = await ctx.db.distributor_transfer.findMany({
      where: { order_paper_id: manual.paperId },
      orderBy: { id: 'asc' },
    });
    expect(finalizeRows).toHaveLength(1);
    expect([
      finalizeRows[0].supplier_distributor_id,
      finalizeRows[0].owner_distributor_id,
      finalizeRows[0].product_id,
      Number(finalizeRows[0].transfer_qty),
    ]).toEqual([
      manualRows[0].supplier_distributor_id,
      manualRows[0].owner_distributor_id,
      manualRows[0].product_id,
      Number(manualRows[0].transfer_qty),
    ]);
    // Only the manual generate audit row exists.
    expect(await audits(manual.paperId)).toHaveLength(1);
  });

  it('DTF-3 a no_operation sheet is excluded from the transfer set', async () => {
    const s = await transferScene();
    await ctx.db.order_sheet.update({
      where: { id: s.sheet.sheetId },
      data: { no_operation: true },
    });
    const t0 = await paperToken(s.paperId);
    const res = await gen(s.paperId, t0);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ success: true, changed: false });
    expect(
      await ctx.db.distributor_transfer.count({
        where: { order_paper_id: s.paperId },
      }),
    ).toBe(0);
    expect(await audits(s.paperId)).toHaveLength(0);
  });
});
