/**
 * Paper revision 4: one answer shape, new endpoints, stricter queries, masking, Retry-After, role source.
 * Scenarios: R4-S, R4-B, R4-ST, R4-E, R4-M, R4-RA, R4-V, R4-PR, R4-PL, R4-AG, R4-AX, R4-SY, R4-Q, R4-BD, R4-A1, R4-H1, R4-AT
 * (spec: PA-4.8, PA-4.11, PA-5.2, PA-5.4, PA-5.10, PA-5.11, PA-10.10 to PA-10.13, PA-11.7 to PA-11.9, PA-20.6 to PA-20.9,
 *  PA-21, HI-1, HI-5)
 *
 * Seams: vi.spyOn of PaperRepository to raise driver errors / fail the audit or a later write (rollback checks).
 * Clock: frozen (Date only) at 2097-03-10 15:30 IST where "today" matters (generate, stuck, backfill).
 * RUN WITH FILE PARALLELISM OFF (shared test database, purge of papers >= 2090).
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
  dbError,
  MSG,
  saleDateOf,
  ymd,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { PaperRepository } from './paper.repository.js';

vi.setConfig({ testTimeout: 30_000 });

const NOW = '2097-03-10T10:00:00Z'; // 15:30 IST, IST day 2097-03-10
const MISSING = 2147483647;
const VIEW = ['blockedBy', 'paper', 'propagation', 'workflow'];
const keys = (res: { body: any }) => Object.keys(res.body).sort();

let ctx: PaperCtx;
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => ctx.pp.cleanup());

const repo = () => ctx.app.get(PaperRepository, { strict: false });
const row = (id: number) =>
  ctx.db.propagation_outbox.findUniqueOrThrow({ where: { id } });
const finalized = (k = 0) =>
  ctx.world.newSheet({ saleDate: saleDateOf(k), status: 'FINALIZED' });
const auditDown = () =>
  vi.spyOn(repo(), 'createAuditLog').mockRejectedValue(new Error('audit down'));
const masked500 = (res: { status: number; body: any }) => {
  expect(res.status).toBe(500);
  expect(res.body.message).toBe('Internal server error');
};

/** Minimal RFC 4180 reader: quotes, doubled quotes, CRLF. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let r: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      r.push(cell);
      cell = '';
    } else if (c === '\r') {
      /* half of CRLF */
    } else if (c === '\n') {
      r.push(cell);
      rows.push(r);
      r = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || r.length > 0) {
    r.push(cell);
    rows.push(r);
  }
  return rows;
}

// ---------------------------------------------------------------------------
describe('R4-S one answer shape (PA-11.7)', () => {
  it('R4-S-1 generate answers the paper view plus created', async () => {
    const t = ctx.pp.freeze(NOW);
    const res = await ctx.pp.api.generate(undefined, t.emp);
    expect(res.status).toBe(200);
    expect(keys(res)).toEqual([...VIEW, 'created'].sort());
    expect(res.body.created).toBe(true);
  });

  it('R4-S-2 read, by-date, no-operation, submit, revert, finalize, reopen share the shape; finalize adds warnings', async () => {
    const sc = await ctx.pp.paperScene();
    await ctx.pp.prev(sc);
    const { api } = ctx.pp;
    expect(keys(await api.get(sc.paperId))).toEqual(VIEW);
    expect(keys(await api.byDate(ymd(saleDateOf(0))))).toEqual(VIEW);
    expect(
      keys(
        await api.noOp(sc.paperId, {
          sheetIds: [sc.sheetId],
          noOperation: false,
        }),
      ),
    ).toEqual(VIEW);
    expect(keys(await api.submitNight(sc.paperId))).toEqual(VIEW);
    await ctx.pp.deliver(sc);
    await ctx.pp.buy(sc);
    expect(keys(await api.submitMorning(sc.paperId))).toEqual(VIEW);
    expect(keys(await api.revert(sc.paperId, { reason: 'x' }))).toEqual(VIEW);
    expect(keys(await api.submitMorning(sc.paperId))).toEqual(VIEW);
    expect(keys(await api.finalize(sc.paperId))).toEqual(
      [...VIEW, 'warnings'].sort(),
    );
    expect(keys(await api.reopen(sc.paperId, { reason: 'x' }))).toEqual(VIEW);
  });

  it('R4-S-3 sheet sync adds sheetsAdded; the list item keeps { paper, workflow }', async () => {
    const s = await ctx.world.newSheet({ saleDate: saleDateOf(5) });
    const res = await ctx.pp.api.sync(s.paperId);
    expect(res.status).toBe(200);
    expect(keys(res)).toEqual([...VIEW, 'sheetsAdded'].sort());
    const list = await ctx.pp.api.list(
      `?dateFrom=${ymd(saleDateOf(5))}&dateTo=${ymd(saleDateOf(5))}`,
    );
    expect(Object.keys(list.body.items[0]).sort()).toEqual([
      'paper',
      'workflow',
    ]);
  });
});

