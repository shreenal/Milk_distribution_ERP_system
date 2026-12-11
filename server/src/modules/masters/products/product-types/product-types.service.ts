import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BrandsRepository } from '../brands/brands.repository.js';
import { ProductTypesRepository } from './product-types.repository.js';

import { CreateProductTypeDto } from './dto/create-product-type.dto.js';
import { UpdateProductTypeDto } from './dto/update-product-type.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class ProductTypesService {
  constructor(
    private readonly productTypesRepository: ProductTypesRepository,
    private readonly brandsRepository: BrandsRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.productTypesRepository.findAll();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const productType = await this.productTypesRepository.findById(id, db);

    if (!productType) {
      throw new NotFoundException(`Product Type with ID ${id} not found.`);
    }

    return productType;
  }

  async create(dto: CreateProductTypeDto) {
    const brand = await this.brandsRepository.findById(dto.brand_id);

    if (!brand) {
      throw new NotFoundException(`Brand with ID ${dto.brand_id} not found.`);
    }

    const existingProductType =
      await this.productTypesRepository.findByBrandAndName(
        dto.brand_id,
        dto.name,
      );

    if (existingProductType) {
      throw new ConflictException(
        `Product Type '${dto.name}' already exists for this brand.`,
      );
    }

    return this.productTypesRepository.create(dto);
  }

  async update(id: number, dto: UpdateProductTypeDto) {
    // OD-10.12: the usage guard and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existing = await this.findById(id, tx);

      if (dto.name !== undefined && dto.name !== existing.name) {
        if (
          (await this.productTypesRepository.countTransactionUsage(id, tx)) > 0
        ) {
          throw new ConflictException(
            'Product type name cannot change once its products appear in orders, allocations, purchases or transfers. Create a new product type instead.',
          );
        }
      }

      if (dto.brand_id !== undefined && dto.brand_id !== existing.brand_id) {
        const brand = await this.brandsRepository.findById(dto.brand_id, tx);
        if (!brand) {
          throw new NotFoundException(
            `Brand with ID ${dto.brand_id} not found.`,
          );
        }
        if ((await this.productTypesRepository.countUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Brand cannot change while products or tray rules use this product type. Create a new product type instead.',
          );
        }
      }

      if (dto.brand_id !== undefined || dto.name !== undefined) {
        const duplicate = await this.productTypesRepository.findByBrandAndName(
          dto.brand_id ?? existing.brand_id,
          dto.name ?? existing.name,
          tx,
        );
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(
            `Product Type '${dto.name ?? existing.name}' already exists for this brand.`,
          );
        }
      }

      return this.productTypesRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);
    if ((await this.productTypesRepository.countUsage(id)) > 0) {
      throw new ConflictException(
        'Product type is in use by products or tray rules.',
      );
    }
    return this.productTypesRepository.delete(id);
  }
}
