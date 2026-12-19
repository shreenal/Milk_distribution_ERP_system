import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BrandsRepository } from './brands.repository.js';

import { CreateBrandDto } from './dto/create-brand.dto.js';
import { UpdateBrandDto } from './dto/update-brand.dto.js';
import { DairiesRepository } from '../dairies/dairies.repository.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { recordChange } from '../../../../common/audit/change-audit.js';

@Injectable()
export class BrandsService {
  constructor(
    private readonly brandsRepository: BrandsRepository,
    private readonly dairiesRepository: DairiesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.brandsRepository.findAll();
  }

  async findActive() {
    return this.brandsRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const brand = await this.brandsRepository.findById(id, db);

    if (!brand) {
      throw new NotFoundException(`Brand with ID ${id} not found.`);
    }

    return brand;
  }

  async create(dto: CreateBrandDto) {
    const existingBrand = await this.brandsRepository.findByName(dto.name);

    if (existingBrand) {
      throw new ConflictException(`Brand '${dto.name}' already exists.`);
    }

    const dairy = await this.dairiesRepository.findById(dto.dairy_id);

    if (!dairy) {
      throw new NotFoundException(`Dairy with ID ${dto.dairy_id} not found.`);
    }

    return this.brandsRepository.create(dto);
  }

  async update(id: number, dto: UpdateBrandDto, actorId: number | null = null) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      if (dto.name && dto.name !== existing.name) {
        const existingBrand = await this.brandsRepository.findByName(
          dto.name,
          tx,
        );

        if (existingBrand && existingBrand.id !== id) {
          throw new ConflictException(`Brand '${dto.name}' already exists.`);
        }
        // OD-10.15 extended: the name is shown on old grids, labels and tray ledgers.
        if ((await this.brandsRepository.countTransactionUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Brand name cannot change once its products or tray types appear in orders, allocations, purchases, transfers or tray ledgers. Create a new brand and deactivate this one instead.',
          );
        }
      }

      // M4: the policy decides which day a purchase rate is read on.
      if (
        dto.gatepass_date_policy !== undefined &&
        dto.gatepass_date_policy !== existing.gatepass_date_policy &&
        (await this.brandsRepository.countCompletedPurchaseEntries(id, tx)) > 0
      ) {
        throw new ConflictException(
          'Gatepass date policy cannot change while MORNING_SUBMITTED or FINALIZED papers hold purchases of this brand. Reopen or revert those papers first.',
        );
      }

      if (dto.dairy_id) {
        const dairy = await this.dairiesRepository.findById(dto.dairy_id, tx);

        if (!dairy) {
          throw new NotFoundException(
            `Dairy with ID ${dto.dairy_id} not found.`,
          );
        }
      }

      const updated = await this.brandsRepository.update(id, dto, tx);
      // D2: audit gatepass policy changes.
      if (
        dto.gatepass_date_policy !== undefined &&
        dto.gatepass_date_policy !== existing.gatepass_date_policy
      ) {
        await recordChange(tx, {
          entity: 'master_brand',
          entityId: id,
          action: 'BRAND_GATEPASS_POLICY_CHANGED',
          userId: actorId,
          details: {
            gatepassDatePolicy: {
              from: existing.gatepass_date_policy,
              to: dto.gatepass_date_policy,
            },
          },
        });
      }
      return updated;
    });
  }

  async delete(id: number) {
    await this.findById(id);

    return this.brandsRepository.delete(id);
  }
}
