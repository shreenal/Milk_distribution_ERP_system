import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateTrayTypeDto } from './dto/create-tray-type.dto.js';
import { UpdateTrayTypeDto } from './dto/update-tray-type.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

@Injectable()
export class TrayTypesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.master_tray_type.findMany({
      include: {
        master_brand: true,
      },
      orderBy: [
        {
          master_brand: {
            name: 'asc',
          },
        },
        {
          color: 'asc',
        },
      ],
    });
  }

  async findActive() {
    return this.prisma.master_tray_type.findMany({
      where: {
        is_active: true,
      },
      include: {
        master_brand: true,
      },
      orderBy: [
        {
          master_brand: {
            name: 'asc',
          },
        },
        {
          color: 'asc',
        },
      ],
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_tray_type.findUnique({
      where: { id },
      include: {
        master_brand: true,
      },
    });
  }

  async findByBrandAndColor(
    brandId: number,
    color: string,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_tray_type.findFirst({
      where: {
        brand_id: brandId,
        color: { equals: color, mode: 'insensitive' },
      },
    });
  }

  async create(dto: CreateTrayTypeDto) {
    return this.prisma.master_tray_type.create({
      data: dto,
    });
  }

  async update(
    id: number,
    dto: UpdateTrayTypeDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_tray_type.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: number) {
    return this.prisma.master_tray_type.delete({
      where: { id },
    });
  }

  // OD-10.15: the tray ledgers carry no label, so they count as use too.
  async countUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    const where = { tray_type_id: id };
    const counts = await Promise.all([
      db.order_sheet_items.count({ where }),
      db.purchase_entry.count({ where }),
      db.client_tray_transaction.count({ where }),
      db.dairy_tray_transaction.count({ where }),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }

  countRules(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.product_tray_rule.count({ where: { tray_type_id: id } });
  }

  countActiveRules(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.product_tray_rule.count({
      where: { tray_type_id: id, is_active: true },
    });
  }
}
