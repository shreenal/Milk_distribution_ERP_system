/**
 * Paper: night submit.
 * Scenarios: P-NS-1 .. P-NS-16   (spec: PA-2.2, PA-6, PA-11.6, PA-17.2)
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
  MSG,
  n,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { OrdersValidationService } from '../orders/services/orders-validation.service.js';
import { CollectionsValidationService } from '../collections/services/collections-validation.service.js';
import { BadRequestException } from '@nestjs/common';

vi.setConfig({ testTimeout: 30_000 });

let ctx: PaperCtx;
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => ctx.pp.cleanup());

const submit = (id: number) => ctx.pp.api.submitNight(id);
const notReady = (res: { status: number; body: any }) => {
  expect(res.status).toBe(400);
  expect(res.body.message).toBe(MSG.NIGHT_NOT_READY);
  return details(res);
};

describe('P-NS outcome and workflow', () => {
  it('P-NS-1 all gates pass: NIGHT_SUBMITTED, timestamp set, audit row, updated_at advanced, status 200', async () => {
    const sc = await ctx.pp.paperScene();
    const before = await ctx.pp.paper(sc.paperId);
    const res = await submit(sc.paperId);
    expect(res.status).toBe(200);
    expect(res.body.paper.status).toBe('NIGHT_SUBMITTED');
    expect(res.body.workflow).toEqual(flags('NIGHT_SUBMITTED'));
    expect(res.body.paper.night_entry_submitted_at).not.toBeNull();
    const after = await ctx.pp.paper(sc.paperId);
    expect(after.updated_at.getTime()).toBeGreaterThan(
      before.updated_at.getTime(),
    );
    const rows = await ctx.pp.audits(sc.paperId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'NIGHT_SUBMITTED',
      from_status: 'DRAFT',
      to_status: 'NIGHT_SUBMITTED',
      user_id: ctx.users.emp.id,
    });
  });

  it.each(['NIGHT_SUBMITTED', 'MORNING_SUBMITTED', 'FINALIZED', 'REOPENED'])(
    'P-NS-2 paper %s: 409 already submitted',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      const res = await submit(s.paperId);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe(MSG.NIGHT_DONE(status));
      expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
    },
  );

  it('P-NS-3 no such paper: 404', async () => {
    expect((await submit(2147483647)).status).toBe(404);
  });

  it('P-NS-15 a body sent to the bodyless endpoint is ignored', async () => {
    const sc = await ctx.pp.paperScene();
    const res = await ctx.call(
      'post',
      `/papers/${sc.paperId}/submit-night`,
      ctx.tokens.emp,
      { foo: 'bar' },
    );
    expect(res.status).toBe(200);
  });

  it('P-NS-16 after night submit, ordered quantities are locked in Orders (400)', async () => {
    const sc = await ctx.pp.paperScene();
    expect((await submit(sc.paperId)).status).toBe(200);
    const res = await ctx.api.night(
      sc.sheetId,
      [n(sc.c, sc.p, 3)],
      await ctx.tokenOf(sc.sheetId),
    );
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      'Cannot edit night entries when paper is NIGHT_SUBMITTED. Allowed status: DRAFT',
    );
  });
});

describe('P-NS readiness checks', () => {
  it('P-NS-4 an active, unmarked sheet with no lines: 400, details name the sheet', async () => {
    const s = await ctx.world.newSheet();
    const d = notReady(await submit(s.paperId));
    expect(
      d.some((x) => x.includes(s.group.name) && x.includes('No orders')),
    ).toBe(true);
    expect((await ctx.pp.paper(s.paperId)).status).toBe('DRAFT');
  });

  it('P-NS-5 blank or all-zero lines do not count as an order', async () => {
    const s = await ctx.world.scene({ products: [{}], clients: 1 });
    await ctx.seedNight(s.sheet, [n(s.clients[0], s.products[0], 5)]);
    await ctx.seedNight(s.sheet, [n(s.clients[0], s.products[0], 0)]);
    const d = notReady(await submit(s.sheet.paperId));
    expect(d.some((x) => x.includes(s.group.name))).toBe(true);
  });

  it('P-NS-6 a marked sheet with no lines passes the Orders check (whole paper submits)', async () => {
    const s = await ctx.world.newSheet();
    await ctx.db.order_sheet.update({
      where: { id: s.sheetId },
      data: { no_operation: true },
    });
    expect((await submit(s.paperId)).status).toBe(200);
  });

  it('P-NS-7 a deactivated group whose sheet has no line passes the Orders check', async () => {
    const s = await ctx.world.newSheet();
    await ctx.db.master_group.update({
      where: { id: s.group.id },
      data: { is_active: false },
    });
    expect((await submit(s.paperId)).status).toBe(200);
  });

  it('P-NS-8 a deactivated group whose sheet has lines (all zero) is checked like any other: 400', async () => {
    const s = await ctx.world.scene({ products: [{}], clients: 1 });
    await ctx.seedNight(s.sheet, [n(s.clients[0], s.products[0], 5)]);
    await ctx.seedNight(s.sheet, [n(s.clients[0], s.products[0], 0)]);
    await ctx.db.master_group.update({
      where: { id: s.group.id },
      data: { is_active: false },
    });
    notReady(await submit(s.sheet.paperId));
  });

  it('P-NS-9 a negative night amount: 400, detail prefixed with the sheet name (seam: chk_cc_nonneg)', async () => {
    const sc = await ctx.pp.paperScene();
    vi.spyOn(
      ctx.app.get(CollectionsValidationService, { strict: false }),
      'validateNightCollections',
    ).mockImplementation(async (sheetId) => {
      if (sheetId === sc.sheetId) {
        throw new BadRequestException(
          'Office cash collection cannot be negative',
        );
      }
    });
    const d = notReady(await submit(sc.paperId));
    expect(d.some((x) => x.startsWith(`Sheet "${sc.group.name}": `))).toBe(
      true,
    );
  });

  it('P-NS-10 Vehicle Allocation NIGHT gate fails (demand without allocation): 400 with the coverage detail', async () => {
    const sc = await ctx.pp.paperScene({ alloc: false });
    const d = notReady(await submit(sc.paperId));
    expect(d.some((x) => /required 10, allocated 0/.test(x))).toBe(true);
  });

  it('P-NS-11 several sheets and modules failing: one 400, every problem listed once', async () => {
    const sc = await ctx.pp.paperScene({ alloc: false });
    const empty = await ctx.pp.addEmptySheet(sc.paperId);
    vi.spyOn(
      ctx.app.get(CollectionsValidationService, { strict: false }),
      'validateNightCollections',
    ).mockImplementation(async (sheetId) => {
      if (sheetId === sc.sheetId) {
        throw new BadRequestException(
          'Office cash collection cannot be negative',
        );
      }
    });
    const d = notReady(await submit(sc.paperId));
    expect(
      d.some((x) => x.includes(empty.group.name) && x.includes('No orders')),
    ).toBe(true);
    expect(d.some((x) => x.startsWith(`Sheet "${sc.group.name}": `))).toBe(
      true,
    );
    expect(d.some((x) => /required 10, allocated 0/.test(x))).toBe(true);
    expect(new Set(d).size).toBe(d.length);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('DRAFT');
    expect(await ctx.pp.audits(sc.paperId)).toHaveLength(0);
  });

  it('P-NS-12 a sheet that orders less than one tray (or only non-tray products) is NOT blocked, and has no tray ledger line', async () => {
    const sc = await ctx.pp.paperScene({ tray: true, qty: 0.4 });
    expect((await submit(sc.paperId)).status).toBe(200);
    expect(await ctx.trayRows(sc.sheetId)).toHaveLength(0);
  });

  it('P-NS-13 every sheet marked no-operation: the paper submits', async () => {
    const a = await ctx.world.newSheet();
    const b = await ctx.pp.addEmptySheet(a.paperId);
    expect(
      (
        await ctx.pp.api.noOp(a.paperId, {
          sheetIds: [a.sheetId, b.sheetId],
          noOperation: true,
        })
      ).status,
    ).toBe(200);
    const res = await submit(a.paperId);
    expect(res.status).toBe(200);
    expect(res.body.paper.status).toBe('NIGHT_SUBMITTED');
  });

  it('P-NS-14 a non-HTTP error in a collector fails the request at once (masked 500), nothing saved (seam)', async () => {
    const sc = await ctx.pp.paperScene();
    const svc = ctx.app.get(OrdersValidationService, { strict: false });
    vi.spyOn(svc, 'validateNightEntriesComplete').mockRejectedValue(
      new Error('secret internal detail'),
    );
    const res = await submit(sc.paperId);
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Internal server error');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
    expect(res.body.requestId).toBeTruthy();
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('DRAFT');
    expect(await ctx.pp.audits(sc.paperId)).toHaveLength(0);
  });
});
