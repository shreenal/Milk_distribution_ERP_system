import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreateDistributorDto } from './dto/create-distributor.dto.js';
import { UpdateDistributorDto } from './dto/update-distributor.dto.js';
import { DistributorRepository } from './distributor.repository.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
@Injectable()
export class DistributorService {
  constructor(
    private readonly distributorRepository: DistributorRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.distributorRepository.findAll();
  }

  findActive() {
    return this.distributorRepository.findActive();
  }

  async findById(id: number, db?: PrismaOrTransaction) {
    const distributor = await this.distributorRepository.findById(id, db);
    if (!distributor) {
      throw new NotFoundException('Distributor not found.');
    }

    return distributor;
  }

  async create(dto: CreateDistributorDto) {
    const existingDistributor = await this.distributorRepository.findByName(
      dto.name,
    );

    if (existingDistributor) {
      throw new ConflictException('Distributor with this name already exists.');
    }

    return this.distributorRepository.create(dto);
  }

  async update(id: number, dto: UpdateDistributorDto) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const distributor = await this.findById(id, tx);

      const name = dto.name ?? distributor.name;

      const existingDistributor = await this.distributorRepository.findByName(
        name,
        tx,
      );

      if (existingDistributor && existingDistributor.id !== id) {
        throw new ConflictException(
          'Distributor with this name already exists.',
        );
      }

      if (dto.is_active === false && distributor.is_active) {
        const clients =
          await this.distributorRepository.countActiveClientCategories(id, tx);
        if (clients > 0) {
          throw new ConflictException(
            `${clients} active client category supplier record(s) still use this distributor. Change their supplier first.`,
          );
        }
      }

      return this.distributorRepository.update(id, dto, tx);
    });
  }

  async delete(id: number) {
    await this.findById(id);

    return this.distributorRepository.delete(id);
  }
}
