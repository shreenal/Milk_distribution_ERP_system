/**
 * Paper: morning submit.
 * Scenarios: P-MS-1 .. P-MS-19   (spec: PA-7, PA-17.3, PA-19.5)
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
  flags,
  MSG,
  type PaperCtx,
} from '../../../../test/helper/paper-harness.js';
import {
  allocRow,
  puApi,
  puToken,
  setAllocQty,
  twoSessionPurchaseScene,
  pe,
  ensureDairyHeader,
} from '../../../../test/helper/purchase-helpers.js';
import { setStoredReturn } from '../../../../test/helper/dairy-trays-helpers.js';
import { PurchaseValidationService } from '../purchase/services/purchase-validation.service.js';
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

const submit = (id: number) => ctx.pp.api.submitMorning(id);
const notReady = (res: { status: number; body: any }) => {
  expect(res.status).toBe(400);
  expect(res.body.message).toBe(MSG.MORNING_NOT_READY);
  return details(res);
};
/** NIGHT_SUBMITTED, delivered quantities and the purchase saved: passes every morning gate. */
const ready = async (o: Parameters<PaperCtx['pp']['paperScene']>[0] = {}) => {
  const sc = await ctx.pp.paperScene({ ...o, status: 'NIGHT_SUBMITTED' });
  await ctx.pp.deliver(sc);
  await ctx.pp.buy(sc);
  return sc;
};

describe('P-MS outcome and workflow', () => {
  it('P-MS-1 all gates pass: MORNING_SUBMITTED, timestamp, audit, updated_at advanced', async () => {
    const sc = await ready();
    const before = await ctx.pp.paper(sc.paperId);
    const res = await submit(sc.paperId);
    expect(res.status).toBe(200);
    expect(res.body.paper.status).toBe('MORNING_SUBMITTED');
    expect(res.body.workflow).toEqual(flags('MORNING_SUBMITTED'));
    expect(res.body.paper.morning_entry_submitted_at).not.toBeNull();
    expect(
      (await ctx.pp.paper(sc.paperId)).updated_at.getTime(),
    ).toBeGreaterThan(before.updated_at.getTime());
    expect((await ctx.pp.audits(sc.paperId))[0]).toMatchObject({
      action: 'MORNING_SUBMITTED',
      from_status: 'NIGHT_SUBMITTED',
      to_status: 'MORNING_SUBMITTED',
    });
  });

  it.each(['MORNING_SUBMITTED', 'FINALIZED', 'REOPENED'])(
    'P-MS-2 paper %s: 409 already submitted',
    async (status) => {
      const s = await ctx.world.newSheet({ status: status as never });
      const res = await submit(s.paperId);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe(MSG.MORNING_DONE(status));
    },
  );

  it('P-MS-3 DRAFT: 400 Cannot transition', async () => {
    const s = await ctx.world.newSheet();
    const res = await submit(s.paperId);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(MSG.TRANSITION('DRAFT', 'MORNING_SUBMITTED'));
  });

  it('P-MS-4 no such paper: 404', async () => {
    expect((await submit(2147483647)).status).toBe(404);
  });
});

