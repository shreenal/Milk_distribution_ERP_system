import { Prisma } from '../../generated/prisma/client.js';
import { PrismaOrTransaction } from '../../types/transaction.types.js';

export type ChangeAuditEntry = {
  entity: string;
  entityId?: number | null;
  paperId?: number | null;
  action: string;
  userId?: number | null;
  details?: unknown;
};

// Decimal / Date / class instances become plain JSON.
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;

/** H-3: write inside the same transaction as the change it records. */
export function recordChange(db: PrismaOrTransaction, e: ChangeAuditEntry) {
  return db.change_audit_log.create({
    data: {
      entity: e.entity,
      entity_id: e.entityId ?? null,
      order_paper_id: e.paperId ?? null,
      action: e.action,
      user_id: e.userId ?? null,
      details: e.details === undefined ? undefined : toJson(e.details),
    },
  });
}
