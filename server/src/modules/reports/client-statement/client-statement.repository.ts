import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  SupplyCategory,
  OrderPaperStatus,
} from '../../../generated/prisma/enums.js';
import { PrismaOrTransaction } from '../../../types/transaction.types.js';
// A REOPENED paper was finalized before; dropping it would change every later
// statement's opening balance while the paper is open.
const STATEMENT_STATUSES = [
  OrderPaperStatus.FINALIZED,
  OrderPaperStatus.REOPENED,
];

@Injectable()
export class ClientStatementRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findClientById(
    clientId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_client.findUnique({
      where: {
        id: clientId,
      },
      select: {
        id: true,
        code: true,
        name: true,
        shop_name: true,
      },
    });
  }

  async findFinalizedClientSales(
    clientId: number,
    category: SupplyCategory,
    from: Date,
    to: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.order_sheet_items.findMany({
      where: {
        client_id: clientId,

        master_product: {
          master_product_group: {
            category,
          },
        },

        order_sheet: {
          no_operation: false,
          order_paper: {
            status: { in: STATEMENT_STATUSES },
            sale_date: {
              gte: from,
              lte: to,
            },
          },
        },
      },

      select: {
        product_id: true,
        // OD-10.4 / RP-2: the statement prints what the line froze, never the live catalog.
        product_label: true,
        order_unit_name: true,
        delivered_qty: true,
        final_bill_amount: true,

        order_sheet: {
          select: {
            order_paper: {
              select: {
                sale_date: true,
              },
            },
          },
        },
      },
    });
  }

  // M-2: summed in the database; the opening balance no longer loads every earlier row.
  async sumFinalizedClientSalesBefore(
    clientId: number,
    category: SupplyCategory,
    beforeDate: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const result = await db.order_sheet_items.aggregate({
      where: {
        client_id: clientId,

        master_product: {
          master_product_group: {
            category,
          },
        },

        order_sheet: {
          no_operation: false,
          order_paper: {
            status: { in: STATEMENT_STATUSES },
            sale_date: {
              lt: beforeDate,
            },
          },
        },
      },

      _sum: { final_bill_amount: true },
    });
    return result._sum.final_bill_amount;
  }

  async findFinalizedClientCollections(
    clientId: number,
    category: SupplyCategory,
    from: Date,
    to: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.client_collection.findMany({
      where: {
        client_id: clientId,
        category,

        order_sheet: {
          no_operation: false,
          order_paper: {
            status: { in: STATEMENT_STATUSES },
            sale_date: {
              gte: from,
              lte: to,
            },
          },
        },
      },

      select: {
        cash_collection: true,
        office_cash_collection: true,
        cheque_collection: true,
        online_collection: true,
        bank_deposit: true,

        order_sheet: {
          select: {
            order_paper: {
              select: {
                sale_date: true,
              },
            },
          },
        },
      },
    });
  }

  async sumFinalizedClientCollectionsBefore(
    clientId: number,
    category: SupplyCategory,
    beforeDate: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const result = await db.client_collection.aggregate({
      where: {
        client_id: clientId,
        category,

        order_sheet: {
          no_operation: false,
          order_paper: {
            status: { in: STATEMENT_STATUSES },
            sale_date: {
              lt: beforeDate,
            },
          },
        },
      },

      _sum: {
        cash_collection: true,
        office_cash_collection: true,
        cheque_collection: true,
        online_collection: true,
        bank_deposit: true,
      },
    });
    return result._sum;
  }

  // E1: signed adjustments before the range and inside it.
  async sumClientAdjustmentsBefore(
    clientId: number,
    category: SupplyCategory,
    beforeDate: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const result = await db.client_adjustment.aggregate({
      where: {
        client_id: clientId,
        category,
        effective_date: { lt: beforeDate },
      },
      _sum: { amount: true },
    });
    return result._sum.amount;
  }

  async findClientAdjustmentsInRange(
    clientId: number,
    category: SupplyCategory,
    from: Date,
    to: Date,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.client_adjustment.findMany({
      where: {
        client_id: clientId,
        category,
        effective_date: { gte: from, lte: to },
      },
      orderBy: { effective_date: 'asc' },
    });
  }

  // Sale dates up to `to` that are currently REOPENED (their figures can still change).
  async findReopenedSaleDates(to: Date, db: PrismaOrTransaction = this.prisma) {
    const rows = await db.order_paper.findMany({
      where: { status: OrderPaperStatus.REOPENED, sale_date: { lte: to } },
      select: { sale_date: true },
      orderBy: { sale_date: 'asc' },
    });
    return rows.map((r) => r.sale_date);
  }
}
