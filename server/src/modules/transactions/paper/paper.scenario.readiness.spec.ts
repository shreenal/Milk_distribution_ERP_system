/**
 * Paper: readiness (dry run).
 * Scenarios: P-RD-1 .. P-RD-11   (spec: PA-6.4, PA-8.2, PA-8.3, PA-8.9, PA-19, PA-13.2)
 *
 * Seams: P-RD-9 spies on OrdersValidationService to force identical failures on two sheets;
 *        P-RD-11 is a concurrency smoke test (no deterministic seam, see coverage map).
 */
import { BadRequestException } from '@nestjs/common';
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
  MSG,
  n,
  ymd,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { puApi, puToken } from '../../../../test/helper/purchase-helpers.js';
import { OrdersValidationService } from '../orders/services/orders-validation.service.js';
import { CollectionsValidationService } from '../collections/services/collections-validation.service.js';

vi.setConfig({ testTimeout: 30_000 });

const MISSING = 2147483647;

let ctx: PaperCtx;
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => ctx.pp.cleanup());

const readiness = (id: number | string) => ctx.pp.api.readiness(id);

describe('P-RD DRAFT (SUBMIT_NIGHT)', () => {
  it('P-RD-1a a DRAFT paper that passes: action SUBMIT_NIGHT, ready, nothing listed', async () => {
    const sc = await ctx.pp.paperScene();
    const res = await readiness(sc.paperId);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      paperId: sc.paperId,
      status: 'DRAFT',
      action: 'SUBMIT_NIGHT',
      ready: true,
      problems: [],
      problemItems: [],
      warnings: [],
      requiredActions: [],
    });
  });

  it('P-RD-1b a failing DRAFT paper: problems are exactly what submit-night would return (same order, same text)', async () => {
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

    const res = await readiness(sc.paperId);
    expect(res.body).toMatchObject({ action: 'SUBMIT_NIGHT', ready: false });
    expect(res.body.problems.length).toBeGreaterThanOrEqual(3);
    expect(
      res.body.problems.some((x: string) => x.includes(empty.group.name)),
    ).toBe(true);

    const real = await ctx.pp.api.submitNight(sc.paperId);
    expect(real.status).toBe(400);
    expect(res.body.problems).toEqual(details(real));
  });

  it('P-RD-2a no allocation and no sign-off in DRAFT: a warning, never a problem, requiredActions stays []', async () => {
    // a paper whose only sheet is marked no-operation passes every gate, so the warning alone is visible
    const s = await ctx.world.newSheet();
    expect(
      (
        await ctx.pp.api.noOp(s.paperId, {
          sheetIds: [s.sheetId],
          noOperation: true,
        })
      ).status,
    ).toBe(200);
    const res = await readiness(s.paperId);
    expect(res.body).toMatchObject({
      action: 'SUBMIT_NIGHT',
      ready: true,
      problems: [],
      warnings: [MSG.ZERO_ALLOC_DRAFT],
      requiredActions: [],
    });
  });

  it('P-RD-2b the warning also appears next to real problems and does not change them', async () => {
    const sc = await ctx.pp.paperScene({ alloc: false });
    const res = await readiness(sc.paperId);
    expect(res.body.warnings).toEqual([MSG.ZERO_ALLOC_DRAFT]);
    expect(res.body.ready).toBe(false);
    expect(res.body.requiredActions).toEqual([]);
  });
});

describe('P-RD NIGHT_SUBMITTED (SUBMIT_MORNING)', () => {
  it('P-RD-3 no allocation and no sign-off: requiredActions [SIGN_OFF_ZERO_ALLOCATION] and the purchase message in problems; gone after the sign-off', async () => {
    const sc = await ctx.pp.paperScene({
      alloc: false,
      status: 'NIGHT_SUBMITTED',
    });
    await ctx.pp.deliver(sc);

    const res = await readiness(sc.paperId);
    expect(res.body).toMatchObject({
      action: 'SUBMIT_MORNING',
      ready: false,
      requiredActions: ['SIGN_OFF_ZERO_ALLOCATION'],
    });
    expect(res.body.problems).toContain(MSG.SIGN_OFF_DETAIL);
    expect(res.body.warnings).toEqual([]);

    const real = await ctx.pp.api.submitMorning(sc.paperId);
    expect(res.body.problems).toEqual(details(real));

    expect(
      (await puApi(ctx).signOff(sc.paperId, await puToken(ctx, sc.paperId)))
        .status,
    ).toBe(200);
    const after = await readiness(sc.paperId);
    expect(after.body).toMatchObject({
      ready: true,
      problems: [],
      requiredActions: [],
    });
  });
});

