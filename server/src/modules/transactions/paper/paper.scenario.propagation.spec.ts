/**
 * Paper: propagation (admin) and the outbox.
 * Scenarios: P-PR-1 .. P-PR-19   (spec: PA-8.4, PA-9.3, PA-10, PA-20.1; revision 2: PA-10.4, PA-10.7, PA-10.8)
 *
 * The harness stubs the relay and the processor. P-PR-3, 11..15 construct the REAL relay / processor classes by hand
 * with the real outbox repository and a fake queue service (seam). The tray propagation services are spied so no
 * ledger data is needed.
 *
 * P-PR-17 (revision 2): the old "a stale FAILED row keeps blocking" expectation is superseded by PA-10.7. What still
 * holds, and is asserted here, is that a DONE row of ANOTHER type or resume point does not clear a FAILED row.
 */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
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
  MSG,
  ymd,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
import { PropagationOutboxRelayService } from '../propagation-queue/propagation-outbox.relay.service.js';
import { PropagationQueueProcessor } from '../propagation-queue/propagation-queue.processor.js';
import { PropagationQueueService } from '../propagation-queue/propagation-queue.service.js';
import { ClientTraysPropagationService } from '../client-trays/services/client-trays-propagation.service.js';
import { DairyTraysPropagationService } from '../dairy-trays/services/dairy-trays-propagation.service.js';
import {
  PROPAGATION_OUTBOX_DISPATCH_TIMEOUT_MS,
  PROPAGATION_OUTBOX_RELAY_INTERVAL_MS,
} from '../propagation-queue/propagation-queue.constants.js';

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

const outboxRepo = () =>
  ctx.app.get(PropagationOutboxRepository, { strict: false });
const ctSvc = () =>
  ctx.app.get(ClientTraysPropagationService, { strict: false });
const dtSvc = () =>
  ctx.app.get(DairyTraysPropagationService, { strict: false });
const row = (id: number) =>
  ctx.db.propagation_outbox.findUniqueOrThrow({ where: { id } });
const finalizedPaper = () => ctx.world.newSheet({ status: 'FINALIZED' });

const fakeQueueSvc = () => ({
  enqueueClientTraysForward: vi.fn().mockResolvedValue(undefined),
  enqueueClientTraysCascadeFromSheet: vi.fn().mockResolvedValue(undefined),
  enqueueDairyTraysForward: vi.fn().mockResolvedValue(undefined),
});
const relayWith = (q: ReturnType<typeof fakeQueueSvc>) =>
  new PropagationOutboxRelayService(outboxRepo(), q as never);
const processor = () =>
  new PropagationQueueProcessor(
    ctSvc(),
    dtSvc(),
    fakeQueueSvc() as never,
    outboxRepo(),
    ctx.prisma,
  );
const job = (data: Record<string, unknown>, attemptsMade = 1) =>
  ({ id: 'job-1', data, opts: { attempts: 5 }, attemptsMade }) as never;
const ctJob = (paperId: number, outboxId: number, attemptsMade = 1) =>
  job({ type: 'CLIENT_TRAYS_FORWARD', paperId, outboxId }, attemptsMade);
const caught = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('expected a rejection');
};

