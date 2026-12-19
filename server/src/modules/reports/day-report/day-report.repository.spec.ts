import { describe, expect, it, vi } from 'vitest';
import { DayReportRepository } from './day-report.repository.js';

function makeRepo() {
  const findMany = vi.fn().mockResolvedValue([]);
  const db = {
    order_sheet_items: { findMany },
    client_collection: { findMany },
    client_tray_transaction: { findMany },
    order_sheet: { findMany },
  };
  return { repo: new DayReportRepository(db as never), db };
}

describe('DayReportRepository rejects no-operation sheets (F-02)', () => {
  it('filters no_operation false for sales, collections, client trays and cash settlement', async () => {
    const { repo, db } = makeRepo();
    const calls = vi.fn().mockResolvedValue([]);
    const clientTrayCalls = vi.fn().mockResolvedValue([]);
    (db as any).order_sheet_items.findMany = calls;
    (db as any).client_collection.findMany = calls;
    (db as any).client_tray_transaction.findMany = clientTrayCalls;
    db.order_sheet.findMany = calls;

    await (repo as any).getSalesData(1);
    await (repo as any).getCollectionsData(1);
    await (repo as any).getClientTrayData(1);
    await (repo as any).getCashSettlementData(1);

    for (const call of calls.mock.calls.slice(0, 2)) {
      expect(call[0].where.order_sheet.no_operation).toBe(false);
    }
    expect(calls.mock.calls[2][0].where).toMatchObject({
      order_paper_id: 1,
      no_operation: false,
    });
    expect(clientTrayCalls.mock.calls[0][0].where.order_sheet).toMatchObject({
      order_paper_id: 1,
      no_operation: false,
    });
  });
});
