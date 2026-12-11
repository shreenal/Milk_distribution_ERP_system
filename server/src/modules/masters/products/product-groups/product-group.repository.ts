import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateProductGroupDto } from './dto/create-product-group.dto.js';
import { UpdateProductGroupDto } from './dto/update-product-group.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

@Injectable()
export class ProductGroupRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.master_product_group.findMany({
      orderBy: {
        name: 'asc',
      },
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_product_group.findUnique({
      where: { id },
    });
  }

  async findByName(name: string, db: PrismaOrTransaction = this.prisma) {
    return db.master_product_group.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
  }

  async create(dto: CreateProductGroupDto) {
    return this.prisma.master_product_group.create({
      data: dto,
    });
  }

  async update(
    id: number,
    dto: UpdateProductGroupDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_product_group.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: number) {
    return this.prisma.master_product_group.delete({
      where: { id },
    });
  }

  countUsage(id: number) {
    return this.prisma.product_tray_rule.count({
      where: { product_group_id: id },
    });
  }

  async countProductUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    const where = { master_product: { product_group_id: id } };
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

  countProcurementRules(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.distributor_procurement_rule.count({
      where: { product_group_id: id },
    });
  }

  // OD-3.7: a MILK product carries no packaging type.
  countProductsWithPackaging(
    id: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_product.count({
      where: { product_group_id: id, packaging_type_id: { not: null } },
    });
  }
}
