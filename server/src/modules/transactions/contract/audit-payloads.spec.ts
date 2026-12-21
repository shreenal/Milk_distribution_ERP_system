/**
 * G-13 audit payload rules (F4.2): Orders morning logs processed lines only;
 * Cash Settlement details has no expectedUpdatedAt and includes before;
 * Vehicle Allocation includes a before snapshot.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  createCashTestContext,
  expense,
  ok,
  type CashCtx,
} from '../../../../test/helper/cash-settlement-harness.js';
import { m, n } from '../../../../test/helper/orders-harness.js';
import {
  addVehicle,
  al,
  cleanupVaTests,
  demandScene,
  vaApi,
} from '../../../../test/helper/vehicle-allocation-helpers.js';

describe('G-13 audit payloads', () => {
  let ctx: CashCtx;
  beforeAll(async () => {
    ctx = await createCashTestContext();
  });
  afterAll(async () => {
    await ctx.close();
  });
  afterEach(async () => {
    await ctx.cs.cleanup();
    await cleanupVaTests(ctx);
    await ctx.world.deletePapers();
  });

  it('G-13 Orders morning audit logs only processed lines (existing line or new line with delivered > 0)', async () => {
    const s = await ctx.world.scene({ products: [{}, {}] });
    const [c] = s.clients;
    const [p0, p1] = s.products;
    await ctx.seedNight(s.sheet, [n(c, p0, 4)]);
    await ctx.setStatus(s.sheet, 'NIGHT_SUBMITTED');
    const res = await ctx.api.morning(
      s.sheet.sheetId,
      [m(c, p0, 2), m(c, p1, 0)],
      await ctx.tokenOf(s.sheet.sheetId),
    );
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const audits = await ctx.db.change_audit_log.findMany({
      where: {
        order_paper_id: s.sheet.paperId,
        entity_id: s.sheet.sheetId,
        action: 'ORDERS_MORNING_SAVED',
      },
      orderBy: { id: 'desc' },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0].details).toEqual({
      entries: [{ clientId: c.id, productId: p0.id, deliveredQty: 2 }],
    });
  });

  it('G-13 Cash Settlement audit details has no expectedUpdatedAt and includes a before snapshot', async () => {
    const s = await ctx.cs.scene();
    const seed = await ctx.cs.seed('expenses', s.paperId, [
      expense(s.routes[0].sheetId, s.type.id, 40),
    ]);
    const lineId = seed.routeExpenses[0].id as number;
    const token = await ctx.cs.paperToken(s.paperId);
    const res = await ctx.cs.save(
      'expenses',
      s.paperId,
      [expense(s.routes[0].sheetId, s.type.id, 55, lineId)],
      token,
    );
    ok(res);
    const audits = await ctx.db.change_audit_log.findMany({
      where: { order_paper_id: s.paperId, action: 'SAVE_ROUTE_EXPENSES' },
      orderBy: { id: 'desc' },
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
    const details = audits[0].details as Record<string, unknown>;
    expect(details).not.toHaveProperty('expectedUpdatedAt');
    expect(details).toHaveProperty('before');
    expect(details.before).not.toBeNull();
  });

  it('G-13 Vehicle Allocation save audit includes a before snapshot (null on the first save)', async () => {
    const s = await demandScene(ctx);
    const v = await addVehicle(ctx);
    const api = vaApi(ctx);
    const res = await api.save(s.paperId, [al(v, s.dist, s.p, 4)], null);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const audits = await ctx.db.change_audit_log.findMany({
      where: {
        order_paper_id: s.paperId,
        action: 'VEHICLE_ALLOCATION_SAVED',
      },
      orderBy: { id: 'desc' },
    });
    expect(audits).toHaveLength(1);
    const details = audits[0].details as Record<string, unknown>;
    expect(details).toHaveProperty('before');
    expect(details.before).toEqual([]);
  });
});
