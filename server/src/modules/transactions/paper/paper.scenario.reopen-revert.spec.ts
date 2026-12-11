/**
 * Paper: reopen and revert-morning.
 * Scenarios: P-RO-1 .. P-RO-10, P-RV-1 .. P-RV-6   (spec: PA-9, PA-18, PA-2.4, PA-20.1)
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createPaperTestContext,
  details,
  flags,
  m,
  MSG,
  n,
  saleDateOf,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import {
  al,
  vaApi,
  vaToken,
} from '../../../../test/helper/vehicle-allocation-helpers.js';

vi.setConfig({ testTimeout: 30_000 });

let ctx: PaperCtx;
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => ctx.pp.cleanup());

const csToken = async (paperId: number) =>
  (await ctx.call('get', `/cash-settlement/${paperId}`, ctx.tokens.emp)).body
    .cashSettlementUpdatedAt;

describe('P-RO reopen', () => {
  it('P-RO-1 FINALIZED: REOPENED with the trimmed reason, propagation in the response, audit, updated_at advanced', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const before = await ctx.pp.paper(s.paperId);
    const res = await ctx.pp.api.reopen(s.paperId, { reason: '  fix qty  ' });
    expect(res.status).toBe(200);
    expect(res.body.paper).toMatchObject({
      status: 'REOPENED',
      reopen_reason: 'fix qty',
    });
    expect(res.body.paper.reopened_at).not.toBeNull();
    expect(res.body.workflow).toEqual(flags('REOPENED'));
    expect(res.body.propagation).toHaveProperty('status');
    expect(
      (await ctx.pp.paper(s.paperId)).updated_at.getTime(),
    ).toBeGreaterThan(before.updated_at.getTime());
    expect((await ctx.pp.audits(s.paperId))[0]).toMatchObject({
      action: 'REOPENED',
      from_status: 'FINALIZED',
      to_status: 'REOPENED',
      reason: 'fix qty',
      user_id: ctx.users.admin.id,
    });
  });

  it('P-RO-2 REOPENED: 409', async () => {
    const s = await ctx.world.newSheet({ status: 'REOPENED' });
    const res = await ctx.pp.api.reopen(s.paperId, { reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.ALREADY_REOPENED);
  });

  it.each(['DRAFT', 'NIGHT_SUBMITTED', 'MORNING_SUBMITTED'])(
    'P-RO-3 %s: 400 Cannot transition',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      const res = await ctx.pp.api.reopen(s.paperId, { reason: 'x' });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(MSG.TRANSITION(status, 'REOPENED'));
    },
  );

  it('P-RO-4 no such paper: 404', async () => {
    expect((await ctx.pp.api.reopen(2147483647, { reason: 'x' })).status).toBe(
      404,
    );
  });

  it.each([
    ['empty', { reason: '' }],
    ['whitespace', { reason: '   ' }],
    ['number', { reason: 5 }],
    ['missing', {}],
    ['1001 characters', { reason: 'x'.repeat(1001) }],
    ['extra field', { reason: 'x', foo: 1 }],
  ])(
    'P-RO-5 invalid reason (%s): 400, paper unchanged',
    async (_label, body) => {
      const s = await ctx.world.newSheet({ status: 'FINALIZED' });
      expect((await ctx.pp.api.reopen(s.paperId, body)).status).toBe(400);
      expect((await ctx.pp.paper(s.paperId)).status).toBe('FINALIZED');
    },
  );

  it('P-RO-6 a reason of 1000 characters (with surrounding spaces) is accepted and stored trimmed', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const reason = 'r'.repeat(1000);
    const res = await ctx.pp.api.reopen(s.paperId, { reason: ` ${reason} ` });
    expect(res.status).toBe(200);
    expect(res.body.paper.reopen_reason).toBe(reason);
  });

  it('P-RO-7 an older FINALIZED paper can be reopened while newer ones stay FINALIZED (no readiness, no chronological rule)', async () => {
    const older = await ctx.world.newSheet({
      saleDate: saleDateOf(0),
      status: 'FINALIZED',
    });
    const newer = await ctx.world.newSheet({
      saleDate: saleDateOf(1),
      status: 'FINALIZED',
    });
    expect(
      (await ctx.pp.api.reopen(older.paperId, { reason: 'x' })).status,
    ).toBe(200);
    expect((await ctx.pp.paper(newer.paperId)).status).toBe('FINALIZED');
  });

  it('P-RO-8 reopen leaves propagation rows untouched', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const row = await ctx.pp.seedOutbox(s.paperId, 'DONE');
    await ctx.pp.api.reopen(s.paperId, { reason: 'x' });
    expect(
      (await ctx.pp.outbox(s.paperId)).map((r) => [r.id, r.status]),
    ).toEqual([[row.id, 'DONE']]);
  });

  it('P-RO-9 EMPLOYEE: 403', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    expect(
      (await ctx.pp.api.reopen(s.paperId, { reason: 'x' }, ctx.pp.tk.emp))
        .status,
    ).toBe(403);
  });

  it('P-RO-10 while REOPENED: delivered quantities and route expenses open; ordered quantities, allocations, direct collections locked (other modules own the rules)', async () => {
    const sc = await ctx.pp.paperScene({ status: 'REOPENED' });
    const delivered = await ctx.api.morning(
      sc.sheetId,
      [m(sc.c, sc.p, 9)],
      await ctx.tokenOf(sc.sheetId),
    );
    expect(delivered.status).toBeLessThan(300);

    const token = await csToken(sc.paperId);
    const expenses = await ctx.call(
      'post',
      `/cash-settlement/${sc.paperId}/route-expenses`,
      ctx.tokens.emp,
      { expenses: [], expectedUpdatedAt: token },
    );
    expect(expenses.status).toBe(200);
    const direct = await ctx.call(
      'post',
      `/cash-settlement/${sc.paperId}/direct-collections`,
      ctx.tokens.emp,
      { directCollections: [], expectedUpdatedAt: await csToken(sc.paperId) },
    );
    expect(direct.status).toBe(400);

    expect(
      (
        await ctx.api.night(
          sc.sheetId,
          [n(sc.c, sc.p, 3)],
          await ctx.tokenOf(sc.sheetId),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await vaApi(ctx).save(
          sc.paperId,
          [al(sc.v, sc.supplier, sc.p, sc.qty)],
          await vaToken(ctx, sc.paperId),
        )
      ).status,
    ).toBe(400);
  });
});

describe('P-RV revert morning', () => {
  const submitted = async (k = 0) => {
    const sc = await ctx.pp.paperScene({ k, status: 'NIGHT_SUBMITTED' });
    await ctx.pp.deliver(sc);
    await ctx.pp.buy(sc);
    expect((await ctx.pp.api.submitMorning(sc.paperId)).status).toBe(200);
    return sc;
  };

  it('P-RV-1 MORNING_SUBMITTED: back to NIGHT_SUBMITTED, morning timestamp cleared, night timestamp kept, audit with the reason', async () => {
    const sc = await submitted();
    const night = new Date('2097-01-01T00:00:00Z');
    await ctx.db.order_paper.update({
      where: { id: sc.paperId },
      data: { night_entry_submitted_at: night },
    });
    const before = await ctx.pp.paper(sc.paperId);
    const res = await ctx.pp.api.revert(sc.paperId, {
      reason: ' wrong delivery ',
    });
    expect(res.status).toBe(200);
    expect(res.body.paper.status).toBe('NIGHT_SUBMITTED');
    expect(res.body.workflow).toEqual(flags('NIGHT_SUBMITTED'));
    const after = await ctx.pp.paper(sc.paperId);
    expect(after.morning_entry_submitted_at).toBeNull();
    expect(after.night_entry_submitted_at?.getTime()).toBe(night.getTime());
    expect(after.updated_at.getTime()).toBeGreaterThan(
      before.updated_at.getTime(),
    );
    expect(
      (await ctx.pp.audits(sc.paperId, 'MORNING_REVERTED'))[0],
    ).toMatchObject({
      from_status: 'MORNING_SUBMITTED',
      to_status: 'NIGHT_SUBMITTED',
      reason: 'wrong delivery',
    });
  });

  it.each(['DRAFT', 'NIGHT_SUBMITTED', 'FINALIZED', 'REOPENED'])(
    'P-RV-2 %s: 400',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      const res = await ctx.pp.api.revert(s.paperId, { reason: 'x' });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(MSG.REVERT_ONLY(status));
    },
  );

  it('P-RV-3 missing paper 404, invalid reason 400, EMPLOYEE 403', async () => {
    const s = await ctx.world.newSheet({ status: 'MORNING_SUBMITTED' });
    expect((await ctx.pp.api.revert(2147483647, { reason: 'x' })).status).toBe(
      404,
    );
    expect((await ctx.pp.api.revert(s.paperId, { reason: '  ' })).status).toBe(
      400,
    );
    expect((await ctx.pp.api.revert(s.paperId, {})).status).toBe(400);
    expect(
      (await ctx.pp.api.revert(s.paperId, { reason: 'x' }, ctx.pp.tk.emp))
        .status,
    ).toBe(403);
    expect((await ctx.pp.paper(s.paperId)).status).toBe('MORNING_SUBMITTED');
  });

  it('P-RV-4 after a revert the full completion checks run again at the next morning submit', async () => {
    const sc = await submitted();
    await ctx.pp.api.revert(sc.paperId, { reason: 'x' });
    await ctx.db.order_sheet_items.updateMany({
      where: { order_sheet_id: sc.sheetId },
      data: { delivered_qty: null },
    });
    const blocked = await ctx.pp.api.submitMorning(sc.paperId);
    expect(blocked.status).toBe(400);
    expect(
      details(blocked).some((d) => d.includes('Delivered quantity missing')),
    ).toBe(true);
    await ctx.pp.deliver(sc);
    expect((await ctx.pp.api.submitMorning(sc.paperId)).status).toBe(200);
  });

  it('P-RV-5 revert has no previous-paper rule', async () => {
    const sc = await submitted();
    await ctx.pp.prev(sc, 'DRAFT');
    expect((await ctx.pp.api.revert(sc.paperId, { reason: 'x' })).status).toBe(
      200,
    );
  });

  it('P-RV-6 after a revert the NIGHT_SUBMITTED surface is open again (direct collections, purchases)', async () => {
    const sc = await submitted();
    await ctx.pp.api.revert(sc.paperId, { reason: 'x' });
    const direct = await ctx.call(
      'post',
      `/cash-settlement/${sc.paperId}/direct-collections`,
      ctx.tokens.emp,
      { directCollections: [], expectedUpdatedAt: await csToken(sc.paperId) },
    );
    expect(direct.status).toBe(200);
    await ctx.pp.buy(sc, 8); // a purchase edit is accepted again
  });
});