describe('P-RD MORNING_SUBMITTED / REOPENED (FINALIZE)', () => {
  it('P-RD-4a the previous-paper block is listed first, before the finalize checks', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(sc, 'NIGHT_SUBMITTED');
    vi.spyOn(
      ctx.app.get(CollectionsValidationService, { strict: false }),
      'validateAdminCollections',
    ).mockImplementation(async (sheetId) => {
      if (sheetId === sc.sheetId) {
        throw new BadRequestException('Online collection cannot be negative');
      }
    });

    const res = await readiness(sc.paperId);
    expect(res.body).toMatchObject({ action: 'FINALIZE', ready: false });
    expect(res.body.problems).toHaveLength(2);
    expect(res.body.problems[0]).toBe(
      MSG.PREV_NOT_FINALIZED(ymd(previous.saleDate), 'NIGHT_SUBMITTED'),
    );
    expect(res.body.problems[1].startsWith(`Sheet "${sc.group.name}": `)).toBe(
      true,
    );
  });

  it('P-RD-4b a FAILED propagation on the previous paper is a problem; a clean previous paper makes it ready', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(sc);
    await ctx.pp.seedOutbox(previous.paperId, 'FAILED', { error: 'x' });
    const blocked = await readiness(sc.paperId);
    expect(blocked.body.problems).toEqual([
      MSG.PREV_PROP_FAILED(ymd(previous.saleDate)),
    ]);
    expect(blocked.body.ready).toBe(false);

    expect(
      (await ctx.pp.api.dismiss(previous.paperId, { reason: 'accepted' }))
        .status,
    ).toBe(200);
    const ok = await readiness(sc.paperId);
    expect(ok.body).toMatchObject({
      action: 'FINALIZE',
      ready: true,
      problems: [],
    });
  });

  it('P-RD-5 REOPENED: cash findings are warnings, the Vehicle Allocation and Cash gates are not problems', async () => {
    const sc = await ctx.pp.paperScene({ status: 'REOPENED' });
    await ctx.pp.prev(sc);
    await ctx.pp.seedCollection(sc.sheetId, sc.c.id, { cash_collection: 100 }); // route cash 100, nothing counted
    await ctx.db.order_sheet_items.updateMany({
      where: { order_sheet_id: sc.sheetId },
      data: { ordered_qty: 20 },
    }); // coverage mismatch

    const res = await readiness(sc.paperId);
    expect(res.body).toMatchObject({
      action: 'FINALIZE',
      ready: true,
      problems: [],
    });
    expect(res.body.warnings.length).toBeGreaterThan(0);
    expect(
      res.body.warnings.every((w: string) => w.startsWith('Cash settlement: ')),
    ).toBe(true);
    expect(
      res.body.warnings.some((w: string) =>
        w.includes(`Route ${sc.group.name} cash mismatch`),
      ),
    ).toBe(true);
  });
});

