import { Injectable } from '@nestjs/common';
import { Prisma, SupplyCategory } from '../../../../generated/prisma/client.js';

import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateProcurementRuleDto } from './dto/create-procurement-rules.dto.js';
import { UpdateProcurementRuleDto } from './dto/update-procurement-rules.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

const procurementRuleInclude = {
  master_distributor: true,
  master_brand: true,
  master_product_group: true,
} satisfies Prisma.distributor_procurement_ruleInclude;

@Injectable()
export class ProcurementRulesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.distributor_procurement_rule.findMany({
      include: procurementRuleInclude,
      orderBy: {
        id: 'asc',
      },
    });
  }

  findActive() {
    return this.prisma.distributor_procurement_rule.findMany({
      where: {
        is_active: true,
      },
      include: procurementRuleInclude,
      orderBy: {
        id: 'asc',
      },
    });
  }

  findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.distributor_procurement_rule.findUnique({
      where: { id },
      include: procurementRuleInclude,
    });
  }

  findDuplicate(
    distributorId: number,
    category: SupplyCategory,
    brandId: number,
    productGroupId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.distributor_procurement_rule.findUnique({
      where: {
        distributor_id_category_brand_id_product_group_id: {
          distributor_id: distributorId,
          category,
          brand_id: brandId,
          product_group_id: productGroupId,
        },
      },
    });
  }

  create(dto: CreateProcurementRuleDto) {
    return this.prisma.distributor_procurement_rule.create({
      data: dto,
      include: procurementRuleInclude,
    });
  }

  update(
    id: number,
    dto: UpdateProcurementRuleDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.distributor_procurement_rule.update({
      where: { id },
      data: dto,
      include: procurementRuleInclude,
    });
  }

  delete(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.distributor_procurement_rule.delete({
      where: { id },
    });
  }

  // OD-8.10: client categories whose supplier would be left with no active rule
  // for the category once `excludeRuleId` stops counting.
  async findClientCategoriesLosingSupplier(
    distributorId: number,
    category: SupplyCategory,
    excludeRuleId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const otherActive = await db.distributor_procurement_rule.count({
      where: {
        distributor_id: distributorId,
        category,
        is_active: true,
        id: { not: excludeRuleId },
      },
    });
    if (otherActive > 0) return [];

    return db.master_client_category.findMany({
      where: {
        supplier_distributor_id: distributorId,
        category,
        master_client: { is_active: true },
      },
      select: { client_id: true, master_client: { select: { name: true } } },
      orderBy: { client_id: 'asc' },
    });
  }
}
