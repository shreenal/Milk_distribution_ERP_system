import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BrandsRepository } from '../../products/brands/brands.repository.js';
import { DistributorRepository } from '../distributors/distributor.repository.js';
import { ProductGroupRepository } from '../../products/product-groups/product-group.repository.js';

import { CreateProcurementRuleDto } from './dto/create-procurement-rules.dto.js';
import { UpdateProcurementRuleDto } from './dto/update-procurement-rules.dto.js';
import { ProcurementRulesRepository } from './procurement-rules.repository.js';
import { SupplyCategory } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class ProcurementRulesService {
  constructor(
    private readonly procurementRulesRepository: ProcurementRulesRepository,
    private readonly distributorRepository: DistributorRepository,
    private readonly brandsRepository: BrandsRepository,
    private readonly productGroupRepository: ProductGroupRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.procurementRulesRepository.findAll();
  }

  findActive() {
    return this.procurementRulesRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const procurementRule = await this.procurementRulesRepository.findById(
      id,
      db,
    );

    if (!procurementRule) {
      throw new NotFoundException('Procurement rule not found.');
    }

    return procurementRule;
  }

  async create(dto: CreateProcurementRuleDto) {
    await this.validateReferences(dto);

    const duplicate = await this.procurementRulesRepository.findDuplicate(
      dto.distributor_id,
      dto.category,
      dto.brand_id,
      dto.product_group_id,
    );

    if (duplicate) {
      if (!duplicate.is_active) {
        // F-11: re-adding the same inactive rule reactivates it.
        return this.procurementRulesRepository.update(duplicate.id, {
          is_active: true,
        });
      }
      throw new ConflictException('Procurement rule already exists.');
    }

    return this.procurementRulesRepository.create(dto);
  }

  async update(id: number, dto: UpdateProcurementRuleDto) {
    // OD-10.12: read, guard and write in one transaction (inner lines keep old indentation).
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      const data = {
        distributor_id: dto.distributor_id ?? existing.distributor_id,
        category: dto.category ?? existing.category,
        brand_id: dto.brand_id ?? existing.brand_id,
        product_group_id: dto.product_group_id ?? existing.product_group_id,
      };

      await this.validateReferences(data, tx);

      const duplicate = await this.procurementRulesRepository.findDuplicate(
        data.distributor_id,
        data.category,
        data.brand_id,
        data.product_group_id,
        tx,
      );

      if (duplicate && duplicate.id !== id) {
        throw new ConflictException('Procurement rule already exists.');
      }

      // OD-8.10: a rule that stops counting must not strand a client's supplier.
      const wasCounting = existing.is_active;
      const stillCounting =
        (dto.is_active ?? existing.is_active) &&
        data.distributor_id === existing.distributor_id &&
        data.category === existing.category;
      if (wasCounting && !stillCounting) {
        await this.assertNoClientLosesSupplier(
          existing.distributor_id,
          existing.category,
          id,
          tx,
        );
      }

      return this.procurementRulesRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);
      if (existing.is_active) {
        await this.assertNoClientLosesSupplier(
          existing.distributor_id,
          existing.category,
          id,
          tx,
        );
      }
      return this.procurementRulesRepository.delete(id, tx);
    });
  }

  private async validateReferences(
    data: {
      distributor_id: number;
      brand_id: number;
      product_group_id: number;
      category: SupplyCategory;
    },
    db?: PrismaOrTransaction,
  ) {
    const distributor = await this.distributorRepository.findById(
      data.distributor_id,
      db,
    );

    if (!distributor) {
      throw new NotFoundException('Distributor not found.');
    }

    const brand = await this.brandsRepository.findById(data.brand_id, db);

    if (!brand) {
      throw new NotFoundException('Brand not found.');
    }

    const productGroup = await this.productGroupRepository.findById(
      data.product_group_id,
      db,
    );
    if (!productGroup) throw new NotFoundException('Product group not found.');

    if (productGroup.category !== data.category) {
      throw new BadRequestException(
        `Rule category ${data.category} does not match product group category ${productGroup.category}.`,
      );
    }
  }

  private async assertNoClientLosesSupplier(
    distributorId: number,
    category: SupplyCategory,
    ruleId: number,
    db: PrismaOrTransaction,
  ) {
    const affected =
      await this.procurementRulesRepository.findClientCategoriesLosingSupplier(
        distributorId,
        category,
        ruleId,
        db,
      );
    if (affected.length === 0) return;

    const shown = affected
      .slice(0, 10)
      .map((a) => a.master_client.name)
      .join(', ');
    const more =
      affected.length > 10 ? ` and ${affected.length - 10} more` : '';
    throw new ConflictException(
      `${affected.length} client(s) use this distributor as their ${category} supplier and it would have no active procurement rule left for ${category}: ${shown}${more}. Change those clients' supplier first, or keep another active rule.`,
    );
  }
}
