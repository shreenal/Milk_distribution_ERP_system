import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  PRODUCT_CODE_LENGTH,
  PRODUCT_CODE_PREFIX,
  ProductConfigurationStatus,
} from './products.constants.js';

import { ProductsRepository } from './products.repository.js';
import { BrandsRepository } from '../brands/brands.repository.js';
import { ProductGroupRepository } from '../product-groups/product-group.repository.js';
import { ProductTypesRepository } from '../product-types/product-types.repository.js';
import { PackagingTypesRepository } from '../packaging-types/packaging-types.repository.js';
import type { ProductConfigurationStatusDetail } from '../../../../types/product.types.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductOrderUnitsRepository } from '../product-order-unit/product-order-units.repository.js';
import { isEffectiveOn } from '../../../../common/utils/effective-range.util.js';
import {
  addDaysUtc,
  istCalendarDate,
} from '../../../transactions/paper/paper-date.util.js';
import { DATE_CONFIG } from '../../../transactions/paper/paper.constants.js';
import { ProductConfigurationQueryDto } from './dto/product-configuration-query.dto.js';
import { SupplyCategory } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { recordChange } from '../../../../common/audit/change-audit.js';

const LOCKED_PRODUCT_MESSAGE =
  'Group, type, packaging, size, unit and order unit cannot change once the product is used in orders, allocations or purchases. Create a new product and deactivate this one instead.';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly productsRepository: ProductsRepository,
    private readonly brandsRepository: BrandsRepository,
    private readonly productGroupRepository: ProductGroupRepository,
    private readonly productTypesRepository: ProductTypesRepository,
    private readonly packagingTypesRepository: PackagingTypesRepository,
    private readonly productOrderUnitsRepository: ProductOrderUnitsRepository,
  ) {}

  // G4: server-side paging and search. Defaults to page 1, 50 rows.
  async findAll(
    query: { page?: number; pageSize?: number; search?: string } = {},
  ) {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    return this.productsRepository.findAllPaged({
      page,
      pageSize,
      search: query.search,
    });
  }

  async findActive() {
    return this.productsRepository.findActive();
  }

  async findById(id: number) {
    const product = await this.productsRepository.findById(id);

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found.`);
    }

    return product;
  }

  async create(dto: CreateProductDto) {
    const brand = await this.brandsRepository.findById(dto.brand_id);

    if (!brand) {
      throw new NotFoundException(`Brand with ID ${dto.brand_id} not found.`);
    }

    const productGroup = await this.productGroupRepository.findById(
      dto.product_group_id,
    );

    if (!productGroup) {
      throw new NotFoundException(
        `Product Group with ID ${dto.product_group_id} not found.`,
      );
    }

    if (dto.product_type_id) {
      const productType = await this.productTypesRepository.findById(
        dto.product_type_id,
      );

      if (!productType) {
        throw new NotFoundException(
          `Product Type with ID ${dto.product_type_id} not found.`,
        );
      }

      if (productType.brand_id !== dto.brand_id) {
        throw new BadRequestException(
          'Product type does not belong to the selected brand.',
        );
      }
    }

    if (dto.packaging_type_id) {
      const packagingType = await this.packagingTypesRepository.findById(
        dto.packaging_type_id,
      );

      if (!packagingType) {
        throw new NotFoundException(
          `Packaging Type with ID ${dto.packaging_type_id} not found.`,
        );
      }
    }

    if (
      productGroup.category === SupplyCategory.MILK &&
      dto.packaging_type_id
    ) {
      throw new BadRequestException(
        'A MILK product cannot have a packaging type (OD-3.7).',
      );
    }

    const productOrderUnit = await this.productOrderUnitsRepository.findById(
      dto.product_order_unit_id,
    );

    if (!productOrderUnit) {
      throw new NotFoundException(
        `Product Order Unit with ID ${dto.product_order_unit_id} not found.`,
      );
    }

    const duplicate = await this.productsRepository.findDuplicate(
      dto.brand_id,
      dto.product_group_id,
      dto.product_type_id ?? null,
      dto.packaging_type_id ?? null,
      dto.packaging_size,
      dto.packaging_unit,
    );

    if (duplicate) {
      throw new ConflictException(
        'A product with the same configuration already exists.',
      );
    }

    const duplicateName = await this.productsRepository.findDuplicateName(
      dto.brand_id,
      dto.name,
    );

    if (duplicateName) {
      throw new ConflictException(
        'A product with this name already exists for the selected brand.',
      );
    }

    return this.productsRepository.createWithCode(dto, (id) =>
      this.generateProductCode(id),
    );
  }

  async update(
    id: number,
    dto: UpdateProductDto,
    actorId: number | null = null,
  ) {
    const existingProduct = await this.findById(id);

    if (
      dto.brand_id !== undefined &&
      dto.brand_id !== existingProduct.brand_id
    ) {
      throw new BadRequestException(
        "A product's brand cannot be changed after creation.",
      );
    }

    // OD-10.6: once a product appears in any order, allocation, purchase or
    // transfer, what it IS (group, type, packaging, size, order unit) can no
    // longer change. The check runs inside the transaction below through
    // isLockedChange and countUsage.

    const brandId = dto.brand_id ?? existingProduct.brand_id;

    const productGroupId =
      dto.product_group_id ?? existingProduct.product_group_id;

    const productTypeId =
      dto.product_type_id !== undefined
        ? dto.product_type_id
        : existingProduct.product_type_id;

    const packagingTypeId =
      dto.packaging_type_id !== undefined
        ? dto.packaging_type_id
        : existingProduct.packaging_type_id;

    const packagingSize = dto.packaging_size ?? existingProduct.packaging_size;

    const packagingUnit = dto.packaging_unit ?? existingProduct.packaging_unit;

    const productOrderUnitId =
      dto.product_order_unit_id ?? existingProduct.product_order_unit_id;

    const brand = await this.brandsRepository.findById(brandId);

    if (!brand) {
      throw new NotFoundException(`Brand with ID ${brandId} not found.`);
    }

    const productGroup =
      await this.productGroupRepository.findById(productGroupId);

    if (!productGroup) {
      throw new NotFoundException(
        `Product Group with ID ${productGroupId} not found.`,
      );
    }

    if (
      (dto.product_group_id !== undefined ||
        dto.packaging_type_id !== undefined) &&
      productGroup.category === SupplyCategory.MILK &&
      packagingTypeId
    ) {
      throw new BadRequestException(
        'A MILK product cannot have a packaging type (OD-3.7).',
      );
    }

    if (productTypeId) {
      const productType =
        await this.productTypesRepository.findById(productTypeId);

      if (!productType) {
        throw new NotFoundException(
          `Product Type with ID ${productTypeId} not found.`,
        );
      }

      if (productType.brand_id !== brandId) {
        throw new BadRequestException(
          "Product type does not belong to the product's brand.",
        );
      }
    }

    if (packagingTypeId) {
      const packagingType =
        await this.packagingTypesRepository.findById(packagingTypeId);

      if (!packagingType) {
        throw new NotFoundException(
          `Packaging Type with ID ${packagingTypeId} not found.`,
        );
      }
    }

    if (!productOrderUnitId) {
      throw new NotFoundException(
        `Product Order Unit configuration is required for product ${id}.`,
      );
    }

    const productOrderUnit =
      await this.productOrderUnitsRepository.findById(productOrderUnitId);

    if (!productOrderUnit) {
      throw new NotFoundException(
        `Product Order Unit with ID ${productOrderUnitId} not found.`,
      );
    }

    const duplicate = await this.productsRepository.findDuplicate(
      brandId,
      productGroupId,
      productTypeId ?? null,
      packagingTypeId ?? null,
      packagingSize,
      packagingUnit,
    );

    if (duplicate && duplicate.id !== id) {
      throw new ConflictException(
        'A product with the same configuration already exists.',
      );
    }

    // The name is not structural, so a used product can be renamed. The label
    // already frozen on old lines does not change (OD-10.4).
    const duplicateName = await this.productsRepository.findDuplicateName(
      brandId,
      dto.name ?? existingProduct.name,
      id,
    );

    if (duplicateName) {
      throw new ConflictException(
        'A product with this name already exists for the selected brand.',
      );
    }

    return runSerializableTransaction(this.prisma, async (tx) => {
      // The decision is made on the row as it is NOW, not on the copy read
      // before the transaction. A stale form that sends yesterday's order unit
      // would otherwise look like "no change".
      const current = await this.productsRepository.findById(id, tx);
      if (!current) {
        throw new NotFoundException(`Product with ID ${id} not found.`);
      }
      if (
        this.isLockedChange(dto, current) &&
        (await this.productsRepository.countUsage(id, tx)) > 0
      ) {
        throw new ConflictException(LOCKED_PRODUCT_MESSAGE);
      }
      const updated = await this.productsRepository.update(id, dto, tx);

      // D2: audit GST and order unit changes.
      const changes: Record<string, unknown> = {};
      if (
        dto.gst_percentage !== undefined &&
        !current.gst_percentage.equals(dto.gst_percentage)
      ) {
        changes.gstPercentage = {
          from: Number(current.gst_percentage),
          to: Number(dto.gst_percentage),
        };
      }
      if (
        dto.product_order_unit_id !== undefined &&
        dto.product_order_unit_id !== current.product_order_unit_id
      ) {
        changes.productOrderUnitId = {
          from: current.product_order_unit_id,
          to: dto.product_order_unit_id,
        };
      }
      if (Object.keys(changes).length > 0) {
        await recordChange(tx, {
          entity: 'master_product',
          entityId: id,
          action: 'PRODUCT_TERMS_CHANGED',
          userId: actorId,
          details: changes,
        });
      }
      return updated;
    });
  }

  // OD-10.6: what a used product IS (group, type, packaging, size, unit) cannot change.
  private isLockedChange(
    dto: UpdateProductDto,
    p: NonNullable<Awaited<ReturnType<ProductsRepository['findById']>>>,
  ): boolean {
    const structuralChange =
      (dto.product_group_id !== undefined &&
        dto.product_group_id !== p.product_group_id) ||
      (dto.product_type_id !== undefined &&
        dto.product_type_id !== p.product_type_id) ||
      (dto.packaging_type_id !== undefined &&
        dto.packaging_type_id !== p.packaging_type_id) ||
      (dto.packaging_size !== undefined &&
        !p.packaging_size.equals(dto.packaging_size)) ||
      (dto.packaging_unit !== undefined &&
        dto.packaging_unit !== p.packaging_unit);
    const unitChange =
      dto.product_order_unit_id !== undefined &&
      dto.product_order_unit_id !== p.product_order_unit_id;
    return structuralChange || unitChange;
  }

  async delete(id: number) {
    await this.findById(id);

    return this.productsRepository.delete(id);
  }

  async findConfigurationById(
    id: number,
    query: ProductConfigurationQueryDto = {},
  ) {
    const configuration =
      await this.productsRepository.findConfigurationById(id);

    if (!configuration) {
      throw new NotFoundException(`Product with ID ${id} not found.`);
    }

    // OD-10.14: the rate rule of Orders (IST calendar day). With no `asOf`,
    // the day an order placed today is priced on: the ordering paper's sale date.
    const asOf = query.asOf
      ? istCalendarDate(new Date(query.asOf))
      : addDaysUtc(
          istCalendarDate(new Date()),
          DATE_CONFIG.GENERATION_SALE_DATE_OFFSET_DAYS,
        );

    const activeProductLinks = configuration.product_links.filter(
      (link) => link.is_active,
    );

    const missingDistributorRates = activeProductLinks.filter(
      (link) =>
        !link.distributor_rates.some(
          (rate) => rate.is_active && isEffectiveOn(rate, asOf),
        ),
    ).length;

    const distributorConfigured = activeProductLinks.length > 0;

    const distributorRatesConfigured =
      distributorConfigured && missingDistributorRates === 0;

    const hasCurrentClientRate = (link: (typeof activeProductLinks)[number]) =>
      link.client_rates.some(
        (rate) =>
          rate.is_active &&
          rate.master_client.is_active &&
          (query.clientId === undefined || rate.client_id === query.clientId) &&
          isEffectiveOn(rate, asOf),
      );

    const clientRatesConfigured = activeProductLinks.some(hasCurrentClientRate);
    const missingClientRates = activeProductLinks.filter(
      (link) => !hasCurrentClientRate(link),
    ).length;

    const orderUnitConfigured = configuration.product_order_unit !== null;
    const issues: string[] = [];

    let status: ProductConfigurationStatus;

    if (!orderUnitConfigured) {
      status = ProductConfigurationStatus.UNCONFIGURED;

      issues.push('Product Order Unit configuration must be selected.');
    } else if (!distributorConfigured) {
      status = ProductConfigurationStatus.UNCONFIGURED;

      issues.push('No active distributor is configured for this product.');
    } else if (!distributorRatesConfigured) {
      status = ProductConfigurationStatus.PARTIAL;

      issues.push(
        `${missingDistributorRates} active distributor link(s) have no distributor rate effective on ${asOf.toISOString().slice(0, 10)}.`,
      );
    } else {
      status = ProductConfigurationStatus.READY;
    }

    if (!clientRatesConfigured) {
      issues.push(
        `No client product rate is effective on ${asOf.toISOString().slice(0, 10)}` +
          (query.clientId !== undefined
            ? ` for client ${query.clientId}.`
            : '.'),
      );
    }

    const configurationStatus: ProductConfigurationStatusDetail = {
      status,
      distributorConfigured,
      distributorRatesConfigured,
      clientRatesConfigured,
      activeDistributorCount: activeProductLinks.length,
      missingDistributorRates,
      missingClientRates,
      issues,
    };

    return {
      ...configuration,
      configurationStatus,
      evaluatedAsOf: asOf.toISOString(),
    };
  }

  private generateProductCode(id: number): string {
    return `${PRODUCT_CODE_PREFIX}${id
      .toString()
      .padStart(PRODUCT_CODE_LENGTH, '0')}`;
  }
}