// ---------------------------------------------------------------------------
describe('R4-B blockedBy (PA-5.10)', () => {
  it.each(['MORNING_SUBMITTED', 'REOPENED'])(
    'R4-B-1 %s with a previous paper that is not FINALIZED: the PA-8.2 message',
    async (status) => {
      const sc = await ctx.pp.paperScene({ status });
      const previous = await ctx.pp.prev(sc, 'NIGHT_SUBMITTED');
      const res = await ctx.pp.api.get(sc.paperId);
      expect(res.body.blockedBy).toBe(
        MSG.PREV_NOT_FINALIZED(ymd(previous.saleDate), 'NIGHT_SUBMITTED'),
      );
    },
  );

  it('R4-B-2 previous paper FINALIZED but with a FAILED propagation row: the PA-8.4 message; a clean one gives null', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(sc);
    expect((await ctx.pp.api.get(sc.paperId)).body.blockedBy).toBeNull();
    await ctx.pp.seedOutbox(previous.paperId, 'FAILED', { error: 'x' });
    expect((await ctx.pp.api.get(sc.paperId)).body.blockedBy).toBe(
      MSG.PREV_PROP_FAILED(ymd(previous.saleDate)),
    );
  });

  it.each(['DRAFT', 'NIGHT_SUBMITTED', 'FINALIZED'])(
    'R4-B-3 %s: blockedBy is null even when the previous paper is a stray DRAFT (only computed when finalize is next)',
    async (status) => {
      const s = await ctx.world.newSheet({
        saleDate: saleDateOf(1),
        status: status as never,
      });
      await ctx.world.newSheet({ saleDate: saleDateOf(0), status: 'DRAFT' });
      expect((await ctx.pp.api.get(s.paperId)).body.blockedBy).toBeNull();
    },
  );
});

// ---------------------------------------------------------------------------
describe('R4-ST stuck papers (PA-5.11)', () => {
  beforeEach(() => {
    ctx.pp.freeze(NOW); // today (IST) = 2097-03-10
  });
  const mk = (day: string, status: string) =>
    ctx.world.newSheet({
      saleDate: new Date(`2097-03-${day}`),
      status: status as never,
    });
  const scene = async () => {
    const p5 = await mk('05', 'NIGHT_SUBMITTED');
    const p6 = await mk('06', 'REOPENED');
    await mk('07', 'FINALIZED');
    const p9 = await mk('09', 'DRAFT');
    return { p5, p6, p9 };
  };
  const ours = (res: { body: any }, ids: number[]) =>
    (res.body as any[]).filter((i) => ids.includes(i.paper.id));

  it('R4-ST-1 not FINALIZED (REOPENED included), sale date before today, oldest first; FINALIZED never', async () => {
    const { p5, p6, p9 } = await scene();
    const res = await ctx.pp.api.stuck();
    expect(res.status).toBe(200);
    const got = ours(res, [p5.paperId, p6.paperId, p9.paperId]);
    expect(got.map((i) => i.paper.id)).toEqual([
      p5.paperId,
      p6.paperId,
      p9.paperId,
    ]);
    expect(got.map((i) => i.daysOverdue)).toEqual([5, 4, 1]);
    expect(Object.keys(got[0]).sort()).toEqual([
      'blockedBy',
      'daysOverdue',
      'paper',
      'workflow',
    ]);
    expect(got.every((i) => i.paper.status !== 'FINALIZED')).toBe(true);
  });

  it('R4-ST-2 days boundary: more than `days` days before today', async () => {
    const { p5, p6, p9 } = await scene();
    const all = [p5.paperId, p6.paperId, p9.paperId];
    const at = async (days: number) =>
      ours(await ctx.pp.api.stuck(`?days=${days}`), all).map((i) => i.paper.id);
    expect(await at(1)).toEqual([p5.paperId, p6.paperId]);
    expect(await at(4)).toEqual([p5.paperId]);
    expect(await at(5)).toEqual([]);
  });

  it('R4-ST-3 blockedBy is set for a REOPENED paper behind an unfinished one, null otherwise', async () => {
    const { p5, p6 } = await scene();
    const got = ours(await ctx.pp.api.stuck(), [p5.paperId, p6.paperId]);
    expect(got[0].blockedBy).toBeNull();
    expect(got[1].blockedBy).toBe(
      MSG.PREV_NOT_FINALIZED('2097-03-05', 'NIGHT_SUBMITTED'),
    );
  });

  it('R4-ST-4 an EMPLOYEE may read it; days 3650 is accepted', async () => {
    expect((await ctx.pp.api.stuck('', ctx.pp.tk.emp)).status).toBe(200);
    expect((await ctx.pp.api.stuck('?days=3650')).status).toBe(200);
  });

  it.each([
    '?days=-1',
    '?days=abc',
    '?days=1.5',
    '?days=1e2',
    '?days=3651',
    '?foo=1',
    '?days=1&days=2',
  ])('R4-ST-5 %s: 400', async (qs) => {
    const res = await ctx.pp.api.stuck(qs);
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
describe('R4-E expectedStatus (PA-11.8)', () => {
  it('R4-E-1 finalize: a matching expectedStatus passes', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    await ctx.pp.prev(sc);
    const res = await ctx.pp.api.finalize(sc.paperId, undefined, {
      expectedStatus: 'MORNING_SUBMITTED',
    });
    expect(res.status).toBe(200);
  });

  it('R4-E-2 finalize: a different expectedStatus is 409 and is checked BEFORE the previous-paper rule', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    await ctx.pp.prev(sc, 'NIGHT_SUBMITTED'); // would be its own 409
    const res = await ctx.pp.api.finalize(sc.paperId, undefined, {
      expectedStatus: 'REOPENED',
    });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      MSG.EXPECTED_STATUS('REOPENED', 'MORNING_SUBMITTED'),
    );
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('MORNING_SUBMITTED');
  });

  it('R4-E-3 finalize of an already FINALIZED paper: the mismatch wins over "already FINALIZED"; without it the old 409', async () => {
    const s = await finalized();
    const mismatch = await ctx.pp.api.finalize(s.paperId, undefined, {
      expectedStatus: 'MORNING_SUBMITTED',
    });
    expect(mismatch.body.message).toBe(
      MSG.EXPECTED_STATUS('MORNING_SUBMITTED', 'FINALIZED'),
    );
    expect((await ctx.pp.api.finalize(s.paperId)).body.message).toBe(
      MSG.ALREADY_FINALIZED,
    );
  });

  it('R4-E-4 reopen: matching passes; mismatch is 409 before "already REOPENED"', async () => {
    const s = await finalized();
    expect(
      (
        await ctx.pp.api.reopen(s.paperId, {
          reason: 'x',
          expectedStatus: 'FINALIZED',
        })
      ).status,
    ).toBe(200);
    const res = await ctx.pp.api.reopen(s.paperId, {
      reason: 'x',
      expectedStatus: 'FINALIZED',
    });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.EXPECTED_STATUS('FINALIZED', 'REOPENED'));
    expect(
      (await ctx.pp.api.reopen(s.paperId, { reason: 'x' })).body.message,
    ).toBe(MSG.ALREADY_REOPENED);
  });

  it.each([
    { expectedStatus: 'FOO' },
    { expectedStatus: 5 },
    { expectedStatus: 'finalized' },
  ])('R4-E-5 invalid expectedStatus %j: 400, nothing changes', async (body) => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    expect(
      (await ctx.pp.api.reopen(s.paperId, { reason: 'x', ...body })).status,
    ).toBe(400);
    expect((await ctx.pp.api.finalize(s.paperId, undefined, body)).status).toBe(
      400,
    );
    expect((await ctx.pp.paper(s.paperId)).status).toBe('FINALIZED');
  });
});

