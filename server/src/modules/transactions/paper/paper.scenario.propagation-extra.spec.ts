/**
 * Paper: propagation, additional coverage (second-pass review, P0/P1).  Scenarios: N-P1 .. N-P5
 * (spec: PA-4.10, PA-8.4, PA-10.1, PA-10.3, PA-10.4)
 *
 * Same seams as paper.scenario.propagation.spec.ts: the real relay / processor classes are built by hand (the harness
 * stubs them), with the real outbox repository.
 * N-P5 replaces the todo P-F-22: it runs the REAL Dairy Trays forward job body against real ledger data. The outbox row is
 * seeded directly (seam) instead of being produced by a finalize.
 */
import { ConflictException } from '@nestjs/common';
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
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import {
  addVehicle,
  buyTrays,
  dtPaper,
  rebuildLedger,
  seedDairyLine,
  trayProduct,
} from '../../../../test/helper/dairy-trays-helpers.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';
import { PropagationOutboxRelayService } from '../propagation-queue/propagation-outbox.relay.service.js';
import { PropagationQueueProcessor } from '../propagation-queue/propagation-queue.processor.js';
import { ClientTraysPropagationService } from '../client-trays/services/client-trays-propagation.service.js';
import { DairyTraysPropagationService } from '../dairy-trays/services/dairy-trays-propagation.service.js';

vi.setConfig({ testTimeout: 30_000 });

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
const processorWith = (q: ReturnType<typeof fakeQueueSvc>) =>
  new PropagationQueueProcessor(
    ctSvc(),
    dtSvc(),
    q as never,
    outboxRepo(),
    ctx.prisma,
  );
const relayWith = (q: ReturnType<typeof fakeQueueSvc>) =>
  new PropagationOutboxRelayService(outboxRepo(), q as never);
const job = (data: Record<string, unknown>, attemptsMade = 1) =>
  ({ id: 'job-1', data, opts: { attempts: 5 }, attemptsMade }) as never;
const caught = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('expected a rejection');
};

describe('N-P1 a truncated chunk is re-queued, not completed (PA-10.1: chunks of 20)', () => {
  it('N-P1a client trays: row stays PROCESSING, is kept fresh, and the next chunk resumes at the returned sheet', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING');
    await ctx.pp.age(r.id, 3);
    const before = (await row(r.id)).updated_at.getTime();
    vi.spyOn(ctSvc(), 'propagateFromPaperChunk').mockResolvedValue({
      done: false,
      resumeFromSheetId: 5,
    });
    const q = fakeQueueSvc();
    await processorWith(q).process(
      job({ type: 'CLIENT_TRAYS_FORWARD', paperId: s.paperId, outboxId: r.id }),
    );
    expect(q.enqueueClientTraysForward).toHaveBeenCalledWith(
      s.paperId,
      5,
      r.id,
    );
    const after = await row(r.id);
    expect(after.status).toBe('PROCESSING');
    expect(after.updated_at.getTime()).toBeGreaterThan(before);
  });

  it('N-P1b dairy trays: the same with resumeFromPaperId', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PROCESSING', {
      type: 'DAIRY_TRAYS_FORWARD',
    });
    vi.spyOn(dtSvc(), 'propagateFromPaperChunk').mockResolvedValue({
      done: false,
      resumeFromPaperId: 99,
    });
    const q = fakeQueueSvc();
    await processorWith(q).process(
      job({ type: 'DAIRY_TRAYS_FORWARD', paperId: s.paperId, outboxId: r.id }),
    );
    expect(q.enqueueDairyTraysForward).toHaveBeenCalledWith(
      s.paperId,
      99,
      r.id,
    );
    expect((await row(r.id)).status).toBe('PROCESSING');
  });
});

describe('N-P2 relay dispatch by type', () => {
  it('N-P2a CLIENT_TRAYS_CASCADE_FROM_SHEET with a start sheet is dispatched with that sheet', async () => {
    const s = await finalizedPaper();
    const r = await ctx.pp.seedOutbox(s.paperId, 'PENDING', {
      type: 'CLIENT_TRAYS_CASCADE_FROM_SHEET',
      resume: 42,
    });
    const q = fakeQueueSvc();
    await relayWith(q).relay();
    expect(q.enqueueClientTraysCascadeFromSheet).toHaveBeenCalledWith(
      42,
      undefined,
      r.id,
    );
  });

  it('N-P2b a cascade row without a start sheet, and an unknown type: each attempt is counted with the reason, never dispatched', async () => {
    const s = await finalizedPaper();
    const noStart = await ctx.pp.seedOutbox(s.paperId, 'PENDING', {
      type: 'CLIENT_TRAYS_CASCADE_FROM_SHEET',
    });
    const unknown = await ctx.pp.seedOutbox(s.paperId, 'PENDING', {
      type: 'BOGUS',
    });
    const q = fakeQueueSvc();
    await relayWith(q).relay();
    expect(q.enqueueClientTraysCascadeFromSheet).not.toHaveBeenCalled();
    expect(await row(noStart.id)).toMatchObject({
      status: 'PENDING',
      attempts: 1,
    });
    expect((await row(noStart.id)).last_error).toContain(
      'missing resume_from_id',
    );
    expect(await row(unknown.id)).toMatchObject({
      status: 'PENDING',
      attempts: 1,
    });
    expect((await row(unknown.id)).last_error).toContain(
      'Unknown propagation outbox type',
    );
  });
});

