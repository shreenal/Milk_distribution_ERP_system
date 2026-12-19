import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateProductLinksDto } from './dto/create-product-links.dto.js';
import { UpdateProductLinksDto } from './dto/update-product-links.dto.js';
import {
  OrderPaperStatus,
  Prisma,
} from '../../../../generated/prisma/client.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';

const productLinkInclude = {
  distributor: true,
  product: true,
} satisfies Prisma.master_product_linkInclude;

@Injectable()
export class ProductLinksRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.master_product_link.findMany({
      include: productLinkInclude,
      orderBy: {
        id: 'asc',
      },
    });
  }

  findActive() {
    return this.prisma.master_product_link.findMany({
      where: {
        is_active: true,
      },
      include: productLinkInclude,
      orderBy: {
        id: 'asc',
      },
    });
  }

  findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_product_link.findUnique({
      where: { id },
      include: productLinkInclude,
    });
  }

  findByProductId(productId: number) {
    return this.prisma.master_product_link.findMany({
      where: {
        product_id: productId,
      },
      include: productLinkInclude,
      orderBy: {
        id: 'asc',
      },
    });
  }

  findDuplicate(distributorId: number, productId: number) {
    return this.prisma.master_product_link.findUnique({
      where: {
        distributor_id_product_id: {
          distributor_id: distributorId,
          product_id: productId,
        },
      },
    });
  }

  create(dto: CreateProductLinksDto) {
    return this.prisma.master_product_link.create({
      data: dto,
      include: productLinkInclude,
    });
  }

  update(
    id: number,
    dto: UpdateProductLinksDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_product_link.update({
      where: { id },
      data: dto,
      include: productLinkInclude,
    });
  }

  delete(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_product_link.delete({
      where: { id },
    });
  }

  // B2: every reference that stops a link delete (any paper status).
  async countAllUsage(
    link: { id: number; distributor_id: number; product_id: number },
    db: PrismaOrTransaction = this.prisma,
  ) {
    const counts = await Promise.all([
      db.order_sheet_items.count({ where: { product_link_id: link.id } }),
      db.purchase_entry.count({ where: { product_link_id: link.id } }),
      db.distributor_product_rate.count({
        where: { product_link_id: link.id },
      }),
      db.master_client_rate_product.count({
        where: { product_link_id: link.id },
      }),
      db.vehicle_allocation.count({
        where: {
          distributor_id: link.distributor_id,
          product_id: link.product_id,
        },
      }),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }

  // Lines, allocations and purchases frozen to this link on papers that are not FINALIZED.
  async countOpenUsage(
    link: { id: number; distributor_id: number; product_id: number },
    db: PrismaOrTransaction = this.prisma,
  ) {
    const open = { status: { not: OrderPaperStatus.FINALIZED } };
    const counts = await Promise.all([
      db.order_sheet_items.count({
        where: { product_link_id: link.id, order_sheet: { order_paper: open } },
      }),
      db.purchase_entry.count({
        where: {
          product_link_id: link.id,
          purchase_paper: { order_paper: open },
        },
      }),
      db.vehicle_allocation.count({
        where: {
          distributor_id: link.distributor_id,
          product_id: link.product_id,
          vehicle_allocation_paper: { order_paper: open },
        },
      }),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }
}
