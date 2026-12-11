import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PackagingTypesRepository } from './packaging-types.repository.js';

import { CreatePackagingTypeDto } from './dto/create-packaging-type.dto.js';
import { UpdatePackagingTypeDto } from './dto/update-packaging-type.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';

@Injectable()
export class PackagingTypesService {
  constructor(
    private readonly packagingTypesRepository: PackagingTypesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findAll() {
    return this.packagingTypesRepository.findAll();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const packagingType = await this.packagingTypesRepository.findById(id, db);

    if (!packagingType) {
      throw new NotFoundException(`Packaging Type with ID ${id} not found.`);
    }

    return packagingType;
  }

  async create(dto: CreatePackagingTypeDto) {
    const existingPackagingType =
      await this.packagingTypesRepository.findByName(dto.name);

    if (existingPackagingType) {
      throw new ConflictException(
        `Packaging Type '${dto.name}' already exists.`,
      );
    }

    return this.packagingTypesRepository.create(dto);
  }

  async update(id: number, dto: UpdatePackagingTypeDto) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const packagingType = await this.findById(id, tx);

      if (dto.name && dto.name !== packagingType.name) {
        if (
          (await this.packagingTypesRepository.countTransactionUsage(id, tx)) >
          0
        ) {
          throw new ConflictException(
            'Packaging type name cannot change once its products appear in orders, allocations, purchases or transfers. Create a new packaging type instead.',
          );
        }
        const existingPackagingType =
          await this.packagingTypesRepository.findByName(dto.name, tx);

        if (existingPackagingType && existingPackagingType.id !== id) {
          throw new ConflictException(
            `Packaging Type '${dto.name}' already exists.`,
          );
        }
      }

      return this.packagingTypesRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);
    if ((await this.packagingTypesRepository.countUsage(id)) > 0) {
      throw new ConflictException(
        'Packaging type is in use by products or tray rules.',
      );
    }
    return this.packagingTypesRepository.delete(id);
  }
}
