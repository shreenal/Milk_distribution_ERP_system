import { afterAll, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/helper/db.js';
import { SQL_NOW_UTC } from './sql-now.js';

/**
 * U2 / D1: SQL_NOW_UTC is independent of the database session timezone.
 * Bare now() follows the session timezone. The application DB session here is
 * Asia/Calcutta, so Client Trays and Dairy Trays keep BASE's bare now() to
 * preserve their stored values (their SQL is asserted in bulk-upsert.spec.ts).
 * These tests force the session zone, so they pass on any database.
 */
describe('U2 database session timezone (G-5 / D1)', () => {
  afterAll(() => testPrisma.$disconnect());

  it('U2 SQL_NOW_UTC is UTC in any session; bare now() follows the session timezone', async () => {
    const nowMs = Date.now();
    const kolkata = await testPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL TIME ZONE 'Asia/Kolkata'`);
      return tx.$queryRaw<{ a: Date; b: Date }[]>`
        SELECT now()::timestamp AS a, ${SQL_NOW_UTC} AS b
      `;
    });
    expect(Math.abs(kolkata[0].b.getTime() - nowMs)).toBeLessThan(2000);
    // Asia/Kolkata is UTC+5:30 with no DST: bare now() is 5.5h ahead of UTC.
    expect(kolkata[0].a.getTime() - kolkata[0].b.getTime()).toBe(
      5.5 * 60 * 60 * 1000,
    );

    const utc = await testPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL TIME ZONE 'UTC'`);
      return tx.$queryRaw<{ a: Date; b: Date }[]>`
        SELECT now()::timestamp AS a, ${SQL_NOW_UTC} AS b
      `;
    });
    expect(Math.abs(utc[0].a.getTime() - utc[0].b.getTime())).toBeLessThan(
      2000,
    );
  });

  it('D1 client_tray_transaction and dairy_tray_transaction SQL still emit bare now(), not SQL_NOW_UTC', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    for (const file of [
      'src/modules/transactions/client-trays/client-trays.repository.ts',
      'src/modules/transactions/dairy-trays/dairy-trays.repository.ts',
    ]) {
      const text = readFileSync(
        resolve(import.meta.dirname, '../../..', file),
        'utf8',
      );
      expect(text).toContain("name: 'updated_at', nowLocal: true");
    }
  });
});
