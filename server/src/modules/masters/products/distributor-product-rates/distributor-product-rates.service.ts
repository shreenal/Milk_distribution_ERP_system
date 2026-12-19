import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ProductLinksRepository } from '../product-links/product-links.repository.js';

import { CreateDistributorProductRatesDto } from './dto/create-distributor-product-rates.dto.js';
import { UpdateDistributorProductRatesDto } from './dto/update-distributor-product-rates.dto.js';
import {
  RateChangeGuardService,
  type RateState,
} from '../../../../common/services/rate-change-guard.service.js';
import { DistributorProductRatesRepository } from './distributor-product-rates.repository.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { recordChange } from '../../../../common/audit/change-audit.js';
import {
  normalizeEffectiveDate,
  normalizeEffectiveEndDate,
} from '../../../../common/utils/rate-date.util.js';

@Injectable()
export class DistributorProductRatesService {
  constructor(
    private readonly distributorProductRatesRepository: DistributorProductRatesRepository,
    private readonly productLinksRepository: ProductLinksRepository,
    private readonly rateChangeGuard: RateChangeGuardService,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.distributorProductRatesRepository.findAll();
  }

  findActive() {
    return this.distributorProductRatesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const distributorProductRate =
      await this.distributorProductRatesRepository.findById(id, db);

    if (!distributorProductRate) {
      throw new NotFoundException('Distributor product rate not found');
    }

    return distributorProductRate;
  }

  async create(dto: CreateDistributorProductRatesDto, actorId: number) {
    if ((dto.effective_from as unknown) === null) {
      throw new BadRequestException('Effective from date cannot be null');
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
          value: `${dto.purchase_rate}|${dto.selling_rate}`,
        },
        1, // PD-80: PREVIOUS_DAY brands read the rate a day early
        tx,
      );

      if (dto.effective_from) {
        const existingRate =
          await this.distributorProductRatesRepository.findDuplicate(
            dto.product_link_id,
            effectiveFrom,
            tx,
          );
        if (existingRate) {
          if (!existingRate.is_active) {
            // F-11: re-adding the same inactive configuration reactivates it
            // instead of creating a duplicate.
            const reactivated =
              await this.distributorProductRatesRepository.update(
                existingRate.id,
                {
                  purchase_rate: dto.purchase_rate,
                  selling_rate: dto.selling_rate,
                  effective_to: effectiveTo ? effectiveTo.toISOString() : null,
                  is_active: true,
                },
                tx,
              );
            await recordChange(tx, {
              entity: 'distributor_product_rate',
              entityId: reactivated.id,
              action: 'UPDATE',
              userId: actorId,
              details: { before: existingRate, after: reactivated },
            });
            return reactivated;
          }
          throw new ConflictException(
            'Distributor product rate already exists',
          );
        }
      }

      const created = await this.distributorProductRatesRepository.create(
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
        entity: 'distributor_product_rate',
        entityId: created.id,
        action: 'CREATE',
        userId: actorId,
        details: { after: created },
      });
      return created;
    });
  }

  async update(
    id: number,
    dto: UpdateDistributorProductRatesDto,
    actorId: number,
  ) {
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

      const duplicate =
        await this.distributorProductRatesRepository.findDuplicate(
          existing.product_link_id,
          effectiveFrom,
          tx,
        );

      if (duplicate && duplicate.id !== id) {
        throw new ConflictException('Distributor product rate already exists');
      }

      // OD-10.8: never alter the pricing of a completed paper.
      await this.rateChangeGuard.assertChangeAllowed(
        this.stateOf(existing),
        {
          effective_from: effectiveFrom,
          effective_to: effectiveTo,
          is_active: dto.is_active ?? existing.is_active,
          value: `${Number(dto.purchase_rate ?? existing.purchase_rate)}|${Number(dto.selling_rate ?? existing.selling_rate)}`,
        },
        1, // PD-80: PREVIOUS_DAY brands read the rate a day early
        tx,
      );

      const updated = await this.distributorProductRatesRepository.update(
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
        entity: 'distributor_product_rate',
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
        1,
        tx,
      );

      const deleted = await this.distributorProductRatesRepository.delete(
        id,
        tx,
      );
      await recordChange(tx, {
        entity: 'distributor_product_rate',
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
    purchase_rate: unknown;
    selling_rate: unknown;
  }): RateState {
    return {
      effective_from: row.effective_from,
      effective_to: row.effective_to,
      is_active: row.is_active,
      value: `${Number(row.purchase_rate)}|${Number(row.selling_rate)}`,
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
