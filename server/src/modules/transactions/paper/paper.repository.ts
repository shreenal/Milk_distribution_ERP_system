import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  DeliverySession,
  OrderPaperStatus,
  PaperAuditAction,
  Prisma,
} from '../../../generated/prisma/client.js';
import { PrismaOrTransaction } from '../../../types/transaction.types.js';
import { PROPAGATION_OUTBOX_STATUS } from '../propagation-queue/propagation-queue.constants.js';
import {
  PAPER_AUDIT_LIST_LIMIT,
  PAPER_VOIDED_LIST_LIMIT,
} from './paper.constants.js';

export const PAPER_LIST_DEFAULT_PAGE_SIZE = 50;
export const PAPER_LIST_MAX_PAGE_SIZE = 200;

// PA-5.7: all optional; an empty object is the old behaviour (newest first, no filter).
export type PaperListFilters = {
  status?: OrderPaperStatus;
  from?: Date; // inclusive, UTC-midnight calendar date
  to?: Date; // inclusive
  order?: 'asc' | 'desc';
};

// PA-20.6
export type PaperAuditFilters = {
  action?: PaperAuditAction;
  userId?: number;
  beforeId?: number;
  limit?: number;
  paperId?: number; // PA-20.8: cross-paper log only
  from?: Date; // PA-20.8: instants, inclusive
  to?: Date; // exclusive
};

// PA-20: one audit entry per Paper action.
export type PaperAuditEntry = {
  paperId: number;
  action: PaperAuditAction;
  userId: number;
  fromStatus?: OrderPaperStatus | null;
  toStatus?: OrderPaperStatus | null;
  reason?: string | null;
  details?: Prisma.InputJsonValue;
};

// PA-21
export type PaperVoidEntry = {
  paperId: number;
  orderDate: Date;
  saleDate: Date;
  status: OrderPaperStatus;
  reason: string;
  userId: number;
  details?: Prisma.InputJsonValue;
};