describe('P-MS Orders and Collections gates', () => {
  it('P-MS-5a a line without a delivered quantity: 400, "Sheet "x": Delivered quantity missing"', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' });
    const d = notReady(await submit(sc.paperId));
    expect(
      d.some(
        (x) =>
          x.startsWith(`Sheet "${sc.group.name}": `) &&
          x.includes('Delivered quantity missing'),
      ),
    ).toBe(true);
  });

  it('P-MS-5b an active unmarked sheet with no line at all: 400', async () => {
    const sc = await ready();
    const empty = await ctx.pp.addEmptySheet(sc.paperId);
    const d = notReady(await submit(sc.paperId));
    expect(
      d.some(
        (x) =>
          x.startsWith(`Sheet "${empty.group.name}": `) &&
          x.includes('No order lines exist'),
      ),
    ).toBe(true);
  });

  it('P-MS-5c a negative delivered quantity: 400 (seam: the Orders sanity gate rejects; chk_osi_qty makes such a row unwritable)', async () => {
    const sc = await ready();
    vi.spyOn(
      ctx.app.get(OrdersValidationService, { strict: false }),
      'validateQuantitySanity',
    ).mockImplementation(async (sheetId) => {
      if (sheetId === sc.sheetId) {
        throw new BadRequestException('Negative quantities not allowed: X');
      }
    });
    const d = notReady(await submit(sc.paperId));
    expect(
      d.some(
        (x) =>
          x.startsWith(`Sheet "${sc.group.name}": `) &&
          x.includes('Negative quantities not allowed'),
      ),
    ).toBe(true);
  });

  it('P-MS-6 a negative morning collection: 400 prefixed with the sheet (seam: chk_cc_nonneg)', async () => {
    const sc = await ready();
    vi.spyOn(
      ctx.app.get(CollectionsValidationService, { strict: false }),
      'validateMorningCollections',
    ).mockImplementation(async (sheetId) => {
      if (sheetId === sc.sheetId) {
        throw new BadRequestException('Cheque collection cannot be negative');
      }
    });
    const d = notReady(await submit(sc.paperId));
    expect(d.some((x) => x.startsWith(`Sheet "${sc.group.name}": `))).toBe(
      true,
    );
    expect(
      d.some((x) => x.includes('Cheque collection cannot be negative')),
    ).toBe(true);
  });

  it('P-MS-16 a no-line sheet that is marked, or of a deactivated group, skips the Orders checks; Collections still run', async () => {
    const sc = await ctx.pp.paperScene();
    const marked = await ctx.pp.addEmptySheet(sc.paperId);
    const off = await ctx.pp.addEmptySheet(sc.paperId);
    expect(
      (
        await ctx.pp.api.noOp(sc.paperId, {
          sheetIds: [marked.sheetId],
          noOperation: true,
        })
      ).status,
    ).toBe(200);
    await ctx.db.master_group.update({
      where: { id: off.group.id },
      data: { is_active: false },
    });
    await ctx.pp.advance(sc, 'NIGHT_SUBMITTED');
    await ctx.pp.deliver(sc);
    await ctx.pp.buy(sc);

    vi.spyOn(
      ctx.app.get(CollectionsValidationService, { strict: false }),
      'validateMorningCollections',
    ).mockImplementation(async (sheetId) => {
      if (sheetId === marked.sheetId) {
        throw new BadRequestException('Cash collection cannot be negative');
      }
    });
    const d = notReady(await submit(sc.paperId));
    expect(d.some((x) => x.startsWith(`Sheet "${marked.group.name}": `))).toBe(
      true,
    );
    expect(d.some((x) => x.includes('No order lines exist'))).toBe(false);
    expect(d.some((x) => x.startsWith(`Sheet "${off.group.name}": `))).toBe(
      false,
    );
  });

  it('P-MS-17 a legacy marked sheet that HAS lines is skipped by the morning Orders validation (F-13)', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' });
    await ctx.db.order_sheet.update({
      where: { id: sc.sheetId },
      data: { no_operation: true },
    });
    const d = notReady(await submit(sc.paperId));
    expect(d.some((x) => x.includes('Delivered quantity missing'))).toBe(false);
  });
});

describe('P-MS Vehicle Allocation, Purchase, Dairy Trays', () => {
  it('P-MS-7 Vehicle Allocation MORNING gate fails: 400 with the coverage detail', async () => {
    const t = await twoSessionPurchaseScene(ctx, { morningAlloc: false });
    const d = notReady(await submit(t.paperId));
    expect(d.some((x) => /required 7, allocated 0/.test(x))).toBe(true);
  });

  it('P-MS-8a an allocation without a saved purchase: "Purchase missing: ..."', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' });
    await ctx.pp.deliver(sc);
    const d = notReady(await submit(sc.paperId));
    expect(d.some((x) => x.startsWith('Purchase missing: '))).toBe(true);
  });

  it('P-MS-8b a stale purchase (allocation lowered after it was saved)', async () => {
    const sc = await ready();
    const row = await allocRow(ctx, sc.paperId, sc.v.id, sc.p.id);
    await setAllocQty(ctx, row!.id, 5);
    const d = notReady(await submit(sc.paperId));
    expect(
      d.some((x) => x.startsWith('Stale (allocation changed since saved): ')),
    ).toBe(true);
  });

  it('P-MS-8c an orphan purchase (its allocation is gone)', async () => {
    const sc = await ready();
    const row = await allocRow(ctx, sc.paperId, sc.v.id, sc.p.id);
    await ctx.db.vehicle_allocation.delete({ where: { id: row!.id } });
    const d = notReady(await submit(sc.paperId));
    expect(d.some((x) => x.startsWith('Unresolved orphan record: '))).toBe(
      true,
    );
    expect(d.some((x) => x.startsWith('Stale'))).toBe(false); // PD-68: never both
  });

  it('P-MS-9 no allocation and no sign-off: 400 with requiredActions [SIGN_OFF_ZERO_ALLOCATION]', async () => {
    const sc = await ctx.pp.paperScene({
      alloc: false,
      status: 'NIGHT_SUBMITTED',
    });
    await ctx.pp.deliver(sc);
    const res = await submit(sc.paperId);
    const d = notReady(res);
    expect(res.body.requiredActions).toEqual(['SIGN_OFF_ZERO_ALLOCATION']);
    expect(d).toContain(MSG.SIGN_OFF_DETAIL);
  });

  it('P-MS-10 a failure unrelated to the sign-off: requiredActions is []', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' }); // allocation exists, delivered quantity missing
    const res = await submit(sc.paperId);
    notReady(res);
    expect(res.body.requiredActions).toEqual([]);
  });

  it('P-MS-11 after the zero-allocation sign-off the purchase gate passes', async () => {
    const sc = await ctx.pp.paperScene({
      alloc: false,
      status: 'NIGHT_SUBMITTED',
    });
    await ctx.pp.deliver(sc);
    const so = await puApi(ctx).signOff(
      sc.paperId,
      await puToken(ctx, sc.paperId),
    );
    expect(so.status).toBe(200);
    const res = await submit(sc.paperId);
    expect(res.status).toBe(200);
    expect(res.body.paper.status).toBe('MORNING_SUBMITTED');
  });

  it('P-MS-12a dairy tray header missing: 400', async () => {
    const sc = await ready();
    await ctx.db.dairy_tray_paper.delete({
      where: { order_paper_id: sc.paperId },
    });
    const d = notReady(await submit(sc.paperId));
    expect(d).toContain(
      'Dairy tray tracking has not been generated for this paper',
    );
  });

  it('P-MS-12b a stored dairy return above its balance: 400 (seam: legacy data)', async () => {
    const sc = await ready({ tray: true });
    await setStoredReturn(
      ctx,
      sc.paperId,
      sc.v,
      ctx.world.brandTray.trayTypeId!,
      15,
    );
    const d = notReady(await submit(sc.paperId));
    expect(
      d.some((x) => /returned exceeds the outstanding balance of 10/.test(x)),
    ).toBe(true);
  });
  // P-MS-12c (negative closing on its own) is not reachable without also exceeding the balance; see the coverage map.
  it.todo(
    'P-MS-12c negative dairy closing balance as an independent failure (no suitable seam)',
  );
});

