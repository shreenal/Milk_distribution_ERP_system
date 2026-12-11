/**
 * Paper: concurrency, transactions, errors.
 * Scenarios: P-C-1 .. P-C-10   (spec: PA-8.11, PA-11, PA-13.2, PA-19.4, PA-12)
 *
 * Seams: vi.spyOn of PaperRepository / DistributorTransferPropagationService to raise driver errors (P2028, P2034,
 * P2002, P2003, P2025, plain Error). P-C-6 and P-C-10 are race tests: they assert invariants that must hold for EVERY
 * interleaving, they cannot force one (see coverage map).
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
  dbError,
  details,
  MSG,
  n,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { PaperRepository } from './paper.repository.js';
import { DistributorTransferPropagationService } from '../distributor-transfer/services/distributor-transfer-propagation.service.js';

vi.setConfig({ testTimeout: 30_000 });

let ctx: PaperCtx;
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => ctx.pp.cleanup());

const repo = () => ctx.app.get(PaperRepository, { strict: false });
const csToken = async (paperId: number) =>
  (await ctx.call('get', `/cash-settlement/${paperId}`, ctx.tokens.emp)).body
    .cashSettlementUpdatedAt as string;
const dtToken = async (paperId: number) =>
  (await ctx.call('get', `/distributor-transfer/${paperId}`, ctx.tokens.emp))
    .body.distributorTransferUpdatedAt as string;
const colToken = async (sheetId: number) =>
  (
    await ctx.db.order_sheet.findUniqueOrThrow({ where: { id: sheetId } })
  ).collections_updated_at?.toISOString() ?? null;

describe('P-C double click and retries', () => {
  it('P-C-1 two simultaneous submit-night calls: one 200, the other 409; one audit row', async () => {
    const sc = await ctx.pp.paperScene();
    const [a, b] = await Promise.all([
      ctx.pp.api.submitNight(sc.paperId),
      ctx.pp.api.submitNight(sc.paperId),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect([MSG.NIGHT_DONE('NIGHT_SUBMITTED'), MSG.RETRY]).toContain(
      loser.body.message,
    );
    expect(await ctx.pp.audits(sc.paperId, 'NIGHT_SUBMITTED')).toHaveLength(1);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('NIGHT_SUBMITTED');
  });

  it('P-C-2a serialization failures that never clear: 3 attempts in total, then 409 with the conflict message, nothing saved', async () => {
    const sc = await ctx.pp.paperScene();
    const spy = vi
      .spyOn(repo(), 'submitNightEntry')
      .mockRejectedValue(dbError('P2034'));
    const res = await ctx.pp.api.submitNight(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.RETRY);
    expect(res.headers['retry-after']).toBe('1'); // PA-11.9
    expect(spy).toHaveBeenCalledTimes(3);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('DRAFT');
    expect(await ctx.pp.audits(sc.paperId)).toHaveLength(0);
  });

  it('P-C-2b two serialization failures and then success: the action succeeds on the 3rd attempt', async () => {
    const sc = await ctx.pp.paperScene();
    const r = repo();
    const real = r.submitNightEntry.bind(r);
    const spy = vi
      .spyOn(r, 'submitNightEntry')
      .mockRejectedValueOnce(dbError('P2034'))
      .mockRejectedValueOnce(dbError('P2034'))
      .mockImplementation(((...args: never[]) =>
        (real as (...a: never[]) => unknown)(...args)) as never);
    const res = await ctx.pp.api.submitNight(sc.paperId);
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(3);
    expect(await ctx.pp.audits(sc.paperId, 'NIGHT_SUBMITTED')).toHaveLength(1);
  });
});

describe('P-C-3 time limit', () => {
  it('P-C-3a reopen: a transaction that timed out is 409 "took too long", nothing saved', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    vi.spyOn(repo(), 'reopenPaper').mockRejectedValue(dbError('P2028'));
    const res = await ctx.pp.api.reopen(s.paperId, { reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.headers['retry-after']).toBe('1'); // PA-11.9
    expect(res.body.message).toBe(MSG.TIMEOUT);
    expect((await ctx.pp.paper(s.paperId)).status).toBe('FINALIZED');
    expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
  });

  it('P-C-3b revert: 409 "took too long", nothing saved', async () => {
    const s = await ctx.world.newSheet({ status: 'MORNING_SUBMITTED' });
    vi.spyOn(repo(), 'revertMorningSubmit').mockRejectedValue(dbError('P2028'));
    const res = await ctx.pp.api.revert(s.paperId, { reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.TIMEOUT);
    expect((await ctx.pp.paper(s.paperId)).status).toBe('MORNING_SUBMITTED');
    expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
  });

  it('P-C-3c mark no-operation: 409 "took too long", flag unchanged', async () => {
    const s = await ctx.world.newSheet();
    vi.spyOn(repo(), 'setSheetsNoOperation').mockRejectedValue(
      dbError('P2028'),
    );
    const res = await ctx.pp.api.noOp(s.paperId, {
      sheetIds: [s.sheetId],
      noOperation: true,
    });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.TIMEOUT);
    expect((await ctx.sheetRow(s.sheetId)).no_operation).toBe(false);
  });

  it('P-C-3d finalize (heavy action): 409 "took too long", status, outbox and audit unchanged', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    await ctx.pp.prev(sc);
    vi.spyOn(
      ctx.app.get(DistributorTransferPropagationService, { strict: false }),
      'propagate',
    ).mockRejectedValue(dbError('P2028'));
    const res = await ctx.pp.api.finalize(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.TIMEOUT);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('MORNING_SUBMITTED');
    expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(0);
    expect(await ctx.pp.audits(sc.paperId, 'FINALIZED')).toHaveLength(0);
  });

  // PA-11.3 binds 10 s (generate, reopen, revert, no-operation) and 30 s (submit-night, submit-morning, finalize,
  // readiness). The value is not observable through the API and PrismaService is a Proxy-wrapped client, so a spy on
  // $transaction would assert internals. Blocker reported in the coverage map instead of a workaround.
  it.todo(
    'P-C-3e the per-action limits (10 s / 30 s) are the ones applied (no observable seam)',
  );
});

describe('P-C-4 / P-C-5 order_paper.updated_at as the Cash Settlement and Distributor Transfer token (PA-8.11)', () => {
  it('P-C-4a a Paper status action (reopen) makes an open Cash Settlement screen stale: its next save is 409', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const stale = await csToken(s.paperId);
    expect((await ctx.pp.api.reopen(s.paperId, { reason: 'fix' })).status).toBe(
      200,
    );
    const res = await ctx.call(
      'post',
      `/cash-settlement/${s.paperId}/route-expenses`,
      ctx.tokens.emp,
      {
        expenses: [],
        expectedUpdatedAt: stale,
      },
    );
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/changed since you last loaded it/);

    const fresh = await ctx.call(
      'post',
      `/cash-settlement/${s.paperId}/route-expenses`,
      ctx.tokens.emp,
      {
        expenses: [],
        expectedUpdatedAt: await csToken(s.paperId),
      },
    );
    expect(fresh.status).toBe(200);
  });

  it('P-C-4b the same for an open Distributor Transfer screen: its next generate is 409', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const stale = await dtToken(s.paperId);
    expect((await ctx.pp.api.reopen(s.paperId, { reason: 'fix' })).status).toBe(
      200,
    );
    const res = await ctx.call(
      'post',
      `/distributor-transfer/${s.paperId}/generate`,
      ctx.tokens.emp,
      {
        expectedUpdatedAt: stale,
      },
    );
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/changed since you last loaded it/);
  });

  it('P-C-5 a Collections save that creates a positive cash collection makes them stale; an office-cash-only save does not; the Paper is unaffected', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' });
    const T = await csToken(sc.paperId);
    const paperBefore = await ctx.pp.paper(sc.paperId);
    const saveCs = (token: string) =>
      ctx.call(
        'post',
        `/cash-settlement/${sc.paperId}/route-expenses`,
        ctx.tokens.emp,
        { expenses: [], expectedUpdatedAt: token },
      );

    // office cash only: the token does not move
    const night = await ctx.call(
      'post',
      `/collections/sheet/${sc.sheetId}/milk/night-save`,
      ctx.tokens.emp,
      {
        entries: [{ clientId: sc.c.id, officeCashCollection: 10 }],
        expectedUpdatedAt: await colToken(sc.sheetId),
      },
    );
    expect(night.status).toBe(200);
    expect((await ctx.pp.paper(sc.paperId)).updated_at.getTime()).toBe(
      paperBefore.updated_at.getTime(),
    );
    expect((await saveCs(T)).status).toBe(200);

    // a positive cash collection: the token moves
    const morning = await ctx.call(
      'post',
      `/collections/sheet/${sc.sheetId}/milk/morning-save`,
      ctx.tokens.emp,
      {
        entries: [
          { clientId: sc.c.id, cashCollection: 50, chequeCollection: 0 },
        ],
        expectedUpdatedAt: await colToken(sc.sheetId),
      },
    );
    expect(morning.status).toBe(200);
    expect(
      (await ctx.pp.paper(sc.paperId)).updated_at.getTime(),
    ).toBeGreaterThan(paperBefore.updated_at.getTime());
    const stale = await saveCs(T);
    expect(stale.status).toBe(409);
    expect(stale.body.message).toMatch(/changed since you last loaded it/);

    const after = await ctx.pp.paper(sc.paperId);
    expect(after.status).toBe('NIGHT_SUBMITTED');
    expect((await ctx.pp.api.readiness(sc.paperId)).status).toBe(200);
  });
});

describe('P-C-6 / P-C-7 snapshots', () => {
  // Invariant for any interleaving: a paper that ended NIGHT_SUBMITTED was validated against the orders it now holds.
  it('P-C-6 an Orders save racing night submit: never a submitted paper with no positive order, never a 5xx', async () => {
    const sc = await ctx.pp.paperScene();
    const token = await ctx.tokenOf(sc.sheetId);
    const [submit, save] = await Promise.all([
      ctx.pp.api.submitNight(sc.paperId),
      ctx.api.night(sc.sheetId, [n(sc.c, sc.p, 0)], token),
    ]);
    expect(submit.status).toBeLessThan(500);
    expect(save.status).toBeLessThan(500);

    const status = (await ctx.pp.paper(sc.paperId)).status;
    const positive = await ctx.db.order_sheet_items.count({
      where: { order_sheet_id: sc.sheetId, ordered_qty: { gt: 0 } },
    });
    if (status === 'NIGHT_SUBMITTED') {
      expect(submit.status).toBe(200);
      expect(positive).toBeGreaterThan(0);
    } else {
      expect(submit.status).toBeGreaterThanOrEqual(400);
    }
  });

  it('P-C-7 readiness is only a snapshot: data changed after it is caught by the real action (400)', async () => {
    const sc = await ctx.pp.paperScene();
    const dry = await ctx.pp.api.readiness(sc.paperId);
    expect(dry.body).toMatchObject({ action: 'SUBMIT_NIGHT', ready: true });

    await ctx.seedNight(sc.sheet, [n(sc.c, sc.p, 0)]);
    const real = await ctx.pp.api.submitNight(sc.paperId);
    expect(real.status).toBe(400);
    expect(real.body.message).toBe(MSG.NIGHT_NOT_READY);
    expect(details(real).length).toBeGreaterThan(0);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('DRAFT');
  });
});

describe('P-C-8 / P-C-9 error body', () => {
  it.each([
    ['P2002', 409],
    ['P2003', 409],
    ['P2025', 404],
  ])(
    'P-C-8 database error %s is translated to %i and carries the request id',
    async (code, expected) => {
      const sc = await ctx.pp.paperScene();
      vi.spyOn(repo(), 'submitNightEntry').mockRejectedValue(dbError(code));
      const res = await ctx.pp.api.submitNight(sc.paperId);
      expect(res.status).toBe(expected);
      expect(res.body.statusCode).toBe(expected);
      expect(res.body.requestId).toBeTruthy();
      expect(res.headers['x-request-id']).toBe(res.body.requestId);
      expect((await ctx.pp.paper(sc.paperId)).status).toBe('DRAFT');
    },
  );

  it('P-C-9a an unexpected error: masked 500 with the request id in body and header (seam: middleware)', async () => {
    const sc = await ctx.pp.paperScene();
    vi.spyOn(repo(), 'submitNightEntry').mockRejectedValue(
      new Error('secret internal detail'),
    );
    const res = await ctx.pp.api.submitNight(sc.paperId);
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Internal server error');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
    expect(res.body.requestId).toBeTruthy();
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
  });

  it('P-C-9b a well-formed incoming x-request-id is kept; a malformed one is replaced', async () => {
    const kept = await ctx
      .call('get', '/papers/2147483647', ctx.tokens.emp)
      .set('x-request-id', 'req-abc_1.2');
    expect(kept.status).toBe(404);
    expect(kept.headers['x-request-id']).toBe('req-abc_1.2');
    expect(kept.body.requestId).toBe('req-abc_1.2');

    const replaced = await ctx
      .call('get', '/papers/2147483647', ctx.tokens.emp)
      .set('x-request-id', 'bad id with spaces');
    expect(replaced.headers['x-request-id']).not.toBe('bad id with spaces');
    expect(replaced.headers['x-request-id']).toBeTruthy();
  });
});

describe('P-C-10 retry / dismiss racing finalize', () => {
  // Invariant for any interleaving: finalize either saw the FAILED row (409, nothing changed) or the dismissed one.
  it('P-C-10 dismiss of the previous paper racing finalize: dismiss succeeds; finalize is a clean 200 or the PA-8.4 409', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(sc);
    const failed = await ctx.pp.seedOutbox(previous.paperId, 'FAILED', {
      error: 'x',
    });

    const [fin, dis] = await Promise.all([
      ctx.pp.api.finalize(sc.paperId),
      ctx.pp.api.dismiss(previous.paperId, { reason: 'accepted' }),
    ]);
    expect(dis.status).toBe(200);
    expect([200, 409]).toContain(fin.status);

    const row = await ctx.db.propagation_outbox.findUniqueOrThrow({
      where: { id: failed.id },
    });
    expect(row.status).toBe('DISMISSED');
    const paper = await ctx.pp.paper(sc.paperId);
    if (fin.status === 200) {
      expect(paper.status).toBe('FINALIZED');
      expect(await ctx.pp.audits(sc.paperId, 'FINALIZED')).toHaveLength(1);
    } else {
      expect(paper.status).toBe('MORNING_SUBMITTED');
      expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(0);
      expect(await ctx.pp.audits(sc.paperId, 'FINALIZED')).toHaveLength(0);
    }
  });
});