@Injectable()
export class PaperRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAllPapers(
    page = 1,
    pageSize = PAPER_LIST_DEFAULT_PAGE_SIZE,
    filters: PaperListFilters = {},
    db: PrismaOrTransaction = this.prisma,
  ) {
    const take = Math.min(Math.max(pageSize, 1), PAPER_LIST_MAX_PAGE_SIZE);
    const skip = (Math.max(page, 1) - 1) * take;

    const where: Prisma.order_paperWhereInput = {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.from || filters.to
        ? {
            sale_date: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    };

    const [papers, total] = await Promise.all([
      db.order_paper.findMany({
        where,
        orderBy: { sale_date: filters.order ?? 'desc' },
        take,
        skip,
      }),
      db.order_paper.count({ where }),
    ]);

    return { papers, total, page: Math.max(page, 1), pageSize: take };
  }

  // PA-5.8: sheet counts for a page of papers, one query. Every requested id
  // is present in the result (0 / 0 when it has no sheet).
  async countSheetsForPapers(
    paperIds: number[],
    db: PrismaOrTransaction = this.prisma,
  ) {
    const result: Record<number, { total: number; noOperation: number }> = {};
    for (const id of paperIds) result[id] = { total: 0, noOperation: 0 };

    const rows = await db.order_sheet.groupBy({
      by: ['order_paper_id', 'no_operation'],
      where: { order_paper_id: { in: paperIds } },
      _count: { _all: true },
    });

    for (const row of rows) {
      result[row.order_paper_id].total += row._count._all;
      if (row.no_operation) {
        result[row.order_paper_id].noOperation += row._count._all;
      }
    }

    return result;
  }

  // PA-10.9: the propagation outbox has no relation to order_paper, so the
  // problems list looks the papers up separately.
  async findPapersByIds(
    paperIds: number[],
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.findMany({
      where: { id: { in: paperIds } },
      select: { id: true, sale_date: true, status: true },
    });
  }

  async findPaperBySaleDate(
    today: Date,
    tomorrow: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.findFirst({
      where: {
        sale_date: {
          gte: today,
          lt: tomorrow,
        },
      },

      include: {
        order_sheet: {
          include: {
            master_group: {
              select: {
                id: true,
                name: true,
                delivery_session: true,
              },
            },
          },

          orderBy: {
            id: 'asc',
          },
        },
      },
    });
  }

  async findPreviousPaper(
    saleDate: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.findFirst({
      where: { sale_date: { lt: saleDate } },
      orderBy: { sale_date: 'desc' },
      select: { id: true, status: true, sale_date: true },
    });
  }

  // PA-8.4: failed background propagation rows of one paper. DISMISSED rows
  // (PA-10.6) are not FAILED and never block.
  async countFailedPropagations(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.propagation_outbox.count({
      where: {
        paper_id: paperId,
        status: PROPAGATION_OUTBOX_STATUS.FAILED,
      },
    });
  }

  async findPaperById(paperId: number, db: PrismaOrTransaction = this.prisma) {
    return db.order_paper.findUnique({
      where: {
        id: paperId,
      },

      include: {
        order_sheet: {
          include: {
            master_group: {
              select: {
                id: true,
                name: true,
                delivery_session: true,
              },
            },
          },

          orderBy: {
            id: 'asc',
          },
        },
      },
    });
  }

  // PA-6.5 / PA-7.5 / PA-17: the readiness checks need to know whether a
  // sheet's group is still active, whether the sheet is marked no-operation
  // (a scalar on the sheet) and whether it has any order line at all.
  async getPaperSheets(paperId: number, db: PrismaOrTransaction = this.prisma) {
    return db.order_sheet.findMany({
      where: {
        order_paper_id: paperId,
      },

      include: {
        master_group: {
          select: {
            id: true,
            name: true,
            delivery_session: true,
            is_active: true,
          },
        },
        _count: { select: { order_sheet_items: true } },
      },

      orderBy: {
        id: 'asc',
      },
    });
  }

  async getActiveGroups(db: PrismaOrTransaction = this.prisma) {
    return db.master_group.findMany({
      where: {
        is_active: true,
      },
    });
  }

  // Both dates are passed in, so the sale-date offset has one source (the
  // service), not a second hardcoded +1 here.
  async createPaper(
    orderDate: Date,
    saleDate: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.create({
      data: {
        order_date: orderDate,

        sale_date: saleDate,

        status: OrderPaperStatus.DRAFT,
      },
    });
  }

  async generateOrderSheets(
    paperId: number,
    groups: { id: number; name: string; delivery_session: DeliverySession }[],
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_sheet.createMany({
      data: groups.map((group) => ({
        order_paper_id: paperId,

        group_id: group.id,
        // HI-1: frozen for good; a later group rename never reaches this sheet.
        group_name: group.name,
        delivery_session: group.delivery_session,
      })),
      skipDuplicates: true,
    });
  }

  async submitNightEntry(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.update({
      where: {
        id: paperId,
      },

      data: {
        status: OrderPaperStatus.NIGHT_SUBMITTED,

        night_entry_submitted_at: new Date(),
      },
    });
  }

  async submitMorningEntry(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.update({
      where: {
        id: paperId,
      },

      data: {
        status: OrderPaperStatus.MORNING_SUBMITTED,

        morning_entry_submitted_at: new Date(),
      },
    });
  }

  // PA-18: the morning submit left nothing behind except the status and its
  // timestamp, so undoing it clears exactly those. The audit log keeps the
  // history.
  async revertMorningSubmit(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.update({
      where: {
        id: paperId,
      },

      data: {
        status: OrderPaperStatus.NIGHT_SUBMITTED,

        morning_entry_submitted_at: null,
      },
    });
  }

  async finalizePaper(paperId: number, db: PrismaOrTransaction = this.prisma) {
    return db.order_paper.update({
      where: {
        id: paperId,
      },

      data: {
        status: OrderPaperStatus.FINALIZED,

        finalized_at: new Date(),
      },
    });
  }

  async reopenPaper(
    paperId: number,
    reason: string,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.update({
      where: {
        id: paperId,
      },

      data: {
        status: OrderPaperStatus.REOPENED,

        reopened_at: new Date(),

        reopen_reason: reason,
      },
    });
  }

  // ---------------------------------------------------------------------
  // PA-17: no-operation routes
  // ---------------------------------------------------------------------

  async findSheetIdsInPaper(
    paperId: number,
    sheetIds: number[],
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_sheet.findMany({
      where: { order_paper_id: paperId, id: { in: sheetIds } },
      select: { id: true },
    });
  }

  /** Returns how many sheets actually changed (already-correct ones are skipped). */
  // B10: sheet ids that still have non-zero order lines or collections.
  async findSheetIdsWithData(
    sheetIds: number[],
    db: PrismaOrTransaction = this.prisma,
  ): Promise<number[]> {
    if (sheetIds.length === 0) return [];
    const [lines, collections] = await Promise.all([
      db.order_sheet_items.findMany({
        where: {
          order_sheet_id: { in: sheetIds },
          OR: [{ ordered_qty: { gt: 0 } }, { delivered_qty: { gt: 0 } }],
        },
        select: { order_sheet_id: true },
        distinct: ['order_sheet_id'],
      }),
      db.client_collection.findMany({
        where: {
          order_sheet_id: { in: sheetIds },
          OR: [
            { cash_collection: { gt: 0 } },
            { office_cash_collection: { gt: 0 } },
            { cheque_collection: { gt: 0 } },
            { online_collection: { gt: 0 } },
            { bank_deposit: { gt: 0 } },
          ],
        },
        select: { order_sheet_id: true },
        distinct: ['order_sheet_id'],
      }),
    ]);
    return [
      ...new Set([
        ...lines.map((l) => l.order_sheet_id),
        ...collections.map((c) => c.order_sheet_id),
      ]),
    ];
  }

  async setSheetsNoOperation(
    paperId: number,
    sheetIds: number[],
    noOperation: boolean,
    db: PrismaOrTransaction = this.prisma,
  ): Promise<number> {
    const result = await db.order_sheet.updateMany({
      where: {
        order_paper_id: paperId,
        id: { in: sheetIds },
        no_operation: !noOperation,
      },
      data: { no_operation: noOperation },
    });

    return result.count;
  }

  // ---------------------------------------------------------------------
  // PA-20: audit
  // ---------------------------------------------------------------------

  async createAuditLog(
    entry: PaperAuditEntry,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.paper_audit_log.create({
      data: {
        order_paper_id: entry.paperId,
        action: entry.action,
        user_id: entry.userId,
        from_status: entry.fromStatus ?? null,
        to_status: entry.toStatus ?? null,
        reason: entry.reason ?? null,
        details: entry.details,
      },
    });
  }

  async listAuditLog(
    paperId: number | null,
    filters: PaperAuditFilters = {},
    db: PrismaOrTransaction = this.prisma,
    maxLimit: number = PAPER_AUDIT_LIST_LIMIT,
  ) {
    const scope = paperId ?? filters.paperId;
    return db.paper_audit_log.findMany({
      where: {
        ...(scope !== undefined ? { order_paper_id: scope } : {}),
        ...(filters.action ? { action: filters.action } : {}),
        ...(filters.userId ? { user_id: filters.userId } : {}),
        ...(filters.beforeId ? { id: { lt: filters.beforeId } } : {}),
        ...(filters.from || filters.to
          ? {
              created_at: {
                ...(filters.from ? { gte: filters.from } : {}),
                ...(filters.to ? { lt: filters.to } : {}),
              },
            }
          : {}),
      },
      include: {
        order_paper: { select: { id: true, sale_date: true } },
        user: {
          select: {
            id: true,
            username: true,
            first_name: true,
            last_name: true,
          },
        },
      },
      orderBy: { id: 'desc' },
      take: Math.min(Math.max(filters.limit ?? maxLimit, 1), maxLimit),
    });
  }

  // PA-5.11: not finalized and sale date before `before`.
  async listStuckPapers(
    before: Date,
    limit: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_paper.findMany({
      where: {
        status: { not: OrderPaperStatus.FINALIZED },
        sale_date: { lt: before },
      },
      orderBy: { sale_date: 'asc' },
      take: limit,
    });
  }

  // PA-21: what a void would destroy. Only an empty shell may be voided.
  async countPaperActivity(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const [orderLines, collections, allocations] = await Promise.all([
      db.order_sheet_items.count({
        where: { order_sheet: { order_paper_id: paperId } },
      }),
      db.client_collection.count({
        where: { order_sheet: { order_paper_id: paperId } },
      }),
      db.vehicle_allocation.count({
        where: { vehicle_allocation_paper: { order_paper_id: paperId } },
      }),
    ]);
    return { orderLines, collections, allocations };
  }

  async deletePropagationRows(
    paperId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.propagation_outbox.deleteMany({ where: { paper_id: paperId } });
  }

  async deletePaper(paperId: number, db: PrismaOrTransaction = this.prisma) {
    return db.order_paper.delete({ where: { id: paperId } });
  }

  async createVoidLog(
    entry: PaperVoidEntry,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.paper_void_log.create({
      data: {
        paper_id: entry.paperId,
        order_date: entry.orderDate,
        sale_date: entry.saleDate,
        status: entry.status,
        reason: entry.reason,
        user_id: entry.userId,
        details: entry.details,
      },
    });
  }

  async listVoidLog(db: PrismaOrTransaction = this.prisma) {
    return db.paper_void_log.findMany({
      orderBy: { id: 'desc' },
      take: PAPER_VOIDED_LIST_LIMIT,
    });
  }
}
