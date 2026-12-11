import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupplyCategory } from '../../../../generated/prisma/client.js';

import { ClientsRepository } from '../clients/clients.repository.js';

import { CreateClientCategoryDto } from './dto/create-client-category.dto.js';
import { ClientCategoriesRepository } from './client-categories.repository.js';
import { UpdateClientCategoryDto } from './dto/update-client-category.dto.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrTransaction } from '../../../../types/transaction.types.js';
import { runSerializableTransaction } from '../../../../common/transactions/transaction-runner.js';
@Injectable()
export class ClientCategoriesService {
  constructor(
    private readonly clientCategoriesRepository: ClientCategoriesRepository,
    private readonly clientsRepository: ClientsRepository,
    private readonly prisma: PrismaService,
  ) {}

  findAll() {
    return this.clientCategoriesRepository.findAll();
  }

  async findByClient(clientId: number) {
    const client = await this.clientsRepository.findById(clientId);

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return this.clientCategoriesRepository.findByClient(clientId);
  }

  async create(dto: CreateClientCategoryDto) {
    const client = await this.clientsRepository.findById(dto.client_id);
    if (!client) {
      throw new NotFoundException('Client not found');
    }

    // OD-10.12: the supplier checks and the write are one transaction, so a
    // concurrent rule / distributor deactivation cannot slip between them.
    return runSerializableTransaction(this.prisma, async (tx) => {
      await this.validateSupplier(
        dto.supplier_distributor_id,
        dto.category,
        tx,
      );

      const existingCategory = await this.clientCategoriesRepository.findOne(
        dto.client_id,
        dto.category,
        tx,
      );
      if (existingCategory) {
        throw new ConflictException('Client category already exists');
      }

      return this.clientCategoriesRepository.create(dto, tx);
    });
  }

  async update(
    clientId: number,
    category: SupplyCategory,
    dto: UpdateClientCategoryDto,
  ) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existingCategory = await this.clientCategoriesRepository.findOne(
        clientId,
        category,
        tx,
      );
      if (!existingCategory) {
        throw new NotFoundException('Client category not found');
      }

      await this.validateSupplier(dto.supplier_distributor_id, category, tx);

      return this.clientCategoriesRepository.update(
        clientId,
        category,
        dto,
        tx,
      );
    });
  }

  private async validateSupplier(
    supplierDistributorId: number,
    category: SupplyCategory,
    db: PrismaOrTransaction,
  ) {
    const distributor =
      await this.clientCategoriesRepository.findDistributorById(
        supplierDistributorId,
        db,
      );

    if (!distributor || !distributor.is_active) {
      throw new BadRequestException(
        `Distributor ${supplierDistributorId} is not active or does not exist`,
      );
    }

    const hasRule =
      await this.clientCategoriesRepository.hasActiveProcurementRuleForCategory(
        supplierDistributorId,
        category,
        db,
      );

    if (!hasRule) {
      throw new BadRequestException(
        `Distributor ${supplierDistributorId} has no active procurement rule for category ${category}`,
      );
    }
  }

  async delete(clientId: number, category: SupplyCategory) {
    // OD-10.12: the guard and the write are one transaction.
    return runSerializableTransaction(this.prisma, async (tx) => {
      const existingCategory = await this.clientCategoriesRepository.findOne(
        clientId,
        category,
        tx,
      );

      if (!existingCategory) {
        throw new NotFoundException('Client category not found');
      }

      if (
        await this.clientCategoriesRepository.hasOpenCategoryActivity(
          clientId,
          category,
          tx,
        )
      ) {
        throw new ConflictException(
          'This client has orders or collections of this category in a paper that is not FINALIZED. Finalize those papers first, then remove the category.',
        );
      }

      return this.clientCategoriesRepository.delete(clientId, category, tx);
    });
  }
}
