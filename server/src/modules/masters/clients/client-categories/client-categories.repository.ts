import { Injectable } from '@nestjs/common';
import {
  OrderPaperStatus,
  Prisma,
  SupplyCategory,
} from '../../../../generated/prisma/client.js';

import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateClientCategoryDto } from './dto/create-client-category.dto.js';
import { UpdateClientCategoryDto } from './dto/update-client-category.dto.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

const clientCategoryInclude = {
  master_client: true,
  supplier_distributor: true,
} satisfies Prisma.master_client_categoryInclude;

@Injectable()
export class ClientCategoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDistributorById(
    distributorId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_distributor.findUnique({
      where: { id: distributorId },
    });
  }

  async hasActiveProcurementRuleForCategory(
    distributorId: number,
    category: SupplyCategory,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const rule = await db.distributor_procurement_rule.findFirst({
      where: { distributor_id: distributorId, category, is_active: true },
      select: { id: true },
    });
    return rule !== null;
  }

  findAll() {
    return this.prisma.master_client_category.findMany({
      include: clientCategoryInclude,
      orderBy: {
        client_id: 'asc',
      },
    });
  }

  findByClient(clientId: number) {
    return this.prisma.master_client_category.findMany({
      where: {
        client_id: clientId,
      },
      include: clientCategoryInclude,
      orderBy: {
        category: 'asc',
      },
    });
  }

  findOne(
    clientId: number,
    category: SupplyCategory,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_client_category.findUnique({
      where: {
        client_id_category: {
          client_id: clientId,
          category,
        },
      },
      include: clientCategoryInclude,
    });
  }

  create(dto: CreateClientCategoryDto, db: PrismaOrTransaction = this.prisma) {
    return db.master_client_category.create({
      data: dto,
      include: clientCategoryInclude,
    });
  }

  update(
    clientId: number,
    category: SupplyCategory,
    dto: UpdateClientCategoryDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_client_category.update({
      where: {
        client_id_category: {
          client_id: clientId,
          category,
        },
      },
      data: dto,
      include: clientCategoryInclude,
    });
  }

  delete(
    clientId: number,
    category: SupplyCategory,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_client_category.delete({
      where: {
        client_id_category: {
          client_id: clientId,
          category,
        },
      },
    });
  }

  // Order lines or collections of this client and category on a paper that is not FINALIZED.
  async hasOpenCategoryActivity(
    clientId: number,
    category: SupplyCategory,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const open = { status: { not: OrderPaperStatus.FINALIZED } };
    const [line, collection] = await Promise.all([
      db.order_sheet_items.findFirst({
        where: {
          client_id: clientId,
          master_product: { master_product_group: { category } },
          order_sheet: { order_paper: open },
        },
        select: { id: true },
      }),
      db.client_collection.findFirst({
        where: {
          client_id: clientId,
          category,
          order_sheet: { order_paper: open },
        },
        select: { id: true },
      }),
    ]);
    return line !== null || collection !== null;
  }
}
