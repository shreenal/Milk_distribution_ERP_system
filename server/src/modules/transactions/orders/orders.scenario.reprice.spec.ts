/**
 * OD-17: reprice of a REOPENED paper.
 *
 * Endpoint: POST /orders/paper/:paperId/reprice (ADMIN, OD-17).
 * The delivered lines are re-priced at the rates that apply on the paper's sale
 * date; GST stays frozen per line (OD-9.6). dryRun reports without writing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createOrdersTestContext,
  m,
  n,
  num,
  type OrdersCtx,
} from '../../../../test/helper/orders-harness.js';
import { OrderPaperStatus } from '../../../generated/prisma/client.js';

let ctx: OrdersCtx;

const body = (res: { body: unknown }) => JSON.stringify(res.body);

beforeAll(async () => {
  ctx = await createOrdersTestContext();
}, 120_000);

afterAll(async () => {
  await ctx?.close();
});

type Scene = Awaited<ReturnType<OrdersCtx['world']['scene']>>;

/** A REOPENED paper with one delivered line of 10 at a client rate of 56 (GST 5%). */
async function billed(
  opts: { status?: OrderPaperStatus; clients?: number } = {},
): Promise<Scene & { paperId: number }> {
  // The lines are billed while the paper is still editable, then it is moved
  // to the status the test needs (night save only accepts DRAFT).
  const scene = await ctx.world.scene({
    products: [{ gst: 5 }],
    clients: opts.clients ?? 1,
  });
  const [p] = scene.products;
  const [c] = scene.clients;
  await ctx.world.addClientRate(
    c,
    p.links[ctx.world.distA.id],
    56,
    scene.sheet.saleDate,
  );
  await ctx.seedNight(scene.sheet, [n(c, p, 10)]);
  await ctx.setStatus(scene.sheet, OrderPaperStatus.NIGHT_SUBMITTED);
  await ctx.seedMorning(scene.sheet, [m(c, p, 10)]);
  await ctx.setStatus(scene.sheet, opts.status ?? OrderPaperStatus.REOPENED);
  return { ...scene, paperId: scene.sheet.paperId };
}

const reprice = (paperId: number | string, dto: unknown, t?: string | null) =>
  ctx.call(
    'post',
    `/orders/paper/${paperId}/reprice`,
    t === undefined ? ctx.tokens.admin : t,
    dto,
  );

const line = (s: Scene) =>
  ctx.db.order_sheet_items.findFirstOrThrow({
    where: {
      order_sheet_id: s.sheet.sheetId,
      client_id: s.clients[0].id,
      product_id: s.products[0].id,
    },
  });

const audits = (paperId: number) =>
  ctx.db.paper_audit_log.findMany({ where: { order_paper_id: paperId } });

/** Move the client's selling rate so a reprice has something to change. */
const setClientRate = (s: Scene, rate: number) =>
  ctx.db.master_client_rate_product.updateMany({
    where: {
      client_id: s.clients[0].id,
      product_link_id: s.products[0].links[ctx.world.distA.id],
    },
    data: { selling_rate: rate },
  });

describe('OD-17 reprice: preconditions', () => {
  it('unknown paper → 404', async () => {
    const res = await reprice(9_999_999, { reason: 'rate correction' });
    expect(res.status, body(res)).toBe(404);
    expect(res.body.message).toBe('Order paper not found');
  });

  it('a paper that is not REOPENED → 400 with its status', async () => {
    const s = await billed({ status: OrderPaperStatus.FINALIZED });
    const res = await reprice(s.paperId, { reason: 'rate correction' });
    expect(res.status, body(res)).toBe(400);
    expect(res.body.message).toBe(
      'Only a REOPENED paper can be repriced (paper is FINALIZED)',
    );
    expect((await audits(s.paperId)).length).toBe(0);
  });

  it('EMPLOYEE → 403; no token → 401', async () => {
    const s = await billed();
    const emp = await reprice(
      s.paperId,
      { reason: 'rate correction' },
      ctx.tokens.emp,
    );
    expect(emp.status, body(emp)).toBe(403);
    const anon = await reprice(s.paperId, { reason: 'rate correction' }, null);
    expect(anon.status, body(anon)).toBe(401);
    expect(num((await line(s)).final_selling_rate)).toBe(56);
  });

  it('a blank reason → 400 (validation)', async () => {
    const s = await billed();
    const res = await reprice(s.paperId, { reason: '   ' });
    expect(res.status, body(res)).toBe(400);
  });

  it('an unknown field → 400 (whitelist)', async () => {
    const s = await billed();
    const res = await reprice(s.paperId, { reason: 'x', force: true });
    expect(res.status, body(res)).toBe(400);
  });
});