describe('P-RD FINALIZED and generic rules', () => {
  it('P-RD-6 FINALIZED: action null, ready false, empty lists', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const res = await readiness(s.paperId);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      paperId: s.paperId,
      status: 'FINALIZED',
      action: null,
      ready: false,
      problems: [],
      problemItems: [],
      warnings: [],
      requiredActions: [],
    });
  });

  const scenes: [string, () => Promise<number>][] = [
    ['DRAFT', async () => (await ctx.pp.paperScene({ alloc: false })).paperId],
    [
      'NIGHT_SUBMITTED',
      async () =>
        (await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' })).paperId,
    ],
    [
      'MORNING_SUBMITTED',
      async () => {
        const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
        await ctx.pp.prev(sc, 'NIGHT_SUBMITTED');
        return sc.paperId;
      },
    ],
    [
      'REOPENED',
      async () => {
        const sc = await ctx.pp.paperScene({ status: 'REOPENED' });
        await ctx.pp.prev(sc);
        await ctx.pp.seedCollection(sc.sheetId, sc.c.id, {
          cash_collection: 100,
        });
        return sc.paperId;
      },
    ],
    [
      'FINALIZED',
      async () => (await ctx.world.newSheet({ status: 'FINALIZED' })).paperId,
    ],
  ];

  it.each(scenes)(
    'P-RD-7 %s: reading readiness changes nothing (no row, no updated_at, no audit)',
    async (_status, make) => {
      const paperId = await make();
      const before = await ctx.pp.snapshot(paperId);
      expect((await readiness(paperId)).status).toBe(200);
      expect((await readiness(paperId)).status).toBe(200);
      expect(await ctx.pp.snapshot(paperId)).toBe(before);
      expect(await ctx.pp.audits(paperId)).toHaveLength(0);
    },
  );

  it('P-RD-8 no such paper: 404', async () => {
    const res = await readiness(MISSING);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe(MSG.PAPER_NOT_FOUND);
  });

  it('P-RD-9 ready needs an action and zero problems; problems are listed once (seam: identical failure on two sheets)', async () => {
    const sc = await ctx.pp.paperScene();
    await ctx.pp.addEmptySheet(sc.paperId);
    vi.spyOn(
      ctx.app.get(OrdersValidationService, { strict: false }),
      'validateNightEntriesComplete',
    ).mockRejectedValue(new BadRequestException('same problem'));
    const res = await readiness(sc.paperId);
    expect(res.body.problems).toEqual(['same problem']);
    expect(res.body.ready).toBe(false);

    const real = await ctx.pp.api.submitNight(sc.paperId);
    expect(details(real)).toEqual(['same problem']);
  });

  it('P-RD-10a night: readiness and the real action report the same failures', async () => {
    const sc = await ctx.pp.paperScene({ alloc: false });
    await ctx.pp.addEmptySheet(sc.paperId);
    const dry = await readiness(sc.paperId);
    const real = await ctx.pp.api.submitNight(sc.paperId);
    expect(real.status).toBe(400);
    expect(dry.body.problems).toEqual(details(real));
  });

  it('P-RD-10b morning: same failures (delivered, purchase, dairy, cash)', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' }); // delivered and purchase missing
    await ctx.db.dairy_tray_paper.delete({
      where: { order_paper_id: sc.paperId },
    });
    await ctx.pp.seedCollection(sc.sheetId, sc.c.id, { cash_collection: 100 });
    const dry = await readiness(sc.paperId);
    const real = await ctx.pp.api.submitMorning(sc.paperId);
    expect(real.status).toBe(400);
    expect(dry.body.problems.length).toBeGreaterThanOrEqual(4);
    expect(dry.body.problems).toEqual(details(real));
  });

  it('P-RD-10c finalize: the checks match the real 400; the previous-paper block matches the real 409', async () => {
    const pair = await ctx.pp.pairScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(pair, 'NIGHT_SUBMITTED');
    const dry = await readiness(pair.paperId);
    const block409 = await ctx.pp.api.finalize(pair.paperId);
    expect(block409.status).toBe(409);
    expect(dry.body.problems[0]).toBe(block409.body.message);
    expect(block409.body.message).toBe(
      MSG.PREV_NOT_FINALIZED(ymd(previous.saleDate), 'NIGHT_SUBMITTED'),
    );

    await ctx.db.order_paper.update({
      where: { id: previous.paperId },
      data: { status: 'FINALIZED' },
    });
    const dry2 = await readiness(pair.paperId);
    const real = await ctx.pp.api.finalize(pair.paperId);
    expect(real.status).toBe(400);
    expect(dry2.body.problems).toEqual(details(real));
  });

  // Probabilistic by nature: there is no seam to hold a RepeatableRead snapshot open while a writer commits.
  it('P-RD-11 smoke: readiness running while an employee saves never makes the save fail', async () => {
    const sc = await ctx.pp.paperScene();
    const token = await ctx.tokenOf(sc.sheetId);
    const [save, ...reads] = await Promise.all([
      ctx.api.night(sc.sheetId, [n(sc.c, sc.p, 9)], token),
      ...Array.from({ length: 5 }, () => readiness(sc.paperId)),
    ]);
    expect(save.status).toBeLessThan(300);
    for (const r of reads) expect(r.status).toBe(200);
  });
});
