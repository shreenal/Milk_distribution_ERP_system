/**
 * Paper: audit log.
 * Scenarios: P-AU-1 .. P-AU-8   (spec: PA-20, PA-2.6, PA-8.9, PA-11.1)
 *
 * Already asserted elsewhere (referenced, not duplicated):
 *  - generate audit rows: paper.scenario.generate.spec.ts (P-G-1, P-G-2, P-G-4, P-G-16)
 *  - no-operation audit rows: paper.scenario.no-operation.spec.ts (P-N-1 .. P-N-4)
 *  - P-AU-8 (finalize warnings stored in the audit entry): asserted inside P-F-15 of paper.scenario.finalize.spec.ts
 *  - rollback of the audit row when a step fails: P-F-18, P-MS-19, P-NS-14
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
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';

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

describe('P-AU recording', () => {
  it('P-AU-1a every status action writes exactly one audit row: action, from/to status, reason, acting user', async () => {
    const sc = await ctx.pp.paperScene();
    await ctx.pp.prev(sc);
    const { api } = ctx.pp;
    const count = async () => (await ctx.pp.audits(sc.paperId)).length;

    expect((await api.submitNight(sc.paperId)).status).toBe(200);
    expect(await count()).toBe(1);
    await ctx.pp.deliver(sc);
    await ctx.pp.buy(sc);
    expect((await api.submitMorning(sc.paperId)).status).toBe(200);
    expect(await count()).toBe(2);
    expect((await api.revert(sc.paperId, { reason: ' wrong ' })).status).toBe(
      200,
    );
    expect(await count()).toBe(3);
    expect((await api.submitMorning(sc.paperId)).status).toBe(200);
    expect(await count()).toBe(4);
    expect((await api.finalize(sc.paperId)).status).toBe(200);
    expect(await count()).toBe(5);
    expect((await api.reopen(sc.paperId, { reason: ' fix ' })).status).toBe(
      200,
    );
    expect(await count()).toBe(6);
    expect((await api.finalize(sc.paperId)).status).toBe(200);
    expect(await count()).toBe(7);

    const rows = await ctx.pp.audits(sc.paperId);
    expect(
      rows.map((r) => [
        r.action,
        r.from_status,
        r.to_status,
        r.reason,
        r.user_id,
      ]),
    ).toEqual([
      ['NIGHT_SUBMITTED', 'DRAFT', 'NIGHT_SUBMITTED', null, ctx.users.emp.id],
      [
        'MORNING_SUBMITTED',
        'NIGHT_SUBMITTED',
        'MORNING_SUBMITTED',
        null,
        ctx.users.emp.id,
      ],
      [
        'MORNING_REVERTED',
        'MORNING_SUBMITTED',
        'NIGHT_SUBMITTED',
        'wrong',
        ctx.users.admin.id,
      ],
      [
        'MORNING_SUBMITTED',
        'NIGHT_SUBMITTED',
        'MORNING_SUBMITTED',
        null,
        ctx.users.emp.id,
      ],
      ['FINALIZED', 'MORNING_SUBMITTED', 'FINALIZED', null, ctx.users.admin.id],
      ['REOPENED', 'FINALIZED', 'REOPENED', 'fix', ctx.users.admin.id],
      ['FINALIZED', 'REOPENED', 'FINALIZED', null, ctx.users.admin.id],
    ]);
  });

  it('P-AU-1b propagation retry and dismiss each write one row (PROPAGATION_RETRIED, PROPAGATION_DISMISSED)', async () => {
    const s = await ctx.world.newSheet({ status: 'FINALIZED' });
    await ctx.pp.seedOutbox(s.paperId, 'FAILED', { error: 'x' });
    expect((await ctx.pp.api.retry(s.paperId)).status).toBe(200);
    await ctx.db.propagation_outbox.updateMany({
      where: { paper_id: s.paperId },
      data: { status: 'FAILED' },
    });
    expect(
      (await ctx.pp.api.dismiss(s.paperId, { reason: 'accepted' })).status,
    ).toBe(200);

    const rows = await ctx.pp.audits(s.paperId);
    expect(rows.map((r) => [r.action, r.reason, r.user_id])).toEqual([
      ['PROPAGATION_RETRIED', null, ctx.users.admin.id],
      ['PROPAGATION_DISMISSED', 'accepted', ctx.users.admin.id],
    ]);
  });

  it('P-AU-2 a failed action (400, 409) writes no audit row', async () => {
    const draft = await ctx.world.newSheet(); // empty active sheet: night submit is not ready
    const night = await ctx.world.newSheet({ status: 'NIGHT_SUBMITTED' });
    const finalized = await ctx.world.newSheet({ status: 'FINALIZED' });
    const cases: [number, () => Promise<{ status: number }>, number][] = [
      [draft.paperId, () => ctx.pp.api.submitNight(draft.paperId), 400],
      [draft.paperId, () => ctx.pp.api.submitMorning(draft.paperId), 400],
      [draft.paperId, () => ctx.pp.api.finalize(draft.paperId), 400],
      [
        draft.paperId,
        () => ctx.pp.api.reopen(draft.paperId, { reason: 'x' }),
        400,
      ],
      [
        draft.paperId,
        () => ctx.pp.api.revert(draft.paperId, { reason: 'x' }),
        400,
      ],
      [
        night.paperId,
        () =>
          ctx.pp.api.noOp(night.paperId, {
            sheetIds: [night.sheetId],
            noOperation: true,
          }),
        400,
      ],
      [night.paperId, () => ctx.pp.api.submitNight(night.paperId), 409],
      [finalized.paperId, () => ctx.pp.api.finalize(finalized.paperId), 409],
      [
        finalized.paperId,
        () => ctx.pp.api.reopen(finalized.paperId, { reason: '' }),
        400,
      ],
    ];
    for (const [paperId, call, expected] of cases) {
      expect((await call()).status).toBe(expected);
      expect(await ctx.pp.audits(paperId)).toHaveLength(0);
    }
  });

  it('P-AU-3 calls that change nothing write nothing: retry or dismiss with no FAILED row, repeated no-operation marking (generate: see P-G-2)', async () => {
    const s = await ctx.world.newSheet();
    expect((await ctx.pp.api.retry(s.paperId)).body).toMatchObject({
      requeued: 0,
    });
    expect(
      (await ctx.pp.api.dismiss(s.paperId, { reason: 'x' })).body,
    ).toMatchObject({ dismissed: 0 });
    expect(await ctx.pp.audits(s.paperId)).toHaveLength(0);

    const body = { sheetIds: [s.sheetId], noOperation: true };
    expect((await ctx.pp.api.noOp(s.paperId, body)).status).toBe(200);
    expect((await ctx.pp.api.noOp(s.paperId, body)).status).toBe(200);
    expect(
      await ctx.pp.audits(s.paperId, 'SHEET_OPERATION_CHANGED'),
    ).toHaveLength(1);
  });
});

describe('P-AU read', () => {
  it('P-AU-4a ADMIN reads the log newest first, each entry with the user (id, username, name only)', async () => {
    const s = await ctx.world.newSheet();
    for (const noOperation of [true, false, true]) {
      expect(
        (
          await ctx.pp.api.noOp(s.paperId, {
            sheetIds: [s.sheetId],
            noOperation,
          })
        ).status,
      ).toBe(200);
    }
    const res = await ctx.pp.api.audit(s.paperId);
    expect(res.status).toBe(200);
    const ids = (res.body as { id: number }[]).map((r) => r.id);
    expect(ids).toHaveLength(3);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    for (const entry of res.body) {
      expect(entry.action).toBe('SHEET_OPERATION_CHANGED');
      expect(Object.keys(entry.user).sort()).toEqual([
        'first_name',
        'id',
        'last_name',
        'username',
      ]);
      expect(entry.user).toMatchObject({
        id: ctx.users.emp.id,
        username: ctx.users.emp.username,
      });
    }
  });

  it('P-AU-4b at most 500 entries, the newest ones', async () => {
    const s = await ctx.world.newSheet();
    await ctx.db.paper_audit_log.createMany({
      data: Array.from({ length: 501 }, () => ({
        order_paper_id: s.paperId,
        action: 'GENERATED' as never,
      })),
    });
    const newest = await ctx.db.paper_audit_log.findFirstOrThrow({
      where: { order_paper_id: s.paperId },
      orderBy: { id: 'desc' },
    });
    const res = await ctx.pp.api.audit(s.paperId);
    expect(res.body).toHaveLength(500);
    expect(res.body[0].id).toBe(newest.id);
    expect(res.body[0].user).toBeNull();
  });

  it('P-AU-5 EMPLOYEE: 403; missing paper: 404', async () => {
    const s = await ctx.world.newSheet();
    expect((await ctx.pp.api.audit(s.paperId, ctx.pp.tk.emp)).status).toBe(403);
    expect((await ctx.pp.api.audit(MISSING)).status).toBe(404);
  });
});

describe('P-AU lifetime', () => {
  // HI-5 / schema: paper_audit_log.user_id is ON DELETE RESTRICT, so a user with audit rows can no longer be
  // deleted (the old "user_id becomes null" behaviour of PA-20.1 is gone). Users with history are deactivated.
  it('P-AU-6 a user that appears in the audit log cannot be deleted (FK RESTRICT, HI-5); the row keeps its user', async () => {
    const user = await ctx.world.addUser('EMPLOYEE');
    const token = ctx.tokenFor(user);
    const s = await ctx.world.newSheet();
    expect(
      (
        await ctx.pp.api.noOp(
          s.paperId,
          { sheetIds: [s.sheetId], noOperation: true },
          token,
        )
      ).status,
    ).toBe(200);
    const before = await ctx.pp.audits(s.paperId);
    expect(before).toHaveLength(1);
    expect(before[0].user_id).toBe(user.id);

    await expect(
      ctx.db.users.delete({ where: { id: user.id } }),
    ).rejects.toThrow();
    const after = await ctx.pp.audits(s.paperId);
    expect(after).toHaveLength(1);
    expect(after[0].user_id).toBe(user.id);
    expect(after[0].action).toBe('SHEET_OPERATION_CHANGED');
  });

  it('P-AU-7 audit rows are deleted together with their paper', async () => {
    const s = await ctx.world.newSheet();
    await ctx.pp.api.noOp(s.paperId, {
      sheetIds: [s.sheetId],
      noOperation: true,
    });
    expect(await ctx.pp.audits(s.paperId)).toHaveLength(1);
    await ctx.db.order_paper.delete({ where: { id: s.paperId } });
    expect(
      await ctx.db.paper_audit_log.count({
        where: { order_paper_id: s.paperId },
      }),
    ).toBe(0);
  });
});
