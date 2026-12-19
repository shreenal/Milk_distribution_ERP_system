import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BrandsRepository } from '../brands/brands.repository.js';
import { PackagingTypesRepository } from '../packaging-types/packaging-types.repository.js';
import { ProductGroupRepository } from '../product-groups/product-group.repository.js';
import { ProductTypesRepository } from '../product-types/product-types.repository.js';
import { TrayTypesRepository } from '../tray-types/tray-types.repository.js';

import { CreateTrayRuleDto } from './dto/create-tray-rule.dto.js';
import { UpdateTrayRuleDto } from './dto/update-tray-rule.dto.js';
import { TrayRulesRepository } from './tray-rules.repository.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
@Injectable()
export class TrayRulesService {
  constructor(
    private readonly trayRulesRepository: TrayRulesRepository,
    private readonly productGroupRepository: ProductGroupRepository,
    private readonly brandsRepository: BrandsRepository,
    private readonly productTypesRepository: ProductTypesRepository,
    private readonly packagingTypesRepository: PackagingTypesRepository,
    private readonly trayTypesRepository: TrayTypesRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.trayRulesRepository.findAll();
  }

  findActive() {
    return this.trayRulesRepository.findActive();
  }

  async findById(id: number) {
    const trayRule = await this.trayRulesRepository.findById(id);

    if (!trayRule) {
      throw new NotFoundException('Tray rule not found.');
    }

    return trayRule;
  }

  async create(dto: CreateTrayRuleDto) {
    // OD-10.11 / OD-10.12: the tray-type status check and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      await this.validateReferences(dto, tx);
      if (dto.is_active !== false)
        await this.assertTrayTypeActive(dto.tray_type_id, tx);

      const duplicate = await this.trayRulesRepository.findDuplicate(
        dto.product_group_id ?? null,
        dto.brand_id ?? null,
        dto.product_type_id ?? null,
        dto.packaging_type_id ?? null,
        dto.tray_type_id,
        tx,
      );

      if (duplicate) {
        if (!duplicate.is_active) {
          // F-11: re-adding the same inactive rule reactivates it.
          return this.withWarnings(
            await this.trayRulesRepository.update(
              duplicate.id,
              { ...dto, is_active: true },
              tx,
            ),
          );
        }
        throw new ConflictException('Tray rule already exists.');
      }

      return this.withWarnings(await this.trayRulesRepository.create(dto, tx));
    });
  }

  async update(id: number, dto: UpdateTrayRuleDto) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.trayRulesRepository.findById(id, tx);
      if (!existing) throw new NotFoundException('Tray rule not found.');

      const data = {
        product_group_id:
          dto.product_group_id !== undefined
            ? dto.product_group_id
            : existing.product_group_id,
        brand_id: dto.brand_id !== undefined ? dto.brand_id : existing.brand_id,
        product_type_id:
          dto.product_type_id !== undefined
            ? dto.product_type_id
            : existing.product_type_id,
        packaging_type_id:
          dto.packaging_type_id !== undefined
            ? dto.packaging_type_id
            : existing.packaging_type_id,
        tray_type_id: dto.tray_type_id ?? existing.tray_type_id,
      };

      await this.validateReferences(data, tx);

      const willBeActive = dto.is_active ?? existing.is_active;
      const reactivated = dto.is_active === true && !existing.is_active;
      const repointed =
        dto.tray_type_id !== undefined &&
        dto.tray_type_id !== existing.tray_type_id;

      if (willBeActive && (reactivated || repointed)) {
        await this.assertTrayTypeActive(data.tray_type_id, tx);
      }

      const duplicate = await this.trayRulesRepository.findDuplicate(
        data.product_group_id,
        data.brand_id,
        data.product_type_id,
        data.packaging_type_id,
        data.tray_type_id,
        tx,
      );

      if (duplicate && duplicate.id !== id) {
        throw new ConflictException('Tray rule already exists.');
      }

      return this.withWarnings(
        await this.trayRulesRepository.update(id, dto, tx),
      );
    });
  }

  async delete(id: number) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.trayRulesRepository.findById(id, tx);
      if (!existing) throw new NotFoundException('Tray rule not found.');

      // F-11: a rule that already matched order lines cannot be deleted;
      // deactivate it instead so the history stays explainable.
      const used = await this.trayRulesRepository.countMatchingOrderItems(
        existing,
        tx,
      );
      if (used > 0) {
        throw new ConflictException(
          'This tray rule matches order lines that exist, so it cannot be deleted. Deactivate it instead.',
        );
      }

      return this.trayRulesRepository.delete(id, tx);
    });
  }

  // F-11: a rule with any null scope field is a wildcard rule; surface that
  // as a warning to the caller without blocking the save.
  private withWarnings<T extends Record<string, unknown>>(
    rule: T,
  ): T & {
    warnings?: string[];
  } {
    const wildcard =
      rule.product_group_id == null ||
      rule.product_type_id == null ||
      rule.packaging_type_id == null;
    if (!wildcard) return rule;
    const scopes: string[] = [];
    if (rule.product_group_id == null) scopes.push('all product groups');
    if (rule.product_type_id == null) scopes.push('all product types');
    if (rule.packaging_type_id == null) scopes.push('all packaging types');
    return {
      ...rule,
      warnings: [
        `This tray rule is a wildcard rule and applies to ${scopes.join(', ')}.`,
      ],
    };
  }

  private async validateReferences(
    data: {
      product_group_id?: number | null;
      brand_id?: number | null;
      product_type_id?: number | null;
      packaging_type_id?: number | null;
      tray_type_id: number;
    },
    db?: PrismaOrTransaction,
  ) {
    if (data.product_group_id != null) {
      const productGroup = await this.productGroupRepository.findById(
        data.product_group_id,
        db,
      );
      if (!productGroup)
        throw new NotFoundException('Product group not found.');
    }

    if (data.brand_id != null) {
      const brand = await this.brandsRepository.findById(data.brand_id, db);
      if (!brand) throw new NotFoundException('Brand not found.');
    }

    let productType: { brand_id: number } | null = null;
    if (data.product_type_id != null) {
      productType = await this.productTypesRepository.findById(
        data.product_type_id,
        db,
      );
      if (!productType) throw new NotFoundException('Product type not found.');
    }

    if (data.packaging_type_id != null) {
      const packagingType = await this.packagingTypesRepository.findById(
        data.packaging_type_id,
        db,
      );
      if (!packagingType)
        throw new NotFoundException('Packaging type not found.');
    }

    const trayType = await this.trayTypesRepository.findById(
      data.tray_type_id,
      db,
    );
    if (!trayType) throw new NotFoundException('Tray type not found.');

    if (
      data.brand_id != null &&
      productType &&
      productType.brand_id !== data.brand_id
    ) {
      throw new BadRequestException(
        'Product type does not belong to the selected brand.',
      );
    }

    const effectiveBrandId = data.brand_id ?? productType?.brand_id ?? null;
    if (effectiveBrandId === null) {
      throw new BadRequestException(
        'A brand (or a brand-specific product type) is required, because tray types are brand-specific.',
      );
    }
    if (trayType.brand_id !== effectiveBrandId) {
      throw new BadRequestException(
        "Tray type does not belong to the rule's brand.",
      );
    }
  }

  private async assertTrayTypeActive(
    trayTypeId: number,
    db: PrismaOrTransaction,
  ) {
    const trayType = await this.trayTypesRepository.findById(trayTypeId, db);
    if (trayType && !trayType.is_active) {
      throw new BadRequestException(
        'Tray type is inactive. Activate it or choose another tray type.',
      );
    }
  }
}
