/**
 * Paper: finalize.
 * Scenarios: P-F-1 .. P-F-25   (spec: PA-4.10, PA-8, PA-10.7, PA-19.3, PA-20.2)
 * P-AU-8 (finalize warnings are written into the audit entry) is asserted inside P-F-15.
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
  saleDateOf,
  ymd,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import {
  allocRow,
  setAllocQty,
} from '../../../../test/helper/purchase-helpers.js';
import { PaperRepository } from './paper.repository.js';
import { DistributorTransferPropagationService } from '../distributor-transfer/services/distributor-transfer-propagation.service.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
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

const fin = (id: number) => ctx.pp.api.finalize(id);
type MakeOpts = {
  status?: string;
  prev?: string | null;
  gap?: number;
  supplier?: 'A' | 'B';
  k?: number;
};
/** A paper in `status` (default MORNING_SUBMITTED, everything valid) with a previous paper (default FINALIZED). */
const make = async (o: MakeOpts = {}) => {
  const sc = await ctx.pp.paperScene({
    k: o.k ?? 0,
    supplier: o.supplier,
    status: o.status ?? 'MORNING_SUBMITTED',
  });
  const previous =
    o.prev === null
      ? null
      : await ctx.pp.prev(sc, o.prev ?? 'FINALIZED', o.gap ?? 1);
  return { sc, previous };
};
const notReady = (res: { status: number; body: any }) => {
  expect(res.status).toBe(400);
  expect(res.body.message).toBe(MSG.FINALIZE_NOT_READY);
  return details(res);
};

describe('P-F success from MORNING_SUBMITTED', () => {
  it('P-F-1 finalizes: FINALIZED, propagation IN_PROGRESS, warnings [], two outbox rows in order, transfers rebuilt, audit', async () => {
    const { sc } = await make({ supplier: 'B' });
    await ctx.pp.addRule(ctx.world.distB, ctx.world.distA);
    const before = await ctx.pp.paper(sc.paperId);
    const res = await fin(sc.paperId);
    expect(res.status).toBe(200);
    expect(res.body.paper.status).toBe('FINALIZED');
    expect(res.body.workflow).toEqual(flags('FINALIZED'));
    expect(res.body.paper.finalized_at).not.toBeNull();
    expect(res.body.warnings).toEqual([]);
    expect(res.body.blockedBy).toBeNull();
    expect(res.body.propagation).toMatchObject({
      status: 'IN_PROGRESS',
      pending: 2,
      failed: 0,
    });

    const rows = await ctx.pp.outbox(sc.paperId);
    expect(rows.map((r) => [r.type, r.status])).toEqual([
      ['CLIENT_TRAYS_FORWARD', 'PENDING'],
      ['DAIRY_TRAYS_FORWARD', 'PENDING'],
    ]);
    const transfers = await ctx.db.distributor_transfer.findMany({
      where: { order_paper_id: sc.paperId },
    });
    expect(transfers).toHaveLength(1);
    expect(transfers[0]).toMatchObject({
      supplier_distributor_id: ctx.world.distB.id,
      owner_distributor_id: ctx.world.distA.id,
      product_id: sc.p.id,
    });
    expect(Number(transfers[0].transfer_qty)).toBe(10);

    expect(
      (await ctx.pp.paper(sc.paperId)).updated_at.getTime(),
    ).toBeGreaterThan(before.updated_at.getTime());
    const audit = await ctx.pp.audits(sc.paperId, 'FINALIZED');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      from_status: 'MORNING_SUBMITTED',
      to_status: 'FINALIZED',
      user_id: ctx.users.admin.id,
    });
  });

  it('P-F-24 right after finalize the propagation endpoint reports the true state (IN_PROGRESS)', async () => {
    const { sc } = await make();
    await fin(sc.paperId);
    const res = await ctx.pp.api.propagation(sc.paperId);
    expect(res.body).toMatchObject({ status: 'IN_PROGRESS', pending: 2 });
  });

  it('P-F-12 finalizing a MORNING_SUBMITTED paper does NOT re-run the Orders, Purchase, Dairy or Cash gates', async () => {
    const { sc } = await make();
    await ctx.db.order_sheet_items.updateMany({
      where: { order_sheet_id: sc.sheetId },
      data: { delivered_qty: null },
    });
    await ctx.db.purchase_entry.deleteMany({
      where: { purchase_paper: { order_paper_id: sc.paperId } },
    });
    await ctx.db.dairy_tray_paper.delete({
      where: { order_paper_id: sc.paperId },
    });
    await ctx.pp.seedCollection(sc.sheetId, sc.c.id, { cash_collection: 100 });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(200);
    // N-F10: the Cash gate/warnings belong to REOPENED only (PA-8.3, PA-8.9)
    expect(res.body.warnings).toEqual([]);
  });

  it('P-F-6 the first paper ever has no predecessor check (seam: repository reports none)', async () => {
    const { sc } = await make({ prev: null });
    vi.spyOn(
      ctx.app.get(PaperRepository, { strict: false }),
      'findPreviousPaper',
    ).mockResolvedValue(null);
    expect((await fin(sc.paperId)).status).toBe(200);
  });

  it('P-F-21 a backfilled paper can be finalized although a LATER paper is already FINALIZED (nearest earlier is checked only)', async () => {
    const { sc } = await make();
    await ctx.world.newSheet({
      saleDate: saleDateOf(sc.k + 1),
      status: 'FINALIZED',
    });
    expect((await fin(sc.paperId)).status).toBe(200);
    expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(2);
  });
});

