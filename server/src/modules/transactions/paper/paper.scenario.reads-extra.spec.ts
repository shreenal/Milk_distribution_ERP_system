/**
 * Paper: generate / backfill boundaries, dates, paging, no-operation, bodyless endpoints, morning exemption
 * (second-pass review, P1/P2).  Scenarios: N-G1 .. N-G9, N-A2, N-M2
 * (spec: PA-3.1, PA-3.4, PA-4.1, PA-4.2, PA-4.3, PA-4.8, PA-4.9, PA-5.1, PA-5.4, PA-5.6, PA-7.5, PA-11.6, PA-17.5, PA-17.6)
 * Clock frozen (Date only) at 2097-03-10 15:30 IST like the generate spec. RUN WITH FILE PARALLELISM OFF.
 *
 * N-G7 asserts PA-5.6 (digits only) and PA-5.4 (non-integer is 400). It FAILED on the second run (ids 1.0 / 1e3 / 0x10 were read as
 * 1 / 1000 / 16) because the global ValidationPipe converted them before ParseIdPipe / ParseIntPipe ran (decision M1). Fixed in
 * paper.controller.ts with the RawParam / RawQuery decorators; this block is now the regression test for that fix.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createPaperTestContext,
  MSG,
  saleDateOf,
  ymd,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';

vi.setConfig({ testTimeout: 30_000 });

const NOW = '2097-03-10T10:00:00Z';
const DELIVERY = '2097-03-10';

let ctx: PaperCtx;
let tk: { emp: string; admin: string };
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(() => {
  tk = ctx.pp.freeze(NOW);
});
afterEach(() => ctx.pp.cleanup());

const gen = (body?: unknown, token = tk.emp) =>
  ctx.pp.api.generate(body, token);
const paperAt = (day: string) =>
  ctx.db.order_paper.findFirst({ where: { sale_date: new Date(day) } });
// Scenes seed data through the Orders API with the harness tokens (ctx.tokens), which were signed at real time and are
// expired under the frozen 2097 clock (401 inside seedNight). Tests that build a scene therefore go back to the real
// clock first; the tokens signed under the frozen clock (tk, ctx.pp.api defaults) stay valid then because only `exp` is checked.
const realClock = () => vi.useRealTimers();

describe("N-G1 backfill of TODAY's delivery paper (the boundary the UI defaults to)", () => {
  it('N-G1 EMPLOYEE 403; ADMIN without reason 400; ADMIN with reason creates it: order date = day before, dairy header, GENERATED_BACKFILL audit with sale date and sheet count', async () => {
    expect((await gen({ date: DELIVERY, reason: 'missed' })).status).toBe(403);
    expect((await gen({ date: DELIVERY }, tk.admin)).status).toBe(400);
    expect(await paperAt(DELIVERY)).toBeNull();

    const groups = await ctx.pp.activeGroups();
    const res = await gen({ date: DELIVERY, reason: 'missed' }, tk.admin);
    expect(res.status).toBe(200);
    expect(res.body.paper.status).toBe('DRAFT');
    expect(res.body.paper.sale_date.slice(0, 10)).toBe(DELIVERY);
    expect(res.body.paper.order_date.slice(0, 10)).toBe('2097-03-09');
    expect(res.body.paper.order_sheet).toHaveLength(groups.length);
    expect(
      await ctx.db.dairy_tray_paper.findUnique({
        where: { order_paper_id: res.body.paper.id },
      }),
    ).not.toBeNull();
    const rows = await ctx.pp.audits(res.body.paper.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'GENERATED_BACKFILL',
      reason: 'missed',
      user_id: ctx.users.admin.id,
    });
    expect(rows[0].details).toMatchObject({
      saleDate: DELIVERY,
      sheets: groups.length,
    });
  });
});

describe('N-G2 IST day rollover on GET /papers/current (PA-3.1, PA-5.1)', () => {
  it.each([
    ['2097-03-09T18:29:59Z', '2097-03-09', '2097-03-10'],
    ['2097-03-09T18:30:00Z', '2097-03-10', '2097-03-11'],
  ])(
    'N-G2 at %s: delivery %s, ordering %s',
    async (instant, delivery, ordering) => {
      const t = ctx.pp.freeze(instant);
      const res = await ctx.pp.api.current(t.emp);
      expect(res.status).toBe(200);
      expect(res.body.dates).toEqual({ delivery, ordering });
    },
  );
});

describe('N-G3 / N-G4 date table and the window', () => {
  it.each(['2097-02-29', '2097-13-01', '2097-00-10', '2097-04-31'])(
    'N-G3 impossible calendar date %s: 400 Invalid date format',
    async (date) => {
      const res = await gen({ date });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(MSG.INVALID_DATE);
    },
  );

  it('N-G3 a real leap day (2096-02-29) passes the calendar check (it is then refused only by the 31-day window)', async () => {
    const res = await gen({ date: '2096-02-29', reason: 'x' }, tk.admin);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(MSG.BACKFILL_TOO_OLD);
  });

  it('N-G4 an EXISTING paper older than the window is returned to an EMPLOYEE: no window check, no reason, no audit (PA-4.3)', async () => {
    const old = await ctx.world.newSheet({
      saleDate: saleDateOf(0),
      status: 'NIGHT_SUBMITTED',
    });
    const res = await gen({ date: ymd(saleDateOf(0)) });
    expect(res.status).toBe(200);
    expect(res.body.paper.id).toBe(old.paperId);
    expect(await ctx.pp.audits(old.paperId)).toHaveLength(0);
  });
});

describe('N-G6 paging (PA-5.3, PA-5.4)', () => {
  it('N-G6a pageSize=1 walks the newest papers without overlap or gap, newest sale date first', async () => {
    const a = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    const b = await ctx.world.newSheet({ saleDate: saleDateOf(1) });
    const c = await ctx.world.newSheet({ saleDate: saleDateOf(2) });
    const ids: number[] = [];
    for (const page of [1, 2, 3]) {
      const res = await ctx.pp.api.list(`?pageSize=1&page=${page}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ page, pageSize: 1 });
      expect(res.body.items).toHaveLength(1);
      ids.push(res.body.items[0].paper.id);
    }
    expect(ids).toEqual([c.paperId, b.paperId, a.paperId]);
  });

  it.each([
    ['?pageSize=200', 200],
    ['?pageSize=201', 200],
  ])('N-G6b %s -> pageSize applied %i', async (qs, applied) => {
    expect((await ctx.pp.api.list(qs)).body.pageSize).toBe(applied);
  });

  // PA-5.4 (revision 4): page is at most 100000; above it is 400.
  it('N-G6c the last allowed page (100000) beyond the end: 200, empty items, the real total, the page echoed; 100001 is 400', async () => {
    await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    const res = await ctx.pp.api.list('?page=100000&pageSize=50');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.page).toBe(100000);
    expect(res.body.total).toBeGreaterThanOrEqual(1);
    expect((await ctx.pp.api.list('?page=100001&pageSize=50')).status).toBe(
      400,
    );
  });
});

describe('N-G7 non-digit ids and paging values are rejected, not coerced (PA-5.6, PA-5.4; regression for M1)', () => {
  it.each(['1.0', '1e3', '0x10'])(
    'N-G7 /papers/%s: 400 Invalid id (PA-5.6 digits only)',
    async (id) => {
      const res = await ctx.pp.api.get(id);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Invalid id');
    },
  );

  it.each([
    '?page=1e2',
    '?page=0x10',
    '?pageSize=1e1',
    '?pageSize=1.0',
    '?date=2097-01-01&page=abc',
  ])('N-G7 %s: 400 (PA-5.4, PA-5.2 amended)', async (qs) => {
    expect((await ctx.pp.api.list(qs)).status).toBe(400);
  });
});

describe('N-G8 / N-G9 no-operation', () => {
  it('N-G8 unmarking an unmarked sheet: 200, nothing changed, no audit (PA-17.6)', async () => {
    const s = await ctx.world.newSheet();
    const res = await ctx.pp.api.noOp(s.paperId, {
      sheetIds: [s.sheetId],
      noOperation: false,
    });
    expect(res.status).toBe(200);
    expect(
      await ctx.pp.audits(s.paperId, 'SHEET_OPERATION_CHANGED'),
    ).toHaveLength(0);
  });

  it('N-G9 several foreign sheets: the message names all of them and nothing is changed (PA-17.5)', async () => {
    const s = await ctx.world.newSheet();
    const o1 = await ctx.world.newSheet();
    const o2 = await ctx.world.newSheet();
    const res = await ctx.pp.api.noOp(s.paperId, {
      sheetIds: [s.sheetId, o1.sheetId, o2.sheetId],
      noOperation: true,
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      MSG.SHEETS_NOT_IN_PAPER([o1.sheetId, o2.sheetId], s.paperId),
    );
    expect((await ctx.sheetRow(s.sheetId)).no_operation).toBe(false);
  });
});

describe('N-A2 bodyless endpoints ignore a body (PA-11.6)', () => {
  it('N-A2a submit-morning', async () => {
    realClock();
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' });
    await ctx.pp.deliver(sc);
    await ctx.pp.buy(sc);
    const res = await ctx.call(
      'post',
      `/papers/${sc.paperId}/submit-morning`,
      ctx.tokens.emp,
      { foo: 'bar' },
    );
    expect(res.status).toBe(200);
  });

  // PA-11.6 / PA-11.8: finalize now declares a body ({ expectedStatus? }), so an unknown field is rejected.
  it('N-A2b finalize declares a body: an unknown field is 400 and nothing changes; an empty body is fine', async () => {
    realClock();
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    await ctx.pp.prev(sc);
    const bad = await ctx.call(
      'post',
      `/papers/${sc.paperId}/finalize`,
      ctx.tokens.admin,
      { foo: 'bar' },
    );
    expect(bad.status).toBe(400);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('MORNING_SUBMITTED');
    const ok = await ctx.call(
      'post',
      `/papers/${sc.paperId}/finalize`,
      ctx.tokens.admin,
      {},
    );
    expect(ok.status).toBe(200);
  });

  it('N-A2c propagation retry', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const res = await ctx.call(
      'post',
      `/papers/${s.paperId}/propagation/retry`,
      tk.admin,
      { foo: 'bar' },
    );
    expect(res.body).toMatchObject({ requeued: 0 });
  });
});

describe('N-M2 morning exemption (PA-7.5)', () => {
  it('N-M2 a deactivated group whose sheet HAS lines is validated at morning submit', async () => {
    realClock();
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' }); // delivered quantity missing
    await ctx.db.master_group.update({
      where: { id: sc.group.id },
      data: { is_active: false },
    });
    const res = await ctx.pp.api.submitMorning(sc.paperId);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(MSG.MORNING_NOT_READY);
    expect(
      res.body.details.some((x: string) =>
        x.includes('Delivered quantity missing'),
      ),
    ).toBe(true);
  });
});
