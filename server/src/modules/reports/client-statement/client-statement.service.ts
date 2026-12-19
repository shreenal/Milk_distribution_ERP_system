import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupplyCategory } from '../../../generated/prisma/client.js';
import { ClientStatementRepository } from './client-statement.repository.js';
import {
  ClientStatementProduct,
  ClientStatementReport,
  ClientStatementRow,
  ClientStatementTotals,
} from './dto/client-statement-response.dto.js';

import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { runReadSnapshot } from '../../../common/transactions/read-snapshot.js';
import { PAPER_TRANSACTION_TIMEOUT_MS } from '../../transactions/paper/paper.constants.js';
import { PrismaOrTransaction } from '../../../types/transaction.types.js';
import {
  Decimal,
  toDecimal,
  toMoney,
} from '../../../common/utils/money.util.js';

type ClientStatementSale = Prisma.order_sheet_itemsGetPayload<{
  select: {
    product_id: true;
    product_label: true;
    order_unit_name: true;
    delivered_qty: true;
    final_bill_amount: true;
    order_sheet: {
      select: {
        order_paper: {
          select: {
            sale_date: true;
          };
        };
      };
    };
  };
}>;

type ClientStatementCollection = Prisma.client_collectionGetPayload<{
  select: {
    cash_collection: true;
    office_cash_collection: true;
    cheque_collection: true;
    online_collection: true;
    bank_deposit: true;
    order_sheet: {
      select: {
        order_paper: {
          select: {
            sale_date: true;
          };
        };
      };
    };
  };
}>;

@Injectable()
export class ClientStatementService {
  constructor(
    private readonly clientStatementRepository: ClientStatementRepository,
    private readonly prisma: PrismaService,
  ) {}

  // HI-4: opening balance, sales, collections and the reopened-date list are read
  // from one snapshot, so a concurrent reopen cannot make them disagree.
  generateStatement(
    clientId: number,
    category: SupplyCategory,
    from: Date,
    to: Date,
    role = 'EMPLOYEE',
  ): Promise<ClientStatementReport> {
    return runReadSnapshot(
      this.prisma,
      (tx) => this.buildStatement(clientId, category, from, to, tx, role),
      { timeoutMs: PAPER_TRANSACTION_TIMEOUT_MS },
    );
  }

