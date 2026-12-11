/**
 * Paper: finalize, additional coverage (second-pass review, P0/P1).
 * Scenarios: N-F1 .. N-F9   (spec: PA-2.6, PA-8.2, PA-8.3, PA-8.4, PA-8.7, PA-8.9, PA-10.7, PA-19.3)
 * N-F10 (a MORNING_SUBMITTED finalize reports no cash warnings) is asserted inside the amended P-F-12.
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
  m,
  MSG,
  ymd,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { setStoredReturn } from '../../../../test/helper/dairy-trays-helpers.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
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

const fin = (id: number) => ctx.pp.api.finalize(id);
const make = async (
  o: { status?: string; prev?: string; supplier?: 'A' | 'B' } = {},
) => {
  const sc = await ctx.pp.paperScene({
    supplier: o.supplier,
    status: o.status ?? 'MORNING_SUBMITTED',
  });
  const previous = await ctx.pp.prev(sc, o.prev ?? 'FINALIZED');
  return { sc, previous };
};
const notReady = (res: { status: number; body: any }) => {
  expect(res.status).toBe(400);
  expect(res.body.message).toBe(MSG.FINALIZE_NOT_READY);
  return details(res);
};
const transfers = (paperId: number) =>
  ctx.db.distributor_transfer.findMany({ where: { order_paper_id: paperId } });

describe('N-F1 / N-F2 re-finalize of a REOPENED paper', () => {
  it('N-F1 the distributor transfers are rebuilt from the corrected delivered quantity, and a zero delivery removes the row (PA-8.7.2)', async () => {
    const { sc } = await make({ supplier: 'B' });
    await ctx.pp.addRule(ctx.world.distB, ctx.world.distA);
    expect((await fin(sc.paperId)).status).toBe(200);
    expect(Number((await transfers(sc.paperId))[0].transfer_qty)).toBe(10);

    expect(
      (await ctx.pp.api.reopen(sc.paperId, { reason: 'fix' })).status,
    ).toBe(200);
    await ctx.seedMorning(sc.sheet, [m(sc.c, sc.p, 4)]);
    expect((await fin(sc.paperId)).status).toBe(200);
    const after = await transfers(sc.paperId);
    expect(after).toHaveLength(1);
    expect(Number(after[0].transfer_qty)).toBe(4);

    expect(
      (await ctx.pp.api.reopen(sc.paperId, { reason: 'fix again' })).status,
    ).toBe(200);
    await ctx.seedMorning(sc.sheet, [m(sc.c, sc.p, 0)]);
    expect((await fin(sc.paperId)).status).toBe(200);
    expect(await transfers(sc.paperId)).toHaveLength(0);
  });

  it('N-F2 reopened_at and reopen_reason stay on the row after re-finalize; the first finalize time is only in the audit log (PA-2.6)', async () => {
    const { sc } = await make();
    expect((await fin(sc.paperId)).status).toBe(200);
    expect(
      (await ctx.pp.api.reopen(sc.paperId, { reason: 'fix qty' })).status,
    ).toBe(200);
    expect((await fin(sc.paperId)).status).toBe(200);

    const p = await ctx.pp.paper(sc.paperId);
    expect(p.status).toBe('FINALIZED');
    expect(p.reopen_reason).toBe('fix qty');
    expect(p.reopened_at).not.toBeNull();
    const audits = await ctx.pp.audits(sc.paperId, 'FINALIZED');
    expect(audits).toHaveLength(2);
    expect(audits[0].created_at.getTime()).toBeLessThan(
      audits[1].created_at.getTime(),
    );
    expect(p.finalized_at!.getTime()).toBeGreaterThanOrEqual(
      audits[1].created_at.getTime() - 5_000,
    );
  });
});

describe('N-F3 PA-8.3: on a REOPENED paper every completion check except Vehicle Allocation and Cash still blocks', () => {
  type Case = [string, () => Promise<(d: string[]) => boolean>];
  const reopened = async (tray = false) => {
    const sc = await ctx.pp.paperScene({ status: 'REOPENED', tray });
    await ctx.pp.prev(sc);
    return sc;
  };
  const CASES: Case[] = [
    [
      'a negative delivered quantity (Orders sanity gate, seam: chk_osi_qty)',
      async () => {
        const sc = await reopened();
        vi.spyOn(
          ctx.app.get(OrdersValidationService, { strict: false }),
          'validateQuantitySanity',
        ).mockImplementation(async (sheetId) => {
          if (sheetId === sc.sheetId) {
            throw new BadRequestException('Negative quantities not allowed: X');
          }
        });
        return (d) =>
          d.some(
            (x) =>
              x.startsWith(`Sheet "${sc.group.name}": `) &&
              x.includes('Negative quantities not allowed'),
          );
      },
    ],
    [
      'a negative morning collection (seam: chk_cc_nonneg)',
      async () => {
        const sc = await reopened();
        vi.spyOn(
          ctx.app.get(CollectionsValidationService, { strict: false }),
          'validateMorningCollections',
        ).mockImplementation(async (sheetId) => {
          if (sheetId === sc.sheetId) {
            throw new BadRequestException(
              'Cheque collection cannot be negative',
            );
          }
        });
        return (d) =>
          d.some(
            (x) =>
              x.startsWith(`Sheet "${sc.group.name}": `) &&
              x.includes('Cheque collection cannot be negative'),
          );
      },
    ],
    [
      'a missing purchase',
      async () => {
        const sc = await reopened();
        await ctx.db.purchase_entry.deleteMany({
          where: { purchase_paper: { order_paper_id: sc.paperId } },
        });
        return (d) => d.some((x) => x.startsWith('Purchase missing: '));
      },
    ],
    [
      'a missing dairy tray header',
      async () => {
        const sc = await reopened();
        await ctx.db.dairy_tray_paper.delete({
          where: { order_paper_id: sc.paperId },
        });
        return (d) =>
          d.includes(
            'Dairy tray tracking has not been generated for this paper',
          );
      },
    ],
    [
      'a stored dairy return above its balance',
      async () => {
        const sc = await reopened(true);
        await setStoredReturn(
          ctx,
          sc.paperId,
          sc.v,
          ctx.world.brandTray.trayTypeId!,
          15,
        );
        return (d) =>
          d.some((x) =>
            /returned exceeds the outstanding balance of 10/.test(x),
          );
      },
    ],
  ];

  it.each(CASES)(
    'N-F3 %s: 400 "Finalization is not ready"',
    async (_label, setup) => {
      const matches = await setup();
      const paperId = (
        await ctx.db.order_paper.findFirstOrThrow({
          where: {
            status: 'REOPENED',
            sale_date: { gte: new Date('2090-01-01') },
          },
          orderBy: { id: 'desc' },
        })
      ).id;
      const d = notReady(await fin(paperId));
      expect(matches(d)).toBe(true);
      expect((await ctx.pp.paper(paperId)).status).toBe('REOPENED');
    },
  );

  it('N-F3 a missing transfer rule on a REOPENED paper: every pair is listed', async () => {
    const pair = await ctx.pp.pairScene({ status: 'REOPENED' });
    await ctx.pp.prev(pair);
    const d = notReady(await fin(pair.paperId));
    expect(d).toContain(
      MSG.transferRule(ctx.world.distB.name, ctx.world.distA.name),
    );
    expect(d).toContain(
      MSG.transferRule(ctx.world.distA.name, ctx.world.distB.name),
    );
  });
});

describe('N-F4 / N-F5 REOPENED: cash is a warning; readiness agrees with the real action', () => {
  it('N-F4 a deposit above the available cash finalizes with a "Cash settlement: Bank deposit..." warning (PA-8.9)', async () => {
    const { sc } = await make({ status: 'REOPENED' });
    const bank = await ctx.pp.addBank();
    await ctx.db.cash_bank_deposit.create({
      data: { order_paper_id: sc.paperId, bank_id: bank.id, note_100: 1 },
    });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(200);
    expect(
      res.body.warnings.some(
        (w: string) =>
          w.startsWith('Cash settlement: Bank deposit') ||
          w.startsWith('Cash settlement: Bank deposits'),
      ),
    ).toBe(true);
    const audit = (await ctx.pp.audits(sc.paperId, 'FINALIZED'))[0];
    expect((audit.details as any).warnings).toEqual(res.body.warnings);
  });

  it('N-F5 REOPENED readiness: the previous-paper block is listed first and equals the real 409 (PA-19.3)', async () => {
    const { sc, previous } = await make({
      status: 'REOPENED',
      prev: 'NIGHT_SUBMITTED',
    });
    const dry = await ctx.pp.api.readiness(sc.paperId);
    const real = await fin(sc.paperId);
    expect(real.status).toBe(409);
    expect(real.body.message).toBe(
      MSG.PREV_NOT_FINALIZED(ymd(previous.saleDate), 'NIGHT_SUBMITTED'),
    );
    expect(dry.body).toMatchObject({ action: 'FINALIZE', ready: false });
    expect(dry.body.problems[0]).toBe(real.body.message);
  });
});

describe('N-F6 .. N-F9 previous-paper and supersede boundaries', () => {
  it.each(['MORNING_SUBMITTED', 'REOPENED'])(
    'N-F6 previous paper %s is not FINALIZED: 409 naming its status (PA-8.2)',
    async (prevStatus) => {
      const { sc, previous } = await make({ prev: prevStatus });
      const res = await fin(sc.paperId);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        MSG.PREV_NOT_FINALIZED(ymd(previous.saleDate), prevStatus),
      );
      expect((await ctx.pp.paper(sc.paperId)).status).toBe('MORNING_SUBMITTED');
    },
  );

  it('N-F7 previous paper not FINALIZED AND carrying a FAILED row: the "not finalized" 409 is the one reported (PA-8.1 order: PA-8.2 then PA-8.4)', async () => {
    const { sc, previous } = await make({ prev: 'NIGHT_SUBMITTED' });
    await ctx.pp.seedOutbox(previous.paperId, 'FAILED', { error: 'x' });
    const res = await fin(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      MSG.PREV_NOT_FINALIZED(ymd(previous.saleDate), 'NIGHT_SUBMITTED'),
    );
  });

  it('N-F8 an inactive transfer rule counts as missing (finalize of a MORNING_SUBMITTED paper)', async () => {
    const pair = await ctx.pp.pairScene({ status: 'MORNING_SUBMITTED' });
    await ctx.pp.prev(pair);
    await ctx.pp.addRule(ctx.world.distB, ctx.world.distA);
    const other = await ctx.pp.addRule(ctx.world.distA, ctx.world.distB);
    expect((await ctx.pp.api.readiness(pair.paperId)).body.ready).toBe(true);
    await ctx.db.distributor_transfer_rule.update({
      where: { id: other.id },
      data: { is_active: false },
    });
    const d = notReady(await fin(pair.paperId));
    expect(d).toContain(
      MSG.transferRule(ctx.world.distA.name, ctx.world.distB.name),
    );
    expect(d).not.toContain(
      MSG.transferRule(ctx.world.distB.name, ctx.world.distA.name),
    );
  });

  it('N-F9 supersede is scoped to ONE paper: a DONE row of the same type on another paper leaves a FAILED row alone (PA-10.7)', async () => {
    const a = await ctx.world.newSheet({ status: 'FINALIZED' });
    const b = await ctx.world.newSheet({ status: 'FINALIZED' });
    const failed = await ctx.pp.seedOutbox(a.paperId, 'FAILED', { error: 'x' });
    const other = await ctx.pp.seedOutbox(b.paperId, 'PROCESSING');
    await ctx.app
      .get(PropagationOutboxRepository, { strict: false })
      .markDone(other.id);
    expect(
      (
        await ctx.db.propagation_outbox.findUniqueOrThrow({
          where: { id: failed.id },
        })
      ).status,
    ).toBe('FAILED');
  });
});