describe('P-PR retry', () => {
  it('P-PR-1 two FAILED rows: requeued 2, PENDING, attempts 0, last_error cleared, audited', async () => {
    const s = await finalizedPaper();
    const a = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      error: 'boom',
      attempts: 5,
    });
    const b = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      type: 'DAIRY_TRAYS_FORWARD',
      error: 'bang',
      attempts: 3,
    });
    const done = await ctx.pp.seedOutbox(s.paperId, 'DONE');
    const dismissed = await ctx.pp.seedOutbox(s.paperId, 'DISMISSED', {
      error: 'old',
    });

    const res = await ctx.pp.api.retry(s.paperId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ requeued: 2 });
    expect(res.body.propagation).toMatchObject({
      status: 'IN_PROGRESS',
      pending: 2,
      failed: 0,
      done: 1,
      dismissed: 1,
    });
    for (const id of [a.id, b.id]) {
      expect(await row(id)).toMatchObject({
        status: 'PENDING',
        attempts: 0,
        last_error: null,
      });
    }
    expect((await row(done.id)).status).toBe('DONE');
    expect(await row(dismissed.id)).toMatchObject({
      status: 'DISMISSED',
      last_error: 'old',
    });

    const audit = await ctx.pp.audits(s.paperId, 'PROPAGATION_RETRIED');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      user_id: ctx.users.admin.id,
      details: { requeued: 2 },
    });
  });

  it.each([
    'DRAFT',
    'NIGHT_SUBMITTED',
    'MORNING_SUBMITTED',
    'FINALIZED',
    'REOPENED',
  ])(
    'P-PR-1 / P-PR-10 retry is not gated by paper status (PA-10.8): %s',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
      const res = await ctx.pp.api.retry(s.paperId);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ requeued: 1 });
    },
  );

  it('P-PR-2 no FAILED rows: requeued 0 and no audit', async () => {
    const s = await finalizedPaper();
    await ctx.pp.seedOutbox(s.paperId, 'DONE');
    const res = await ctx.pp.api.retry(s.paperId);
    expect(res.body).toMatchObject({ requeued: 0 });
    expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
  });

  it('P-PR-3 a retried row whose cause persists fails again with the same detail (seam: real processor, spied tray service)', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      error: 'first',
      attempts: 5,
    });
    expect((await ctx.pp.api.retry(s.paperId)).body).toMatchObject({
      requeued: 1,
    });

    const conflict = new ConflictException({
      message: 'Return discrepancy',
      details: ['Client X: returned 9, outstanding 4'],
    });
    vi.spyOn(ctSvc(), 'propagateFromPaperChunk').mockRejectedValue(conflict);
    const proc = processor();
    const j = ctJob(s.paperId, r.id);
    const err = await caught(proc.process(j));
    await proc.onJobFailed(j, err as Error);

    const after = await row(r.id);
    expect(after.status).toBe('FAILED');
    expect(after.last_error).toContain('Client X: returned 9, outstanding 4');
  });
});