  private async buildStatement(
    clientId: number,
    category: SupplyCategory,
    from: Date,
    to: Date,
    db: PrismaOrTransaction,
    role: string,
  ): Promise<ClientStatementReport> {
    if (from > to) {
      throw new BadRequestException('From date cannot be greater than to date');
    }

    const client = await this.clientStatementRepository.findClientById(
      clientId,
      db,
    );

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    const [
      sales,
      collections,
      previousSales,
      previousCollections,
      reopened,
      adjustmentsBefore,
      adjustmentsInRange,
    ] = await Promise.all([
      this.clientStatementRepository.findFinalizedClientSales(
        clientId,
        category,
        from,
        to,
        db,
      ),

      this.clientStatementRepository.findFinalizedClientCollections(
        clientId,
        category,
        from,
        to,
        db,
      ),

      this.clientStatementRepository.sumFinalizedClientSalesBefore(
        clientId,
        category,
        from,
        db,
      ),

      this.clientStatementRepository.sumFinalizedClientCollectionsBefore(
        clientId,
        category,
        from,
        db,
      ),

      this.clientStatementRepository.findReopenedSaleDates(to, db),

      this.clientStatementRepository.sumClientAdjustmentsBefore(
        clientId,
        category,
        from,
        db,
      ),

      this.clientStatementRepository.findClientAdjustmentsInRange(
        clientId,
        category,
        from,
        to,
        db,
      ),
    ]);

    // B6: online and bank collections are hidden from non-ADMIN callers.
    // Every derived value (totalPaid, dayBalance, outstanding) uses visible
    // fields only, so the hidden amounts cannot be worked out from the totals.
    const hideOnlineBank = role !== 'ADMIN';

    // E1: adjustments dated before the range change the opening outstanding.
    const openingOutstanding = this.round(
      this.calculateOutstanding(
        previousSales,
        previousCollections,
        hideOnlineBank,
      ) + Number(adjustmentsBefore ?? 0),
    );

    const adjustmentsByDate = new Map<string, number>();
    for (const adjustment of adjustmentsInRange) {
      const key = this.toDateKey(adjustment.effective_date);
      adjustmentsByDate.set(
        key,
        (adjustmentsByDate.get(key) ?? 0) + Number(adjustment.amount),
      );
    }

    const products = this.getProducts(sales);

    const salesByDate = this.groupSalesByDate(sales);
    const collectionsByDate = this.groupCollectionsByDate(collections);

    const dates = this.getReportDates(
      salesByDate,
      collectionsByDate,
      adjustmentsByDate,
    );

    let outstanding = openingOutstanding;

    const rows: ClientStatementRow[] = dates.map((date) => {
      const daySales = salesByDate.get(date) ?? [];
      const dayCollections = collectionsByDate.get(date) ?? [];

      const productQuantities = this.calculateProductQuantities(daySales);

      const bill = this.calculateBill(daySales);
      const adjustment = this.round(adjustmentsByDate.get(date) ?? 0);

      const cash = this.sumCollections(
        dayCollections,
        'cash_collection',
        hideOnlineBank,
      );

      const officeCashCollection = this.sumCollections(
        dayCollections,
        'office_cash_collection',
      );

      const cheque = this.sumCollections(
        dayCollections,
        'cheque_collection',
        hideOnlineBank,
      );

      const online = this.sumCollections(
        dayCollections,
        'online_collection',
        hideOnlineBank,
      );

      const bankDeposit = this.sumCollections(
        dayCollections,
        'bank_deposit',
        hideOnlineBank,
      );

      const totalPaid =
        cash + officeCashCollection + cheque + online + bankDeposit;

      const dayBalance = bill - totalPaid;

      // E1: an in-range adjustment is its own row amount and moves outstanding.
      outstanding += dayBalance + adjustment;

      return {
        date,
        products: productQuantities,
        bill,
        adjustment,
        cash,
        officeCashCollection,
        cheque,
        online,
        bankDeposit,
        totalPaid: this.round(totalPaid),
        dayBalance: this.round(dayBalance),
        outstanding: this.round(outstanding),
      };
    });

    const totals = this.calculateTotals(rows, products);

    return {
      client: {
        id: client.id,
        code: client.code,
        name: client.name,
        shopName: client.shop_name,
      },

      from: from.toISOString(),
      to: to.toISOString(),

      products,
      rows,
      totals,
      reopenedSaleDates: reopened.map((d) => this.toDateKey(d)),
    };
  }

  private calculateOutstanding(
    billed: Awaited<
      ReturnType<ClientStatementRepository['sumFinalizedClientSalesBefore']>
    >,
    paid: Awaited<
      ReturnType<
        ClientStatementRepository['sumFinalizedClientCollectionsBefore']
      >
    >,
    hideOnlineBank = false,
  ): number {
    const totalPaid = Object.entries(paid).reduce<Decimal>(
      (sum, [field, value]) => {
        if (
          hideOnlineBank &&
          (field === 'online_collection' || field === 'bank_deposit')
        ) {
          return sum;
        }
        return sum.plus(toDecimal(value));
      },
      new Decimal(0),
    );
    return toMoney(toDecimal(billed).minus(totalPaid));
  }

  private getProducts(sales: ClientStatementSale[]): ClientStatementProduct[] {
    // RP-2: a product whose label changed inside the range is headed by its
    // most recent label; each day's quantities are unaffected.
    const latest = new Map<
      number,
      { saleDate: Date; productName: string; orderUnitName: string }
    >();

    for (const sale of sales) {
      const saleDate = sale.order_sheet.order_paper.sale_date;
      const current = latest.get(sale.product_id);

      if (!current || saleDate.getTime() > current.saleDate.getTime()) {
        latest.set(sale.product_id, {
          saleDate,
          productName: sale.product_label,
          orderUnitName: sale.order_unit_name,
        });
      }
    }

    return Array.from(latest.entries()).map(([productId, v]) => ({
      productId,
      productName: v.productName,
      orderUnitName: v.orderUnitName,
    }));
  }

