/**
 * Follow-up C5: OD-12.7 / G-1 query-string token on DELETE product.
 * BASE message text kept exactly.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  createOrdersTestContext,
  n,
  type OrdersCtx,
} from '../../../../test/helper/orders-harness.js';
import { QUERY_EXPECTED_UPDATED_AT_REQUIRED_MESSAGE } from '../../../common/dto/expected-updated-at-query.decorator.js';

describe('OD-12.7 / G-1 query-string token on DELETE product (C5)', () => {
  let ctx: OrdersCtx;
  beforeAll(async () => {
    ctx = await createOrdersTestContext();
  });
  afterAll(() => ctx.close());
  afterEach(() => ctx.world.deletePapers());

  const del = (sheetId: number, productId: number, query: string) =>
    ctx.call(
      'delete',
      `/orders/sheet/${sheetId}/products/${productId}${query}`,
      ctx.tokens.emp,
    );

  it('OD-12.7 / G-1 omitted and blank expectedUpdatedAt are 400 with the BASE message', async () => {
    const {
      sheet,
      products: [p],
    } = await ctx.world.scene();
    for (const q of ['', '?expectedUpdatedAt=']) {
      const res = await del(sheet.sheetId, p.id, q);
      expect(res.status, q || '(none)').toBe(400);
      expect(res.body.message, q || '(none)').toBe(
        QUERY_EXPECTED_UPDATED_AT_REQUIRED_MESSAGE,
      );
      expect(res.body.message).toBe(
        'expectedUpdatedAt is required. Send the last itemsUpdatedAt, or the literal "null" if the sheet has never been saved.',
      );
    }
  });

  it('OD-12.7 / G-1 garbage is 400 "Invalid expectedUpdatedAt"; literal "null" is accepted when stored token is null; ISO token works', async () => {
    const fresh = await ctx.world.scene();
    const garbage = await del(
      fresh.sheet.sheetId,
      fresh.products[0].id,
      '?expectedUpdatedAt=abc',
    );
    expect(garbage.status).toBe(400);
    expect(garbage.body.message).toBe('Invalid expectedUpdatedAt');

    const literalNull = await del(
      fresh.sheet.sheetId,
      fresh.products[0].id,
      '?expectedUpdatedAt=null',
    );
    expect(literalNull.status, JSON.stringify(literalNull.body)).toBe(200);

    const saved = await ctx.world.scene({ products: [{}, {}] });
    await ctx.seedNight(saved.sheet, [
      n(saved.clients[0], saved.products[0], 1),
    ]);
    const token = await ctx.tokenOf(saved.sheet.sheetId);
    const iso = await del(
      saved.sheet.sheetId,
      saved.products[1].id,
      `?expectedUpdatedAt=${encodeURIComponent(token as string)}`,
    );
    expect(iso.status, JSON.stringify(iso.body)).toBe(200);
  });
});