// ---------------------------------------------------------------------------
describe('R4-M error text is admin-only (PA-10.10)', () => {
  it('R4-M-1 /propagation and the paper view: last_error is null for an EMPLOYEE, text for an ADMIN; the failure itself stays visible', async () => {
    const s = await finalized();
    await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'secret detail' });
    const emp = ctx.pp.tk.emp;
    const adm = ctx.pp.tk.admin;

    const a = (await ctx.pp.api.propagation(s.paperId, adm)).body;
    expect(a.failures[0].last_error).toBe('secret detail');
    const e = (await ctx.pp.api.propagation(s.paperId, emp)).body;
    expect(e).toMatchObject({ status: 'FAILED', failed: 1 });
    expect(e.failures[0].last_error).toBeNull();

    expect(
      (await ctx.pp.api.get(s.paperId, adm)).body.propagation.failures[0]
        .last_error,
    ).toBe('secret detail');
    expect(
      (await ctx.pp.api.get(s.paperId, emp)).body.propagation.failures[0]
        .last_error,
    ).toBeNull();
    expect(
      JSON.stringify((await ctx.pp.api.get(s.paperId, emp)).body),
    ).not.toContain('secret detail');
  });
});

// ---------------------------------------------------------------------------
describe('R4-RA Retry-After (PA-11.9)', () => {
  it.each([['P2034'], ['P2028']])(
    'R4-RA-1 a retryable 409 (%s) carries Retry-After: 1',
    async (code) => {
      const sc = await ctx.pp.paperScene();
      vi.spyOn(repo(), 'submitNightEntry').mockRejectedValue(dbError(code));
      const res = await ctx.pp.api.submitNight(sc.paperId);
      expect(res.status).toBe(409);
      expect(res.headers['retry-after']).toBe('1');
    },
  );

  it('R4-RA-2 other 409s and other errors carry none', async () => {
    const night = await ctx.world.newSheet({ status: 'NIGHT_SUBMITTED' });
    const already = await ctx.pp.api.submitNight(night.paperId);
    expect(already.status).toBe(409);
    expect(already.headers['retry-after']).toBeUndefined();

    const s = await finalized();
    const mismatch = await ctx.pp.api.reopen(s.paperId, {
      reason: 'x',
      expectedStatus: 'DRAFT',
    });
    expect(mismatch.status).toBe(409);
    expect(mismatch.headers['retry-after']).toBeUndefined();

    const missing = await ctx.pp.api.get(MISSING);
    expect(missing.status).toBe(404);
    expect(missing.headers['retry-after']).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
describe('R4-V void paper (PA-21)', () => {
  it('R4-V-1 an empty DRAFT paper: deleted with its children, logged, dates reusable', async () => {
    const s = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
    const before = await ctx.pp.paper(s.paperId);
    const res = await ctx.pp.api.voidPaper(s.paperId, {
      reason: '  created by mistake ',
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      voided: true,
      paperId: s.paperId,
      saleDate: ymd(saleDateOf(0)),
    });

    expect(
      await ctx.db.order_paper.findUnique({ where: { id: s.paperId } }),
    ).toBeNull();
    expect(
      await ctx.db.order_sheet.count({ where: { order_paper_id: s.paperId } }),
    ).toBe(0);
    expect(await ctx.pp.outbox(s.paperId)).toHaveLength(0);
    expect(
      await ctx.db.paper_audit_log.count({
        where: { order_paper_id: s.paperId },
      }),
    ).toBe(0);

    const log = await ctx.db.paper_void_log.findMany({
      where: { paper_id: s.paperId },
    });
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({
      status: 'DRAFT',
      reason: 'created by mistake',
      user_id: ctx.users.admin.id,
    });
    expect(ymd(log[0].sale_date)).toBe(ymd(saleDateOf(0)));
    expect(log[0].order_date.getTime()).toBe(before.order_date.getTime());
    expect(log[0].details).toEqual({ sheets: 1 });

    const again = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    expect(again.paperId).not.toBe(s.paperId);
  });

  it.each(['NIGHT_SUBMITTED', 'MORNING_SUBMITTED', 'FINALIZED', 'REOPENED'])(
    'R4-V-2 %s: 400, nothing changes, nothing logged',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      const res = await ctx.pp.api.voidPaper(s.paperId, { reason: 'x' });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(MSG.VOID_ONLY_DRAFT(status));
      expect((await ctx.pp.paper(s.paperId)).status).toBe(status);
      expect(
        await ctx.db.paper_void_log.count({ where: { paper_id: s.paperId } }),
      ).toBe(0);
    },
  );

  it('R4-V-3 a DRAFT paper holding an order line and an allocation: 409 with the counts', async () => {
    const sc = await ctx.pp.paperScene();
    const res = await ctx.pp.api.voidPaper(sc.paperId, { reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.VOID_HAS_DATA(1, 0, 1));
    expect(
      await ctx.db.order_paper.findUnique({ where: { id: sc.paperId } }),
    ).not.toBeNull();
  });

  it('R4-V-4 a collection row alone blocks the void', async () => {
    const s = await ctx.world.newSheet();
    const e = await ctx.pp.addEmptySheet(s.paperId);
    await ctx.pp.seedCollection(e.sheetId, e.client.id, { cash_collection: 5 });
    const res = await ctx.pp.api.voidPaper(s.paperId, { reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.VOID_HAS_DATA(0, 1, 0));
  });

  it('R4-V-5 EMPLOYEE 403; invalid reason 400; missing paper 404', async () => {
    const s = await ctx.world.newSheet();
    expect(
      (await ctx.pp.api.voidPaper(s.paperId, { reason: 'x' }, ctx.pp.tk.emp))
        .status,
    ).toBe(403);
    for (const body of [
      {},
      { reason: '' },
      { reason: '   ' },
      { reason: 5 },
      { reason: 'x'.repeat(1001) },
      { reason: 'x', foo: 1 },
    ]) {
      expect((await ctx.pp.api.voidPaper(s.paperId, body)).status).toBe(400);
    }
    expect((await ctx.pp.api.voidPaper(MISSING, { reason: 'x' })).status).toBe(
      404,
    );
    expect(
      await ctx.db.order_paper.findUnique({ where: { id: s.paperId } }),
    ).not.toBeNull();
  });

  it('R4-V-6 a failure after the log insert rolls everything back (seam: the delete fails)', async () => {
    const s = await ctx.world.newSheet();
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
    vi.spyOn(repo(), 'deletePaper').mockRejectedValue(new Error('boom'));
    masked500(await ctx.pp.api.voidPaper(s.paperId, { reason: 'x' }));
    expect(
      await ctx.db.order_paper.findUnique({ where: { id: s.paperId } }),
    ).not.toBeNull();
    expect(
      await ctx.db.paper_void_log.count({ where: { paper_id: s.paperId } }),
    ).toBe(0);
    expect((await row(r.id)).status).toBe('FAILED');
  });

  it('R4-V-7 GET /papers/voided: ADMIN only, newest first', async () => {
    const a = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    const b = await ctx.world.newSheet({ saleDate: saleDateOf(1) });
    await ctx.pp.api.voidPaper(a.paperId, { reason: 'first' });
    await ctx.pp.api.voidPaper(b.paperId, { reason: 'second' });
    const res = await ctx.pp.api.voided();
    expect(res.status).toBe(200);
    const ids = (res.body as any[]).map((r) => r.paper_id);
    expect(ids.indexOf(b.paperId)).toBeLessThan(ids.indexOf(a.paperId));
    expect(ids.indexOf(b.paperId)).toBeGreaterThanOrEqual(0);
    expect((await ctx.pp.api.voided(ctx.pp.tk.emp)).status).toBe(403);
  });

  it('R4-V-8 purpose (PA-21.1): a stray empty DRAFT stops blocking the next finalize once voided', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const stray = await ctx.pp.prev(sc, 'DRAFT');
    expect((await ctx.pp.api.finalize(sc.paperId)).status).toBe(409);
    expect(
      (await ctx.pp.api.voidPaper(stray.paperId, { reason: 'stray' })).status,
    ).toBe(200);
    expect((await ctx.pp.api.finalize(sc.paperId)).status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
describe('R4-PR per-row propagation actions (PA-10.11)', () => {
  it('R4-PR-1 retry of a FAILED row: PENDING, attempts 0, error cleared; the answer carries propagation; audited with scope ROW', async () => {
    const s = await finalized();
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      error: 'boom',
      attempts: 5,
    });
    const other = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      type: 'DAIRY_TRAYS_FORWARD',
      error: 'bang',
    });
    const res = await ctx.pp.api.rowRetry(r.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ requeued: 1 });
    expect(res.body.propagation).toMatchObject({ pending: 1, failed: 1 });
    expect(await row(r.id)).toMatchObject({
      status: 'PENDING',
      attempts: 0,
      last_error: null,
    });
    expect((await row(other.id)).status).toBe('FAILED');
    const audit = await ctx.pp.audits(s.paperId, 'PROPAGATION_RETRIED');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      user_id: ctx.users.admin.id,
      details: {
        scope: 'ROW',
        outboxId: r.id,
        type: 'CLIENT_TRAYS_FORWARD',
        lastError: 'boom',
      },
    });
  });

  it('R4-PR-2 dismiss of one FAILED row: DISMISSED with its error kept; audited with the trimmed reason', async () => {
    const s = await finalized();
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'boom' });
    const res = await ctx.pp.api.rowDismiss(r.id, { reason: '  accepted ' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ dismissed: 1 });
    expect(await row(r.id)).toMatchObject({
      status: 'DISMISSED',
      last_error: 'boom',
    });
    const audit = (await ctx.pp.audits(s.paperId, 'PROPAGATION_DISMISSED'))[0];
    expect(audit).toMatchObject({
      reason: 'accepted',
      details: {
        scope: 'ROW',
        outboxId: r.id,
        type: 'CLIENT_TRAYS_FORWARD',
        lastError: 'boom',
      },
    });
  });

  it('R4-PR-3 a PENDING / PROCESSING row untouched for 10 minutes is a problem row and can be acted on', async () => {
    const s = await finalized();
    const p = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const q = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING', { resume: 2 });
    await ctx.pp.age(p.id, 11);
    await ctx.pp.age(q.id, 11);
    expect((await ctx.pp.api.rowRetry(p.id)).status).toBe(200);
    expect((await ctx.pp.api.rowDismiss(q.id, { reason: 'x' })).status).toBe(
      200,
    );
    expect((await row(q.id)).status).toBe('DISMISSED');
  });

  it.each([['PENDING'], ['PROCESSING'], ['DONE'], ['DISMISSED']])(
    'R4-PR-4 a %s row that is not stuck: 409, unchanged, no audit',
    async (status) => {
      const s = await finalized();
      const r = await ctx.pp.seedOutbox(s.paperId, status);
      for (const res of [
        await ctx.pp.api.rowRetry(r.id),
        await ctx.pp.api.rowDismiss(r.id, { reason: 'x' }),
      ]) {
        expect(res.status).toBe(409);
        expect(res.body.message).toBe(MSG.ROW_NOT_PROBLEM);
      }
      expect((await row(r.id)).status).toBe(status);
      expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
    },
  );

  it('R4-PR-5 missing row 404; EMPLOYEE 403; invalid dismiss reason 400', async () => {
    const s = await finalized();
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
    expect((await ctx.pp.api.rowRetry(MISSING)).body.message).toBe(
      MSG.ROW_NOT_FOUND,
    );
    expect((await ctx.pp.api.rowRetry(r.id, ctx.pp.tk.emp)).status).toBe(403);
    expect(
      (await ctx.pp.api.rowDismiss(r.id, { reason: 'x' }, ctx.pp.tk.emp))
        .status,
    ).toBe(403);
    for (const body of [{}, { reason: ' ' }, { reason: 'x', foo: 1 }]) {
      expect((await ctx.pp.api.rowDismiss(r.id, body)).status).toBe(400);
    }
    expect((await row(r.id)).status).toBe('FAILED');
  });

  it('R4-PR-6 a row whose paper no longer exists can still be retried; there is no paper to audit against', async () => {
    const orphan = await ctx.pp.seedOutbox(MISSING, 'FAILED', { error: 'x' });
    try {
      const res = await ctx.pp.api.rowRetry(orphan.id);
      expect(res.status).toBe(200);
      expect((await row(orphan.id)).status).toBe('PENDING');
    } finally {
      await ctx.db.propagation_outbox.delete({ where: { id: orphan.id } });
    }
  });

  it('R4-PR-7 the audit write is part of the action: when it fails the row is unchanged (seam)', async () => {
    const s = await finalized();
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      error: 'boom',
      attempts: 5,
    });
    auditDown();
    masked500(await ctx.pp.api.rowRetry(r.id));
    expect(await row(r.id)).toMatchObject({
      status: 'FAILED',
      attempts: 5,
      last_error: 'boom',
    });
    masked500(await ctx.pp.api.rowDismiss(r.id, { reason: 'x' }));
    expect((await row(r.id)).status).toBe('FAILED');
  });
});

