import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CreateProductTypeDto } from './dto/create-product-type.dto.js';
import { UpdateProductTypeDto } from './dto/update-product-type.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { countProductTransactionUsage } from '../../../../common/utils/product-usage.util.js';

@Injectable()
export class ProductTypesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.master_product_type.findMany({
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
          name: 'asc',
        },
      ],
    });
  }

  async findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_product_type.findUnique({
      where: { id },
      include: {
        master_brand: true,
      },
    });
  }

  async findByBrandAndName(
    brandId: number,
    name: string,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_product_type.findFirst({
      where: {
        brand_id: brandId,
        name: { equals: name, mode: 'insensitive' },
      },
    });
  }

  async create(dto: CreateProductTypeDto) {
    return this.prisma.master_product_type.create({
      data: dto,
    });
  }

  async update(
    id: number,
    dto: UpdateProductTypeDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_product_type.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: number) {
    return this.prisma.master_product_type.delete({
      where: { id },
    });
  }

  async countUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    const [rules, products] = await Promise.all([
      db.product_tray_rule.count({ where: { product_type_id: id } }),
      db.master_product.count({ where: { product_type_id: id } }),
    ]);
    return rules + products;
  }

  countTransactionUsage(id: number, db: PrismaOrTransaction = this.prisma) {
    return countProductTransactionUsage(db, { product_type_id: id });
  }
}