describe('P-PR dismiss', () => {
  it('P-PR-4 FAILED rows become DISMISSED (kept with their error), audited with the reason and each row', async () => {
    const s = await finalizedPaper();
    const a = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'boom' });
    const b = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      type: 'DAIRY_TRAYS_FORWARD',
      error: 'bang',
    });
    const pending = await ctx.pp.seedOutbox(s.paperId, 'PENDING');

    const res = await ctx.pp.api.dismiss(s.paperId, { reason: '  accepted  ' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ dismissed: 2 });
    expect(res.body.propagation).toMatchObject({
      status: 'IN_PROGRESS',
      pending: 1,
      failed: 0,
      dismissed: 2,
    });
    expect(await row(a.id)).toMatchObject({
      status: 'DISMISSED',
      last_error: 'boom',
    });
    expect(await row(b.id)).toMatchObject({
      status: 'DISMISSED',
      last_error: 'bang',
    });
    expect((await row(pending.id)).status).toBe('PENDING');

    const audit = (await ctx.pp.audits(s.paperId, 'PROPAGATION_DISMISSED'))[0];
    expect(audit).toMatchObject({
      reason: 'accepted',
      user_id: ctx.users.admin.id,
    });
    const list = (
      audit.details as { dismissed: { id: number; type: string }[] }
    ).dismissed;
    expect(list.map((d) => d.id).sort()).toEqual([a.id, b.id].sort());
    expect(list.map((d) => d.type).sort()).toEqual([
      'CLIENT_TRAYS_FORWARD',
      'DAIRY_TRAYS_FORWARD',
    ]);
    expect(JSON.stringify(audit.details)).toContain('boom');
    expect(JSON.stringify(audit.details)).toContain('bang');
  });

  it('P-PR-5 nothing FAILED: dismissed 0 and no audit', async () => {
    const s = await finalizedPaper();
    const res = await ctx.pp.api.dismiss(s.paperId, { reason: 'x' });
    expect(res.body).toMatchObject({ dismissed: 0 });
    expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
  });

  it.each([
    ['missing', {}],
    ['empty', { reason: '' }],
    ['whitespace', { reason: '   ' }],
    ['number', { reason: 5 }],
    ['1001 characters', { reason: 'x'.repeat(1001) }],
    ['extra field', { reason: 'x', foo: 1 }],
  ])(
    'P-PR-6 invalid reason (%s): 400, rows stay FAILED',
    async (_label, body) => {
      const s = await finalizedPaper();
      const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
      expect((await ctx.pp.api.dismiss(s.paperId, body)).status).toBe(400);
      expect((await row(r.id)).status).toBe('FAILED');
      expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
    },
  );

  it('P-PR-6 a reason of 1000 characters (trimmed) is accepted', async () => {
    const s = await finalizedPaper();
    await ctx.pp.seedOutbox(s.paperId, 'FAILED');
    const res = await ctx.pp.api.dismiss(s.paperId, {
      reason: ` ${'r'.repeat(1000)} `,
    });
    expect(res.status).toBe(200);
    expect(
      (await ctx.pp.audits(s.paperId, 'PROPAGATION_DISMISSED'))[0].reason,
    ).toBe('r'.repeat(1000));
  });

  it('P-PR-7 dismissed rows: not listed as problems, do not block the next finalize, counted but ignored for status', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(sc);
    const r = await ctx.pp.seedOutbox(previous.paperId, 'FAILED', {
      error: 'x',
    });
    expect((await ctx.pp.api.finalize(sc.paperId)).status).toBe(409);

    await ctx.pp.api.dismiss(previous.paperId, { reason: 'accepted' });
    const summary = (await ctx.pp.api.propagation(previous.paperId)).body;
    expect(summary).toMatchObject({
      status: 'COMPLETE',
      failed: 0,
      dismissed: 1,
    });
    const problems = (await ctx.pp.api.problems()).body as { id: number }[];
    expect(problems.some((p) => p.id === r.id)).toBe(false);
    expect((await ctx.pp.api.finalize(sc.paperId)).status).toBe(200);
  });

  it.each([
    ['retry', (id: number) => ctx.pp.api.retry(id)],
    ['dismiss', (id: number) => ctx.pp.api.dismiss(id, { reason: 'x' })],
  ])('P-PR-10 %s on a missing paper: 404', async (_name, call) => {
    expect((await call(MISSING)).status).toBe(404);
  });

  it('P-PR-9 EMPLOYEE: retry, dismiss and problems are 403 and nothing changes', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
    expect((await ctx.pp.api.retry(s.paperId, ctx.pp.tk.emp)).status).toBe(403);
    expect(
      (await ctx.pp.api.dismiss(s.paperId, { reason: 'x' }, ctx.pp.tk.emp))
        .status,
    ).toBe(403);
    expect((await ctx.pp.api.problems(ctx.pp.tk.emp)).status).toBe(403);
    expect((await row(r.id)).status).toBe('FAILED');
    expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);
  });
});