// ---------------------------------------------------------------------------
describe('R4-PL problems paging and export (PA-10.12, PA-10.13)', () => {
  const seed = async (n = 5) => {
    const s = await finalized();
    const ids: number[] = [];
    for (let i = 0; i < n; i++)
      ids.push(
        (await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: `e${i}` })).id,
      );
    return { s, ids };
  };
  const walk = async (qs: string) =>
    ((await ctx.pp.api.problems(undefined, qs)).body as { id: number }[]).map(
      (r) => r.id,
    );

  it('R4-PL-1 limit and afterId walk oldest first without gap or overlap', async () => {
    const { ids } = await seed();
    expect(await walk(`?limit=2&afterId=${ids[0] - 1}`)).toEqual([
      ids[0],
      ids[1],
    ]);
    expect(await walk(`?limit=2&afterId=${ids[1]}`)).toEqual([ids[2], ids[3]]);
    expect((await walk(`?limit=2&afterId=${ids[3]}`))[0]).toBe(ids[4]);
  });

  it('R4-PL-2 limit 0 is the default, a negative limit is 1', async () => {
    await seed();
    expect(await walk('?limit=-4')).toHaveLength(1);
    expect(await walk('?limit=0')).toEqual(await walk(''));
  });

  it.each([
    '?afterId=0',
    '?afterId=abc',
    '?afterId=-1',
    '?limit=1.5',
    '?limit=3000000000',
    '?foo=1',
    '?limit=1&limit=2',
  ])('R4-PL-3 %s: 400', async (qs) => {
    expect((await ctx.pp.api.problems(undefined, qs)).status).toBe(400);
  });

  it('R4-PL-4 the CSV has the documented header, the same rows as the JSON, and quotes / escapes cells', async () => {
    const s = await finalized();
    const a = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      error: 'a,b "c"\nline2',
    });
    const b = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      error: '=SUM(A1)',
    });
    const qs = `?limit=2&afterId=${a.id - 1}`;
    const res = await ctx.pp.api.problemsExport(qs);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="propagation-problems.csv"',
    );
    const rows = parseCsv(res.text);
    expect(rows[0]).toEqual([
      'id',
      'paper_id',
      'sale_date',
      'paper_status',
      'type',
      'status',
      'attempts',
      'last_error',
      'updated_at',
    ]);
    expect(rows.slice(1).map((r) => Number(r[0]))).toEqual([a.id, b.id]);
    expect(rows[1].slice(1, 7)).toEqual([
      String(s.paperId),
      ymd(saleDateOf(0)),
      'FINALIZED',
      'CLIENT_TRAYS_FORWARD',
      'FAILED',
      '0',
    ]);
    expect(rows[1][7]).toBe('a,b "c"\nline2');
    expect(rows[2][7]).toBe("'=SUM(A1)"); // PA-10.13: formula prefix
    expect(await walk(qs)).toEqual([a.id, b.id]);
  });

  it('R4-PL-5 the export is ADMIN only', async () => {
    expect((await ctx.pp.api.problemsExport('', ctx.pp.tk.emp)).status).toBe(
      403,
    );
  });
});

