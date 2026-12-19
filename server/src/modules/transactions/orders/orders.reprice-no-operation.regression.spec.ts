import { describe, expect, it, vi } from 'vitest';
import { OrdersRepository } from './orders.repository.js';

describe('order reprice excludes no-operation sheets (F-13)', () => {
  it('getDeliveredLinesForReprice filters order_sheet.no_operation false', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const repo = new OrdersRepository({
      order_sheet_items: { findMany },
    } as never);
    await repo.getDeliveredLinesForReprice(42);
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      order_sheet: { order_paper_id: 42, no_operation: false },
      delivered_qty: { gt: 0 },
    });
  });
});
