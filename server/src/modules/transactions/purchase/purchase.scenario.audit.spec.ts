import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { Logger } from '@nestjs/common';
import {
  createOrdersTestContext,
  num,
  type OrdersCtx,
} from '../../../../test/helper/orders-harness.js';
import {
  cleanupPuTests,
  pe,
  puApi,
  purchaseScene,
} from '../../../../test/helper/purchase-helpers.js';
import { PurchaseModule } from './purchase.module.js';

describe('Purchase C2 audit and G-13 response contract', () => {
  let ctx: OrdersCtx;
  let api: ReturnType<typeof puApi>;
  beforeAll(async () => {
    ctx = await createOrdersTestContext({ modules: [PurchaseModule] });
    api = puApi(ctx);
  });
  afterAll(() => ctx.close());
  afterEach(() => cleanupPuTests(ctx));

  const audits = (paperId: number, action: string) =>
    ctx.db.change_audit_log.findMany({
      where: { order_paper_id: paperId, action },
      orderBy: { id: 'asc' },
    });

  it('PD-86 ordinary insert and update write PURCHASE_SAVED with before/after; no-op writes nothing; response has token', async () => {
    const s = await purchaseScene(ctx);
    const entry = await pe(ctx, s.paperId, s.v1, s.dist, s.p, 4);

    const first = await api.save(s.paperId, [entry], null);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body.token).toBe(first.body.purchasePaperUpdatedAt);
    expect(typeof first.body.token).toBe('string');

    let rows = await audits(s.paperId, 'PURCHASE_SAVED');
    expect(rows).toHaveLength(1);
    const header = await ctx.db.purchase_paper.findUniqueOrThrow({
      where: { order_paper_id: s.paperId },
    });
    expect(rows[0]).toMatchObject({
      entity: 'purchase_paper',
      entity_id: header.id,
      order_paper_id: s.paperId,
      user_id: expect.any(Number),
    });
    expect(rows[0].details).toMatchObject({
      changes: [{ kind: 'INSERT' }],
    });

    const second = await api.save(
      s.paperId,
      [await pe(ctx, s.paperId, s.v1, s.dist, s.p, 3)],
      first.body.token,
    );
    expect(second.status, JSON.stringify(second.body)).toBe(200);
    expect(second.body.changed).toBe(true);
    expect(second.body.token).toBe(second.body.purchasePaperUpdatedAt);

    rows = await audits(s.paperId, 'PURCHASE_SAVED');
    expect(rows).toHaveLength(2);
    const changes = (rows[1].details as any).changes;
    expect(changes[0]).toMatchObject({
      kind: 'UPDATE',
      before: { purchasedQty: 4 },
      after: { purchasedQty: 3 },
    });
    expect(
      num(
        (await ctx.db.purchase_entry.findFirst({
          where: { purchase_paper_id: header.id },
        }))!.purchased_qty,
      ),
    ).toBe(3);

    const noop = await api.save(
      s.paperId,
      [await pe(ctx, s.paperId, s.v1, s.dist, s.p, 3)],
      second.body.token,
    );
    expect(noop.status, JSON.stringify(noop.body)).toBe(200);
    expect(noop.body).toMatchObject({
      changed: false,
      token: second.body.token,
      purchasePaperUpdatedAt: second.body.token,
    });
    expect(await audits(s.paperId, 'PURCHASE_SAVED')).toHaveLength(2);
  });

  it('G-13 stale Purchase save returns statusCode, code STALE and the unchanged message', async () => {
    const s = await purchaseScene(ctx);
    const res = await api.save(
      s.paperId,
      [await pe(ctx, s.paperId, s.v1, s.dist, s.p, 4)],
      '2020-01-01T00:00:00.000Z',
    );
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      statusCode: 409,
      code: 'STALE',
      message:
        'Purchase data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.',
    });
  });

  it('PD-86 sign-off audits only a real change; repeat sign-off is a no-op with token unchanged', async () => {
    const s = await purchaseScene(ctx, { alloc: 0 });
    const first = await api.signOff(s.paperId, null);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body).toMatchObject({
      success: true,
      changed: true,
      token: first.body.purchasePaperUpdatedAt,
    });

    const rows = await audits(s.paperId, 'PURCHASE_ZERO_ALLOCATION_SIGNED_OFF');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entity: 'purchase_paper',
      order_paper_id: s.paperId,
      entity_id: expect.any(Number),
      user_id: expect.any(Number),
    });

    const again = await api.signOff(s.paperId, first.body.token);
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body).toMatchObject({
      changed: false,
      token: first.body.token,
      purchasePaperUpdatedAt: first.body.token,
    });
    expect(
      await audits(s.paperId, 'PURCHASE_ZERO_ALLOCATION_SIGNED_OFF'),
    ).toHaveLength(1);
  });

  it('PD-23 / PD-25 a dry run logs ZERO PURCHASE_RATE_RECALCULATION lines; a real run logs one per changed entry', async () => {
    const s = await purchaseScene(ctx);
    const saved = await api.save(
      s.paperId,
      [await pe(ctx, s.paperId, s.v1, s.dist, s.p, 4)],
      null,
    );
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    await ctx.setStatus(s.sheet, 'REOPENED');
    await ctx.db.distributor_product_rate.updateMany({
      where: { product_link_id: s.p.links[s.dist.id] },
      data: { purchase_rate: 70 },
    });
    const token = saved.body.token as string;
    const log = vi.spyOn(Logger.prototype, 'log');
    const lines = () =>
      log.mock.calls
        .map((c) => String(c[0]))
        .filter((m) => m.includes('PURCHASE_RATE_RECALCULATION'));

    const dry = await api.recalc(s.paperId, token, 'dry run', {
      extra: { dryRun: true },
    });
    expect(dry.status, JSON.stringify(dry.body)).toBe(200);
    expect(dry.body.changed).toBe(false);
    expect(lines()).toHaveLength(0);

    const real = await api.recalc(s.paperId, token, 'rate correction');
    expect(real.status, JSON.stringify(real.body)).toBe(200);
    expect(real.body.changed).toBe(true);
    expect(lines()).toHaveLength(1);
  });
});