// ---------------------------------------------------------------------------
describe('R4-AG / R4-AX cross-paper audit and exports (PA-20.6 to PA-20.9)', () => {
  const T = (s: string) => new Date(s);
  /** Paper `a` has 4 rows around the IST day edge of 2097-03-10 (ids ascending in this order). */
  const setup = async () => {
    const a = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    const b = await ctx.world.newSheet({ saleDate: saleDateOf(1) });
    const emp = ctx.users.emp.id;
    const adm = ctx.users.admin.id;
    await ctx.db.paper_audit_log.createMany({
      data: [
        {
          order_paper_id: a.paperId,
          action: 'GENERATED' as never,
          user_id: emp,
          created_at: T('2097-03-09T18:29:59Z'),
        }, // 03-09 23:59:59 IST
        {
          order_paper_id: a.paperId,
          action: 'NIGHT_SUBMITTED' as never,
          user_id: emp,
          created_at: T('2097-03-09T18:30:00Z'),
        }, // 03-10 00:00:00 IST
        {
          order_paper_id: a.paperId,
          action: 'FINALIZED' as never,
          user_id: adm,
          created_at: T('2097-03-10T18:29:59Z'),
        }, // 03-10 23:59:59 IST
        {
          order_paper_id: a.paperId,
          action: 'REOPENED' as never,
          user_id: adm,
          reason: 'r',
          created_at: T('2097-03-10T18:30:00Z'),
        }, // 03-11 00:00:00 IST
        {
          order_paper_id: b.paperId,
          action: 'GENERATED' as never,
          user_id: emp,
        },
      ],
    });
    return { a, b };
  };
  const actions = (res: { body: any }) =>
    (res.body as any[]).map((r) => r.action);

  it('R4-AG-1 entries carry order_paper { id, sale_date } on both endpoints (PA-20.7)', async () => {
    const { a } = await setup();
    for (const res of [
      await ctx.pp.api.audit(a.paperId),
      await ctx.pp.api.auditAll(`?paperId=${a.paperId}`),
    ]) {
      expect(res.status).toBe(200);
      expect(res.body[0].order_paper.id).toBe(a.paperId);
      expect(String(res.body[0].order_paper.sale_date).slice(0, 10)).toBe(
        ymd(saleDateOf(0)),
      );
    }
  });

  it('R4-AG-2 paperId, userId and action filters', async () => {
    const { a, b } = await setup();
    expect(
      (await ctx.pp.api.auditAll(`?paperId=${b.paperId}`)).body,
    ).toHaveLength(1);
    expect(
      actions(
        await ctx.pp.api.auditAll(
          `?paperId=${a.paperId}&userId=${ctx.users.admin.id}`,
        ),
      ),
    ).toEqual(['REOPENED', 'FINALIZED']);
    expect(
      actions(
        await ctx.pp.api.auditAll(
          `?paperId=${a.paperId}&action=NIGHT_SUBMITTED`,
        ),
      ),
    ).toEqual(['NIGHT_SUBMITTED']);
    const all = (await ctx.pp.api.auditAll(`?userId=${ctx.users.emp.id}`))
      .body as any[];
    expect(all.some((r) => r.order_paper.id === a.paperId)).toBe(true);
    expect(all.some((r) => r.order_paper.id === b.paperId)).toBe(true);
  });

  it('R4-AG-3 dateFrom / dateTo are IST calendar days, both ends inclusive, either alone', async () => {
    const { a } = await setup();
    const q = (s: string) => ctx.pp.api.auditAll(`?paperId=${a.paperId}&${s}`);
    expect(actions(await q('dateFrom=2097-03-10&dateTo=2097-03-10'))).toEqual([
      'FINALIZED',
      'NIGHT_SUBMITTED',
    ]);
    expect(actions(await q('dateFrom=2097-03-10'))).toEqual([
      'REOPENED',
      'FINALIZED',
      'NIGHT_SUBMITTED',
    ]);
    expect(actions(await q('dateTo=2097-03-09'))).toEqual(['GENERATED']);
  });

  it('R4-AG-4 limit and beforeId walk the whole log newest first', async () => {
    const { a } = await setup();
    const all = (await ctx.pp.audits(a.paperId))
      .map((r) => r.id)
      .sort((x, y) => y - x);
    const walked: number[] = [];
    let cursor: number | undefined;
    for (let i = 0; i < 3; i++) {
      const page = (
        (
          await ctx.pp.api.auditAll(
            `?paperId=${a.paperId}&limit=3${cursor ? `&beforeId=${cursor}` : ''}`,
          )
        ).body as { id: number }[]
      ).map((r) => r.id);
      if (page.length === 0) break;
      walked.push(...page);
      cursor = page[page.length - 1];
    }
    expect(walked).toEqual(all);
  });

  it.each([
    '?paperId=0',
    '?paperId=abc',
    '?dateFrom=2097-03-11&dateTo=2097-03-10',
    '?dateFrom=2097-02-31',
    '?foo=1',
    '?action=FOO',
    '?paperId=1&paperId=2',
  ])('R4-AG-5 %s: 400', async (qs) => {
    expect((await ctx.pp.api.auditAll(qs)).status).toBe(400);
  });

  it('R4-AG-6 paperId is a parameter of the cross-paper log only; EMPLOYEE is refused', async () => {
    const { a } = await setup();
    expect(
      (await ctx.pp.api.audit(a.paperId, undefined, '?paperId=1')).status,
    ).toBe(400);
    expect((await ctx.pp.api.auditAll('', ctx.pp.tk.emp)).status).toBe(403);
  });

  const HEADER = [
    'id',
    'paper_id',
    'sale_date',
    'action',
    'from_status',
    'to_status',
    'user',
    'reason',
    'details',
    'created_at',
  ];

  it('R4-AX-1 per-paper and cross-paper CSV: header, headers, same rows and order as the JSON, user as username', async () => {
    const { a } = await setup();
    const json = (await ctx.pp.api.audit(a.paperId)).body as any[];
    for (const res of [
      await ctx.pp.api.auditExport(a.paperId),
      await ctx.pp.api.auditExport(null, `?paperId=${a.paperId}`),
    ]) {
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^text\/csv/);
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="paper-audit.csv"',
      );
      const rows = parseCsv(res.text);
      expect(rows[0]).toEqual(HEADER);
      expect(rows.slice(1).map((r) => Number(r[0]))).toEqual(
        json.map((r) => r.id),
      );
      expect(rows[1][1]).toBe(String(a.paperId));
      expect(rows[1][2]).toBe(ymd(saleDateOf(0)));
      expect(rows[1][3]).toBe('REOPENED');
      expect(rows[1][6]).toBe(ctx.users.admin.username);
      expect(rows[1][9]).toBe('2097-03-10T18:30:00.000Z');
    }
  });

  it('R4-AX-2 filters and the missing-paper / role rules apply to the export', async () => {
    const { a } = await setup();
    const rows = parseCsv(
      (await ctx.pp.api.auditExport(a.paperId, '?action=FINALIZED')).text,
    );
    expect(rows).toHaveLength(2);
    expect((await ctx.pp.api.auditExport(MISSING)).status).toBe(404);
    expect(
      (await ctx.pp.api.auditExport(a.paperId, '', ctx.pp.tk.emp)).status,
    ).toBe(403);
    expect((await ctx.pp.api.auditExport(null, '', ctx.pp.tk.emp)).status).toBe(
      403,
    );
  });

  it('R4-AX-3 cells are quoted when needed and formula starters are neutralised (=  - @, and tab / CR as implemented)', async () => {
    const s = await ctx.world.newSheet();
    const reasons = [
      'has,comma "quote"\nnewline',
      '=cmd',
      '1',
      '-1',
      '@x',
      '\tx',
      '\rx',
      'plain',
    ];
    await ctx.db.paper_audit_log.createMany({
      data: reasons.map((reason) => ({
        order_paper_id: s.paperId,
        action: 'REOPENED' as never,
        reason,
        details: { a: 1, b: 'x' },
      })),
    });
    const rows = parseCsv((await ctx.pp.api.auditExport(s.paperId)).text).slice(
      1,
    );
    // newest first
    const byReason = rows.map((r) => r[7]).reverse();
    expect(byReason).toEqual([
      'has,comma "quote"\nnewline',
      "'=cmd",
      '1', // a digit string is not a formula starter: only = + - @ TAB CR are prefixed
      "'-1",
      "'@x",
      "'\tx",
      "'\rx",
      'plain',
    ]);
    expect(JSON.parse(rows[0][8])).toEqual({ a: 1, b: 'x' });
  });
});