describe('N-P3 / N-P4 claiming and the problems list', () => {
  it('N-P3 two relays claiming at once never claim the same row twice (invariant for any interleaving)', async () => {
    const s = await finalizedPaper();
    for (let i = 0; i < 10; i++)
      await ctx.pp.seedOutbox(s.paperId, 'PENDING', { resume: i + 1 });
    const [a, b] = await Promise.all([
      outboxRepo().claimPending(5),
      outboxRepo().claimPending(5),
    ]);
    const ids = [...a, ...b].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('N-P4 problems list: PENDING untouched 9 minutes is not listed, 11 minutes is (PA-10.3)', async () => {
    const s = await finalizedPaper();
    const nine = await ctx.pp.seedOutbox(s.paperId, 'PENDING');
    const eleven = await ctx.pp.seedOutbox(s.paperId, 'PENDING', { resume: 2 });
    await ctx.pp.age(nine.id, 9);
    await ctx.pp.age(eleven.id, 11);
    const ids = ((await ctx.pp.api.problems()).body as { id: number }[]).map(
      (r) => r.id,
    );
    expect(ids).toContain(eleven.id);
    expect(ids).not.toContain(nine.id);
  });
});

describe('N-P5 a later paper that cannot absorb a corrected balance makes the REAL dairy forward job FAIL (PA-4.10, PA-10.1)', () => {
  it('N-P5 FAILED with the conflict in last_error; after the cause is fixed, retry completes the job', async () => {
    const tp = await trayProduct(ctx);
    const v = await addVehicle(ctx);
    const a = await dtPaper(ctx, 0, 'FINALIZED');
    await buyTrays(ctx, a, v, tp.p, tp.dist, 10);
    await rebuildLedger(ctx, a.paperId);
    const b = await dtPaper(ctx, 1, 'FINALIZED');
    await seedDairyLine(ctx, b.paperId, v, tp.trayTypeId, {
      opening: 10,
      taken: 0,
      returned: 10,
    });

    // the earlier paper is corrected to 5 trays: B's stored return of 10 no longer fits
    await ctx.db.purchase_entry.updateMany({
      where: { purchase_paper: { order_paper_id: a.paperId } },
      data: { purchased_qty: 5 },
    });
    const r = await ctx.pp.seedOutbox(a.paperId, 'PROCESSING', {
      type: 'DAIRY_TRAYS_FORWARD',
    });
    const proc = processorWith(fakeQueueSvc());
    const j = job({
      type: 'DAIRY_TRAYS_FORWARD',
      paperId: a.paperId,
      outboxId: r.id,
    });
    const err = await caught(proc.process(j));
    expect(err).toBeInstanceOf(UnrecoverableError);
    await proc.onJobFailed(j, err as Error);

    const failed = await row(r.id);
    expect(failed.status).toBe('FAILED');
    expect(failed.last_error).toBeTruthy();
    expect(failed.last_error).toContain('10'); // the offending return is named
    expect((await ctx.pp.api.propagation(a.paperId)).body).toMatchObject({
      status: 'FAILED',
      failed: 1,
    });
    expect(
      ((await ctx.pp.api.problems()).body as { id: number }[]).some(
        (p) => p.id === r.id,
      ),
    ).toBe(true);

    // fix the cause, retry, run again
    await ctx.db.purchase_entry.updateMany({
      where: { purchase_paper: { order_paper_id: a.paperId } },
      data: { purchased_qty: 10 },
    });
    expect((await ctx.pp.api.retry(a.paperId)).body).toMatchObject({
      requeued: 1,
    });
    expect(await row(r.id)).toMatchObject({
      status: 'PENDING',
      last_error: null,
    });
    await processorWith(fakeQueueSvc()).process(
      job({ type: 'DAIRY_TRAYS_FORWARD', paperId: a.paperId, outboxId: r.id }),
    );
    expect((await row(r.id)).status).toBe('DONE');
  });
});

void ConflictException;
