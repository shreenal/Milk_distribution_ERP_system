import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../../../prisma/prisma.service.js';
import { recordChange } from '../../../../common/audit/change-audit.js';
import { parseStrictDate } from '../../../transactions/paper/paper-date.util.js';
import { CreateClientAdjustmentDto } from './dto/create-client-adjustment.dto.js';

@Injectable()
export class ClientAdjustmentsService {
  constructor(private readonly prisma: PrismaService) {}

  findByClient(clientId: number) {
    return this.prisma.client_adjustment.findMany({
      where: { client_id: clientId },
      orderBy: [{ effective_date: 'asc' }, { id: 'asc' }],
    });
  }

  async create(dto: CreateClientAdjustmentDto, actorId: number) {
    const effectiveDate = parseStrictDate(dto.effectiveDate);
    if (!effectiveDate) {
      throw new BadRequestException('Invalid effective date');
    }

    const client = await this.prisma.master_client.findUnique({
      where: { id: dto.clientId },
      select: { id: true },
    });
    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.client_adjustment.create({
        data: {
          client_id: dto.clientId,
          category: dto.category,
          amount: dto.amount,
          effective_date: effectiveDate,
          reason: dto.reason,
          created_by: actorId,
        },
      });
      await recordChange(tx, {
        entity: 'client_adjustment',
        entityId: row.id,
        action: 'CLIENT_ADJUSTMENT_CREATED',
        userId: actorId,
        details: {
          clientId: dto.clientId,
          category: dto.category,
          amount: dto.amount,
          effectiveDate: dto.effectiveDate,
          reason: dto.reason,
        },
      });
      return row;
    });
  }

  async delete(id: number, actorId: number) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.client_adjustment.findUnique({ where: { id } });
      if (!row) {
        throw new NotFoundException('Client adjustment not found');
      }
      await tx.client_adjustment.delete({ where: { id } });
      await recordChange(tx, {
        entity: 'client_adjustment',
        entityId: id,
        action: 'CLIENT_ADJUSTMENT_DELETED',
        userId: actorId,
        details: {
          clientId: row.client_id,
          category: row.category,
          amount: Number(row.amount),
          effectiveDate: row.effective_date,
          reason: row.reason,
        },
      });
      return { success: true };
    });
  }
}
