import { Prisma } from '../../generated/prisma/client.js';
import { PrismaOrTransaction } from '../../types/transaction.types.js';

/**
 * Number of transaction rows that reference a product matching `product`.
 * Same six tables as ProductsRepository.countUsage (OD-10.6).
 */
export async function countProductTransactionUsage(
  db: PrismaOrTransaction,
  product: Prisma.master_productWhereInput,
): Promise<number> {
  const where = { master_product: product };
  const counts = await Promise.all([
    db.order_sheet_items.count({ where }),
    db.order_sheet_product.count({ where }),
    db.vehicle_allocation.count({ where }),
    db.vehicle_allocation_anomaly.count({ where }),
    db.purchase_entry.count({ where }),
    db.distributor_transfer.count({ where }),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
}
