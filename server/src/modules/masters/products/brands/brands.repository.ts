import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CreateBrandDto } from './dto/create-brand.dto.js';
import { UpdateBrandDto } from './dto/update-brand.dto.js';
import { OrderPaperStatus } from '../../../../generated/prisma/client.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { countProductTransactionUsage } from '../../../../common/utils/product-usage.util.js';
@Injectable()
export class BrandsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.master_brand.findMany({
      include: {
        master_dairy: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  async findActive() {
    return this.prisma.master_brand.findMany({
      where: {
        is_active: true,
      },
      include: {
        master_dairy: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_brand.findUnique({
      where: { id },
      include: {
        master_dairy: true,
      },
    });
  }

  async findByName(name: string, db: PrismaOrTransaction = this.prisma) {
    return db.master_brand.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
  }

  async create(dto: CreateBrandDto) {
    return this.prisma.master_brand.create({
      data: dto,
    });
  }

  async update(
    id: number,
    dto: UpdateBrandDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_brand.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: number) {
    return this.prisma.master_brand.delete({
      where: { id },
    });
  }
  // Brand name is printed in grid headers, product labels and tray ledgers.
  async countTransactionUsage(
    id: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const trayWhere = { master_tray_type: { brand_id: id } };
    const [products, clientTrays, dairyTrays, trayLines, purchases] =
      await Promise.all([
        countProductTransactionUsage(db, { brand_id: id }),
        db.client_tray_transaction.count({ where: trayWhere }),
        db.dairy_tray_transaction.count({ where: trayWhere }),
        db.order_sheet_items.count({ where: trayWhere }),
        db.purchase_entry.count({ where: trayWhere }),
      ]);
    return products + clientTrays + dairyTrays + trayLines + purchases;
  }

  // Purchases of this brand on papers whose pricing is already final.
  countCompletedPurchaseEntries(
    id: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.purchase_entry.count({
      where: {
        master_product: { brand_id: id },
        purchase_paper: {
          order_paper: {
            status: {
              in: [
                OrderPaperStatus.MORNING_SUBMITTED,
                OrderPaperStatus.FINALIZED,
              ],
            },
          },
        },
      },
    });
  }
}