describe('OD-17 reprice: calculation', () => {
  it('one missing rate → 400 with every problem, nothing changed', async () => {
    const s = await billed();
    await ctx.world.deleteRates(s.products[0]);
    const res = await reprice(s.paperId, { reason: 'rate correction' });
    expect(res.status, body(res)).toBe(400);
    expect(res.body.message).toBe('Reprice failed. Nothing was changed');
    expect(res.body.details).toHaveLength(1);
    expect(res.body.details[0]).toContain('No rate configured for');
    expect(res.body.details[0]).toContain(s.clients[0].name);
    // the line's own frozen label, not today's product code
    expect(res.body.details[0]).toContain(
      (await line(s)).product_label as string,
    );
    expect(res.body.details[0]).toContain(
      s.sheet.saleDate.toISOString().slice(0, 10),
    );
    expect(num((await line(s)).final_selling_rate)).toBe(56);
    expect((await audits(s.paperId)).length).toBe(0);
  });

  it('the same rate → changed false, no audit, token untouched', async () => {
    const s = await billed();
    const token = await ctx.tokenOf(s.sheet.sheetId);
    const res = await reprice(s.paperId, { reason: 'rate correction' });
    expect(res.status, body(res)).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      dryRun: false,
      changed: false,
      paperId: s.paperId,
      saleDate: s.sheet.saleDate.toISOString().slice(0, 10),
      linesChecked: 1,
      linesChanged: 0,
    });
    expect(res.body.totals).toEqual({
      oldAmount: 0,
      newAmount: 0,
      difference: 0,
    });
    expect(res.body.clients).toEqual([]);
    expect(await ctx.tokenOf(s.sheet.sheetId)).toBe(token);
    expect((await audits(s.paperId)).length).toBe(0);
  });

  it('a new rate re-prices the delivered line, moves the token and audits', async () => {
    const s = await billed();
    const before = await line(s);
    expect(num(before.final_selling_rate)).toBe(56);
    expect(num(before.final_bill_amount)).toBe(7056);

    const token = await ctx.tokenOf(s.sheet.sheetId);
    await setClientRate(s, 60);

    const res = await reprice(s.paperId, { reason: 'rate entered late' });
    expect(res.status, body(res)).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      dryRun: false,
      changed: true,
      paperId: s.paperId,
      linesChecked: 1,
      linesChanged: 1,
    });
    expect(res.body.totals).toEqual({
      oldAmount: 7056,
      newAmount: 7560,
      difference: 504,
    });
    expect(res.body.clients).toEqual([
      {
        clientId: s.clients[0].id,
        clientName: s.clients[0].name,
        linesChanged: 1,
        oldAmount: 7056,
        newAmount: 7560,
        difference: 504,
      },
    ]);

    const after = await line(s);
    expect(num(after.final_selling_rate)).toBe(60);
    expect(num(after.final_taxable_amount)).toBe(7200);
    expect(num(after.final_gst_amount)).toBe(360);
    expect(num(after.final_bill_amount)).toBe(7560);
    expect(num(after.delivered_qty)).toBe(10);
    expect(await ctx.tokenOf(s.sheet.sheetId)).not.toBe(token);

    const audit = await audits(s.paperId);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: 'ORDER_REPRICED',
      from_status: 'REOPENED',
      to_status: 'REOPENED',
      reason: 'rate entered late',
      user_id: ctx.users.admin.id,
    });
    expect(audit[0].details).toMatchObject({
      linesChanged: 1,
      totals: { oldAmount: 7056, newAmount: 7560, difference: 504 },
    });
    const details = audit[0].details as {
      lines: { itemId: number; oldRate: number; newRate: number }[];
    };
    expect(details.lines).toHaveLength(1);
    expect(details.lines[0]).toMatchObject({
      itemId: before.id,
      oldRate: 56,
      newRate: 60,
    });
  });

  it('GST stays frozen on the line even when the product changed (OD-9.6)', async () => {
    const s = await billed();
    await ctx.db.master_product.update({
      where: { id: s.products[0].id },
      data: { gst_percentage: 18 },
    });
    await setClientRate(s, 60);
    const res = await reprice(s.paperId, { reason: 'rate entered late' });
    expect(res.status, body(res)).toBe(200);
    expect(res.body.totals).toEqual({
      oldAmount: 7056,
      newAmount: 7560,
      difference: 504,
    });
    const after = await line(s);
    expect(num(after.final_gst_percentage)).toBe(5);
  });

  it('dryRun reports the differences and writes nothing', async () => {
    const s = await billed();
    const token = await ctx.tokenOf(s.sheet.sheetId);
    await setClientRate(s, 60);

    const res = await reprice(s.paperId, {
      reason: 'what would change?',
      dryRun: true,
    });
    expect(res.status, body(res)).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      dryRun: true,
      changed: false,
      linesChecked: 1,
      linesChanged: 1,
    });
    expect(res.body.totals.difference).toBe(504);

    expect(num((await line(s)).final_selling_rate)).toBe(56);
    expect(await ctx.tokenOf(s.sheet.sheetId)).toBe(token);
    expect((await audits(s.paperId)).length).toBe(0);
  });

  it('lines delivered 0 are not checked or changed', async () => {
    const s = await billed({ clients: 2 });
    const [p] = s.products;
    const [c1, c2] = s.clients;
    await ctx.world.addClientRate(
      c2,
      p.links[ctx.world.distA.id],
      56,
      s.sheet.saleDate,
    );
    await ctx.seedMorning(s.sheet, [m(c2, p, 0)]);
    // (client 2's line carries no ordered qty, so it is created by the morning save)
    await setClientRate(s, 60);
    const c1Rate = await ctx.db.master_client_rate_product.updateMany({
      where: {
        client_id: c1.id,
        product_link_id: p.links[ctx.world.distA.id],
      },
      data: { selling_rate: 60 },
    });
    expect(c1Rate.count).toBe(1);

    const res = await reprice(s.paperId, { reason: 'rate entered late' });
    expect(res.status, body(res)).toBe(200);
    expect(res.body).toMatchObject({ linesChecked: 1, linesChanged: 1 });
  });
});
