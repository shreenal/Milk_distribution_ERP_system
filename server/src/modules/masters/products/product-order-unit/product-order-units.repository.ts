import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateProductOrderUnitDto } from './dto/create-product-order-unit.dto.js';
import { UpdateProductOrderUnitDto } from './dto/update-product-order-unit.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { countProductTransactionUsage } from '../../../../common/utils/product-usage.util.js';

@Injectable()
export class ProductOrderUnitsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.product_order_unit.findMany({
      include: {
        order_unit_type: true,
      },
      orderBy: {
        id: 'asc',
      },
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.product_order_unit.findUnique({
      where: { id },
      include: {
        order_unit_type: true,
      },
    });
  }

  async create(dto: CreateProductOrderUnitDto) {
    return this.prisma.product_order_unit.create({
      data: dto,
      include: { order_unit_type: true },
    });
  }

  async update(
    id: number,
    dto: UpdateProductOrderUnitDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.product_order_unit.update({
      where: { id },
      data: dto,
      include: { order_unit_type: true },
    });
  }

  async delete(id: number) {
    return this.prisma.product_order_unit.delete({
      where: { id },
    });
  }

  // OD-10.10: allocations, anomalies and transfers carry quantities in this unit
  // with no snapshot, so they count as use too (same six tables as products).
  async countUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    return countProductTransactionUsage(db, { product_order_unit_id: id });
  }
}
