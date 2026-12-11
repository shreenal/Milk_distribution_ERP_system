import { Injectable } from '@nestjs/common';
import {
  OrderPaperStatus,
  Prisma,
} from '../../../../generated/prisma/client.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';

import { CreateClientDto } from './dto/create-client.dto.js';
import { UpdateClientDto } from './dto/update-client.dto.js';

const clientInclude = {
  delivery_group: true,
  owner_distributor: true,
} satisfies Prisma.master_clientInclude;

@Injectable()
export class ClientsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.master_client.findMany({
      include: clientInclude,
      orderBy: {
        name: 'asc',
      },
    });
  }

  findActive() {
    return this.prisma.master_client.findMany({
      where: {
        is_active: true,
      },
      include: clientInclude,
      orderBy: {
        name: 'asc',
      },
    });
  }

  findById(id: number, db: PrismaOrTransaction = this.prisma) {
    return db.master_client.findUnique({
      where: { id },
      include: clientInclude,
    });
  }

  create(dto: CreateClientDto & { code?: string | null }) {
    return this.prisma.master_client.create({
      data: dto,
      include: clientInclude,
    });
  }

  update(
    id: number,
    dto: UpdateClientDto,
    db: PrismaOrTransaction = this.prisma,
  ) {
    return db.master_client.update({
      where: { id },
      data: dto,
      include: clientInclude,
    });
  }

  /** Latest stored closing balance per (tray type, category) in the group, as the ledger carries it. */
  async hasOutstandingTrays(
    clientId: number,
    groupId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const rows = await db.client_tray_transaction.findMany({
      where: { client_id: clientId, order_sheet: { group_id: groupId } },
      orderBy: { order_sheet: { order_paper: { sale_date: 'desc' } } },
      distinct: ['tray_type_id', 'category'],
      select: { closing_balance: true },
    });
    return rows.some((row) => row.closing_balance !== 0);
  }

  updateCode(id: number, code: string) {
    return this.prisma.master_client.update({
      where: { id },
      data: { code },
      include: clientInclude,
    });
  }

  delete(id: number) {
    return this.prisma.master_client.delete({
      where: { id },
    });
  }

  createWithCode(dto: CreateClientDto, buildCode: (id: number) => string) {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.master_client.create({ data: dto });
      return tx.master_client.update({
        where: { id: created.id },
        data: { code: buildCode(created.id) },
        include: clientInclude,
      });
    });
  }

  async hasOpenPaperActivity(
    clientId: number,
    db: PrismaOrTransaction = this.prisma,
  ) {
    const open = { status: { not: OrderPaperStatus.FINALIZED } };
    const [line, collection] = await Promise.all([
      db.order_sheet_items.findFirst({
        where: { client_id: clientId, order_sheet: { order_paper: open } },
        select: { id: true },
      }),
      db.client_collection.findFirst({
        where: { client_id: clientId, order_sheet: { order_paper: open } },
        select: { id: true },
      }),
    ]);
    return line !== null || collection !== null;
  }
}