describe('P-MS transfer rules, cash, aggregation', () => {
  it('P-MS-13 / P-MS-14 every supplier/owner pair without a rule is its own detail (one and several)', async () => {
    const pair = await ctx.pp.pairScene();
    const d = notReady(await submit(pair.paperId));
    expect(d).toContain(
      MSG.transferRule(ctx.world.distB.name, ctx.world.distA.name),
    );
    expect(d).toContain(
      MSG.transferRule(ctx.world.distA.name, ctx.world.distB.name),
    );

    await ctx.pp.addRule(ctx.world.distB, ctx.world.distA);
    const one = details(await submit(pair.paperId));
    expect(one).not.toContain(
      MSG.transferRule(ctx.world.distB.name, ctx.world.distA.name),
    );
    expect(one).toContain(
      MSG.transferRule(ctx.world.distA.name, ctx.world.distB.name),
    );
  });

  it('P-MS-15 a route that does not reconcile, and deposits above the cash: both reported', async () => {
    const sc = await ready();
    await ctx.pp.seedCollection(sc.sheetId, sc.c.id, { cash_collection: 100 });
    const bank = await ctx.pp.addBank();
    await ctx.db.cash_bank_deposit.create({
      data: { order_paper_id: sc.paperId, bank_id: bank.id, note_100: 1 },
    });
    const d = notReady(await submit(sc.paperId));
    expect(
      d.some((x) =>
        x.includes(
          `Route ${sc.group.name} cash mismatch. Expected 100, received 0`,
        ),
      ),
    ).toBe(true);
    expect(
      d.some(
        (x) => x.startsWith('Bank deposit') || x.startsWith('Bank deposits'),
      ),
    ).toBe(true);
  });

  it('P-MS-18 many failures: one 400, deduplicated, in gate order (orders, purchase, dairy, cash)', async () => {
    const sc = await ctx.pp.paperScene({ status: 'NIGHT_SUBMITTED' }); // delivered missing, purchase missing
    await ctx.db.dairy_tray_paper.delete({
      where: { order_paper_id: sc.paperId },
    });
    await ctx.pp.seedCollection(sc.sheetId, sc.c.id, { cash_collection: 100 });
    const d = notReady(await submit(sc.paperId));
    expect(new Set(d).size).toBe(d.length);
    const at = (needle: string) => d.findIndex((x) => x.includes(needle));
    const order = [
      at('Delivered quantity missing'),
      at('Purchase missing'),
      at('Dairy tray tracking has not been generated'),
      at('cash mismatch'),
    ];
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('P-MS-19 transaction timeout (seam: P2028): 409 "took too long", nothing saved', async () => {
    const sc = await ready();
    const svc = ctx.app.get(PurchaseValidationService, { strict: false });
    vi.spyOn(svc, 'validatePurchasesComplete').mockRejectedValue(
      dbError('P2028'),
    );
    const res = await submit(sc.paperId);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MSG.TIMEOUT);
    expect((await ctx.pp.paper(sc.paperId)).status).toBe('NIGHT_SUBMITTED');
    expect(await ctx.pp.audits(sc.paperId)).toHaveLength(0);
  });
});

// keep imports that only some branches use referenced (type-checker friendliness)
void pe;
void ensureDairyHeader;