describe('P-F status and previous-paper rules', () => {
  it('P-F-2 FINALIZED: 409', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const res = await fin(s.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.ALREADY_FINALIZED);
  });

  it.each(['DRAFT', 'NIGHT_SUBMITTED'])(
    'P-F-3 %s: 400 Cannot transition',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      const res = await fin(s.paperId);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(MSG.TRANSITION(status, 'FINALIZED'));
    },
  );

  it('P-F-4 no such paper: 404', async () => {
    expect((await fin(2147483647)).status).toBe(404);
  });

  it('P-F-5 the nearest earlier paper (across a date gap) is not FINALIZED: 409 naming its date', async () => {
    const { sc, previous } = await make({ prev: 'NIGHT_SUBMITTED', gap: 3 });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      MSG.PREV_NOT_FINALIZED(ymd(previous!.saleDate), 'NIGHT_SUBMITTED'),
    );
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('MORNING_SUBMITTED');
    expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(0);
  });

  it('P-F-23 a stray DRAFT earlier paper blocks the finalize of a later one', async () => {
    const { sc, previous } = await make({ prev: 'DRAFT' });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      MSG.PREV_NOT_FINALIZED(ymd(previous!.saleDate), 'DRAFT'),
    );
  });

  it('P-F-7 a FAILED outbox row on the previous paper blocks: 409', async () => {
    const { sc, previous } = await make();
    await ctx.pp.seedOutbox(previous!.paperId, 'FAILED', { error: 'x' });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      MSG.PREV_PROP_FAILED(ymd(previous!.saleDate)),
    );
  });

  it.each(['PENDING', 'PROCESSING', 'DISMISSED'])(
    'P-F-8 only %s rows on the previous paper do not block',
    async (status) => {
      const { sc, previous } = await make();
      await ctx.pp.seedOutbox(previous!.paperId, status);
      expect((await fin(sc.paperId)).status).toBe(200);
    },
  );

  it('P-F-9a a FAILED row that was dismissed stops blocking', async () => {
    const { sc, previous } = await make();
    await ctx.pp.seedOutbox(previous!.paperId, 'FAILED');
    expect(
      (await ctx.pp.api.dismiss(previous!.paperId, { reason: 'accepted' }))
        .status,
    ).toBe(200);
    expect((await fin(sc.paperId)).status).toBe(200);
  });

  it('P-F-9b a FAILED row that was retried and then completed stops blocking', async () => {
    const { sc, previous } = await make();
    const row = await ctx.pp.seedOutbox(previous!.paperId, 'FAILED');
    expect((await ctx.pp.api.retry(previous!.paperId)).body).toMatchObject({
      requeued: 1,
    });
    await ctx.app
      .get(PropagationOutboxRepository, { strict: false })
      .markDone(row.id);
    expect((await fin(sc.paperId)).status).toBe(200);
  });

  it('P-F-10 a failure on a paper OLDER than the previous one blocks nothing and stays visible in the problems list', async () => {
    const { sc } = await make();
    const older = await ctx.world.newSheet({
      saleDate: saleDateOf(sc.k - 3),
      status: 'FINALIZED',
    });
    const row = await ctx.pp.seedOutbox(older.paperId, 'FAILED');
    expect((await fin(sc.paperId)).status).toBe(200);
    const problems = await ctx.pp.api.problems();
    expect(problems.body.some((r: any) => r.id === row.id)).toBe(true);
  });

  it('P-F-17 REOPENED: the previous-paper rule applies too (409)', async () => {
    const { sc } = await make({ status: 'REOPENED', prev: 'DRAFT' });
    expect((await fin(sc.paperId)).status).toBe(409);
  });

  it('P-F-19 EMPLOYEE: 403', async () => {
    const { sc } = await make();
    expect((await ctx.pp.api.finalize(sc.paperId, ctx.pp.tk.emp)).status).toBe(
      403,
    );
  });
});

