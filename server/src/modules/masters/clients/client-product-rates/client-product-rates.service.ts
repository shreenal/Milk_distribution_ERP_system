import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ClientsRepository } from '../clients/clients.repository.js';
import { ProductLinksRepository } from '../../products/product-links/product-links.repository.js';

import {
  RateChangeGuardService,
  type RateState,
} from '../../../../common/services/rate-change-guard.service.js';
import { ClientProductRatesRepository } from './client-product-rates.repository.js';
import { CreateClientProductRateDto } from './dto/create-client-product-rate.dto.js';
import { UpdateClientProductRateDto } from './dto/update-client-product-rate.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { recordChange } from '../../../../common/audit/change-audit.js';
import {
  normalizeEffectiveDate,
  normalizeEffectiveEndDate,
} from '../../../../common/utils/rate-date.util.js';

@Injectable()
export class ClientProductRatesService {
  constructor(
    private readonly clientProductRatesRepository: ClientProductRatesRepository,
    private readonly clientsRepository: ClientsRepository,
    private readonly productLinksRepository: ProductLinksRepository,
    private readonly rateChangeGuard: RateChangeGuardService,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.clientProductRatesRepository.findAll();
  }

  findActive() {
    return this.clientProductRatesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const clientProductRate = await this.clientProductRatesRepository.findById(
      id,
      db,
    );

    if (!clientProductRate) {
      throw new NotFoundException('Client product rate not found');
    }

    return clientProductRate;
  }

  async create(dto: CreateClientProductRateDto, actorId: number) {
    if ((dto.effective_from as unknown) === null) {
      throw new BadRequestException('Effective from date cannot be null');
    }

    const client = await this.clientsRepository.findById(dto.client_id);

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    const productLink = await this.productLinksRepository.findById(
      dto.product_link_id,
    );

    if (!productLink) {
      throw new NotFoundException('Product link not found');
    }

    const effectiveFrom = dto.effective_from
      ? normalizeEffectiveDate(dto.effective_from)
      : new Date();
    const effectiveTo = dto.effective_to
      ? normalizeEffectiveEndDate(dto.effective_to)
      : null;

    this.assertDateRange(effectiveFrom, effectiveTo);

    // OD-10.12: the guard, the duplicate check and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      // OD-10.8: never alter the pricing of a completed paper.
      await this.rateChangeGuard.assertChangeAllowed(
        null,
        {
          effective_from: effectiveFrom,
          effective_to: effectiveTo,
          is_active: dto.is_active ?? true,
          value: String(dto.selling_rate),
        },
        0,
        tx,
      );

      if (dto.effective_from) {
        const existingRate =
          await this.clientProductRatesRepository.findDuplicate(
            dto.client_id,
            dto.product_link_id,
            effectiveFrom,
            tx,
          );
        if (existingRate) {
          if (!existingRate.is_active) {
            // F-11: re-adding the same inactive configuration reactivates it.
            const reactivated = await this.clientProductRatesRepository.update(
              existingRate.id,
              {
                selling_rate: dto.selling_rate,
                effective_to: effectiveTo ? effectiveTo.toISOString() : null,
                is_active: true,
              },
              tx,
            );
            await recordChange(tx, {
              entity: 'master_client_rate_product',
              entityId: reactivated.id,
              action: 'UPDATE',
              userId: actorId,
              details: { before: existingRate, after: reactivated },
            });
            return reactivated;
          }
          throw new ConflictException('Client product rate already exists');
        }
      }

      const created = await this.clientProductRatesRepository.create(
        {
          ...dto,
          ...(dto.effective_from !== undefined && {
            effective_from: effectiveFrom.toISOString(),
          }),
          ...(dto.effective_to !== undefined && {
            effective_to: effectiveTo ? effectiveTo.toISOString() : null,
          }),
        },
        tx,
      );
      await recordChange(tx, {
        entity: 'master_client_rate_product',
        entityId: created.id,
        action: 'CREATE',
        userId: actorId,
        details: { after: created },
      });
      return created;
    });
  }

  async update(id: number, dto: UpdateClientProductRateDto, actorId: number) {
    if ((dto.effective_from as unknown) === null) {
      throw new BadRequestException('Effective from date cannot be null');
    }

    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      const effectiveFrom = dto.effective_from
        ? normalizeEffectiveDate(dto.effective_from, existing.effective_from)
        : existing.effective_from;

      const effectiveTo =
        dto.effective_to !== undefined
          ? dto.effective_to
            ? normalizeEffectiveEndDate(dto.effective_to)
            : null
          : existing.effective_to;

      this.assertDateRange(effectiveFrom, effectiveTo);

      const duplicate = await this.clientProductRatesRepository.findDuplicate(
        existing.client_id,
        existing.product_link_id,
        effectiveFrom,
        tx,
      );

      if (duplicate && duplicate.id !== id) {
        throw new ConflictException('Client product rate already exists');
      }

      // OD-10.8: never alter the pricing of a completed paper.
      await this.rateChangeGuard.assertChangeAllowed(
        this.stateOf(existing),
        {
          effective_from: effectiveFrom,
          effective_to: effectiveTo,
          is_active: dto.is_active ?? existing.is_active,
          value: String(Number(dto.selling_rate ?? existing.selling_rate)),
        },
        0,
        tx,
      );

      const updated = await this.clientProductRatesRepository.update(
        id,
        {
          ...dto,
          ...(dto.effective_from !== undefined && {
            effective_from: effectiveFrom.toISOString(),
          }),
          ...(dto.effective_to !== undefined && {
            effective_to: effectiveTo ? effectiveTo.toISOString() : null,
          }),
        },
        tx,
      );
      await recordChange(tx, {
        entity: 'master_client_rate_product',
        entityId: id,
        action: 'UPDATE',
        userId: actorId,
        details: { before: existing, after: updated },
      });
      return updated;
    });
  }

  async delete(id: number, actorId: number) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      await this.rateChangeGuard.assertChangeAllowed(
        this.stateOf(existing),
        null,
        0,
        tx,
      );

      const deleted = await this.clientProductRatesRepository.delete(id, tx);
      await recordChange(tx, {
        entity: 'master_client_rate_product',
        entityId: id,
        action: 'DELETE',
        userId: actorId,
        details: { before: existing },
      });
      return deleted;
    });
  }

  private stateOf(row: {
    effective_from: Date;
    effective_to: Date | null;
    is_active: boolean;
    selling_rate: unknown;
  }): RateState {
    return {
      effective_from: row.effective_from,
      effective_to: row.effective_to,
      is_active: row.is_active,
      value: String(Number(row.selling_rate)),
    };
  }

  private assertDateRange(from: Date, to: Date | null) {
    if (to !== null && to.getTime() < from.getTime()) {
      throw new BadRequestException(
        'Effective to date cannot be before effective from date',
      );
    }
  }
}