  private groupSalesByDate(sales: ClientStatementSale[]) {
    const map = new Map<string, ClientStatementSale[]>();

    for (const sale of sales) {
      const date = this.toDateKey(sale.order_sheet.order_paper.sale_date);

      const existing = map.get(date) ?? [];
      existing.push(sale);
      map.set(date, existing);
    }

    return map;
  }

  private groupCollectionsByDate(collections: ClientStatementCollection[]) {
    const map = new Map<string, ClientStatementCollection[]>();

    for (const collection of collections) {
      const date = this.toDateKey(collection.order_sheet.order_paper.sale_date);

      const existing = map.get(date) ?? [];
      existing.push(collection);
      map.set(date, existing);
    }

    return map;
  }

  private getReportDates(
    salesByDate: Map<string, ClientStatementSale[]>,
    collectionsByDate: Map<string, ClientStatementCollection[]>,
    adjustmentsByDate: Map<string, number>,
  ): string[] {
    return Array.from(
      new Set([
        ...salesByDate.keys(),
        ...collectionsByDate.keys(),
        ...adjustmentsByDate.keys(),
      ]),
    ).sort();
  }

  private calculateProductQuantities(sales: ClientStatementSale[]) {
    const quantities: Record<string, number> = {};

    for (const sale of sales) {
      const productId = String(sale.product_id);

      quantities[productId] =
        (quantities[productId] ?? 0) + Number(sale.delivered_qty ?? 0);
    }

    return quantities;
  }

  private calculateBill(sales: ClientStatementSale[]): number {
    return this.round(
      sales.reduce((sum, sale) => sum + Number(sale.final_bill_amount ?? 0), 0),
    );
  }

  private sumCollections(
    collections: ClientStatementCollection[],
    field:
      | 'cash_collection'
      | 'office_cash_collection'
      | 'cheque_collection'
      | 'online_collection'
      | 'bank_deposit',
    hideOnlineBank = false,
  ): number {
    if (
      hideOnlineBank &&
      (field === 'online_collection' || field === 'bank_deposit')
    ) {
      return 0;
    }
    return this.round(
      collections.reduce(
        (sum, collection) => sum + Number(collection[field] ?? 0),
        0,
      ),
    );
  }

  private calculateTotals(
    rows: ClientStatementRow[],
    products: ClientStatementProduct[],
  ): ClientStatementTotals {
    const productQuantities: Record<number, number> = {};

    for (const product of products) {
      productQuantities[product.productId] = this.round(
        rows.reduce(
          (sum, row) => sum + Number(row.products[product.productId] ?? 0),
          0,
        ),
      );
    }

    return {
      products: productQuantities,

      bill: this.round(rows.reduce((sum, row) => sum + row.bill, 0)),

      adjustment: this.round(
        rows.reduce((sum, row) => sum + row.adjustment, 0),
      ),

      cash: this.round(rows.reduce((sum, row) => sum + row.cash, 0)),

      officeCashCollection: this.round(
        rows.reduce((sum, row) => sum + row.officeCashCollection, 0),
      ),

      cheque: this.round(rows.reduce((sum, row) => sum + row.cheque, 0)),

      online: this.round(rows.reduce((sum, row) => sum + row.online, 0)),

      bankDeposit: this.round(
        rows.reduce((sum, row) => sum + row.bankDeposit, 0),
      ),

      totalPaid: this.round(rows.reduce((sum, row) => sum + row.totalPaid, 0)),

      dayBalance: this.round(
        rows.reduce((sum, row) => sum + row.dayBalance, 0),
      ),

      outstanding: rows.length > 0 ? rows[rows.length - 1].outstanding : 0,
    };
  }

  private toDateKey(date: Date | string): string {
    return new Date(date).toISOString().slice(0, 10);
  }

  private round(value: number): number {
    return Number(value.toFixed(2));
  }
}