describe('P-F checks', () => {
  it('P-F-11 MORNING_SUBMITTED: missing transfer rules and a negative admin collection are reported together', async () => {
    const pair = await ctx.pp.pairScene({ status: 'MORNING_SUBMITTED' });
    await ctx.pp.prev(pair);
    vi.spyOn(
      ctx.app.get(CollectionsValidationService, { strict: false }),
      'validateAdminCollections',
    ).mockImplementation(async (sheetId) => {
      if (sheetId === pair.sheetId) {
        throw new BadRequestException('Online collection cannot be negative');
      }
    });
    const d = notReady(await fin(pair.paperId));
    expect(d).toContain(
      MSG.transferRule(ctx.world.distB.name, ctx.world.distA.name),
    );
    expect(d).toContain(
      MSG.transferRule(ctx.world.distA.name, ctx.world.distB.name),
    );
    expect(d.some((x) => x.startsWith(`Sheet "${pair.group.name}": `))).toBe(
      true,
    );
    expect(d).toHaveLength(3);
    expect((await ctx.pp.paper(pair.paperId)).status).toBe('MORNING_SUBMITTED');
  });

  it('P-F-13 REOPENED, valid corrections: finalizes, finalized_at is overwritten, a PENDING job is reused (no duplicate)', async () => {
    const { sc } = await make({ status: 'REOPENED' });
    await ctx.db.order_paper.update({
      where: { id: sc.paperId },
      data: { finalized_at: new Date('2020-01-01T00:00:00Z') },
    });
    await ctx.pp.seedOutbox(sc.paperId, 'PENDING', {
      type: 'CLIENT_TRAYS_FORWARD',
    });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(200);
    expect(new Date(res.body.paper.finalized_at).getTime()).toBeGreaterThan(
      new Date('2020-01-01').getTime(),
    );
    const rows = await ctx.pp.outbox(sc.paperId);
    expect(
      rows.filter(
        (r) => r.type === 'CLIENT_TRAYS_FORWARD' && r.status === 'PENDING',
      ),
    ).toHaveLength(1);
    expect(
      rows.filter(
        (r) => r.type === 'DAIRY_TRAYS_FORWARD' && r.status === 'PENDING',
      ),
    ).toHaveLength(1);
    expect((await ctx.pp.audits(sc.paperId, 'FINALIZED'))[0]).toMatchObject({
      from_status: 'REOPENED',
      to_status: 'FINALIZED',
    });
  });

  it('P-F-14a REOPENED: a missing delivered quantity blocks (completion checks run again)', async () => {
    const { sc } = await make({ status: 'REOPENED' });
    await ctx.db.order_sheet_items.updateMany({
      where: { order_sheet_id: sc.sheetId },
      data: { delivered_qty: null },
    });
    const d = notReady(await fin(sc.paperId));
    expect(d.some((x) => x.includes('Delivered quantity missing'))).toBe(true);
  });

  it('P-F-14b REOPENED: a stale purchase blocks', async () => {
    const { sc } = await make({ status: 'REOPENED' });
    const row = await allocRow(ctx, sc.paperId, sc.v.id, sc.p.id);
    await setAllocQty(ctx, row!.id, 5);
    const d = notReady(await fin(sc.paperId));
    expect(
      d.some((x) => x.startsWith('Stale (allocation changed since saved): ')),
    ).toBe(true);
  });

  it('P-F-15 / P-AU-8 REOPENED with a route mismatch: finalizes, "Cash settlement: ..." warnings returned and stored in the audit entry', async () => {
    const { sc } = await make({ status: 'REOPENED' });
    await ctx.pp.seedCollection(sc.sheetId, sc.c.id, { cash_collection: 100 });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(200);
    expect(res.body.warnings.length).toBeGreaterThan(0);
    expect(
      res.body.warnings.every((w: string) => w.startsWith('Cash settlement: ')),
    ).toBe(true);
    expect(
      res.body.warnings.some((w: string) =>
        w.includes(`Route ${sc.group.name} cash mismatch`),
      ),
    ).toBe(true);
    const audit = (await ctx.pp.audits(sc.paperId, 'FINALIZED'))[0];
    expect((audit.details as any).warnings).toEqual(res.body.warnings);
  });

  it('P-F-16 REOPENED: the Vehicle Allocation gate is not called (a coverage mismatch does not block)', async () => {
    const { sc } = await make({ status: 'REOPENED' });
    await ctx.db.order_sheet_items.updateMany({
      where: { order_sheet_id: sc.sheetId },
      data: { ordered_qty: 20 },
    });
    expect((await fin(sc.paperId)).status).toBe(200);
  });

  it('P-F-18 a failing distributor-transfer step rolls everything back: status unchanged, no outbox rows, no audit (seam)', async () => {
    const { sc } = await make();
    vi.spyOn(
      ctx.app.get(DistributorTransferPropagationService, { strict: false }),
      'propagate',
    ).mockRejectedValue(new Error('boom'));
    const res = await fin(sc.paperId);
    expect(res.status).toBe(500);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('MORNING_SUBMITTED');
    expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(0);
    expect(await ctx.pp.audits(sc.paperId, 'FINALIZED')).toHaveLength(0);
  });

  it('P-F-20 two admins click together: one 200, the other 409; one audit row, one set of outbox rows', async () => {
    const { sc } = await make();
    const [a, b] = await Promise.all([fin(sc.paperId), fin(sc.paperId)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await ctx.pp.audits(sc.paperId, 'FINALIZED')).toHaveLength(1);
    expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(2);
  });

  it('P-F-25 readiness and finalize agree: ready <=> the finalize passes; the problems are the same', async () => {
    const good = await make();
    const readyRes = await ctx.pp.api.readiness(good.sc.paperId);
    expect(readyRes.body).toMatchObject({
      action: 'FINALIZE',
      ready: true,
      problems: [],
    });
    expect((await fin(good.sc.paperId)).status).toBe(200);

    await ctx.pp.cleanup();
    const pair = await ctx.pp.pairScene({ status: 'MORNING_SUBMITTED' });
    await ctx.pp.prev(pair);
    const readiness = await ctx.pp.api.readiness(pair.paperId);
    expect(readiness.body.ready).toBe(false);
    const d = notReady(await fin(pair.paperId));
    expect(readiness.body.problems).toEqual(d);
  });

  // The failure of a later paper's propagation needs the real queue worker (relay and processor are stubbed in the harness).
  it.todo(
    'P-F-22 backfill: a later paper whose return exceeds the refreshed balance makes the forward job FAILED (needs the queue worker; see coverage map)',
  );
});