// ---------------------------------------------------------------------------
describe('R4-SY sheet sync (PA-4.11) and HI-1 route-name snapshot', () => {
  it('R4-SY-1 adds a sheet for a newly active group, audits it once, then adds nothing', async () => {
    const s = await ctx.world.newSheet();
    const g = await ctx.world.addGroup();
    const res = await ctx.pp.api.sync(s.paperId);
    expect(res.status).toBe(200);
    expect(res.body.sheetsAdded).toBeGreaterThanOrEqual(1);
    expect(
      res.body.paper.order_sheet.some((x: any) => x.group_id === g.id),
    ).toBe(true);
    const audit = await ctx.pp.audits(s.paperId, 'GENERATED');
    expect(audit).toHaveLength(1);
    expect(audit[0].details).toMatchObject({
      existingPaper: true,
      sheetsAdded: res.body.sheetsAdded,
    });
    expect((audit[0].details as any).groupIds).toContain(g.id);

    const again = await ctx.pp.api.sync(s.paperId);
    expect(again.body.sheetsAdded).toBe(0);
    expect(await ctx.pp.audits(s.paperId, 'GENERATED')).toHaveLength(1);
  });

  it.each(['NIGHT_SUBMITTED', 'MORNING_SUBMITTED', 'FINALIZED', 'REOPENED'])(
    'R4-SY-2 %s: 400; missing paper 404',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      const res = await ctx.pp.api.sync(s.paperId);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(MSG.SYNC_ONLY_DRAFT(status));
      expect((await ctx.pp.api.sync(MISSING)).status).toBe(404);
    },
  );

  it('R4-SY-3 a failing audit rolls the added sheets back (seam)', async () => {
    const s = await ctx.world.newSheet();
    await ctx.world.addGroup();
    const before = await ctx.db.order_sheet.count({
      where: { order_paper_id: s.paperId },
    });
    auditDown();
    masked500(await ctx.pp.api.sync(s.paperId));
    expect(
      await ctx.db.order_sheet.count({ where: { order_paper_id: s.paperId } }),
    ).toBe(before);
  });

  it('R4-H1 a sheet stores the route name it was generated with and a later rename never reaches it (HI-1)', async () => {
    const g = await ctx.world.addGroup();
    const s = await ctx.world.newSheet({ saleDate: saleDateOf(3) });
    expect((await ctx.pp.api.sync(s.paperId)).status).toBe(200);
    const sheet = await ctx.db.order_sheet.findFirstOrThrow({
      where: { order_paper_id: s.paperId, group_id: g.id },
    });
    expect(sheet.group_name).toBe(g.name);
    await ctx.db.master_group.update({
      where: { id: g.id },
      data: { name: `${g.name}-renamed` },
    });
    expect(
      (await ctx.db.order_sheet.findUniqueOrThrow({ where: { id: sheet.id } }))
        .group_name,
    ).toBe(g.name);
    await ctx.db.master_group.update({
      where: { id: g.id },
      data: { name: g.name },
    });
  });
});

