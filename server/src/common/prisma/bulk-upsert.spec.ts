import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import {
  BULK_UPSERT_CHUNK_ROWS,
  buildBulkUpsertQuery,
  bulkUpsert,
} from './bulk-upsert.js';
import { CollectionsRepository } from '../../modules/transactions/collections/collections.repository.js';
import { ClientTraysRepository } from '../../modules/transactions/client-trays/client-trays.repository.js';
import { DairyTraysRepository } from '../../modules/transactions/dairy-trays/dairy-trays.repository.js';

/** Captures the SQL text and bound parameters of one `$executeRaw` call. */
function capture() {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db = {
    client_collection: { findMany: vi.fn(async () => []) },
    client_tray_transaction: {
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    dairy_tray_transaction: {
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    $executeRaw: vi.fn(async (query: Prisma.Sql) => {
      calls.push({
        sql: norm(query.strings.join('?')),
        params: [...query.values],
      });
      return 1;
    }),
  };
  return { db, calls };
}

// Whitespace and identifier quoting are not significant to Postgres.
const norm = (s: string) => s.replace(/"/g, '').replace(/\s+/g, '').trim();

describe('3h shared bulk-upsert helper (equivalence with the old SQL)', () => {
  it('Collections DP: generated SQL text and parameters equal the old upsert statement', async () => {
    const { db, calls } = capture();
    const repo = new CollectionsRepository(db as never);
    await repo.upsertCollections(
      7,
      'MILK',
      ['cash_collection', 'cheque_collection'],
      [{ clientId: 3, values: { cash_collection: 10, cheque_collection: 0 } }],
      db as never,
    );

    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toBe(
      norm(`
      INSERT INTO client_collection
        (order_sheet_id, client_id, category, cash_collection, cheque_collection, created_at, updated_at)
      VALUES (?, ?, ?::SupplyCategory, ?, ?, (now() AT TIME ZONE 'UTC'), (now() AT TIME ZONE 'UTC'))
      ON CONFLICT (order_sheet_id, client_id, category)
      DO UPDATE SET cash_collection = EXCLUDED.cash_collection, cheque_collection = EXCLUDED.cheque_collection, updated_at = EXCLUDED.updated_at
      `),
    );
    expect(calls[0].params).toEqual([7, 3, 'MILK', 10, 0]);
  });

  it('Client Trays DT: generated SQL text and parameters equal the old upsert statement', async () => {
    const { db, calls } = capture();
    const repo = new ClientTraysRepository(db as never);
    await repo.replaceTrayTransactions(
      11,
      [
        {
          order_sheet_id: 11,
          client_id: 3,
          tray_type_id: 4,
          category: 'MILK',
          opening_balance: 1,
          trays_taken: 2,
          trays_returned: 0,
          closing_balance: 3,
        },
      ] as never,
      db as never,
    );

    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toBe(
      norm(`
      INSERT INTO client_tray_transaction
        (order_sheet_id, client_id, tray_type_id, category, opening_balance, trays_taken, trays_returned, closing_balance, updated_at)
      VALUES (?, ?, ?, ?::SupplyCategory, ?, ?, ?, ?, now())
      ON CONFLICT (order_sheet_id, client_id, tray_type_id, category)
      DO UPDATE SET opening_balance = EXCLUDED.opening_balance, trays_taken = EXCLUDED.trays_taken, trays_returned = EXCLUDED.trays_returned, closing_balance = EXCLUDED.closing_balance, updated_at = EXCLUDED.updated_at
      `),
    );
    expect(calls[0].params).toEqual([11, 3, 4, 'MILK', 1, 2, 0, 3]);
  });

  it('Dairy Trays DT: generated SQL text and parameters equal the old upsert statement', async () => {
    const { db, calls } = capture();
    const repo = new DairyTraysRepository(db as never);
    await repo.replaceTrayTransactions(
      12,
      [
        {
          dairy_tray_paper_id: 12,
          vehicle_id: 5,
          tray_type_id: 4,
          delivery_session: 'NIGHT',
          opening_balance: 1,
          trays_taken: 2,
          trays_returned: 0,
          closing_balance: 3,
        },
      ] as never,
      db as never,
    );

    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toBe(
      norm(`
      INSERT INTO dairy_tray_transaction
        (dairy_tray_paper_id, vehicle_id, tray_type_id, delivery_session, opening_balance, trays_taken, trays_returned, closing_balance, updated_at)
      VALUES (?, ?, ?, ?::DeliverySession, ?, ?, ?, ?, now())
      ON CONFLICT (dairy_tray_paper_id, delivery_session, vehicle_id, tray_type_id)
      DO UPDATE SET opening_balance = EXCLUDED.opening_balance, trays_taken = EXCLUDED.trays_taken, trays_returned = EXCLUDED.trays_returned, closing_balance = EXCLUDED.closing_balance, updated_at = EXCLUDED.updated_at
      `),
    );
    expect(calls[0].params).toEqual([12, 5, 4, 'NIGHT', 1, 2, 0, 3]);
  });

  it('3h bulkUpsert sends N chunk-size statements and concatenated parameters equal the old statements for the same fixture', async () => {
    const total = BULK_UPSERT_CHUNK_ROWS + 3;
    const rows = Array.from({ length: total }, (_, i) => [i, 'MILK']);
    const { db, calls } = capture();
    await bulkUpsert(
      db as never,
      {
        table: 'client_collection',
        columns: [
          { name: 'client_id' },
          { name: 'category', cast: 'SupplyCategory' },
          { name: 'updated_at', now: true },
        ],
        conflictColumns: ['client_id', 'category'],
        updateColumns: ['updated_at'],
      },
      rows,
    );
    expect(calls).toHaveLength(2);
    expect(calls[0].params).toHaveLength(BULK_UPSERT_CHUNK_ROWS * 2);
    expect(calls[1].params).toHaveLength(3 * 2);
    expect([...calls[0].params, ...calls[1].params]).toEqual(rows.flat());
    const prefix = norm(
      `INSERT INTO client_collection (client_id, category, updated_at) VALUES`,
    );
    const suffix = norm(
      `ON CONFLICT (client_id, category) DO UPDATE SET updated_at = EXCLUDED.updated_at`,
    );
    expect(calls[0].sql.startsWith(prefix)).toBe(true);
    expect(calls[0].sql.endsWith(suffix)).toBe(true);
    expect(calls[1].sql.startsWith(prefix)).toBe(true);
    expect(calls[1].sql.endsWith(suffix)).toBe(true);
    expect(calls[0].sql.match(/\?::SupplyCategory/g)).toHaveLength(1000);
    expect(calls[1].sql.match(/\?::SupplyCategory/g)).toHaveLength(3);
  });

  it('3h helper chunks large inputs and keeps the closed column list', () => {
    const rows = Array.from({ length: 1001 }, (_, i) => [i]);
    const query = buildBulkUpsertQuery(
      {
        table: 't',
        columns: [{ name: 'a' }, { name: 'updated_at', now: true }],
        conflictColumns: ['a'],
        updateColumns: ['updated_at'],
      },
      rows.slice(0, 1000),
    );
    expect(query.values).toHaveLength(1000);
    // The second chunk is the remaining 1 row.
    expect(
      buildBulkUpsertQuery(
        {
          table: 't',
          columns: [{ name: 'a' }, { name: 'updated_at', now: true }],
          conflictColumns: ['a'],
          updateColumns: ['updated_at'],
        },
        rows.slice(1000),
      ).values,
    ).toHaveLength(1);
  });
});