describe('P-PR problems list and summary', () => {
  it('P-PR-8a FAILED rows and rows stuck more than 10 minutes, oldest first; fresh, DONE and DISMISSED rows are not listed', async () => {
    const s = await finalizedPaper();
    const failed = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
    const stuckPending = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const stuckProcessing = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    const freshPending = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const youngProcessing = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    const done = await ctx.pp.seedOutbox(s.paperId, 'DONE');
    const dismissed = await ctx.pp.seedOutbox(s.paperId, 'DISMISSED');
    await ctx.pp.age(stuckPending.id, 11);
    await ctx.pp.age(stuckProcessing.id, 11);
    await ctx.pp.age(youngProcessing.id, 5);

    const res = await ctx.pp.api.problems();
    expect(res.status).toBe(200);
    const ours = new Set(
      [
        failed,
        stuckPending,
        stuckProcessing,
        freshPending,
        youngProcessing,
        done,
        dismissed,
      ].map((r) => r.id),
    );
    const listed = (res.body as { id: number }[])
      .map((r) => r.id)
      .filter((id) => ours.has(id));
    expect(listed).toEqual([failed.id, stuckPending.id, stuckProcessing.id]);
  });

  it('P-PR-8b at most 200 rows, ascending by id', async () => {
    const s = await finalizedPaper();
    await ctx.db.propagation_outbox.createMany({
      data: Array.from({ length: 201 }, () => ({
        type: 'CLIENT_TRAYS_FORWARD',
        paper_id: s.paperId,
        status: 'FAILED',
      })),
    });
    const ids = ((await ctx.pp.api.problems()).body as { id: number }[]).map(
      (r) => r.id,
    );
    expect(ids).toHaveLength(200);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it('P-PR-17 a DONE row of another type or resume point does NOT clear a FAILED row (only the same key does, PA-10.7)', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(sc);
    const failed = await ctx.pp.seedOutbox(previous.paperId, 'FAILED', {
      error: 'x',
    });
    const otherType = await ctx.pp.seedOutbox(previous.paperId, 'PROCESSING', {
      type: 'DAIRY_TRAYS_FORWARD',
    });
    const otherResume = await ctx.pp.seedOutbox(
      previous.paperId,
      'PROCESSING',
      { resume: 99 },
    );
    await outboxRepo().markDone(otherType.id);
    await outboxRepo().markDone(otherResume.id);

    expect((await row(failed.id)).status).toBe('FAILED');
    expect((await ctx.pp.api.propagation(previous.paperId)).body).toMatchObject(
      { status: 'FAILED', failed: 1, done: 2 },
    );
    const res = await ctx.pp.api.finalize(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.PREV_PROP_FAILED(ymd(previous.saleDate)));
  });

  it('P-PR-19 a newer DONE row of the same paper/type/resume point turns older FAILED rows into DISMISSED; others are untouched; the next finalize is not blocked', async () => {
    const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED' });
    const previous = await ctx.pp.prev(sc);
    const pid = previous.paperId;
    const old = await ctx.pp.seedOutbox(pid, 'FAILED', {
      error: 'old failure',
    });
    const otherType = await ctx.pp.seedOutbox(pid, 'FAILED', {
      type: 'DAIRY_TRAYS_FORWARD',
      error: 'other type',
    });
    const otherResume = await ctx.pp.seedOutbox(pid, 'FAILED', {
      resume: 5,
      error: 'other resume',
    });
    const newer = await ctx.pp.seedOutbox(pid, 'PROCESSING');
    const laterFailed = await ctx.pp.seedOutbox(pid, 'FAILED', {
      error: 'later than the done row',
    });
    await ctx.pp.seedOutbox(pid, 'DONE'); // keep ids ordered: laterFailed.id < this

    await outboxRepo().markDone(newer.id);

    expect(await row(old.id)).toMatchObject({
      status: 'DISMISSED',
      last_error: 'old failure',
    });
    expect((await row(otherType.id)).status).toBe('FAILED');
    expect((await row(otherResume.id)).status).toBe('FAILED');
    expect((await row(laterFailed.id)).status).toBe('FAILED');
    expect((await row(newer.id)).status).toBe('DONE');
    expect(await ctx.pp.audits(pid)).toHaveLength(0); // a system action is not audited

    // clean case: only the same-key failure existed
    const sc2 = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED', k: 10 });
    const prev2 = await ctx.pp.prev(sc2);
    const f = await ctx.pp.seedOutbox(prev2.paperId, 'FAILED', { error: 'x' });
    const n2 = await ctx.pp.seedOutbox(prev2.paperId, 'PROCESSING');
    await outboxRepo().markDone(n2.id);
    expect((await row(f.id)).status).toBe('DISMISSED');
    expect((await ctx.pp.api.propagation(prev2.paperId)).body).toMatchObject({
      status: 'COMPLETE',
      failed: 0,
      dismissed: 1,
    });
    expect((await ctx.pp.api.finalize(sc2.paperId)).status).toBe(200);
  });

  it('P-PR-18 reopen and finalize are allowed whatever the propagation state', async () => {
    const s = await finalizedPaper();
    const pending = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const failed = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
    expect((await ctx.pp.api.reopen(s.paperId, { reason: 'fix' })).status).toBe(
      200,
    );
    expect((await row(pending.id)).status).toBe('PENDING');
    expect((await row(failed.id)).status).toBe('FAILED');

    const sc = await ctx.pp.paperScene({ status: 'REOPENED', k: 20 });
    await ctx.pp.prev(sc);
    await ctx.pp.seedOutbox(sc.paperId, 'PROCESSING');
    expect((await ctx.pp.api.finalize(sc.paperId)).status).toBe(200);
  });
});

describe('P-PR relay and worker (seam: real classes constructed by hand)', () => {
  it('P-PR-11 a PENDING row is claimed by one relay tick (every 5 s) and handed to the queue; the worker then marks it DONE', async () => {
    expect(PROPAGATION_OUTBOX_RELAY_INTERVAL_MS).toBe(5000);
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const q = fakeQueueSvc();
    await relayWith(q).relay();
    expect(q.enqueueClientTraysForward).toHaveBeenCalledWith(
      s.paperId,
      undefined,
      r.id,
    );
    expect((await row(r.id)).status).toBe('PROCESSING');

    vi.spyOn(ctSvc(), 'propagateFromPaperChunk').mockResolvedValue({
      done: true,
    });
    await processor().process(ctJob(s.paperId, r.id));
    expect((await row(r.id)).status).toBe('DONE');
  });

  it('P-PR-12 a row untouched in PROCESSING for 2 minutes goes back to PENDING; a recent one stays', async () => {
    const s = await finalizedPaper();
    const stuck = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    const recent = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    await ctx.pp.age(stuck.id, 3);
    await relayWith(fakeQueueSvc()).requeueStuck();
    expect((await row(stuck.id)).status).toBe('PENDING');
    expect((await row(recent.id)).status).toBe('PROCESSING');
  });

  it('P-PR-13 a business failure (HttpException) fails at once; last_error carries the message and at most 25 details', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    const many = Array.from(
      { length: 30 },
      (_, i) => `detail-${String(i + 1).padStart(2, '0')}`,
    );
    vi.spyOn(ctSvc(), 'propagateFromPaperChunk').mockRejectedValue(
      new ConflictException({ message: 'Return discrepancy', details: many }),
    );
    const proc = processor();
    const j = ctJob(s.paperId, r.id, 1); // first attempt, yet final: the failure cannot succeed on retry
    const err = await caught(proc.process(j));
    expect(err).toBeInstanceOf(UnrecoverableError);
    const msg = (err as Error).message;
    expect(msg).toContain('Return discrepancy');
    expect(msg).toContain('detail-01');
    expect(msg).toContain('detail-25');
    expect(msg).not.toContain('detail-26');
    expect(msg).toContain('and 5 more');

    await proc.onJobFailed(j, err as Error);
    expect(await row(r.id)).toMatchObject({
      status: 'FAILED',
      last_error: msg,
      attempts: 1,
    });
  });

  it('P-PR-13 a failure without details keeps its plain message', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    vi.spyOn(ctSvc(), 'propagateFromPaperChunk').mockRejectedValue(
      new NotFoundException('Order sheet 5 not found'),
    );
    const proc = processor();
    const j = ctJob(s.paperId, r.id);
    const err = await caught(proc.process(j));
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect((err as Error).message).toBe('Order sheet 5 not found');
  });

  it('P-PR-14 a transient failure is not final until the 5th attempt, then FAILED; the queue is set to 5 attempts with backoff', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    vi.spyOn(dtSvc(), 'propagateFromPaperChunk').mockRejectedValue(
      new Error('connection reset'),
    );
    const proc = processor();
    const data = {
      type: 'DAIRY_TRAYS_FORWARD',
      paperId: s.paperId,
      outboxId: r.id,
    };

    const err = await caught(proc.process(job(data, 2)));
    expect(err).not.toBeInstanceOf(UnrecoverableError);
    await proc.onJobFailed(job(data, 2), err as Error);
    expect((await row(r.id)).status).toBe('PROCESSING'); // BullMQ retries it

    await proc.onJobFailed(job(data, 5), err as Error);
    expect(await row(r.id)).toMatchObject({ status: 'FAILED', attempts: 5 });

    const queue = {
      getJob: vi.fn().mockResolvedValue(undefined),
      add: vi.fn().mockResolvedValue({}),
    };
    await new PropagationQueueService(queue as never).enqueueClientTraysForward(
      1,
      undefined,
      9,
    );
    expect(queue.add).toHaveBeenCalledWith(
      'client-trays-forward',
      expect.anything(),
      expect.objectContaining({
        attempts: 5,
        backoff: expect.objectContaining({ type: 'exponential' }),
      }),
    );
  });

  it('P-PR-15a Redis unreachable (dispatch hangs): the attempt times out after 10 s and is counted, the row goes back to PENDING', async () => {
    expect(PROPAGATION_OUTBOX_DISPATCH_TIMEOUT_MS).toBe(10_000); // production value stays pinned
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const q = fakeQueueSvc();
    q.enqueueClientTraysForward.mockImplementation(
      () => new Promise(() => undefined),
    );
    const relay = relayWith(q);
    (relay as unknown as { dispatchTimeoutMs: number }).dispatchTimeoutMs = 300;
    await relay.relay();
    const after = await row(r.id);
    expect(after.status).toBe('PENDING');
    expect(after.attempts).toBe(1);
    expect(after.last_error).toContain('timed out');
  }, 10_000);

  it('P-PR-15b dispatch errors are counted; the 5th failed attempt makes the row FAILED', async () => {
    const s = await finalizedPaper();
    const first = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const q = fakeQueueSvc();
    q.enqueueClientTraysForward.mockRejectedValue(new Error('redis down'));
    await relayWith(q).relay();
    expect(await row(first.id)).toMatchObject({
      status: 'PENDING',
      attempts: 1,
      last_error: 'redis down',
    });

    const last = await ctx.pp.seedOutbox(s.paperId, 'PENDING', {
      attempts: 4,
      resume: 3,
    });
    await relayWith(q).relay();
    expect(await row(last.id)).toMatchObject({ status: 'FAILED', attempts: 5 });
  });

  it('P-PR-16 enqueue reuses a PENDING row with the same type, paper and resume point; a different key creates another', async () => {
    const s = await finalizedPaper();
    const repo = outboxRepo();
    const a = await repo.enqueue(
      'CLIENT_TRAYS_FORWARD',
      s.paperId,
      null,
      ctx.prisma,
    );
    const b = await repo.enqueue(
      'CLIENT_TRAYS_FORWARD',
      s.paperId,
      null,
      ctx.prisma,
    );
    expect(b.id).toBe(a.id);
    expect(await ctx.pp.outbox(s.paperId)).toHaveLength(1);

    await repo.enqueue('CLIENT_TRAYS_FORWARD', s.paperId, 7, ctx.prisma);
    await repo.enqueue('DAIRY_TRAYS_FORWARD', s.paperId, null, ctx.prisma);
    expect(await ctx.pp.outbox(s.paperId)).toHaveLength(3);
  });
});
