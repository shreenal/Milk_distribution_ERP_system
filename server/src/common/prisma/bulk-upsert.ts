import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaOrTransaction } from '../../types/transaction.types.js';
import { SQL_NOW_UTC } from './sql-now.js';

/**
 * One closed-column bulk upsert used by Collections, Client Trays and Dairy
 * Trays ONLY (Orders keeps its bespoke upsert, see U6).
 *
 * Every identifier comes from a closed list in code, never from user input.
 * Every value is a bound parameter (or the shared SQL_NOW_UTC fragment).
 * Rows are sent in chunks so the statement stays below the wire limit.
 */
export const BULK_UPSERT_CHUNK_ROWS = 1000;

export type BulkUpsertColumn = {
  name: string;
  /** Enum type cast for this column, for example `SupplyCategory`. */
  cast?: string;
  /** Writes the shared UTC now fragment instead of a bound value. */
  now?: boolean;
  /**
   * Writes plain `now()` (the BASE behavior for Client Trays and Dairy Trays).
   * The DB session timezone is Asia/Calcutta, so this is NOT UTC; it is kept
   * only to preserve the stored values of those two tables.
   */
  nowLocal?: boolean;
};

export type BulkUpsertSpec = {
  table: string;
  columns: readonly BulkUpsertColumn[];
  conflictColumns: readonly string[];
  updateColumns: readonly string[];
};

const ident = (name: string) => Prisma.raw(`"${name}"`);

/** Builds the single statement for one chunk of rows. */
export function buildBulkUpsertQuery(
  spec: BulkUpsertSpec,
  rows: readonly (readonly unknown[])[],
): Prisma.Sql {
  const columnList = Prisma.join(spec.columns.map((c) => ident(c.name)));

  const tuples = Prisma.join(
    rows.map((row) => {
      const values = spec.columns.map((column, index) =>
        column.now
          ? SQL_NOW_UTC
          : column.nowLocal
            ? Prisma.raw('now()')
            : column.cast
              ? Prisma.sql`${row[index] as Prisma.InputJsonValue}::"${Prisma.raw(column.cast)}"`
              : Prisma.sql`${row[index] as Prisma.InputJsonValue}`,
      );
      return Prisma.sql`(${Prisma.join(values)})`;
    }),
  );

  const updates = Prisma.join(
    spec.updateColumns.map(
      (name) => Prisma.sql`${ident(name)} = EXCLUDED.${ident(name)}`,
    ),
  );

  const conflictList = Prisma.join(spec.conflictColumns.map(ident));

  return Prisma.sql`
    INSERT INTO ${Prisma.raw(spec.table)} (${columnList})
    VALUES ${tuples}
    ON CONFLICT (${conflictList})
    DO UPDATE SET ${updates}
  `;
}

export async function bulkUpsert(
  db: PrismaOrTransaction,
  spec: BulkUpsertSpec,
  rows: readonly (readonly unknown[])[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += BULK_UPSERT_CHUNK_ROWS) {
    const chunk = rows.slice(i, i + BULK_UPSERT_CHUNK_ROWS);
    await db.$executeRaw(buildBulkUpsertQuery(spec, chunk));
  }
}
