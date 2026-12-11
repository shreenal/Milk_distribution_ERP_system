/**
 * Paper revision 3: list filters and summary, progress, structured readiness,
 * enriched propagation problems, audit paging and filters.
 * Scenarios: P-R-19..25, P-PG-1..3, P-RD-12..15, P-PR-20..21, P-AU-9..13
 * (spec: PA-5.7, PA-5.8, PA-5.9, PA-19.6, PA-10.9, PA-20.6)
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
  saleDateOf,
  ymd,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { OrdersValidationService } from '../orders/services/orders-validation.service.js';
import { CollectionsValidationService } from '../collections/services/collections-validation.service.js';

vi.setConfig({ testTimeout: 30_000 });

const MISSING = 2147483647;
const MODULES = [
  'PAPER',
  'ORDERS',
  'COLLECTIONS',
  'VEHICLE_ALLOCATION',
  'PURCHASE',
  'DAIRY_TRAYS',
  'DISTRIBUTOR_TRANSFER',
  'CASH_SETTLEMENT',
];

let ctx: PaperCtx;
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => ctx.pp.cleanup());

// Narrow the list to the papers a test made, so other data cannot change the totals.
const range = (a: number, b: number) =>
  `dateFrom=${ymd(saleDateOf(a))}&dateTo=${ymd(saleDateOf(b))}`;
const idsOf = (res: { body: any }): number[] =>
  res.body.items.map((i: any) => i.paper.id);

describe('P-R list filters (PA-5.7)', () => {
  it('P-R-19 status filter: only that status, total follows the filter, paging applies after it', async () => {
    const a = await ctx.world.newSheet({
      saleDate: saleDateOf(0),
      status: 'DRAFT',
    });
    await ctx.world.newSheet({
      saleDate: saleDateOf(1),
      status: 'NIGHT_SUBMITTED',
    });
    const c = await ctx.world.newSheet({
      saleDate: saleDateOf(2),
      status: 'DRAFT',
    });

    const res = await ctx.pp.api.list(`?status=DRAFT&${range(0, 2)}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(idsOf(res)).toEqual([c.paperId, a.paperId]);

    const second = await ctx.pp.api.list(
      `?status=DRAFT&${range(0, 2)}&pageSize=1&page=2`,
    );
    expect(second.body.total).toBe(2);
    expect(idsOf(second)).toEqual([a.paperId]);
  });

  it('P-R-20 date range is inclusive at both ends; dateFrom alone and dateTo alone work', async () => {
    const p: { paperId: number }[] = [];
    for (let k = 0; k < 4; k++)
      p.push(await ctx.world.newSheet({ saleDate: saleDateOf(k) }));

    expect(idsOf(await ctx.pp.api.list(`?${range(1, 2)}`))).toEqual([
      p[2].paperId,
      p[1].paperId,
    ]);

    const fromOnly = await ctx.pp.api.list(`?dateFrom=${ymd(saleDateOf(2))}`);
    const ours = (ids: number[]) =>
      ids.filter((id) => p.some((x) => x.paperId === id));
    expect(ours(idsOf(fromOnly))).toEqual([p[3].paperId, p[2].paperId]);

    const toOnly = await ctx.pp.api.list(
      `?dateTo=${ymd(saleDateOf(1))}&pageSize=200`,
    );
    expect(ours(idsOf(toOnly))).toEqual([p[1].paperId, p[0].paperId]);
  });

  it('P-R-21 order=asc reverses the sort; the default stays newest first', async () => {
    const a = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    const b = await ctx.world.newSheet({ saleDate: saleDateOf(1) });
    const c = await ctx.world.newSheet({ saleDate: saleDateOf(2) });
    expect(idsOf(await ctx.pp.api.list(`?order=asc&${range(0, 2)}`))).toEqual([
      a.paperId,
      b.paperId,
      c.paperId,
    ]);
    expect(idsOf(await ctx.pp.api.list(`?order=desc&${range(0, 2)}`))).toEqual([
      c.paperId,
      b.paperId,
      a.paperId,
    ]);
  });

  it.each([
    ['status=FOO'],
    ['status=draft'],
    ['status=DRAFT&status=FINALIZED'],
    ['dateFrom=2026-02-31'],
    ['dateTo=2026-1-5'],
    [`dateFrom=${ymd(saleDateOf(3))}&dateTo=${ymd(saleDateOf(1))}`],
    ['order=up'],
    ['include=everything'],
  ])('P-R-22 invalid filter (%s): 400', async (qs) => {
    expect((await ctx.pp.api.list(`?${qs}`)).status).toBe(400);
  });

  it('P-R-23 empty values mean "not given"; `date` is not a list parameter any more (PA-5.2)', async () => {
    const s = await ctx.world.newSheet({
      saleDate: saleDateOf(0),
      status: 'DRAFT',
    });
    expect(
      (await ctx.pp.api.list('?status=&dateFrom=&dateTo=&order=&include='))
        .status,
    ).toBe(200);

    const res = await ctx.pp.api.byDate(ymd(saleDateOf(0)));
    expect(res.status).toBe(200);
    expect(res.body.paper.id).toBe(s.paperId);
    expect(
      (await ctx.pp.api.list(`?date=${ymd(saleDateOf(0))}&status=FINALIZED`))
        .status,
    ).toBe(400);
  });
});

describe('P-R list summary (PA-5.8)', () => {
  it('P-R-24 include=summary adds sheet counts and a propagation status per item; without it nothing is added', async () => {
    const a = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    await ctx.pp.addEmptySheet(a.paperId, { noOp: true });
    await ctx.pp.seedOutbox(a.paperId, 'FAILED', { error: 'x' });
    await ctx.pp.seedOutbox(a.paperId, 'DONE');
    await ctx.world.newSheet({ saleDate: saleDateOf(1) });

    const res = await ctx.pp.api.list(`?include=summary&${range(0, 1)}`);
    expect(res.status).toBe(200);
    const [itemB, itemA] = res.body.items;
    expect(itemA.summary).toEqual({
      sheets: { total: 2, noOperation: 1 },
      propagation: {
        status: 'FAILED',
        pending: 0,
        processing: 0,
        failed: 1,
        done: 1,
        dismissed: 0,
      },
    });
    expect(itemB.summary).toEqual({
      sheets: { total: 1, noOperation: 0 },
      propagation: {
        status: 'COMPLETE',
        pending: 0,
        processing: 0,
        failed: 0,
        done: 0,
        dismissed: 0,
      },
    });

    const plain = await ctx.pp.api.list(`?${range(0, 1)}`);
    for (const item of plain.body.items)
      expect(item).not.toHaveProperty('summary');
  });

  it('P-R-25 IN_PROGRESS when something is pending or processing and nothing failed', async () => {
    const a = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    await ctx.pp.seedOutbox(a.paperId, 'PROCESSING');
    const res = await ctx.pp.api.list(`?include=summary&${range(0, 0)}`);
    expect(res.body.items[0].summary.propagation).toMatchObject({
      status: 'IN_PROGRESS',
      processing: 1,
    });
  });
});

describe('P-PG progress (PA-5.9)', () => {
  it('P-PG-1 one entry per sheet in id order; flags, counts and timestamps are what the sheet rows record; totals add up', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' });
    await ctx.pp.deliver(sc);
    const empty = await ctx.pp.addEmptySheet(sc.paperId, { noOp: true });

    const res = await ctx.pp.api.progress(sc.paperId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      paperId: sc.paperId,
      status: 'NIGHT_SUBMITTED',
    });
    expect(res.body.sheets.map((s: any) => s.sheetId)).toEqual([
      sc.sheetId,
      empty.sheetId,
    ]);

    const [mine, other] = res.body.sheets;
    expect(mine).toMatchObject({
      groupId: sc.group.id,
      groupName: sc.group.name,
      noOperation: false,
      groupActive: true,
      orderLines: 1,
    });
    expect(other).toMatchObject({
      noOperation: true,
      orderLines: 0,
      orderItemsSavedAt: null,
      morningEntrySavedAt: null,
      clientTraysSavedAt: null,
      collectionsSavedAt: null,
    });

    const row = await ctx.db.order_sheet.findUniqueOrThrow({
      where: { id: sc.sheetId },
    });
    const iso = (d: Date | null) => d?.toISOString() ?? null;
    expect(mine.orderItemsSavedAt).toBe(iso(row.order_items_updated_at));
    expect(mine.morningEntrySavedAt).toBe(
      iso(row.order_morning_entry_saved_at),
    );
    expect(mine.clientTraysSavedAt).toBe(iso(row.client_trays_updated_at));
    expect(mine.collectionsSavedAt).toBe(iso(row.collections_updated_at));

    expect(res.body.totals).toEqual({
      sheets: 2,
      noOperation: 1,
      withOrderLines: 1,
      orderItemsSaved: row.order_items_updated_at ? 1 : 0,
      morningEntrySaved: row.order_morning_entry_saved_at ? 1 : 0,
      clientTraysSaved: row.client_trays_updated_at ? 1 : 0,
      collectionsSaved: row.collections_updated_at ? 1 : 0,
    });
  });

  it('P-PG-2 missing paper 404, bad id 400, no token 401; any status is readable', async () => {
    expect((await ctx.pp.api.progress(MISSING)).status).toBe(404);
    expect((await ctx.pp.api.progress('abc')).status).toBe(400);
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    expect((await ctx.pp.api.progress(s.paperId, null)).status).toBe(401);
    expect((await ctx.pp.api.progress(s.paperId)).status).toBe(200);
  });

  it('P-PG-3 reading progress changes nothing', async () => {
    const sc = await ctx.pp.paperScene();
    const before = await ctx.pp.snapshot(sc.paperId);
    expect((await ctx.pp.api.progress(sc.paperId)).status).toBe(200);
    expect(await ctx.pp.snapshot(sc.paperId)).toBe(before);
  });
});

describe('P-RD structured problems (PA-19.6)', () => {
  const readiness = (id: number) => ctx.pp.api.readiness(id);

  it('P-RD-12 night: problemItems align with problems; each item names its module and, where it has one, its sheet and route', async () => {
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

    const { problems, problemItems } = (await readiness(sc.paperId)).body;
    expect(problemItems.map((i: any) => i.message)).toEqual(problems);
    for (const item of problemItems) expect(MODULES).toContain(item.module);

    expect(problemItems.find((i: any) => i.module === 'ORDERS')).toMatchObject({
      sheetId: empty.sheetId,
      route: empty.group.name,
    });
    expect(
      problemItems.find((i: any) => i.module === 'COLLECTIONS'),
    ).toMatchObject({
      sheetId: sc.sheetId,
      route: sc.group.name,
    });
  });

  it('P-RD-13 finalize: the previous-paper block is the first item, module PAPER, no sheet', async () => {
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

    const { problemItems } = (await readiness(sc.paperId)).body;
    expect(problemItems).toHaveLength(2);
    expect(problemItems[0]).toEqual({
      module: 'PAPER',
      sheetId: null,
      route: null,
      message: MSG.PREV_NOT_FINALIZED(
        ymd(previous.saleDate),
        'NIGHT_SUBMITTED',
      ),
    });
    expect(problemItems[1]).toMatchObject({
      module: 'COLLECTIONS',
      sheetId: sc.sheetId,
    });
  });

  it('P-RD-14 morning: purchase, dairy trays and cash settlement problems carry their own module, and the strings still equal the real 400', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' }); // delivered and purchase missing
    await ctx.db.dairy_tray_paper.delete({
      where: { order_paper_id: sc.paperId },
    });
    await ctx.pp.seedCollection(sc.sheetId, sc.c.id, { cash_collection: 100 });

    const dry = await readiness(sc.paperId);
    const modules = dry.body.problemItems.map((i: any) => i.module);
    expect(modules).toEqual(
      expect.arrayContaining([
        'ORDERS',
        'PURCHASE',
        'DAIRY_TRAYS',
        'CASH_SETTLEMENT',
      ]),
    );
    const real = await ctx.pp.api.submitMorning(sc.paperId);
    expect(dry.body.problems).toEqual(details(real));
  });

  it('P-RD-15 a message repeated on two sheets is listed once, so problems and problemItems stay the same length (seam: spy)', async () => {
    const sc = await ctx.pp.paperScene();
    await ctx.pp.addEmptySheet(sc.paperId);
    vi.spyOn(
      ctx.app.get(OrdersValidationService, { strict: false }),
      'validateNightEntriesComplete',
    ).mockRejectedValue(new BadRequestException('same problem'));

    const { problems, problemItems } = (await readiness(sc.paperId)).body;
    expect(problems).toEqual(['same problem']);
    expect(problemItems).toHaveLength(1);
    expect(problemItems[0]).toMatchObject({
      module: 'ORDERS',
      message: 'same problem',
    });
  });
});

describe('P-PR problems list (PA-10.9)', () => {
  it('P-PR-20 each row carries its paper: id, sale date and status', async () => {
    const s = await ctx.world.newSheet({
      saleDate: saleDateOf(0),
      status: 'FINALIZED',
    });
    const failed = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });

    const res = await ctx.pp.api.problems();
    const row = (res.body as any[]).find((r) => r.id === failed.id);
    expect(row.paper.id).toBe(s.paperId);
    expect(row.paper.status).toBe('FINALIZED');
    expect(String(row.paper.sale_date).slice(0, 10)).toBe(ymd(saleDateOf(0)));
    expect(row).toMatchObject({
      type: 'CLIENT_TRAYS_FORWARD',
      last_error: 'x',
    }); // old fields untouched
  });

  it('P-PR-21 a row whose paper no longer exists has paper null', async () => {
    const orphan = await ctx.pp.seedOutbox(MISSING, 'FAILED', { error: 'x' });
    try {
      const row = ((await ctx.pp.api.problems()).body as any[]).find(
        (r) => r.id === orphan.id,
      );
      expect(row.paper).toBeNull();
    } finally {
      // cleanup() only removes rows of papers it finds, so remove this one here
      await ctx.db.propagation_outbox.delete({ where: { id: orphan.id } });
    }
  });
});

describe('P-AU audit paging and filters (PA-20.6)', () => {
  const rows = (res: { body: any }) =>
    res.body as { id: number; action: string; user: { id: number } | null }[];

  it('P-AU-9 action filter', async () => {
    const s = await ctx.world.newSheet();
    for (const noOperation of [true, false]) {
      await ctx.pp.api.noOp(s.paperId, { sheetIds: [s.sheetId], noOperation });
    }
    await ctx.db.paper_audit_log.create({
      data: { order_paper_id: s.paperId, action: 'GENERATED' as never },
    });

    const res = await ctx.pp.api.audit(
      s.paperId,
      undefined,
      '?action=SHEET_OPERATION_CHANGED',
    );
    expect(res.status).toBe(200);
    expect(rows(res)).toHaveLength(2);
    expect(rows(res).every((r) => r.action === 'SHEET_OPERATION_CHANGED')).toBe(
      true,
    );
  });

  it('P-AU-10 userId filter', async () => {
    const s = await ctx.world.newSheet();
    await ctx.pp.api.noOp(s.paperId, {
      sheetIds: [s.sheetId],
      noOperation: true,
    }); // employee
    await ctx.db.paper_audit_log.create({
      data: {
        order_paper_id: s.paperId,
        action: 'GENERATED' as never,
        user_id: ctx.users.admin.id,
      },
    });

    const emp = await ctx.pp.api.audit(
      s.paperId,
      undefined,
      `?userId=${ctx.users.emp.id}`,
    );
    expect(rows(emp).map((r) => r.user?.id)).toEqual([ctx.users.emp.id]);
    const admin = await ctx.pp.api.audit(
      s.paperId,
      undefined,
      `?userId=${ctx.users.admin.id}`,
    );
    expect(rows(admin).map((r) => r.user?.id)).toEqual([ctx.users.admin.id]);
  });

  it('P-AU-11 limit and beforeId walk the log newest first with no gap and no overlap', async () => {
    const s = await ctx.world.newSheet();
    await ctx.db.paper_audit_log.createMany({
      data: Array.from({ length: 7 }, () => ({
        order_paper_id: s.paperId,
        action: 'GENERATED' as never,
      })),
    });
    const all = (await ctx.pp.audits(s.paperId))
      .map((r) => r.id)
      .sort((a, b) => b - a);

    const walked: number[] = [];
    let cursor: number | undefined;
    for (let i = 0; i < 4; i++) {
      const qs = `?limit=3${cursor ? `&beforeId=${cursor}` : ''}`;
      const page = rows(await ctx.pp.api.audit(s.paperId, undefined, qs)).map(
        (r) => r.id,
      );
      if (page.length === 0) break;
      walked.push(...page);
      cursor = page[page.length - 1];
    }
    expect(walked).toEqual(all);
  });

  it('P-AU-12 limit: 0 means "not given", a negative limit is 1', async () => {
    const s = await ctx.world.newSheet();
    await ctx.db.paper_audit_log.createMany({
      data: Array.from({ length: 3 }, () => ({
        order_paper_id: s.paperId,
        action: 'GENERATED' as never,
      })),
    });
    expect(
      rows(await ctx.pp.api.audit(s.paperId, undefined, '?limit=0')),
    ).toHaveLength(3);
    expect(
      rows(await ctx.pp.api.audit(s.paperId, undefined, '?limit=-4')),
    ).toHaveLength(1);
  });

  it.each([
    ['?action=FOO'],
    ['?action=GENERATED&action=FINALIZED'],
    ['?userId=abc'],
    ['?userId=0'],
    ['?limit=1.5'],
    ['?beforeId=abc'],
    ['?beforeId=0'],
  ])('P-AU-13 invalid parameter (%s): 400', async (qs) => {
    const s = await ctx.world.newSheet();
    expect((await ctx.pp.api.audit(s.paperId, undefined, qs)).status).toBe(400);
  });

  it('P-AU-14 the filters do not open the log to an EMPLOYEE (403)', async () => {
    const s = await ctx.world.newSheet();
    expect(
      (await ctx.pp.api.audit(s.paperId, ctx.pp.tk.emp, '?action=GENERATED'))
        .status,
    ).toBe(403);
  });
});