// ---------------------------------------------------------------------------
describe('R4-Q / R4-BD strict queries and by-date (PA-5.2, PA-5.4)', () => {
  it.each([
    ['?foo=1'],
    ['?date=2097-01-01'],
    ['?page=1&page=2'],
    ['?pageSize=1&pageSize=2'],
    ['?page=100001'],
    ['?pageSize=2147483648'],
    ['?page=1e2'],
  ])('R4-Q-1 list %s: 400', async (qs) => {
    expect((await ctx.pp.api.list(qs)).status).toBe(400);
  });

  it('R4-Q-2 an empty paging value is "omitted"; the largest values are accepted and clamped', async () => {
    const res = await ctx.pp.api.list('?page=&pageSize=');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 50 });
    const big = await ctx.pp.api.list('?page=100000&pageSize=2147483647');
    expect(big.status).toBe(200);
    expect(big.body.pageSize).toBe(200);
  });

  it('R4-BD-1 by-date: EMPLOYEE may read; the route is not read as a paper id', async () => {
    const s = await ctx.world.newSheet({ saleDate: saleDateOf(0) });
    const res = await ctx.pp.api.byDate(ymd(saleDateOf(0)), ctx.pp.tk.emp);
    expect(res.status).toBe(200);
    expect(res.body.paper.id).toBe(s.paperId);
  });
});

