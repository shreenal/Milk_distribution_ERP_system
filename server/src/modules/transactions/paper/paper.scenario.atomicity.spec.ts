/**
 * Paper: atomicity and finalize ordering (second-pass review, P0).
 * Scenarios: N-T1 .. N-T4   (spec: PA-11.1, PA-8.7, PA-20.1, PA-10.4, PA-10.6; INV-2, INV-3, INV-6)
 *
 * The first-pass atomicity tests inject the failure BEFORE the first write (or at the status write itself), so they
 * stay green even if the audit row were written outside the transaction. Here the failure is injected at the AUDIT
 * write, which is the LAST write of every action: everything before it must roll back (seam: vi.spyOn of
 * PaperRepository.createAuditLog / .finalizePaper with a plain Error, which is not retried and surfaces as a masked 500).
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
  m,
  saleDateOf,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import { PaperRepository } from './paper.repository.js';
import { DistributorTransferPropagationService } from '../distributor-transfer/services/distributor-transfer-propagation.service.js';
import { PropagationOutboxRepository } from '../propagation-queue/propagation-outbox.repository.js';

vi.setConfig({ testTimeout: 30_000 });

const NOW = '2097-03-10T10:00:00Z';
const ORDERING = '2097-03-11';

let ctx: PaperCtx;
beforeAll(async () => {
  ctx = await createPaperTestContext();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => ctx.pp.cleanup());

const repo = () => ctx.app.get(PaperRepository, { strict: false });
const auditDown = () =>
  vi.spyOn(repo(), 'createAuditLog').mockRejectedValue(new Error('audit down'));
const masked500 = (res: { status: number; body: any }) => {
  expect(res.status).toBe(500);
  expect(res.body.message).toBe('Internal server error');
};
const finalizable = async (supplier?: 'A' | 'B') => {
  const sc = await ctx.pp.paperScene({ status: 'MORNING_SUBMITTED', supplier });
  await ctx.pp.prev(sc);
  return sc;
};

describe('N-T1 the audit row is the last write: when it fails, the whole action is rolled back', () => {
  it('N-T1a generate: no paper, no sheets, no dairy header', async () => {
    const t = ctx.pp.freeze(NOW);
    const sheetsBefore = await ctx.db.order_sheet.count();
    auditDown();
    masked500(await ctx.pp.api.generate(undefined, t.emp));
    expect(
      await ctx.db.order_paper.findFirst({
        where: { sale_date: new Date(ORDERING) },
      }),
    ).toBeNull();
    expect(await ctx.db.order_sheet.count()).toBe(sheetsBefore);
  });

  it('N-T1b submit-night: still DRAFT, no timestamp', async () => {
    const sc = await ctx.pp.paperScene();
    auditDown();
    masked500(await ctx.pp.api.submitNight(sc.paperId));
    const p = await ctx.pp.paper(sc.paperId);
    expect(p.status).toBe('DRAFT');
    expect(p.night_entry_submitted_at).toBeNull();
  });

  it('N-T1c submit-morning: still NIGHT_SUBMITTED, no timestamp', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' });
    await ctx.pp.deliver(sc);
    await ctx.pp.buy(sc);
    auditDown();
    masked500(await ctx.pp.api.submitMorning(sc.paperId));
    const p = await ctx.pp.paper(sc.paperId);
    expect(p.status).toBe('NIGHT_SUBMITTED');
    expect(p.morning_entry_submitted_at).toBeNull();
  });

  it('N-T1d finalize: still MORNING_SUBMITTED, no outbox rows, no transfers, no finalized_at', async () => {
    const sc = await finalizable('B');
    await ctx.pp.addRule(ctx.world.distB, ctx.world.distA);
    auditDown();
    masked500(await ctx.pp.api.finalize(sc.paperId));
    const p = await ctx.pp.paper(sc.paperId);
    expect(p.status).toBe('MORNING_SUBMITTED');
    expect(p.finalized_at).toBeNull();
    expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(0);
    expect(
      await ctx.db.distributor_transfer.count({
        where: { order_paper_id: sc.paperId },
      }),
    ).toBe(0);
  });

  it('N-T1e reopen: still FINALIZED, no reopen columns', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    auditDown();
    masked500(await ctx.pp.api.reopen(s.paperId, { reason: 'fix' }));
    const p = await ctx.pp.paper(s.paperId);
    expect(p.status).toBe('FINALIZED');
    expect(p.reopened_at).toBeNull();
    expect(p.reopen_reason).toBeNull();
  });

  it('N-T1f revert-morning: still MORNING_SUBMITTED', async () => {
    const s = await ctx.world.newSheet({ status: 'MORNING_SUBMITTED' });
    await ctx.db.order_paper.update({
      where: { id: s.paperId },
      data: { morning_entry_submitted_at: new Date('2097-01-01T00:00:00Z') },
    });
    auditDown();
    masked500(await ctx.pp.api.revert(s.paperId, { reason: 'x' }));
    const p = await ctx.pp.paper(s.paperId);
    expect(p.status).toBe('MORNING_SUBMITTED');
    expect(p.morning_entry_submitted_at).not.toBeNull();
  });

  it('N-T1g no-operation: the flag is not changed', async () => {
    const s = await ctx.world.newSheet();
    auditDown();
    masked500(
      await ctx.pp.api.noOp(s.paperId, {
        sheetIds: [s.sheetId],
        noOperation: true,
      }),
    );
    expect((await ctx.sheetRow(s.sheetId)).no_operation).toBe(false);
  });

  it('N-T1h propagation retry (N-T4): rows stay FAILED with attempts and error untouched', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', {
      error: 'boom',
      attempts: 5,
    });
    auditDown();
    masked500(await ctx.pp.api.retry(s.paperId));
    expect(
      await ctx.db.propagation_outbox.findUniqueOrThrow({
        where: { id: r.id },
      }),
    ).toMatchObject({ status: 'FAILED', attempts: 5, last_error: 'boom' });
  });

  it('N-T1i propagation dismiss (N-T4): rows stay FAILED', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    const r = await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'boom' });
    auditDown();
    masked500(await ctx.pp.api.dismiss(s.paperId, { reason: 'accepted' }));
    expect(
      (
        await ctx.db.propagation_outbox.findUniqueOrThrow({
          where: { id: r.id },
        })
      ).status,
    ).toBe('FAILED');
  });
});

describe('N-T2 / N-T3 finalize: everything before the last step rolls back, and the order is the specified one', () => {
  it('N-T2 the Paper status write fails after the transfers and both outbox rows were written: all of it is rolled back', async () => {
    const sc = await finalizable('B');
    await ctx.pp.addRule(ctx.world.distB, ctx.world.distA);
    vi.spyOn(repo(), 'finalizePaper').mockRejectedValue(new Error('boom'));
    masked500(await ctx.pp.api.finalize(sc.paperId));
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('MORNING_SUBMITTED');
    expect(await ctx.pp.outbox(sc.paperId)).toHaveLength(0);
    expect(
      await ctx.db.distributor_transfer.count({
        where: { order_paper_id: sc.paperId },
      }),
    ).toBe(0);
    expect(await ctx.pp.audits(sc.paperId, 'FINALIZED')).toHaveLength(0);
  });

  it('N-T3 PA-8.7 order: client-trays outbox row, then the distributor transfer, then the dairy-trays outbox row', async () => {
    const sc = await finalizable('B');
    await ctx.pp.addRule(ctx.world.distB, ctx.world.distA);
    const enqueue = vi.spyOn(
      ctx.app.get(PropagationOutboxRepository, { strict: false }),
      'enqueue',
    );
    const propagate = vi.spyOn(
      ctx.app.get(DistributorTransferPropagationService, { strict: false }),
      'propagate',
    );
    const res = await ctx.pp.api.finalize(sc.paperId);
    expect(res.status).toBe(200);
    expect(enqueue.mock.calls.map((c) => c[0])).toEqual([
      'CLIENT_TRAYS_FORWARD',
      'DAIRY_TRAYS_FORWARD',
    ]);
    expect(propagate).toHaveBeenCalledTimes(1);
    const [first, second] = enqueue.mock.invocationCallOrder;
    const [transfer] = propagate.mock.invocationCallOrder;
    expect(first).toBeLessThan(transfer);
    expect(transfer).toBeLessThan(second);
  });
});

// keep imports referenced
void m;
void saleDateOf;
