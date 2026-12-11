import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ProductGroupRepository } from './product-group.repository.js';

import { CreateProductGroupDto } from './dto/create-product-group.dto.js';
import { UpdateProductGroupDto } from './dto/update-product-group.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
import { SupplyCategory } from '../../../../generated/prisma/client.js';

@Injectable()
export class ProductGroupService {
  constructor(
    private readonly productGroupRepository: ProductGroupRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.productGroupRepository.findAll();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const productGroup = await this.productGroupRepository.findById(id, db);

    if (!productGroup) {
      throw new NotFoundException(`Product Group with ID ${id} not found.`);
    }

    return productGroup;
  }

  async create(dto: CreateProductGroupDto) {
    const existingProductGroup = await this.productGroupRepository.findByName(
      dto.name,
    );

    if (existingProductGroup) {
      throw new ConflictException(
        `Product Group '${dto.name}' already exists.`,
      );
    }

    return this.productGroupRepository.create(dto);
  }

  async update(id: number, dto: UpdateProductGroupDto) {
    // OD-10.12: the usage guards and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const productGroup = await this.findById(id, tx);

      if (dto.category && dto.category !== productGroup.category) {
        if (
          (await this.productGroupRepository.countProcurementRules(id, tx)) > 0
        ) {
          throw new ConflictException(
            'Category cannot change while procurement rules exist for this group.',
          );
        }
        // OD-10.7: the category of a product is read through its group, so it
        // cannot change once any product of the group is in a transaction.
        if ((await this.productGroupRepository.countProductUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Category cannot change while products of this group appear in orders, allocations or purchases. Create a new group instead.',
          );
        }

        if (
          dto.category === SupplyCategory.MILK &&
          (await this.productGroupRepository.countProductsWithPackaging(
            id,
            tx,
          )) > 0
        ) {
          throw new ConflictException(
            'Category cannot become MILK while products of this group have a packaging type (OD-3.7).',
          );
        }
      }

      if (dto.name && dto.name !== productGroup.name) {
        if ((await this.productGroupRepository.countProductUsage(id, tx)) > 0) {
          throw new ConflictException(
            'Group name cannot change once its products appear in orders, allocations, purchases or transfers. Create a new group instead.',
          );
        }
        const existingProductGroup =
          await this.productGroupRepository.findByName(dto.name, tx);

        if (existingProductGroup && existingProductGroup.id !== id) {
          throw new ConflictException(
            `Product Group '${dto.name}' already exists.`,
          );
        }
      }

      return this.productGroupRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);
    if ((await this.productGroupRepository.countUsage(id)) > 0) {
      throw new ConflictException('Product group is in use by tray rules.');
    }
    return this.productGroupRepository.delete(id);
  }
}