// ---------------------------------------------------------------------------
describe('R4-A1 the role comes from the database, not from the token (PA-4.8, closes M5)', () => {
  const PAST = '2097-03-09';
  it('R4-A1-1 a token that claims ADMIN for an EMPLOYEE user gets no admin power', async () => {
    ctx.pp.freeze(NOW);
    const forged = ctx.tokenFor({
      id: ctx.users.emp.id,
      username: ctx.users.emp.username,
      role: 'ADMIN',
    });
    const backfill = await ctx.pp.api.generate(
      { date: PAST, reason: 'x' },
      forged,
    );
    expect(backfill.status).toBe(403);
    expect(backfill.body.message).toBe(MSG.BACKFILL_ADMIN_ONLY);
    expect((await ctx.pp.api.finalize(MISSING, forged)).status).toBe(403);
  });

  it('R4-A1-2 a token that claims EMPLOYEE for an ADMIN user keeps the admin power', async () => {
    ctx.pp.freeze(NOW);
    const weak = ctx.tokenFor({
      id: ctx.users.admin.id,
      username: ctx.users.admin.username,
      role: 'EMPLOYEE',
    });
    expect((await ctx.pp.api.finalize(MISSING, weak)).status).toBe(404);
    const res = await ctx.pp.api.generate(
      { date: PAST, reason: 'missed' },
      weak,
    );
    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
describe('R4-H2 generate stores the route name on the sheet (HI-1)', () => {
  it('R4-H2 every generated sheet has group_name = the group name at generation', async () => {
    const t = ctx.pp.freeze(NOW);
    const res = await ctx.pp.api.generate(undefined, t.emp);
    expect(res.status).toBe(200);
    const sheets = await ctx.db.order_sheet.findMany({
      where: { order_paper_id: res.body.paper.id },
      include: { master_group: true },
    });
    expect(sheets.length).toBeGreaterThan(0);
    for (const sh of sheets) expect(sh.group_name).toBe(sh.master_group.name);
  });
});
